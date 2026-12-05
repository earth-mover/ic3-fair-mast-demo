"""Post-ingest step: write counted archive totals to the root group, then compact the indexes.

Totals are counted from what is in the repository (not copied from the bucket scan), so a
short ingest cannot pass for the whole archive:
  - shots:           the repo's /<shot> groups
  - groups, arrays:  a parallel walk of every shot group's members
  - virtual refs:    sum of `n_refs` in the ingest logs (refs Icechunk accepted per commit)
  - source bytes:    scan.parquet sizes, summed over the shots actually present

    uv run python finalize.py --repo s3://em-sandbox-public/fair-mast-ic3/level2 --logs level2_log.csv
"""

import argparse
import csv
import datetime
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, dataclass
from pathlib import Path

import icechunk as ic
import pyarrow.parquet as pq
import zarr

from ingest import make_storage, repo_config


@dataclass
class Totals:
    n_shots: int
    n_groups: int
    n_arrays: int
    n_virtual_refs: int
    source_bytes: int
    counted_at: str

    def to_attrs(self) -> dict:
        return asdict(self)


def count_nodes(session: ic.Session, workers: int = 32) -> tuple[set[int], int, int]:
    """(shot ids, groups excluding the root, arrays)."""
    root = zarr.open_group(session.store, mode="r")
    shots = {int(name) for name, _ in root.groups()}

    def walk(shot: int) -> tuple[int, int]:
        g = zarr.open_group(session.store, path=str(shot), mode="r")
        groups = arrays = 0
        for _, node in g.members(max_depth=None):
            if isinstance(node, zarr.Array):
                arrays += 1
            else:
                groups += 1
        return groups, arrays

    with ThreadPoolExecutor(workers) as pool:
        counts = list(pool.map(walk, sorted(shots)))
    return shots, len(shots) + sum(g for g, _ in counts), sum(a for _, a in counts)


def logged_refs(log_paths: list[Path]) -> int:
    total = 0
    for p in log_paths:
        with open(p, newline="") as f:
            total += sum(int(row["n_refs"]) for row in csv.DictReader(f))
    return total


def _scan_rows(scan_path: Path, shots: set[int]) -> list[dict]:
    rows = pq.read_table(scan_path).to_pylist()
    return [r for r in rows if r["shot"] in shots]


def source_bytes(scan_path: Path, shots: set[int]) -> int:
    return int(sum(r["total_bytes"] or 0 for r in _scan_rows(scan_path, shots)))


def finalize(url: str, log_paths: list[Path], scan_path: Path, compact: bool = True) -> Totals:
    cfg, creds = repo_config()
    repo = ic.Repository.open(make_storage(url), config=cfg, authorize_virtual_chunk_access=creds)

    shots, n_groups, n_arrays = count_nodes(repo.readonly_session("main"))
    totals = Totals(
        n_shots=len(shots),
        n_groups=n_groups,
        n_arrays=n_arrays,
        n_virtual_refs=logged_refs(log_paths),
        source_bytes=source_bytes(scan_path, shots),
        counted_at=datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds"),
    )
    print("totals:", totals)

    scan = _scan_rows(scan_path, shots)
    scan_arrays = sum(r["n_arrays"] or 0 for r in scan)
    all_scan = pq.read_table(scan_path, columns=["shot"]).num_rows
    if len(shots) != all_scan:
        print(f"MISMATCH: repo has {len(shots)} shots, scan has {all_scan}")
    if n_arrays != scan_arrays:
        print(f"MISMATCH: repo has {n_arrays} arrays, scan has {scan_arrays} for the same shots")

    s = repo.writable_session("main")
    zarr.open_group(s.store, mode="r+").attrs.update(totals.to_attrs())
    print("summary commit:", s.commit("Add archive summary"))

    if compact:
        print("compaction snapshot:", repo.compact_indexes("main"))
    return totals


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True)
    ap.add_argument("--logs", nargs="+", type=Path, required=True)
    ap.add_argument("--scan", type=Path, default=Path("scan.parquet"))
    ap.add_argument("--no-compact", action="store_true")
    a = ap.parse_args()
    finalize(a.repo, a.logs, a.scan, compact=not a.no_compact)
