# Public deployment plan (not started)

Status: **deployed 2026-12-06** following the `ic3-hls-demo` pattern (below). Instance up at
https://51-24-244-173.sslip.io (basic auth). The sections after "As built" are the earlier proposal, kept
for the record.

## As built (Seba's ic3-hls-demo pattern, in eu-west-2)

- `infra/`: Pulumi (Python, uv) stack `sandbox`, adapted from `earth-mover/ic3-hls-demo/infra`:
  one `m7i.large` Amazon Linux 2023 instance in the default VPC, Elastic IP, Caddy serving
  `https://<eip>.sslip.io` (Let's Encrypt) and proxying to `python -m app.server` on 127.0.0.1:8000
  (systemd `ic3-fair-mast-demo`, `MemoryMax=7G`), SSH only through an EC2 Instance Connect Endpoint,
  IMDSv2, an instance role that can only read the store's prefix. Default tags as in Seba's stacks.
- Differences from Seba's: region eu-west-2; read-only role; **basic auth is a stack setting applied by
  `just deploy`** (it writes the Caddyfile), so `just auth false` opens it up without replacing the instance.
- State: S3 backend `s3://em-sandbox-pulumi-state/ic3-fair-mast-demo` (private, versioned, eu-west-2),
  set in `infra/Pulumi.yaml`. Secrets use a passphrase kept in the macOS keychain
  (`ic3-fair-mast-demo-pulumi`); the basic-auth password is in the keychain too
  (`ic3-fair-mast-demo-basic-auth`), and in the stack as an encrypted secret.
- Wheel: `just build-wheel` (manylinux_2_28 x86_64 in Docker, Seba's image and pins; caches on
  `/Volumes/build`). App: `just deploy`. Other recipes: `just preview|up|url|ssh|auth`.
- Teardown: `pulumi -C infra destroy --stack sandbox` (then the state bucket, if nothing else uses it).

## Goal

A public `https://` link the FAIR-MAST archive manager (and others) can open in any browser, with no
local setup. The app is `app/server.py`: it serves `web/` and `GET /api/signal/...`, reading signals
with IC3 Python built from `ic3-pre2` (which races STFC's addresses; browsers can't).

## Plan

- **Where:** Earthmover AWS sandbox, account 202533535508 (SSO profile `sandbox-202533535508`),
  **eu-west-2 (London)**: STFC is at RAL in Oxfordshire and the most important visitors are in the UK,
  so the server, the store and the visitors are all a few ms apart. Every resource tagged
  `BillingCategory=RnD`.
- **Server:** one EC2 instance, Graviton `t4g.small` (~$12/month), running
  `uv run python -m app.server --host 0.0.0.0 --port 8000` under systemd.
- **IC3 wheel:** a Linux (aarch64) build of the private IC3 at `ic3-pre2`.
  - Build it on the instance itself: temporarily use a bigger instance type (e.g. `c7g.xlarge`) for the
    ~20 min Rust compile, then resize down. Cross-building under emulation on the Mac is much slower.
  - Copy the `ic3-pre2` source to the instance (e.g. `git archive ic3-pre2`), so the instance needs no
    GitHub access to the private repo.
- **HTTPS / URL:** a CloudFront distribution in front of the instance → `https://<id>.cloudfront.net`.
  - The instance only accepts traffic from CloudFront (security group on the CloudFront origin-facing
    prefix list).
  - `/api/signal/*` responses can be cached (signals in a fixed snapshot never change); `/` and static
    files with short TTLs while iterating.
- **Data access needs nothing new:** the store has been copied to `s3://em-sandbox-public-eu/fair-mast-ic3/level2`
  (eu-west-2; public read, CORS rule, versioned, tagged) and validated; the app and server default to it.
  STFC is public.
- **Teardown:** delete the distribution, the instance, its security group (and any EBS volume).

## Open questions (for the user)

1. EC2 + CloudFront in the sandbox, or a managed option (App Runner, Fly.io) that needs a container
   build instead of looking after an instance?
2. How long it stays up: just for the meeting with the archive manager, or indefinitely?

## Alternatives considered

- CloudFront or a byte proxy directly in front of STFC, keeping signal reads in the browser: rejected
  in favour of reading signals on our own server (reuses tested IC3 Python code, which already handles
  the dead addresses).
