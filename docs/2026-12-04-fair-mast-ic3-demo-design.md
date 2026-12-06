# FAIR-MAST on Icechunk 3 — demo app design

Date: 2026-12-04. Status: approved; **revised 2026-12-06 to browser-only** (see the revision
section at the end, which overrides the server parts below).

## Intent

A small web app for the person who manages the FAIR-MAST archive (UKAEA). It shows the whole
level-2 archive as **one versioned Icechunk 3 store**. The store's indexes come from the parquet
catalog FAIR-MAST already publishes, and real signals are read through it with no data copied.
It has to be quick to build and convincing in a short walkthrough. It is not a product.

Reference: `earth-mover/ic3-hls-demo` (FastAPI-style Python server + one static page over an IC3
repo and its indexes). This demo has the same shape at roughly a tenth of the size.

## The store it reads (already being built)

- `s3://em-sandbox-public/fair-mast-ic3/level2`, spec v3, public and anonymous-readable,
  us-east-1. Built by `ingest.py` (see `INGESTION-PROGRESS.md`).
- `/<shot_id>` groups (11,573), each with every non-null `l2_shots.parquet` column as an
  attribute, plus `diagnostics` (a list of group names), `source_url` and `source_endpoint`.
- `/<shot_id>/<diagnostic>/<signal>`: node metadata copied verbatim from the source Zarr. Chunks
  are virtual refs into `s3://mast/level2/shots/<shot>.zarr` on `https://s3.echo.stfc.ac.uk`.
- 14 indexes over shot groups: `shot_id`, `campaign`, `timestamp`, `plasma_max_current`,
  `plasma_time_avg_current`, `min_q95`, `nbi_power_max`, `thomson_temp_max`,
  `thomson_density_max`, `heating`, `plasma_shape`, `current_range`, `pellets`, `diagnostics`.
- History on `main`: the creation commit, then ~116 ingest commits of 100 shots each.
- Totals (from `scan.parquet`): 5.42M arrays, ~179k groups, ~8.3M virtual refs, 0.44 TB
  of source data referenced.

**Two ingest-side additions this design depends on.** They are part of this plan, as a
`finalize.py` step run after the full ingest finishes. It writes with the SSO profile, and every
object it writes is tagged `BillingCategory=RnD`, as `make_storage` already does. Run it on the
trial repo too, so the tests exercise the same shape.
1. A final commit, "Add archive summary", writes the totals as root-group attributes:
   `n_shots`, `n_groups`, `n_arrays`, `n_virtual_refs`, `source_bytes`, `counted_at`. Counting
   5.6M nodes at app startup would take far too long. *(My call)* The totals are **counted from
   what is in the repo**, not copied from the scan:
   - shots: the repo's `/<shot>` groups;
   - groups and arrays: a parallel walk of each shot group's members in the repo;
   - virtual refs: the sum of the `n_refs` column in the ingest logs, i.e. refs Icechunk accepted
     per commit;
   - source bytes: `scan.parquet` sizes, summed over the shots actually present.
   `n_groups` counts every group except the root: shot groups plus diagnostic groups, ~179k.
   Mismatches with `scan.parquet` are printed, so a short ingest can't pass for the whole archive.
2. `repo.compact_indexes("main")` after that commit, so queries read only the index trees.
   History labels the resulting maintenance snapshot "index compaction" *(my call)*. The header
   counts all commits on `main`, that one included.
- `/api/summary` falls back to counting shot groups live and marks the other totals "not yet
  computed" when the root attrs are missing *(my call)*. That covers a repo before `finalize.py`
  has run.

## Goals

1. **One store.** A summary strip shows the shot count, groups, arrays, virtual refs, source TB
   referenced, and the store URL, all read from the repo.
2. **Searchable through catalog-derived indexes.** A query builder over the 14 indexes, with a
   few presets. Each query shows the match count and the query time in ms.
3. **Plausibly useful.** A scatter of every shot (timestamp × plasma_max_current, coloured by
   campaign) with the matches highlighted, and a results table of the matches.
