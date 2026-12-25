# Backup & restore

How to take a consistent Rohy snapshot, verify it, restore it, and the
automatic snapshot every upgrade takes before it touches anything.

::: tip Reference
`rohy-update` subcommands and config vars are single-sourced in
[CLI & ops](/reference/cli/). *Snapshot*, *manifest* and *rollback
recipe* are defined in the [Glossary](/reference/glossary).
:::

The commands below run from the checkout (`/opt/repos/rohy`) on a systemd
install. For containers see [§ Docker installs](#docker-installs). If
`sudo rohy-update` is not found, run `sudo bin/rohy-update` instead.

::: danger Restore overwrites the live DB
Every restore path below replaces `/opt/data/rohy/database.sqlite`
with the snapshot's copy. Anything written since that snapshot is
lost. Take a fresh snapshot first if the current DB has data you
still want.
:::

---

## How a snapshot is made

`scripts/rohy-backup.sh` does **not** `cp` the live SQLite file, because
that risks a torn read while the server is writing. It runs:

```bash
sqlite3 "$ROHY_DB" "VACUUM INTO '<snapshot>/database.sqlite'"
```

`VACUUM INTO` produces a **defragmented, transactionally consistent**
copy while the server keeps running. No downtime is needed for a
backup. The snapshot directory (`/var/backups/rohy/<name>/`) then holds:

- `database.sqlite`: the consistent copy
- `manifest.json`: `created_at`, `git_sha`, `label`, `db_bytes`,
  `migrations_applied` and more
- `migrations.lst`: the applied-migration list at snapshot time

The systemd `EnvironmentFile`, which contains secrets, is copied to a
**separate** directory, `/var/backups/rohy-env/<name>.env`, so that a copy of
the snapshot never carries the key that signs every session. Snapshots taken
before 2026-10-26 hold it inside the snapshot directory, as `env`. Both
directories are readable by root only.

Right after writing the copy the script runs `PRAGMA integrity_check`
on the **snapshot** and refuses to keep it if that fails. A snapshot
that exists is a snapshot that verified.

The script needs bash 4 or newer. With the bash 3.2 that macOS ships, it takes
and verifies the snapshot, then stops with `mapfile: command not found` before
pruning old ones.

### What a snapshot does not contain

A snapshot is the database and the env file. These live outside both and need
their own copy:

| What | Where (systemd) | Docker volume |
|---|---|---|
| Uploaded images and lesson files | `public/uploads/` in the checkout | `rohy-uploads` |
| Body-map regions, if edited in Settings | `public/bodymap-regions.json` | none: in the container |
| Lab catalogue, if edited in Settings | `server/data/lab_database.json` | none: in the container |
| Imported pathology slides | the `ROHY_PLUGIN_LIBRARY_DIRS` path | `rohy-plugin-library` |

```bash
sudo sh -c 'umask 077; tar czf /var/backups/rohy-files-$(date +%F).tar.gz \
    -C /opt/repos/rohy public/uploads public/bodymap-regions.json \
    server/data/lab_database.json'
```

The imaging starter content and the Kokoro model are downloads. They can be
fetched again and need no backup.

---

## Take a snapshot

```bash
sudo scripts/rohy-backup.sh --label baseline
```

Snapshots land at
`/var/backups/rohy/<timestamp>-<git-sha>-<label>/`, where the three
placeholders are filled in per run. A label may hold letters, digits, `.`, `_`
and `-`. Use a meaningful one
(`pre-import`, `pre-destructive`, `baseline`) so the snapshot is easy
to find later.

Verify the most recent snapshot is readable without writing a new one:

```bash
sudo scripts/rohy-backup.sh --check
```

`--check` runs `PRAGMA integrity_check` against the latest snapshot's
DB and prints `ok` or the corruption report.

List local snapshots:

```bash
sudo rohy-update list-backups
```

---

## The automatic pre-upgrade snapshot

Upgrades do not require running `rohy-backup.sh` by hand.
`bin/rohy-update apply` calls it as **step 2** of the apply
sequence, before it stops the service or checks out new code:

```text
1 Pre-flight   (no changes yet)
2 Backup       ← rohy-backup.sh --label pre-apply-<target>
3 Stop service
...
```

When the upgrade succeeds it records a **rollback recipe** at
`/var/lib/rohy/rollback/<sha>.json` pointing at that snapshot, so
`rohy-update rollback` knows exactly which one to restore. See the
[Updating manual](/operator/updating#rollback) for the rollback flow.

Retention is automatic on every write:

1. Snapshots created in the **last 24h** are always kept (paranoia gate).
2. The **last 10** snapshots by mtime are kept.
3. **Monthly** snapshots are kept for **12 months**.
4. Everything else is pruned, with its env copy.

`ROHY_BACKUP_KEEP_LAST` and `ROHY_BACKUP_KEEP_MONTHS` change the two numbers.

Separately, the server copies the database to
`database.sqlite.bak.<timestamp>.<version>` beside itself before it applies a
migration, and keeps the newest five. `ROHY_BACKUP_BEFORE_MIGRATE=0` turns
that off.

---

## Restore drill

Practise this before it is needed. Use a non-production box, or a
maintenance window:

### 1. Pick a snapshot

```bash
sudo rohy-update list-backups
```

Note the `NAME` column of the snapshot to restore.

### 2. Restore it

The simplest path restores the most-recent pre-apply snapshot and the
git sha that went with it:

```bash
sudo rohy-update rollback
```

To restore a snapshot other than the last apply:

```bash
sudo rohy-update restore-backup <snapshot-name>
```

Replace `<snapshot-name>` with a name from `list-backups`. The tool
stops the service, copies the snapshot DB over `$ROHY_DB`, offers to
restore the env file, and restarts. The code is left as it is, so a snapshot
from an older version is migrated forward when the service starts.

::: danger After a crash, restore by hand
SQLite keeps recent writes in `database.sqlite-wal`. A clean stop removes that
file, but a crash or a killed process leaves it, and SQLite then replays it
over the restored copy, which undoes or corrupts the restore. Since 3.1.40
`rohy-update` removes it before copying the snapshot in; an older one does
not. With an older one, if `ls /opt/data/rohy/` shows a `-wal` file while the
service is stopped, use the
[manual restore](#fully-manual-restore-when-the-tool-cannot-help).
:::

### 3. Verify

```bash
sudo systemctl status rohy
scripts/smoke.sh https://your-host/rohy
```

Then hard-refresh the SPA in a browser and log in. A restore that
passes `smoke.sh` but fails login usually indicates an env mismatch.
Confirm the restored env file matches the running code.

### Fully manual restore (when the tool cannot help)

If `rohy-update` itself is broken, restore by hand:

```bash
# 1. Stop the service
sudo systemctl stop rohy

# 2. Find the snapshot, newest first
sudo ls -1t /var/backups/rohy | head -3

# 3. Copy it in (replace <snapshot>), then remove the old write-ahead files
sudo cp /var/backups/rohy/<snapshot>/database.sqlite /opt/data/rohy/database.sqlite
sudo rm -f /opt/data/rohy/database.sqlite-wal /opt/data/rohy/database.sqlite-shm

# 4. Restore env if needed
sudo cp /var/backups/rohy-env/<snapshot>.env /etc/rohy/env
sudo chmod 600 /etc/rohy/env

# 5. The database must belong to the service user (User= in rohy.service)
ls -l /opt/data/rohy/database.sqlite

# 6. Start
sudo systemctl start rohy
```

---

## Docker installs

`rohy-update` is for systemd installs. In a container, run the same backup
script inside it and copy the result out. Set `C` to the compose command you
start Rohy with:

```bash
C="docker compose --env-file deploy/docker/.env -f deploy/docker/compose.image.yml"

# Take a snapshot inside the database volume, then copy it to the host
$C exec -e ROHY_BACKUP_DIR=/var/lib/rohy/backups rohy \
    bash scripts/rohy-backup.sh --label baseline
$C cp rohy:/var/lib/rohy/backups ./rohy-backups

# Uploads, and the signing secret (keep it apart from the database)
$C cp rohy:/opt/rohy/public/uploads ./rohy-uploads
$C cp rohy:/var/lib/rohy-secrets/jwt_secret ./rohy-jwt-secret
```

The script reports that the env file is missing. That is expected: a
container's settings are in `deploy/docker/.env` on the host, which you copy
yourself. There is no `jwt_secret` file if you set `JWT_SECRET` there.

To restore, stop Rohy, copy the snapshot in with a one-off container, and
start again (replace `<snapshot>` with a directory from `./rohy-backups`):

```bash
$C stop rohy
$C run --rm --no-deps --entrypoint sh rohy -c \
    'cp /var/lib/rohy/backups/<snapshot>/database.sqlite /var/lib/rohy/database.sqlite \
     && rm -f /var/lib/rohy/database.sqlite-wal /var/lib/rohy/database.sqlite-shm'
$C start rohy
```

---

## Off-site copies

Local snapshots survive a bad upgrade. They do **not** survive disk
failure or ransomware. The two one-line cron recipes (rsync / rclone)
live in [Updating § Off-site backups](/operator/updating#off-site-backups).
Encrypt off-site copies if they leave your control: `gpg --symmetric`
on the tarball is enough. The env copies in `/var/backups/rohy-env/` contain
`JWT_SECRET` and any API keys, and the recipes above do not include them:
store them separately from the database.

---

## Related

- [Updating](/operator/updating): the upgrade flow that snapshots automatically
- [Migrations runbook](/operator/migrations): why a destructive migration
  blocks auto-rollback and forces a manual restore
- [Incident playbooks](/operator/incidents): wedged-DB and failed-update recovery
