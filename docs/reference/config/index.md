# Config &amp; environment reference

Every environment variable Rohy reads, scanned **from source** across `server/**`, `bin/**`, and `scripts/**`, cross-referenced against `server/config/validateEnv.js` for required-ness and recommended-in-production hints.

::: tip Regenerate
This page is generated. Do not hand-edit. Re-run `npm run docs:gen:config` after changing env usage or the validator.
:::

::: warning Security-sensitive variables
The following variables carry credentials or signing material. Never commit them, log them, or expose them to the browser. Store them in the operator env file with restricted permissions:

- `ANTHROPIC_API_KEY`
- `AUDIT_HASH_KEY`
- `GITHUB_TOKEN`
- `GOOGLE_API_KEY`
- `GOOGLE_TTS_API_KEY`
- `JWT_SECRET`
- `OPENAI_API_KEY`
- `ROHY_ADMIN_PASSWORD`
- `ROHY_CONTENT_TOKEN`
- `ROHY_KOKORO_API_KEY`
- `ROHY_PASSWORD`
- `ROHY_PLUGIN_ORIGIN_TOKENS`
- `ROHY_PROVA_INSTALLATION_KEY`
- `ROHY_SETUP_TOKEN`
- `ROHY_TOKEN`
- `SURVEY_DEDUPE_KEY`
:::

## Core server

| Variable | Required | Default | Purpose | Source |
| --- | --- | --- | --- | --- |
| `HTTPS_PORT` | No | — | HTTPS listen port (used when TLS cert/key are set). | `server/server.js:79` |
| `NODE_ENV` | No | `development` | Runtime mode; `production` tightens defaults and enables prod-only validation. | `server/logger.js:40`<br>`server/logger.js:41`<br>`server/middleware/authTtl.js:65`<br>_+14 more_ |
| `PORT` | No | — | HTTP listen port. | `server/server.js:59` |

## Auth/security