4. **Real data through the store.** Selecting a shot shows its key catalog facts and its
   diagnostics → signals tree. Picking a signal plots it, read through the virtual refs from
   STFC, with the read time shown.
5. **Versioned.** A History view lists the commits on `main` (id, time, message) with the shot
   range each one added, taken from the commit message.

## Non-goals

- Any write from the app: creating or dropping indexes, compaction, reset, editing.
- Showing a change to the archive as a new version, or diffs between versions (later, maybe).
- S3 activity charts, request tracing, cache controls.
- Auth, deployment, multi-user concerns. It runs locally (`localhost`) for now.
- Level 1 data. Signal- or diagnostic-level indexes (from `l2_sources` / `l2_signals`) — a
  possible follow-up, not in this version.
- Mobile layout polish (it should still not break at narrow widths).

## Anti-goals (would make it a failure even if it works)

- Copy that addresses the archive manager in the 2nd person ("your archive"). Use neutral copy:
  "the FAIR-MAST archive", "level-2 shots".
- Anything that suggests data was copied. Plots must say they were read via virtual refs from
  the STFC endpoint.
- Numbers on screen that are hard-coded instead of read from the repo or measured live.

## Constraints

- Python 3.12+, in the existing `` uv project (the locally built IC3 icechunk wheel, zarr 3.1,
  xarray). Add `fastapi` and `uvicorn` there.
- Open the repo **anonymously** with `make_storage(url, anonymous=True)` and `repo_config()` from
  `ingest.py`. The config already sets the 30 s connect timeout STFC needs. Read-only
  session on `main`, opened once at startup.
- Signal reads go to STFC in the UK: expect about 1–3 s per signal from the US. Show a loading
  state.
- The IC3 Python query API: `session.query(q, output="paths"|"count"|"records", limit=)`, with
  `Eq`, `Range` (half-open `lo <= v < hi`) and `&` / `|` from `icechunk.query`.
  `session.list_indexes()`, `session.index_stats()`, `repo.ancestry(branch="main")`.

## Approaches considered

- **A. Small Python server + one static page — chosen.** Reuses the validated Python stack and
  controls the look, at a tenth of the HLS demo's size. Needs a running process.
- B. marimo app — about half the work, but looks like a notebook and is less convincing as
  "what the archive could look like".
- C. Browser-only via icechunk-js — ruled out: the IC3 JS bindings expose no index queries.
  Adding them means Rust/WASM work in the IC3 branch.

## Design

### Layout (files)

```
app/
  server.py          FastAPI app: startup, JSON endpoints, serves static/
  static/index.html
  static/app.js      plain JS (no build step); Plotly from cdnjs, pinned version
  static/style.css
  test_server.py     pytest against the 30-shot trial repo
finalize.py      post-ingest: archive summary commit + index compaction
```

Run with `uv run python app/server.py --repo s3://em-sandbox-public/fair-mast-ic3/level2`
(defaults to that URL), then open http://localhost:8000.

### Startup

- Open the repo and a read-only session on `main`.
- Load every shot's attributes once, with a single records query (`Range("shot_id")`, unbounded,
  `output="records"`), and keep a compact per-shot table in memory: id, timestamp, campaign,
  plasma_max_current, heating, nbi_power_max, diagnostics. That feeds the scatter and the
  table rows. Queries still run through the indexes; the table only supplies display fields.
  It also holds every indexed attribute (plasma_shape, current_range, pellets, …), for the value
  pickers and the brute-force tests.
- Read the root attrs (totals), `list_indexes()` and the ancestry, and cache them.
- Value pickers for string and bool indexes (campaign, heating, plasma_shape, current_range,
  pellets, diagnostics) are the distinct values in the in-memory shot table.

### Endpoints (all GET, JSON)

