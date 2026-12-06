"""Demo server: serves web/ and reads signals from the FAIR-MAST IC3 store with IC3 Python.

The browser opens the store itself (from S3) for the summary, index queries and the shot tree.
Signal values come from here, because reading them means connecting to STFC, and the IC3 Python
client (ic3-pre2 and later) races STFC's addresses instead of stalling on its dead ones.

    uv run python -m app.server [--repo s3://...] [--port 8000]
"""

import argparse
import threading
from collections import OrderedDict
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles

from app.store import open_repo, read_signal

WEB = Path(__file__).resolve().parent.parent / "web"
DEFAULT_REPO = "s3://em-sandbox-public/fair-mast-ic3/level2"
CACHE_SIZE = 256


class SignalCache:
    """Small LRU of plot payloads: signals in a fixed snapshot never change."""

    def __init__(self, size: int = CACHE_SIZE):
        self.size, self.items, self.lock = size, OrderedDict(), threading.Lock()

    def get(self, key):
        with self.lock:
            if key in self.items:
                self.items.move_to_end(key)
                return self.items[key]
        return None

    def put(self, key, value):
        with self.lock:
            self.items[key] = value
            self.items.move_to_end(key)
            while len(self.items) > self.size:
                self.items.popitem(last=False)


def create_app(repo_url: str = DEFAULT_REPO) -> FastAPI:
    state: dict = {}

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        state["repo"], state["session"] = open_repo(repo_url)
        state["cache"] = SignalCache()
        yield
        state.clear()

    app = FastAPI(title="FAIR-MAST on Icechunk 3", lifespan=lifespan)

    @app.get("/api/signal/{shot_id}/{path:path}")
    def signal(shot_id: int, path: str) -> dict:
        key = (shot_id, path)
        cached = state["cache"].get(key)
        if cached is not None:
            return {**cached, "cached": True}
        try:
            payload = read_signal(state["session"], shot_id, path)
        except KeyError as e:
            raise HTTPException(status_code=404, detail=str(e.args[0] if e.args else e)) from None
        state["cache"].put(key, payload)
        return {**payload, "cached": False}

    @app.get("/api/health")
    def health() -> dict:
        return {"ok": True, "repo": repo_url, "snapshot": state["session"].snapshot_id}

    app.mount("/", StaticFiles(directory=WEB, html=True), name="web")
    return app


def main() -> None:
    import uvicorn

    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=DEFAULT_REPO)
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8000)
    args = ap.parse_args()
    uvicorn.run(create_app(args.repo), host=args.host, port=args.port)


if __name__ == "__main__":
    main()
