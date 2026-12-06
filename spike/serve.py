"""Throwaway spike server: static files + /repo/<prefix>/... proxied to em-sandbox-public (no bucket CORS needed)."""
import http.server, sys, urllib.request, urllib.error
from pathlib import Path

ROOT = Path(__file__).parent
WASM = Path("/Volumes/build/worktrees/private-icechunk-ic3/icechunk-js")
S3 = "https://em-sandbox-public.s3.us-east-1.amazonaws.com/"

class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        p = path.split("?", 1)[0]
        if p.startswith("/icechunk-js/"):
            return str(WASM / p[len("/icechunk-js/"):])
        return str(ROOT / p.lstrip("/"))

    def do_GET(self):
        if self.path.startswith("/?list-type="):  # fetch storage lists at the origin root
            self.path = "/s3/" + self.path[1:].replace("prefix=s3%2F", "prefix=", 1)
        if self.path.startswith("/s3/"):
            req = urllib.request.Request(S3 + self.path[len("/s3/"):])
            if "Range" in self.headers:
                req.add_header("Range", self.headers["Range"])
            try:
                with urllib.request.urlopen(req) as r:
                    body, status, hdrs = r.read(), r.status, r.headers
            except urllib.error.HTTPError as e:
                body, status, hdrs = e.read(), e.code, e.headers
            if "list-type=" in self.path:  # make keys match the /s3/ prefix the page sees
                body = body.replace(b"<Key>", b"<Key>s3/")
            self.send_response(status)
            for k in ("Content-Type", "ETag", "Last-Modified", "Content-Range"):
                if hdrs.get(k):
                    self.send_header(k, hdrs[k])
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def guess_type(self, path):
        return "application/wasm" if str(path).endswith(".wasm") else super().guess_type(path)

http.server.ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8765), H).serve_forever()
