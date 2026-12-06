"""Renders user-data.sh: fills its @NAME@ tokens. Same tool pins as ic3-hls-demo."""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass
from pathlib import Path

TEMPLATE = Path(__file__).with_name("user-data.sh")

UV_VERSION = "0.13.7"
UV_SHA256 = "c5221ff41b7892bfc223543883600125f6a47fe845093e0f5bdff4f359196d83"
CADDY_VERSION = "2.11.9"
CADDY_SHA512 = (
    "0e85544340290a16ce4bfb76fe7d65e9de1bf3a6e67f5ccfff30b30d27ea4c73"
    "e078077b7bf3e58ae60b6b12e44327705287059c775bca5782e8ee85ea7edd75"
)
APP_DIR = "/opt/ic3-fair-mast-demo"
APP_PORT = 8000


@dataclass(frozen=True)
class Params:
    hostname: str
    public_ip: str
    repo_url: str
    memory_max: str


def render(p: Params) -> str:
    values = {k.upper(): v for k, v in asdict(p).items()} | {
        "UV_VERSION": UV_VERSION,
        "UV_SHA256": UV_SHA256,
        "CADDY_VERSION": CADDY_VERSION,
        "CADDY_SHA512": CADDY_SHA512,
        "APP_DIR": APP_DIR,
        "APP_PORT": str(APP_PORT),
    }
    return re.sub(r"@([A-Z0-9_]+)@", lambda m: values[m.group(1)], TEMPLATE.read_text())
