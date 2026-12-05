"""Validate the IC3 repo against the source FAIR-MAST Zarr stores, and exercise the indexes.

    uv run python validate.py --repo s3://em-sandbox-public/fair-mast-ic3/trial [--n 5] [--arrays 40]
"""

import argparse
import json
import random
import time

import numpy as np
import obstore as obs
import xarray as xr
import zarr
from icechunk.query import Eq, Range
from obstore.store import S3Store
from zarr.storage import ObjectStore

from ingest import ENDPOINT, make_storage, repo_config

import icechunk as ic


def source_store() -> ObjectStore:
    return ObjectStore(S3Store("mast", endpoint=ENDPOINT, skip_signature=True, region="us-east-1"),
                       read_only=True)


def main(url: str, n_shots: int, n_arrays: int, seed: int) -> None:
    cfg, creds = repo_config()
    repo = ic.Repository.open(make_storage(url, anonymous=True), config=cfg, authorize_virtual_chunk_access=creds)
    session = repo.readonly_session("main")
    root = zarr.open_group(session.store, mode="r")
    shots = sorted(int(n) for n, _ in root.groups())
    print(f"{len(shots)} shot groups in repo")
    src = source_store()
    rng = random.Random(seed)

    # 1. every metadata doc + random arrays byte-identical in values
    n_checked = 0
    for shot in rng.sample(shots, min(n_shots, len(shots))):
        ic_g = zarr.open_group(session.store, path=str(shot), mode="r")
        src_g = zarr.open_group(src, path=f"level2/shots/{shot}.zarr", mode="r")
        ic_arrays = dict(ic_g.arrays()) | {p: a for p, a in ic_g.members(max_depth=None) if isinstance(a, zarr.Array)}
        src_arrays = {p: a for p, a in src_g.members(max_depth=None) if isinstance(a, zarr.Array)}
        assert set(ic_arrays) == set(src_arrays), f"{shot}: array sets differ"
        for p in rng.sample(sorted(src_arrays), min(n_arrays, len(src_arrays))):
            a, b = ic_arrays[p], src_arrays[p]
            assert a.metadata.to_dict() == b.metadata.to_dict(), f"{shot}/{p} metadata differs"
            va, vb = a[...], b[...]
            if va.dtype.kind in "fc":
                np.testing.assert_array_equal(va, vb)  # NaN-aware
            else:
                assert np.array_equal(va, vb), f"{shot}/{p} values differ"
            n_checked += 1
        # xarray view of one diagnostic, as a user would open it
        ds_ic = xr.open_zarr(session.store, group=f"{shot}/summary", consolidated=False)
        ds_src = xr.open_zarr(src, group=f"level2/shots/{shot}.zarr/summary", consolidated=False)
        xr.testing.assert_identical(ds_ic.load(), ds_src.load())
        print(f"  shot {shot}: {len(src_arrays)} arrays match as a set; values checked; summary dataset identical")
    print(f"value checks passed on {n_checked} arrays")

    # 2. shot attrs and indexes
    print("indexes:", [d.name for d in session.list_indexes()])
    t = time.time()
    m9 = session.query(Eq("campaign", "M9"), output="count")
    big = session.query(Range("plasma_max_current", lo=800.0), output="paths", limit=5)
    with_ts = session.query(Eq("diagnostics", "thomson_scattering"), output="count")
    print(f"  campaign=M9: {m9}; Ip>=800kA (first 5): {big}; with thomson_scattering: {with_ts}"
          f"  [{(time.time() - t) * 1e3:.0f} ms]")
    # cross-check the index against the attributes
    for p in big:
        assert root[p.strip("/")].attrs["plasma_max_current"] >= 800
    print("index results consistent with attributes")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default="s3://em-sandbox-public/fair-mast-ic3/level2")
    ap.add_argument("--n", type=int, default=5)
    ap.add_argument("--arrays", type=int, default=40)
    ap.add_argument("--seed", type=int, default=0)
    a = ap.parse_args()
    main(a.repo, a.n, a.arrays, a.seed)
