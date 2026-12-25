# Incident playbooks

Short, do-this-now procedures for the incidents an operator
most often hits. Each ends with how to confirm recovery.

::: tip Reference
Commands, flags and env vars referenced here are single-sourced in
[CLI & ops](/reference/cli/) and [Config & env](/reference/config/).
Terms are locked in the [Glossary](/reference/glossary).
:::

::: danger Snapshot before you mutate
Every recovery below that touches the DB can lose data. If the current
DB is salvageable at all, take a snapshot first:
`sudo scripts/rohy-backup.sh --label pre-incident`.
:::

---

## 1. Wedged local DB (will not open / SQLITE_BUSY / corrupt WAL)

**Symptom:** service will not start, the journal shows SQLite
open/lock/WAL errors, or `PRAGMA integrity_check` fails.

```bash
# 1. Stop the service so nothing is touching the files
sudo systemctl stop rohy

# 2. Copy the database and its side files as they are
sudo cp -a /opt/data/rohy /opt/data/rohy-incident

# 3. Is another process holding the file? (SQLITE_BUSY) Stop it if so
sudo fuser -v /opt/data/rohy/database.sqlite

# 4. Open it and check it; SQLite replays the write-ahead log on open
sudo sqlite3 /opt/data/rohy/database.sqlite 'PRAGMA integrity_check;'

# 5. If that prints "ok", start
sudo systemctl start rohy
```

Do not delete `database.sqlite-wal` to clear an error: it holds the most
recent writes, and deleting it loses them.