| Variable | Required | Default | Purpose | Source |
| --- | --- | --- | --- | --- |
| `ALLOW_DEFAULT_USERS` | No | — | Bootstrap-only flag to seed default users on first boot. | `server/seeders/users.js:113` |
| `AUDIT_HASH_KEY` | No | — | _see source_ **⚠ secret — see security note above.** | `server/audit-chain.js:75` |
| `GITHUB_TOKEN` | No | — | Fallback credential for `npm run setup:content` when ROHY_CONTENT_TOKEN is unset. Install-time only; no runtime code reads it. **⚠ secret — see security note above.** | `scripts/setup-content.mjs:96` |
| `JWT_EXPIRY` | No | `7d` | Lifetime of issued JWTs. | `server/middleware/authTtl.js:42` |
| `JWT_SECRET` | Yes | `rohy-audit-digest` / `rohy-survey-dedupe` | Secret used to sign/verify auth + audit tokens. Fatal if unset. _Fatal if unset (validateEnv pushes an error)._ **⚠ secret — see security note above.** | `server/audit-chain.js:75`<br>`server/lib/pluginOpaqueRefs.js:59`<br>`server/lib/requestPrincipal.js:28`<br>_+4 more_ |
| `ROHY_ADMIN_EMAIL` | No | — | Email for the provisioned first admin. Defaults to &lt;username&gt;@rohy.local. | `server/seeders/users.js:60` |
| `ROHY_ADMIN_NAME` | No | — | Display name for the provisioned first admin. Defaults to "System Administrator". | `server/seeders/users.js:61` |
| `ROHY_ADMIN_PASSWORD` | No | — | Password for the provisioned first admin. Must satisfy the normal password policy or the seeder refuses it. **⚠ secret — see security note above.** | `server/seeders/users.js:59` |
| `ROHY_ADMIN_USERNAME` | No | — | Provisions the first admin on first boot (with ROHY_ADMIN_PASSWORD). Applied only while the users table is empty. | `server/seeders/users.js:58` |
| `ROHY_CONTENT_TOKEN` | No | — | A GitHub token with read access to the content repository, read by `npm run setup:content` if set. The content repository is now PUBLIC, so no credential is needed and this variable can be left unset; it remains supported for a deployment that mirrors the archives behind its own private release. Install-time only: nothing at runtime reads it. `GITHUB_TOKEN` is accepted as a fallback, as is the `gh` CLI when the machine is logged in. Installing from a local file with `--from` needs no token at all, because the installer trusts the archive's SHA-256 rather than the host it came from. **⚠ secret — see security note above.** | `scripts/setup-content.mjs:96` |
| `ROHY_DISABLE_AUTH_RATE_LIMIT` | No | — | Disables the auth-endpoint rate limiter (dev/test). | `server/routes/auth-routes.js:182`<br>`server/routes/registration-routes.js:46`<br>`server/routes/terms-routes.js:57`<br>_+1 more_ |
| `ROHY_KOKORO_API_KEY` | No | `'' (empty string)` | Bearer key for ROHY_KOKORO_URL, and sent ONLY to that URL — never to a URL saved in Settings → Voice. A key saved in Settings overrides it. Missing while the URL is set: every request is refused and speech falls back to the local model (boot warns). **⚠ secret — see security note above.** | `server/services/kokoroTts.js:637` |
| `ROHY_PLUGIN_ORIGIN_TOKENS` | No | — | Comma-separated `&lt;pluginId&gt;=&lt;token&gt;` credentials rohy presents to each plugin content origin, so an origin can be closed to the public rather than merely unadvertised. Sent only on rohy's own server-to-server fetch as `Authorization: Bearer &lt;token&gt;` — never returned to a browser, never logged, and never the caller's own credential: the proxy forwards no cookies, no Authorization header and no query string from the learner. Per DEPLOYMENT rather than per user, so one installation's access can be revoked without touching the others. Unset means the origin is fetched anonymously, which is correct for a public origin. Malformed is fatal at boot. **⚠ secret — see security note above.** | `server/lib/pluginOriginTokens.js:84` |
| `ROHY_PROVA_INSTALLATION_KEY` | No | `'' (empty string)` | An installation key minted in Prova (Installations ▸ Add a trusted installation) for an installation we run: its reports go straight to triage. Unset, rohy registers itself with Prova on first use (production: at start) and its reports wait in Prova's unverified queue until someone trusts the installation. **⚠ secret — see security note above.** | `server/routes/report-routes.js:57` |
| `ROHY_SETUP_TOKEN` | No | `'' (empty string)` | _see source_ **⚠ secret — see security note above.** | `server/routes/auth-routes.js:91`<br>`server/routes/auth-routes.js:94` |
| `ROHY_TOKEN` | No | — | _see source_ **⚠ secret — see security note above.** | `scripts/llm-language-smoke.mjs:47`<br>`scripts/translate-locales.mjs:121` |
| `ROHY_TRUST_PROXY` | No | `loopback` | Express `trust proxy` setting (proxy hop count / IP / preset). | `server/server.js:90` |
| `SURVEY_DEDUPE_KEY` | No | — | _see source_ **⚠ secret — see security note above.** | `server/routes/surveys-routes.js:49` |
| `TLS_CERT_PATH` | No | `'' (empty string)` | Path to TLS certificate; must be paired with `TLS_KEY_PATH`. _Conditionally required: if either of TLS_CERT_PATH / TLS_KEY_PATH is set, both must be._ | `server/routes/help-routes.js:180`<br>`server/server.js:80` |
| `TLS_KEY_PATH` | No | `'' (empty string)` | Path to TLS private key; must be paired with `TLS_CERT_PATH`. _Conditionally required: if either of TLS_CERT_PATH / TLS_KEY_PATH is set, both must be._ | `server/routes/help-routes.js:180`<br>`server/server.js:81` |

## Database

