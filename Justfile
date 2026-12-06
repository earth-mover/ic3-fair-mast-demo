# IC3 checkout to build the Linux wheel from (whatever revision is checked out there: ic3-pre2).
icechunk := "/Volumes/build/worktrees/private-icechunk-ic3"
# Build caches (rust toolchain, crates, target dir) on the external build drive.
cache := "/Volumes/build/docker-cache/ic3-fair-mast-demo"

# manylinux_2_28 (glibc 2.28) runs on Amazon Linux 2023. Same image and pins as ic3-hls-demo.
image := "quay.io/pypa/manylinux_2_28_x86_64:2026.11.01-2@sha256:7e41b1c7fd64dfc69703a1124b43c404382973ee06ec5d764b85c34d2221fded"
rust := "stable"
maturin := "1.11.5"

# Sandbox credentials and the stack's secrets passphrase (macOS keychain) for every pulumi call.
export AWS_PROFILE := env("AWS_PROFILE", "sandbox-202533535508")
export PULUMI_CONFIG_PASSPHRASE := `security find-generic-password -s ic3-fair-mast-demo-pulumi -a passphrase -w 2>/dev/null || true`

default:
    @just --list

# What `just up` would change in AWS
preview:
    pulumi -C infra preview --stack sandbox

# Create or update the instance and its network/IAM (then `just deploy` ships the app)
up:
    pulumi -C infra up --stack sandbox

# The demo's URL and the basic-auth login (password from the keychain)
url:
    @echo "$(pulumi -C infra stack output url --stack sandbox)  user: $(pulumi -C infra config get basicAuthUser --stack sandbox)  password: $(security find-generic-password -s ic3-fair-mast-demo-basic-auth -a demo -w)"

# Open the demo to anyone with the link (no basic auth), or close it again: just auth false|true
auth on:
    pulumi -C infra config set basicAuth {{ on }} --stack sandbox
    infra/deploy.sh

# Release manylinux x86_64 wheel of icechunk-python into dist/, built in docker (emulated on Apple silicon)
build-wheel:
    #!/usr/bin/env bash
    set -euo pipefail
    src="$(realpath "{{ icechunk }}")"
    test -f "$src/icechunk-python/pyproject.toml" || { echo "no icechunk checkout at $src" >&2; exit 1; }
    mkdir -p dist "{{ cache }}"/{rustup,cargo,target}
    docker run --rm --platform linux/amd64 \
      -v "$src:/src:ro" \
      -v "$PWD/dist:/out" \
      -v "{{ cache }}/rustup:/rustup" \
      -v "{{ cache }}/cargo:/cargo" \
      -v "{{ cache }}/target:/target" \
      -e RUSTUP_HOME=/rustup -e CARGO_HOME=/cargo -e CARGO_TARGET_DIR=/target \
      -e HOST_UID="$(id -u)" -e HOST_GID="$(id -g)" \
      "{{ image }}" bash -euo pipefail -c '
        export PATH=/cargo/bin:$PATH
        command -v rustup >/dev/null ||
          curl --proto =https --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain none --no-modify-path
        rustup toolchain install {{ rust }} --profile minimal
        rustup default {{ rust }}
        python=/opt/python/cp312-cp312/bin/python
        "$python" -m pip install --quiet --root-user-action=ignore "maturin=={{ maturin }}"
        cd /src/icechunk-python
        "$python" -m maturin build --release --compatibility manylinux_2_28 -i "$python" --out /tmp/wheels
        cp /tmp/wheels/*.whl /out/
        chown "$HOST_UID:$HOST_GID" /out/*.whl
      '
    ls -l dist/*.whl

# Ship the app and the wheel in dist/ to the demo instance, rebuild its .venv, write the Caddy config, restart
deploy:
    infra/deploy.sh

# Shell (or a command) on the demo instance, through its EC2 Instance Connect Endpoint; client: $IC3_DEMO_SSH
ssh *args:
    infra/ssh.sh {{ args }}
