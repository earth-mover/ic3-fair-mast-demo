# FAIR-MAST level 2 on Icechunk 3

All 11,573 FAIR-MAST level-2 shots as **one versioned Icechunk 3 store**:
`s3://em-sandbox-public-eu/fair-mast-ic3/level2` (public, anonymous read, eu-west-2 London).
The original copy is at `s3://em-sandbox-public/fair-mast-ic3/level2` (us-east-1).

- Every chunk is a virtual reference into the FAIR-MAST source Zarr stores at `s3://mast/level2/shots/`
  on `https://s3.echo.stfc.ac.uk`. No data is copied.
- One group per shot (`/<shot_id>/<diagnostic>/<signal>`), with every column of the FAIR-MAST
  `l2_shots.parquet` catalog as attributes, and 14 Icechunk 3 indexes over them.
- Built with the experimental Icechunk 3 at tag `ic3-pre2` of `earth-mover/private-icechunk-copy`.

## The demo app

```
uv run python -m app.server          # http://localhost:8000
```

The browser opens the store itself, straight from S3, for the summary, the index queries and the
shot tree (via the icechunk-js browser build in `web/vendor/icechunk`). Signal values come from the
server (`/api/signal/<shot>/<diagnostic>/<signal>`), which reads them through the virtual refs from
STFC with IC3 Python. Browsers can't do that part reliably: STFC's DNS includes dead addresses, and a
browser that tries one first stalls for 20–75 s, while the IC3 client (`ic3-pre2`) races the
addresses. State is kept in the URL (`?q=…&shot=…&signal=…`), so any view can be linked.

- Refresh `web/vendor/icechunk` with `scripts/vendor-icechunk-js.sh` after
  `just js-build-browser release` in the IC3 checkout.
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
