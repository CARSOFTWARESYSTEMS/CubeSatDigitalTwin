"""CT-REF-3U hardware registry (spec/hardware/ct-ref-3u.hardware.json), standard library only.

The file stores fields a record shares with its class template once, under "templates";
the record names its template in "$template" and each shared field holds the string
"$template". load_hardware() expands them, so every record carries its full content, the
same as the TypeScript registry (packages/core/src/hardware). Educational reference design:
not flight hardware, not manufacturing-ready.
"""
import json
import os

from .reference import SPEC_DIR

TEMPLATE_REF = "$template"
TEMPLATE_FIELDS = ("principles", "equations", "failureModes", "behaviour", "firmware", "construction", "operatingRanges")
HARDWARE_FILE = os.path.join(SPEC_DIR, "hardware", "ct-ref-3u.hardware.json")


def expand_registry_document(doc: dict) -> dict:
    """Return the registry with every "$template" field replaced by its template's value."""
    templates = doc["templates"]
    records = []
    for r in doc["records"]:
        out = {k: v for k, v in r.items() if k != TEMPLATE_REF}
        for f in TEMPLATE_FIELDS:
            if out.get(f) == TEMPLATE_REF:
                name = r.get(TEMPLATE_REF)
                if name not in templates:
                    raise ValueError(f"{r['id']}: {f} refers to the missing template {name!r}")
                out[f] = templates[name][f]
        records.append(out)
    keys = ("schemaVersion", "spacecraft", "hardwareRevision", "status", "license")
    return {**{k: doc[k] for k in keys}, "records": records, "interfaces": doc["interfaces"]}


def load_hardware(path: str = HARDWARE_FILE) -> dict:
    with open(path, encoding="utf-8") as f:
        return expand_registry_document(json.load(f))


class HardwareRegistry:
    """Lookups over the expanded registry: by ID, children, physical path, nets, mass."""

    def __init__(self, registry: dict | None = None):
        self.registry = registry if registry is not None else load_hardware()
        self.records = self.registry["records"]
        self.interfaces = self.registry["interfaces"]
        self._by_id = {r["id"]: r for r in self.records}

    def __len__(self):
        return len(self.records)

    def get(self, record_id: str):
        return self._by_id.get(record_id)

    def children(self, record_id: str):
        return [r for r in self.records if r["parent"] == record_id]

    def physical_path(self, record_id: str):
        out = []
        r = self.get(record_id)
        while r is not None:
            out.insert(0, r)
            r = self.get(r["parent"]) if r["parent"] else None
        return out

    def parts_on_net(self, net: str):
        return [r["id"] for r in self.records if net in r["nets"]]

    def interfaces_of(self, record_id: str):
        return [i for i in self.interfaces if record_id in (i["from"]["component"], i["to"]["component"])]

    def mass_g(self, level: int = 3) -> float:
        """Sum of the part masses at one level (L3 parts by default; board laminates excluded)."""
        return sum(r["mass"]["valueG"] for r in self.records if r["level"] == level and r["mass"])
