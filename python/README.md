# cubesat_twin (Python reference implementation)

The Python implementation of the CubeTwin L1 models. It follows the same specifications (`../spec/models`) and the same parameter files (`../spec/parameters`) as the TypeScript core, and is tested against the same independent fixtures (`../spec/fixtures`). The engine uses the standard library only.

```bash
# with uv (reproducible, uses uv.lock)
uv sync
uv run pytest

# or with plain pip
python3 -m venv .venv && .venv/bin/pip install --require-hashes -r requirements.txt
.venv/bin/python -m pytest
```

Educational and research software. Simulated data, not flight software.
