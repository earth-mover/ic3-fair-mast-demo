#!/usr/bin/env bash
# Shell (or a command: the arguments) on the demo instance through its EC2 Instance Connect Endpoint.
# The ssh client is $IC3_DEMO_SSH, default ssh. From ic3-hls-demo/infra/ssh.sh.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

iid="$(pulumi -C infra stack output instanceId)"
region="$(pulumi -C infra config get aws:region)"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# A throwaway key, valid for 60 s: enough to authenticate.
ssh-keygen -q -t ed25519 -N '' -f "$tmp/key"
aws ec2-instance-connect send-ssh-public-key --region "$region" --instance-id "$iid" \
  --instance-os-user ec2-user --ssh-public-key "file://$tmp/key.pub" >/dev/null

read -ra client <<<"${IC3_DEMO_SSH:-ssh}"
"${client[@]}" -i "$tmp/key" -o IdentitiesOnly=yes \
  -o HostKeyAlias="$iid" -o StrictHostKeyChecking=accept-new \
  -o ProxyCommand="aws ec2-instance-connect open-tunnel --region $region --instance-id $iid" \
  "ec2-user@$iid" "$@"
