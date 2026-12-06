#!/usr/bin/env bash
# Load the page in headless Chrome and print the app's published state.  Usage: smoke.sh '<query string>'
set -euo pipefail
OUT="${TMPDIR:-/tmp}/fair-mast-smoke"; mkdir -p "$OUT"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu \
  --user-data-dir="$OUT/profile" --virtual-time-budget=120000 --timeout=150000 \
  --dump-dom "http://127.0.0.1:${PORT:-8000}/${1:-}" 2>/dev/null > "$OUT/dom.html"
python3 - "$OUT/dom.html" <<'PY'
import html, json, re, sys
d = open(sys.argv[1]).read()
st = re.search(r'data-state="(\w+)"', d)
m = re.search(r'<pre id="demo-state" hidden="">(.*?)</pre>', d, re.S)
s = json.loads(html.unescape(m.group(1))) if m and m.group(1).strip() else {}
s.pop("totals", None)
print("data-state:", st.group(1) if st else None)
print(json.dumps(s, indent=1)[:2500])
PY