| Endpoint | Returns |
|---|---|
| `/api/summary` | root totals, store URL, spec version, snapshot id of `main`, startup load time |
| `/api/indexes` | name, value type, source attribute, entries (from `index_stats`), and choices for string/bool indexes |
| `/api/query?q=<json>` | `{count, shot_ids, ms}`. `q` is `{"and": [{"index", "eq"}, {"index", "lo", "hi"}, …]}`. AND of conditions only, which is enough for the demo. Translated to `Eq` / `Range` and run via `session.query(..., output="paths")` |
| `/api/shot/{id}` | key catalog facts (a fixed list of ~15 attrs, plus all attrs on request) and the tree: diagnostic → signals, each with shape, dtype, units, description, dimension names |
| `/api/signal/{id}/{diag}/{name}` | the signal for plotting (rules below), plus `read_ms` and `n_chunks` |
| `/api/history` | commits on `main`, newest first: id, written_at, message |

Signal plotting rules:
- 1-D numeric: values against its dimension coordinate (e.g. `time`), downsampled to ≤ 5,000
  points (min/max per bucket).
- 2-D numeric: heatmap against both dimension coordinates, downsampled to ≤ 400 × 400.
- Anything else (string, ≥ 3-D, scalar): metadata only, with "not plotted" and the reason.
- Values are read with xarray `open_zarr(session.store, group=f"{shot}/{diag}")`, so coordinates
  and attrs come along. NaN is sent as `null`.

### Page

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ FAIR-MAST level 2 · one Icechunk 3 store                                       │
│ 11,573 shots · 179k groups · 5.42M arrays · 8.3M virtual refs · 0.44 TB ref'd  │
│ s3://em-sandbox-public/fair-mast-ic3/level2 · 118 commits      [History]       │
├───────────────────────┬──────────────────────────────────────────────────────┤
│ Query                 │  scatter: timestamp × plasma_max_current            │
│ [campaign ▾][= ][M9 ▾]│  all shots faint, matches coloured by campaign      │
│ [Ip max ▾][≥ ][800  ] │                                                     │
│ + condition           │                                                     │
│ presets: M9 · Ip>800kA│──────────────────────────────────────────────────────│
│  with NBI · Thomson   │  1,204 shots match · 9 ms (index query)             │
│                       │  shot  date        campaign  Ip(kA)  heating        │
│                       │  30421 2013-07-…   M9        812     SS Beam        │
├───────────────────────┴──────────────────────────────────────────────────────┤
│ Shot 30421 · 2013-07-… · M9 · Ip 812 kA · …                                    │
│ diagnostics ▸ summary ▸ ip   [plot]   read via virtual refs from STFC · 1.4 s  │
└──────────────────────────────────────────────────────────────────────────────┘
```

- Clicking a scatter point or a table row opens the shot panel. Clicking a signal plots it.
- History opens a panel listing the commits.
- The table is paged client-side, 50 rows a page, sorted by shot id.

### Testing

- `test_server.py` runs the FastAPI test client against the 30-shot trial repo
  (`s3://em-sandbox-public/fair-mast-ic3/trial`). Checks: summary loads; each index answers a
  query whose result matches a brute-force filter over the in-memory table; the shot endpoint
  lists the same arrays as the repo; a 1-D signal endpoint returns the same values as reading
  the source Zarr directly. Needs network access.
- Manual check against the full repo once the ingest and summary commit are done.

## Left to the builder

- Exact styling, colours, fonts and Plotly configuration.
- Which ~15 attrs count as "key facts", and the preset queries' exact thresholds (pick values
  that return tens to hundreds of shots on the full repo).
- Error and empty states, logging, CLI flags beyond `--repo` and `--port`.

## Revision 2026-12-06: browser-only (approach C), approved

Approach C was ruled out because the IC3 JS bindings had no index queries. The current IC3 JS build
has them (`query`, `queryCount`, `queryRecords`, `listIndexes`, `indexStats`, `ancestry`), so the
app runs entirely in the browser: no server process. Proven in `spike/` against the full repo:
open 30 ms, all 11,573 shot records 20 ms, history 10 ms, index queries ~10 ms, signal reads
0.06–0.9 s straight from STFC with values matching the source.

Unchanged: intent, goals 1–5, non-goals, anti-goals, the page layout, signal plotting rules,
presets and the copy rules. Replaced: the Python server, its endpoints, and its startup.

