# Migrations runbook

How to inspect and apply schema migrations safely, what "additive" vs
"destructive" means in practice, and why the `migrations/MANIFEST.md`
contract is load-bearing for your rollback story.

::: tip Reference
`migrate.js` invocation and `rohy-update` flags are single-sourced in
[CLI & ops](/reference/cli/). *Additive migration*, *destructive
migration* and *forward-compatible* are defined in the
[Glossary](/reference/glossary).
:::

---

## How migrations run

Migrations are versioned SQL files in `migrations/` (`0001_initial.sql`,
`0002_...`, ...). The runner (`server/migrationRunner.js`) tracks applied
versions in the `schema_migrations` table by **version + checksum**.

Five things to know:

- **Auto-run on boot.** The server applies any pending migration on
  start-up. A normal upgrade requires no manual migrate step: `npm
  run production` / `systemctl start rohy` does it.
- **Backed up first.** When anything is pending, the runner copies the
  database to `<database>.bak.<timestamp>.<last pending version>` beside it,
  for example `database.sqlite.bak.2026-12-25T09-58-30-510Z.0078`, and keeps
  the newest five. A failed copy is logged and does not stop the migration, so
  this does not replace `scripts/rohy-backup.sh`.
  `ROHY_BACKUP_BEFORE_MIGRATE=0` turns it off.
- **One transaction per migration.** If one fails, the server logs the error
  and does not start; those applied before it in the same run stay applied.
- **Checksum-pinned.** If a file's contents change after it was applied,
  the runner aborts with `Migration checksum mismatch`, catching the
  drift immediately. A migration that has shipped stays as it is; a
  correction goes into a new migration.
- **Baseline stamping.** On a DB that already has the core tables but an
  empty `schema_migrations`, the runner stamps `0001` as applied instead
  of re-running it, so pre-existing installs are not re-bootstrapped.

---

## Inspect: status

The update tool surfaces pending migrations as part of its read-only
check:

```bash
sudo rohy-update check
```

The `━━ migrations ━━` block lists pending files and classifies them
from `migrations/MANIFEST.md` as **additive**, **destructive**, or
**unknown**. The list comes from git: the migration files added between your
version and the target. To see what a database has applied:

```bash
sudo sqlite3 /opt/data/rohy/database.sqlite \
  "SELECT name, applied_at FROM schema_migrations ORDER BY version DESC LIMIT 5"
```

---

## Dry-run

A dry-run checks that no applied migration file has changed and lists what is
pending, without touching the DB:

```bash
cd /opt/repos/rohy
sudo ROHY_DB=/opt/data/rohy/database.sqlite node scripts/migrate.js --dry-run
```

