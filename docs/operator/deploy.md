# Deploying Rohy to production

Once you have installed (see [Install](/operator/install)), this document
covers production hardening: reverse proxy, TLS, environment, security
checklist, deploy verification, and monitoring. For ongoing upgrades
see [Updating](/operator/updating).

::: tip Reference
The full env-var catalogue is single-sourced in
[Config & env](/reference/config/); CLI flags and exit codes in
[CLI & ops](/reference/cli/). Terms are locked in the
[Glossary](/reference/glossary).
:::

---

## Build-from-source vs published-image

Two ways to get rohy running in production:

| Approach | When to use | Source of truth |
|---|---|---|
| **Pulled image** (recommended) | You want a byte-identical deploy across boxes, with the same image other operators are running | `ghcr.io/mohsaqr/rohy:vX.Y.Z` published per tagged release. Each tag is verified by the release workflow's `verify-published-image` job *before* the artifact is announced: boots, answers `/api/health`, passes `tech-test.sh`, serves every Oyon vendor asset. |
| **Built from source** | Modifying rohy, or running on an architecture the project does not publish (ARM64 boards beyond the matrix) | `docker compose build` against the local checkout. Use this for `main` HEAD or for forks. |

For production deploys, **prefer pulled images**. The release workflow
runs every check `tech-test.sh` runs *against the actual published
artifact* before the tag is finalised, so "tag exists" already means
"verified to boot." Building from source on a fresh box adds 10-12 min
to deploy time and re-walks every install-path failure mode that the
nightly install-from-scratch workflow already catches.

`deploy/docker/compose.yml` builds from source. For the pulled image use
`deploy/docker/compose.image.yml`, which is the same service definition with
`image: ghcr.io/mohsaqr/rohy:${ROHY_IMAGE_TAG:-latest}` in place of `build:`:

```bash
# in deploy/docker/.env: ROHY_IMAGE_TAG=vX.Y.Z
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.image.yml up -d
```

Pin `ROHY_IMAGE_TAG` to an exact tag (not `latest`) for reproducible deploys. Operators
who deploy `:latest` get a moving target with every push to `main` once
more tags are published.

---

## Production checklist

Walk this before any user touches the box:

