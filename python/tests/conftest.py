import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FIXTURES = os.path.join(ROOT, "spec", "fixtures")


def fixture(name):
    with open(os.path.join(FIXTURES, f"{name}.json"), encoding="utf-8") as f:
        return json.load(f)


def close(actual, expected, tol):
    rel = tol.get("rel", 0.0)
    ab = tol.get("abs", 0.0)
    limit = max(ab, rel * abs(expected))
    assert abs(actual - expected) <= limit, f"actual {actual!r} expected {expected!r} limit {limit!r}"