It prints the full SQL of each pending migration (and any baseline stamp) and
makes zero writes. **It does not run the SQL**, so a clean dry-run does not
prove that a migration will succeed. `bin/rohy-update apply` runs it as
step 6 and, since 3.1.40, then runs the pending migrations on a copy of the
snapshot it has just taken, which is the test that the SQL works on this
install's data. If either fails, the database is untouched and the update is
rolled back. With a `rohy-update` from 3.1.39 or older there is no trial run,
and a failed dry-run leaves the service stopped on the new code: follow
[Manual recovery](/operator/updating#manual-recovery-when-even-rollback-fails).

Apply for real (rarely needed by hand; the server does it on boot):

```bash
sudo systemctl stop rohy
sudo ROHY_DB=/opt/data/rohy/database.sqlite node scripts/migrate.js
sudo systemctl start rohy
```

Always set `ROHY_DB`. The script does not read `/etc/rohy/env`; without the
variable it opens `server/database.sqlite` inside the repo, creating it if it
is missing, and reports success on the wrong database.

---

## Additive vs destructive

The policy in `migrations/MANIFEST.md` classifies every migration. The
distinction is about whether the previous release's code can still run
against the new schema.

**Additive** (always allowed, marked `additive`):

- `CREATE TABLE` for a new table
- `ALTER TABLE ... ADD COLUMN` (with a default or NULL allowed)
- `CREATE INDEX` / `CREATE UNIQUE INDEX` / partial indexes
- `CREATE TRIGGER` that leaves existing read/write semantics unchanged
- Default-value changes that leave existing rows untouched
- A table rebuild that **preserves all column names + types**
  (SQLite's only way to widen a column / drop NOT NULL): mechanically
  destructive, semantically additive

**Destructive** (forbidden in a single release, marked `destructive`):

- `DROP TABLE`, `DROP COLUMN` (or a rebuild that omits a column)
- `RENAME COLUMN` to a different name
- Type narrowing, or removing a CHECK constraint
- Adding a NOT NULL column without a default
- Adding a unique index where duplicates already exist
- `DELETE` / `UPDATE` that destroys existing user data without a guard
  predicate (e.g. no `WHERE NOT EXISTS (SELECT 1 FROM <ref> WHERE ...)`)

A real example from the manifest: `0022_voice_surface_collapse.sql` was
reclassified from `additive` to `destructive` in the 2026-05-14 audit
because it does predicate-based `DELETE`s on user-authored tables
(`platform_settings`, `cases`) without an FK guard. Operators who
already applied it are unaffected; operators upgrading past it now
go through the `--allow-destructive` gate.

### How a destructive change ships anyway

It is split across **at least three releases**: expand and contract.

| Release | Change |
|---|---|
| N | Add the new column/table/index. Start dual-writing. Reads still hit the old. |
| N+1 | Backfill into the new shape. Switch reads to the new. Keep dual-writing. |
| N+2 | Stop writing the old. Mark old column deprecated in the manifest. |
| N+3 (>= 30 days later) | Drop the old. Mark the migration `destructive` here. |

At every step the previous release still runs without crashing.
Rollback is safe up to N+2; past N+3, restoring the destructive change
requires a pre-N+3 backup
(see [Backup & restore](/operator/backup-restore)).

---

## The MANIFEST contract

`migrations/MANIFEST.md` is not documentation: it is a policy file
the update tool reads. Before applying, `bin/rohy-update`:

1. Reads the manifest at the **target** git sha.
2. For each pending migration, reads its `Type` column.
3. `additive`: goes ahead.
4. `destructive`: refuses unless `--allow-destructive` is passed.
5. `unknown` (migration not in the manifest): refuses to apply at
   all. It fails closed.

Adding a migration therefore also requires adding its manifest row in
the same commit. A release that ships a migration without a manifest
row makes `rohy-update` refuse the whole upgrade. `rohy-update check` says so
beforehand:

```text
! one or more migrations missing from migrations/MANIFEST.md — apply will refuse
```

That is a bug in the release. Do not hand-edit the manifest to work
around it; wait for a fix release.

---

## Applying when destructive migrations are pending

If `check` reports destructive migrations:

1. **Read the release notes.** Major bumps often require stepping
   through an intermediate version first: skipping one breaks the
   forward-compat invariant.
2. **Take an extra manual snapshot:**

   ```bash
   sudo scripts/rohy-backup.sh --label pre-destructive
   ```

3. **Apply with the explicit gate:**

   ```bash
   sudo rohy-update apply --allow-destructive
   ```

   It asks once, for the whole update; `--yes` skips the question.

::: danger Rollback is not automatic after a destructive apply
Once a destructive migration has run, old code cannot read the new
schema, so `rohy-update rollback` refuses. Recovery is a manual
`restore-backup` of the pre-destructive snapshot, which means losing
anything written since. Check out the old code first; the order is in
[Updating § Rollback](/operator/updating#rollback).
:::

---

## Related

- [Updating](/operator/updating): the full upgrade flow and the `--allow-destructive` gate
- [Update strategy](/operator/update-strategy): why expand-and-contract was chosen
- [Backup & restore](/operator/backup-restore): the snapshot you need before a destructive apply
- [Incident playbooks](/operator/incidents): recovering from a failed migration
