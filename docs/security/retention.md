# Data retention

Rohy distinguishes **soft-delete** (a row hidden from reads but still on
disk) from **physical purge** (a row `DELETE`d permanently). Time-bounded
log tables are physically purged on a schedule; user-authored domain rows
are soft-deleted and only physically removed by the retention process.

## Soft-delete vs physical purge

Migration `0005_retention.sql` ("Stage E7 soft-delete + retention
readiness") added a `deleted_at DATETIME` column to user-authored / domain
tables — including `users`, `cases`, `sessions`, `interactions`,
`clinical_notes`, `agent_templates`, `scenarios`, `medications`,
`case_investigations`, `lab_definitions` — with indexes on each
`deleted_at`. A soft-deleted row has `deleted_at` set; reads filter
`deleted_at IS NULL`, so it disappears from the UI and API without being
destroyed.

The same migration rebuilt `users` so a purge can set `email` (and other
PII) to `NULL` while preserving the anonymized ownership-anchor row — so a
purged user's sessions still have a valid (now anonymized) owner rather
than dangling. Authentication treats a soft-deleted user as inactive: a
non-`NULL` `deleted_at` causes **403** on every request (see
[RBAC &amp; auth model](/security/rbac)).

## What deletes data, and when

Two paths physically delete rows. The [Retention &amp; purges](/operator/retention)
operator page has the commands and variables.

- **The in-process scheduler** (`server/lib/retention.js`) runs inside the
  server once a day. It deletes Oyon measurements past each tenant's
  retention window, and identifier logs (`login_logs`, ended login
  sessions, superseded terms acceptances, decided registration requests)
  past a horizon the operator sets with `ROHY_RETENTION_*_DAYS`. Each
  identifier-log horizon is off until it is set. A run that removed anything
  appends one `retention_sweep` row to the [audit chain](/security/audit-chain).
  `ROHY_RETENTION_SCHEDULER=0` turns it off.
- **The log sweep script** (`node scripts/sweep-retention.js`) deletes
  time-bounded activity logs (`event_log`, `learning_events`,
  `learning_events_rejected`, `interactions`, `alarm_events`,
  `llm_request_log`, `client_logs`) older than `--days N` (default 365). It
  is a dry run unless `--apply` is passed, and it runs only when the operator
  schedules it.

`system_audit_log` is **never** swept. Its rows form a hash chain, and a gap
would make verification report tampering. Audit-log retention would need a
checkpoint-and-snapshot design first.

::: danger
Both paths are a **physical `DELETE`**. Deleted rows are gone; there is no
soft-delete tombstone for the time-bounded tables. Set each window
deliberately and keep off-site backups (see the
[Hardening checklist](/security/hardening)) before scheduling the sweep.
:::

## Per-tenant Oyon retention

Oyon measurements have their **own** retention window per tenant, not a
global one. The scheduler reads `oyon_settings.retention_days` for every
tenant with a positive value and deletes rows older than that from
`oyon_emotion_records`, `oyon_signal_windows`, `oyon_signal_events` and
`oyon_raw_streams`. Per-tenant Oyon retention is configured in
**Settings → Oyon** (**Retention (days)**); see
[Oyon &amp; EU AI Act](/security/oyon-ai-act) for the privacy posture of that
data.

## Verifying retention posture

`bash scripts/audit-retention.sh` exercises the retention contract against
a running server. Run it as part of deploy verification (see the
[Hardening checklist](/security/hardening)).
