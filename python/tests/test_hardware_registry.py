"""The Python loader reads the CT-REF-3U hardware registry exactly as the TypeScript core
writes it (spec/hardware/ct-ref-3u.hardware.json; the TypeScript suite validates the file
against its JSON Schema and checks it is current)."""
import json
import os

import pytest

from cubesat_twin.hardware import (HARDWARE_FILE, TEMPLATE_FIELDS, TEMPLATE_REF, HardwareRegistry,
                                   expand_registry_document, load_hardware)
from cubesat_twin.reference import SPEC_DIR


@pytest.fixture(scope="module")
def raw():
    with open(HARDWARE_FILE, encoding="utf-8") as f:
        return json.load(f)


@pytest.fixture(scope="module")
def hw():
    return HardwareRegistry()


def test_document_header_and_schema(raw):
    with open(os.path.join(SPEC_DIR, "hardware", "ct-ref-3u.hardware.schema.json"), encoding="utf-8") as f:
        schema = json.load(f)
    assert schema["$id"] == f"urn:cubetwin:schema:hardware-registry:{raw['schemaVersion']}"
    assert raw["$schema"] == "./ct-ref-3u.hardware.schema.json"
    assert (raw["spacecraft"], raw["hardwareRevision"]) == ("ct-ref-3u", "HW-A")
    assert "Not flight hardware" in raw["status"]


def test_expansion_leaves_no_template_references(hw):
    for r in hw.records:
        assert TEMPLATE_REF not in r
        for f in TEMPLATE_FIELDS:
            assert r[f] != TEMPLATE_REF, (r["id"], f)


def test_expanded_fields_come_from_the_named_template(raw, hw):
    for r in raw["records"]:
        name = r.get(TEMPLATE_REF)
        if not name:
            continue
        full = hw.get(r["id"])
        for f in TEMPLATE_FIELDS:
            if r[f] == TEMPLATE_REF:
                assert full[f] == raw["templates"][name][f]
            else:
                assert full[f] == r[f]


def test_missing_template_is_an_error(raw):
    doc = json.loads(json.dumps(raw))
    first = next(r for r in doc["records"] if r.get(TEMPLATE_REF))
    first[TEMPLATE_REF] = "no-such-template"
    with pytest.raises(ValueError, match="missing template"):
        expand_registry_document(doc)


def test_identity_and_links(hw):
    ids = [r["id"] for r in hw.records]
    assert len(ids) == len(set(ids)) > 500
    for r in hw.records:
        if r["id"] == "ct-ref-3u" or r["id"].startswith("phen:"):
            assert r["parent"] is None
            continue
        assert hw.get(r["parent"]) is not None, r["id"]
    for i in hw.interfaces:
        assert hw.get(i["from"]["component"]) and hw.get(i["to"]["component"]), i["id"]


def test_lookups(hw):
    path = [r["id"] for r in hw.physical_path("eps:U801")]
    assert path == ["ct-ref-3u", "eps", "eps:U801"]
    assert "eps:U801" in [r["id"] for r in hw.children("eps")]
    assert len(hw.parts_on_net("VBAT")) > 10
    assert hw.interfaces_of("eps")


def test_fidelity_never_claims_validation(hw):
    for r in hw.records:
        fid = r["fidelity"]
        assert "B5" not in (fid["behavioral"], fid["targetBehavioral"]), r["id"]
        assert "V4" not in (fid["visual"], fid["targetVisual"]), r["id"]


def test_part_mass_is_within_the_3u_limit(hw):
    grams = hw.mass_g()
    assert 1000 < grams < 6000


def test_default_path_loads(hw):
    assert load_hardware()["records"][0]["id"] == hw.records[0]["id"]
