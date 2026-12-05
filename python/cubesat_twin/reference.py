"""The CT-REF-3U reference mission, read from spec/parameters (single source of truth)."""
import json
import os

from .mission import apply_overrides, load_parameters

_HERE = os.path.dirname(os.path.abspath(__file__))


def _find_spec_dir():
    """spec/ in the repository, or a bundled copy next to the package (downloadable lab packages)."""
    for cand in (os.path.join(_HERE, "..", "..", "spec"), os.path.join(_HERE, "spec")):
        if os.path.isdir(os.path.join(cand, "parameters")):
            return os.path.normpath(cand)
    raise FileNotFoundError("Could not find spec/parameters next to the package.")


SPEC_DIR = _find_spec_dir()


def _read(name):
    with open(os.path.join(SPEC_DIR, "parameters", name), encoding="utf-8") as f:
        return json.load(f)


def reference_parameter_file():
    return _read("reference-3u.json")


def reference_scenarios():
    return _read("reference-3u.scenarios.json")["scenarios"]


def reference_mission():
    return load_parameters(reference_parameter_file())


def scenario_parameters(scenario_id, extra=None):
    for sc in reference_scenarios():
        if sc["id"] == scenario_id:
            return apply_overrides(apply_overrides(reference_mission(), sc["overrides"]), extra or {})
    raise ValueError(f'Unknown scenario "{scenario_id}".')
