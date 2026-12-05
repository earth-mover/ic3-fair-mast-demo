import icechunk as ic
import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq
import pytest
import zarr

from finalize import count_nodes, logged_refs, source_bytes


@pytest.fixture
def mem_repo():
    repo = ic.Repository.create(ic.in_memory_storage(), spec_version=ic.SpecVersion.v3)
    s = repo.writable_session("main")
    root = zarr.open_group(s.store, mode="w")
    one = root.create_group("1")
    summ = one.create_group("summary")
    summ.create_array("ip", data=np.arange(3.0))
    summ.create_array("time", data=np.arange(3.0))
    one.create_group("magnetics").create_group("sub").create_array("x", data=np.arange(2))
    root.create_group("2").create_group("summary").create_array("ip", data=np.arange(4.0))
    s.commit("fixture")
    return repo


def test_count_nodes(mem_repo):
    shots, groups, arrays = count_nodes(mem_repo.readonly_session("main"))
    assert shots == {1, 2}
    assert groups == 2 + 4  # shot groups + summary, magnetics, magnetics/sub, summary
    assert arrays == 4


def test_logged_refs(tmp_path):
    p = tmp_path / "log.csv"
    p.write_text(
        "batch_start_shot,n_shots,n_refs,fetch_s,write_s,commit_s,snapshot\n"
        "1,10,500,1,1,1,A\n11,10,700,1,1,1,B\n"
    )
    assert logged_refs([p]) == 1200


def test_source_bytes(tmp_path):
    pq.write_table(pa.table({"shot": [1, 2, 3], "total_bytes": [10, 20, 40]}), tmp_path / "s.parquet")
    assert source_bytes(tmp_path / "s.parquet", {1, 3}) == 50
