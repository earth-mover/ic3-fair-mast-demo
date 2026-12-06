"""Virtually ingest all FAIR-MAST level-2 shots into one Icechunk 3 (spec v3) repository.

Layout:  /<shot_id>                  group, attrs = l2_shots.parquet row + `diagnostics`
         /<shot_id>/<diag>/<var>     node metadata copied verbatim from the source
                                     consolidated metadata; chunks are virtual refs to
                                     s3://mast/level2/shots/<shot>.zarr/... (with ETags)

No data bytes are copied. Per shot: one GET (root zarr.json, consolidated metadata) and one
LIST of the shot prefix (sizes + ETags). Resumable: shots already in the repo are skipped.

    uv run python ingest.py --repo /Volumes/build/fair-mast-ic3/repo --limit 20 --batch 10
"""

import argparse
import asyncio
import csv
import json
import math
import time
from pathlib import Path
from typing import Any

import icechunk as ic
import numpy as np
import obstore as obs
import pandas as pd
import zarr
from obstore.store import S3Store
from zarr.core.buffer import default_buffer_prototype

ENDPOINT = "https://s3.echo.stfc.ac.uk"
BUCKET = "mast"
PREFIX = "level2/shots/"
META_PARQUET = "fairmast-meta/l2_shots.parquet"

# (name, value_type, attribute JSON pointer) -- a deliberately small set, see requirements
SHOT_INDEXES: list[tuple[str, str, str]] = [
    ("shot_id", "int64", "/shot_id"),
    ("campaign", "string", "/campaign"),
    ("timestamp", "timestamp", "/timestamp"),
    ("plasma_max_current", "float64", "/plasma_max_current"),
    ("plasma_time_avg_current", "float64", "/plasma_time_avg_current"),
    ("min_q95", "float64", "/generic_min_q95"),
    ("nbi_power_max", "float64", "/nbi_power_max_power"),
    ("thomson_temp_max", "float64", "/thomson_temp_max"),
    ("thomson_density_max", "float64", "/thomson_density_max"),
    ("heating", "string", "/heating"),
    ("plasma_shape", "string", "/plasma_shape"),
    ("current_range", "string", "/current_range"),
    ("pellets", "bool", "/pellets"),
    ("diagnostics", "string", "/diagnostics"),
]
SHOT_GROUPS = {"and": [{"node_type": "group"}, {"path_glob": "/*"}]}


# ---------------------------------------------------------------- source side
def source_store() -> S3Store:
    return S3Store(
        BUCKET,
        endpoint=ENDPOINT,
        skip_signature=True,
        region="us-east-1",
        client_options={"timeout": "120s", "connect_timeout": "30s"},
        retry_config={"max_retries": 10, "backoff": {}, "retry_timeout": __import__("datetime").timedelta(minutes=3)},
    )


def list_shots(store: S3Store) -> list[int]:
    res = obs.list_with_delimiter(store, PREFIX)
    return sorted(int(c.rsplit("/", 1)[-1].removesuffix(".zarr")) for c in res["common_prefixes"])


LOCAL_META = Path(__file__).with_name("l2_shots.parquet")


def load_shot_table(store: S3Store) -> dict[int, dict[str, Any]]:
    """The FAIR-MAST shot catalog; a local copy (gitignored) is used when present, since a
    stalled 12 MB GET from STFC once hung a run at startup."""
    import io

    import pyarrow.parquet as pq

    if not LOCAL_META.exists():
        LOCAL_META.write_bytes(bytes(obs.get(store, META_PARQUET).bytes()))
    df = pq.read_table(io.BytesIO(LOCAL_META.read_bytes())).to_pandas()
    return {int(r["shot_id"]): r for r in df.to_dict("records")}


def jsonable(v: Any) -> Any:
    """Parquet cell -> JSON value, or None to drop it."""
    if v is None or v is pd.NaT:
        return None
    if isinstance(v, (float, np.floating)):
        return None if math.isnan(v) else float(v)
    if isinstance(v, (bool, np.bool_)):
        return bool(v)
    if isinstance(v, (int, np.integer)):
        return int(v)
    if isinstance(v, pd.Timestamp):
        return v.isoformat()
    if isinstance(v, str):
        return v
    return str(v)