**Data access (all in the browser)**
- Repo: `createFetchStorage("https://em-sandbox-public.s3.us-east-1.amazonaws.com/fair-mast-ic3/level2")`,
  read-only session on `main`. Needs the bucket's CORS rule (applied 2026-12-05).
- Virtual chunks: `setVirtualChunkStorage("s3://mast/", …)` on `https://s3.echo.stfc.ac.uk/mast`,
  with `getObjectLastModified` replaced by a 1-byte ranged GET, because STFC allows CORS on GET
  only. Refs carry Last-Modified checksums (`ingest.py --checksum last-modified`).
- Startup: root group attrs (totals), `queryRecords({range:{index:"shot_id"}})` for the shot
  table, `listIndexes()` + `indexStats()`, `ancestry({branch:"main"})`.
- Queries: AND of conditions → `{and:[{eq:{index,value}}, {range:{index,lo,hi}}, …]}`, run with
  `session.query`; the time shown is the measured query call.
- Shot panel: diagnostics from `store.listDir`, signal metadata from each node's `zarr.json`;
  values and dimension coordinates read with zarrita (zstd decodes in the browser).
- Downsampling (≤ 5,000 points min/max, ≤ 400×400 heatmaps) moves into JS.

**Files** *(my calls)*
```
web/index.html, web/app.js, web/style.css   no build step; ES modules
web/vendor/icechunk/                        copied icechunk-js browser build (wasm + glue + fetch storage)
scripts/vendor-icechunk-js.sh               refreshes web/vendor/icechunk from the IC3 worktree
tests/test_web_smoke.py                     headless Chrome loads the page against the full repo
```
- Libraries from CDNs, pinned: zarrita 0.7.6 and Plotly 2.35.2 (`plotly.js-dist-min`), both from
  jsDelivr (cdnjs lists Plotly 2.35.2 but serves no files for it).
- Run locally: `uv run python -m http.server 8000 -d web`, open http://localhost:8000.
  Any static host works later; hosting is out of scope for now.
- The vendored build is committed (~13 MB) so the page runs from a clean checkout. It is the
  `ic3-pre2` browser build.
- `app/store.py` stays as the Python reader used by `validate.py`-style checks and its tests.

**Testing** *(my call)*: the page sets `data-state="ready"` (or `"error"`) on `<html>` once
startup finishes, and writes its state as JSON into a hidden `#demo-state` element (and
`window.demo`). `tests/test_web_smoke.py` serves `web/`, runs
headless Chrome with a query, a shot and a signal given in the URL (`?q=…&shot=…&signal=…`), and
checks the totals, the query count against a brute-force count from the Python reader, the shot
tree, and that the signal plotted. Needs network access and Chrome.

## Revision 2026-12-06 (later): signals through a small server

The app has to work in other people's browsers. Reading signals in the browser doesn't: STFC's DNS
lists a dead IPv4 address (and dead IPv6 ones), browsers try addresses in order, and a new connection
that lands on the dead one stalls for 20–75 s (shot 29427 `thomson_scattering/n_e`: 30 s in Chrome,
75 s in curl, 1.3 s in IC3 Python). A web page can't choose addresses, so signal reads move to a
server we run, which reads with IC3 Python (`ic3-pre2` races the addresses).

- `app/server.py` (FastAPI) serves `web/` and `GET /api/signal/{shot}/{path}` → the plot payload
  from `app/store.read_signal` (1-D: ≤ 5,000 points min/max; 2-D: ≤ 400×400, time on x). 404 for an
  unknown shot or signal. Small in-memory LRU of payloads. `GET /api/health`.
- The browser still opens the store from S3 for the summary, index queries, shot tree and history.
  It no longer talks to STFC, so the ranged-GET Last-Modified workaround and zarrita are gone.
- `read_signal` reads only the requested array and its own dimension coordinates. Opening the
  whole diagnostic group with xarray loaded every coordinate in it (magnetics: 20 s).
- Measured cold reads through the server: 0.8–3 s per signal.
- Run: `uv run python -m app.server`. Hosting it publicly is the next step (not yet decided).
