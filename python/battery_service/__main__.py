"""Start the research service: python -m battery_service [--port 8765] [--allow-origin URL ...] (run from python/)."""

import argparse
import signal
import sys

from . import engine
from .server import DEFAULT_ORIGINS, ResearchServer


def main(argv=None):
    p = argparse.ArgumentParser(prog="battery_service", description="CubeTwin battery research service (PyBaMM, local only).")
    p.add_argument("--host", default="127.0.0.1", help="loopback address only (default 127.0.0.1)")
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--allow-origin", action="append", default=[], help="an additional locally served page origin, e.g. http://localhost:5174")
    a = p.parse_args(argv)
    try:
        server = ResearchServer(a.host, a.port, tuple(DEFAULT_ORIGINS) + tuple(a.allow_origin))
    except (ValueError, OSError) as e:
        print(f"battery_service: {e}", file=sys.stderr)
        return 2
    v = engine.versions()
    print(f"CubeTwin battery research service {engine.VERSION} on http://{a.host}:{a.port}/{engine.API}/ (PyBaMM {v['pybamm']}, Python {v['python']}). Ctrl+C stops it.", flush=True)
    signal.signal(signal.SIGTERM, lambda *_: (_ for _ in ()).throw(KeyboardInterrupt()))
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        server.pool.shutdown(wait=False, cancel_futures=True)
        print("battery_service stopped.", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
