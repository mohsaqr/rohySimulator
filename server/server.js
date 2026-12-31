// F-018: load server/.env BEFORE any module that reads process.env at
// import time (db.js → ROHY_DB; middleware/auth.js → JWT_SECRET). ESM
// imports evaluate in source order, so making this the first import
// guarantees env is materialized before anything else loads. Without
// this, the working order relies on the accident that routes.js (which
// transitively imports auth.js's dotenv.config) currently appears before
// db.js — reorder these imports and the wrong DB opens.
import './bootstrap-env.js';
import express from 'express';
import cors from 'cors';
import https from 'https';
import apiRoutes, { pluginServerSlots } from './routes.js';
import path from 'path';
import fs from "fs";
import { fileURLToPath } from 'url';
import db, { dbReady } from './db.js';
import { recoverInterruptedJobs, drain as drainPluginJobs, pump as pumpPluginJobs } from './lib/pluginJobs.js';
import dbAdapter from './dbAdapter.js';
import { runSeeders, needsSeeding } from './seeders/index.js';
import { ensureCaseCodes } from './seeders/cases.js';
import { attachStandingSpecialistsToAllCases } from './services/standingSpecialists.js';
import seedStemiCourse from './seedStemiCourse.js';
import { seedLanguageCases } from './seedLanguageCases.js';
import seedStemiCase from './seedStemiCase.js';
import { seedLlmDefaults } from './seeders/llmSettings.js';
import { loadKokoro, kokoroIdleUnloadMs, kokoroRemoteEnabled, kokoroRemoteState, refreshKokoroRemoteSettings } from './services/kokoroTts.js';
import { registers } from './routes/catalogue.js';
import { auditPersonaAndCaseVoices } from './healthChecks/voiceCatalogueAudit.js';
import { configureSlowQueryThresholdFromDb, instrumentSqliteDb } from './observability.js';
import requestIdMiddleware from './middleware/requestId.js';
import { dbErrorShield } from './middleware/dbErrorShield.js';
import requestLoggerMiddleware from './middleware/requestLogger.js';
import errorHandler from './middleware/errorHandler.js';
import { logger } from './logger.js';
import { validateEnvOrExit } from './config/validateEnv.js';
import { applyKeepAliveTimeouts } from './config/keepAlive.js';
import { resolveBindHost } from './lib/bindHost.js';
import { startRetentionScheduler } from './lib/retention.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const bootLog = logger('server');
const httpsLog = logger('https');
const migrationLog = logger('migration');
const kokoroLog = logger('kokoro');
const voiceAuditLog = logger('voice-audit');

// Boot-time env validation. Surfaces every configuration problem at once
// rather than letting them dribble out as silent CORS 500s or DB-in-repo
// surprises.
validateEnvOrExit();

// Express advertises itself in `X-Powered-By: Express` by default. The header
// serves nobody but a scanner fingerprinting the stack; curl against the dev
// server confirmed it was still going out (2026-10-24).
app.disable('x-powered-by');

const PORT = parseInt(process.env.PORT, 10) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
// Interface the listeners bind to. In production the default is loopback:
// every supported production path puts a proxy on the same host in front
// (cloudflared, nginx, Caddy), and a 0.0.0.0 default left the plain-HTTP Node
// port reachable from the LAN beside it (security audit 2026-10-26). A
// container must listen on its bridge interface because the proxy is another
// container, so the Docker image and compose.yml set ROHY_BIND=0.0.0.0
// explicitly. Outside production the old 0.0.0.0 default stays (LAN testing
// from a phone or tablet). See server/lib/bindHost.js.
const BIND_HOST = resolveBindHost(process.env);
// The retention sweep's handle (started in initializeAndStart, stopped on shutdown).
let retentionScheduler = null;
// Optional HTTPS listener — needed in any deployment that isn't
// localhost/127.0.0.1, because Chrome blocks getUserMedia and
// SpeechRecognition on insecure origins (private LAN IPs included).
// Set TLS_CERT_PATH + TLS_KEY_PATH to enable; HTTPS_PORT defaults to
// PORT+1000 (so 3000→4000, 4001→5001) to avoid clashing with the HTTP
// listener. The HTTP listener stays up so existing bookmarks keep
// working — but mic-using paths require HTTPS.
const HTTPS_PORT = parseInt(process.env.HTTPS_PORT, 10) || (PORT + 1000);
const TLS_CERT_PATH = process.env.TLS_CERT_PATH || '';
const TLS_KEY_PATH = process.env.TLS_KEY_PATH || '';