def shot_attrs(row: dict[str, Any] | None, shot: int, diagnostics: list[str]) -> dict[str, Any]:
    attrs = {k: j for k, v in (row or {}).items() if (j := jsonable(v)) is not None}
    attrs["shot_id"] = shot
    attrs["diagnostics"] = diagnostics
    attrs["source_url"] = f"s3://{BUCKET}/{PREFIX}{shot}.zarr"
    attrs["source_endpoint"] = ENDPOINT
    return attrs


async def fetch_shot(store: S3Store, shot: int) -> tuple[dict, dict[str, dict]]:
    """(consolidated metadata {path: doc}, objects {relative key: {size, e_tag}})."""
    base = f"{PREFIX}{shot}.zarr/"
    root = json.loads(bytes(await (await obs.get_async(store, base + "zarr.json")).bytes_async()))
    objects: dict[str, dict] = {}
    async for batch in obs.list(store, base, chunk_size=1000):
        for o in batch:
            objects[o["path"][len(base):]] = o
    cm = (root.get("consolidated_metadata") or {}).get("metadata")
    if cm is None:
        raise ValueError(f"shot {shot}: no consolidated metadata")
    return cm, objects


CHECKSUM = "last-modified"  # "etag" | "last-modified" | "none"; set from --checksum


def chunk_specs(shot: int, cm: dict, objects: dict[str, dict]) -> dict[str, list[ic.VirtualChunkSpec]]:
    """Virtual chunk specs per array path (relative to the shot)."""
    arrays = {p for p, m in cm.items() if m["node_type"] == "array"}
    specs: dict[str, list[ic.VirtualChunkSpec]] = {p: [] for p in arrays}
    base = f"s3://{BUCKET}/{PREFIX}{shot}.zarr/"
    for key, o in objects.items():
        if key.endswith("zarr.json") or key.rsplit("/", 1)[-1].startswith("."):
            continue  # metadata docs, and stray dotfiles (.DS_Store) present in 18 shots
        if key.endswith("/c"):
            arr, idx = key[:-2], []
        else:
            arr, sep, rest = key.rpartition("/c/")
            # rpartition would split inside a var called "c"; walk left to the array path
            while arr and arr not in arrays and sep:
                arr, sep, more = arr.rpartition("/c/")
                rest = f"{more}/c/{rest}"
            idx = [int(i) for i in rest.split("/")] if sep else None
        if arr not in arrays or idx is None:
            raise ValueError(f"shot {shot}: object {key!r} is not a chunk of a known array")
        specs[arr].append(
            ic.VirtualChunkSpec(
                index=idx,
                location=base + key,
                offset=0,
                length=o["size"],
                # Browsers can't read STFC's ETag (it isn't CORS-exposed) but can always read
                # Last-Modified, so the browser app needs last-modified checksums.
                etag_checksum=o.get("e_tag") if CHECKSUM == "etag" else None,
                last_updated_at_checksum=o.get("last_modified") if CHECKSUM == "last-modified" else None,
            )
        )
    return specs


# ---------------------------------------------------------------- target side
def repo_config() -> tuple[ic.RepositoryConfig, dict]:
    cfg = ic.RepositoryConfig.default()
    # The virtual chunk resolver reuses the repo's storage settings. The S3 client's default
    # 3.1 s connect timeout is too tight for the STFC (UK) endpoint under concurrent reads.
    cfg.storage = ic.StorageSettings(
        timeouts=ic.StorageTimeoutSettings(connect_timeout_ms=30_000,
                                           operation_attempt_timeout_ms=120_000),
    )
    cfg.set_virtual_chunk_container(
        ic.VirtualChunkContainer(
            f"s3://{BUCKET}/",
            ic.s3_store(region="us-east-1", endpoint_url=ENDPOINT, anonymous=True,
                        s3_compatible=True, force_path_style=True),
        )
    )
    creds = ic.containers_credentials({f"s3://{BUCKET}/": ic.s3_anonymous_credentials()})
    return cfg, creds


AWS_PROFILE = "sandbox-202533535508"


