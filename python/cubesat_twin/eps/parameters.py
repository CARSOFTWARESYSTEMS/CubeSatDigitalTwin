"""L2 EPS parameters, read from spec/parameters/eps-l2.json (published from packages/core/src/eps/parameters.ts)."""
import json
import os

from ..reference import SPEC_DIR

EPS_L2_FILE = os.path.join(SPEC_DIR, "parameters", "eps-l2.json")


def load_eps_parameters(path: str = EPS_L2_FILE) -> dict:
    """The full document (values with unit, source, ref and note)."""
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def eps_values(doc: dict | None = None) -> dict:
    """Group → name → value."""
    doc = doc if doc is not None else load_eps_parameters()
    return {g: {k: v["value"] for k, v in doc[g].items()} for g in doc if isinstance(doc[g], dict)}
