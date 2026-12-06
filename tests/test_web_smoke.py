"""Load the app (served by the demo server) in headless Chrome against the full repo."""

import html
import json
import re
import shutil
import socket
import subprocess
import threading
import time
import urllib.parse
from pathlib import Path

import pytest
import uvicorn

from app.server import create_app
from app.store import load_shot_table, open_repo

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
FULL_URL = "s3://em-sandbox-public/fair-mast-ic3/level2"

pytestmark = [
    pytest.mark.network,
    pytest.mark.skipif(not Path(CHROME).exists(), reason="needs Google Chrome"),
]


@pytest.fixture(scope="module")
def server():
    """The real demo server (static page + signal API) on a free port."""
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    srv = uvicorn.Server(uvicorn.Config(create_app(FULL_URL), host="127.0.0.1", port=port, log_level="warning"))
    threading.Thread(target=srv.run, daemon=True).start()
    for _ in range(300):
        if srv.started:
            break
        time.sleep(0.1)
    yield f"http://127.0.0.1:{port}/"
    srv.should_exit = True


@pytest.fixture(scope="module")
def full():
    _, session = open_repo(FULL_URL)
    return session, load_shot_table(session)


def page_state(base: str, tmp_path: Path, **params) -> tuple[str | None, dict]:
    query = urllib.parse.urlencode({k: json.dumps(v) if k == "q" else v for k, v in params.items()})
    profile = tmp_path / "chrome"
    try:
        dom = subprocess.run(
            [CHROME, "--headless=new", "--disable-gpu", f"--user-data-dir={profile}",
             "--virtual-time-budget=120000", "--timeout=150000", "--dump-dom", f"{base}?{query}"],
            capture_output=True, text=True, timeout=240,
        ).stdout
    finally:
        shutil.rmtree(profile, ignore_errors=True)
    st = re.search(r'data-state="(\w+)"', dom)
    m = re.search(r'<pre id="demo-state" hidden="">(.*?)</pre>', dom, re.S)
    return (st.group(1) if st else None), (json.loads(html.unescape(m.group(1))) if m and m.group(1) else {})


def test_page_queries_and_plots_from_full_repo(server, full, tmp_path):
    session, table = full
    cond = [{"index": "campaign", "eq": "M9"}, {"index": "plasma_max_current", "lo": 800}]
    phase, s = page_state(server, tmp_path, q=cond, shot=30421, signal="summary/ip")

    assert phase == "ready", s.get("error")
    assert s["n_records"] == len(table) == s["totals"]["n_shots"] == 11573
    assert s["commits"] >= 118

    expected = sum(1 for r in table if r["campaign"] == "M9" and (r["plasma_max_current"] or -1e9) >= 800)
    assert s["count"] == expected

    assert s["shot"] == 30421
    assert {"summary", "thomson_scattering", "magnetics"} <= set(s["diagnostics"])
    assert s["signal"] == "summary/ip" and s["plotted"] is True
    assert s["kind"] == "line" and s["shape"] == [767]


def test_page_plots_2d_signal(server, tmp_path):
    phase, s = page_state(server, tmp_path, shot=30421, signal="thomson_scattering/t_e")
    assert phase == "ready", s.get("error")
    assert s["plotted"] is True and s["kind"] == "heatmap" and s["shape"] == [120, 283]
