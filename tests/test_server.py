"""The demo server: serves the page and reads signals with IC3 Python."""

import json

import pytest
from fastapi.testclient import TestClient

from app.server import create_app
from tests.conftest import TRIAL_URL

pytestmark = pytest.mark.network


@pytest.fixture(scope="module")
def client():
    with TestClient(create_app(TRIAL_URL)) as c:
        yield c


def test_serves_the_page(client):
    r = client.get("/")
    assert r.status_code == 200 and "FAIR-MAST" in r.text
    assert client.get("/app.js").status_code == 200


def test_signal_1d_matches_source(client):
    r = client.get("/api/signal/11780/summary/ip")
    assert r.status_code == 200
    p = r.json()
    assert p["kind"] == "line" and p["x_name"] == "time"
    assert len(p["y"]) == 533 and max(v for v in p["y"] if v is not None) == 584862.0
    assert p["read_ms"] > 0 and p["n_chunks"] == 1
    json.dumps(p, allow_nan=False)


@pytest.mark.parametrize("path,other", [
    ("equilibrium/f", "psi_norm"),                         # stored (psi_norm, time)
    ("equilibrium/flux_loop_measured", "n_flux_loop"),     # stored (time, n_flux_loop)
])
def test_signal_2d_puts_time_on_x(client, path, other):
    p = client.get(f"/api/signal/11780/{path}").json()
    assert p["kind"] == "heatmap"
    assert p["x_name"] == "time" and p["y_name"] == other
    assert len(p["z"]) == len(p["y"]) and len(p["z"][0]) == len(p["x"])


def test_unknown_signal_is_404(client):
    assert client.get("/api/signal/11780/summary/no_such_signal").status_code == 404


def test_unknown_shot_is_404(client):
    assert client.get("/api/signal/999999/summary/ip").status_code == 404


def test_bad_shot_id_is_422(client):
    assert client.get("/api/signal/abc/summary/ip").status_code == 422
