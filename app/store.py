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
