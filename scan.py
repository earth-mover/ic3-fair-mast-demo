"""Scan every FAIR-MAST level-2 shot and check the assumptions the virtual writer relies on.

For each shot: one GET of the root zarr.json (consolidated metadata) and a full LIST of the
shot prefix. Writes one row per shot to scan.parquet.

    uv run --project .. python scan.py [--limit N] [--concurrency 32]
"""

import argparse
import asyncio
import json
import math
import time
from collections import Counter

import obstore as obs
import pyarrow as pa
import pyarrow.parquet as pq
from obstore.store import S3Store

ENDPOINT = "https://s3.echo.stfc.ac.uk"
PREFIX = "level2/shots/"


def make_store() -> S3Store:
    return S3Store(
        "mast",
        endpoint=ENDPOINT,
        skip_signature=True,
        region="us-east-1",
        client_options={"timeout": "120s", "connect_timeout": "30s"},
    )


def list_shots(store: S3Store) -> list[int]:
    res = obs.list_with_delimiter(store, PREFIX)
    return sorted(int(c.rsplit("/", 1)[-1].removesuffix(".zarr")) for c in res["common_prefixes"])


def expected_chunks(meta: dict) -> int:
    shape = meta["shape"]
    chunks = meta["chunk_grid"]["configuration"]["chunk_shape"]
    return math.prod(math.ceil(s / c) for s, c in zip(shape, chunks)) if shape else 1


async def scan_shot(store: S3Store, shot: int) -> dict:
    base = f"{PREFIX}{shot}.zarr/"
    row: dict = {"shot": shot, "error": None}
    try:
        root_raw = bytes(await (await obs.get_async(store, base + "zarr.json")).bytes_async())
        root = json.loads(root_raw)
        objects = {}
        async for batch in obs.list(store, base, chunk_size=1000):
            for o in batch:
                objects[o["path"][len(base):]] = o["size"]
    except Exception as e:  # noqa: BLE001
        row["error"] = repr(e)[:500]
        return row

    cm = (root.get("consolidated_metadata") or {}).get("metadata")
    row["root_json_bytes"] = len(root_raw)
    row["has_consolidated"] = cm is not None
    row["n_objects"] = len(objects)
    row["total_bytes"] = sum(objects.values())
    if cm is None:
        return row

    arrays = {p: m for p, m in cm.items() if m["node_type"] == "array"}
    groups = {p for p, m in cm.items() if m["node_type"] == "group"}
    row["n_groups"] = len(groups)
    row["n_arrays"] = len(arrays)
    row["top_groups"] = sorted(p for p in groups if "/" not in p)

    problems: Counter = Counter()
    sigs: Counter = Counter()
    n_expected = 0
    for p, m in arrays.items():
        codecs = [c["name"] for c in m["codecs"]]
        sigs[f"{'+'.join(codecs)}:{m['data_type']}"] += 1
        if m["chunk_grid"]["name"] != "regular":
            problems["non_regular_grid"] += 1
        if "sharding_indexed" in codecs:
            problems["sharded"] += 1
        cke = m["chunk_key_encoding"]
        if cke["name"] != "default" or cke.get("configuration", {}).get("separator", "/") != "/":
            problems[f"cke:{json.dumps(cke)}"] += 1
        if m.get("storage_transformers"):
            problems["storage_transformers"] += 1
        n_expected += expected_chunks(m)

    # every object must be a node's zarr.json or a chunk of a known array
    n_chunks = 0
    for key in objects:
        if key == "zarr.json" or (key.endswith("/zarr.json") and key[: -len("/zarr.json")] in cm):
            continue
        if "/c/" in f"/{key}" or key.endswith("/c"):
            arr, _, idx = (key[:-2], "", "") if key.endswith("/c") else key.partition("/c/")
            if arr in arrays:
                n_chunks += 1
                continue
        problems["unknown_object"] += 1
    # zarr.json present for every consolidated node?
    missing_meta = sum(1 for p in cm if f"{p}/zarr.json" not in objects)
    if missing_meta:
        problems["missing_node_zarr_json"] += missing_meta

    row["n_chunk_objects"] = n_chunks
    row["n_expected_chunks"] = n_expected
    row["codec_signatures"] = json.dumps(dict(sigs))
    row["problems"] = json.dumps(dict(problems))
    return row


async def main(limit: int | None, concurrency: int, out: str) -> None:
    store = make_store()
    shots = list_shots(store)
    if limit:
        shots = shots[:limit]
    print(f"{len(shots)} shots to scan", flush=True)
    sem = asyncio.Semaphore(concurrency)
    rows, t0 = [], time.time()

    async def one(s: int) -> None:
        async with sem:
            rows.append(await scan_shot(store, s))
            if len(rows) % 250 == 0:
                print(f"  {len(rows)}/{len(shots)}  {time.time() - t0:.0f}s", flush=True)

    await asyncio.gather(*(one(s) for s in shots))
    rows.sort(key=lambda r: r["shot"])
    pq.write_table(pa.Table.from_pylist(rows), out)
    print(f"done in {time.time() - t0:.0f}s -> {out}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int)
    ap.add_argument("--concurrency", type=int, default=32)
    ap.add_argument("--out", default="scan.parquet")
    a = ap.parse_args()
    asyncio.run(main(a.limit, a.concurrency, a.out))
