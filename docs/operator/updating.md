# Updating Rohy

This is the operator manual for keeping a rohy install current. If you are
looking only at the strategy or how it was designed, see the
[Update strategy](/operator/update-strategy). This document is the page you
read **before pressing the upgrade button**.

::: tip Reference
`bin/rohy-update` subcommands, exit codes and config vars are
single-sourced in [CLI & ops](/reference/cli/). Terms like *snapshot*,
*rollback recipe* and *additive migration* are defined in the
[Glossary](/reference/glossary).
:::

> **Audience:** anyone running a rohy install (your own lab, a teaching
> hospital, a research site). One operator per install. No fleet.

---

## TL;DR: three commands

```bash
sudo rohy-update check       # what would change?
sudo rohy-update apply       # apply it (auto-backup, auto-rollback on failure)
sudo rohy-update rollback    # undo the last apply
```

That is the entire happy path. Everything below is detail for when something
needs care.

---

## Before your first upgrade

You only need to do this once per install.

### 1. Confirm `rohy-update` is on your `$PATH`

If you installed via `deploy/bootstrap.sh`, `bin/rohy-update` is symlinked to
`/usr/local/bin/rohy-update`. Check:

```bash
which rohy-update
```

If empty, link it manually:

```bash
sudo ln -s /opt/repos/rohy/bin/rohy-update /usr/local/bin/rohy-update
```

### 2. Verify your config

`rohy-update` reads `/etc/rohy/update.conf` if it exists. The defaults in
`bin/rohy-update`'s header work for the standard `bootstrap.sh` install
layout. Override only what differs. Common case (LAN install with
self-signed cert):

```bash
sudo install -d /etc/rohy
sudo tee /etc/rohy/update.conf >/dev/null <<'EOF'
ROHY_VERIFY_URL=https://192.168.50.39:4001/rohy
ROHY_INSECURE=1
EOF
sudo chmod 644 /etc/rohy/update.conf
```

If `ROHY_VERIFY_URL` is empty, the post-deploy verifier is skipped: the
update succeeds as long as the service comes back up. Setting it gives
the strongest signal that the new version works.

### 2b. (Optional) Arm the Oyon contract probe

By default the verifier checks 27 things including liveness, route
mounting, security headers, and bundle integrity. With one extra step you
also get a contract probe that POSTs an intentionally malformed emotion
batch and asserts the server validator catches it (the May-2026
"label-set drift" bug class). To enable it, drop a credentials file:

```bash
sudo install -m 0600 -o "$USER" -g "$USER" /dev/null "$HOME/.rohy-deploy-creds"
sudo tee "$HOME/.rohy-deploy-creds" >/dev/null <<EOF
ROHY_LOGIN_URL='https://192.168.50.39:4001/rohy/api/auth/login'
ROHY_DEPLOY_USER='deploy-verifier'
ROHY_DEPLOY_PASS='<paste-password-here>'
EOF
chmod 600 "$HOME/.rohy-deploy-creds"
```

Replace `<paste-password-here>` with the real password of the verifier
account. The credentials must belong to a real rohy user. Any role works:
the contract probe does not read data. It needs only to pass
`authenticateToken` so the route reaches the validator. A dedicated
low-privilege account is recommended.

If the file is absent, `rohy-update`'s post-verify still runs. The
contract probe skips, and the deploy passes on the other 27 checks.
No breaking change.

### 3. Take a manual baseline backup

Belt-and-braces: every `apply` snapshots automatically, but a manual
baseline gives you a known-good restore point before you start trusting the
automation:

```bash
sudo scripts/rohy-backup.sh --label baseline
sudo scripts/rohy-backup.sh --check          # verify it can be read
```

Backups live at `/var/backups/rohy/<timestamp>-<git-sha>-<label>/`, where
`<timestamp>`, `<git-sha>` and `<label>` are filled in per snapshot.

---

## Two upgrade paths

Pick one. Both end at the same place.

### Path A: `bin/rohy-update` (source/systemd installs)

For boxes installed via `bootstrap.sh` or `local-install.sh`. Git-based:
`rohy-update` pulls latest, rebuilds in place, runs migrations,
verifies, auto-rolls-back on failure. **This is the path the rest of
this document covers.**