// Trust the loopback proxy (nginx terminates TLS at :4001 → forwards to
// :4000). Without this, Express ignores X-Forwarded-For and every request
// looks like 127.0.0.1 — rate-limiters then collapse all users into one
// bucket. Restricted to loopback so we don't trust spoofed XFFs from the
// public internet. Override via env if the proxy chain ever changes: the
// Docker image sets `uniquelocal`, because there Caddy is a separate
// container on the bridge network, not 127.0.0.1 (deploy/docker/Dockerfile).
app.set('trust proxy', process.env.ROHY_TRUST_PROXY || 'loopback');

instrumentSqliteDb(db);

// CORS Configuration - restrict to allowed origins
import { buildCorsOptionsDelegate } from './cors-config.js';
import { securityHeaders } from './security-headers.js';
import { lessonFileGuard } from './routes/lessons-routes.js';
import { MAX_BODY as REPORT_MAX_BODY, MESSAGE_BODY_MAX as REPORT_MESSAGE_BODY_MAX } from './lib/prova-relay.js';
import { PATHOLOGY_READ_MAX_BODY } from './routes/pathology-read-routes.js';
import { OYON_EMOTION_RECORDS_MAX_BODY } from './shared/oyonRawParts.js';
import { peekVerifiedPrincipal, requireSignedToken } from './lib/requestPrincipal.js';

app.use(requestIdMiddleware);
app.use(dbErrorShield);
// During shutdown every answer closes its connection, so a keep-alive client
// cannot hold the listener open until the hard kill (stability run, rc.47:
// under load SIGTERM never finished).
app.use((req, res, next) => {
    if (shuttingDown) res.setHeader('Connection', 'close');
    next();
});
app.use(securityHeaders({ nodeEnv: process.env.NODE_ENV }));
app.use(cors(buildCorsOptionsDelegate({
    nodeEnv: process.env.NODE_ENV,
    frontendUrl: process.env.FRONTEND_URL,
    extraOrigins: process.env.EXTRA_CORS_ORIGINS,
    rohyExtraOrigins: process.env.ROHY_EXTRA_ORIGINS,
    logger: logger('cors'),
})));
app.use(requestLoggerMiddleware());
// Body-size limits: most JSON endpoints carry small payloads. The 10mb
// global limit was a DoS surface — request a 10mb JSON body N times in
// parallel and the server is sad. We keep 10mb only for the upload
// routes (mounted after this point under /api) by setting a much smaller
// global limit and overriding per-route where genuinely needed. The
// upload routes use multer (multipart), not express.json, so they are
// unaffected by this cap.
// Report a problem (routes/report-routes.js) carries up to five screenshots (each ≤ 2 MB, 6 MB together),
// base64 in JSON: that one path gets the vendored relay's own cap (MAX_BODY, 8.5 MB), so the relay and this
// parser can never disagree. It parses first, so the general parser below sees the body as already read.
//
// Each large parser sits behind requireSignedToken (lib/requestPrincipal.js: JWT
// signature + expiry, no DB read): these parsers run before the /api router and
// its limiters, so an anonymous caller could otherwise make the server buffer
// and JSON.parse 8.5 MB per request before the route's own authenticateToken
// refused it (security audit 2026-10-26, L6-10/L8-08). The route still runs the
// full authenticateToken; this only decides whether the body is worth reading.
app.use('/api/report', requireSignedToken, express.json({ limit: REPORT_MAX_BODY }));
// Writing back on one's own report (relay 1.3.0): a short message, so the relay's MESSAGE_BODY_MAX (16 KiB).
app.post('/api/reports/:id/messages', requireSignedToken, express.json({ limit: REPORT_MESSAGE_BODY_MAX }));
// A pathology read submitted for scoring (routes/pathology-read-routes.js): the
// packed viewport track of a whole read, which outgrows 256 KB on a long one.
// The package caps the sample count itself (MAX_READ_SAMPLES).
app.post('/api/sessions/:sessionId/pathology-reads', requireSignedToken, express.json({ limit: PATHOLOGY_READ_MAX_BODY }));
// Oyon window batches (routes/oyon-routes.js): from Oyon 3.6 every window
// carries its per-sample `raw_streams` (bounded at 1 MB per window by Oyon's
// validator). The client packs batches to 240 KiB (server/shared/oyonRawParts.js),
// but one long window can be larger on its own, and Rohy posts the element's
// windows itself, not through Oyon's splitting transport — so this one path
// accepts one such window per body.
// Only a signed token earns the larger parser; any other request falls through
// to the general one below, so the route's own answers (401, the disabled
// stub) are unchanged.
const oyonBatchParser = express.json({ limit: OYON_EMOTION_RECORDS_MAX_BODY });
app.post('/api/addons/oyon/emotion-records', (req, res, next) => (
    peekVerifiedPrincipal(req) ? oyonBatchParser(req, res, next) : next()
));
app.use(express.json({ limit: '256kb' }));
app.use(express.urlencoded({ limit: '256kb', extended: true }));
// Express 5 leaves `req.body` UNDEFINED when no parser above ran — a request
// with no body, or with a Content-Type none of them accepts. Handlers
// destructure it (`const { x } = req.body`), so a bodiless POST was a 500
// TypeError instead of the handler's own 400: ~40 routes, found by the API
// fuzzer (scripts/fuzz-api.sh). Default it once, here, rather than guarding
// every handler. Multipart routes are unaffected — multer sets its own body.
app.use((req, _res, next) => {
    if (req.body === undefined) req.body = {};
    next();
});