def sso_credentials() -> ic.S3StaticCredentials:
    """Refreshable credentials from the AWS SSO profile (icechunk calls this again near expiry)."""
    import datetime
    import subprocess

    out = subprocess.run(
        ["aws", "configure", "export-credentials", "--profile", AWS_PROFILE, "--format", "process"],
        check=True, capture_output=True, text=True,
    ).stdout
    c = json.loads(out)
    exp = c.get("Expiration")
    return ic.S3StaticCredentials(
        access_key_id=c["AccessKeyId"],
        secret_access_key=c["SecretAccessKey"],
        session_token=c.get("SessionToken"),
        expires_after=datetime.datetime.fromisoformat(exp) if exp else None,
    )


# The level-2 store lives in London (eu-west-2), next to STFC and the people who use it most.
# The original copy (and the trial repos) are in em-sandbox-public, us-east-1.
LEVEL2_URL = "s3://em-sandbox-public-eu/fair-mast-ic3/level2"
BUCKET_REGIONS = {"em-sandbox-public": "us-east-1", "em-sandbox-public-eu": "eu-west-2"}


def make_storage(url: str, anonymous: bool = False) -> ic.Storage:
    """`s3://bucket/prefix` (sandbox account, SSO creds; or anonymous, read-only) or a local path."""
    if url.startswith("s3://"):
        bucket, _, prefix = url.removeprefix("s3://").partition("/")
        region = BUCKET_REGIONS.get(bucket, "us-east-1")
        if anonymous:  # both sandbox buckets are world-readable
            return ic.s3_storage(bucket=bucket, prefix=prefix, region=region, anonymous=True)
        return ic.s3_storage(bucket=bucket, prefix=prefix, region=region,
                             get_credentials=sso_credentials, scatter_initial_credentials=True,
                             # every object we create in the sandbox account must carry this tag
                             write_headers={"x-amz-tagging": "BillingCategory=RnD"})
    return ic.local_filesystem_storage(url)


def open_or_create(url: str) -> ic.Repository:
    cfg, creds = repo_config()
    storage = make_storage(url)
    if ic.Repository.exists(storage):
        return ic.Repository.open(storage, config=cfg, authorize_virtual_chunk_access=creds)
    repo = ic.Repository.create(storage, config=cfg, authorize_virtual_chunk_access=creds,
                                spec_version=ic.SpecVersion.v3)
    s = repo.writable_session("main")
    root = zarr.open_group(s.store, mode="w")
    root.attrs.update({
        "title": "FAIR-MAST level 2 (virtual)",
        "description": "Virtual Icechunk view of every FAIR-MAST level-2 shot (UKAEA MAST tokamak). "
                       "One group per shot; chunks are references into s3://mast/level2/shots.",
        "source": "https://mastapp.site",
        "source_endpoint": ENDPOINT,
        "license": "CC-BY-SA-4.0",
    })
    for name, vt, ptr in SHOT_INDEXES:
        s.create_index(name, vt, ptr, where=SHOT_GROUPS, index_missing=True)
    s.commit("Create repository, root group and shot indexes")
    return repo


async def write_shot(store: ic.IcechunkStore, shot: int, cm: dict, objects: dict, row: dict | None) -> int:
    proto = default_buffer_prototype()
    diagnostics = sorted(p for p, m in cm.items() if m["node_type"] == "group" and "/" not in p)
    group_doc = {"zarr_format": 3, "node_type": "group",
                 "attributes": shot_attrs(row, shot, diagnostics)}
    await store.set(f"{shot}/zarr.json", proto.buffer.from_bytes(json.dumps(group_doc).encode()))
    # Metadata level by level (parents before children), each level concurrently; then every
    # array's refs concurrently. Sequential awaits were ~6x slower on the IC3 build.
    docs = {p: {k: v for k, v in cm[p].items() if k != "consolidated_metadata"} for p in cm}
    for depth in sorted({p.count("/") for p in docs}):
        await asyncio.gather(*(
            store.set(f"{shot}/{p}/zarr.json", proto.buffer.from_bytes(json.dumps(d).encode()))
            for p, d in docs.items() if p.count("/") == depth
        ))
    specs = {a: sp for a, sp in chunk_specs(shot, cm, objects).items() if sp}
    results = await asyncio.gather(*(
        store.set_virtual_refs_async(f"/{shot}/{a}", sp, validate_containers=True) for a, sp in specs.items()
    ))
    for a, failed in zip(specs, results):
        if failed:
            raise ValueError(f"shot {shot}/{a}: refs rejected {failed[:5]}")
    n_refs = sum(len(sp) for sp in specs.values())
    return n_refs