### Path B: `docker pull` a newer tag (Docker installs)

For boxes installed via the published image. Each tagged release
publishes `ghcr.io/mohsaqr/rohy:vX.Y.Z` and `:latest`. Upgrade:

```bash
# Snapshot the DB first (Docker doesn't do this for you)
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.image.yml exec rohy \
    sqlite3 /var/lib/rohy/database.sqlite \
    ".backup /var/lib/rohy/backup-$(date -u +%Y%m%dT%H%M%SZ).sqlite"

# Pull and recreate (set ROHY_IMAGE_TAG in deploy/docker/.env to the new tag)
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.image.yml pull rohy
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.image.yml up -d --no-deps rohy

# Verify
ROHY_INSECURE=0 scripts/tech-test.sh https://your-host
```

Migrations auto-run on container start (same code path as `rohy-update`).
The release workflow's `verify-published-image` job already proved the
image boots cleanly before publishing the tag, so this upgrade is
low-risk by construction.

Rollback for Docker = set `ROHY_IMAGE_TAG` in `deploy/docker/.env` back to
the previous tag and `up -d` again. Image layers for the previous tag are still cached
locally until you `docker image prune`.

Upgrading a Docker install from before 3.0.0-rc.39 takes two checks:

- Use the release's `deploy/docker/compose.yml`. It mounts the
  `rohy-plugin-library` volume at `/var/lib/rohy-plugin-library`, where the
  image keeps imported pathology slides; an older compose file does not name
  it.
- The image no longer contains `server/.env`. If a setting reached your
  container only through that file, move it into `deploy/docker/.env` and the
  `environment:` list in `compose.yml`.

---

## The upgrade procedure (Path A: `bin/rohy-update`)

### Step 1: `rohy-update check`

Always run this first. Read everything it prints.

```bash
sudo rohy-update check
```

Example output:

```text
━━ checking for updates ━━
  current : 56fe0d11a7b3 (branch: main)
  remote  : 3b579aa4c8e1 (origin/main)
  behind  : 4 commits

━━ changes summary ━━
  3b579aa deploy: turn Oyon ON by default in Docker path
  0b7d4ab tech-test: wait for upstream readiness before probing
  dabbf2d oyon: proactive camera enumeration
  ...

━━ migrations ━━
  pending:
    - 0019_some_new_migration.sql
  ✓ all migrations are additive — safe to apply

━━ to apply ━━
  sudo rohy-update apply
```

The check is **read-only**. Run it as often as you like. It does:
- `git fetch` to refresh refs.
- Compare local vs `origin/main`.
- List commits and pending migrations.
- Classify migrations from `migrations/MANIFEST.md`.
- Print whether destructive flags are involved.

Exit code 10 means "update available," 0 means "up to date." Useful in scripts.

### Step 2: `rohy-update apply`

```bash
sudo rohy-update apply
```

Walks through these steps, in this order. Any failure rolls back to where
you started.

| # | Step | What happens | Safe to abort? |
|---|------|-------------|---------------|
| 1 | Pre-flight | Checks disk space, lock, service health | yes (no changes yet) |
| 2 | Backup | DB snapshot + env copy + manifest written | yes |
| 3 | Stop service | Graceful SIGTERM, wait for clean shutdown | recoverable: `systemctl start rohy` |
| 4 | Checkout new code | `git checkout <new-sha>` in repo dir | recoverable: `rohy-update rollback` |
| 5 | npm ci + build | Install deps, build frontend | recoverable: `rohy-update rollback` |
| 6 | Migration dry-run | `node scripts/migrate.js --dry-run` | yes (no DB changes yet) |
| 7 | Start service | `systemctl start`, real migrations run on boot | recoverable via rollback |
| 8 | Verify | `tech-test.sh` against `ROHY_VERIFY_URL` | recoverable via rollback |
| 9 | Persist rollback recipe | Records what was applied for `rohy-update rollback` | done |

In step 4, `<new-sha>` is the target commit `check` reported. Total wall
time: 30-120 seconds for a typical update, depending on `npm ci` cache
state and how much the build does.

**You will be asked to confirm.** If running unattended (cron, CI), pass
`--yes`. If destructive migrations are pending, `--allow-destructive` is
also required, and you will be prompted to type the migration filename.

