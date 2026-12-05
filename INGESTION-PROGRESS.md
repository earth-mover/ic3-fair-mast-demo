# FAIR-MAST level 2 → Icechunk 3 — progress

Requirements: `INGESTION_REQUIREMENTS.md`. Earlier 10-shot IC2/Arraylake attempt: `../INGESTION-PROGRESS.md`.

## Status

- [x] 1. Requirements collected
- [x] 2. Read access confirmed (anonymous obstore, as in attempt 1)
- [x] 3. Bucket scanned — `scan.py` → `scan.parquet` (all 11,573 shots, 0 errors, ~4 min at concurrency 48)
- [x] 4. Ingestion planned — group per shot; direct writer (`ingest.py`), no VirtualiZarr
- [x] 5. Assumptions checked on every shot (see scan results below)
- [x] 6a. Trial ingestion — 30 shots into `s3://em-sandbox-public/fair-mast-ic3/trial` (~1 s write+commit per 10 shots)
- [x] 7a. Trial validated — `validate.py` (160 random arrays + `summary` datasets identical to source, read anonymously)
      and `check_indexes.py` (8 query shapes match brute-force attribute scans)
- [ ] 6. Full ingestion → `s3://em-sandbox-public/fair-mast-ic3/level2` (all 14 indexes kept, per user)
- [ ] 7. Full validation
- [ ] Web app

## Environment

- IC3 source: worktree `/Volumes/build/worktrees/private-icechunk-ic3` (branch `fair-mast-ic3`
  off `origin/ic3` @ 94d62c4f) of the user's clone `~/Documents/Code/private-icechunk-copy`.
- `ic3/` is its own uv project; `icechunk` is a non-editable path dep with `package = true`
  (the icechunk-python pyproject sets `tool.uv.package = false`, so without it uv silently
  skips building it). Release build: ~7 min. Run `source ~/.config/build-drive.sh` first.

## Scan results (all of level 2)

- 11,573 shots, all with consolidated metadata in the root `zarr.json`.
- 5.42 M arrays, 167 k groups, 13.9 M objects of which 8.3 M chunks, 0.44 TB.
- 250–487 arrays per shot (median 471).
- All arrays: regular grid, default `/` chunk keys, no sharding, codecs `bytes+zstd` or
  `vlen-utf8+zstd` → each chunk object = one virtual ref (offset 0, length = object size).
- Some chunks absent (fill value) — expected, no ref written.
- 18 shots (29195–29548) contain stray `.DS_Store` files → skipped by the writer.

## AWS sandbox (account 202533535508, profile `sandbox-202533535508`)

- Repo location: `s3://em-sandbox-public/fair-mast-ic3/` (us-east-1, public read/list, no CORS
  yet). Trial: `.../trial` (30 shots, 11766–11810). Final: `.../level2`.
- The first 13 trial objects were written untagged and retagged in place (all versions) on
  2026-11-30. Since then `write_headers` tags at write time — verified on every object kind
  an IC3 commit writes: `nodes/`, `snapshots/`, `repo.d/`, `overwritten/`.
- **Everything created in the sandbox must be tagged `BillingCategory=RnD`.** `ingest.py`
  passes `write_headers={"x-amz-tagging": "BillingCategory=RnD"}` to `s3_storage`.
- SSO sessions expire; re-run `aws sso login --profile sandbox-202533535508`.

## Gotchas (IC3 attempt)

- Virtual chunk reads use the **repo's** storage settings; the S3 client's default 3.1 s connect
  timeout failed against STFC. `repo_config()` sets connect 30 s / attempt 120 s.
- `zsh` doesn't word-split `$VAR` in commands — use `AWS_PROFILE=...` rather than `$P` flags.
- Reads need no AWS creds: `make_storage(url, anonymous=True)` (bucket is public).

## Design decisions

- Writer copies each node's metadata doc verbatim from the consolidated metadata and sets
  refs with `set_virtual_refs_async` (+ ETag checksums). 2 requests/shot vs ~500 LISTs/shot
  with VirtualiZarr's ZarrParser in attempt 1.
- `/<shot>` group attrs = all non-null `l2_shots.parquet` columns + `diagnostics` list +
  `source_url`. 14 indexes on shot groups only (`where: node_type=group, path_glob=/*`).
- Index semantics verified in source: list attrs index each element; naive ISO timestamps
  are read as UTC.

## 2026-12-05: full run stopped at 7,400 / 11,573 shots

- Stopped on purpose. The build used (`ic3` @ 94d62c4f) is 28 commits behind `origin/ic3`
  (`aaf1e322`, 3.0.0-alpha.1), which has two IC3 format breaks (index kind/version, and indexes
  holding missing values). `s3://em-sandbox-public/fair-mast-ic3/{trial,level2}` are in the
  old format; `level2` holds 74 committed batches (shots 11766..23892).
- Write time per 100-shot batch grew from ~6.5 s to ~45 s (commit 3 s → 8 s) by ~7,000 shots:
  see `level2_log_old_format.csv`. Re-check this on the new build.
- Signal reads from STFC fail from this machine because of icechunk#2442 (no fallback across
  resolved addresses). STFC now also has a dead IPv4 backend (130.246.179.222).
- Next: rebuild on current `origin/ic3`, re-run the trial, re-ingest into a new prefix.
