"""Everything the demo app reads from the FAIR-MAST Icechunk 3 repository (read-only)."""

import time
from dataclasses import dataclass
from typing import Any

import icechunk as ic
from icechunk.query import And, Eq, Query, Range

from ingest import SHOT_INDEXES, make_storage, repo_config

# index name -> (value type, shot-group attribute)
INDEXES: dict[str, tuple[str, str]] = {name: (vt, ptr.lstrip("/")) for name, vt, ptr in SHOT_INDEXES}


def open_repo(url: str) -> tuple[ic.Repository, ic.Session]:
    """Anonymous, read-only session on `main`."""
    cfg, creds = repo_config()
    repo = ic.Repository.open(make_storage(url, anonymous=True), config=cfg,
                              authorize_virtual_chunk_access=creds)
    return repo, repo.readonly_session("main")


def shot_id_of(path: str) -> int:
    return int(path.strip("/"))


def load_shot_table(session: ic.Session) -> list[dict[str, Any]]:
    """One row per shot: every indexed attribute (by index name) plus `path`."""
    rows = []
    for path, doc in session.query(Range("shot_id"), output="records"):
        attrs = doc.get("attributes", {})
        row = {name: attrs.get(attr) for name, (_, attr) in INDEXES.items()}
        row["path"] = path
        rows.append(row)
    return sorted(rows, key=lambda r: r["shot_id"])


def _coerce(index: str, value: Any) -> Any:
    vt = INDEXES[index][0]
    try:
        if vt == "int64":
            return int(value)
        if vt == "float64":
            return float(value)
        if vt == "bool":
            if isinstance(value, bool):
                return value
            s = str(value).strip().lower()
            if s in ("true", "false"):
                return s == "true"
            raise ValueError(value)
        return str(value)  # string, timestamp (ISO)
    except (TypeError, ValueError):
        raise ValueError(f"{value!r} is not a valid {vt} value for index {index!r}") from None


def parse_query(q: dict) -> Query:
    conds = q.get("and") if isinstance(q, dict) else None
    if not conds:
        raise ValueError("query needs at least one condition: {'and': [...]}")
    parts: list[Query] = []
    for c in conds:
        index = c.get("index")
        if index not in INDEXES:
            raise ValueError(f"unknown index {index!r}")
        if "eq" in c:
            parts.append(Eq(index, _coerce(index, c["eq"])))
        elif "lo" in c or "hi" in c:
            lo = _coerce(index, c["lo"]) if c.get("lo") not in (None, "") else None
            hi = _coerce(index, c["hi"]) if c.get("hi") not in (None, "") else None
            parts.append(Range(index, lo=lo, hi=hi))
        else:
            raise ValueError(f"condition on {index!r} needs 'eq' or 'lo'/'hi'")
    return parts[0] if len(parts) == 1 else And(tuple(parts))


@dataclass
class QueryResult:
    count: int
    shot_ids: list[int]
    ms: float


def run_query(session: ic.Session, q: dict) -> QueryResult:
    query = parse_query(q)
    t = time.perf_counter()
    paths = session.query(query, output="paths")
    ms = (time.perf_counter() - t) * 1e3
    ids = sorted(shot_id_of(p) for p in paths)
    return QueryResult(count=len(ids), shot_ids=ids, ms=round(ms, 2))


# ---------------------------------------------------------------- shot tree and signals
import math  # noqa: E402

import numpy as np  # noqa: E402
import xarray as xr  # noqa: E402
import zarr  # noqa: E402

KEY_FACTS: list[str] = [
    "shot_id", "timestamp", "campaign", "shot_program", "plasma_max_current",
    "plasma_time_avg_current", "generic_min_q95", "heating", "nbi_power_max_power",
    "thomson_temp_max", "thomson_density_max", "plasma_shape", "current_range",
    "pellets", "preshot_description", "postshot_description", "shot_physicist",
]
MAX_POINTS = 5000
MAX_SIDE = 400


def _shot_group(session: ic.Session, shot_id: int) -> zarr.Group:
    try:
        return zarr.open_group(session.store, path=str(shot_id), mode="r")
    except (FileNotFoundError, KeyError, zarr.errors.GroupNotFoundError) as e:
        raise KeyError(f"shot {shot_id} not in repository") from e


def shot_tree(session: ic.Session, shot_id: int) -> dict:
    g = _shot_group(session, shot_id)
    attrs = dict(g.attrs)
    diags: dict[str, list[dict]] = {}
    for path, node in g.members(max_depth=None):
        top = path.split("/", 1)[0]
        if not isinstance(node, zarr.Array):
            diags.setdefault(top, [])
            continue
        a = node.attrs
        diags.setdefault(top, []).append({
            "name": path.rsplit("/", 1)[-1],
            "path": path,
            "shape": list(node.shape),
            "dtype": str(node.dtype),
            "units": a.get("units"),
            "description": a.get("description"),
            "dims": list(node.metadata.dimension_names or []),
        })
    return {
        "shot_id": shot_id,
        "facts": {k: attrs.get(k) for k in KEY_FACTS if attrs.get(k) is not None},
        "attrs": attrs,
        "diagnostics": [
            {"name": d, "signals": sorted(sigs, key=lambda s: s["path"])}
            for d, sigs in sorted(diags.items())
        ],
    }


