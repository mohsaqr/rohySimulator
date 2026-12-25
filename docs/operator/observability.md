# Observability

What Rohy emits at runtime: health endpoints, the NDJSON access log,
slow-query warnings, request-id correlation, and the env knobs that control
it.

::: tip Reference
The `ROHY_LOG_*` and `ROHY_SLOW_QUERY_MS` env vars are single-sourced
in [Config & env](/reference/config/). Terms are locked in the
[Glossary](/reference/glossary).
:::

---

## Health endpoints

All three are public, so a monitor needs no account. Behind the shipped
proxies they are under `/rohy`, for example
`https://your-host/rohy/api/health`.

| Endpoint | 200 means | Use it for |
|---|---|---|
| `/api/health` | The process answers. Returns `version`, `started_at` and `uptime_s`; no database call | Liveness, and which version is running |
| `/api/ready` | The database answers, migrations are applied, and at most 1,000 learning events were rejected in 24 hours (`ROHY_REJECTED_EVENTS_ALERT`). Otherwise 503 | Load balancers, checks after a deploy |
| `/api/health/plugins` | Every content origin in `ROHY_PLUGIN_ORIGINS` answers, or none is configured. Otherwise 503 | Imaging and slide content |

`/api/ready` and `/api/health/plugins` accept 30 requests a minute per IP
address. There is no Prometheus endpoint.

---

## NDJSON structured log

In production Rohy writes one JSON object per line (NDJSON). Request and
query entries go to stdout and carry a `timestamp`, `level`, `event`, and
event-specific fields:

```json
{"timestamp":"2026-05-16T03:00:00.000Z","level":"warn","event":"slow_query","request_id":"...","operation":"all","duration_ms":142.5,"threshold_ms":100,"sql":"SELECT ... FROM ... WHERE ... = ?"}
```

Every completed request is an `event` of `request`, with `method`, `path`,
`status`, `duration_ms` and `user_id`. A 4xx or 5xx answer adds an
`http_error` entry with the same fields.

Messages from the server's components have another shape, with `ts`,
`component` and `msg` in place of `timestamp` and `event`. Their `warn` and
`error` lines go to **stderr**, so a shipper must collect both streams:

```json
{"ts":"2026-05-16T03:00:00.000Z","level":"info","component":"retention","msg":"retention sweep finished","removed":0}
```

On a systemd box both streams go to the journal. Read it with:

```bash
sudo journalctl -u rohy -f                 # follow
sudo journalctl -u rohy --output=cat       # raw NDJSON, pipe to a shipper
```

In Docker:

```bash
docker compose -f deploy/docker/compose.image.yml logs -f rohy
```

Rohy writes no log file and rotates nothing itself. journald limits its own
size. Docker's default `json-file` driver does not: set `max-size` and
`max-file` under `log-opts` in `/etc/docker/daemon.json`. `rohy-update` keeps
a short record of each run in `/var/log/rohy-update.log`.

To ship it, pipe `journalctl --output=cat` to a SIEM, Loki, or S3.
When logs are not shipped, set `ROHY_LOG_LEVEL=warn` so the box does
not spend I/O on `info`/`debug` lines nobody reads.

---

## Log levels

`ROHY_LOG_LEVEL` controls the floor. Entries below the configured level
are dropped before serialization, at no extra cost:

| Level | Numeric | Use |
|---|---|---|
| `debug` | 10 | Per-query SQL summaries. Noisy: dev or incident use only. |
| `info` | 20 | Default. Lifecycle and notable events. |
| `warn` | 30 | Slow queries, degraded paths. Recommended prod floor if not shipping logs. |
| `error` | 40 | Failures only. |

An unrecognised value falls back to `info`. `LOG_LEVEL`, if set, overrides
`ROHY_LOG_LEVEL` for the component messages only.

---

## Slow-query log

Every SQLite query is timed. If a query exceeds the threshold a
`slow_query` warning is emitted with the **sanitized** SQL (string and
numeric literals replaced with `?`, whitespace collapsed, truncated to
500 chars, so the log holds no row data), the duration, the
threshold, the operation, and the `request_id`.

Threshold resolution, in order:

1. `ROHY_SLOW_QUERY_MS` env var (if a finite number >= 0)
2. A `slow_query_ms` (then `observability_slow_query_ms`) row in the
   `platform_settings` table, read at boot. No settings screen writes it
3. **Default: 100 ms**

Setting `ROHY_SLOW_QUERY_MS` pins the threshold, since the env var takes
precedence. Lower it temporarily during a latency investigation, and raise it back
afterward.

---

## Request-id correlation

Every request gets an id (from the inbound `X-Request-Id` header if it
matches the expected pattern, otherwise a generated UUID). The id is:

- propagated back on the response so the caller can correlate,
- carried in an async-local context for the life of the request,
- stamped onto every `slow_query` and per-query debug log line as
  `request_id`.

A slow page is therefore one `grep` away from every SQL statement it ran:

```bash
sudo journalctl -u rohy --output=cat \
  | grep '"request_id":"<the-id>"'
```

Replace `<the-id>` with the id from the response header or the error the
user reported.

### Paths excluded from access logging

`ROHY_LOG_SKIP_PATHS` (default `/api/proxy/llm,/health`) is a
comma-separated list of paths excluded from the access log. A trailing `*`
matches by prefix; otherwise the path matches exactly or as a path segment.

API paths are compared **without** their `/api` prefix. The default therefore
silences `/api/health` but not `/api/proxy/llm`. To silence the LLM proxy and
the readiness probe as well:

```bash
ROHY_LOG_SKIP_PATHS=/proxy/llm,/health,/ready
```

The access log never contains a request or response body, so prompts are not
in it, and tokens in a URL are replaced with `[redacted]`.

---

## A quick health pulse

For "did the last deploy break something," the in-memory Oyon health
endpoint gives per-endpoint 4xx/5xx counts for the last 5 min / 1 hour
without parsing logs:

```bash
curl -ksS https://your-host/rohy/api/addons/oyon/admin/health \
     -H "Authorization: Bearer $TOKEN" | jq
```

Detail and the operator-gate rules are in
[Deploy & harden § Live operator dashboard](/operator/deploy#deploy-verification-live-monitoring).

---

## Related

- [Deploy & harden](/operator/deploy#deploy-verification-live-monitoring): the deploy verifier and health endpoint
- [Retention & purges](/operator/retention): how the log tables age out (the audit log never does)
- [Incident playbooks](/operator/incidents): using request-id and slow-query during a latency incident
