"""Serve the built Rice Simulator on localhost."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("port", type=int, nargs="?", default=8784)
    args = parser.parse_args()

    root = Path(__file__).resolve().parents[1]
    if not (root / "index.html").is_file():
        parser.exit(1, "index.html is missing. Run npm ci and npm run build first.\n")

    handler = partial(SimpleHTTPRequestHandler, directory=str(root))
    try:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    except (OSError, OverflowError) as error:
        parser.exit(1, f"Could not start the local server: {error}\n")
    with server:
        print(f"Rice Simulator: http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
