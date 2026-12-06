#!/usr/bin/env bash
# Copy the icechunk-js browser build into web/vendor/icechunk.
# Build it first in the IC3 worktree:  just js-build-browser release
set -euo pipefail
SRC="${1:-/Volumes/build/worktrees/private-icechunk-ic3}"
JS="$SRC/icechunk-js"
DST="$(cd "$(dirname "$0")/.." && pwd)/web/vendor/icechunk"
rm -rf "$DST" && mkdir -p "$DST/wasm-bindgen/web"
cp "$JS"/{web.mjs,web-init.mjs,fetch-storage-backend.mjs,http-virtual-chunks.mjs} "$DST/"
cp "$JS"/wasm-bindgen/web/{icechunk_js.js,icechunk_js_bg.wasm} "$DST/wasm-bindgen/web/"
cp "$SRC/LICENSE" "$DST/LICENSE" 2>/dev/null || true
echo "$(git -C "$SRC" describe --tags --always) $(git -C "$SRC" rev-parse HEAD)" > "$DST/VERSION"
du -sh "$DST"; cat "$DST/VERSION"
