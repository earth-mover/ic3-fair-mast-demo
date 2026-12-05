# FAIR-MAST (all of level 2) → Icechunk 3 — requirements

Second attempt. The first (10 shots, Icechunk 2, Arraylake `earthmover-demos/fair-mast`)
is documented in `INGESTION_REQUIREMENTS.md` and `INGESTION-PROGRESS.md` in the original `fair-mast-demo` experiment directory.

## Source
- `s3://mast/level2/shots/<shot_id>.zarr`, endpoint `https://s3.echo.stfc.ac.uk`, anonymous.
- Zarr v3, **consolidated metadata in each shot's root `zarr.json`** (one GET gives every
  node's metadata). ~504 nodes, ~1,627 objects, ~145 MB per shot. 11,573 shots.
- Codecs: `bytes+zstd` (float64/float32/int64) and `vlen-utf8+zstd` (string). Unsharded,
  so each chunk is exactly one object: virtual ref = (object, offset 0, object size).
- Per-shot metadata: `s3://mast/fairmast-meta/l2_shots.parquet` (11,573 rows × 189 columns).
- CORS: the endpoint answers browser preflights for `GET` + `Range` (needed for the web app).

## User requirements
- **Library**: experimental Icechunk 3 from `earth-mover/private-icechunk-copy`, branch
  `ic3`, built from the worktree `/Volumes/build/worktrees/private-icechunk-ic3`
  (Rust builds must stay on the external drive). Repo spec version 3.
- **Scope**: all of level 2 (11,573 shots). Level 1 is out of scope.
- **Virtual only**: no data bytes copied; refs point at `s3://mast/level2/shots/...`.
- **Layout**: one repo, group per shot: `/<shot_id>/<diagnostic>/<var>` (same as attempt 1).
- **Shot metadata**: all parquet columns as attributes on `/<shot_id>`. Build IC3 indexes
  on a *small* curated subset (~12–15 columns), not all 189: every index costs work at
  commit time.
- **Storage**: iterate on local disk under `/Volumes/build`, then write the final repo to S3
  (bucket TBD) for the web app.
- **Afterwards**: web app to explore the data (shot search via indexes, signal plots).