| Variable | Required | Default | Purpose | Source |
| --- | --- | --- | --- | --- |
| `ROHY_DB` | No | — | Absolute path to the SQLite database file. _Recommended in production (validateEnv warns when unset)._ _Recommended in production (DB otherwise lives inside the repo tree)._ | `scripts/import-loinc-mapping.js:108`<br>`scripts/migrate.js:10`<br>`scripts/nuke-30-tats.js:34`<br>_+8 more_ |
| `ROHY_KB_DB` | No | — | Where the derived knowledge base is written (default `data/knowledge.db`). Tooling only — the server never reads it. Set it to build a scratch copy without clobbering the real one, which is what the parser tests do. The file itself is gitignored and rebuilt by `npm run kb:build`; see docs/integrator/knowledge-base.md. | `scripts/knowledge/lib.mjs:15` |

## Observability

| Variable | Required | Default | Purpose | Source |
| --- | --- | --- | --- | --- |
| `LOG_FORMAT` | No | — | Access-log output format. | `server/logger.js:38`<br>`server/logger.js:39` |
| `LOG_LEVEL` | No | — | Server log verbosity. | `server/logger.js:27` |
| `ROHY_LOG_LEVEL` | No | `info` | Server log verbosity (Rohy-prefixed alias). | `server/logger.js:27`<br>`server/observability.js:17` |
| `ROHY_LOG_SKIP_PATHS` | No | — | Comma-separated request paths excluded from access logging. | `server/observability.js:46` |
| `ROHY_PATHOLOGY_CONTENT` | No | — | Path to a built slide content origin, overriding the sibling `../Pathoyon/dist-content` that `npm run starter-content` reads by default. Build-time only — nothing at runtime reads it. | `scripts/build-starter-content.mjs:239` |
| `ROHY_ROUTE_TIMEOUT_MS` | No | — | Per-route request timeout (ms). | `server/middleware/routeTimeout.js:62` |
| `ROHY_SHUTDOWN_GRACE_MS` | No | — | Graceful-shutdown drain window (ms). | `server/server.js:572` |
| `ROHY_SLOW_QUERY_MS` | No | — | Threshold (ms) above which a DB query is logged as slow. | `server/observability.js:22`<br>`server/observability.js:29` |
| `ROHY_STREAM_ROUTE_TIMEOUT_MS` | No | — | _see source_ | `server/middleware/routeTimeout.js:66` |
| `VERBOSE` | No | — | Extra console diagnostics when truthy. | `scripts/rocketbox-convert/convert.mjs:135` |

## Frontend/CORS

| Variable | Required | Default | Purpose | Source |
| --- | --- | --- | --- | --- |
| `EXTRA_CORS_ORIGINS` | No | — | _see source_ | `server/server.js:116` |
| `FRONTEND_URL` | No | `'' (empty string)` | Public frontend origin; drives CORS allow-list. _Recommended in production (validateEnv warns when unset)._ _Recommended in production (CORS rejects non-localhost origins when unset)._ | `server/middleware/authTtl.js:66`<br>`server/server.js:115` |
| `ROHY_EXTRA_ORIGINS` | No | — | _see source_ | `server/server.js:117` |
| `ROHY_PLUGIN_IMPORT_ORIGINS` | No | — | Comma-separated `&lt;pluginId&gt;=&lt;origin&gt;` allowlist naming the hosts a plugin may DOWNLOAD from (RPS-1 1.4). The operator's outer bound: a tenant admin narrows it through the plugin's own settings and can never widen it, because a tenant admin is not the server operator and naming a host for rohy's server to fetch from is the SSRF shape proxy-routes.js already closed once. A plugin id may repeat and the origins accumulate. Unset means NO plugin may import from anywhere — the correct default for a server nobody has told where content may come from. Malformed is fatal at boot. | `server/lib/pluginImportOrigins.js:86` |
| `ROHY_PLUGIN_ORIGINS` | No | — | Comma-separated `&lt;pluginId&gt;=&lt;origin&gt;` allowlist naming where each RPS-1 plugin's remote content is fetched from, e.g. `pathology=https://slides.example.edu`. Unset means no plugin has a remote origin: the plugin serves the bundled starter content if any is installed, and otherwise every plugin proxy route answers 503. A malformed entry is fatal at boot — a typo must not degrade into rohy silently never contacting the host an operator believes it is using. The origin is operator configuration only: it is never read from a manifest, a case config or a request. | `server/lib/pluginRemoteOrigins.js:72` |

