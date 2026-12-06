# FAIR-MAST level 2 on Icechunk 3

All 11,573 FAIR-MAST level-2 shots as **one versioned Icechunk 3 store**:
`s3://em-sandbox-public/fair-mast-ic3/level2` (public, anonymous read, us-east-1).

- Every chunk is a virtual reference into the FAIR-MAST source Zarr stores at `s3://mast/level2/shots/`
  on `https://s3.echo.stfc.ac.uk`. No data is copied.
- One group per shot (`/<shot_id>/<diagnostic>/<signal>`), with every column of the FAIR-MAST
  `l2_shots.parquet` catalog as attributes, and 14 Icechunk 3 indexes over them.
- Built with the experimental Icechunk 3 at tag `ic3-pre2` of `earth-mover/private-icechunk-copy`.

## The demo app (browser-only)

```
uv run python -m http.server 8000 -d web
```

Then open http://localhost:8000. The page opens the store straight from S3 and reads signals
through the virtual refs straight from STFC, with no server beyond a static file host. State is
kept in the URL (`?q=…&shot=…&signal=…`), so any view can be linked.

- `web/vendor/icechunk/` is the icechunk-js browser build (see `VERSION`). Refresh it with
  `scripts/vendor-icechunk-js.sh` after `just js-build-browser release` in the IC3 checkout.
- `scripts/smoke.sh '<query string>'` loads the page in headless Chrome and prints its state.

## Building the store

See `INGESTION-PROGRESS.md` for the full record. In short:

- `ingest.py`: virtual ingest, 100 shots per commit, `--checksum last-modified` (browsers can't
  read STFC's ETags).
- `finalize.py`: counts the repo, writes the archive summary commit, compacts the indexes.
- `validate.py`: checks random shots and arrays against the source, and the indexes against the
  attributes.

Writing needs the AWS sandbox SSO profile; everything written there is tagged `BillingCategory=RnD`.

## Tests

`uv run pytest` (needs network access; the web smoke tests also need Google Chrome).