- [ ] **Strong, unique `JWT_SECRET`** in `/etc/rohy/env` (`openssl rand -hex 32`). Server refuses to start without one.
- [ ] **HTTPS in front** of Express. Port 4000 stays off the public network: nginx, Caddy, or Cloudflare Tunnel sit in front of it.
- [ ] **`FRONTEND_URL`** set to your public origin so CORS allows only that origin.
- [ ] **Default seeded users disabled.** `NODE_ENV=production` never seeds them, and `ALLOW_DEFAULT_USERS=1` is a fatal boot error there. Provision the first admin with `ROHY_ADMIN_USERNAME` / `ROHY_ADMIN_PASSWORD` (or `--admin-bootstrap`).
- [ ] **First admin password rotated** if you used `--admin-bootstrap`. Default credentials are intentionally short-lived.
- [ ] **Rate limits reviewed** in **Settings → Platform → AI / LLM → Rate Limits &amp; Quotas**.
- [ ] **LLM API keys scoped** to this app: at minimum, separate from your personal keys. Anthropic / OpenAI / Google all support per-project keys.
- [ ] **Retention set**: the activity-log sweep cron installed, and any `ROHY_RETENTION_*_DAYS` horizons chosen (see the [Retention & purges runbook](/operator/retention)).
- [ ] **Off-site backup configured** (see [Updating § Off-site backups](/operator/updating#off-site-backups)).
- [ ] **Observability log shipper wired** to NDJSON stdout, or set `ROHY_LOG_LEVEL=warn` if you do not ship logs (see [Observability runbook](/operator/observability)).
- [ ] **Concurrency planned** if you expect >50 concurrent users: Rohy runs on SQLite only (see [§ Postgres](#postgres-readiness)).
- [ ] **Deploy verifier wired** into your CI/cron (see [§ Deploy verification](#deploy-verification-live-monitoring)).
- [ ] **Contract probe armed** if you care about Oyon validator drift (see [§ Contract probe](#oyon-contract-probe-armed-deploy-verification)).

---

## Reverse proxy

### nginx (default)

`bootstrap.sh` (default `--reverse-proxy=nginx`) writes a tested vhost. The key parts (if
you are rolling your own):

```nginx
server {
    listen 443 ssl http2;
    server_name your-host;

    ssl_certificate     /etc/letsencrypt/live/your-host/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-host/privkey.pem;

    # rohy mounts at /rohy (path-prefix). Adjust if you mount at root.
    location /rohy/ {
        proxy_pass         http://127.0.0.1:4000/;     # trailing slash strips /rohy
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_http_version 1.1;
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        "upgrade";
        proxy_read_timeout 300s;
        client_max_body_size 25M;                     # for case JSON imports + image uploads
    }

    # Oyon standalone analytics page (optional — only if you've enabled Oyon)
    location /oyon/ {
        proxy_pass         http://127.0.0.1:4000/oyon/;
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
    }
}
```

Reload after edits: `sudo nginx -t && sudo systemctl reload nginx`.

### Caddy

`deploy/docker/compose.yml` ships with Caddy and `deploy/docker/Caddyfile`.
The site block answers `{$ROHY_HOSTNAME:localhost}` and uses `tls internal`
(Caddy's own certificate authority, which browsers warn about until you trust
it). To use Let's Encrypt, follow the instructions at the foot of the
Caddyfile. The routing it carries:

```text
handle_path /rohy/* { reverse_proxy rohy:4000 }   # strips /rohy
handle /            { redir /rohy/ 302 }
```

plus explicit handlers for `/rohy/api/tts*` (streamed audio, not buffered),
the health probes, and the Oyon paths `/oyon/*`, `/standalone/*` and
`/api/addons/oyon*`.

For a non-Docker Caddy, the principle is identical: `reverse_proxy
127.0.0.1:4000` with the path-prefix you want.

### Path-prefix vs root

`npm run build` builds the app for `/rohy/` (`vite build --base=/rohy/`).
`bootstrap.sh`, `local-install.sh`, `rohy-update` and the Docker image all run
it, so every supported install is served at `https://your-host/rohy/`, behind
a proxy that strips `/rohy` before the request reaches Rohy: the nginx
`location /rohy/` block above, or Caddy's `handle_path /rohy/*`. Every address
the app loads (API calls, uploads, slides, Oyon, lessons) carries that prefix.
`--frontend-url` sets only `FRONTEND_URL`, the allowed origin; it does not
change the build.

To serve at the root instead, build with `npx vite build --base=/` and copy
`dist/` to `frontend/`. `rohy-update` runs `npm run build` again on every
update, so a root-served install must be rebuilt by hand after each one.
**Do not mix**: an app built for `/rohy/` and served at `/` 404s every asset.

---

## TLS

### Public host (Let's Encrypt)

```bash
sudo certbot --nginx -d your-host
```

certbot installs a renewal timer automatically. Confirm:

```bash
sudo systemctl list-timers | grep certbot
```

### LAN host (self-signed)

For internal labs without a public DNS name:

```bash
sudo bash scripts/gen-self-signed-tls.sh \
    --domain 192.168.50.39 \
    --out /etc/ssl/rohy/
```

Then point nginx at the generated cert. **Self-signed means clients
must accept the cert manually** the first time. For deploy verification
against a self-signed host, pass `ROHY_INSECURE=1` to `tech-test.sh`.

---

## Environment reference

Set in `/etc/rohy/env` (systemd) or `deploy/docker/.env` (compose). Compose
passes the container only the variables listed under `environment:` in
`deploy/docker/compose.yml`; add any other variable there. The
authoritative list is [Config & env](/reference/config/); the
production-critical subset is below.

### Required

| Variable | Notes |
|---|---|
| `JWT_SECRET` | Server refuses to start without it. `openssl rand -hex 32`. |

### Common

| Variable | Default | Effect |
|---|---|---|
| `NODE_ENV` | `development` | Set to `production` in real deploys. Disables seeded default users. |
| `PORT` | `3000` (dev) / `4000` (bootstrap) | Express upstream port. Falls through to next free in dev only. |
| `FRONTEND_URL` | none | Allowed CORS origin in production. Required if your reverse proxy is on a different host. |
| `JWT_EXPIRY` | `7d` | Token TTL. Roles/status refresh from `users` on every request anyway. |
| `ROHY_DB` | platform-default | Override the SQLite file location. Use this for non-default install paths. |
| `OYON_ENABLED` | `1` in `deploy/env.example` and compose; off when unset | Oyon routes mount only when this is `1`. Any other value: Settings tab shows a friendly panel, binary bundles still ship. |
| `ROHY_ADMIN_USERNAME`, `ROHY_ADMIN_PASSWORD` | unset | Provision the first admin on first boot, while the users table is empty. |
| `ALLOW_DEFAULT_USERS` | unset | Seeds the demo accounts (`admin/admin123`) in development. **Fatal at boot** when `NODE_ENV=production`. |

### Observability

| Variable | Default | Effect |
|---|---|---|
| `ROHY_LOG_LEVEL` | `info` | `debug` / `info` / `warn` / `error`. Change to `warn` in production if you are not shipping logs. |
| `ROHY_LOG_SKIP_PATHS` | `/api/proxy/llm,/health` | Comma-separated paths to exclude from access logging. LLM proxy is excluded by default because the body contains the full prompt. |
| `ROHY_SLOW_QUERY_MS` | `100` | Log a warning when a SQL query exceeds this. |
| `ROHY_RETENTION_LOGIN_LOGS_DAYS` and the other `ROHY_RETENTION_*_DAYS` | unset (off) | Horizons for the in-process retention scheduler; see [Retention &amp; purges](/operator/retention). |

### LLM

The platform LLM provider, model, base URL and key are set in
**Settings → Platform → AI / LLM**, not in the environment. Two env keys are
read:

| Variable | Effect |
|---|---|
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` | Used when the voice-mode model override routes to that vendor (a `claude-*` or `gpt-*` model). `OPENAI_API_KEY` also serves OpenAI TTS. |

---

## Deploy verification & live monitoring

### Smoke (lightweight)

```bash
scripts/smoke.sh https://your-host/rohy
```

Liveness only: does the service answer, does the SPA shell load.

### Full verify (27 checks)

```bash
scripts/tech-test.sh https://your-host/rohy
ROHY_INSECURE=1 scripts/tech-test.sh ...               # for self-signed certs
ROHY_VERBOSE=1  scripts/tech-test.sh ...               # print response bodies on FAIL
```

Sections:

1. **Liveness**: `/api/health`, `/api/ready`, SPA shell
2. **Frontend bundle**: JS + CSS bundles load with content-hashed filenames
3. **Oyon API surface**: every Oyon route returns 401 (mounted) or 503 (disabled stub); any other status, including a bare 404, indicates a mounting problem
4. **Oyon static assets**: nginx parity for `/oyon/standalone/`
5. **Auth gating**: protected routes refuse 2xx without a token
6. **Oyon contract probe** (auth'd, optional, see below)
7. **Security headers**: CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, HSTS
8. **Response timing**: every check under 5s

Wired automatically into:
- **`bin/rohy-update`**: runs after every successful upgrade; failure rolls back
- **SaqrServer hub deploy**: `POST_VERIFY_rohy` line in `JStats/website/sites.conf`

### Oyon contract probe (armed deploy verification)

Without arming, `tech-test.sh` verifies only that routes are *mounted*. It
does not confirm that the validator catches malformed batches. To make every
deploy POST an intentionally malformed emotion batch and assert the validator
responds 400 with the correct error message:

```bash
# One-time per operator host
cat > ~/.rohy-deploy-creds <<EOF
ROHY_LOGIN_URL='https://your-host/rohy/api/auth/login'
ROHY_DEPLOY_USER='deploy-verifier'
ROHY_DEPLOY_PASS='<password>'
EOF
chmod 600 ~/.rohy-deploy-creds
```

Replace `<password>` with the real password of a dedicated verifier
account. The credentials must belong to a real rohy user. Any role
works: the contract probe does not read data. It needs only to pass
`authenticateToken` so the route reaches the validator. A dedicated
low-privilege account is recommended.

After that, **the wrapper handles the rest automatically**: `bin/rohy-update`
prefers `scripts/post-verify-rohy.sh` (mints a token, runs tech-test.sh
with `ROHY_TOKEN` set), and the SaqrServer hub deploy points
`POST_VERIFY_rohy` at the same wrapper. If the creds file is absent,
the probe silently skips and the deploy still passes on the other 27
checks. Strict no-regression.

What this catches: the May-2026 "label-set drift" bug class, when
client and server disagree about which emotions are valid. The probe
sends a 7-of-8 batch summing to 0.875 and asserts the server returns
400 + "sum close to 1" in the body. If the validator's tolerance is
ever silently relaxed, the probe fails the deploy.

### Live operator dashboard

```bash
curl -ksS https://your-host/rohy/api/addons/oyon/admin/health \
     -H "Authorization: Bearer $TOKEN" | jq
# → {
#     "endpoints": {
#         "POST /emotion-records": { "count_5m": 0, "count_1h": 0 },
#     },
#     "total_5m": 0,
#     "total_1h": 0,
#     "generated_at": "2026-05-10T..."
# }
```

`/api/addons/oyon/admin/health` returns per-endpoint 4xx + 5xx
rejection counts for the last 5 minutes and last hour. It is in-memory,
per-process: lost on restart, which is fine for a "did the last
deploy break something?" indicator.

Operator gate matches `/admin/live`: educator+ role with the per-role
view-enabled flag set on the tenant.

**Use cases**:
- After deploy: curl it. `total_5m` should be 0. A non-zero value means
  something in the new build is rejecting traffic.
- During incident: curl it. Tells you which endpoint is spiking 4xx
  without parsing journalctl.
- Ongoing: scrape it from Prometheus / your monitoring of choice via a
  10-line exporter.

---

## Retention

`system_audit_log` is never swept: its rows form a hash chain.

- **In-process scheduler**, daily, no setup: deletes Oyon measurements past
  each tenant's **Retention (days)** (**Settings → Oyon**), and
  identifier logs (`login_logs`, ended login sessions, superseded terms
  acceptances, decided registration requests) past the `ROHY_RETENTION_*_DAYS`
  horizons you set. Each horizon is off until set.
- **Activity-log sweep**, needs cron: `event_log`, `learning_events`,
  `interactions`, `alarm_events`, `llm_request_log`, `client_logs` and
  `learning_events_rejected`. It is a dry run unless `--apply` is passed;
  the default horizon is 365 days.

```text
23 4 * * 0 cd /opt/repos/rohy && /usr/bin/node scripts/sweep-retention.js --days 90 --apply --json | logger -t rohy-retention
```

Full detail is in the
[Retention & purges runbook](/operator/retention).

---

## Backups

Standalone snapshot:

```bash
sudo scripts/rohy-backup.sh --label baseline
sudo scripts/rohy-backup.sh --check                   # verify the snapshot is readable
sudo scripts/rohy-backup.sh --list                    # show local snapshots
```

`bin/rohy-update apply` snapshots automatically before every upgrade.
Retention by default keeps the **last 10 snapshots** + **monthly for 12
months** + always protects snapshots <24h old.

Off-site backup is an operator concern and not done automatically by
default. See [Updating § Off-site backups](/operator/updating#off-site-backups)
for rsync and rclone recipes (1-line cron each). Full drill in the
[Backup & restore runbook](/operator/backup-restore).

Restore:

```bash
sudo rohy-update list-backups                         # show snapshots
sudo rohy-update restore-backup <snapshot-name>       # restore arbitrary
sudo rohy-update rollback                             # restore most-recent
```

Replace `<snapshot-name>` with a name from `list-backups`.

---

## Postgres readiness

Stage E8 (Connection pooling + portability) added a Promise-based
`dbAdapter.js` shim with SQL fragment helpers (`now()`, `upsert()`).
There is no Postgres driver yet: SQLite is the only database Rohy runs on.
The adapter is groundwork, some route handlers still use SQLite-specific
SQL such as `datetime('now', …)`, and no Postgres connection variable is
read today.

A Postgres path would matter above ~50 concurrent users or for read
replicas. SQLite is fine for everything below that
on modern hardware: a Raspberry Pi 4 with WAL mode reaches ~100
sustained req/s, measured in `bench/`.

---

## Security

### What is protected by default

- **Secrets redacted** before any response leaves the server (`server/redaction.js` policy at Stage E5). API keys, tokens, password hashes scrubbed.
- **CSRF**: the SPA authenticates with the HttpOnly `rohy_auth` cookie, and every cookie-authenticated state-changing request must carry an `X-CSRF-Token` header matching the `rohy_csrf` cookie (double-submit). Bearer-header clients are exempt. See [API authentication](/integrator/api-auth).
- **CORS** scoped to `FRONTEND_URL`.
- **Rate limits**: 10 logins / 15 min / IP, 5 registrations / hour / IP, and a general limit of 600 req/min per signed-in user or 1200 req/min per anonymous IP (`ROHY_GENERAL_USER_RATE_PER_MIN`, `ROHY_GENERAL_ANON_RATE_PER_MIN`).
- **bcrypt** password hashing, JWT tokens with a 7-day default TTL, revocable server-side.
- **Audit logging** on sensitive mutations (Stage E4): `oldValue`, `newValue`, metadata, hash chain.
- **Soft-delete + retention sweep** (Stage E7).
- **Multi-tenant scoping** (`tenant_id` on 40+ tables, `requireSameTenant()` middleware).
- **Mass-assignment-resistant inserts** via column allowlists in route handlers.

### What you should add

- **WAF / rate-limiter at the edge** (Cloudflare, AWS WAF, fail2ban with nginx logs). Express's rate-limiter is per-process; behind a load balancer it is per-instance.
- **Log shipper** for the NDJSON access log. SIEM, Loki, or `journalctl --output=cat` piped to S3 daily.
- **Backup encryption** if you are rsync'ing snapshots off-site (`gpg --symmetric` is fine).
- **Egress monitoring** if you have granted LLM API keys: set per-provider quotas in their dashboards.

### Out of scope

- **No MFA on operator accounts.** Add it via your reverse proxy (Caddy + OIDC, nginx + Authelia) if you need it.
- **No automatic secret rotation.** `JWT_SECRET` rotation invalidates all sessions; do it during a maintenance window with `bin/rohy-update apply` triggering a restart.
- **No FIPS / HIPAA compliance attestation.** The codebase follows these requirements in principle but carries no formal certification.

---

## Multi-user setup

### Roles

| Rank | Role | Capabilities |
|---|---|---|
| 0 | guest | Pre-authentication |
| 1 | student / trainee | Run sessions, talk to patient, order labs/treatments, view own history |
| 2 | reviewer | Read-only analytics + catalog access |
| 3 | educator | Create / edit cases, scenarios, agents, lab catalogs |
| 4 | admin | Full authoring + user management, platform settings, audit logs, soft-delete + purge |

Hierarchy enforced via `requireRole()` middleware. Token refresh on
every request re-reads role/status/tenant_id from the `users` table so
demotions / suspensions take effect immediately. The educator role is
surfaced in the UI as **Teacher**.

### Tenants (Stage E6)

Multi-tenant ready. `tenants` table + `tenant_id` columns on 40+
tables, scoped queries everywhere, `requireSameTenant()` middleware
prevents cross-tenant reads. Single-tenant deploys still create a
default tenant (id=1) so the schema is consistent.

To enable a second tenant: create it with `POST /api/tenants`, then move
users with `POST /api/users/:id/tenant`. Both require an admin of the
default tenant. See [Multi-tenant operations](/admin/multi-tenant).

### Cohorts

Optional grouping within a tenant. `cohorts` table + `cohort_members`.
Used by analytics roll-ups to filter by class / group / cohort. See the
[Glossary](/reference/glossary) for the cohort / class terminology lock.

---

## Disabling features

| Feature | How to disable |
|---|---|
| **Oyon (emotion capture)** | `OYON_ENABLED=0` in `/etc/rohy/env`, restart. Settings tab shows friendly disabled panel; binary bundles still ship. |
| **Local TTS (Piper)** | Do not run `install-piper.sh`; **Settings → Voice** will hide Piper voices. |
| **Local TTS (Kokoro)** | Untick **enabled** on the Kokoro card in **Settings → Voice**. Characters whose voice is a Kokoro voice then fail with an error until re-picked; no voice is substituted. |
| **Cloud LLMs** | Do not set the provider's API key in Platform Settings. UI disables that provider. |
| **Self-registration** | **Settings → Platform → Users** → registration policy **Closed** (the default on a fresh install). Users must be created by an admin. |
| **Default seeded users** | Never seeded in `NODE_ENV=production`; `ALLOW_DEFAULT_USERS=1` is fatal there. Seeded in development. |

---

## Next

- **Need to upgrade?** [Updating](/operator/updating)
- **Audit / compliance review?** `docs/audits/` in the repo
- **Embedding Oyon into another app?** `OyonR/INSTALL.md` in the repo
- **Adding tests?** `CLAUDE.md` (project-level testing pyramid policy)
