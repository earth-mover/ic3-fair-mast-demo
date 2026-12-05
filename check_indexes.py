"""Cross-check IC3 index queries against a brute-force scan of shot-group attributes."""
import sys
import zarr
import icechunk as ic
from icechunk.query import Eq, Range
from ingest import make_storage, repo_config

url = sys.argv[1] if len(sys.argv) > 1 else "s3://em-sandbox-public/fair-mast-ic3/trial"
cfg, creds = repo_config()
s = ic.Repository.open(make_storage(url, anonymous=True), config=cfg,
                       authorize_virtual_chunk_access=creds).readonly_session("main")
root = zarr.open_group(s.store, mode="r")
attrs = {f"/{n}": dict(g.attrs) for n, g in root.groups()}

def brute(pred):
    return sorted(p for p, a in attrs.items() if pred(a))

ips = sorted(a["plasma_max_current"] for a in attrs.values())
mid = ips[len(ips) // 2]
cases = [
    ("campaign=M5", Eq("campaign", "M5"), lambda a: a.get("campaign") == "M5"),
    (f"Ip>={mid:.0f}", Range("plasma_max_current", lo=mid), lambda a: a.get("plasma_max_current", -1) >= mid),
    ("diag=summary", Eq("diagnostics", "summary"), lambda a: "summary" in a["diagnostics"]),
    ("diag=thomson", Eq("diagnostics", "thomson_scattering"), lambda a: "thomson_scattering" in a["diagnostics"]),
    ("pellets=False", Eq("pellets", False), lambda a: a.get("pellets") is False),
    ("shot 11780..11800", Range("shot_id", lo=11780, hi=11800), lambda a: 11780 <= a["shot_id"] < 11800),
    ("2005-01-14..", Range("timestamp", lo="2005-01-14T00:00:00"), lambda a: a["timestamp"] >= "2005-01-14T00:00:00"),
    ("M5 & Ip>=mid", Eq("campaign", "M5") & Range("plasma_max_current", lo=mid),
     lambda a: a.get("campaign") == "M5" and a.get("plasma_max_current", -1) >= mid),
]
ok = True
for name, q, pred in cases:
    got, want = sorted(s.query(q)), brute(pred)
    flag = "OK " if got == want else "MISMATCH"
    ok &= got == want
    print(f"{flag} {name:22s} index={len(got):3d} brute={len(want):3d}")
print("diagnostics seen:", sorted({d for a in attrs.values() for d in a["diagnostics"]}))
sys.exit(0 if ok else 1)