## LLM/TTS

| Variable | Required | Default | Purpose | Source |
| --- | --- | --- | --- | --- |
| `ANTHROPIC_API_KEY` | No | — | Anthropic API credential (LLM). **⚠ secret — see security note above.** | `server/routes/proxy-routes.js:756` |
| `GOOGLE_API_KEY` | No | — | Google API credential. **⚠ secret — see security note above.** | `server/services/googleTts.js:139` |
| `GOOGLE_TTS_API_KEY` | No | — | Google Text-to-Speech API credential. **⚠ secret — see security note above.** | `server/routes/admin-routes.js:1835`<br>`server/routes/admin-routes.js:1860`<br>`server/routes/admin-routes.js:1861`<br>_+2 more_ |
| `OPENAI_API_KEY` | No | — | OpenAI API credential (LLM / TTS). **⚠ secret — see security note above.** | `server/routes/admin-routes.js:1862`<br>`server/routes/admin-routes.js:1863`<br>`server/routes/proxy-routes.js:762`<br>_+2 more_ |
| `PIPER_BIN` | No | — | Path to the Piper TTS binary. | `server/services/ttsProviders.js:35` |
| `ROHY_OPENAI_TTS_END_DATE` | No | `'' (empty string)` | _see source_ | `server/services/openaiTts.js:55` |
| `ROHY_TEST_FAIL_GOOGLE_TTS` | No | — | _see source_ | `server/services/googleTts.js:176` |
| `ROHY_TEST_FAKE_GOOGLE_TTS` | No | — | Test hook: stub Google TTS instead of calling the API. | `server/services/googleTts.js:184` |
| `ROHY_TEST_FAKE_KOKORO_TTS` | No | — | _see source_ | `server/services/kokoroTts.js:391` |
| `ROHY_TEST_FAKE_OPENAI_TTS` | No | — | Test hook: stub OpenAI TTS instead of calling the API. | `server/services/openaiTts.js:92` |

## Oyon

| Variable | Required | Default | Purpose | Source |
| --- | --- | --- | --- | --- |
| `OYON_ENABLED` | No | — | Mounts the Oyon emotion-capture addon as a live router (vs 503 stub). | `server/routes.js:51`<br>`server/routes/help-routes.js:179` |

## Retention

| Variable | Required | Default | Purpose | Source |
| --- | --- | --- | --- | --- |
| `RETENTION_DAYS` | No | — | Data-retention window in days for the retention sweep. | `scripts/retention-sweep.js:39` |
| `RETENTION_SECONDS` | No | — | Data-retention window in seconds (overrides days when set). | `scripts/retention-sweep.js:41` |
| `ROHY_RETENTION_DAYS` | No | — | Data-retention window in days (Rohy-prefixed alias). | `scripts/retention-sweep.js:39` |
| `ROHY_RETENTION_SECONDS` | No | — | Data-retention window in seconds (Rohy-prefixed alias). | `scripts/retention-sweep.js:41` |

## Update/deploy

| Variable | Required | Default | Purpose | Source |
| --- | --- | --- | --- | --- |
| `ROHY_BACKUP_BEFORE_MIGRATE` | No | — | Toggles the pre-migration DB snapshot. | `server/migrationRunner.js:373` |
| `ROHY_NO_AUTO_SEED` | No | — | Skips automatic seeders on boot. | `server/db.js:62` |

## Uncategorized

