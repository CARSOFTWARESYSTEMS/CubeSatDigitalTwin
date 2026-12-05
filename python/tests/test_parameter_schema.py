"""The versioned parameter schema agrees with the parameter file and the Python loader.

A full JSON Schema validation runs in the TypeScript suite (ajv,
packages/core/src/parameters-schema.test.ts). This test needs no extra
dependency: it checks the schema's structure against the loader output.
"""
import copy
import json
import os

import pytest

from cubesat_twin.mission import load_parameters
from cubesat_twin.reference import SPEC_DIR, reference_parameter_file


def _schema():
    with open(os.path.join(SPEC_DIR, "parameters", "reference-3u.schema.json"), encoding="utf-8") as f:
        return json.load(f)


def test_schema_is_versioned_and_referenced():
    s = _schema()
    assert s["$schema"] == "https://json-schema.org/draft/2020-12/schema"
    assert s["$id"].startswith("urn:cubetwin:schema:mission-parameters:")
    assert s["x-schemaVersion"] == s["$id"].rsplit(":", 1)[1]
    assert reference_parameter_file()["$schema"] == "./reference-3u.schema.json"


def test_schema_sections_and_keys_match_the_loader():
    s = _schema()
    params = load_parameters(reference_parameter_file())  # the loader ignores "$schema"
    sections = sorted(k for k, v in params.items() if isinstance(v, dict))
    schema_sections = sorted(k for k, v in s["properties"].items() if isinstance(v, dict) and "properties" in v)
    assert schema_sections == sections
    for sec in sections:
        assert sorted(s["properties"][sec]["properties"]) == sorted(params[sec]), sec


def test_units_and_provenance_follow_the_schema():
    s = _schema()
    f = reference_parameter_file()
    sources = set(s["$defs"]["annotated"]["properties"]["source"]["enum"])
    for sec, spec in s["properties"].items():
        if not isinstance(spec, dict) or "properties" not in spec:
            continue
        for key, d in spec["properties"].items():
            entry = f[sec][key]
            assert entry["unit"] == d["allOf"][1]["properties"]["unit"]["const"], f"{sec}.{key}"
            assert entry["source"] in sources, f"{sec}.{key}"
            if entry["source"] == "cited":
                assert entry.get("ref"), f"{sec}.{key} is cited without a reference"


@pytest.mark.parametrize("sec,key,low,high", [
    ("orbit", "altitude", 100e3, 2500e3),
    ("initial", "soh", -0.1, 1.1),
    ("simulation", "step", 0.01, 1000),
])
def test_schema_ranges_agree_with_the_loader(sec, key, low, high):
    """Values outside the schema range are also rejected by validate_parameters."""
    d = _schema()["properties"][sec]["properties"][key]["allOf"][1]["properties"]["value"]
    lo = d.get("minimum", d.get("exclusiveMinimum"))
    hi = d.get("maximum", d.get("exclusiveMaximum"))
    assert lo is not None and hi is not None and low < lo and high > hi
    for v in (low, high):
        f = copy.deepcopy(reference_parameter_file())
        f[sec][key]["value"] = v
        with pytest.raises(ValueError):
            load_parameters(f)
