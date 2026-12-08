"""HTTP interface of the CubeTwin battery research service (standard library only).

Local by construction: binds to a loopback address only, accepts only loopback Host headers (no DNS
rebinding), answers cross-origin requests only from an explicit allowlist of locally served CubeTwin pages
(no wildcard), runs one experiment at a time with a timeout, and never returns a result it did not compute.

    GET  /v1/health          liveness and versions
    GET  /v1/capabilities    models, parameter sets, limits, tolerances, disabled options
    POST /v1/runs            run one reference-cell experiment (JSON body, see engine.validate)
    GET  /v1/runs/<runId>    a result computed earlier in this session
"""

import json
import threading
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from . import engine

LOOPBACK = {"127.0.0.1", "localhost", "::1"}
DEFAULT_ORIGINS = ("http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:4173", "http://127.0.0.1:4173",
                   "http://localhost:4180", "http://127.0.0.1:4180", "http://127.0.0.1:47180", "http://localhost:47180")
MAX_BODY = 64 * 1024


class ResearchServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, host, port, origins=DEFAULT_ORIGINS):
        if host not in LOOPBACK:
            raise ValueError(f"Refusing to listen on {host!r}: the research service is local only (127.0.0.1).")
        super().__init__((host, port), Handler)
        self.origins = set(origins)
        self.results = OrderedDict()
        self.lock = threading.Lock()
        self.pool = ThreadPoolExecutor(max_workers=1)


class Handler(BaseHTTPRequestHandler):
    server_version = "CubeTwinResearch/1.0"
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):  # quiet: one line per request on stderr is enough
        return super().log_message(fmt, *args)

    # --- guards -------------------------------------------------------------------------------------
    def _host_ok(self):
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0].strip("[]")
        return host in LOOPBACK

    def _origin(self):
        return self.headers.get("Origin")

    def _origin_ok(self):
        o = self._origin()
        return o is None or o in self.server.origins

    def _send(self, status, body, extra=None):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        o = self._origin()
        if o and o in self.server.origins:
            self.send_header("Access-Control-Allow-Origin", o)
            self.send_header("Vary", "Origin")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def _guard(self):
        if not self._host_ok():
            self._send(421, {"error": "Requests must address the service by a loopback name (127.0.0.1 or localhost)."})
            return False
        if not self._origin_ok():
            self._send(403, {"error": f"Origin {self._origin()!r} is not allowed. Start the service with --allow-origin for a locally served page."})
            return False
        return True

    # --- methods ------------------------------------------------------------------------------------
    def do_OPTIONS(self):  # CORS preflight for POST /v1/runs from an allowed local page
        if not self._guard():
            return
        self._send(204 if self._origin() else 400, {}, {"Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Access-Control-Max-Age": "600"})

    def do_GET(self):
        if not self._guard():
            return
        if self.path == f"/{engine.API}/health":
            return self._send(200, {"status": "ok", "service": engine.SERVICE, "api": engine.API, "version": engine.VERSION, "versions": engine.versions()})
        if self.path == f"/{engine.API}/capabilities":
            return self._send(200, engine.capabilities())
        prefix = f"/{engine.API}/runs/"
        if self.path.startswith(prefix):
            result = self.server.results.get(self.path[len(prefix):])
            return self._send(200, result) if result else self._send(404, {"error": "No result with this run identifier in this session."})
        self._send(404, {"error": "Not found."})

    def do_POST(self):
        if not self._guard():
            return
        if self.path != f"/{engine.API}/runs":
            return self._send(404, {"error": "Not found."})
        length = int(self.headers.get("Content-Length") or 0)
        if not 0 < length <= MAX_BODY:
            return self._send(400, {"error": f"The request body must be 1 to {MAX_BODY} bytes of JSON."})
        try:
            req = json.loads(self.rfile.read(length))
            engine.validate(req)
        except json.JSONDecodeError:
            return self._send(400, {"error": "The request body is not valid JSON."})
        except engine.ServiceError as e:
            return self._send(e.status, {"error": e.message})
        if not self.server.lock.acquire(blocking=False):
            return self._send(429, {"error": "Another experiment is running; try again when it has finished."})
        try:
            future = self.server.pool.submit(engine.run, req)
            try:
                result = future.result(timeout=engine.TIMEOUT_S)
            except FutureTimeout:
                return self._send(504, {"error": f"The experiment did not finish within {engine.TIMEOUT_S} s."})
            except engine.ServiceError as e:
                return self._send(e.status, {"error": e.message})
            self.server.results[result["record"]["runId"]] = result
            while len(self.server.results) > 20:
                self.server.results.popitem(last=False)
            return self._send(200, result)
        finally:
            self.server.lock.release()
