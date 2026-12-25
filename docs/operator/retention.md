# Retention & purges

How data ages out of Rohy. There are two paths:

- the **in-process scheduler**, which runs inside the server once a day and
  applies per-tenant Oyon retention and the optional identifier-log
  horizons;
- the **log sweep script**, `scripts/sweep-retention.js`, which deletes
  time-bounded activity logs and runs only when you schedule it.

The audit log (`system_audit_log`) is never swept by either. Its rows form a
[hash chain](/security/audit-chain), and deleting any of them would make
verification report tampering.

::: tip Reference
Script invocation and the `ROHY_RETENTION_*` env vars are single-sourced in
[CLI & ops](/reference/cli/) and [Config & env](/reference/config/). Terms
are locked in the [Glossary](/reference/glossary).
:::

---

## The in-process scheduler

`server/lib/retention.js` starts with the server. The first run comes 5–20
minutes after boot, then once a day (±1 hour of jitter). Each run:

- deletes Oyon measurements older than each tenant's **Retention (days)**
  (`oyon_settings.retention_days`), from `oyon_emotion_records`,
  `oyon_signal_windows`, `oyon_signal_events` and `oyon_raw_streams`;
- deletes identifier logs past a horizon, but only for the ones you set
  (each is off when unset):

| Variable | What it removes |
|---|---|
| `ROHY_RETENTION_LOGIN_LOGS_DAYS` | `login_logs` rows older than N days |
| `ROHY_RETENTION_ACTIVE_SESSIONS_DAYS` | ended or expired login sessions whose last activity is older than N days |
| `ROHY_RETENTION_TERMS_ACCEPTANCES_DAYS` | superseded terms acceptances older than N days; each user's latest acceptance is always kept |
| `ROHY_RETENTION_REGISTRATION_DAYS` | decided registration requests older than N days (pending ones are kept), and the IP of invite uses older than N days |

Deletes run in batches of 1,000 rows so no statement holds the write lock
for long. Every run logs one `retention sweep finished` line. A run that
removed anything also appends one `retention_sweep` row to the audit log,
with the counts in its metadata.

Set `ROHY_RETENTION_SCHEDULER=0` to turn the scheduler off and leave
retention to an external job.

### Per-tenant Oyon retention

Set it under **Settings → Oyon** for the tenant. A tenant with no
retention configured keeps its Oyon records until one is set.

---

## The log sweep script

`scripts/sweep-retention.js` deletes rows older than a horizon from these
time-bounded tables:

| Table | Timestamp column |
|---|---|
| `event_log` | `timestamp` |
| `learning_events` | `timestamp` |
| `learning_events_rejected` | `received_at` |
| `interactions` | `timestamp` |
| `alarm_events` | `triggered_at` |
| `llm_request_log` | `request_timestamp` |
| `client_logs` | `received_at` |

It is a **dry run** unless you pass `--apply`. The horizon is `--days N`
(default **365 days**). `--json` prints one machine-readable summary.

```bash
cd /opt/repos/rohy
export ROHY_DB=/opt/data/rohy/database.sqlite      # the live database, see below
node scripts/sweep-retention.js                    # dry run: what would be deleted
node scripts/sweep-retention.js --days 90 --apply  # delete rows older than 90 days
```

The sweep is not automatic. Schedule it with cron, for example weekly:

```text
23 4 * * 0 cd /opt/repos/rohy && ROHY_DB=/opt/data/rohy/database.sqlite /usr/bin/node scripts/sweep-retention.js --days 90 --apply --json | logger -t rohy-retention
```

Run it as the service user (`User=` in `rohy.service`), for example from
`sudo crontab -u <user> -e`.

::: warning Always set `ROHY_DB`
The script does not read `/etc/rohy/env`. Without `ROHY_DB` it opens
`server/database.sqlite` inside the checkout, creating it if needed, and
reports 0 rows while the live database keeps growing.
:::

In Docker the variable is already set in the container. Schedule this on the
host, with the compose file you run:

```bash
docker compose -f deploy/docker/compose.image.yml exec -T rohy \
    node scripts/sweep-retention.js --days 90 --apply --json
```

::: warning `retention-sweep.js` is deprecated
`scripts/retention-sweep.js` now delegates to `sweep-retention.js`, and with
`--apply` also runs the per-tenant Oyon sweep, which needs `JWT_SECRET`. It
maps `ROHY_RETENTION_DAYS` / `RETENTION_DAYS` onto `--days`, ignores the
`*_SECONDS` variables, and is also a dry run unless `--apply` is passed. A
cron line written for the old script deletes nothing until you add
`--apply`. Move existing cron lines to `sweep-retention.js`.
:::

---

## Verifying retention

- The scheduler's runs appear in the server log as
  `retention sweep finished`, and in the audit log as `retention_sweep`
  rows when anything was removed.
- The sweep script prints its per-table counts after the usual startup log
  lines; with `--json` the last line is the summary, which
  carries `horizon_days`, `totalDeleted` and `results`.

A run that deletes 0 rows is normal and healthy: nothing has aged past the
window yet.

---

## Related

- [Deploy & harden](/operator/deploy#retention): where retention sits in the prod checklist
- [Observability](/operator/observability): the audit-log and NDJSON surfaces
- [Backup & restore](/operator/backup-restore): snapshots are pruned by a separate, backup-specific policy
