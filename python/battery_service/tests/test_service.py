"""Tests of the battery research service (B1). Standard library only; needs PyBaMM (python/.venv-solvers).

Run from python/:  PYBAMM_DISABLE_TELEMETRY=true .venv-solvers/bin/python -m unittest discover -s battery_service/tests -t .
"""

import http.client
import json
import threading
import unittest
from unittest import mock

try:
    import pybamm  # noqa: F401
    HAVE_PYBAMM = True
except ImportError:  # the engine test venv has no PyBaMM: skip, do not fail
    HAVE_PYBAMM = False

if HAVE_PYBAMM:
    from battery_service import engine
    from battery_service.server import ResearchServer

SPM = {"model": "spm", "parameterSet": "Chen2020", "initialSoc": 1.0, "steps": [{"kind": "discharge", "cRate": 1, "untilV": 2.5}]}


@unittest.skipUnless(HAVE_PYBAMM, "PyBaMM is not installed in this environment")
class EngineTests(unittest.TestCase):
    def test_capabilities_list_models_sets_and_versions(self):
        c = engine.capabilities()
        self.assertEqual([m["id"] for m in c["models"]], ["ecm", "spm", "spme", "dfn"])
        self.assertEqual(c["versions"]["pybamm"], "26.11.0.1")
        for s in c["parameterSets"]:
            self.assertEqual(s["class"], "reference")
            self.assertIn("no relation", s["relationToHardware"])

    def test_validation_refuses_invalid_and_unsupported_requests(self):
        cases = [({**SPM, "model": "p2d"}, 400), ({**SPM, "parameterSet": "ECM_Example"}, 422), ({**SPM, "thermal": "lumped"}, 422),
                 ({**SPM, "initialSoc": 1.5}, 400), ({**SPM, "steps": [{"kind": "discharge", "cRate": 9, "untilV": 2.5}]}, 400),
                 ({**SPM, "steps": [{"kind": "discharge", "cRate": 1, "untilV": 1.0}]}, 400), ({**SPM, "steps": []}, 400)]
        for req, status in cases:
            with self.assertRaises(engine.ServiceError) as ctx:
                engine.validate(req)
            self.assertEqual(ctx.exception.status, status, req)

    def test_spm_reference_cell_discharge_runs_and_is_recorded(self):
        r = engine.run(SPM)
        rec = r["record"]
        self.assertEqual(rec["status"], "completed")
        self.assertEqual(rec["class"], "pybamm-reference-cell")
        self.assertEqual(rec["solver"], {"id": "IDAKLUSolver", "rtol": engine.RTOL, "atol": engine.ATOL, "outputPeriodS": 10})
        self.assertAlmostEqual(r["series"]["voltage_V"][-1], 2.5, places=3)
        self.assertGreater(r["series"]["current_A"][0], 0)  # positive in discharge, as the CubeTwin convention
        self.assertEqual(len(r["series"]["time_s"]), len(r["series"]["voltage_V"]))
        self.assertIn("X-averaged negative particle surface concentration [mol.m-3]", r["variables"])

    def test_runs_are_reproducible(self):
        a, b = engine.run(SPM), engine.run(SPM)
        self.assertEqual(a["series"], b["series"])
        self.assertEqual(a["record"]["runId"], b["record"]["runId"])

    def test_every_level_runs(self):
        for model, pset, until in [("ecm", "ECM_Example", 3.3), ("spme", "Chen2020", 3.0), ("dfn", "Chen2020", 3.0)]:
            r = engine.run({"model": model, "parameterSet": pset, "initialSoc": 0.9, "steps": [{"kind": "discharge", "cRate": 0.5, "untilV": until}]})
            self.assertEqual(r["record"]["status"], "completed", model)
            self.assertLessEqual(abs(r["series"]["voltage_V"][-1] - until), 0.01, model)

    def test_solver_failure_is_reported_not_replaced(self):
        with mock.patch.object(engine.pybamm.Simulation, "solve", side_effect=engine.pybamm.SolverError("forced failure")):
            with self.assertRaises(engine.ServiceError) as ctx:
                engine.run(SPM)
        self.assertEqual(ctx.exception.status, 500)
        self.assertIn("forced failure", ctx.exception.message)


@unittest.skipUnless(HAVE_PYBAMM, "PyBaMM is not installed in this environment")
class HttpTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ResearchServer("127.0.0.1", 0)
        cls.port = cls.server.server_address[1]
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def request(self, method, path, body=None, headers=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=60)
        h = {"Host": f"127.0.0.1:{self.port}", **(headers or {})}
        data = json.dumps(body).encode() if body is not None else None
        if data:
            h["Content-Type"] = "application/json"
        c.request(method, path, body=data, headers=h)
        r = c.getresponse()
        payload = r.read()
        c.close()
        return r.status, dict(r.getheaders()), (json.loads(payload) if payload else None)

    def test_refuses_to_listen_beyond_loopback(self):
        with self.assertRaises(ValueError):
            ResearchServer("0.0.0.0", 0)

    def test_health_and_capabilities(self):
        self.assertEqual(self.request("GET", "/v1/health")[0], 200)
        self.assertEqual(self.request("GET", "/v1/capabilities")[2]["api"], "v1")

    def test_rejects_foreign_host_and_origin_and_answers_allowed_origin(self):
        self.assertEqual(self.request("GET", "/v1/health", headers={"Host": "evil.example"})[0], 421)
        self.assertEqual(self.request("GET", "/v1/health", headers={"Origin": "https://evil.example"})[0], 403)
        status, headers, _ = self.request("GET", "/v1/health", headers={"Origin": "http://127.0.0.1:47180"})
        self.assertEqual(status, 200)
        self.assertEqual(headers.get("Access-Control-Allow-Origin"), "http://127.0.0.1:47180")

    def test_run_over_http_and_retrieve_it(self):
        status, _, body = self.request("POST", "/v1/runs", SPM)
        self.assertEqual(status, 200)
        run_id = body["record"]["runId"]
        self.assertEqual(self.request("GET", f"/v1/runs/{run_id}")[2]["record"]["runId"], run_id)
        self.assertEqual(self.request("POST", "/v1/runs", {**SPM, "parameterSet": "ECM_Example"})[0], 422)


if __name__ == "__main__":
    unittest.main()
