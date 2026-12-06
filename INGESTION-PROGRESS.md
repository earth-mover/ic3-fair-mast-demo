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

## 2026-12-05: full level 2 ingested on IC3 3.0.0-alpha.1

- Repo: `s3://em-sandbox-public/fair-mast-ic3/level2` (spec v3, built with `origin/ic3` @ aaf1e322).
  Old-format `level2` was deleted first (all versions). Old-format `trial` still exists;
  new trial is `fair-mast-ic3/trial2`.
- 116 ingest commits + "Add archive summary" (`M3NWPX31RDN2H75NNXAG`) + index compaction
  (`SRPCZND3ZKZVMYXN7M6G`).
- Counted totals (root attrs): 11,573 shots · 178,973 groups · 5,422,629 arrays ·
  8,336,649 virtual refs · 441.6 GB of source data referenced. They match `scan.parquet` exactly.
- Batches took ~23 s per 100 shots (fetch from STFC is the bottleneck; write ~4 s, commit ~3.5 s,
  flat across the whole run, unlike the old build).
- Interruptions, all fixed in `ingest.py`: a LIST body error at 800 shots (per-shot retry), a
  stalled catalog GET at startup (local `l2_shots.parquet`, 180 s fetch cap), and the Mac
  sleeping (run under `caffeinate -i -s -w <pid>`).
- Checks: `check_indexes.py` passes on the full repo (8 query shapes vs brute force, 7 s).
  **Value validation (`validate.py`) is blocked from this machine by icechunk#2442**: Icechunk's
  S3 client can't reach STFC through its dead backends. It passed on the old-format trial on
  2026-12-04 with the same ref-writing code.

## 2026-12-05 — Browser-only reads proven (trial3)

- CORS rule applied to `em-sandbox-public` (GET/HEAD from any origin, exposes ETag, Content-Range, Content-Length, Last-Modified).
- STFC sends `Access-Control-Allow-Origin: *` on GET only: no `Expose-Headers`, so ETag is invisible to JS, and HEAD / preflight get no CORS headers (403).
  - ETag-checksummed refs therefore can't be verified in a browser. New `ingest.py --checksum last-modified` (now the default) records `last_updated_at_checksum` instead.
  - icechunk-js `fetchStorageBackend.getObjectLastModified` uses HEAD; the app overrides it with a `Range: bytes=0-0` GET (CORS-simple, Last-Modified is safelisted).
- `fair-mast-ic3/trial3`: 30 shots, last-modified refs. Headless Chrome, with repo straight from S3 and chunks straight from STFC: open 30 ms, `/11780/summary/ip` read in 0.9 s; shape, max and first values match the source Zarr read via obstore.
- The full `level2` still has ETag refs; it needs a re-ingest with `--checksum last-modified` for browser reads.

## 2026-12-05/06 — Full level2 re-ingested with Last-Modified checksums

- Old ETag-ref `level2` deleted (1,422 object versions), re-ingested into the same prefix with `--checksum last-modified`.
- STFC connects took 10–15 s today (DNS listed the dead 130.246.179.222 first; IPv6 addresses stall), so fetch was 35–80 s per 100 shots instead of ~27 s.
- Crashed once at 1,500 shots: a fetch error with an empty message broke the retry log line (`str(e).splitlines()[0]`). Fixed; resumed cleanly from the committed shots.
- 116 batches, 8,336,649 refs (same as the first full run). Logs: `level2_log.csv`, `level2_run_crash1.log` + `level2_run.log`; the old run's are `level2_log_etag.csv`, `level2_run_etag.log`.
- finalize: 11,573 shots, 178,973 groups, 5,422,629 arrays, 8,336,649 refs, 441.6 GB of source; no mismatches. Summary commit `2H0787HQX8CXGEZC8HVG`, compaction `PHNJ7Q47NB9BYEYG7TW0`.
- Browser spike on the full repo (headless Chrome, straight from S3 + STFC): open 30 ms, 4 index queries 50 ms; `summary/ip` for shots 11780, 20002, 30421 read in 0.06–0.9 s and match the source Zarr exactly. (Shot 20000 doesn't exist at source.)

## 2026-12-06 — Python reads from STFC unblocked (ic3-pre2)

- `ic3-pre2` tag (`721c1131`) = `ic3-pre1` format + the #2442 fix (earth-mover/private-icechunk-copy#20, merged into `ic3`). Same on-disk format, so no re-ingest needed.
- Build worktree fast-forwarded to `ic3-pre2`; wheel rebuilt (22 min). The browser wasm is still the `ic3-pre1` build, which is fine since browsers handle dead addresses themselves.
- Python virtual reads of `summary/ip` from the full `level2`: 1.1–2.8 s each, with no `/etc/hosts` workaround.
- `pytest`: 23 passed (incl. `test_read_signal_matches_source`, previously hung).
- `validate.py --n 5 --arrays 40`: 5 shots (12752, 18423, 22124, 22947, 25267): array sets match, 200 arrays' values match, summary datasets identical, index results consistent with attributes. Took 6.5 min.

## 2026-12-06 — Store copied to London (eu-west-2)

- New bucket `em-sandbox-public-eu` (eu-west-2): public list/read policy, CORS rule as on `em-sandbox-public`,
  versioning on, tags `Environment=sandbox`, `BillingCategory=RnD`.
- `aws s3 sync` of `fair-mast-ic3/level2/`: 1,085 objects, 494,519,327 bytes, ~1.5 min; object tags
  (`BillingCategory=RnD`) carried over. Same snapshot on `main` (`PHNJ7Q47NB9BYEYG7TW0`).
- `validate.py --n 3 --arrays 30` against the copy: passed. Full test suite (34) passed with the app and
  server pointed at it.
- `ingest.LEVEL2_URL` is now the London copy; `make_storage` looks up each bucket's region. The us-east-1
  copy is unchanged (not deleted).