### Step 3: Verify in the browser

The automated verifier covers the API surface. The pill widget, camera
permission, login flow: those still need a human. Hard-refresh
`https://your-host/rohy/` in your browser, click around. If anything looks
broken, **do not wait**. Run `sudo rohy-update rollback` and report the issue.

---

## Rollback

### Automatic

If any step in `apply` fails, the tool **already rolled back** before
exiting non-zero. You will see:

```text
✗ post-deploy verify failed
! auto-rollback to 56fe0d11a7b3
✓ DB restored from /var/backups/rohy/20260510T120000Z-...
✓ env restored
✓ running (after 4s)
! rolled back to 56fe0d11a7b3 (was attempting update). See /var/log/rohy-update.log.
```

When you see this, the install is back where it started. The new code is
checked out (so `git status` looks new) but `git checkout <old-sha>` was
run before the service restart: you are on the old version.

### Manual (after a successful `apply`, you change your mind)

```bash
sudo rohy-update rollback
```

Reads `/var/lib/rohy/rollback/last`, restores the snapshot taken before the
last `apply`, checks out the old git sha, restarts. Confirms with you first.

::: danger Destructive migrations block auto-rollback
**If the apply included destructive migrations**, `rollback` will refuse and
print an alternative procedure: you must restore manually because the old
code cannot read the new schema. Use `rohy-update restore-backup <snapshot>`
and accept that you may have to re-do anything that happened
since the apply.
:::

### Restoring an arbitrary snapshot

```bash
sudo rohy-update list-backups          # see what's available
sudo rohy-update restore-backup 20260510T120000Z-abc123-baseline
```

Replace the example name with one from `list-backups`. Restores DB.
Optionally restores the env file too. Restarts service.

---

## Major version upgrades

Some releases will require a **multi-step upgrade path**. The release notes
will say so explicitly. The pattern, when destructive migrations are
involved:

> "If you are on v0.3.x or earlier, upgrade to v0.4.5 first, run for at
> least a week to confirm stability, then upgrade to v0.5+. Do not skip."

Why: destructive migrations are split across releases on purpose so that
**old code can always read the new schema** (see the
[Migrations runbook](/operator/migrations)).
Skipping a release breaks that invariant.

The tool tries to enforce this via the `--allow-destructive` gate, but if
upstream forgets to mark a migration destructive, you might silently take
on incompatibility. **Always read the release notes for major version
bumps.**

---

## Off-site backups

Local snapshots in `/var/backups/rohy/` survive bad updates. They do NOT
survive disk failure, ransomware, or the building burning down. If your
install carries data you cannot afford to lose, set up an off-site copy.

Two simple recipes:

### Option A: rsync to another machine (cheapest)

```bash
sudo crontab -e
# weekly off-site backup, every Sunday 03:00:
# 0 3 * * 0 rsync -az --delete /var/backups/rohy/ backup@offsite-host:/srv/rohy-backups/
```

### Option B: rclone to S3 / B2 / Google Drive / other backends

```bash
# one-time setup (interactive, on the rohy host):
rclone config

# weekly cron line:
# 0 3 * * 0 rclone sync /var/backups/rohy s3-backup:rohy-backups --transfers 4
```

`rclone` handles 30+ backends uniformly. For HIPAA-style compliance, prefer
a backend with at-rest encryption and audit logs. See the
[Backup & restore runbook](/operator/backup-restore) for the full drill.

---

## Troubleshooting

### "another rohy-update is running (lock /var/lock/rohy-update.lock held)"

A previous run did not clean up. If you are sure none is running:

```bash
sudo ls -la /var/lock/rohy-update.lock     # check ownership
sudo rm /var/lock/rohy-update.lock
```

### "service did not start within 60s"

The new version's startup is failing. Check:

```bash
sudo journalctl -u rohy -n 100 --no-pager
```

Common causes:
- Migration failed at runtime (despite dry-run passing: rare, usually means
  DB had unexpected state).
- An env var introduced in the new release is not set in `/etc/rohy/env`.
  Compare against `deploy/env.example`.
- A native dependency failed to install on this distro / arch.

`rohy-update apply` should have already auto-rolled back. If it did not
(for example, the rollback itself failed), see "Manual recovery" below.

