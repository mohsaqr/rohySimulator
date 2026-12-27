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
sudo rohy-update apply       # back up, update, verify; most failures roll back
sudo rohy-update rollback    # undo the last successful apply (restores its DB snapshot)
```

That is the entire happy path. Everything below is detail for when something
needs care.

---

## Before your first upgrade

You only need to do this once per install.

### 1. Confirm `rohy-update` is on your `$PATH`

`deploy/bootstrap.sh` does not install the command. Check:

```bash
which rohy-update
```

If empty, link it:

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

**Set `ROHY_VERIFY_URL`.** If it is empty, the post-deploy verifier is skipped
and `apply` checks only that systemd started the process. A server that exits
seconds later (a failed migration, a refused `JWT_SECRET`) is then reported as
a success and is not rolled back.

### 2b. (Optional) Arm the Oyon contract probe

By default the verifier checks liveness, route mounting, security headers and
bundle integrity, among others. One extra step adds a contract probe that
POSTs an intentionally malformed emotion batch and asserts the server
validator catches it (the May-2026 "label-set drift" bug class).

Arm it only if emotion capture is turned on in **Settings → Oyon**. With
capture off, which is the default on a new install, the server answers 403,
the probe counts as a failure, and every `apply` rolls back.

```bash
sudo install -m 0600 /dev/null /etc/rohy/deploy-creds
sudo tee /etc/rohy/deploy-creds >/dev/null <<'EOF'
ROHY_LOGIN_URL='https://192.168.50.39:4001/rohy/api/auth/login'
ROHY_DEPLOY_USER='deploy-verifier'
ROHY_DEPLOY_PASS='<paste-password-here>'
EOF
echo 'export ROHY_DEPLOY_CREDS=/etc/rohy/deploy-creds' | sudo tee -a /etc/rohy/update.conf
```

Replace `<paste-password-here>` with the real password of the verifier
account. Without the `export` line the file is looked for at
`$HOME/.rohy-deploy-creds`, which under `sudo` is usually root's home, not
yours. The account must be a real rohy user that has accepted the terms of
use, if your install requires them. A learner account must also be in a course
that enables sensing; a staff account needs only the setting above. The probe
reads no data.

If the file is absent or the login fails, the contract probe skips and the
deploy passes on the other checks.

### 3. Take a manual baseline backup

**Do not skip this before the first `apply`.** It gives you a known-good
restore point before you start trusting the automatic snapshots. (Up to
3.1.39 it was also needed to create `/var/backups/rohy`; `apply` now creates
the directory itself.)

```bash
cd /opt/repos/rohy
sudo scripts/rohy-backup.sh --label baseline
sudo scripts/rohy-backup.sh --check          # verify it can be read
```

Backups live at `/var/backups/rohy/<timestamp>-<git-sha>-<label>/`, where
`<timestamp>`, `<git-sha>` and `<label>` are filled in per snapshot.

The env file is kept apart from the database, as
`/var/backups/rohy-env/<snapshot-name>.env`, so a copy of the database
snapshot never carries `JWT_SECRET`. Snapshots taken before 3.0.0-rc.89 hold it
inside the snapshot directory as `env`. Both directories are readable by root
only.

---

## Two upgrade paths

Pick one. Both end at the same place.

### Path A: `bin/rohy-update` (source/systemd installs)

For boxes installed via `bootstrap.sh`, or by hand as a systemd service.
Git-based: `rohy-update` pulls latest, rebuilds in place, runs migrations and
verifies. **This is the path the rest of this document covers.**

`rohy-update` needs systemd. An install made with `local-install.sh` has no
service, so update it by hand: stop the running process, then

```bash
# in the rohy checkout
sqlite3 data/database.sqlite ".backup data/backup-$(date -u +%Y%m%dT%H%M%SZ).sqlite"
git pull
npm install
npm run prebuild && npm run build:e2e
npm run production
```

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

# Verify (ROHY_INSECURE=1 accepts the shipped Caddyfile's self-signed certificate)
ROHY_INSECURE=1 scripts/tech-test.sh https://your-host/rohy
```

