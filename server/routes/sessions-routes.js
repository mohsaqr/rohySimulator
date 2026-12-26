import express from 'express';
import dbAdapter from '../dbAdapter.js';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
    authenticateToken,
    ROLE_RANKS,
    hasRoleAtLeast,
} from '../middleware/auth.js';




import { logger } from '../logger.js';
import { sanitizeUserLlmSettings } from '../lib/llmGuards.js';
import { projectCaseSnapshotForRole, readsWholeCase } from '../services/caseProjection.js';
import { PLUGIN_MANIFESTS } from '../shared/plugins/manifests.generated.js';
import { attachStandingSpecialists } from '../services/standingSpecialists.js';
import { SQL_NOW, sqlNowPlus, timeMs } from '../shared/time.js';
import {
    canReadAcrossUsers,
    caseAccessEnforcedFor,
    studentCaseVisibility,
    redactRow,
    tenantId,
    verifySessionOwnership
} from './_helpers.js';

// What a student may see while course access is enforced (one rule, shared
// with every other case-visibility site — see studentCaseVisibility).
const studentCase = studentCaseVisibility('c');

const radiologyLog = logger('radiology');
const routesCasesLog = logger('routes-cases-sessions');
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let radiologyDatabase = [];
try {
    const radiologyPath = path.join(__dirname, '../data/radiology_database.json');
    if (fs.existsSync(radiologyPath)) {
        const data = JSON.parse(fs.readFileSync(radiologyPath, 'utf8'));
        radiologyDatabase = data.studies || [];
        radiologyLog.info('radiology database loaded', { count: radiologyDatabase.length });
    }
} catch (err) {
    radiologyLog.error('radiology database load failed', { error: err.message });
}

const router = express.Router();