// Routes
app.use('/api', apiRoutes);
// Anything under /api that no router claimed is an API miss, so it answers in
// the API's error shape — not Express's HTML "Cannot GET" page, which
// apiClient.js cannot read (QA 2026-10-04, PRV-38).
app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Not found', code: 'not_found' });
});

// The Oyon standalone bundle (capture element, analytics pages, wasm/onnx
// vendor files). Rohy loads it from /oyon/standalone/… (OYON_ASSET_BASE in
// src/components/oyon/captureBridge.js) and the pages themselves use absolute
// /standalone/… asset URLs, so both prefixes serve the SAME directory. Only
// that directory, plus the ES modules under OyonR/src that its pages import
// relatively (logs-dashboard.js → ../src/analytics/…, standalone-demo.js →
// ../src/index.js): the wider OyonR/ tree (docs, tests, scripts,
// node_modules, HANDOFF.md) used to be mounted whole and unauthenticated
// under /oyon, with the relaxed frame CSP below, and nothing in the app ever
// requested the rest of it.
const oyonRoot = path.join(__dirname, "..", "OyonR");
const oyonStandaloneRoot = path.join(oyonRoot, "standalone");
if (fs.existsSync(oyonStandaloneRoot)) {
    const allowOyonFrame = (req, res, next) => {
        res.removeHeader('X-Frame-Options');
        const frameAncestors = process.env.NODE_ENV === 'production'
            ? "'self'"
            : "'self' http://127.0.0.1:5173 http://localhost:5173";
        res.setHeader(
            'Content-Security-Policy',
            [
                "default-src 'self'",
                "script-src 'self' 'unsafe-eval' 'unsafe-inline'",
                "style-src 'self' 'unsafe-inline'",
                "img-src 'self' data: blob:",
                "media-src 'self' blob:",
                "font-src 'self' data:",
                "connect-src 'self' blob: data:",
                "worker-src 'self' blob:",
                `frame-ancestors ${frameAncestors}`,
                "form-action 'self'",
                "base-uri 'self'",
                "object-src 'none'",
            ].join('; ')
        );
        next();
    };
    const oyonStandaloneStatic = express.static(oyonStandaloneRoot);
    app.use('/oyon/standalone', allowOyonFrame, oyonStandaloneStatic);
    // Oyon standalone currently uses absolute /standalone asset URLs.
    app.use('/standalone', allowOyonFrame, oyonStandaloneStatic);

    // Module source only — no directory index, no dotfiles, nothing but .js.
    // It carries the normal app headers, not the relaxed frame CSP: these are
    // scripts imported by the pages above, never framed documents.
    const oyonSrcRoot = path.join(oyonRoot, 'src');
    if (fs.existsSync(oyonSrcRoot)) {
        const oyonSrcStatic = express.static(oyonSrcRoot, { index: false, dotfiles: 'ignore', fallthrough: true });
        app.use('/oyon/src', (req, res, next) => (/\.m?js$/i.test(req.path) ? oyonSrcStatic(req, res, next) : next()));
    }
}