| Variable | Required | Default | Purpose | Source |
| --- | --- | --- | --- | --- |
| `GITHUB_ACTIONS` | No | — | _see source_ | `scripts/check-prod-version.mjs:128` |
| `ROHY_ALLOW_PRIVATE_LLM_HOSTS` | No | — | _see source_ | `server/lib/outboundUrl.js:216` |
| `ROHY_BASE_URL` | No | `http://localhost:3000` | _see source_ | `scripts/llm-language-smoke.mjs:26`<br>`scripts/translate-locales.mjs:49` |
| `ROHY_CASE_PACKAGE_DIR` | No | — | Where case packages are staged (default: case-packages/ beside the database). | `server/services/casePackage.js:255`<br>`server/services/casePackage.js:256` |
| `ROHY_CASE_PACKAGE_MAX_BYTES` | No | — | Largest case package export or import, in bytes (default 4 GiB). | `server/services/casePackage.js:261` |
| `ROHY_CASE_PACKAGE_MIN_FREE_BYTES` | No | — | Disk space a case package must leave free, in bytes (default 1 GiB). | `server/services/casePackage.js:267` |
| `ROHY_DISABLE_GENERAL_RATE_LIMIT` | No | — | _see source_ | `server/lib/llmLimits.js:261`<br>`server/lib/routeLimiters.js:18`<br>`server/lib/ttsLimits.js:27`<br>_+2 more_ |
| `ROHY_I18N_GLOSSARY` | No | — | _see source_ | `scripts/i18n/lib.mjs:356` |
| `ROHY_KOKORO_IDLE_UNLOAD_MIN` | No | `10` | Minutes without a synthesis before the Kokoro model is unloaded from RAM (frees ~380 MB on Linux; next voice reply reloads it). 0 = always resident + boot warmup. | `server/services/kokoroTts.js:167` |
| `ROHY_KOKORO_MODEL_SHA256` | No | `'' (empty string)` | _see source_ | `server/services/kokoroTts.js:98` |
| `ROHY_KOKORO_TIMEOUT_MS` | No | — | Per-request timeout for ROHY_KOKORO_URL, in ms (default 8000). Not a positive integer: fatal at boot. | `server/services/kokoroTts.js:638` |
| `ROHY_KOKORO_URL` | No | `'' (empty string)` | Base URL of an OpenAI-compatible Kokoro host (e.g. `https://api.dynasite.org/v1`); Kokoro voices are then synthesized there (`POST &lt;url&gt;/audio/speech`, pcm) one sentence at a time, with the local model only as fallback (not warmed at boot). A failed request speaks locally; 3 failures in a row skip the host for 60 s. A URL saved in Settings → Voice overrides this one. Unset (and none saved) = local synthesis. Malformed is fatal at boot. | `server/services/kokoroTts.js:636`<br>`server/services/kokoroTts.js:723` |
| `ROHY_LANGS` | No | `'' (empty string)` | _see source_ | `scripts/llm-language-smoke.mjs:108` |
| `ROHY_LOCALES_ROOT` | No | — | _see source_ | `scripts/i18n/lib.mjs:89` |
| `ROHY_PACS_CONTENT` | No | — | Path to a built imaging content origin, overriding the sibling `../Radoyon/radoyon/dist-content` that `npm run starter-content` reads by default. Build-time only — nothing at runtime reads it. | `scripts/build-starter-content.mjs:238` |
| `ROHY_PASSWORD` | No | — | _see source_ **⚠ secret — see security note above.** | `scripts/llm-language-smoke.mjs:49` |
| `ROHY_PLUGIN_IMPORT_MAX_BYTES` | No | — | Deployment-wide ceiling, in bytes, on any plugin setting that binds to it (RPS-1 1.4, `ceilingEnv`) — today pathology's `imports.maxBytes`. A tenant admin may set a value BELOW this and can never set one above it, so an operator who caps a deployment is not overridden by a manifest declaring a larger max. Unset means the manifest's own max applies; an unparseable value is treated as unset rather than as zero, so a typo cannot silently forbid every legal value. | `server/routes/plugins-routes.js:719` |
| `ROHY_PLUGIN_LIBRARY_DIRS` | No | — | Comma-separated `&lt;pluginId&gt;=&lt;absolute path&gt;` map of the managed library directory each plugin's server module may write in (RPS-1 1.4). Plural, one per plugin, because a singular variable cannot serve a second plugin and "the second plugin needs no host edit" is the claim RPS-1 makes. Paths must be absolute: a relative path resolves against whatever working directory the service happens to have, which differs between a dev shell, a systemd unit and a Docker image. Unset means the plugin has no library and its import surface is unavailable — not an error. Malformed is fatal at boot. | `server/lib/pluginServerSlot.js:169` |
| `ROHY_PLUGIN_VIPS_CONCURRENCY` | No | — | How many threads an image tool (libvips) may use for a plugin conversion job. Defaults to half the machine's cores, minimum 1. libvips otherwise uses every core: measured on a 4-core server, one unbounded `dzsave` took 301% CPU for 21 seconds — three of four cores — starving the web server sharing the box, and its peak memory scales with thread count too, so an unbounded tool on a wide machine uses far more RAM than a capacity proof taken on a narrow one. Raise it on a dedicated conversion host. | `server/lib/pluginSpawn.js:63` |
| `ROHY_PROVA_URL` | No | `'' (empty string)` | Where "Report a problem" reports go: the Prova service rohy relays to (`/api/report`, `/api/reports/mine`, `/api/reports/:id/messages`). Production defaults to `https://prova.lacarm.com`; anywhere else reporting is off unless this is set; `off` turns it off. The browser never talks to Prova — this server adds the signed-in username and the installation key. | `server/routes/report-routes.js:49` |
| `ROHY_REGISTERS_DIR` | No | — | The folder of the drug and laboratory registers (RxNorm, openFDA drug labels, LOINC). A register whose file is there is searched on this server and no search leaves it; one that is not there is searched online. Default: `server/data/registers`. | `server/routes/catalogue.js:74` |
| `ROHY_REJECTED_EVENTS_ALERT` | No | `1000` | _see source_ | `server/routes/health-routes.js:68` |
| `ROHY_REPORT_HOST` | No | `'' (empty string)` | The host Prova shows beside the label, e.g. `rohy.lacarm.com`. Default: the request's Host header. | `server/routes/report-routes.js:60` |
| `ROHY_REPORT_KEY_FILE` | No | — | Where the self-registered installation key is kept (mode 0600). Default: `report-key.json` beside the database (ROHY_DB). | `server/routes/report-routes.js:56` |
| `ROHY_REPORT_LABEL` | No | `Rohy` | The installation's name in Prova ("beyza · via &lt;label&gt; · &lt;host&gt;"). Default `Rohy`. | `server/routes/report-routes.js:58` |
| `ROHY_STARTER_CONTENT` | No | `'' (empty string)` | Set to `off` to refuse the starter content bundles rohy ships under `server/plugin-content/`. Those bundles are a licence-audited subset of the plugins' real content origins, served from disk when `ROHY_PLUGIN_ORIGINS` names no origin for a plugin, so that a fresh deployment finds imaging rather than an environment variable it cannot act on. A configured origin always wins over them. Turn them off where a deployment must show only its own material — a reading room in which an unrelated teaching image appears is a governance problem, not a convenience. | `server/routes/health-routes.js:289`<br>`server/routes/plugins-routes.js:251` |
| `ROHY_STARTER_CONTENT_DIR` | No | — | Where the starter content bundles live, overriding `server/plugin-content/`. The bundles are gigabytes, generated by `npm run setup:content` and not part of the source tree, so a container wants them on a mounted volume rather than baked into the image. Set this to the mount point. Read by both the server and `npm run setup:content`, so the installer writes where the server reads. The Docker image sets it to `/var/lib/rohy-content` (the `rohy-content` volume in both compose files). Unset uses the in-tree directory. | `scripts/setup-content.mjs:52`<br>`scripts/setup-content.mjs:53`<br>`server/routes/health-routes.js:286`<br>_+2 more_ |
| `ROHY_USERNAME` | No | — | _see source_ | `scripts/llm-language-smoke.mjs:48` |

---

_85 variables discovered. Generated by `scripts/docs-gen/gen-config.mjs` — regenerate with `npm run docs:gen:config`._
