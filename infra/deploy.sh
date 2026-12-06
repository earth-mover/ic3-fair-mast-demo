#!/usr/bin/env bash
# Ships the app (app/, web/, ingest.py) and the wheel in dist/ to the demo instance through its EC2
# Instance Connect Endpoint, rebuilds the instance's .venv, writes the Caddyfile from the stack's auth
# settings, reloads Caddy and restarts the server. Modelled on ic3-hls-demo/infra/deploy.sh.
# Needs AWS credentials for the stack's account (AWS_PROFILE) and the stack selected in infra/.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

shopt -s nullglob
wheels=(dist/icechunk-*-manylinux_2_28_x86_64.whl)
[ ${#wheels[@]} -eq 1 ] || { echo "need exactly one manylinux wheel in dist/ (just build-wheel)" >&2; exit 1; }
wheel="${wheels[0]}"

iid="$(pulumi -C infra stack output instanceId)"
host="$(pulumi -C infra stack output hostname)"
region="$(pulumi -C infra config get aws:region)"
auth="$(pulumi -C infra config get basicAuth 2>/dev/null || echo true)"
app_dir=/opt/ic3-fair-mast-demo

tmp="$(mktemp -d)"
cleanup() {
  ssh -o ControlPath="$tmp/cm" -O exit "ec2-user@$iid" 2>/dev/null || true
  rm -rf "$tmp"
}
trap cleanup EXIT

# Stage exactly what gets deployed, so rsync --delete mirrors it.
git ls-files app web ingest.py pyproject.toml | rsync -a --files-from=- . "$tmp/app/"
mkdir -p "$tmp/app/dist"
cp "$wheel" "$tmp/app/dist/"
# Locked requirements without the IC3 package (its lock entry is a local path); the wheel replaces it.
uv export --frozen --no-hashes --no-emit-package icechunk --no-emit-project -o "$tmp/app/requirements-deploy.txt" >/dev/null

# The Caddyfile: basic auth or not, from the stack config (`pulumi config set basicAuth false` opens it up).
if [ "$auth" = "true" ]; then
  user="$(pulumi -C infra config get basicAuthUser 2>/dev/null || echo demo)"
  hash="$(pulumi -C infra config get basicAuthHash)"
  auth_block="$(printf '\tbasic_auth {\n\t\t%s %s\n\t}\n' "$user" "$hash")"
else
  auth_block=""
fi
printf '%s {\n\tencode zstd gzip\n%s\n\treverse_proxy 127.0.0.1:8000\n}\n' "$host" "$auth_block" > "$tmp/Caddyfile"

# A throwaway key, valid for 60 s: one master connection opens within that window, the rest reuse it.
ssh-keygen -q -t ed25519 -N '' -f "$tmp/key"
aws ec2-instance-connect send-ssh-public-key --region "$region" --instance-id "$iid" \
  --instance-os-user ec2-user --ssh-public-key "file://$tmp/key.pub" >/dev/null
ssh -i "$tmp/key" -o IdentitiesOnly=yes \
  -o UserKnownHostsFile="$tmp/known_hosts" -o StrictHostKeyChecking=accept-new \
  -o ProxyCommand="aws ec2-instance-connect open-tunnel --region $region --instance-id $iid" \
  -o ControlMaster=yes -o ControlPath="$tmp/cm" -o ControlPersist=600 \
  -fN "ec2-user@$iid"
remote=(ssh -o ControlPath="$tmp/cm" "ec2-user@$iid")

# The service user (ic3demo) only reads: world-readable regardless of the checkout's permissions.
# (Set on the staged copy: macOS's openrsync doesn't take --chmod D755,Fa+r. Excluded paths are kept by
# --delete, so the instance's .venv survives.)
chmod -R u=rwX,go=rX "$tmp/app"
rsync -az --delete --exclude='.venv/' --exclude='__pycache__/' \
  -e "ssh -o ControlPath=$tmp/cm" "$tmp/app/" "ec2-user@$iid:$app_dir/"
rsync -az -e "ssh -o ControlPath=$tmp/cm" "$tmp/Caddyfile" "ec2-user@$iid:/tmp/Caddyfile.new"

"${remote[@]}" bash -euo pipefail -s -- "$app_dir" "dist/$(basename "$wheel")" <<'REMOTE'
cd "$1"
export UV_PYTHON=3.12 UV_PYTHON_PREFERENCE=only-system
uv venv --allow-existing .venv
VIRTUAL_ENV="$PWD/.venv" uv pip install --quiet -r requirements-deploy.txt
VIRTUAL_ENV="$PWD/.venv" uv pip install --quiet --reinstall-package icechunk "$2"
.venv/bin/python -c "import icechunk; assert hasattr(icechunk.SpecVersion, 'v3'), 'not the IC3 build'; print('icechunk', icechunk.__version__)"
sudo install -m 644 /tmp/Caddyfile.new /etc/caddy/Caddyfile && rm /tmp/Caddyfile.new
sudo /usr/local/bin/caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1 || { echo "bad Caddyfile" >&2; exit 1; }
sudo systemctl reload caddy
sudo systemctl restart ic3-fair-mast-demo
for _ in $(seq 60); do
  curl -fsS -o /dev/null http://127.0.0.1:8000/api/health && { echo "server up"; exit 0; }
  sleep 2
done
echo "server not answering after 120 s" >&2
sudo journalctl -u ic3-fair-mast-demo -n 50 --no-pager >&2
exit 1
REMOTE

echo "deployed to $(pulumi -C infra stack output url) (basic auth: $auth)"