// Serve the SPA shell. `/register` is listed EXPLICITLY rather than behind a
// catch-all: this app has no client router, so `/` was the only path that ever
// served index.html — and an invite link (/register?invite=TOKEN) therefore 404s
// in production while working fine under `npm run dev`, because Vite's history
// fallback silently covers it. A wildcard would fix it and also swallow the
// /docs mounts below, so we name the one path we actually need.
function serveAppShell(req, res) {
    const frontendPath = path.join(__dirname, "..", "frontend");

    if (fs.existsSync(frontendPath)) {
       res.sendFile(path.join(__dirname, "../frontend/index.html"));
    } else {
        req.log?.error('frontend folder missing', { frontend_path: frontendPath });
        res.status(404).json({ error: 'Frontend not found' });
    }
}

app.get('/', serveAppShell);
app.get('/register', serveAppShell);

// Every upload needs a sign-in, and a file a locked lesson uses is held back
// like the lesson (lessonFileGuard, which also 404s a file that is not in the
// live directory, so nothing falls through to a stale copy under frontend/).
app.use('/uploads', lessonFileGuard, express.static(path.join(__dirname, "..", "public","uploads")));

// VitePress documentation site (Stage 4 — Help & Support links here).
// The build emits cleanUrls (trainee/getting-started.html served at
// /trainee/getting-started), so `extensions: ['html']` is required for the
// in-app Help article links to resolve. Mounted BEFORE the SPA static so
// docs URLs don't fall through to the React app's index.html.
//
// Two mount points on purpose: the Help drawer links at DOCS_BASE
// `/rohy/docs/`. In local dev the Vite proxy forwards `/rohy/docs`
// verbatim, so Express must answer `/rohy/docs`. In production the deploy
// hub's nginx strips the `/rohy/` prefix before proxying (public
// `/rohy/docs/X` → backend `/docs/X`), so Express must also answer
// `/docs`. Serving the same dist at both paths makes the docs reachable
// regardless of whether a prefix-stripping reverse proxy sits in front.
const docsDist = path.join(__dirname, "..", "docs", ".vitepress", "dist");
if (fs.existsSync(docsDist)) {
    const docsStatic = express.static(docsDist, { extensions: ['html'] });
    app.use('/rohy/docs', docsStatic); // local dev / non-stripping proxy
    app.use('/docs', docsStatic);      // nginx-stripped prod path
} else {
    bootLog.warn('docs site not built — Help article links will 404', { docs_dist: docsDist });
}

app.use('/', express.static(path.join(__dirname, "..", "frontend")));
app.use(errorHandler);

