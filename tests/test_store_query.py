import pytest
from icechunk.query import And, Eq, Range

from app.store import INDEXES, parse_query, run_query


def test_parse_query_coerces_strings():
    q = parse_query({"and": [{"index": "plasma_max_current", "lo": "800"}, {"index": "pellets", "eq": "false"}]})
    assert q == And((Range("plasma_max_current", lo=800.0), Eq("pellets", False)))


def test_parse_query_single_condition_is_not_wrapped():
    assert parse_query({"and": [{"index": "campaign", "eq": "M9"}]}) == Eq("campaign", "M9")


def test_parse_query_rejects_bad_value():
    with pytest.raises(ValueError):
        parse_query({"and": [{"index": "plasma_max_current", "lo": "abc"}]})
    with pytest.raises(ValueError):
        parse_query({"and": [{"index": "nope", "eq": 1}]})
    with pytest.raises(ValueError):
        parse_query({"and": []})


@pytest.mark.network
def test_load_shot_table(trial_table):
    assert len(trial_table) == 30 and trial_table[0]["shot_id"] == 11766
    assert set(INDEXES) <= set(trial_table[0])


@pytest.mark.network
@pytest.mark.parametrize(
    "cond,pred",
    [
        ({"index": "campaign", "eq": "M5"}, lambda r: r["campaign"] == "M5"),
        ({"index": "plasma_max_current", "lo": 560}, lambda r: (r["plasma_max_current"] or -1) >= 560),
        ({"index": "diagnostics", "eq": "summary"}, lambda r: "summary" in r["diagnostics"]),
        ({"index": "shot_id", "lo": 11780, "hi": 11800}, lambda r: 11780 <= r["shot_id"] < 11800),
    ],
)
def test_run_query_matches_brute_force(trial, trial_table, cond, pred):
    res = run_query(trial[1], {"and": [cond]})
    assert sorted(res.shot_ids) == [r["shot_id"] for r in trial_table if pred(r)]
    assert res.count == len(res.shot_ids) and res.ms >= 0


@pytest.mark.network
def test_run_query_zero_matches(trial):
    res = run_query(trial[1], {"and": [{"index": "campaign", "eq": "M9"}]})
    assert res.count == 0 and res.shot_ids == []
