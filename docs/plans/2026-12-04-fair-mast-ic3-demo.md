# FAIR-MAST IC3 Demo App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local web app that shows the whole FAIR-MAST level-2 archive as one versioned Icechunk 3 store: a summary, index-driven shot search, a shot scatter and table, signal plots read through virtual refs, and commit history.

**Architecture:** A post-ingest `finalize.py` writes counted totals into the root group and compacts the indexes. `app/store.py` holds every repo-facing function: open, shot table, queries, shot tree, signal reads, summary, history. `app/server.py` is a thin FastAPI layer over it plus static files. The page is plain HTML and JS with Plotly, with no build step.

**Tech Stack:** Python ≥ 3.12, locally built IC3 `icechunk` (spec v3), zarr 3.1, xarray, numpy, FastAPI, uvicorn, pytest, httpx; Plotly.js from cdnjs.

**Spec:** `docs/2026-12-04-fair-mast-ic3-demo-design.md` (read it with this plan).

## Global Constraints

- Work in the repo `earth-mover/ic3-fair-mast-demo`, cloned at `~/Documents/Code/ic3-fair-mast-demo` (a uv project). Run everything with `uv run` from there. Before any `uv sync` that may rebuild icechunk, run `source ~/.config/build-drive.sh` (Rust builds stay on `/Volumes/build`).
- Repo URLs: full `s3://em-sandbox-public/fair-mast-ic3/level2`, trial `s3://em-sandbox-public/fair-mast-ic3/trial` (30 shots, 11766–11810).
- The app opens the repo **anonymously and read-only**: `make_storage(url, anonymous=True)` and `repo_config()` from `ingest.py`. The app never writes.
- Writes (only in `finalize.py`) use `make_storage(url)` (SSO profile `sandbox-202533535508`). Every object written must carry the tag `BillingCategory=RnD`; `make_storage` already sends `x-amz-tagging`.
- Copy never addresses the archive manager in the 2nd person ("your …"). Use "the FAIR-MAST archive", "level-2 shots".
- No hard-coded totals on screen: every number comes from the repo or is measured live.
- Signal plots state "read via virtual refs from the STFC endpoint" with the read time.
- Index names and attribute pointers come from `ingest.SHOT_INDEXES`; never retype them.
- Plotly script tag: `https://cdnjs.cloudflare.com/ajax/libs/plotly.js/2.35.2/plotly.min.js`.
- Downsampling limits: 1-D ≤ 5,000 points (min/max per bucket); 2-D ≤ 400 × 400.
- Tests that touch S3 or STFC need the network. Mark them `@pytest.mark.network`; they run by default.

## Review Focus

