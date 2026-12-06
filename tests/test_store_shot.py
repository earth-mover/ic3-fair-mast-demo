import json

import numpy as np
import pytest
import xarray as xr
import zarr

import validate
from app.store import (
    KEY_FACTS,
    downsample_minmax,
    read_signal,
    shot_tree,
    signal_payload,
)


def test_downsample_minmax_bounds():
    x = np.arange(100_000.0)
    y = np.sin(x)
    xs, ys = downsample_minmax(x, y, 5000)
    assert len(xs) <= 5000 and ys.max() == y.max() and ys.min() == y.min()
    assert np.all(np.diff(xs) >= 0)


def test_downsample_minmax_short_input_unchanged():
    x, y = np.arange(10.0), np.arange(10.0) * 2
    xs, ys = downsample_minmax(x, y, 5000)
    assert np.array_equal(xs, x) and np.array_equal(ys, y)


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
    p = signal_payload(xr.DataArray(np.ones((1000, 50)), dims=("time", "radius")))
    assert p["kind"] == "heatmap" and len(p["z"]) <= 400 and len(p["z"][0]) <= 400
    assert len(p["x"]) == len(p["z"][0]) and len(p["y"]) == len(p["z"])
    assert signal_payload(xr.DataArray(np.array(["a", "b"]), dims="c"))["kind"] == "none"


def test_key_facts_include_required():
    for k in ["shot_id", "timestamp", "campaign", "plasma_max_current", "heating",
              "shot_program", "preshot_description", "postshot_description"]:
        assert k in KEY_FACTS


@pytest.mark.network
def test_shot_tree_matches_repo(trial):
    tree = shot_tree(trial[1], 11780)
    n = sum(len(d["signals"]) for d in tree["diagnostics"])
    expected = sum(
        1 for _, a in zarr.open_group(trial[1].store, path="11780", mode="r").members(max_depth=None)
        if isinstance(a, zarr.Array)
    )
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


@pytest.mark.network
def test_read_signal_unknown_path(trial):
    with pytest.raises(KeyError):
        read_signal(trial[1], 11780, "summary/nope")


@pytest.mark.network
def test_read_signal_does_not_open_whole_group(trial, monkeypatch):
    # Opening a diagnostic group with xarray loads every coordinate in it (20 s for magnetics).
    def boom(*a, **k):
        raise AssertionError("read_signal opened the whole group with xr.open_zarr")
    monkeypatch.setattr(xr, "open_zarr", boom)
    p = read_signal(trial[1], 11780, "summary/ip")
    assert p["kind"] == "line" and len(p["y"]) == 533


@pytest.mark.network
def test_read_signal_2d_matches_source(trial):
    p = read_signal(trial[1], 11780, "equilibrium/f")  # stored (psi_norm, time)
    ds = xr.open_zarr(validate.source_store(), group="level2/shots/11780.zarr/equilibrium", consolidated=False)
    src = ds["f"].transpose("psi_norm", "time")
    assert p["x_name"] == "time" and p["y_name"] == "psi_norm"
    assert np.allclose(np.array(p["x"], dtype=float), src["time"].values)
    assert np.allclose(np.array(p["z"], dtype=float), src.values, equal_nan=True)