### "post-deploy verify failed"

The service started but `tech-test.sh` found a regression. Look at:

```bash
sudo cat /var/log/rohy-update.log     # the full apply transcript
sudo journalctl -u rohy -n 100        # service-side errors
```

Most often: one specific endpoint is broken in the new release. The tool
auto-rolled back; you are on the old version. File a bug with the
`tech-test.sh` output included.

### "destructive migrations pending: refusing to apply"

Read the release notes for the target version. Likely you need to step
through an intermediate version first. If you are sure, re-run with
`--allow-destructive`. **Take an extra manual snapshot first**:

```bash
sudo scripts/rohy-backup.sh --label pre-destructive
```

Then:

```bash
sudo rohy-update apply --allow-destructive
```

You will be prompted to type each destructive migration filename to confirm
you read it.

### "one or more migrations not declared in migrations/MANIFEST.md"

The release shipped a migration without a manifest entry. **Do not apply it.**
This is a bug in the release. Open an issue or wait for a fix release.

### Manual recovery (when even rollback fails)

If you see `MANUAL RECOVERY REQUIRED` in the apply output, the tool got
stuck in a bad intermediate state. Recovery procedure:

```bash
# 1. Stop the service (it may be running on broken code)
sudo systemctl stop rohy

# 2. Find your latest snapshot
sudo ls -1dt /var/backups/rohy/*/ | head -3

# 3. Restore DB (replace <snapshot> with the dir from step 2)
sudo cp /var/backups/rohy/<snapshot>/database.sqlite /opt/data/rohy/database.sqlite

# 4. Restore env if needed
sudo cp /var/backups/rohy/<snapshot>/env /etc/rohy/env
sudo chmod 600 /etc/rohy/env

# 5. Pick a known-good git sha (the from_sha in the latest rollback recipe)
sudo cat /var/lib/rohy/rollback/last
# Note the "from_sha" value, then (replace <from_sha>):
sudo -u $(stat -c%U /opt/repos/rohy) git -C /opt/repos/rohy checkout <from_sha>

# 6. Reinstall + rebuild
cd /opt/repos/rohy
sudo -u $(stat -c%U .) npm ci
sudo -u $(stat -c%U .) npm run build

# 7. Start
sudo systemctl start rohy
```

If you reach this section, file a detailed bug report: the tool should
have handled it. Include `/var/log/rohy-update.log`.

---

## Security: verifying releases

::: warning v1 does not verify release signatures
**v1 of `rohy-update` does NOT verify release signatures.** It pulls
from a github remote configured in your local clone. If the remote is
compromised, your install is compromised.
:::

Until signed releases ship (planned; see the
[Update strategy](/operator/update-strategy), Phase D), you can verify
what you are about to install manually:

```bash
sudo rohy-update check                        # see the target sha
git -C /opt/repos/rohy log --oneline HEAD..origin/main \
  --stat                                       # see the diff
```

If anything looks suspicious, such as a commit you do not recognize from the
maintainer, an unexplained binary blob, or a sudden `node_modules` change,
**do not apply it**. Open an issue first.

---

## What the tool does NOT do

- Does not auto-update on a schedule. You decide when.
- Does not send any telemetry. The tool does not phone home.
- Does not modify your `/etc/rohy/env` (except restoring during rollback).
- Does not touch user-uploaded data outside `/opt/data/rohy/database.sqlite`.
- Does not update Node, Python, system packages. Those are your distro's job.
- Does not manage TLS certs.

---

## Filing bugs

Include this with every bug report:

```bash
sudo rohy-update --help                       # confirm version
git -C /opt/repos/rohy log -1 --oneline       # current sha
sudo cat /var/log/rohy-update.log | tail -200
sudo journalctl -u rohy -n 100 --no-pager
sudo rohy-update list-backups
```

Do not include the full DB or `/etc/rohy/env` (it contains secrets).

---

## Further reading

- [Update strategy](/operator/update-strategy): design rationale, phases
  beyond v1, references.
- [Migrations runbook](/operator/migrations): migration policy
  + per-migration metadata.
- `README.md` in the repo: install paths.
- `HANDOFF.md` in the repo: current development state.