- **A query matching zero shots:** returns `count: 0` and an empty list. The page shows "0 shots match" with no highlighted points, not an error. (Task 2 test `test_run_query_zero_matches`.)
- **UI values arrive as strings** ("800", "true"): they are coerced per index value type before querying. A bad value ("abc" for a float index) is a 400 with a message. (Task 2 `test_parse_query_coerces_strings`, `test_parse_query_rejects_bad_value`; Task 4 `test_query_bad_value_400`.)
- **Signals with NaN, all-NaN, or zero length:** NaN becomes JSON `null` (FastAPI's default JSON encoder rejects NaN). Zero length gives `kind: "none"` with a reason, not a crash. (Task 3 `test_signal_payload_nan_to_null`, `test_signal_payload_empty`.)
- **A dimension with no coordinate array:** plot against the integer index and label the axis with the dimension name. (Task 3 `test_signal_payload_missing_coord`.)
- **An unknown shot, diagnostic or signal, or a failed STFC read:** 404 for unknown paths, 502 with the error text for read failures. The server stays up. (Task 4 `test_unknown_shot_404`, `test_signal_read_failure_502`.)

---

### Task 1: `finalize.py` — counted archive summary + index compaction

**Files:**
- Create: `finalize.py`
- Create: `tests/test_finalize.py`
- Modify: `pyproject.toml` (add `fastapi`, `uvicorn`, `httpx`, `pytest` to dependencies; add `[tool.pytest.ini_options] markers = ["network: needs S3/STFC access"]`, `pythonpath = ["."]`)

**Interfaces:**
- Consumes: `ingest.make_storage(url, anonymous=False)`, `ingest.repo_config() -> (RepositoryConfig, creds)`.
- Produces:
  - `@dataclass Totals: n_shots: int; n_groups: int; n_arrays: int; n_virtual_refs: int; source_bytes: int; counted_at: str` with `to_attrs() -> dict`
  - `count_nodes(session: ic.Session, workers: int = 32) -> tuple[set[int], int, int]` → (shot ids, groups excluding root, arrays)
  - `logged_refs(log_paths: list[Path]) -> int`
  - `source_bytes(scan_path: Path, shots: set[int]) -> int`
  - `finalize(url: str, log_paths: list[Path], scan_path: Path, compact: bool = True) -> Totals`
  - Root attrs written: `n_shots, n_groups, n_arrays, n_virtual_refs, source_bytes, counted_at`. Commit message: `"Add archive summary"`.

- [x] **Step 0: Repo set up.** `earth-mover/ic3-fair-mast-demo` (internal) holds the ingestion scripts, `scan.parquet`, `trial_log.csv` and the docs. `level2_log.csv` gets copied in at Task 6, after the full ingest finishes; finalize reads it.

- [ ] **Step 1: Write the failing tests** in `tests/test_finalize.py`. Build an in-memory spec-v3 repo (`ic.Repository.create(ic.in_memory_storage(), spec_version=ic.SpecVersion.v3)`). Give it shot groups `/1` and `/2`. `/1` has `summary` (2 arrays) and `magnetics/sub` (1 array, nested group). `/2` has `summary` (1 array). Commit.

```python
def test_count_nodes(mem_repo):
    shots, groups, arrays = count_nodes(mem_repo.readonly_session("main"))
    assert shots == {1, 2}
    assert groups == 2 + 4          # shot groups + summary, magnetics, magnetics/sub, summary
    assert arrays == 4

def test_logged_refs(tmp_path):
    p = tmp_path / "log.csv"
    p.write_text("batch_start_shot,n_shots,n_refs,fetch_s,write_s,commit_s,snapshot\n1,10,500,1,1,1,A\n11,10,700,1,1,1,B\n")
    assert logged_refs([p]) == 1200

def test_source_bytes(tmp_path):
    pq.write_table(pa.table({"shot": [1, 2, 3], "total_bytes": [10, 20, 40]}), tmp_path / "s.parquet")
    assert source_bytes(tmp_path / "s.parquet", {1, 3}) == 50
```

- [ ] **Step 2: Run them and confirm they fail.**
Run: `uv run pytest tests/test_finalize.py -v` → FAIL (`ModuleNotFoundError: finalize`).

- [ ] **Step 3: Implement** `Totals`, `count_nodes`, `logged_refs`, `source_bytes`, `finalize`. `count_nodes` lists the root's groups, then walks each shot with `zarr.open_group(session.store, path=str(shot), mode="r").members(max_depth=None)` in a `ThreadPoolExecutor(workers)`. `finalize` opens with `make_storage(url)`, counts on a read-only session, prints a mismatch line if `n_shots` or `n_arrays` differ from `scan.parquet` restricted to the present shots, writes root attrs in a writable session, and commits `"Add archive summary"`. Then, if `compact`, it calls `repo.compact_indexes("main")` and prints the returned snapshot id. CLI: `--repo` (required), `--logs` (one or more CSVs), `--scan` (default `scan.parquet`), `--no-compact`.

- [ ] **Step 4: Run the tests and confirm they pass.**
Run: `uv run pytest tests/test_finalize.py -v` → 3 passed.

- [ ] **Step 5: Run on the trial repo** (needs SSO: `aws sso login --profile sandbox-202533535508`).
Run: `uv run python finalize.py --repo s3://em-sandbox-public/fair-mast-ic3/trial --logs trial_log.csv`
Expected: `n_shots=30` and no mismatch line. Then verify the root attrs with `uv run python -c` (open anonymously, print `zarr.open_group(...).attrs`). Check one new object's tag: `aws s3api get-object-tagging --profile sandbox-202533535508 --bucket em-sandbox-public --key <newest key under fair-mast-ic3/trial/snapshots/>` → `BillingCategory=RnD`.

- [ ] **Step 6: Commit**
```bash
git add finalize.py tests/test_finalize.py pyproject.toml uv.lock
git commit -m "Add finalize step: counted archive summary and index compaction"
```

---

### Task 2: `app/store.py` — open, shot table, queries

**Files:**
- Create: `app/__init__.py` (empty), `app/store.py`
- Create: `tests/test_store_query.py`, `tests/conftest.py`

**Interfaces:**
- Consumes: `ingest.make_storage`, `ingest.repo_config`, `ingest.SHOT_INDEXES` (`list[(name, value_type, "/attr")]`).
- Produces:
  - `INDEXES: dict[str, tuple[str, str]]` → name → (value_type, attribute name without the leading `/`)
  - `open_repo(url: str) -> tuple[ic.Repository, ic.Session]` (anonymous, read-only on `main`)
  - `load_shot_table(session) -> list[dict]`: one row per shot, keys = every index name (from its attribute; missing → `None`) plus `path`. Sorted by `shot_id`. A single `session.query(Range("shot_id"), output="records")`.
  - `parse_query(q: dict) -> Query`: input `{"and": [{"index": str, "eq": v} | {"index": str, "lo": v?, "hi": v?}, ...]}`. Coerces strings per value type (int64 → int, float64 → float, bool → "true"/"false", timestamp → ISO string kept, string → str). Raises `ValueError` on an unknown index, an empty list, or an uncoercible value. One condition → that query; several → `And`.
  - `@dataclass QueryResult: count: int; shot_ids: list[int]; ms: float`
  - `run_query(session, q: dict) -> QueryResult`: times only `session.query(..., output="paths")`.
- `tests/conftest.py`: a session-scoped fixture `trial` → `open_repo(TRIAL_URL)` and `trial_table` → `load_shot_table(...)`.

- [ ] **Step 1: Write the failing tests.**

```python
def test_parse_query_coerces_strings():
    q = parse_query({"and": [{"index": "plasma_max_current", "lo": "800"}, {"index": "pellets", "eq": "false"}]})
    assert q == And((Range("plasma_max_current", lo=800.0), Eq("pellets", False)))

def test_parse_query_rejects_bad_value():
    with pytest.raises(ValueError):
        parse_query({"and": [{"index": "plasma_max_current", "lo": "abc"}]})
    with pytest.raises(ValueError):
        parse_query({"and": [{"index": "nope", "eq": 1}]})

@pytest.mark.network
def test_load_shot_table(trial_table):
    assert len(trial_table) == 30 and trial_table[0]["shot_id"] == 11766
    assert set(INDEXES) <= set(trial_table[0])

@pytest.mark.network
@pytest.mark.parametrize("cond,pred", [
    ({"index": "campaign", "eq": "M5"}, lambda r: r["campaign"] == "M5"),
    ({"index": "plasma_max_current", "lo": 560}, lambda r: (r["plasma_max_current"] or -1) >= 560),
    ({"index": "diagnostics", "eq": "summary"}, lambda r: "summary" in r["diagnostics"]),
    ({"index": "shot_id", "lo": 11780, "hi": 11800}, lambda r: 11780 <= r["shot_id"] < 11800),
])
def test_run_query_matches_brute_force(trial, trial_table, cond, pred):
    res = run_query(trial[1], {"and": [cond]})
    assert sorted(res.shot_ids) == [r["shot_id"] for r in trial_table if pred(r)]
    assert res.count == len(res.shot_ids) and res.ms >= 0

@pytest.mark.network
def test_run_query_zero_matches(trial):
    res = run_query(trial[1], {"and": [{"index": "campaign", "eq": "M9"}]})
    assert res.count == 0 and res.shot_ids == []
```

- [ ] **Step 2: Run them and confirm they fail.** `uv run pytest tests/test_store_query.py -v` → FAIL (import error).
- [ ] **Step 3: Implement** the Interfaces above in `app/store.py`. Shot ids come from the path: `int(path.strip("/"))`.
- [ ] **Step 4: Run them and confirm they pass.** `uv run pytest tests/test_store_query.py -v` → all pass.
- [ ] **Step 5: Commit** `git add app/__init__.py app/store.py tests/conftest.py tests/test_store_query.py && git commit -m "app: repo open, shot table and index queries"`

---

### Task 3: `app/store.py` — shot tree and signal reads

**Files:**
- Modify: `app/store.py`
- Create: `tests/test_store_shot.py`

**Interfaces:**
- Consumes: `open_repo` (Task 2).
- Produces:
  - `KEY_FACTS: list[str]`: about 15 attribute names shown on the shot panel (builder's pick; must include `shot_id`, `timestamp`, `campaign`, `plasma_max_current`, `heating`, `shot_program`, `preshot_description`, `postshot_description`).
  - `shot_tree(session, shot_id: int) -> dict` → `{"shot_id", "facts": {k: v}, "attrs": {all}, "diagnostics": [{"name", "signals": [{"name", "path", "shape", "dtype", "units", "description", "dims"}]}]}`. Signal `path` is relative to the shot (`"summary/ip"`, or `"magnetics/sub/x"` for nested groups). Raises `KeyError` if the shot is absent.
  - `downsample_minmax(x: np.ndarray, y: np.ndarray, max_points: int = 5000) -> tuple[np.ndarray, np.ndarray]`
  - `downsample_2d(z: np.ndarray, max_side: int = 400) -> np.ndarray` (strided)
  - `signal_payload(da: xr.DataArray) -> dict` (pure; no I/O) → `{"kind": "line"|"heatmap"|"none", "x", "y", "z", "x_name", "y_name", "units", "reason"}`. Lists hold `None` for NaN.
  - `read_signal(session, shot_id: int, path: str) -> dict` = `signal_payload(...)` plus `"read_ms"` and `"n_chunks"`. Opens `xr.open_zarr(session.store, group=f"{shot}/{parent}", consolidated=False)` and `.load()`s only the requested variable and its coords. Raises `KeyError` for an unknown path and lets read errors propagate.

- [ ] **Step 1: Write the failing tests.**

```python
def test_downsample_minmax_bounds():
    x = np.arange(100_000.0); y = np.sin(x)
    xs, ys = downsample_minmax(x, y, 5000)
    assert len(xs) <= 5000 and ys.max() == y.max() and ys.min() == y.min()

def test_signal_payload_nan_to_null():
    da = xr.DataArray([1.0, np.nan, 3.0], dims="time", coords={"time": [0.0, 0.1, 0.2]}, attrs={"units": "A"})
    p = signal_payload(da)
    assert p["kind"] == "line" and p["y"] == [1.0, None, 3.0] and p["x_name"] == "time" and p["units"] == "A"
    json.dumps(p, allow_nan=False)  # must not raise

def test_signal_payload_empty():
    assert signal_payload(xr.DataArray(np.zeros(0), dims="time"))["kind"] == "none"

def test_signal_payload_missing_coord():
    p = signal_payload(xr.DataArray([1.0, 2.0], dims="channel"))
    assert p["x"] == [0, 1] and p["x_name"] == "channel"

def test_signal_payload_2d_and_strings():
    assert signal_payload(xr.DataArray(np.ones((1000, 50)), dims=("time", "radius")))["kind"] == "heatmap"
    assert signal_payload(xr.DataArray(np.array(["a", "b"]), dims="c"))["kind"] == "none"

@pytest.mark.network
def test_shot_tree_matches_repo(trial):
    tree = shot_tree(trial[1], 11780)
    n = sum(len(d["signals"]) for d in tree["diagnostics"])
    expected = sum(1 for _, a in zarr.open_group(trial[1].store, path="11780", mode="r").members(max_depth=None) if isinstance(a, zarr.Array))
    assert n == expected and tree["facts"]["campaign"] == "M5"

@pytest.mark.network
def test_read_signal_matches_source(trial):
    p = read_signal(trial[1], 11780, "summary/ip")
    src = xr.open_zarr(validate.source_store(), group="level2/shots/11780.zarr/summary", consolidated=False)["ip"].values
    assert p["kind"] == "line" and np.allclose(np.array(p["y"], dtype=float), src, equal_nan=True)
    assert p["read_ms"] > 0 and p["n_chunks"] >= 1

@pytest.mark.network
def test_shot_tree_unknown(trial):
    with pytest.raises(KeyError):
        shot_tree(trial[1], 1)
```

- [ ] **Step 2: Run them and confirm they fail.** `uv run pytest tests/test_store_shot.py -v` → FAIL.
- [ ] **Step 3: Implement** the Interfaces above. In `downsample_minmax`, keep each bucket's min and max in x order.
- [ ] **Step 4: Run them and confirm they pass.** `uv run pytest tests/test_store_shot.py -v` → all pass.
- [ ] **Step 5: Commit** `git add app/store.py tests/test_store_shot.py && git commit -m "app: shot tree and signal payloads"`

---

### Task 4: `app/store.py` summary/history/indexes + `app/server.py` routes

**Files:**
- Modify: `app/store.py`
- Create: `app/server.py`, `tests/test_server.py`

**Interfaces:**
- Consumes: Tasks 2–3; root attrs from Task 1.
- Produces:
  - `summary(repo, session, url: str, table: list[dict]) -> dict` → `{"url", "spec_version", "snapshot", "n_shots", "n_groups", "n_arrays", "n_virtual_refs", "source_bytes", "counted_at", "n_commits", "computed": bool}`. Without root attrs: `n_shots = len(table)`, the other totals `None`, `computed: False`.
  - `history(repo) -> list[dict]` → newest first, `{"id", "written_at" (ISO), "message", "label"}`. `label` is `"index compaction"` for a compaction snapshot (detect by a message that isn't one of ours: ours start with "Create repository", "Add virtual refs" or "Add archive summary"); otherwise it's the message.
  - `index_info(session, table) -> list[dict]` → `{"name", "value_type", "attribute", "entries", "choices"}`. `entries` comes from `session.index_stats()`. `choices` holds the sorted distinct values for string/bool indexes (flattening `diagnostics`), and is `None` for others.
  - `create_app(url: str) -> FastAPI`. On startup: `open_repo`, `load_shot_table`, then cache `summary`/`history`/`index_info`. Routes:
    - `GET /api/summary`, `GET /api/history`, `GET /api/indexes`
    - `GET /api/shots` → the table rows (for the scatter)
    - `GET /api/query?q=<json>` → `QueryResult` as JSON; `ValueError` → 400 `{"detail"}`
    - `GET /api/shot/{shot_id}` → `shot_tree`; `KeyError` → 404
    - `GET /api/signal/{shot_id}/{path:path}` → `read_signal`; `KeyError` → 404; any other exception → 502 `{"detail": str(e)}`
    - `/` serves `app/static/index.html`; `/static` serves `app/static/`
  - `main()`: argparse `--repo` (default the full URL), `--port` (default 8000); `uvicorn.run(create_app(...))`.

- [ ] **Step 1: Write the failing tests** (`TestClient(create_app(TRIAL_URL))`, module-scoped fixture).

```python
def test_summary(client):
    s = client.get("/api/summary").json()
    assert s["n_shots"] == 30 and s["computed"] is True and s["n_commits"] >= 4

def test_indexes(client):
    idx = {i["name"]: i for i in client.get("/api/indexes").json()}
    assert set(idx) == {n for n, _, _ in SHOT_INDEXES}
    assert idx["campaign"]["choices"] == ["M5"] and "summary" in idx["diagnostics"]["choices"]

def test_query_and_bad_value_400(client):
    r = client.get("/api/query", params={"q": json.dumps({"and": [{"index": "campaign", "eq": "M5"}]})})
    assert r.status_code == 200 and r.json()["count"] == 30
    r = client.get("/api/query", params={"q": json.dumps({"and": [{"index": "min_q95", "lo": "abc"}]})})
    assert r.status_code == 400

def test_unknown_shot_404(client):
    assert client.get("/api/shot/1").status_code == 404
    assert client.get("/api/signal/11780/summary/nope").status_code == 404

def test_signal_read_failure_502(client, monkeypatch):
    monkeypatch.setattr(store, "read_signal", lambda *a: (_ for _ in ()).throw(OSError("stfc down")))
    r = client.get("/api/signal/11780/summary/ip")
    assert r.status_code == 502 and "stfc down" in r.json()["detail"]

def test_history_labels(client):
    h = client.get("/api/history").json()
    assert h[0]["label"] in ("index compaction", "Add archive summary")
    assert any(c["message"].startswith("Add virtual refs") for c in h)

def test_index_page(client):
    assert "FAIR-MAST" in client.get("/").text

def test_summary_fallback_without_root_attrs():
    repo = ic.Repository.create(ic.in_memory_storage(), spec_version=ic.SpecVersion.v3)
    s = repo.writable_session("main"); zarr.open_group(s.store, mode="w"); s.commit("Create repository")
    out = store.summary(repo, repo.readonly_session("main"), "mem://", [{"shot_id": 1}, {"shot_id": 2}])
    assert out["computed"] is False and out["n_shots"] == 2 and out["n_arrays"] is None
```

(The route must call `store.read_signal` through the module, so the monkeypatch takes effect.)

- [ ] **Step 2: Run them and confirm they fail.** `uv run pytest tests/test_server.py -v` → FAIL.
- [ ] **Step 3: Implement** the store functions and `server.py`. Write a placeholder `app/static/index.html` containing the `<title>` "FAIR-MAST · Icechunk 3"; Task 5 replaces it.
- [ ] **Step 4: Run them and confirm they pass.** `uv run pytest tests/test_server.py -v` → all pass. Then run the whole suite: `uv run pytest -v`.
- [ ] **Step 5: Commit** `git add app/store.py app/server.py app/static/index.html tests/test_server.py && git commit -m "app: FastAPI server and JSON endpoints"`

---

### Task 5: The page — `index.html`, `app.js`, `style.css`

**Files:**
- Modify: `app/static/index.html`
- Create: `app/static/app.js`, `app/static/style.css`

**Interfaces:**
- Consumes: the Task 4 endpoints exactly as defined there.
- Produces: the layout in the spec's "Page" sketch:
  - **Header strip** from `/api/summary`: shots, groups, arrays, virtual refs, TB referenced, store URL, commit count, and a History button. Show "not yet computed" for `null` totals.
  - **Query panel:** condition rows (index select → operator `=` for string/bool and `≥ / <` for numeric/timestamp → value input, or a select when `choices` is set), "+ condition", remove (✕), and presets.
  - **Scatter:** Plotly scattergl of `/api/shots` (x = timestamp, y = plasma_max_current). All shots faint grey; matches coloured by campaign. Clicking a point opens the shot.
  - **Results:** "N shots match · M ms (index query)", a table (shot, date, campaign, Ip kA, heating) paged client-side at 50 rows a page, and a row click opens the shot.
  - **Shot panel:** facts grid, then diagnostics as collapsible lists of signals (name, units, shape). Clicking a signal fetches `/api/signal/...` and draws a line or heatmap, with the caption "read via virtual refs from the STFC endpoint · {read_ms} ms · {n_chunks} chunks". It shows a loading state, plus a 502 or "not plotted: {reason}" message when needed.
  - **History panel:** a list of commits (short id, local time, label).
  - Theme tokens on `:root` with a dark mode via `prefers-color-scheme`. No 2nd-person copy anywhere.
- Presets (the builder tunes thresholds on the full repo to give tens to hundreds of shots): "M9 campaign", "Ip ≥ 800 kA with NBI" (`plasma_max_current ≥ 800` and `nbi_power_max ≥ 1`), "Shots with Thomson scattering" (`diagnostics = thomson_scattering`).

- [ ] **Step 1: Write the page files.**
- [ ] **Step 2: Syntax check.** `node --check app/static/app.js` → no output, exit 0.
- [ ] **Step 3: Run against the trial repo and smoke-test.**
`uv run python -m app.server --repo s3://em-sandbox-public/fair-mast-ic3/trial --port 8000` (in the background). Then `curl -s localhost:8000/ | grep -c plotly` → ≥ 1. Open http://localhost:8000 and check: the header numbers match `/api/summary`; the preset "Shots with Thomson scattering" shows 0 matches cleanly; "campaign = M5" shows 30; clicking shot 11780 → `summary` → `ip` draws a line with the caption; History lists the commits.
- [ ] **Step 4: Grep the copy.** `grep -niE "\byour\b|\byou\b" app/static/*` → no matches.
- [ ] **Step 5: Commit** `git add app/static && git commit -m "app: demo page"`

---

### Task 6: Finalize the full repo and check the app against it

**Files:**
- Modify: `INGESTION-PROGRESS.md` (record the totals, the finalize snapshot and how to run the app)

**Interfaces:**
- Consumes: Task 1 `finalize.py`; Task 4/5 app. Requires the full ingest (`level2_run.log` ends with `[11573/11573]`) to have finished.

- [ ] **Step 1: Confirm the ingest finished cleanly.** `tail -1 level2_run.log` → `[11573/11573] …`, with no `Traceback` in the log.
- [ ] **Step 2: Finalize.** `uv run python finalize.py --repo s3://em-sandbox-public/fair-mast-ic3/level2 --logs level2_log.csv` → prints totals (expect ≈ 11,573 shots, ≈ 179k groups, ≈ 5.42M arrays, ≈ 8.3M refs) with no mismatch line, then the compaction snapshot id.
- [ ] **Step 3: Validate the full repo.** `uv run python validate.py --repo s3://em-sandbox-public/fair-mast-ic3/level2 --n 10` and `uv run python check_indexes.py s3://em-sandbox-public/fair-mast-ic3/level2` → all pass.
- [ ] **Step 4: Run the app on the full repo.** `uv run python -m app.server`, then repeat the Task 5 Step 3 checks. Tune the preset thresholds so each returns tens to hundreds of shots, and note the startup time and a typical query time.
- [ ] **Step 5: Update `INGESTION-PROGRESS.md`** (tick 6, 7 and "Web app"; add the totals and the run command) and commit: `git add INGESTION-PROGRESS.md app/static/app.js && git commit -m "Finalize full level-2 repo; tune presets"`