router.post('/sessions', authenticateToken, async (req, res) => {
    const { case_id, student_name, llm_settings, monitor_settings } = req.body;
    const user_id = req.user.id;

    // When cohort-case enforcement is ON, students are limited to the default
    // case plus cases assigned through active course enrolments/date windows.
    // Reviewer+ bypass, and so does everyone while the flag is OFF.
    const enforceLaunchAccess = await caseAccessEnforcedFor(req.user);

    // If no llm_settings provided, check user preferences for default settings
    let effectiveLlmSettings = llm_settings || {};
    if (!llm_settings || Object.keys(llm_settings).length === 0) {
        try {
            const userPrefs = await new Promise((resolve, reject) => {
                dbAdapter.get('SELECT default_llm_settings FROM user_preferences WHERE user_id = ? AND tenant_id = ?', [user_id, tenantId(req)], (err, row) => {
                    if (err) reject(err);
                    else resolve(row);
                });
            });
            if (userPrefs?.default_llm_settings) {
                try {
                    effectiveLlmSettings = JSON.parse(userPrefs.default_llm_settings);
                    (req.log || routesCasesLog).info('using user default llm settings', { user_id });
                } catch {
                    (req.log || routesCasesLog).warn('user default llm settings parse failed');
                }
            }
        } catch (err) {
            (req.log || routesCasesLog).warn('user preferences fetch failed', { error: err.message });
        }
    }

    // What the session may say about LLM routing (security audit 2026-10-24,
    // LLM-2): below educator, baseUrl / apiKey / provider are dropped; for
    // educator+ a baseUrl must pass validateOutboundUrl and is stored
    // normalised. Applied to the body AND to a stored preference, since a
    // preference row may predate the same check in PUT /users/preferences.
    // A refused body is the caller's mistake (400). A refused STORED
    // preference is not something this request can fix, so the session
    // starts without its routing fields rather than being blocked for ever.
    let checkedLlm = sanitizeUserLlmSettings(effectiveLlmSettings, req.user);
    if (!checkedLlm.ok && effectiveLlmSettings !== llm_settings && effectiveLlmSettings && typeof effectiveLlmSettings === 'object') {
        (req.log || routesCasesLog).warn('stored default llm settings refused; routing fields dropped', { user_id, reason: checkedLlm.error });
        const { baseUrl: _b, apiKey: _k, provider: _p, ...rest } = effectiveLlmSettings;
        checkedLlm = { ok: true, settings: rest, dropped: [] };
    }
    if (!checkedLlm.ok) {
        return res.status(400).json({ error: checkedLlm.error, code: 'invalid_llm_settings' });
    }
    if (checkedLlm.dropped.length > 0) {
        (req.log || routesCasesLog).info('llm routing fields dropped from session settings', {
            user_id, role: req.user.role, dropped: checkedLlm.dropped
        });
    }
    effectiveLlmSettings = checkedLlm.settings || {};

    // Build the case snapshot from the live cases row at session-start time.
    // Once written, runtime readers (labs / treatments / vitals / scenario)
    // pull from this snapshot rather than the live cases row, so admin edits
    // mid-session don't bleed into the running session.
    const caseRow = await new Promise((resolve, reject) => {
        dbAdapter.get('SELECT id, name, system_prompt, config, scenario FROM cases WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', [case_id, tenantId(req)], (err, row) => {
            if (err) reject(err); else resolve(row || null);
        });
    });
    let caseSnapshot = null;
    // Pin the treatment rubric (case_treatments) at session start too. The
    // treatment debrief and the order path used to read expected / hidden /
    // points / feedback from the LIVE case_treatments rows, so an educator
    // editing the rubric after a session ran rewrote that session's history
    // — a debrief graded against a rubric the learner never played.
    //
    // It is deliberately NOT stored in `sessions.case_snapshot`: that column
    // is returned verbatim to the learner by GET /sessions/:id and the
    // analytics session endpoints (`SELECT s.*`), and the rubric IS the
    // answer key (bug report 2.9.15 #7). It goes into
    // `session_settings.settings_snapshot`, a server-only row nothing returns
    // wholesale. Readers (orders-routes.js `loadCaseTreatments`) prefer this
    // snapshot and fall back to live rows for sessions written before it
    // existed. custom_effect_override is carried verbatim (the JSON text as
    // stored) so the merge code is shape-identical for both sources.
    let treatmentRubric = null;
    if (caseRow) {
        try {
            treatmentRubric = await dbAdapter.all(
                `SELECT treatment_type, treatment_name, is_expected, is_available, is_contraindicated,
                        points_if_ordered, feedback_if_ordered, feedback_if_missed, custom_effect_override
                   FROM case_treatments WHERE case_id = ? ORDER BY id ASC`,
                [caseRow.id]
            );
        } catch (e) {
            (req.log || routesCasesLog).warn('session start case_treatments snapshot failed; readers will fall back to live rows', { error: e.message });
        }
    }
    if (caseRow) {
        let parsedConfig = {};
        let parsedScenario = null;
        try { parsedConfig = caseRow.config ? JSON.parse(caseRow.config) : {}; } catch (e) {
            (req.log || routesCasesLog).warn('session start case config json parse failed', { error: e.message });
        }
        try { parsedScenario = caseRow.scenario ? JSON.parse(caseRow.scenario) : null; } catch (e) {
            (req.log || routesCasesLog).warn('session start case scenario json parse failed', { error: e.message });
        }
        // Stage-4 audit: include `system_prompt` in the snapshot. Pre-fix
        // the chat persona was rebuilt every render from the live
        // activeCase.system_prompt, so an admin renaming or re-prompting a
        // case mid-session shifted the patient's voice for the in-progress
        // chat. With it captured here, ChatInterface can rebuild from the
        // snapshot and stay stable for the session's lifetime.
        caseSnapshot = JSON.stringify({
            case_id: caseRow.id,
            name: caseRow.name,
            system_prompt: caseRow.system_prompt || null,
            config: parsedConfig,
            scenario: parsedScenario,
            snapshot_at: new Date().toISOString()
        });
    }

    if (!caseRow) {
        return res.status(404).json({ error: 'Case not found' });
    }

    // Launch gate: a direct case id must not bypass catalog filtering. Mirrors
    // GET /cases/:id: students need what studentCaseVisibility grants — an
    // in-window course assignment, or the default case on its own terms.
    if (enforceLaunchAccess) {
        const allowed = await new Promise((resolve, reject) => {
            dbAdapter.get(
                `SELECT 1 FROM cases c
                  WHERE c.id = ? AND c.tenant_id = ? AND c.deleted_at IS NULL AND c.is_available = 1
                    AND ${studentCase.sql} LIMIT 1`,
                [case_id, tenantId(req), ...studentCase.binds(user_id)],
                (err, row) => { if (err) reject(err); else resolve(row); }
            );
        });
        if (!allowed) return res.status(403).json({ error: 'Case not available' });
    }

    // Dedup: React StrictMode (dev) double-fires effects, and parent
    // re-renders with a new activeCase reference cause the start-session
    // effect to re-run. Without this guard you get 2-3 sessions per real
    // start, all clustered at the same second. Return any active session
    // for the same (user, case) started in the last 30 seconds.
    const recent = await new Promise((resolve) => {
        dbAdapter.get(
            `SELECT id FROM sessions
             WHERE user_id = ? AND case_id = ? AND tenant_id = ?
               AND end_time IS NULL
               AND start_time > ${sqlNowPlus("'-30 seconds'")}
             ORDER BY id DESC LIMIT 1`,
            [user_id, case_id, tenantId(req)],
            (err, row) => resolve(err ? null : row)
        );
    });
    if (recent) {
        (req.log || routesCasesLog).info('reusing recent active session', { id: recent.id, user_id, case_id });
        // Same body shape as the create branch below, plus the reuse note.
        // Returning only {id, message} here gave the endpoint two different
        // success shapes for one operation — case_id/user_id/student_name/
        // tenant_id silently became undefined for any caller who started a
        // session on the same case within the 30 s dedup window.
        return res.json({
            id: recent.id,
            case_id,
            user_id,
            student_name: student_name || req.user.username,
            tenant_id: tenantId(req),
            message: 'Reused recent active session'
        });
    }

    // The lab and radiology must be on the phone for this session, and the
    // pathologist or cardiologist when the case has slides or an ECG. Saving
    // a case and the boot sweep attach them; this is the runtime repair for a
    // save whose attach failed, so no learner waits for a reboot.
    // Idempotent (a no-op on every case that has them), non-fatal: a session
    // without them still runs.
    if (case_id != null) {
        try {
            await attachStandingSpecialists({ caseId: case_id });
        } catch (err) {
            (req.log || routesCasesLog).warn('standing specialist attach failed at session start', { case_id, error: err.message });
        }
    }

    // start_time / updated_at are NAMED rather than left to the column
    // default. `DEFAULT CURRENT_TIMESTAMP` writes sqlite's legacy
    // "YYYY-MM-DD HH:MM:SS" shape — UTC, but silent about it — and
    // `new Date()` on that shape parses as LOCAL time, which is how a 15 s
    // session came to be stored as 3h00m15s on a UTC+3 host (the duration
    // arithmetic in PUT /sessions/:id/end). RPS-1 §17: one shape everywhere.
    const sql = `INSERT INTO sessions (case_id, user_id, student_name, llm_settings, monitor_settings, case_snapshot, tenant_id, start_time, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ${SQL_NOW}, ${SQL_NOW})`;

    dbAdapter.run(sql, [
        case_id,
        user_id,
        student_name || req.user.username,
        JSON.stringify(effectiveLlmSettings),
        JSON.stringify(monitor_settings || {}),
        caseSnapshot,
        tenantId(req)
    ], function (err) {
        if (err) return res.status(500).json({ error: err.message });

        const sessionId = this.lastID;

        // Create session settings snapshot
        const settingsSnapshotSql = `
            INSERT INTO session_settings (
                session_id, case_id, user_id, 
                llm_provider, llm_model, llm_base_url,
                monitor_hr, monitor_rhythm, monitor_spo2,
                monitor_bp_sys, monitor_bp_dia, monitor_rr, monitor_temp,
                settings_snapshot, tenant_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        // The settings row carries the pinned treatment rubric (see above);
        // its failure must be visible in the log — a missing row silently
        // degrades that session's debrief to the live rubric.
        dbAdapter.run(settingsSnapshotSql, [
            sessionId, case_id, user_id,
            effectiveLlmSettings?.provider, effectiveLlmSettings?.model, effectiveLlmSettings?.baseUrl,
            monitor_settings?.hr, monitor_settings?.rhythm, monitor_settings?.spo2,
            monitor_settings?.bp_sys, monitor_settings?.bp_dia, monitor_settings?.rr, monitor_settings?.temp,
            JSON.stringify({
                llm: effectiveLlmSettings,
                monitor: monitor_settings,
                ...(treatmentRubric ? { case_treatments: treatmentRubric, case_treatments_snapshot_at: new Date().toISOString() } : {})
            }),
            tenantId(req)
        ], (settingsErr) => {
            if (settingsErr) {
                (req.log || routesCasesLog).warn('session_settings snapshot insert failed', { session_id: sessionId, error: settingsErr.message });
            }
            // The answer waits for this row (written or failed): a client
            // that acts on the session id at once must find the pinned rubric,
            // not a session whose settings are still on their way.
            respond();
        });

        const respond = () => {
        // Log case load event
        dbAdapter.run(
            `INSERT INTO settings_logs (user_id, session_id, case_id, setting_type, settings_json, tenant_id, timestamp) VALUES (?, ?, ?, ?, ?, ?, ${SQL_NOW})`,
            [user_id, sessionId, case_id, 'case_load', JSON.stringify({ case_id, timestamp: new Date().toISOString() }), tenantId(req)]
        );

        res.json({ 
            id: sessionId, 
            case_id, 
            user_id, 
            student_name: student_name || req.user.username 
            ,
            tenant_id: tenantId(req)
        });
        };
    });
});

// GET /api/sessions/:id - Get session details for validation
router.get('/sessions/:id', authenticateToken, (req, res) => {
    const sessionId = req.params.id;
    const userId = req.user.id;

    const sql = `
        SELECT s.*, c.name as case_name
        FROM sessions s
        LEFT JOIN cases c ON s.case_id = c.id
        WHERE s.id = ? AND s.tenant_id = ? AND s.deleted_at IS NULL
    `;

    dbAdapter.get(sql, [sessionId, tenantId(req)], (err, session) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!session) return res.status(404).json({ error: 'Session not found' });

        // Check ownership (users can only access their own sessions, admins can access all)
        if (session.user_id !== userId && !canReadAcrossUsers(req.user)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        // A learner reads their own session — with the pinned case narrowed
        // to what their runtime reads (services/caseProjection.js) and no
        // authoring title.
        const { case_name: caseName, ...rest } = session;
        res.json({ session: redactRow({
            ...rest,
            ...(readsWholeCase(req.user.role) ? { case_name: caseName } : {}),
            case_snapshot: projectCaseSnapshotForRole(session.case_snapshot, PLUGIN_MANIFESTS, req.user.role),
        }) });
    });
});

// PUT /api/sessions/:id/end - Mark session as ended
// Idempotent: a re-call on an already-ended session returns the original
// end_time/duration instead of overwriting them. Without this guard a
// second /end (eg. learner reload + re-end) silently resets the duration
// to ~0s and corrupts analytics.
router.put('/sessions/:id/end', authenticateToken, (req, res) => {
    const sessionId = req.params.id;

    dbAdapter.get('SELECT start_time, end_time, duration, user_id FROM sessions WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', [sessionId, tenantId(req)], (err, session) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!session) return res.status(404).json({ error: 'Session not found' });

        if (session.user_id !== req.user.id && !hasRoleAtLeast(req.user, ROLE_RANKS.educator)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        if (session.end_time) {
            return res.json({
                message: 'Session already ended',
                duration: session.duration,
                end_time: session.end_time,
                already_ended: true
            });
        }

        // timeMs(), not `new Date()`. A row written before the fix above (or
        // restored from an older backup) still holds sqlite's legacy
        // "YYYY-MM-DD HH:MM:SS" shape, which V8 reads as LOCAL time — so the
        // subtraction picked up the host's UTC offset and a 15 s session was
        // persisted as 3h00m15s on UTC+3. timeMs() pins the legacy shape to
        // UTC, which is what it always meant.
        const endTime = new Date();
        const startMs = timeMs(session.start_time);
        // An unparseable start_time is a defect to see, not one to launder
        // into a plausible-looking number: report 0 rather than NaN.
        const duration = startMs == null ? 0 : Math.max(0, Math.floor((endTime.getTime() - startMs) / 1000));

        // Also flip status to 'completed' so queries filtering on the
        // CHECK-constrained status field actually return ended sessions
        // (the column existed but was never transitioned).
        const sql = `UPDATE sessions SET end_time = ?, duration = ?, status = 'completed' WHERE id = ? AND tenant_id = ? AND end_time IS NULL`;
        dbAdapter.run(sql, [endTime.toISOString(), duration, sessionId, tenantId(req)], function (err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: 'Session ended', duration, end_time: endTime.toISOString() });
        });
    });
});

// --- SESSION VITALS (trend persistence) ---
//
// Vitals are streamed to the client by the monitor's scenario engine and
// adjusted by the learner; without persistence, a tab refresh wipes the
// trend and the chart restarts from baseline. We log on meaningful change
// (scenario beat, learner edit, alarm trigger) — not as a raw 250 Hz feed —
// so a session generates tens of rows per minute, not thousands.

// POST /api/sessions/:id/vitals - record a vital change
router.post('/sessions/:id/vitals', authenticateToken, async (req, res) => {
    const sessionId = req.params.id;
    if (!await verifySessionOwnership(sessionId, req.user, res, { requireSession: true })) return;

    const { elapsed_ms, hr, rhythm, spo2, bp_sys, bp_dia, rr, temp, etco2, source } = req.body || {};
    const sql = `INSERT INTO session_vitals
        (session_id, elapsed_ms, hr, rhythm, spo2, bp_sys, bp_dia, rr, temp, etco2, source, tenant_id, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${SQL_NOW})`;
    dbAdapter.run(sql, [
        sessionId,
        Number.isFinite(elapsed_ms) ? elapsed_ms : null,
        Number.isFinite(hr) ? hr : null,
        rhythm || null,
        Number.isFinite(spo2) ? spo2 : null,
        Number.isFinite(bp_sys) ? bp_sys : null,
        Number.isFinite(bp_dia) ? bp_dia : null,
        Number.isFinite(rr) ? rr : null,
        Number.isFinite(temp) ? temp : null,
        Number.isFinite(etco2) ? etco2 : null,
        source || 'unknown',
        tenantId(req)
    ], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ id: this.lastID });
    });
});

// GET /api/sessions/:id/vitals - return the trend in chronological order
router.get('/sessions/:id/vitals', authenticateToken, async (req, res) => {
    const sessionId = req.params.id;
    if (!await verifySessionOwnership(sessionId, req.user, res, { requireSession: true })) return;

    dbAdapter.all(
        `SELECT id, timestamp, elapsed_ms, hr, rhythm, spo2, bp_sys, bp_dia, rr, temp, etco2, source
           FROM session_vitals WHERE session_id = ? AND tenant_id = ? ORDER BY id ASC`,
        [sessionId, tenantId(req)],
        (err, rows) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ vitals: rows || [] });
        }
    );
});

// A second POST/GET `/sessions/:sessionId/vitals` pair used to live here, writing
// and reading `vital_sign_history` with a `{vital_sign, value}` body. Express
// dispatches the FIRST matching registration, so both were unreachable — the
// session_vitals handlers above always answered. Worse than dead: a body shaped
// for these handlers fell into the one above, where every field failed
// Number.isFinite and an all-NULL row was silently written, and the
// `vital_sign && value` 400-validation never ran.
//
// `vital_sign_history` therefore has no writer and never had one via the API. The
// table remains (it is listed in the retention/purge sweeps) but nothing fills it.
// If per-vital history is wanted, give it a path of its own — do not re-register
// this one and expect it to answer.

// --- CLINICAL NOTES ---

// POST /api/sessions/:sessionId/notes - Add a clinical note

export default router;