// Start the HTTP listener. Outside production a busy port falls through to the
// next one (a dev box with a stale `node --watch` still holding :3000). In
// production that fallback is a hazard, not a convenience: the proxy keeps
// forwarding to the configured port, which some OTHER process now owns, and
// rohy quietly serves on a port nobody routes to. Fail fast there so systemd
// / the container runtime restarts into a clear error instead.
function startServer(port, maxRetries = IS_PRODUCTION ? 0 : 10) {
    const server = applyKeepAliveTimeouts(app.listen(port, BIND_HOST, () => {
        bootLog.info('http server listening', { host: BIND_HOST, port });
    }));

    server.on('error', (err) => {
        if (err.code === 'EADDRINUSE' && maxRetries > 0) {
            bootLog.warn('http port in use, retrying', { port, next_port: port + 1 });
            server.close();
            startServer(port + 1, maxRetries - 1);
        } else if (err.code === 'EADDRINUSE') {
            bootLog.error('http port in use — refusing to fall back to another port in production', {
                port, host: BIND_HOST, hint: 'stop the other process or change PORT',
            });
            process.exit(1);
        } else {
            bootLog.error('http server error', { error: err.message, code: err.code || null });
            process.exit(1);
        }
    });

    return server;
}

// Optional HTTPS listener. Only starts when TLS_CERT_PATH + TLS_KEY_PATH
// point at readable PEM files. Failures here are non-fatal — the HTTP
// listener stays up so the rest of the app remains usable; the warning
// makes it obvious why the mic would still be blocked.
function startHttpsServer(port) {
    if (!TLS_CERT_PATH || !TLS_KEY_PATH) {
        httpsLog.info('https disabled', { reason: 'missing TLS_CERT_PATH or TLS_KEY_PATH' });
        return null;
    }
    let cert, key;
    try {
        cert = fs.readFileSync(TLS_CERT_PATH);
        key = fs.readFileSync(TLS_KEY_PATH);
    } catch (err) {
        httpsLog.warn('tls files unreadable', { error: err.message });
        return null;
    }
    try {
        const server = applyKeepAliveTimeouts(https.createServer({ cert, key }, app).listen(port, BIND_HOST, () => {
            httpsLog.info('https server listening', { host: BIND_HOST, port });
        }));
        server.on('error', (err) => {
            httpsLog.warn('https listener error', { error: err.message, code: err.code || null });
        });
        return server;
    } catch (err) {
        httpsLog.warn('https listener start failed', { error: err.message });
        return null;
    }
}

// Fire-and-forget Kokoro warmup. The model is ~330 MB and the first /tts
// call after boot otherwise pays the full load cost (~2 s on M-series CPU,
// longer cold). Voice 2.0: there is no platform engine setting — kokoro is
// the seeded safety-net engine (en/it default voices) and the shipped
// personas carry kokoro voices, so warm it whenever the admin hasn't
// disabled it. Skipped on an explicit `tts_provider_enabled_kokoro=0`
// (a deliberately kokoro-free deployment shouldn't pay the load), in
// remote mode, and whenever idle-unload is active (see below).
function maybeWarmupKokoro() {
    // Test servers run in parallel and exercise TTS through explicit fake
    // providers. Letting every worker warm/download the real ~330 MB model
    // into one shared transformers cache can corrupt the in-flight ONNX file
    // and makes unrelated route tests network-dependent. On-demand synthesis
    // remains available to dedicated service tests; only boot warmup is skipped.
    if (process.env.NODE_ENV === 'test') return;

    // Remote synthesis (ROHY_KOKORO_URL): the local model is only a fallback,
    // loaded the first time the remote host fails. Warming it would hold
    // ~400–600 MB for a box that may never need it.
    if (kokoroRemoteEnabled()) {
        const remote = kokoroRemoteState();
        kokoroLog.info('boot warmup skipped: remote synthesis', { host: remote.host, source: remote.source });
        return;
    }

    // Idle-unload active (the default since 2.9.51): the model would load at
    // boot only to be dropped again after the idle window, so warming is
    // pure cost — ~400 MB resident on a box that may never speak. Load
    // lazily on the first synthesis instead. ROHY_KOKORO_IDLE_UNLOAD_MIN=0
    // restores always-resident + boot warmup.
    const idleMs = kokoroIdleUnloadMs();
    if (idleMs > 0) {
        kokoroLog.info('boot warmup skipped: lazy load with idle unload', { idle_unload_min: idleMs / 60_000 });
        return;
    }

    dbAdapter.get(
        "SELECT setting_value FROM platform_settings WHERE setting_key = 'tts_provider_enabled_kokoro'",
        (err, row) => {
            if (!err && row && (row.setting_value === '0' || row.setting_value === 'false')) return;
            loadKokoro().catch((e) => {
                kokoroLog.warn('warmup failed', { error: e?.message || String(e) });
            });
        }
    );
}

