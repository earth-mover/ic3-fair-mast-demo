#!/bin/bash
# First boot of the demo instance (Amazon Linux 2023): uv, Caddy, the service user and units.
# The app, and the real Caddyfile (with or without basic auth), arrive with `just deploy`.
# Nothing here depends on the auth settings, so changing them never replaces the instance.
# userdata.py fills in the at-sign-delimited tokens.
set -euxo pipefail

dnf install -y python3.12 rsync dnf-automatic
# Track the latest AL2023 release, so dnf-automatic finds updates (the default locks the AMI's release).
echo latest > /etc/dnf/vars/releasever
systemctl enable --now dnf-automatic-install.timer

tmp="$(mktemp -d)"
curl -fsSL -o "$tmp/uv.tgz" "https://github.com/astral-sh/uv/releases/download/@UV_VERSION@/uv-x86_64-unknown-linux-gnu.tar.gz"
echo "@UV_SHA256@  $tmp/uv.tgz" | sha256sum -c -
tar -xzf "$tmp/uv.tgz" -C "$tmp"
install -m 755 "$tmp/uv-x86_64-unknown-linux-gnu/uv" /usr/local/bin/uv

curl -fsSL -o "$tmp/caddy.tgz" "https://github.com/caddyserver/caddy/releases/download/v@CADDY_VERSION@/caddy_@CADDY_VERSION@_linux_amd64.tar.gz"
echo "@CADDY_SHA512@  $tmp/caddy.tgz" | sha512sum -c -
tar -xzf "$tmp/caddy.tgz" -C "$tmp" caddy
install -m 755 "$tmp/caddy" /usr/local/bin/caddy
rm -rf "$tmp"

useradd --system --user-group --create-home --home-dir /var/lib/caddy --shell /usr/sbin/nologin caddy
useradd --system --user-group --no-create-home --shell /usr/sbin/nologin ic3demo
install -d -o ec2-user -g ec2-user -m 755 @APP_DIR@
install -d -m 755 /etc/caddy

# Until the first deploy writes the real one: HTTPS works, the app isn't served yet.
cat > /etc/caddy/Caddyfile <<'EOF2'
@HOSTNAME@ {
	respond "Not deployed yet" 503
}
EOF2

cat > /etc/systemd/system/caddy.service <<'EOF2'
[Unit]
Description=Caddy
After=network-online.target
Wants=network-online.target

[Service]
Type=notify
User=caddy
Group=caddy
ExecStart=/usr/local/bin/caddy run --config /etc/caddy/Caddyfile
ExecReload=/usr/local/bin/caddy reload --config /etc/caddy/Caddyfile --force
TimeoutStopSec=5s
LimitNOFILE=1048576
PrivateTmp=true
ProtectSystem=full
AmbientCapabilities=CAP_NET_BIND_SERVICE

[Install]
WantedBy=multi-user.target
EOF2

# Not started until the first deploy has built the .venv.
cat > /etc/systemd/system/ic3-fair-mast-demo.service <<'EOF2'
[Unit]
Description=FAIR-MAST IC3 demo server
After=network-online.target
Wants=network-online.target
ConditionPathExists=@APP_DIR@/.venv/bin/python

[Service]
User=ic3demo
Group=ic3demo
WorkingDirectory=@APP_DIR@
ExecStart=@APP_DIR@/.venv/bin/python -m app.server --repo @REPO_URL@ --host 127.0.0.1 --port @APP_PORT@
Restart=on-failure
RestartSec=5
MemoryMax=@MEMORY_MAX@
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true

[Install]
WantedBy=multi-user.target
EOF2

systemctl daemon-reload
systemctl enable ic3-fair-mast-demo

# Caddy's ACME challenge needs the Elastic IP, which is associated after the instance starts.
token="$(curl -fsS -X PUT -H 'X-aws-ec2-metadata-token-ttl-seconds: 21600' http://169.254.169.254/latest/api/token)"
for _ in $(seq 120); do
  ip="$(curl -fsS -H "X-aws-ec2-metadata-token: $token" http://169.254.169.254/latest/meta-data/public-ipv4 || true)"
  [ "$ip" = "@PUBLIC_IP@" ] && break
  sleep 5
done
systemctl enable --now caddy
