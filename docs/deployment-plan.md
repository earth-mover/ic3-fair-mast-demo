# Public deployment plan (not started)

Status: proposed 2026-12-06, parked until the app UI is settled. Nothing has been created yet.

## Goal

A public `https://` link the FAIR-MAST archive manager (and others) can open in any browser, with no
local setup. The app is `app/server.py`: it serves `web/` and `GET /api/signal/...`, reading signals
with IC3 Python built from `ic3-pre2` (which races STFC's addresses; browsers can't).

## Plan

- **Where:** Earthmover AWS sandbox, account 202533535508 (SSO profile `sandbox-202533535508`),
  us-east-1. Every resource tagged `BillingCategory=RnD`.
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
- **Data access needs nothing new:** the repo is public-read on `em-sandbox-public` (CORS rule already
  applied); STFC is public.
- **Teardown:** delete the distribution, the instance, its security group (and any EBS volume).

## Open questions (for the user)

1. EC2 + CloudFront in the sandbox, or a managed option (App Runner, Fly.io) that needs a container
   build instead of looking after an instance?
2. How long it stays up: just for the meeting with the archive manager, or indefinitely?

## Alternatives considered

- CloudFront or a byte proxy directly in front of STFC, keeping signal reads in the browser: rejected
  in favour of reading signals on our own server (reuses tested IC3 Python code, which already handles
  the dead addresses).