def existing_shots(repo: ic.Repository) -> set[int]:
    s = repo.readonly_session("main")
    return {int(name) for name, _ in zarr.open_group(s.store, mode="r").groups()}


async def run(args) -> None:
    src = source_store()
    repo = open_or_create(args.repo)
    shots = list_shots(src)
    if args.shots:
        shots = [s for s in shots if s in set(args.shots)]
    done = existing_shots(repo)
    todo = [s for s in shots if s not in done][: args.limit]
    print(f"{len(shots)} shots at source, {len(done)} in repo, {len(todo)} to ingest", flush=True)
    table = load_shot_table(src)

    log_path = Path(args.log)
    new_log = not log_path.exists()
    log = log_path.open("a", newline="")
    w = csv.writer(log)
    if new_log:
        w.writerow(["batch_start_shot", "n_shots", "n_refs", "fetch_s", "write_s", "commit_s", "snapshot"])

    sem = asyncio.Semaphore(args.concurrency)

    async def fetch(s: int, attempts: int = 6):
        # STFC occasionally breaks a response mid-body, which obstore's own retries don't cover
        for attempt in range(1, attempts + 1):
            try:
                async with sem:
                    # hard cap: a stalled response body otherwise hangs forever
                    return s, *(await asyncio.wait_for(fetch_shot(src, s), timeout=180))
            except Exception as e:  # noqa: BLE001
                if attempt == attempts:
                    raise
                wait = min(60, 2 ** attempt)
                print(f"  shot {s}: fetch failed ({type(e).__name__}: {(str(e).splitlines() or [repr(e)])[0][:100]}), "
                      f"retry {attempt}/{attempts - 1} in {wait}s", flush=True)
                await asyncio.sleep(wait)

    batches = [todo[i : i + args.batch] for i in range(0, len(todo), args.batch)]

    def start_fetch(b):
        return asyncio.ensure_future(asyncio.gather(*(fetch(s) for s in b))) if b else None

    # prefetch: the next batch is fetched from STFC while this one is written and committed
    pending = start_fetch(batches[0] if batches else None)
    done_shots = 0
    for n, batch in enumerate(batches):
        t0 = time.time()
        fetched = await pending
        pending = start_fetch(batches[n + 1] if n + 1 < len(batches) else None)
        t1 = time.time()
        session = repo.writable_session("main")
        n_refs = 0
        for shot, cm, objects in fetched:
            n_refs += await write_shot(session.store, shot, cm, objects, table.get(shot))
        t2 = time.time()
        snap = session.commit(f"Add virtual refs for level-2 shots {batch[0]}..{batch[-1]} ({len(batch)} shots)")
        t3 = time.time()
        w.writerow([batch[0], len(batch), n_refs, f"{t1-t0:.1f}", f"{t2-t1:.1f}", f"{t3-t2:.1f}", snap])
        log.flush()
        done_shots += len(batch)
        print(f"[{done_shots}/{len(todo)}] shots {batch[0]}..{batch[-1]}: {n_refs} refs, "
              f"fetch {t1-t0:.1f}s write {t2-t1:.1f}s commit {t3-t2:.1f}s", flush=True)
    log.close()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=LEVEL2_URL)
    ap.add_argument("--shots", type=int, nargs="*")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--batch", type=int, default=100)
    ap.add_argument("--concurrency", type=int, default=32)
    ap.add_argument("--log", default="ingest_log.csv")
    ap.add_argument("--checksum", choices=["etag", "last-modified", "none"], default="last-modified")
    args = ap.parse_args()
    CHECKSUM = args.checksum
    asyncio.run(run(args))