// The legacy `piper_voice_*` / `default_voice_*` → `voice_*` boot loop
// used to live here. It was retired alongside the per-provider slot
// fallback (commit `a33779d`); the rows it created are now deleted by
// migration 0022. Nothing reads `voice_<provider>_<gender>` keys
// anymore — voices live on persona + case rows only.

function setSettingIfEmpty(key, value) {
    return new Promise((resolve, reject) => {
        dbAdapter.run(
            `INSERT INTO platform_settings (setting_key, setting_value, updated_at)
             VALUES (?, ?, CURRENT_TIMESTAMP)
             ON CONFLICT(setting_key) DO NOTHING`,
            [key, value],
            (err) => err ? reject(err) : resolve()
        );
    });
}


// Run seeders if database is empty, then start server
async function initializeAndStart() {
    try {
        await dbReady;
        configureSlowQueryThresholdFromDb(db);
    } catch (err) {
        bootLog.error('database migration failed', { error: err.message });
        process.exit(1);
    }

    try {
        // Check if seeding is needed and run seeders
        const isEmpty = await needsSeeding(db);
        if (isEmpty) {
            await runSeeders(db);
        }
    } catch (err) {
        bootLog.error('seeder failed', { error: err.message, fatal: false });
    }

    // Idempotently fill the default "Basic course" with STEMI lesson content +
    // a clinical-reasoning survey (no-op once seeded). Non-fatal on failure.
    await seedStemiCourse();

    // Idempotently seed the native German / Spanish / Italian cases and link
    // them into the single default "Basic course" alongside the English default
    // case — one default course holding one case per language. Non-fatal.
    await seedLanguageCases();

    // Bring each tenant's default STEMI case to v2 once: in place where it is
    // exactly as shipped, beside it where an educator changed it, and attach
    // its agents and rubric. Before the case-code and standing-specialist
    // sweeps, so an inserted v2 gets its code and its ECG brings the
    // cardiologist on this same boot. Non-fatal.
    await seedStemiCase();

    // Every case must carry a visible language-bearing case_code (IT-0042).
    // Migration 0035 backfilled pre-existing rows; this sweep covers rows the
    // seeders just inserted (they run after migrations) and self-heals any
    // insert path that skipped stamping. Idempotent, non-fatal on failure.
    try {
        await ensureCaseCodes(db);
    } catch (err) {
        bootLog.error('case code sweep failed', { error: err.message, fatal: false });
    }

    // Every case can ring the lab and radiology from the on-call phone. POST
    // /cases attaches them to a new case; this sweep covers every case that
    // existed before, the ones the seeders just inserted, and any insert path
    // that skipped it. Idempotent, never touches a specialist already there
    // (disabled included). Non-fatal on failure.
    try {
        await attachStandingSpecialistsToAllCases();
    } catch (err) {
        bootLog.error('standing specialist sweep failed', { error: err.message, fatal: false });
    }

    // RPS-1 1.4 — the plugin server slot and its job queue.
    //
    // Ordered AFTER migrations and seeders because a job handler may read
    // plugin_settings and write plugin_assets, and both are migration-created.
    // Non-fatal throughout: a plugin whose server module will not load must not
    // stop rohy from serving, which is the same peaceful-exclusion property the
    // client registry has.
    try {
        const slots = await pluginServerSlots;
        slots.filter((s) => !s.ok).forEach((s) => bootLog.warn('plugin server slot unavailable', s));
        // A job left 'running' belongs to a process that is gone. Requeue it
        // from the start (or abandon it past the attempt limit) BEFORE the
        // worker starts, so the first pump does not race the recovery.
        const recovered = await recoverInterruptedJobs();
        if (recovered.requeued || recovered.failed) bootLog.info('plugin jobs recovered', recovered);
        pumpPluginJobs();
    } catch (err) {
        bootLog.error('plugin server slot boot failed', { error: err.message, fatal: false });
    }

    // Retention (security audit 2026-10-26, F-33 / L7-06; server/lib/retention.js):
    // the daily in-process sweep of Oyon measurements past each tenant's
    // retention_days and of identifier logs past their ROHY_RETENTION_*_DAYS.
    // After migrations, because it deletes from migration-created tables. Its
    // timers are unref'd; ROHY_RETENTION_SCHEDULER=0 leaves retention to an
    // external job. Non-fatal: a scheduler that will not start must not stop
    // rohy from serving.
    try {
        retentionScheduler = startRetentionScheduler();
    } catch (err) {
        bootLog.error('retention scheduler failed to start', { error: err.message, fatal: false });
    }

    // Voice 2.0 seeding (docs/design/voice-2.0-plan.md §5.5). There is no platform engine
    // setting anymore — each voice plays on its own (derived) engine. What
    // gets seeded is the never-mute safety net: one default voice per
    // registry LANGUAGE, seeded only where a free local engine can actually
    // SYNTHESIZE that language. That is en only: kokoro-js's runtime voice
    // map is English-only (28 a/b-prefix voices — the Italian/Japanese
    // .bin packs in the package are NOT exposed by the model, verified
    // 2026-07-10), and we can't assume Piper files exist. de/it/fi/sv stay
    // unseeded; the boot audit names each gap loudly until an admin
    // installs a Piper voice (de_DE-thorsten, it_IT-riccardo, fi_FI-harri,
    // sv_SE-nst) or picks a default. Provider enable toggles seed to
    // enabled (capability gating — no API key ⇒ unusable — already
    // protects cost). setSettingIfEmpty is ON CONFLICT DO NOTHING, so
    // admin values and the migration-0034 carry-over are never overwritten.
    try {
        await setSettingIfEmpty('tts_default_voice_en', 'af_bella');
        for (const p of ['kokoro', 'google', 'openai', 'piper']) {
            await setSettingIfEmpty(`tts_provider_enabled_${p}`, '1');
        }
    } catch (e) {
        migrationLog.warn('voice defaults seed failed', { error: e.message });
    }

    // Make the platform LLM defaults explicit (non-secret only): provider,
    // base URL, and enabled flag were previously read-time fallbacks with no
    // stored rows. setSettingIfEmpty never clobbers an admin's saved value.
    try {
        await seedLlmDefaults(setSettingIfEmpty);
    } catch (e) {
        migrationLog.warn('llm defaults seed failed', { error: e.message });
    }

    // Remote Kokoro host saved in Settings → Voice: load it before the warmup
    // decision below reads it. A failed read is not fatal — the env file's
    // host (if any) still applies, and the next save reloads the settings.
    try {
        await refreshKokoroRemoteSettings(async (key) =>
            (await dbAdapter.get('SELECT setting_value FROM platform_settings WHERE setting_key = ?', [key]))?.setting_value ?? null);
    } catch (e) {
        kokoroLog.warn('remote kokoro settings load failed', { error: e.message });
    }

    // Start the server, then trigger TTS warmup async.
    const httpServer = startServer(PORT);
    const httpsServer = startHttpsServer(HTTPS_PORT);
    installGracefulShutdown([httpServer, httpsServer].filter(Boolean));
    maybeWarmupKokoro();
    // The drug and laboratory registers on this server: read a new one now, in
    // the background, and not during someone's first search. Failures are
    // logged there. Test servers read one only when a test searches it.
    if (process.env.NODE_ENV !== 'test') registers.prepare();

    // Fire-and-forget audit of stored case_voice values against their own
    // DERIVED engines' usability, plus the per-language default voices
    // themselves (Voice 2.0). Non-fatal; just logs. See
    // server/healthChecks/voiceCatalogueAudit.js for the full rationale.
    // Delay so kokoro's warmup has a chance to populate its catalogue
    // first (Kokoro's voice list loads alongside the model).
    setTimeout(() => {
        auditPersonaAndCaseVoices(dbAdapter, voiceAuditLog)
            .catch((err) => voiceAuditLog.warn('audit failed', { error: err?.message || String(err) }));
    }, 5000);
}