`ROHY_IMAGE_TAG` must be a published tag; not every version in the changelog
has one. The [releases page](https://github.com/mohsaqr/rohySimulator/releases)
lists them. If you installed from the quick start, in a folder without a
clone, drop the `--env-file` option and use `-f compose.image.yml`. If you
build the image yourself with `compose.yml`, take the same snapshot, then
`git pull` and run the `up -d` command you installed with, plus `--build`.

Migrations auto-run on container start (same code path as `rohy-update`).
There is no automatic rollback on this path. The release workflow's
`verify-published-image` job boots the image after publishing it, so check
that the release's workflow run passed before you pull a new tag.

Rollback for Docker = set `ROHY_IMAGE_TAG` in `deploy/docker/.env` back to
the previous tag and `up -d` again. Image layers for the previous tag are still cached
locally until you `docker image prune`. The database keeps the new schema,
which the previous release can read as long as every migration was additive.
To go back to the snapshot as well, losing everything written since, restore
it before `up -d` (replace the backup name):

```bash
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.image.yml stop rohy
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.image.yml run --rm --no-deps \
    --entrypoint sh rohy -c 'cd /var/lib/rohy && rm -f database.sqlite-wal database.sqlite-shm \
    && cp backup-20260510T120000Z.sqlite database.sqlite'
```

Upgrading a Docker install from an image older than `v3.1.0` takes these checks:

- Use the current `deploy/docker/compose.image.yml` (or `compose.yml`). It
  mounts volumes older files do not name: `rohy-secrets`, where the container
  keeps the generated `JWT_SECRET`; `rohy-plugin-library`, for imported
  pathology slides; and `rohy-content`, for imaging content. With an older
  file the first start moves the secret into an unnamed volume, and everyone
  is logged out when the container is next recreated.
- Keep the same project name, or Compose creates new, empty volumes.
  `compose.image.yml` names the project `rohy`; if `docker volume ls` shows
  `docker_rohy-db`, set `COMPOSE_PROJECT_NAME=docker` in `deploy/docker/.env`.
- If `.env` sets `ROHY_TRUST_PROXY=loopback`, remove the line. Caddy is another
  container, and the default is now `uniquelocal`.
- The image no longer contains `server/.env`. If a setting reached your
  container only through that file, move it into `deploy/docker/.env` and the
  `environment:` list in the compose file.

---

## The upgrade procedure (Path A: `bin/rohy-update`)

### Step 0: the `../3D` sibling

The build needs the pinned release of the 3D patient room beside the repo, at
`/opt/repos/3D`, and `rohy-update` does not install or update it. When the pin
moves, the build fails and the apply rolls back. Compare the two versions:

```bash
sudo git -C /opt/repos/rohy fetch origin main
sudo git -C /opt/repos/rohy show origin/main:scripts/room3d-version.json   # required
grep '"version"' /opt/repos/3D/package.json                                # installed
```

If they differ, or `/opt/repos/3D` is missing (installs older than
3.0.0-beta.9), put the required release in place, using the `ref` shown above:

```bash
sudo mv /opt/repos/3D /opt/repos/3D.old        # skip if missing
sudo git clone --depth 1 --branch v1.0.0-beta.3 \
    https://github.com/mohsaqr/3D.git /opt/repos/3D
```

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

The check changes nothing but the git refs. Run it as often as you like. It does:
- `git fetch` to refresh refs.
- Compare local vs `origin/main`.
- List commits, and the migration files those commits add.
- Classify migrations from `migrations/MANIFEST.md`.
- Print whether destructive flags are involved.

Exit code 10 means "update available," 0 means "up to date." Useful in scripts.
If the fetch fails, git's error is printed and the comparison uses the last
fetched state, so read the first lines before trusting "up to date".

### Step 2: `rohy-update apply`

```bash
sudo rohy-update apply
```

Walks through these steps, in this order. A failure in step 4, 5 or 8 rolls
back automatically. A failure in step 6 or 7 does not: the tool exits with the
new code checked out and the service down, and you continue with
[Manual recovery](#manual-recovery-when-even-rollback-fails).

| # | Step | What happens | If you interrupt it |
|---|------|-------------|---------------|
| 1 | Pre-flight | Checks lock, disk space (3× the DB size), service active, migration types | no changes yet |
| 2 | Backup | DB snapshot + env copy + manifest written, while rohy still runs | no changes yet |
| 3 | Stop service | Graceful SIGTERM, wait for clean shutdown | `systemctl start rohy` |
| 4 | Checkout new code | `git checkout <new-sha>` in repo dir | manual recovery |
| 5 | npm install + build | Install deps, build frontend | manual recovery |
| 6 | Migration dry-run | `node scripts/migrate.js --dry-run` (checks checksums, lists pending files), then the pending migrations are run on a copy of the snapshot from step 2 | manual recovery |
| 7 | Start service | `systemctl start`, real migrations run on boot | manual recovery |
| 8 | Verify | `tech-test.sh` against `ROHY_VERIFY_URL` | manual recovery |
| 9 | Persist rollback recipe | Records what was applied for `rohy-update rollback` | done |

In step 4, `<new-sha>` is the target commit `check` reported. The recipe is
written only in step 9, so after an interrupted or failed apply
the recipe on disk still describes the apply **before** it. Since 3.1.48
`rohy-update rollback` notices that the repository is not on that recipe's
commit and refuses; an older one would restore that older snapshot, so do
not use it there.

**Versions up to 3.1.39 show no error text.** There, `apply`, `rollback` and
`restore-backup` lose everything they write to the error stream, including
their own `✗` lines. Since 3.1.40 the errors are printed. The copy of
`rohy-update` that runs is the one installed **before** the update, so the
first update from an older version still behaves the old way; see
[Where an apply stopped](#where-an-apply-stopped).

**You will be asked to confirm**, once, with `y`. If running unattended (cron,
CI), pass `--yes`. If destructive migrations are pending,
`--allow-destructive` is also required.

If rohy is served without a reverse proxy (`bootstrap.sh --reverse-proxy=none`),
`rohy-update` has just built the app for the `/rohy/` path and the page stays
blank. Rebuild it for the root after every `apply` and `rollback`:

```bash
cd /opt/repos/rohy && sudo npm run build:e2e
```

### Step 3: Verify in the browser

The automated verifier covers the API surface. The pill widget, camera
permission, login flow: those still need a human. Hard-refresh
`https://your-host/rohy/` in your browser, click around. If anything looks
broken, **do not wait**. Run `sudo rohy-update rollback` and report the issue.

---

## Rollback

### Automatic

If the service does not stop, or checkout, install, build, the migration
dry-run, the service start or verify fails, the tool **already rolled back**
before exiting with code 1. You will see:

```text
! auto-rollback to 56fe0d11a7b3
✓ DB restored from /var/backups/rohy/20260510T120000Z-...
✓ env restored
! rolled back to 56fe0d11a7b3 (was attempting update). See /var/log/rohy-update.log.
```

The code, dependencies, built frontend and database are back where they
started. The database's old `-wal` and `-shm` files are removed before the
snapshot is copied in, so nothing written after the snapshot returns. If the
rebuild of the frontend fails, the tool says so; run it by hand:

```bash
cd /opt/repos/rohy && sudo npm run build
```

The log names the reason (`auto-rollback: reason=...`). Exit code 2 means the
old version did not start after the rollback: go to "Manual recovery" below.

A `rohy-update` from 3.1.39 or older does not roll back a failed dry-run or
service start, does not rebuild the frontend and leaves the `-wal` file; see
[Where an apply stopped](#where-an-apply-stopped).

### Manual (after a successful `apply`, you change your mind)

```bash
sudo rohy-update rollback
```

Reads `/var/lib/rohy/rollback/last`, restores the snapshot taken before the
last `apply`, checks out the old git sha, rebuilds, restarts. Confirms with you
first.

::: danger Rollback discards newer data
**Everything written since that apply is lost**, because the database goes
back to the snapshot. Take one more snapshot first if you may need the newer
data: `sudo scripts/rohy-backup.sh --label pre-rollback`. Run `rollback` once
per apply: a second run restores the same snapshot again.
:::

::: danger Destructive migrations block auto-rollback
**If the apply included destructive migrations**, `rollback`
refuses, because the old code cannot read the new schema. Restore by hand, and
accept that anything written since the apply is lost. Check out the old code
**before** restoring the snapshot: the tool prints the two steps the other way
round, and in that order the new version starts on the restored database and
applies the destructive migration again.
:::

```bash
sudo cat /var/lib/rohy/rollback/last          # note from_sha and snapshot
sudo systemctl stop rohy
cd /opt/repos/rohy
sudo git checkout <from_sha>
sudo npm install --no-audit --no-fund
sudo npm run build
sudo rohy-update restore-backup <snapshot>    # the directory name only
```

### Restoring an arbitrary snapshot

```bash
sudo rohy-update list-backups          # see what's available
sudo rohy-update restore-backup 20260510T120000Z-abc123-baseline
```

Replace the example name with one from `list-backups`. Restores DB.
Optionally restores the env file too. Restarts service. The code is not
changed, so migrations newer than the snapshot run again at start.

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

### Coming from 3.1.57 or older

From 3.1.58 the database driver is sqlite3 6. Its prebuilt binary needs glibc
2.38, which Debian 12 and Ubuntu 22.04 do not have. On those systems the
`npm install` step of the update compiles the driver instead, and for that the
host needs a compiler. Install it before `rohy-update apply`:

```bash
sudo apt-get install -y python3 make g++        # RHEL / Fedora: python3 make gcc-c++
```

Without it, `npm install` fails and `rohy-update` rolls back to the version
that was running; nothing is lost. Ubuntu 24.04 and Docker installs need
nothing. To see which C library a host has, run `ldd --version`.

### Coming from before 3.1.0

Check `/etc/rohy/env` before you apply. The server now refuses to start, or
becomes unreachable, on settings that older versions accepted:

- `JWT_SECRET` must have at least 32 characters and not be a placeholder.
- `ALLOW_DEFAULT_USERS=1` is refused in production. Remove it.
- Production binds `127.0.0.1` unless `ROHY_BIND` is set. If no reverse proxy
  runs on the same host, add `ROHY_BIND=0.0.0.0`.
- An agent, session or user setting that points at a model server on a private
  address needs `ROHY_ALLOW_PRIVATE_LLM_HOSTS=1`.

Everyone signs in again once after the update. `rohy-update` does not touch
the systemd unit; compare yours with `deploy/systemd/rohy.service.example`,
which now keeps the service from writing to its own code.

An install that has never applied `0022_voice_surface_collapse.sql`, the one
migration marked destructive so far, also needs `--allow-destructive`.

---

## Off-site backups

Local snapshots in `/var/backups/rohy/` survive bad updates. They do NOT
survive disk failure, ransomware, or the building burning down. If your
install carries data you cannot afford to lose, set up an off-site copy.

The snapshots hold the database only. Copy these as well, if you use them:
`/var/backups/rohy-env/` (secrets: store it apart from the database),
`/opt/repos/rohy/public/uploads/` (uploaded images), and the directories in
`ROHY_PLUGIN_LIBRARY_DIRS` (pathology slides).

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

### Where an apply stopped

Since 3.1.40 the reason is printed as a `✗` line. A `rohy-update` from 3.1.39
or older prints no error text, and there the last heading tells you where it
stopped. Exit code 1 in every case:

| Last thing printed | Cause | State |
|---|---|---|
| nothing | another `rohy-update` holds the lock, or you are not root | unchanged |
| `pre-flight` | service not running, too little disk space, no `/var/backups/rohy` yet, destructive migrations without `--allow-destructive`, or a migration missing from the manifest; `rohy-update check` shows the last two | unchanged |
| `backup` | the snapshot failed | unchanged, still running |
| `stopping rohy` | the service did not stop within 30s | old code |
| `migration dry-run` | an applied migration file was changed (checksum mismatch), or a pending migration failed on the copy of the database | rolled back (3.1.39 or older: new code, service stopped, no rollback) |
| `starting rohy` | the service did not come up within 60s | rolled back (3.1.39 or older: new code, service down, no rollback) |
| `rolled back to ...` | checkout, install, build, dry-run, start or verify failed | old version running (3.1.39 or older: rebuild the frontend) |

For the two "no rollback" cases, go to "Manual recovery" below. To see the
error itself, run the failing command by hand in `/opt/repos/rohy`
(`sudo npm run build`, or
`sudo ROHY_DB=/opt/data/rohy/database.sqlite node scripts/migrate.js --dry-run`).

### "already at  — nothing to do", with no sha

Git refuses to read a repository owned by another account ("detected dubious
ownership"), and the tool mistakes the empty answer for "up to date". Allow
the directory for root:

```bash
sudo git config --system --add safe.directory /opt/repos/rohy
```

### Every apply rolls back at checkout

A tracked file in the repo was edited locally, and the update changes it too.
Look, then keep or discard the edits:

```bash
sudo git -C /opt/repos/rohy status --short
```

### "another rohy-update is running (lock /var/lock/rohy-update.lock held)"

Another run is still active. The lock ends with the process that holds it, so
a leftover file does not block anything and there is no need to delete it.
Find the process:

```bash
sudo fuser -v /var/lock/rohy-update.lock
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

`rohy-update apply` does **not** roll back from this failure. See "Manual
recovery" below. When the process starts and only then exits, the verifier
catches it instead, and that does roll back.

### "post-deploy verify failed"

The service started but `tech-test.sh` found a regression, or the server never
became ready. The failed check is in the output of `apply`; the log records only
the start, the result and the reason for a rollback.

```bash
sudo cat /var/log/rohy-update.log
sudo journalctl -u rohy -n 100        # service-side errors
```

The tool auto-rolled back; you are on the old version. If the failed check is
the Oyon contract probe with status 403, emotion capture is off: see 2b above.
Otherwise file a bug with the `tech-test.sh` output included.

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

The flag and the usual `y` are the only confirmation; the tool does not ask
about each migration.

### "one or more migrations not declared in migrations/MANIFEST.md"

The release shipped a migration without a manifest entry. **Do not apply it.**
This is a bug in the release. Open an issue or wait for a fix release.

### Manual recovery (when even rollback fails)

Use this when `apply` stopped without rolling back, was interrupted, or left
the service down after a rollback. Do not use `rohy-update rollback` here: it
refers to the last apply that succeeded (since 3.1.48 it refuses in this
state).

```bash
# 1. Stop the service (it may be running on broken code)
sudo systemctl stop rohy

# 2. Find the snapshot of the failed apply: the newest "...-pre-apply-..."
#    Its GIT column is the version you were running.
sudo rohy-update list-backups

# 3. Restore DB (replace <snapshot> with the NAME from step 2)
sudo cp /var/backups/rohy/<snapshot>/database.sqlite /opt/data/rohy/database.sqlite
sudo rm -f /opt/data/rohy/database.sqlite-wal /opt/data/rohy/database.sqlite-shm

# 4. Restore env if needed
sudo cp /var/backups/rohy-env/<snapshot>.env /etc/rohy/env
sudo chmod 600 /etc/rohy/env

# 5. Check out the version from the GIT column of step 2
cd /opt/repos/rohy
sudo git checkout <git-sha>

# 6. Reinstall + rebuild
sudo npm install --no-audit --no-fund
sudo npm run build

# 7. Start
sudo systemctl start rohy
```

The `-wal` and `-shm` files belong to the database you just replaced; left in
place after a crash they can corrupt the restored one.

If you reach this section, file a detailed bug report. Include `/var/log/rohy-update.log`.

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
- Does not manage TLS certs, the nginx/Caddy config, or the systemd unit.
- Does not update the `../dynajs` and `../3D` siblings.

---

## Filing bugs

Include this with every bug report:

```bash
grep '"version"' /opt/repos/rohy/package.json  # rohy version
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
- `CHANGELOG.md` in the repo: what changed in each version.