def downsample_minmax(x: np.ndarray, y: np.ndarray, max_points: int = MAX_POINTS) -> tuple[np.ndarray, np.ndarray]:
    """Keep each bucket's min and max (in x order) so peaks survive downsampling."""
    n = len(y)
    if n <= max_points:
        return x, y
    keep: list[int] = []
    for idx in np.array_split(np.arange(n), max_points // 2):
        seg = y[idx]
        if np.all(np.isnan(seg)):
            keep.append(int(idx[0]))
            continue
        lo, hi = int(idx[np.nanargmin(seg)]), int(idx[np.nanargmax(seg)])
        keep.extend(sorted({lo, hi}))
    k = np.array(keep)
    return x[k], y[k]


def downsample_2d(z: np.ndarray, max_side: int = MAX_SIDE) -> np.ndarray:
    return z[:: max(1, math.ceil(z.shape[0] / max_side)), :: max(1, math.ceil(z.shape[1] / max_side))]


def _json_list(a: np.ndarray) -> list:
    """ndarray -> nested lists with NaN/inf as None (strict JSON)."""
    def clean(v):
        if isinstance(v, list):
            return [clean(i) for i in v]
        if isinstance(v, float) and not math.isfinite(v):
            return None
        return v
    return clean(np.asarray(a).tolist())


def _axis(da: xr.DataArray, dim: str) -> np.ndarray:
    if dim in da.coords and da.coords[dim].ndim == 1 and np.asarray(da.coords[dim]).dtype.kind in "biuf":
        return np.asarray(da.coords[dim].values)
    return np.arange(da.sizes[dim])


def signal_payload(da: xr.DataArray) -> dict:
    out = {"kind": "none", "x": None, "y": None, "z": None, "x_name": None, "y_name": None,
           "units": da.attrs.get("units"), "reason": None}
    if da.dtype.kind not in "biuf":
        out["reason"] = f"{da.dtype} values are not plotted"
    elif da.size == 0:
        out["reason"] = "empty array"
    elif da.ndim == 1:
        dim = da.dims[0]
        x, y = downsample_minmax(_axis(da, dim), np.asarray(da.values, dtype=float))
        out.update(kind="line", x=_json_list(x), y=_json_list(y), x_name=dim)
    elif da.ndim == 2:
        # a time-like dimension goes on x when there is one
        if "time" in str(da.dims[0]).lower() and "time" not in str(da.dims[1]).lower():
            da = da.transpose()
        ydim, xdim = da.dims
        sy = max(1, math.ceil(da.sizes[ydim] / MAX_SIDE))
        sx = max(1, math.ceil(da.sizes[xdim] / MAX_SIDE))
        out.update(kind="heatmap", x=_json_list(_axis(da, xdim)[::sx]), y=_json_list(_axis(da, ydim)[::sy]),
                   z=_json_list(downsample_2d(np.asarray(da.values, dtype=float))), x_name=xdim, y_name=ydim)
    else:
        out["reason"] = f"{da.ndim}-D arrays are not plotted"
    return out


def _coord(grp: zarr.Group, parent: str, dim: str, length: int) -> np.ndarray | None:
    try:
        c = grp[f"{parent}/{dim}" if parent else dim]
    except KeyError:
        return None
    if isinstance(c, zarr.Array) and c.ndim == 1 and c.shape[0] == length and c.dtype.kind in "biuf":
        return c[:]
    return None


def read_signal(session: ic.Session, shot_id: int, path: str) -> dict:
    """Read one signal and its own dimension coordinates (not the whole diagnostic group)."""
    parent, _, name = path.rpartition("/")
    grp = _shot_group(session, shot_id)
    try:
        arr = grp[path]
    except KeyError as e:
        raise KeyError(f"no signal {path!r} in shot {shot_id}") from e
    if not isinstance(arr, zarr.Array):
        raise KeyError(f"{path!r} in shot {shot_id} is a group, not a signal")
    n_chunks = math.prod(math.ceil(s / c) for s, c in zip(arr.shape, arr.chunks)) if arr.shape else 1
    dims = list(arr.metadata.dimension_names or [f"dim_{i}" for i in range(arr.ndim)])
    t = time.perf_counter()
    values = arr[...]
    coords = {}
    for d, n in zip(dims, arr.shape):
        if d != name and (c := _coord(grp, parent, d, n)) is not None:
            coords[d] = c
    da = xr.DataArray(values, dims=dims, coords=coords, attrs=dict(arr.attrs), name=name)
    da = xr.decode_cf(da.to_dataset())[name]  # _FillValue / scale_factor / time units, as open_zarr would
    read_ms = (time.perf_counter() - t) * 1e3
    return {**signal_payload(da), "read_ms": round(read_ms, 1), "n_chunks": n_chunks}