If the check fails, the database is damaged. Restore the most recent good
snapshot with the
[manual restore](/operator/backup-restore#fully-manual-restore-when-the-tool-cannot-help),
which also removes the side files. `rohy-update restore-backup` leaves them in
place, and SQLite would replay them over the restored copy.

For a **dev box** the documented reset is: stop the server, delete
`server/database.sqlite{,-shm,-wal}`, restart. Migrations and seeders
re-run automatically. Do not do this on a box with real data: it is a
data-loss reset.

**Recovered when:** `sudo systemctl status rohy` is active and
`scripts/smoke.sh https://your-host/rohy` passes. Full drill in
[Backup & restore](/operator/backup-restore#restore-drill).

---

## 2. Failed update + rollback

**Symptom:** `rohy-update apply` exited non-zero.

In almost all cases the tool has already rolled back: it restores the
snapshot, checks out the old sha, and restarts before exiting. Failures in
the pre-flight or backup steps change nothing. Look for:

```text
! auto-rollback to <old-sha>
✓ DB restored from /var/backups/rohy/...
! rolled back to <old-sha> (was attempting update).
```

If that appears, the server code and the database are back on the old version.
Since 3.1.40 the rollback also rebuilds the browser app; with an older
`rohy-update`, rebuild it if the update had already passed its build step.
Then confirm (`<user>` is `User=` in
`rohy.service`):

```bash
cd /opt/repos/rohy && sudo -u <user> npm run build
sudo systemctl status rohy
git -C /opt/repos/rohy log -1 --oneline
```

Two failures stop the tool **without** a rollback: `migration dry-run failed`
and `service did not start within 60s`. The new code is then checked out and
the service may be stopped. In that case, or if the output says
`MANUAL RECOVERY REQUIRED`, follow
[Updating § Manual recovery](/operator/updating#manual-recovery-when-even-rollback-fails):
stop the service, restore the pre-apply snapshot, check out the version you
were on, `npm install && npm run build`, start. That version is the first sha
in the last `apply start:` line of `/var/log/rohy-update.log`.
`/var/lib/rohy/rollback/last` describes the last apply that *succeeded*, not
the one that failed.

::: danger Undoing a successful apply with a destructive migration
If the last successful apply included a **destructive** migration,
`rohy-update rollback` refuses, because old code cannot read the new
schema, and prints the manual steps: `restore-backup` the pre-apply snapshot,
then check out and build the old version. You
lose anything written since. See
[Migrations runbook](/operator/migrations#applying-when-destructive-migrations-are-pending).
:::

**Recovered when:** service is active, `rohy-update check` shows the
intended sha, and the SPA loads and login works in a
browser. Then file a bug with `/var/log/rohy-update.log` attached.

---

## 3. TTS provider outage

**Symptom:** patient voice silent, or 5xx from `/api/tts`; trainees
report no audio.

Rohy has four TTS engines (Google, OpenAI, Kokoro, Piper). Each voice
belongs to one engine, and a configured voice is never substituted: if its
engine is down, unkeyed or disabled, that character is silent and
`/api/tts` answers 400 `invalid_voice` (or 5xx if the engine fails
mid-request). An outage is usually confined to one engine.

1. **Identify which.** Check the journal for the failing engine, and open
   **Settings → Voice**: each engine's card shows "✓ ready" or the reason it
   cannot play.

   ```bash
   sudo journalctl -u rohy -n 100 --no-pager | grep -i tts
   ```

2. **Move affected characters to a local voice.** There is no platform
   engine to switch. Re-pick the voice on the affected personas
   (**Settings → Agents**) or cases (case editor) to a **Kokoro** voice
   (in-process ONNX, no network, unless you configured a remote Kokoro host)
   or a **Piper** voice if installed. The
   change applies to new utterances with no restart. Per-language
   **Default voices** set to a local voice keep characters with no
   configured voice speaking through an outage.

3. **If it is a cloud key/quota problem**, the provider's own dashboard
   shows it (rate limit or billing). Fix the key or quota, then move the
   characters back if you want the cloud voice.

4. **Kokoro not warmed** (cold-start stutter on first request after a
   restart) is expected and self-heals: it warms at boot, and settles
   within a few seconds.

**Recovered when:** a fresh session produces patient audio with the
configured voice and `journalctl` shows no new TTS errors.

---

## 4. High latency

**Symptom:** pages slow, trainees report lag.

1. **Find the slow queries.** They are already logged as `slow_query`
   warnings (default threshold 100 ms):

   ```bash
   sudo journalctl -u rohy --output=cat | grep '"event":"slow_query"' | tail -20
   ```

2. **Correlate a specific slow request.** Take the `request_id` from a
   user-reported error or a slow log line and pull everything it did:

   ```bash
   sudo journalctl -u rohy --output=cat | grep '"request_id":"<the-id>"'
   ```

   Temporarily set `ROHY_LOG_LEVEL=debug` to get per-query SQL
   summaries, then revert it; debug is noisy. See
   [Observability](/operator/observability) for the full field list.

3. **Check the obvious resource walls:**
   - Disk near full (`df -h`): SQLite degrades hard when the filesystem
     is full, and the pre-flight needs 3× DB size free for the next upgrade.
   - Retention did not run: unbounded log tables make scans slow. Confirm
     the `sweep-retention.js --apply` cron from
     [Retention & purges](/operator/retention) is installed and check its
     log.
   - Edge: no WAF or rate-limiter. Express's limiter is per-process; a
     burst can saturate one box. Add an edge limiter.

4. **Scale decision.** Sustained load above what SQLite handles (~50+
   concurrent users) needs a larger host: SQLite is the only database Rohy
   runs on. See
   [Deploy & harden § Postgres readiness](/operator/deploy#postgres-readiness).

**Recovered when:** `slow_query` warnings drop back to baseline and page
latency is acceptable in a browser.

---

## 5. Locked-out administrator

**Symptom:** the only administrator typed five wrong passwords and the
account is locked.

The lock lifts by itself after 15 minutes. To lift it now:

```bash
cd /opt/repos/rohy
sudo -u <user> env ROHY_DB=/opt/data/rohy/database.sqlite \
    node scripts/unlock-user.js admin

# Docker
docker compose -f deploy/docker/compose.image.yml exec rohy \
    node scripts/unlock-user.js admin
```

Replace `<user>` with the service user (`User=` in `rohy.service`) and `admin`
with the locked username. The password stays the same, and the unlock is
written to the audit log.

**Recovered when:** the script prints `unlocked` and the login works.

---

## 6. Service fails at once with `status=226/NAMESPACE`

**Symptom:** on a new systemd install `rohy` never starts, and
`systemctl status rohy` shows `226/NAMESPACE`.

The unit lists the directories Rohy may write to, and systemd refuses to start
it if one is missing. `public/uploads` is not part of a fresh checkout. Create
the missing directories as the service user:

```bash
sudo install -d -o <user> -g <user> \
    /opt/repos/rohy/public/uploads /opt/data/rohy /var/cache/rohy-hf
sudo systemctl restart rohy
```

**Recovered when:** `sudo systemctl status rohy` is active.

---

## 7. Audit chain does not verify

**Symptom:** `rohy-audit-verify` is listed by `systemctl --failed`, or
`node scripts/verify-audit-chain.js` exits 2.

Treat it as a security incident. Copy the database directory before anything
else writes to it, read the verdict, which names the first broken row, and
compare that row with the newest snapshot:

```bash
sudo cp -a /opt/data/rohy /opt/data/rohy-incident
sudo journalctl -u rohy-audit-verify -n 50 --no-pager
```

Exit code 1 is a failure to run the check, not a broken chain. See
[Audit chain](/security/audit-chain).

---

## Related

- [Backup & restore](/operator/backup-restore): the restore drill the wedged-DB and failed-update playbooks lean on
- [Updating](/operator/updating): auto/manual rollback detail
- [Migrations runbook](/operator/migrations): destructive-migration recovery
- [Observability](/operator/observability): request-id and slow-query mechanics
- [Retention & purges](/operator/retention): the cron whose absence causes slow scans