// Graceful shutdown.
// systemd sends SIGTERM on `systemctl restart rohy` (and again on stop).
// Without draining: in-flight requests get TCP RST, in-flight DB writes
// abort, the client sees nginx 502 (the very symptom that started this
// hardening pass). With draining: the listener stops accepting new
// connections, in-flight requests finish, the DB closes cleanly, then
// process.exit. Capped at SHUTDOWN_GRACE_MS so a runaway request can't
// block forever — systemd's TimeoutStopSec defaults to 90s, well above
// our 15s grace window.
const SHUTDOWN_GRACE_MS = parseInt(process.env.ROHY_SHUTDOWN_GRACE_MS, 10) || 15_000;
let shuttingDown = false;
// Set by installGracefulShutdown once the listeners exist, so the
// uncaughtException handler below can drain through the same path. Before
// that point there is nothing to drain and the process simply exits.
let beginShutdown = null;
function installGracefulShutdown(servers) {
    const handleSignal = (signal, exitCode = 0) => {
        if (shuttingDown) return;
        shuttingDown = true;
        bootLog.info('graceful shutdown initiated', { signal, grace_ms: SHUTDOWN_GRACE_MS, exit_code: exitCode });
        retentionScheduler?.stop();

        // Hard deadline — if anything wedges, exit anyway.
        const hardKill = setTimeout(() => {
            bootLog.warn('graceful shutdown timed out, forcing exit', { grace_ms: SHUTDOWN_GRACE_MS });
            process.exit(1);
        }, SHUTDOWN_GRACE_MS).unref();

        // Stop accepting new HTTP/HTTPS connections; in-flight requests
        // continue. server.close fires its callback only after the last
        // active socket finishes.
        // Idle keep-alive sockets are closed now, and again every 250 ms, so
        // one that goes idle after its in-flight answer does not wait out
        // the client's keep-alive.
        const sweepIdle = () => servers.forEach((s) => s.closeIdleConnections?.());
        const idleSweeper = setInterval(sweepIdle, 250);
        idleSweeper.unref();
        Promise.all(servers.map(s => new Promise(resolve => { s.close(resolve); sweepIdle(); }))).then(async () => {
            clearInterval(idleSweeper);
            bootLog.info('http listeners closed');
            // Let the current plugin job reach a phase boundary before the DB
            // closes under it. A job killed mid-write leaves a partial pyramid
            // on disk; one stopped cleanly is requeued from the start at the
            // next boot. Bounded so a wedged tiler cannot hold up the restart —
            // the hard deadline above still applies.
            const drained = await drainPluginJobs({ timeoutMs: 5000 });
            if (!drained) bootLog.warn('a plugin job was still running at shutdown; it will be requeued at boot');
            // Now close the database. Any pending callbacks finish first.
            db.close((err) => {
                clearTimeout(hardKill);
                if (err) bootLog.warn('db close error during shutdown', { error: err.message });
                else bootLog.info('database closed cleanly');
                process.exit(exitCode);
            });
        }).catch((err) => {
            bootLog.warn('listener close error', { error: err?.message || String(err) });
        });
    };

    beginShutdown = handleSignal;
    process.on('SIGTERM', () => handleSignal('SIGTERM'));
    process.on('SIGINT', () => handleSignal('SIGINT'));
}

initializeAndStart();

// An uncaught exception leaves the process in an unknown state (a half-run
// handler, a lock never released, a timer never cleared). Node's own policy is
// to exit; swallowing it kept a possibly-wedged server alive and "healthy".
// Log it, drain in-flight requests through the same path SIGTERM uses, and
// exit non-zero so systemd / the container runtime restarts a clean process.
process.on('uncaughtException', (err) => {
    bootLog.error('uncaught exception — shutting down', { error: err?.message || String(err), stack: err?.stack || null });
    if (beginShutdown) beginShutdown('uncaughtException', 1);
    else process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
    bootLog.error('unhandled rejection', {
        error: reason?.message || String(reason),
        stack: reason?.stack || null,
        promise: String(promise)
    });
});
