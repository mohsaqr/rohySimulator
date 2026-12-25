import express from 'express';
import dbAdapter from '../dbAdapter.js';
import { joinMoments, parseTimestampMs } from '../../src/components/analytics/momentsJoin.js';
import { sqliteTsToIso, toSqliteUtc } from '../sqliteTime.js';
import { turnRowsFrom } from '../../src/components/analytics/turnRows.js';
import { triggerReaction, actionAffectSummary } from '../../src/components/analytics/caseInsights.js';
import {
    buildEventFilter,
    summary as aggSummary,
    dailyCounts as aggDailyCounts,
    hourlyCounts as aggHourlyCounts,
    timelineSeries as aggTimelineSeries,
    stats as aggStats,
    topResources as aggTopResources,
    tnaSequences as aggTnaSequences,
} from '../lib/learningEventAggregates.js';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import rateLimit from 'express-rate-limit';
import { projectCaseSnapshotForRole, readsWholeCase, withLearnerCaseLabels } from '../services/caseProjection.js';
import { PLUGIN_MANIFESTS } from '../shared/plugins/manifests.generated.js';
import {
    authenticateToken,
    requireAdmin,
    requireEducator,
    ROLE_RANKS,
    hasRoleAtLeast,
} from '../middleware/auth.js';
import { LEARNING_VERBS, VERB_FACETS, VERB_ALIASES, normalizeVerb, verbWithAliases } from '../shared/learningVerbs.js';
import { roomLabel, roomLabelKey } from '../shared/rooms.js';
import { ingestEvents, recordServerEvent, statusForReason, MAX_BATCH_EVENTS, DROP_REASONS } from '../lib/learningEventIngest.js';
import { reconcileSession, RECORD_VERB_EXPECTATIONS } from '../lib/sessionReconcile.js';
import { oyonReadScope } from '../lib/oyonReadScope.js';
import { readableCase } from '../lib/caseReadAccess.js';
import { loadOwnSessionForWrite } from '../lib/sessionWriteGuard.js';




import { logger } from '../logger.js';
import { submittedPluginReports } from '../services/pluginSessionDocuments.js';
import { SQL_NOW, toIsoZ, timeMs } from '../shared/time.js';
import {
    missingField,
    auditSuccess,
    canReadAcrossUsers,
    clampLimit,
    dbRun,
    redactRow,
    redactRows,
    resolveSessionTrinity,
    tenantId,
    verifySessionOwnership
} from './_helpers.js';

const radiologyLog = logger('radiology');
const routesAdminLog = logger('routes-agent-tna-admin');
const feedLog = logger('analytics-routes');

const clientLogLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 60,
    message: { error: 'Too many client log batches. Please slow down.' },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `${req.user?.tenant_id || 'tenant'}:${req.user?.id || 'user'}`
});

// The telemetry batch endpoint had neither a size cap nor a limiter while the
// neighbouring client-log endpoint had both — so the cheapest endpoint to abuse
// was the one writing into the analytics store. BackendSurface flushes every
// 5s (src/notifications/defaults.js: telemetryFlushIntervalMs) plus on
// visibility-hidden and ENDED_SESSION, so a busy legitimate client sends well
// under 20/min; 240 leaves an order of magnitude of headroom and still bounds
// a hostile one.
// The chat-log feed's verb list, derived from the registry: every verb whose
// facet is COMMUNICATION, plus the speech and emotion verbs (which are ERROR /
// reflecting by facet but belong to the conversation surface), plus every
// historical alias of those — as `?` markers, never interpolated.
const COMMUNICATION_VERBS = [...new Set(
    Object.entries(VERB_FACETS)
        .filter(([verb, f]) => f.category === 'COMMUNICATION' || ['FAILED_SPEECH_RECOGNITION', 'EXPRESSED_EMOTION'].includes(verb))
        .flatMap(([verb]) => verbWithAliases(verb)),
)];
const COMMUNICATION_VERB_MARKERS = COMMUNICATION_VERBS.map(() => '?').join(', ');

const learningEventLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 240,
    message: { error: 'Too many learning-event batches. Please slow down.' },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `${req.user?.tenant_id || 'tenant'}:${req.user?.id || 'user'}`
});


const COURSE_META_SQL = (userExpr, tenantExpr) => `
    (SELECT GROUP_CONCAT(DISTINCT cm.cohort_id)
       FROM cohort_members cm
       JOIN cohorts co ON co.id = cm.cohort_id
      WHERE cm.user_id = ${userExpr}
        AND cm.deleted_at IS NULL
        AND co.deleted_at IS NULL
        AND co.tenant_id = ${tenantExpr}) AS course_ids,
    (SELECT GROUP_CONCAT(DISTINCT co.name)
       FROM cohort_members cm
       JOIN cohorts co ON co.id = cm.cohort_id
      WHERE cm.user_id = ${userExpr}
        AND cm.deleted_at IS NULL
        AND co.deleted_at IS NULL
        AND co.tenant_id = ${tenantExpr}) AS course_names
`;

async function enrichRowsWithCourses(rows, tenant) {
    const ids = [...new Set((rows || []).map((r) => r.user_id).filter((id) => id !== null && id !== undefined && id !== ''))];
    if (ids.length === 0) return rows || [];
    const placeholders = ids.map(() => '?').join(',');
    const courseRows = await new Promise((resolve, reject) => {
        dbAdapter.all(
            `SELECT cm.user_id,
                    GROUP_CONCAT(DISTINCT cm.cohort_id) AS course_ids,
                    GROUP_CONCAT(DISTINCT co.name) AS course_names
               FROM cohort_members cm
               JOIN cohorts co ON co.id = cm.cohort_id
              WHERE cm.deleted_at IS NULL
                AND co.deleted_at IS NULL
                AND co.tenant_id = ?
                AND cm.user_id IN (${placeholders})
              GROUP BY cm.user_id`,
            [tenant, ...ids],
            (err, found) => err ? reject(err) : resolve(found || []),
        );
    });
    const byUser = new Map(courseRows.map((row) => [String(row.user_id), row]));
    return (rows || []).map((row) => ({
        ...row,
        course_ids: byUser.get(String(row.user_id))?.course_ids || null,
        course_names: byUser.get(String(row.user_id))?.course_names || null,
    }));
}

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

// Valid `source` values: where a turn came from. 'typed' and 'voice' are the
// chat room's keyboard and microphone; anything else is a plugin room id
// (lower_snake_case, the same shape the plugin registry enforces).
export const INTERACTION_SOURCE = /^[a-z][a-z0-9_]{0,63}$/;
/** The stored `source` for a client-supplied value: the value when it is a valid source id, else null. */
export function interactionSource(value) {
    return typeof value === 'string' && INTERACTION_SOURCE.test(value) ? value : null;
}

// The two turn roles the chat writes. The browser relays both: the server's
// LLM proxy streams the reply but does not persist it, so an 'assistant' row
// is the reply the client was shown — what is SAFE to rely on is that it was
// written by the session's owner, while the session was open. Anything else
// ('system', a forged 'tool' row) is refused (audit 2026-10-26, L8-12).
export const INTERACTION_ROLES = Object.freeze(['user', 'assistant']);

router.post('/interactions', authenticateToken, async (req, res) => {
    const { session_id, role, content } = req.body;
    const source = interactionSource(req.body.source);
    if (!INTERACTION_ROLES.includes(role)) {
        return res.status(400).json({ error: `role must be one of ${INTERACTION_ROLES.join(', ')}`, code: 'invalid_role' });
    }
    if (typeof content !== 'string') {
        return res.status(400).json({ error: 'content must be a string' });
    }

    // Owner only, and closed once the session ended (+ a short grace for the
    // reply that was streaming when End was pressed): a turn written by staff,
    // or after the debrief was read, is not the learner's conversation
    // (lib/sessionWriteGuard.js; L8-12 / L2-13).
    try {
        if (!await loadOwnSessionForWrite(req, res, session_id, tenantId(req))) return;
    } catch (err) {
        (req.log || feedLog).error('interaction session check failed', { error: err.message });
        return res.status(500).json({ error: 'Could not record the turn' });
    }

    const sql = `INSERT INTO interactions (session_id, role, content, source, tenant_id, timestamp) VALUES (?, ?, ?, ?, ?, ${SQL_NOW})`;
    dbAdapter.run(sql, [session_id, role, content, source, tenantId(req)], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ id: this.lastID, session_id, role, content, source });
    });
});

// GET /api/interactions/:session_id - Authenticated users can view their own
router.get('/interactions/:session_id', authenticateToken, (req, res) => {
    // Verify user owns the session or is admin
    dbAdapter.get('SELECT user_id FROM sessions WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', [req.params.session_id, tenantId(req)], (err, session) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!session) return res.status(404).json({ error: 'Session not found' });
        
        if (session.user_id !== req.user.id && !hasRoleAtLeast(req.user, ROLE_RANKS.educator)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        // `id` breaks ties: two turns can land in the same millisecond, and
        // the restored thread must not shuffle them.
        const sql = "SELECT * FROM interactions WHERE session_id = ? AND tenant_id = ? ORDER BY timestamp ASC, id ASC";
        dbAdapter.all(sql, [req.params.session_id, tenantId(req)], (err, rows) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ interactions: rows });
        });
    });
});

// --- USER MANAGEMENT (Admin Only) ---

// GET /api/users - List all users (Admin only)

router.get('/analytics/sessions', authenticateToken, (req, res) => {
    let sql;
    let params;

    if (canReadAcrossUsers(req.user)) {
        // Reviewer+ sees all sessions
        sql = `
            SELECT s.*, c.name as case_name, u.username,
                   ${COURSE_META_SQL('s.user_id', 's.tenant_id')}
            FROM sessions s
            LEFT JOIN cases c ON s.case_id = c.id
            LEFT JOIN users u ON s.user_id = u.id
            WHERE s.tenant_id = ? AND s.deleted_at IS NULL
            ORDER BY s.start_time DESC
        `;
        params = [tenantId(req)];
    } else {
        // Users see only their own sessions
        sql = `
            SELECT s.*, c.name as case_name,
                   ${COURSE_META_SQL('s.user_id', 's.tenant_id')}
            FROM sessions s
            LEFT JOIN cases c ON s.case_id = c.id
            WHERE s.tenant_id = ? AND s.user_id = ? AND s.deleted_at IS NULL
            ORDER BY s.start_time DESC
        `;
        params = [tenantId(req), req.user.id];
    }

    dbAdapter.all(sql, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ sessions: redactRows(rows.map((row) => withoutCaseTitle({
            ...row,
            case_snapshot: projectCaseSnapshotForRole(row.case_snapshot, PLUGIN_MANIFESTS, req.user.role),
        }, req.user.role))) });
    });
});

// The joined authoring title and description often name the diagnosis; a
// learner reading their own sessions gets neither (services/caseProjection.js).
function withoutCaseTitle(row, role) {
    if (readsWholeCase(role)) return row;
    const { case_name: _name, description: _description, ...rest } = row;
    return rest;
}

// GET /api/analytics/sessions/:id - Get session details with chat log
router.get('/analytics/sessions/:id', authenticateToken, (req, res) => {
    // First get session details
    const sessionSql = `
        SELECT s.*, c.name as case_name, c.description, u.username
        FROM sessions s
        LEFT JOIN cases c ON s.case_id = c.id
        LEFT JOIN users u ON s.user_id = u.id
        WHERE s.id = ? AND s.tenant_id = ? AND s.deleted_at IS NULL
    `;

    dbAdapter.get(sessionSql, [req.params.id, tenantId(req)], (err, session) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!session) return res.status(404).json({ error: 'Session not found' });

        // Check permissions
        if (session.user_id !== req.user.id && !hasRoleAtLeast(req.user, ROLE_RANKS.educator)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        // Get interactions
        const interactionsSql = `SELECT * FROM interactions WHERE session_id = ? ORDER BY timestamp ASC`;
        dbAdapter.all(interactionsSql, [req.params.id], (err, interactions) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({
                session: redactRow(withoutCaseTitle({
                    ...session,
                    case_snapshot: projectCaseSnapshotForRole(session.case_snapshot, PLUGIN_MANIFESTS, req.user.role),
                }, req.user.role)),
                interactions,
            });
        });
    });
});

// GET /api/analytics/user-stats/:userId - Get user statistics
router.get('/analytics/user-stats/:userId', authenticateToken, (req, res) => {
    const userId = parseInt(req.params.userId);

    // Users can only view their own stats, admins can view anyone's
    if (req.user.id !== userId && !canReadAcrossUsers(req.user)) {
        return res.status(403).json({ error: 'Access denied' });
    }

    const sql = `
        SELECT 
            COUNT(*) as total_sessions,
            SUM(CASE WHEN duration IS NOT NULL THEN 1 ELSE 0 END) as completed_sessions,
            SUM(duration) as total_duration,
            AVG(duration) as avg_duration,
            COUNT(DISTINCT case_id) as unique_cases
        FROM sessions
        WHERE tenant_id = ? AND user_id = ? AND deleted_at IS NULL
    `;

    dbAdapter.get(sql, [tenantId(req), userId], (err, stats) => {
        if (err) return res.status(500).json({ error: err.message });
        
        // Get interaction count
        const interactionSql = `
            SELECT COUNT(*) as total_interactions
            FROM interactions i
            JOIN sessions s ON i.session_id = s.id
            WHERE s.tenant_id = ? AND s.user_id = ? AND s.deleted_at IS NULL
        `;

        dbAdapter.get(interactionSql, [tenantId(req), userId], (err, interactionStats) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ 
                ...stats, 
                total_interactions: interactionStats.total_interactions 
            });
        });
    });
});

// --- SETTINGS LOGGING ---

// POST /api/settings/log - Log settings changes
// The session and case a caller-filed row (settings change, emotion
// self-report, reflection questionnaire) names are checked, not taken on
// trust: a session must be one the caller may reach — their own, or (staff)
// any live session of their tenant — and its case is taken from it; a case
// named without a session must be one the caller may open. The row itself is
// always the CALLER's (user_id = caller). The settings route's mirrored
// learning event carries the caller as principal, so it can never land in
// another learner's session under their name (audit 2026-10-26, F-17 / L2-04).
async function resolveCallerSessionCase(req, res, { session_id, case_id }) {
    if (session_id !== undefined && session_id !== null && session_id !== '') {
        const session = await dbAdapter.get(
            'SELECT user_id, case_id FROM sessions WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL',
            [session_id, tenantId(req)]
        );
        if (!session) {
            res.status(404).json({ error: 'Session not found' });
            return null;
        }
        if (Number(session.user_id) !== Number(req.user.id) && !hasRoleAtLeast(req.user, ROLE_RANKS.educator)) {
            res.status(403).json({ error: 'Access denied: session not owned by user' });
            return null;
        }
        return { session_id, case_id: session.case_id };
    }
    if (case_id !== undefined && case_id !== null && case_id !== '') {
        if (!await readableCase(req, case_id)) {
            res.status(404).json({ error: 'Case not found' });
            return null;
        }
        return { session_id: null, case_id };
    }
    return { session_id: null, case_id: null };
}

router.post('/settings/log', authenticateToken, async (req, res) => {
    const missing = missingField(req.body, ['setting_type']);
    if (missing) return res.status(400).json({ error: `${missing} is required` });
    const { setting_type, setting_name, old_value, new_value, settings_json } = req.body;
    let scope;
    try {
        scope = await resolveCallerSessionCase(req, res, req.body);
    } catch (err) {
        (req.log || feedLog).error('settings log scope check failed', { error: err.message });
        return res.status(500).json({ error: 'Could not log the setting change' });
    }
    if (!scope) return;
    const { session_id, case_id } = scope;

    const sql = `INSERT INTO settings_logs (
        user_id, session_id, case_id, setting_type, setting_name,
        old_value, new_value, settings_json, tenant_id,
        timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ${SQL_NOW})`;

    dbAdapter.run(sql, [
        req.user.id, session_id, case_id, setting_type, setting_name,
        old_value, new_value, JSON.stringify(settings_json), tenantId(req)
    ], function (err) {
        if (err) return res.status(500).json({ error: err.message });

        // Dual-write into learning_events, through the one write path, so the
        // unified Activity view sees settings changes alongside session events.
        // Settings changes never happen inside a room — `room` stays NULL.
        // Answered AFTER the event lands (a failure to log it is not a failure
        // of the change, so it still answers 200): the response used to go
        // out first, and a reader that trusted it — the room-column test on a
        // slow CI runner (2026-09-23) — found no row yet.
        recordServerEvent(req, {
            session_id: session_id || null,
            verb: 'CHANGED_SETTING',
            object_type: 'setting',
            object_id: setting_type || null,
            object_name: setting_name || setting_type,
            component: 'CONFIG_PANEL',
            result: new_value != null ? `${old_value ?? ''} → ${new_value}` : null,
            context: { setting_type, setting_name, old_value, new_value },
        }, { tenantId: tenantId(req), principal: req.user }).catch((eventErr) => {
            (req.log || feedLog).warn('settings change not mirrored to learning_events', { error: eventErr.message });
        }).then(() => {
            res.json({ id: this.lastID, message: 'Setting change logged' });
        });
    });
});

// GET /api/analytics/login-logs - Get login logs as JSON (Admin only)
router.get('/analytics/login-logs', authenticateToken, requireAdmin, (req, res) => {
    const { limit = 100 } = req.query;
    
    const sql = `
        SELECT ll.*, u.email, u.role
        FROM login_logs ll
        LEFT JOIN users u ON ll.user_id = u.id
        WHERE ll.tenant_id = ?
        ORDER BY ll.timestamp DESC
        LIMIT ?
    `;
    
    dbAdapter.all(sql, [tenantId(req), clampLimit(limit, 100, 1000)], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ logs: redactRows(rows, { pii: 'allow', internal: 'allow' }) });
    });
});

// GET /api/analytics/settings-logs - Get settings logs as JSON (Admin only)
router.get('/analytics/settings-logs', authenticateToken, requireAdmin, (req, res) => {
    const { limit = 100 } = req.query;
    
    const sql = `
        SELECT sl.*, u.username, c.name as case_name
        FROM settings_logs sl
        LEFT JOIN users u ON sl.user_id = u.id
        LEFT JOIN cases c ON sl.case_id = c.id AND c.tenant_id = sl.tenant_id
        WHERE sl.tenant_id = ?
        ORDER BY sl.timestamp DESC
        LIMIT ?
    `;
    
    dbAdapter.all(sql, [tenantId(req), clampLimit(limit, 100, 1000)], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ logs: redactRows(rows, { pii: 'allow', internal: 'allow' }) });
    });
});

// --- CSV EXPORT ENDPOINTS ---
//
// Four legacy per-table exports (login-logs, chat-logs, settings-logs,
// session-settings) were removed in the export-unification pass. Their
// content is now served by:
//   * /api/export/learning-events     — every student action (xAPI canonical)
//   * /api/export/system-log/:source  — admin firehose, source = auth | config
//                                       | chat | learning | alarm | llm | tts
//                                       | emotion | oyon | vitals | scenario
//                                       | client | admin (server-paged stream)
//   * /api/export/complete-session/:id — per-session CSV bundle (kept below)
//   * /api/export/questionnaire-responses — reflection questionnaire

// GET /api/export/complete-session/:sessionId - Export complete session data
router.get('/export/complete-session/:sessionId', authenticateToken, async (req, res) => {
    const sessionId = req.params.sessionId;

    // Ownership AND tenant: the old check read `sessions` by id alone and let
    // any educator through, so an educator in tenant B could export tenant
    // A's transcript with the learner's email (security audit 2026-10-24, #3).
    if (!await verifySessionOwnership(sessionId, req.user, res, { requireSession: true })) return;
    {
        // Get complete session data
        const sql = `
            SELECT 
                s.id as session_id, s.case_id, s.start_time, s.end_time, s.duration,
                s.llm_settings, s.monitor_settings,
                u.username, u.email,
                c.name as case_name, c.description as case_description,
                ss.llm_provider, ss.llm_model, ss.monitor_hr, ss.monitor_rhythm,
                ss.monitor_spo2, ss.monitor_bp_sys, ss.monitor_bp_dia, ss.monitor_rr
            FROM sessions s
            JOIN users u ON s.user_id = u.id
            JOIN cases c ON s.case_id = c.id AND c.tenant_id = s.tenant_id
            LEFT JOIN session_settings ss ON s.id = ss.session_id
            WHERE s.id = ? AND s.tenant_id = ? AND s.deleted_at IS NULL
        `;

        dbAdapter.get(sql, [sessionId, tenantId(req)], (err, sessionData) => {
            if (err) return res.status(500).json({ error: err.message });
            if (!sessionData) return res.status(404).json({ error: 'Session not found' });

            // Get all interactions
            dbAdapter.all(
                'SELECT role, content, timestamp FROM interactions WHERE session_id = ? AND tenant_id = ? ORDER BY timestamp ASC',
                [sessionId, tenantId(req)],
                async (err, interactions) => {
                    if (err) return res.status(500).json({ error: err.message });

                    // Reports the learner submitted in a plugin room (pathology,
                    // PACS, ECG) — the server copy of their room work (0069),
                    // which is how an educator reviewing the session reads them.
                    let reports;
                    try {
                        reports = await submittedPluginReports(tenantId(req), sessionId);
                    } catch (reportErr) {
                        return res.status(500).json({ error: reportErr.message });
                    }

                    // Combine data. A learner exporting their own session gets
                    // the case code, never the authoring title or description
                    // (audit 2026-10-26, F-21).
                    const completeData = await withLearnerCaseLabels(redactRow({
                        ...sessionData,
                        interactions,
                        reports
                    }, { pii: hasRoleAtLeast(req.user, ROLE_RANKS.educator) ? 'allow' : 'redact' }), req.user.role, tenantId(req), dbAdapter);

                    // Convert to CSV format
                    const csv = convertCompleteSessionToCSV(completeData);
                    res.setHeader('Content-Type', 'text/csv');
                    res.setHeader('Content-Disposition', `attachment; filename=session_${sessionId}_complete.csv`);
                    res.send(csv);
                }
            );
        });
    }
});

// Helper function to convert JSON to CSV
function convertToCSV(data) {
    if (!data || data.length === 0) return '';
    
    const headers = Object.keys(data[0]);
    const csvRows = [];
    
    // Add headers
    csvRows.push(headers.map(h => `"${h}"`).join(','));
    
    // Add data rows
    for (const row of data) {
        const values = headers.map(header => {
            const val = row[header];
            const escaped = ('' + val).replace(/"/g, '""');
            return `"${escaped}"`;
        });
        csvRows.push(values.join(','));
    }
    
    return csvRows.join('\n');
}

// Helper function to convert complete session to CSV
function convertCompleteSessionToCSV(data) {
    const { interactions, reports, ...sessionInfo } = data;
    
    let csv = '=== SESSION INFORMATION ===\n';
    csv += convertToCSV([sessionInfo]) + '\n\n';
    csv += '=== CHAT LOG ===\n';
    csv += convertToCSV(interactions);
    if (reports && reports.length > 0) {
        csv += '\n\n=== SUBMITTED REPORTS ===\n';
        csv += convertToCSV(reports);
    }
    
    return csv;
}

// --- EVENT LOG ENDPOINTS (legacy) ---
//
// POST /api/events/batch was retired in Phase 2 of PLAN_LOGGING.md (legacy
// event_log writer migration). All callers now use /api/learning-events/batch.
// The GET endpoint below remains for any read code still depending on the
// table; it is fed only by historical rows and is queued for removal once
// Phase 4's UI consolidation lands.

// GET /api/sessions/:id/events - Get all events for a session
router.get('/sessions/:id/events', authenticateToken, async (req, res) => {
    const sessionId = req.params.id;

    if (!await verifySessionOwnership(sessionId, req.user, res, { requireSession: true })) return;

    const sql = `
        SELECT el.id, el.session_id, el.event_type, el.description,
               el.vital_sign, el.old_value, el.new_value, el.timestamp,
               el.user_id, u.username AS user_name, u.email AS user_email
        FROM event_log el
        LEFT JOIN users u ON el.user_id = u.id
        WHERE el.session_id = ?
        ORDER BY el.timestamp ASC
    `;

    dbAdapter.all(sql, [sessionId], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ events: rows });
    });
});

// --- LEARNING ANALYTICS ENDPOINTS ---

// Verb whitelist lives in server/shared/learningVerbs.js — one registry
// shared by the single-event route, the batch route, and its tests.


// POST /api/learning-events - Log a learning event
//
// Trinity invariant (Phase 1 of PLAN_LOGGING.md): the server derives user_id
// and case_id from session_id via the sessions table. Client-supplied
// case_id is ignored; client-supplied user_id is irrelevant (auth principal
// is used for pre-session events). A stale/replayed POST cannot mislabel.
router.post('/learning-events', authenticateToken, learningEventLimiter, async (req, res) => {
    // One write path (server/lib/learningEventIngest.js): alias-normalised
    // verb, registry check, derived severity/category, trinity with the
    // principal, server clock, quarantine for anything that cannot be
    // inserted. The single route keeps its historical status-code contract
    // (400 unknown verb / invalid metadata, 403 not_owner, 404 cross_tenant)
    // and now gets the limiter, vitals, client_time and offset_ms the batch
    // route always had.
    const out = await ingestEvents({
        tenantId: tenantId(req),
        principal: req.user,
        events: [req.body || {}],
        source: 'single',
        req,
    });
    if (out.inserted === 1) {
        const body = { id: out.rowIds[0] };
        if (out.stripped_reasons.unknown_plugin || out.stripped_reasons.plugin_verb_mismatch || out.stripped_reasons.plugin_version_mismatch) {
            body.stripped_reasons = out.stripped_reasons;
        }
        return res.json(body);
    }
    const reason = out.firstReason || 'db_error';
    const status = statusForReason(reason);
    const messages = {
        missing_required_field: !req.body?.verb ? 'verb is required' : 'object_type is required',
        unknown_verb: `Invalid verb. Must be one of: ${LEARNING_VERBS.join(', ')}`,
        server_only_verb: 'This verb is written by the server only',
        invalid_metadata: 'Invalid severity or category',
        not_owner: 'session does not belong to this user',
        cross_tenant: 'session not found in tenant',
        payload_too_large: 'event payload too large',
        db_error: 'could not persist the event',
    };
    const body = { error: messages[reason] || reason, reason };
    if (reason === 'invalid_metadata') body.code = 'invalid_event_metadata';
    if (reason === 'unknown_verb') body.code = 'unknown_verb';
    return res.status(status).json(body);
});

// POST /api/learning-events/batch - Log multiple events at once
//
// Trinity invariant (Phase 1 of PLAN_LOGGING.md): for each event the server
// derives user_id and case_id from the session_id via the sessions table.
// Client-supplied case_id is ignored; client-supplied user_id is unused.
// Trinity is cached per distinct session_id (one DB read per session, not
// per event).
//
// Response shape (tightened per Codex round-2):
//   {
//     inserted, dropped, total,
//     dropped_reasons: {
//       cross_tenant: <int>,
//       not_owner: <int>,
//       missing_required_field: <int>,
//       unknown_verb: <int>,
//       invalid_metadata: <int>,
//       db_error: <int>,
//     }
//   }
router.post('/learning-events/batch', authenticateToken, learningEventLimiter, async (req, res) => {
    const { events } = req.body || {};
    if (!Array.isArray(events) || events.length === 0) {
        return res.status(400).json({ error: 'events array is required' });
    }
    if (events.length > MAX_BATCH_EVENTS) {
        return res.status(400).json({
            error: `events must contain at most ${MAX_BATCH_EVENTS} items`,
            code: 'batch_too_large',
        });
    }
    // The clock is read ONCE per batch inside the core: reading it per event
    // would spread a single flush across however many milliseconds the loop
    // took, indistinguishable from real spacing afterwards.
    const out = await ingestEvents({
        tenantId: tenantId(req),
        principal: req.user,
        events,
        source: 'batch',
        req,
    });
    res.json({
        inserted: out.inserted,
        dropped: out.dropped,
        quarantined: out.quarantined,
        total: out.total,
        // The six legacy keys are always present; the new ones are appended.
        dropped_reasons: Object.fromEntries(DROP_REASONS.map((k) => [k, out.dropped_reasons[k] || 0])),
        stripped_reasons: out.stripped_reasons,
    });
});

const CLIENT_LOG_LEVELS = new Set(['debug', 'info', 'warn', 'error']);

function isPlainObject(value) {
    if (!value || typeof value !== 'object') return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

function isIsoTimestamp(value) {
    if (typeof value !== 'string' || !value.includes('T')) return false;
    return !Number.isNaN(Date.parse(value));
}

function parseOptionalSessionHeader(req) {
    const raw = req.get('X-Rohy-Session-Id');
    if (raw == null || raw === '') return { ok: true, value: null };
    if (!/^\d+$/.test(String(raw))) {
        return { ok: false, error: 'X-Rohy-Session-Id must be an integer' };
    }
    return { ok: true, value: Number(raw) };
}

function validateClientLogEntry(entry, index) {
    if (!isPlainObject(entry)) return `entries[${index}] must be an object`;
    if (!CLIENT_LOG_LEVELS.has(entry.level)) return `entries[${index}].level is invalid`;
    if (typeof entry.component !== 'string' || entry.component.trim() === '') {
        return `entries[${index}].component is required`;
    }
    if (typeof entry.msg !== 'string') return `entries[${index}].msg is required`;
    if (entry.fields !== undefined && !isPlainObject(entry.fields)) {
        return `entries[${index}].fields must be an object`;
    }
    if (!isIsoTimestamp(entry.ts)) return `entries[${index}].ts must be an ISO8601 timestamp`;
    return null;
}

// POST /api/client-logs/batch - Persist client-side structured logs.
router.post('/client-logs/batch', authenticateToken, clientLogLimiter, async (req, res) => {
    const { entries } = req.body || {};
    if (!Array.isArray(entries)) {
        return res.status(400).json({ error: 'entries array is required' });
    }
    if (entries.length > 100) {
        return res.status(400).json({ error: 'entries must contain at most 100 items' });
    }

    const session = parseOptionalSessionHeader(req);
    if (!session.ok) return res.status(400).json({ error: session.error });
    // The header is the client's claim. A log line is filed against the
    // session only when it is the caller's own live session in their tenant;
    // otherwise it keeps the line but not the claim (audit 2026-10-26, L8-17).
    if (session.value !== null) {
        const owned = await resolveSessionTrinity(session.value, tenantId(req), { principal: req.user });
        if (!owned.found) session.value = null;
    }

    for (let i = 0; i < entries.length; i += 1) {
        const error = validateClientLogEntry(entries[i], i);
        if (error) return res.status(400).json({ error });
    }

    const sql = `
        INSERT INTO client_logs (
            tenant_id, user_id, session_id, request_id,
            level, component, msg, fields_json, ts
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    try {
        for (const entry of entries) {
            await dbRun(sql, [
                tenantId(req),
                req.user.id,
                session.value,
                req.request_id || req.requestId || null,
                entry.level,
                entry.component.trim(),
                entry.msg,
                entry.fields === undefined ? null : JSON.stringify(entry.fields),
                entry.ts,
            ]);
        }
        res.json({ accepted: entries.length, rejected: 0 });
    } catch (err) {
        req.log?.error('client log batch persist failed', { error: err.message });
        res.status(500).json({ error: 'Failed to persist client logs' });
    }
});

// GET /api/client-logs - Tenant-scoped replay for DiagnosticBar.
router.get('/client-logs', authenticateToken, requireEducator, (req, res) => {
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const limit = Math.min(Math.max(Number.isFinite(requestedLimit) ? requestedLimit : 50, 1), 200);
    const params = [tenantId(req)];
    let sql = `SELECT id, tenant_id, user_id, session_id, request_id, level, component,
                      msg, fields_json, ts, received_at
                 FROM client_logs
                WHERE tenant_id = ?
                ORDER BY received_at DESC, id DESC
                LIMIT ?`;

    if (req.query.session_id !== undefined && req.query.session_id !== '') {
        if (!/^\d+$/.test(String(req.query.session_id))) {
            return res.status(400).json({ error: 'session_id must be an integer' });
        }
        sql = `SELECT id, tenant_id, user_id, session_id, request_id, level, component,
                      msg, fields_json, ts, received_at
                 FROM client_logs
                WHERE tenant_id = ? AND session_id = ?
                ORDER BY received_at DESC, id DESC
                LIMIT ?`;
        params.push(Number(req.query.session_id));
    }
    params.push(limit);

    dbAdapter.all(
        sql,
        params,
        (err, rows) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ logs: rows || [] });
        }
    );
});

// GET /api/learning-events/session/:id - Get all learning events for a session
router.get('/learning-events/session/:id', authenticateToken, (req, res) => {
    const sessionId = req.params.id;
    const userId = req.user.id;

    // Verify user owns session or is admin
    dbAdapter.get('SELECT user_id FROM sessions WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', [sessionId, tenantId(req)], (err, session) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!session) return res.status(404).json({ error: 'Session not found' });
        if (session.user_id !== userId && !canReadAcrossUsers(req.user)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const sql = `
            SELECT le.*, c.name as case_name
            FROM learning_events le
            LEFT JOIN cases c ON le.case_id = c.id AND c.tenant_id = le.tenant_id
            WHERE le.session_id = ? AND le.tenant_id = ?
            ORDER BY le.timestamp ASC
        `;

        dbAdapter.all(sql, [sessionId, tenantId(req)], async (err, events) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(await withLearnerCaseLabels({ events }, req.user.role, tenantId(req), dbAdapter));
        });
    });
});

// GET /api/learning-events/user/:id - Get all learning events for a user (admin only)
router.get('/learning-events/user/:id', authenticateToken, (req, res) => {
    const targetUserId = req.params.id;

    // Only admin or the user themselves can view
    if (req.user.id !== parseInt(targetUserId) && !canReadAcrossUsers(req.user)) {
        return res.status(403).json({ error: 'Access denied' });
    }

    const { start_date, end_date, verb, case_id } = req.query;
    // Page size is capped: `limit=-1` used to mean "every event of the user".
    const limit = clampLimit(req.query.limit, 1000, 1000);

    let sql = `
        SELECT le.*, s.start_time as session_start, c.name as case_name
        FROM learning_events le
        LEFT JOIN sessions s ON le.session_id = s.id
        LEFT JOIN cases c ON le.case_id = c.id AND c.tenant_id = le.tenant_id
        WHERE le.tenant_id = ? AND le.user_id = ?
    `;
    const params = [tenantId(req), targetUserId];

    if (start_date) {
        sql += ` AND le.timestamp >= ?`;
        params.push(start_date);
    }
    if (end_date) {
        sql += ` AND le.timestamp <= ?`;
        params.push(end_date);
    }
    if (verb) {
        sql += ` AND le.verb = ?`;
        params.push(verb);
    }
    if (case_id) {
        sql += ` AND le.case_id = ?`;
        params.push(case_id);
    }

    sql += ` ORDER BY le.timestamp DESC LIMIT ?`;
    params.push(limit);

    dbAdapter.all(sql, params, async (err, events) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(await withLearnerCaseLabels({ events }, req.user.role, tenantId(req), dbAdapter));
    });
});

// GET /api/learning-events/analytics/summary - Get analytics summary
//
// Stage-8 audit: pre-fix the `session_id` branch had no ownership check —
// any authenticated user could query the verb/object frequency summary for
// any session by guessing the ID. The `user_id` branch was guarded; the
// `session_id` branch wasn't (a partial guard, the same pattern Stage 5 hit
// in the scenario engine). Now both branches verify ownership.
router.get('/learning-events/analytics/summary', authenticateToken, async (req, res) => {
    const { session_id, user_id, case_id } = req.query;
    const canReview = canReadAcrossUsers(req.user);

    let whereClause = '';
    const params = [];

    if (session_id) {
        // Verify the requester owns the session (or can review) before exposing summary.
        const session = await new Promise((resolve) => {
            dbAdapter.get('SELECT user_id FROM sessions WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', [session_id, tenantId(req)], (err, row) => {
                if (err) return resolve(null);
                resolve(row);
            });
        });
        if (!session) return res.status(404).json({ error: 'Session not found' });
        if (!canReview && session.user_id !== req.user.id) {
            return res.status(403).json({ error: 'Access denied' });
        }
        whereClause = 'WHERE tenant_id = ? AND session_id = ?';
        params.push(tenantId(req), session_id);
    } else if (user_id) {
        if (req.user.id !== parseInt(user_id, 10) && !canReview) {
            return res.status(403).json({ error: 'Access denied' });
        }
        whereClause = 'WHERE tenant_id = ? AND user_id = ?';
        params.push(tenantId(req), user_id);
    } else if (!canReview) {
        whereClause = 'WHERE tenant_id = ? AND user_id = ?';
        params.push(tenantId(req), req.user.id);
    } else {
        whereClause = 'WHERE tenant_id = ?';
        params.push(tenantId(req));
    }

    if (case_id) {
        whereClause += whereClause ? ' AND case_id = ?' : 'WHERE case_id = ?';
        params.push(case_id);
    }

    const sql = `
        SELECT
            verb,
            object_type,
            COUNT(*) as count,
            AVG(duration_ms) as avg_duration_ms
        FROM learning_events
        ${whereClause}
        GROUP BY verb, object_type
        ORDER BY count DESC
    `;

    dbAdapter.all(sql, params, (err, summary) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ summary });
    });
});

// GET /api/learning-events/verbs - the registry as a client sees it.
// Authenticated: the list names every installed plugin's vocabulary, which
// is not an anonymous concern. `verbs` stays first-class for older callers;
// `metadata` carries every facet, `aliases` the historical names.
router.get('/learning-events/verbs', authenticateToken, (req, res) => {
    res.json({ verbs: LEARNING_VERBS, metadata: VERB_FACETS, aliases: VERB_ALIASES });
});

// GET /api/analytics/rejected-events - the learning-event quarantine.
// Every event the ingest core could not insert, with its reason. Tenant-scoped.
router.get('/analytics/rejected-events', authenticateToken, requireAdmin, async (req, res) => {
    const tenant = tenantId(req);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 200, 1), 1000);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
    const clauses = ['tenant_id = ?'];
    const params = [tenant];
    if (req.query.reason) { clauses.push('reason = ?'); params.push(String(req.query.reason)); }
    if (req.query.source) { clauses.push('source = ?'); params.push(String(req.query.source)); }
    if (req.query.verb) { clauses.push('verb = ?'); params.push(String(req.query.verb)); }
    if (req.query.session_id) { clauses.push('session_id = ?'); params.push(Number(req.query.session_id)); }
    if (req.query.from) { clauses.push('received_at >= ?'); params.push(toIsoZ(req.query.from) ?? String(req.query.from)); }
    if (req.query.to) { clauses.push('received_at <= ?'); params.push(toIsoZ(req.query.to) ?? String(req.query.to)); }
    const where = `WHERE ${clauses.join(' AND ')}`;
    try {
        // `where` is built above from fixed column predicates with `?`
        // placeholders only — every caller value is in `params`. Kept on its
        // own line so the SQL static guard can see no value is interpolated.
        const [rows, totalRow, byReason] = await Promise.all([
            dbAdapter.all(`SELECT * FROM learning_events_rejected
                ${where}
                ORDER BY received_at DESC, id DESC LIMIT ? OFFSET ?`, [...params, limit, offset]),
            dbAdapter.get(`SELECT COUNT(*) AS n FROM learning_events_rejected
                ${where}`, params),
            dbAdapter.all(`SELECT reason, COUNT(*) AS n FROM learning_events_rejected
                ${where}
                GROUP BY reason`, params),
        ]);
        res.json({
            rejected: (rows || []).map(redactRow),
            total: totalRow?.n ?? 0,
            by_reason: Object.fromEntries((byReason || []).map((r) => [r.reason, r.n])),
            limit,
            offset,
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/analytics/sessions/:id/reconcile - do the two event stores agree?
// `patient_record_events` (the narrative encounter record the discussant
// reads) and `learning_events` (analytics) are written by different code
// paths; this answers "did every recorded clinical act produce a learning
// event", per verb, plus how many of this session's events were quarantined.
router.get('/analytics/sessions/:id/reconcile', authenticateToken, requireEducator, async (req, res) => {
    const sessionId = Number(req.params.id);
    const ok = await verifySessionOwnership(sessionId, req.user, res, { requireSession: true });
    if (!ok) return;
    const tenant = tenantId(req);
    try {
        const [learningRows, recordRows, rejectedRow] = await Promise.all([
            dbAdapter.all('SELECT verb, object_type, timestamp FROM learning_events WHERE session_id = ? AND tenant_id = ?', [sessionId, tenant]),
            dbAdapter.all('SELECT verb, time_elapsed, item, category, source FROM patient_record_events WHERE session_id = ?', [sessionId]),
            dbAdapter.get('SELECT COUNT(*) AS n FROM learning_events_rejected WHERE session_id = ? AND tenant_id = ?', [sessionId, tenant]),
        ]);
        res.json({
            session_id: sessionId,
            ...reconcileSession(learningRows || [], recordRows || []),
            rejected: rejectedRow?.n ?? 0,
            expectations: RECORD_VERB_EXPECTATIONS,
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/learning-events/recent - Get recent events across all sessions (for current user)
router.get('/learning-events/recent', authenticateToken, (req, res) => {
    const userId = req.user.id;
    // `limit=-1` used to reach LIMIT unchanged and mean "everything" (L8-10).
    const limit = clampLimit(req.query.limit, 200, 1000);

    const sql = `
        SELECT le.*, s.case_id, c.name as case_name
        FROM learning_events le
        LEFT JOIN sessions s ON le.session_id = s.id
        LEFT JOIN cases c ON s.case_id = c.id AND c.tenant_id = le.tenant_id
        WHERE le.tenant_id = ? AND le.user_id = ?
        ORDER BY le.timestamp DESC
        LIMIT ?
    `;

    dbAdapter.all(sql, [tenantId(req), userId, limit], async (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });

        // Parse JSON fields
        const events = rows.map(row => ({
            ...row,
            context: row.context ? JSON.parse(row.context) : null
        }));

        // Learners get the case code, never the authoring title (F-21).
        res.json(await withLearnerCaseLabels({ events }, req.user.role, tenantId(req), dbAdapter));
    });
});

// GET /api/learning-events/all - Get ALL events across all users and sessions (admin) or user's events
router.get('/learning-events/all', authenticateToken, (req, res) => {
    // Deprecated in favour of GET /analytics/events, which applies the same
    // server-side filter as every aggregate endpoint. Kept for one release.
    res.setHeader('Deprecation', 'true');
    res.setHeader('Link', '</api/analytics/events>; rel="successor-version"');
    const canReview = canReadAcrossUsers(req.user);
    const limit = clampLimit(req.query.limit, 500, 5000);

    // Reviewer+ sees all events, regular users see only their own
    const sql = canReview ? `
        SELECT le.*,
               s.case_id,
               c.name as case_name,
               u.username,
               ${COURSE_META_SQL('le.user_id', 'le.tenant_id')}
        FROM learning_events le
        LEFT JOIN sessions s ON le.session_id = s.id
        LEFT JOIN cases c ON s.case_id = c.id
        LEFT JOIN users u ON le.user_id = u.id
        WHERE le.tenant_id = ?
        ORDER BY le.timestamp DESC
        LIMIT ?
    ` : `
        SELECT le.*,
               s.case_id,
               c.name as case_name,
               u.username,
               ${COURSE_META_SQL('le.user_id', 'le.tenant_id')}
        FROM learning_events le
        LEFT JOIN sessions s ON le.session_id = s.id
        LEFT JOIN cases c ON s.case_id = c.id
        LEFT JOIN users u ON le.user_id = u.id
        WHERE le.tenant_id = ? AND le.user_id = ?
        ORDER BY le.timestamp DESC
        LIMIT ?
    `;

    const params = canReview ? [tenantId(req), limit] : [tenantId(req), req.user.id, limit];

    dbAdapter.all(sql, params, async (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });

        // Parse JSON fields and add session info
        const events = rows.map(row => ({
            ...row,
            context: row.context ? JSON.parse(row.context) : null
        }));

        // Get unique sessions for filtering
        const sessions = [...new Map(events.filter(e => e.session_id).map(e => [
            e.session_id,
            { id: e.session_id, case_id: e.case_id, case_name: e.case_name, username: e.username }
        ])).values()];

        // A learner's own events carry the case code, not the authoring title.
        res.json(await withLearnerCaseLabels({ events, sessions }, req.user.role, tenantId(req), dbAdapter));
    });
});

// GET /api/learning-events/moments - Clinical Moments log.
//
// Each row is a learning_events record OR a per-turn chat message (from the
// `interactions` table, which chat turns are written to instead of
// learning_events — source: 'event' | 'chat') enriched with the emotion /
// valence / arousal / focus / gaze_target from the oyon_emotion_records
// sensing window covering its timestamp (same session,
// window_start <= t < window_end).
// The join itself lives in the shared pure module
// src/components/analytics/momentsJoin.js (one copy of the logic — the
// MomentsTable client tests exercise the same code the server runs).
// Enrichment fields are null when no window covers the event (capture off)
// — never fabricated. Gaze is the AGGREGATE AOI/zone summary only.
//
// Auth mirrors /learning-events/all: reviewer+ reads tenant-wide (educator/
// admin surface), everyone else is locked to their own rows.
//
// Query params (all optional): case_id, session_id, user_id (reviewer+ only),
// from, to (ISO or date-only; date-only `to` is inclusive of that day),
// limit (default 1000, max 10000).
const MOMENTS_DEFAULT_LIMIT = 1000;
const MOMENTS_MAX_LIMIT = 10000;

// Shared enrichment pipeline behind /learning-events/moments AND
// /analytics/case-insights (one copy of the SQL + join — the two routes
// must serve identical moment rows). Fetches filtered learning_events,
// pulls the aggregate sensing windows for their sessions (scoped to the
// caller when not reviewer+), joins via joinMoments, and shapes the
// moment rows. Resolves to the moments array; rejects on DB error.
function fetchEnrichedMoments(req, limit) {
    // Which affect windows the caller may see: one policy for every Oyon
    // read (lib/oyonReadScope.js; audit 2026-10-26, F-03). Started now,
    // awaited where the windows are joined.
    const oyonScopeP = oyonReadScope(req);
    return new Promise((resolve, reject) => {
        const canReview = canReadAcrossUsers(req.user);

        // Reviewer+ may target any user; everyone else is pinned to self.
        const { where, params } = buildEventFilter({
            tenantId: tenantId(req),
            caseId: req.query.case_id,
            userId: canReview ? req.query.user_id : req.user.id,
            sessionId: req.query.session_id,
            startDate: req.query.from,
            endDate: req.query.to,
            alias: 'le.',
        });

        const eventsSql = `
            SELECT le.*,
                   COALESCE(s.case_id, le.case_id) AS case_id,
                   c.name as case_name,
                   u.username
            FROM learning_events le
            LEFT JOIN sessions s ON le.session_id = s.id
            LEFT JOIN cases c ON s.case_id = c.id
            LEFT JOIN users u ON le.user_id = u.id
            ${where}
            ORDER BY le.timestamp DESC
            LIMIT ?
        `;

        // Chat turns live in `interactions` AND, since ChatInterface started
        // calling EventLogger.messageSent/messageReceived, in learning_events
        // too. The `interactions` rows are therefore a FALLBACK for sessions
        // that predate the dual-write: for any session that already has a
        // SENT_MESSAGE / RECEIVED_MESSAGE learning event in this window, the
        // pseudo-rows below are dropped (per-session source election), or
        // every turn would be counted twice in the affect-per-action stats.
        // Pseudo-rows: verb SENT_MESSAGE (user) / RECEIVED_MESSAGE
        // (assistant) / SYSTEM_MESSAGE, object_type 'chat_message',
        // message_role/message_content filled, everything clinical null. Timestamps are normalised from
        // SQLite's `YYYY-MM-DD HH:MM:SS` UTC shape to ISO `…T…Z` so the
        // window join compares apples to apples (see server/sqliteTime.js).
        const CHAT_VERBS = { user: 'SENT_MESSAGE', assistant: 'RECEIVED_MESSAGE', system: 'SYSTEM_MESSAGE' };
        // from/to arrive as date-only or ISO; ISO needs the SQLite shape for
        // lexicographic comparison against interactions.timestamp ('T' > ' ').
        const sqlBound = (v) => (typeof v === 'string' && v.includes('T') && !Number.isNaN(Date.parse(v)))
            ? toSqliteUtc(Date.parse(v))
            : v;
        const chatClauses = ['i.tenant_id = ?', 'i.deleted_at IS NULL'];
        const chatParams = [tenantId(req)];
        if (req.query.case_id) { chatClauses.push('s.case_id = ?'); chatParams.push(req.query.case_id); }
        const chatUserId = canReview ? req.query.user_id : req.user.id;
        if (chatUserId) { chatClauses.push('s.user_id = ?'); chatParams.push(chatUserId); }
        if (req.query.session_id) { chatClauses.push('i.session_id = ?'); chatParams.push(req.query.session_id); }
        if (req.query.from) { chatClauses.push('i.timestamp >= ?'); chatParams.push(sqlBound(req.query.from)); }
        if (req.query.to) {
            if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.to)) {
                chatClauses.push(`i.timestamp < date(?, '+1 day')`);
                chatParams.push(req.query.to);
            } else {
                chatClauses.push('i.timestamp <= ?');
                chatParams.push(sqlBound(req.query.to));
            }
        }
        const chatSql = `
            SELECT i.id, i.timestamp, i.role, i.content,
                   i.session_id, s.user_id,
                   s.case_id AS case_id,
                   c.name AS case_name,
                   u.username
            FROM interactions i
            LEFT JOIN sessions s ON i.session_id = s.id
            LEFT JOIN cases c ON s.case_id = c.id
            LEFT JOIN users u ON s.user_id = u.id
            WHERE ${chatClauses.join(' AND ')}
            ORDER BY i.timestamp DESC
            LIMIT ?
        `;

        dbAdapter.all(eventsSql, [...params, limit], (err, eventRowsRaw) => {
            if (err) return reject(err);

            dbAdapter.all(chatSql, [...chatParams, limit], (chatErr, chatRowsRaw) => {
            if (chatErr) return reject(chatErr);

            const chatRows = (chatRowsRaw || []).map(row => ({
                id: row.id,
                source: 'chat',
                timestamp: sqliteTsToIso(row.timestamp),
                session_id: row.session_id,
                case_id: row.case_id,
                case_name: row.case_name,
                user_id: row.user_id,
                username: row.username,
                verb: CHAT_VERBS[row.role] || 'SYSTEM_MESSAGE',
                object_type: 'chat_message',
                object_name: null,
                component: 'chat',
                severity: null,
                category: 'COMMUNICATION',
                message_role: row.role,
                message_content: row.content,
                result: null,
                duration_ms: null,
                room: null,
                vital_hr: null, vital_spo2: null, vital_bp_sys: null, vital_bp_dia: null,
                vital_rr: null, vital_temp: null, vital_etco2: null, vital_rhythm: null,
            }));

            // One merged, newest-first stream capped at `limit` overall so a
            // chatty session can't starve the clinical events (both sources
            // were fetched newest-first with the same cap).
            const CHAT_EVENT_VERBS = new Set(['SENT_MESSAGE', 'RECEIVED_MESSAGE']);
            const sessionsWithChatEvents = new Set(
                (eventRowsRaw || [])
                    .filter((r) => CHAT_EVENT_VERBS.has(normalizeVerb(r.verb)) && (r.object_type === 'chat_message' || r.object_type == null))
                    .map((r) => r.session_id)
                    .filter((id) => id != null),
            );
            const electedChatRows = chatRows.filter((r) => !sessionsWithChatEvents.has(r.session_id));
            const eventRows = [...(eventRowsRaw || []).map(r => ({ ...r, source: 'event' })), ...electedChatRows]
                .sort((a, b) => (parseTimestampMs(b.timestamp) ?? 0) - (parseTimestampMs(a.timestamp) ?? 0))
                .slice(0, limit);

            const sessionIds = [...new Set(eventRows.map(e => e.session_id).filter(id => id != null))];

            const finish = (windows) => {
                // Per-session fallbacks harvested from the windows: attempt number
                // plus title/name snapshots that survive anonymisation. First
                // non-null value per session wins (they're constant per attempt).
                const perSession = new Map();
                for (const w of windows) {
                    const key = String(w.session_id);
                    const cur = perSession.get(key) || {};
                    perSession.set(key, {
                        attempt: cur.attempt ?? w.attempt_number ?? null,
                        case_title: cur.case_title ?? w.case_title_snapshot ?? null,
                        student_name: cur.student_name ?? w.student_name_snapshot ?? null,
                    });
                }

                const enriched = joinMoments(eventRows, windows);
                const moments = enriched.map(row => {
                    const snap = row.session_id != null
                        ? (perSession.get(String(row.session_id)) || {})
                        : {};
                    return {
                        id: row.id,
                        source: row.source ?? 'event',
                        timestamp: row.timestamp,
                        case_id: row.case_id,
                        case_title: row.case_name ?? snap.case_title ?? null,
                        session_id: row.session_id,
                        attempt: snap.attempt ?? null,
                        user_id: row.user_id,
                        student_name: row.username ?? snap.student_name ?? null,
                        room: row.room ?? null,
                        verb: row.verb,
                        object_type: row.object_type,
                        object_name: row.object_name,
                        component: row.component,
                        severity: row.severity,
                        category: row.category,
                        message_content: row.message_content,
                        message_role: row.message_role,
                        result: row.result,
                        duration_ms: row.duration_ms,
                        vital_hr: row.vital_hr,
                        vital_spo2: row.vital_spo2,
                        vital_bp_sys: row.vital_bp_sys,
                        vital_bp_dia: row.vital_bp_dia,
                        vital_rr: row.vital_rr,
                        vital_temp: row.vital_temp,
                        vital_etco2: row.vital_etco2,
                        vital_rhythm: row.vital_rhythm,
                        emotion: row.emotion,
                        valence: row.valence,
                        arousal: row.arousal,
                        focus: row.focus,
                        gaze_target: row.gaze_target,
                    };
                });
                resolve(moments);
            };

            if (sessionIds.length === 0) return finish([]);

            // Only the aggregate columns the join needs — raw gaze point streams
            // are never stored, and nothing beyond these fields leaves this route.
            oyonScopeP.then((oyon) => {
                // No Oyon view: the moments come back without affect fields.
                if (!oyon) return finish([]);
                const markers = sessionIds.map(() => '?').join(',');
                const windowsSql = `
                    SELECT session_id, window_start, window_end,
                           dominant_emotion, valence, arousal,
                           engagement_json, gaze_json,
                           attempt_number, case_title_snapshot, student_name_snapshot
                    FROM oyon_emotion_records
                    WHERE tenant_id = ? AND session_id IN (${markers})
                      AND ${oyon.sql}
                `;
                dbAdapter.all(windowsSql, [tenantId(req), ...sessionIds, ...oyon.params], (wErr, windows) => {
                    if (wErr) return reject(wErr);
                    finish(windows || []);
                });
            }, reject);
            });
        });
    });
}

router.get('/learning-events/moments', authenticateToken, async (req, res) => {
    const limitRaw = parseInt(req.query.limit, 10);
    const limit = Math.min(
        Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : MOMENTS_DEFAULT_LIMIT,
        MOMENTS_MAX_LIMIT
    );
    try {
        const moments = await fetchEnrichedMoments(req, limit);
        res.json(await withLearnerCaseLabels({ moments, total: moments.length }, req.user.role, tenantId(req), dbAdapter));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/chat-log/turns - Per-TURN gaze + emotion summary.
//
// PORTED from chatoyon-plus /api/chat-log/turns (src/lib/logs/rows.ts →
// turnRowsFrom): one row per USER message; its sensing is the lead-up —
// windows ending in (previousUserMsg, thisUserMsg]; the last turn also owns
// the trailing windows. Row shape matches chatoyon's TurnRow. The turn
// builder is the shared pure module src/components/analytics/turnRows.js.
// Auth mirrors /learning-events/moments: reviewer+ tenant-wide, others self.
// Params: session_id, user_id (reviewer+), case_id, from, to, limit.
router.get('/chat-log/turns', authenticateToken, (req, res) => {
    const canReview = canReadAcrossUsers(req.user);
    const limitRaw = parseInt(req.query.limit, 10);
    const limit = Math.min(Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : 500, 10000);
    const sqlBound = (v) => (typeof v === 'string' && v.includes('T') && !Number.isNaN(Date.parse(v)))
        ? toSqliteUtc(Date.parse(v))
        : v;

    const clauses = ['i.tenant_id = ?', 'i.deleted_at IS NULL'];
    const params = [tenantId(req)];
    const userId = canReview ? req.query.user_id : req.user.id;
    if (userId) { clauses.push('s.user_id = ?'); params.push(userId); }
    if (req.query.session_id) { clauses.push('i.session_id = ?'); params.push(req.query.session_id); }
    if (req.query.case_id) { clauses.push('s.case_id = ?'); params.push(req.query.case_id); }
    if (req.query.from) { clauses.push('i.timestamp >= ?'); params.push(sqlBound(req.query.from)); }
    if (req.query.to) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.to)) {
            clauses.push(`i.timestamp < date(?, '+1 day')`);
            params.push(req.query.to);
        } else {
            clauses.push('i.timestamp <= ?');
            params.push(sqlBound(req.query.to));
        }
    }

    const msgSql = `
        SELECT i.id, i.session_id, i.role, i.content, i.timestamp,
               u.username, c.name AS case_name
        FROM interactions i
        LEFT JOIN sessions s ON i.session_id = s.id
        LEFT JOIN cases c ON s.case_id = c.id
        LEFT JOIN users u ON s.user_id = u.id
        WHERE ${clauses.join(' AND ')}
        ORDER BY i.timestamp ASC
    `;

    dbAdapter.all(msgSql, params, (err, msgRows) => {
        if (err) return res.status(500).json({ error: err.message });

        const messages = (msgRows || []).map(r => ({ ...r, timestamp: sqliteTsToIso(r.timestamp) }));
        const sessionIds = [...new Set(messages.map(m => m.session_id).filter(id => id != null))];
        if (sessionIds.length === 0) return res.json({ events: [], total: 0 });

        // Aggregate sensing fields only — never raw gaze points — and only
        // the windows the Oyon read policy gives this caller (F-03).
        const sendTurns = async (winRows) => {
            const rows = turnRowsFrom(messages, winRows || []);
            res.json(await withLearnerCaseLabels({ events: rows.slice(0, limit), total: rows.length }, req.user.role, tenantId(req), dbAdapter));
        };
        oyonReadScope(req).then((oyon) => {
            if (!oyon) return sendTurns([]);
            const markers = sessionIds.map(() => '?').join(',');
            const winSql = `
                SELECT session_id, window_end, dominant_emotion, valence, arousal,
                       engagement_json, gaze_json
                FROM oyon_emotion_records
                WHERE tenant_id = ? AND session_id IN (${markers})
                  AND ${oyon.sql}
            `;
            dbAdapter.all(winSql, [tenantId(req), ...sessionIds, ...oyon.params], (wErr, winRows) => {
                if (wErr) return res.status(500).json({ error: wErr.message });
                sendTurns(winRows).catch((e) => res.status(500).json({ error: e.message }));
            });
        }, (e) => res.status(500).json({ error: e.message }));
    });
});

// GET /api/analytics/case-insights - Case Insights: critical-moment
// highlights + action–affect summaries.
//
// Returns { triggers, summary }:
//   triggers — the most recent (≤500) critical moments in scope: fired
//     scenario_events (is_triggered = 1, triggered_at set, session-linked)
//     and vitals alarm_events, each carrying `reaction` — the pre/post-30s
//     affect movement computed by triggerReaction() from that session's
//     AGGREGATE sensing windows (all-null sides when capture was off;
//     nothing is ever fabricated).
//   summary — actionAffectSummary() over the SAME enriched moment rows
//     /learning-events/moments serves (shared fetchEnrichedMoments
//     pipeline — one copy of the SQL + join).
//
// Query params (all optional): case_id, session_id, user_id (reviewer+
// only), from, to (date-only `to` is inclusive of that whole day, same
// convention as buildEventFilter).
//
// Auth mirrors /learning-events/moments: reviewer+ reads tenant-wide,
// everyone else is pinned to their own sessions (and their own windows).
const CASE_INSIGHTS_TRIGGER_LIMIT = 500;

router.get('/analytics/case-insights', authenticateToken, async (req, res) => {
    const canReview = canReadAcrossUsers(req.user);
    const tenant = tenantId(req);

    const allP = (sql, params) => new Promise((resolve, reject) => {
        dbAdapter.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows || []));
    });

    // Date filter over a trigger timestamp column, mirroring
    // buildEventFilter's from/to handling.
    const isDateOnly = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
    // String comparison, which is only sound because every stored instant is
    // the same shape — UTC ISO-8601, `Z`, milliseconds (RPS-1 §17, enforced by
    // migration 0050 and server/shared/time.js). Pass `sal.ts_utc` rather than
    // `sal.timestamp` for the audit log: that column keeps its original shape
    // because it is inside the tamper-evident hash.
    const dateFilter = (col) => {
        const clauses = [];
        const params = [];
        if (req.query.from) {
            clauses.push(`${col} >= ?`);
            params.push(req.query.from);
        }
        if (req.query.to) {
            clauses.push(isDateOnly(req.query.to) ? `${col} < date(?, '+1 day')` : `${col} <= ?`);
            params.push(req.query.to);
        }
        return { clauses, params };
    };

    // Caller scoping shared by both trigger sources (both join sessions s):
    // non-reviewers only see their own sessions; reviewers may narrow to one
    // user. Mirrors the moments pipeline's user pinning.
    const userScope = () => {
        if (!canReview) return { clauses: ['s.user_id = ?'], params: [req.user.id] };
        if (req.query.user_id) return { clauses: ['s.user_id = ?'], params: [req.query.user_id] };
        return { clauses: [], params: [] };
    };

    // Fired scenario events. case_id lives on the row itself; a session link
    // is required so a reaction can be computed against real windows.
    const fetchScenarioTriggers = () => {
        const dates = dateFilter('se.triggered_at');
        const scope = userScope();
        const clauses = [
            'se.tenant_id = ?', 'se.is_triggered = 1',
            'se.triggered_at IS NOT NULL', 'se.session_id IS NOT NULL',
            ...dates.clauses, ...scope.clauses,
        ];
        const params = [tenant, ...dates.params, ...scope.params];
        if (req.query.case_id) {
            clauses.push('se.case_id = ?');
            params.push(req.query.case_id);
        }
        if (req.query.session_id) {
            clauses.push('se.session_id = ?');
            params.push(req.query.session_id);
        }
        return allP(`
            SELECT se.session_id, se.case_id, se.event_type, se.event_name,
                   se.vital_changes, se.triggered_at,
                   c.name AS case_title, u.username AS student_name
            FROM scenario_events se
            LEFT JOIN sessions s ON se.session_id = s.id
            LEFT JOIN cases c ON se.case_id = c.id
            LEFT JOIN users u ON s.user_id = u.id
            WHERE ${clauses.join(' AND ')}
            ORDER BY se.triggered_at DESC
            LIMIT ?
        `, [...params, CASE_INSIGHTS_TRIGGER_LIMIT]);
    };

    // Vitals alarms. alarm_events has NO case_id/user_id columns — both come
    // through the sessions join, so the case filter targets s.case_id.
    const fetchAlarmTriggers = () => {
        const dates = dateFilter('ae.triggered_at');
        const scope = userScope();
        const clauses = [
            'ae.tenant_id = ?', 'ae.triggered_at IS NOT NULL', 'ae.session_id IS NOT NULL',
            ...dates.clauses, ...scope.clauses,
        ];
        const params = [tenant, ...dates.params, ...scope.params];
        if (req.query.case_id) {
            clauses.push('s.case_id = ?');
            params.push(req.query.case_id);
        }
        if (req.query.session_id) {
            clauses.push('ae.session_id = ?');
            params.push(req.query.session_id);
        }
        return allP(`
            SELECT ae.session_id, ae.vital_sign, ae.threshold_type,
                   ae.actual_value, ae.triggered_at,
                   s.case_id, c.name AS case_title, u.username AS student_name
            FROM alarm_events ae
            LEFT JOIN sessions s ON ae.session_id = s.id
            LEFT JOIN cases c ON s.case_id = c.id
            LEFT JOIN users u ON s.user_id = u.id
            WHERE ${clauses.join(' AND ')}
            ORDER BY ae.triggered_at DESC
            LIMIT ?
        `, [...params, CASE_INSIGHTS_TRIGGER_LIMIT]);
    };

    // Aggregate sensing windows for the trigger sessions — same column set
    // and caller scoping as the moments pipeline (the aggregate columns; the
    // per-sample rows in oyon_raw_streams are not read here).
    // Windows through the one Oyon read policy (lib/oyonReadScope.js, F-03).
    const fetchWindows = async (sessionIds) => {
        if (sessionIds.length === 0) return [];
        const oyon = await oyonReadScope(req);
        if (!oyon) return [];
        const markers = sessionIds.map(() => '?').join(',');
        return allP(`
            SELECT session_id, window_start, window_end,
                   dominant_emotion, valence, arousal,
                   engagement_json, gaze_json, student_name_snapshot
            FROM oyon_emotion_records
            WHERE tenant_id = ? AND session_id IN (${markers})
              AND ${oyon.sql}
        `, [tenant, ...sessionIds, ...oyon.params]);
    };

    const parseVitalChanges = (raw) => {
        if (raw == null || raw === '') return null;
        if (typeof raw === 'object') return raw;
        try {
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : null;
        } catch {
            return null;
        }
    };

    try {
        const [scenarioRows, alarmRows, moments] = await Promise.all([
            fetchScenarioTriggers(),
            fetchAlarmTriggers(),
            fetchEnrichedMoments(req, MOMENTS_MAX_LIMIT),
        ]);

        const sessionIds = [...new Set(
            [...scenarioRows, ...alarmRows].map(r => r.session_id).filter(id => id != null)
        )];
        const windows = await fetchWindows(sessionIds);

        // Name fallback that survives anonymisation, same idea as moments.
        const nameBySession = new Map();
        for (const w of windows) {
            const key = String(w.session_id);
            if (!nameBySession.has(key) && w.student_name_snapshot != null) {
                nameBySession.set(key, w.student_name_snapshot);
            }
        }
        const studentName = (row) =>
            row.student_name ?? nameBySession.get(String(row.session_id)) ?? null;

        const triggers = [
            ...scenarioRows.map(row => ({
                source: 'scenario',
                ts: row.triggered_at,
                case_id: row.case_id,
                case_title: row.case_title ?? null,
                session_id: row.session_id,
                student_name: studentName(row),
                event_name: row.event_name || row.event_type,
                vital_changes: parseVitalChanges(row.vital_changes),
                reaction: triggerReaction(windows, row.session_id, row.triggered_at),
            })),
            ...alarmRows.map(row => ({
                source: 'alarm',
                ts: row.triggered_at,
                case_id: row.case_id,
                case_title: row.case_title ?? null,
                session_id: row.session_id,
                student_name: studentName(row),
                event_name: [row.vital_sign, row.threshold_type].filter(Boolean).join(' ')
                    + (row.actual_value != null ? ` = ${row.actual_value}` : ''),
                vital_changes: null,
                reaction: triggerReaction(windows, row.session_id, row.triggered_at),
            })),
        ]
            // Numeric sort (newest first): triggered_at may be ISO or the
            // SQLite "YYYY-MM-DD HH:MM:SS" shape — parseTimestampMs handles
            // both, so mixed sources interleave correctly.
            .sort((a, b) => (parseTimestampMs(b.ts) ?? 0) - (parseTimestampMs(a.ts) ?? 0))
            .slice(0, CASE_INSIGHTS_TRIGGER_LIMIT);

        res.json(await withLearnerCaseLabels({ triggers, summary: actionAffectSummary(moments) }, req.user.role, tenantId(req), dbAdapter));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/learning-events/detailed/:sessionId - Get detailed events with lab workflow info
//
// Stage-8 audit: ownership check added. Pre-fix any authenticated user could
// dump another user's event log + lab orders + chat messages by passing
// their session ID. Same IDOR shape as the alarm-ack and orders-view fixes
// shipped in Stages 3 + pattern-sweep.
router.get('/learning-events/detailed/:sessionId', authenticateToken, async (req, res) => {
    const sessionId = req.params.sessionId;
    const canReview = canReadAcrossUsers(req.user);

    const session = await new Promise((resolve) => {
        dbAdapter.get('SELECT user_id FROM sessions WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL', [sessionId, tenantId(req)], (err, row) => {
            if (err) return resolve(null);
            resolve(row);
        });
    });
    if (!session) return res.status(404).json({ error: 'Session not found' });
    if (!canReview && session.user_id !== req.user.id) {
        return res.status(403).json({ error: 'Access denied' });
    }
    if (canReview && session.user_id !== req.user.id) {
        auditSuccess(req, {
            action: 'read_learning_events_cross_user',
            resourceType: 'session',
            resourceId: sessionId,
            oldValue: null,
            newValue: { target_user_id: session.user_id }
        });
    }

    // Get all learning events for this session with full details
    const eventsSql = `
        SELECT le.*,
               u.username,
               c.name as case_name
        FROM learning_events le
        LEFT JOIN users u ON le.user_id = u.id
        LEFT JOIN sessions s ON le.session_id = s.id
        LEFT JOIN cases c ON s.case_id = c.id AND c.tenant_id = le.tenant_id
        WHERE le.session_id = ? AND le.tenant_id = ?
        ORDER BY le.timestamp ASC
    `;

    // Get lab orders with timing info
    const labOrdersSql = `
        SELECT io.*, ci.test_name, ci.test_group,
               ROUND((julianday(io.available_at) - julianday(io.ordered_at)) * 24 * 60, 1) as wait_minutes,
               ROUND((julianday(io.viewed_at) - julianday(io.available_at)) * 24 * 60, 1) as view_delay_minutes
        FROM investigation_orders io
        LEFT JOIN case_investigations ci ON io.investigation_id = ci.id
        WHERE io.session_id = ? AND io.tenant_id = ?
        ORDER BY io.ordered_at ASC
    `;

    // Get chat messages
    const chatSql = `
        SELECT * FROM interactions
        WHERE session_id = ? AND tenant_id = ?
        ORDER BY timestamp ASC
    `;

    dbAdapter.all(eventsSql, [sessionId, tenantId(req)], (err, events) => {
        if (err) return res.status(500).json({ error: err.message });

        dbAdapter.all(labOrdersSql, [sessionId, tenantId(req)], (err, labOrders) => {
            if (err) return res.status(500).json({ error: err.message });

            dbAdapter.all(chatSql, [sessionId, tenantId(req)], async (err, chatMessages) => {
                if (err) return res.status(500).json({ error: err.message });

                // Parse JSON fields in events
                const parsedEvents = events.map(row => ({
                    ...row,
                    context: row.context ? JSON.parse(row.context) : null
                }));

                // Learners get the case code, never the authoring title (F-21).
                res.json(await withLearnerCaseLabels({
                    events: parsedEvents,
                    labOrders,
                    chatMessages,
                    summary: {
                        totalEvents: parsedEvents.length,
                        totalLabsOrdered: labOrders.length,
                        totalMessages: chatMessages.length,
                        labsViewed: labOrders.filter(l => l.viewed_at).length,
                        avgLabWaitTime: labOrders.length > 0
                            ? (labOrders.reduce((sum, l) => sum + (l.wait_minutes || 0), 0) / labOrders.length).toFixed(1)
                            : 0
                    }
                }, req.user.role, tenantId(req), dbAdapter));
            });
        });
    });
});

// GET /api/export/learning-events - Cohort xAPI CSV export (Phase 5 of PLAN_LOGGING.md)
//
// One row per learning_events record with the trinity (session_id, user_id,
// case_id) plus xAPI columns and joined username/case_name. Tenant-scoped.
// Non-admin callers see only their own rows; admins see tenant-wide.
//
// Filters (all optional): from, to (ISO date), user_id, case_id, session_id, verb.
//
// Row-cap policy (Codex round-2):
//   - Soft cap 50,000. Default request returns 413 if matched count > 50k.
//   - Hard ceiling 200,000 (admin override via ?confirm_large=1).
//   - Beyond 200k → 413 even with confirm_large; ask researcher to script
//     directly against SQLite or use date-range slicing.
const LEARNING_EVENTS_SOFT_CAP = 50_000;
const LEARNING_EVENTS_HARD_CAP = 200_000;

function csvEscape(value) {
    if (value === null || value === undefined) return '';
    let s = typeof value === 'string' ? value : String(value);
    // Spreadsheet-injection guard (Codex round-3): cells starting with =,
    // +, -, @, or tab/CR are interpreted as formulas by Excel/Calc/Numbers.
    // Prefix a single quote to neutralise. We then still apply RFC 4180.
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
}

router.get('/export/learning-events', authenticateToken, (req, res) => {
    const tenant_id = tenantId(req);
    // Aligned with /api/learning-events/all: reviewer+ can read across
    // users; non-reviewers see only their own rows. The "admin-only"
    // confirm_large override is a stricter cap, not the read scope.
    const canCross = canReadAcrossUsers(req.user);
    const isAdmin = hasRoleAtLeast(req.user, ROLE_RANKS.admin);
    const confirmLarge = req.query.confirm_large === '1';

    // Build WHERE
    const filters = ['le.tenant_id = ?'];
    const params = [tenant_id];

    if (!canCross) {
        filters.push('le.user_id = ?');
        params.push(req.user.id);
    }
    if (req.query.from) { filters.push('le.timestamp >= ?'); params.push(req.query.from); }
    if (req.query.to)   { filters.push('le.timestamp < date(?, "+1 day")'); params.push(req.query.to); }
    if (req.query.user_id)    { filters.push('le.user_id = ?');    params.push(req.query.user_id); }
    if (req.query.case_id)    { filters.push('le.case_id = ?');    params.push(req.query.case_id); }
    if (req.query.session_id) { filters.push('le.session_id = ?'); params.push(req.query.session_id); }
    if (req.query.verb)       { filters.push('le.verb = ?');       params.push(req.query.verb); }

    const whereClause = filters.join(' AND ');

    // Pre-flight: count rows so we can refuse oversize requests deterministically.
    const countSql = `SELECT COUNT(*) AS n FROM learning_events le WHERE ${whereClause}`;
    dbAdapter.get(countSql, params, (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        const count = row?.n || 0;

        if (count > LEARNING_EVENTS_HARD_CAP) {
            return res.status(413).json({
                error: 'export too large',
                count,
                hint: 'Narrow with ?from / ?to / ?user_id / ?case_id, or query the database directly.',
            });
        }
        if (count > LEARNING_EVENTS_SOFT_CAP && !(isAdmin && confirmLarge)) {
            return res.status(413).json({
                error: 'export exceeds soft cap',
                count,
                soft_cap: LEARNING_EVENTS_SOFT_CAP,
                hint: isAdmin
                    ? 'Add ?confirm_large=1 to override (admin only) or narrow filters.'
                    : 'Narrow filters with ?from / ?to / ?user_id / ?case_id.',
            });
        }

        // Stream rows in chunks. Joined columns make the CSV self-contained.
        // Tenant predicates on JOINs (Codex round-3 finding 4): if a
        // bug ever wrote a learning_events row pointing at a user/case in
        // another tenant, the LEFT JOIN without these predicates would
        // disclose the foreign tenant's name in the export. Belt-and-
        // braces — the WHERE le.tenant_id filter already scopes le, but
        // the joins should be scoped too.
        const dataSql = `
            SELECT
                le.timestamp, le.user_id, u.username, le.case_id, c.name AS case_name, c.case_code,
                le.session_id, le.verb, le.object_type, le.object_id, le.object_name,
                le.component, le.parent_component, le.result, le.duration_ms,
                le.message_role, le.message_content, le.severity, le.category, le.context,
                le.room, le.client_time, le.plugin_id, le.plugin_version,
                le.vital_hr, le.vital_spo2, le.vital_bp_sys, le.vital_bp_dia,
                le.vital_rr, le.vital_temp, le.vital_etco2, le.vital_rhythm
            FROM learning_events le
            LEFT JOIN users u ON le.user_id = u.id AND u.tenant_id = le.tenant_id
            LEFT JOIN cases c ON le.case_id = c.id AND c.tenant_id = le.tenant_id
            WHERE ${whereClause}
            ORDER BY le.timestamp ASC
        `;

        const filename = `learning-events_${new Date().toISOString().slice(0, 10)}.csv`;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

        // Columns are only ever APPENDED: a stored spreadsheet template keyed
        // on position must keep working. `verb` stays the string the client
        // emitted; `verb_canonical` is how the registry reads it today.
        const headers = [
            'timestamp', 'user_id', 'username', 'case_id', 'case_name', 'session_id',
            'verb', 'object_type', 'object_id', 'object_name',
            'component', 'parent_component', 'result', 'duration_ms',
            'message_role', 'message_content', 'severity', 'category', 'context_json',
            'verb_canonical',
            'room', 'client_time', 'plugin_id', 'plugin_version',
            'vital_hr', 'vital_spo2', 'vital_bp_sys', 'vital_bp_dia', 'vital_rr', 'vital_temp', 'vital_etco2', 'vital_rhythm',
        ];
        res.write(headers.join(',') + '\n');

        // Memory bound: row count is already gated by the cap above
        // (50k soft / 200k hard), so loading via `all` is safe. Once a
        // streaming cursor lands in dbAdapter we can swap to `each`.
        dbAdapter.all(dataSql, params, (err2, rows) => {
            if (err2) {
                // Headers already sent; close cleanly.
                res.end();
                logger('analytics-routes').warn('learning-events export query failed', {
                    error: err2.message, expected: count,
                });
                return;
            }
            // A learner exporting their own events gets the case code in the
            // case_name column, never the authoring title.
            const wholeCase = readsWholeCase(req.user.role);
            for (const r of rows) { // a CSV line per row, written as it is built
                const cells = [
                    r.timestamp, r.user_id, r.username, r.case_id, wholeCase ? r.case_name : (r.case_code ?? `Case ${r.case_id}`), r.session_id,
                    r.verb, r.object_type, r.object_id, r.object_name,
                    r.component, r.parent_component, r.result, r.duration_ms,
                    r.message_role, r.message_content, r.severity, r.category, r.context,
                    normalizeVerb(r.verb),
                    r.room, r.client_time, r.plugin_id, r.plugin_version,
                    r.vital_hr, r.vital_spo2, r.vital_bp_sys, r.vital_bp_dia, r.vital_rr, r.vital_temp, r.vital_etco2, r.vital_rhythm,
                ].map(csvEscape);
                res.write(cells.join(',') + '\n');
            }
            res.end();
        });
    });
});

// --- CHAT LOG (every chat-related event, admin only) ---
//
// One feed for everything that touches the conversation: raw chat rows,
// SENT/RECEIVED/COPIED/EDITED/STT/TTS verbs, every LLM API call (with
// prompt/response/tokens/latency), TTS playbacks, and student emotion
// samples. Rows are normalised to:
//   { ts, user_id, username, case_id, case_name, session_id, source,
//     role, content, tokens_in, tokens_out, latency_ms, model, extra }
router.get('/chat-log/feed', authenticateToken, requireAdmin, (req, res) => {
    const tenant = tenantId(req);
    // clampLimit: `limit=-1` used to pass Math.min and mean "no limit" (L8-10).
    const limit = clampLimit(req.query.limit, 100, 10000);
    const sessionId = req.query.session_id || null;

    const dateFrom = req.query.from || null;
    const dateTo = req.query.to || null;
    // String comparison, which is only sound because every stored instant is
    // the same shape — UTC ISO-8601, `Z`, milliseconds (RPS-1 §17, enforced by
    // migration 0050 and server/shared/time.js). Pass `sal.ts_utc` rather than
    // `sal.timestamp` for the audit log: that column keeps its original shape
    // because it is inside the tamper-evident hash.
    const dateFilter = (col) => {
        const parts = []; const params = [];
        if (dateFrom) { parts.push(`${col} >= ?`); params.push(dateFrom); }
        if (dateTo)   { parts.push(`${col} < date(?, '+1 day')`); params.push(dateTo); }
        return { clause: parts.length ? ' AND ' + parts.join(' AND ') : '', params };
    };
    const sessionWhere = (col) => sessionId ? ` AND ${col} = ?` : '';
    const sessionParam = () => sessionId ? [sessionId] : [];

    const tableExists = (name) => new Promise((resolve) => {
        dbAdapter.get(
            `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`,
            [name], (err, row) => resolve(err ? false : !!row)
        );
    });
    // Resolve [] on error so one broken source can't 500 the whole feed —
    // but LOG it: a silent [] is how the emotion feed vanished for months.
    // Regression lock context: bug report 2.9.15 #19.
    const allP = (sql, params) => new Promise((resolve) => {
        dbAdapter.all(sql, params, (err, rows) => {
            if (err) feedLog.warn('log feed subquery failed', { error: err.message });
            resolve(err ? [] : (rows || []));
        });
    });

    const queries = [];

    // 1. interactions → raw chat (full content, untruncated).
    queries.push(async () => {
        if (!await tableExists('interactions')) return [];
        const f = dateFilter('i.timestamp');
        return allP(`
            SELECT i.timestamp AS ts,
                   s.user_id, u.username,
                   s.case_id, c.name AS case_name,
                   i.session_id,
                   'interaction' AS source,
                   i.role AS role,
                   i.content AS content,
                   NULL AS tokens_in, NULL AS tokens_out,
                   NULL AS latency_ms, NULL AS model,
                   NULL AS extra
            FROM interactions i
            LEFT JOIN sessions s ON i.session_id = s.id
            LEFT JOIN users u ON s.user_id = u.id
            LEFT JOIN cases c ON s.case_id = c.id
            WHERE i.tenant_id = ? ${f.clause} ${sessionWhere('i.session_id')}
            ORDER BY i.timestamp DESC LIMIT ?
        `, [tenant, ...f.params, ...sessionParam(), limit]);
    });

    // 2. learning_events for everything chat/voice/affect/audio related.
    // Catches COMMUNICATION category plus stragglers (STT_ERROR is in ERROR
    // category) and voice/audio object_types.
    queries.push(async () => {
        const f = dateFilter('le.timestamp');
        return allP(`
            SELECT le.timestamp AS ts,
                   le.user_id, u.username,
                   le.case_id, c.name AS case_name,
                   le.session_id,
                   'event' AS source,
                   COALESCE(le.message_role, le.verb) AS role,
                   COALESCE(le.message_content, le.object_name, le.result, le.verb) AS content,
                   NULL AS tokens_in, NULL AS tokens_out,
                   le.duration_ms AS latency_ms,
                   le.component AS model,
                   le.verb AS extra
            FROM learning_events le
            LEFT JOIN users u ON le.user_id = u.id
            LEFT JOIN cases c ON le.case_id = c.id
            WHERE le.tenant_id = ?
              AND (
                  le.category = 'COMMUNICATION'
                  OR le.verb IN (${COMMUNICATION_VERB_MARKERS})
                  OR le.object_type IN ('voice', 'audio', 'message', 'chat', 'speech', 'agent_message')
              )
              ${f.clause} ${sessionWhere('le.session_id')}
            ORDER BY le.timestamp DESC LIMIT ?
        `, [tenant, ...COMMUNICATION_VERBS, ...f.params, ...sessionParam(), limit]);
    });

    // 2b. agent_conversations → multi-agent chat threads (consultant, lab,
    // pharmacy, etc.). Each agent_type has its own role + content stream.
    queries.push(async () => {
        if (!await tableExists('agent_conversations')) return [];
        const f = dateFilter('ac.created_at');
        return allP(`
            SELECT ac.created_at AS ts,
                   s.user_id, u.username,
                   s.case_id, c.name AS case_name,
                   ac.session_id,
                   'agent' AS source,
                   ac.role AS role,
                   ac.content AS content,
                   NULL AS tokens_in, NULL AS tokens_out,
                   NULL AS latency_ms,
                   ac.agent_type AS model,
                   ac.agent_type AS extra
            FROM agent_conversations ac
            LEFT JOIN sessions s ON ac.session_id = s.id
            LEFT JOIN users u ON s.user_id = u.id
            LEFT JOIN cases c ON s.case_id = c.id
            WHERE ac.tenant_id = ? ${f.clause} ${sessionWhere('ac.session_id')}
            ORDER BY ac.created_at DESC LIMIT ?
        `, [tenant, ...f.params, ...sessionParam(), limit]);
    });

    // 2c. team_communications_log → end-of-handoff summaries from each
    // agent type. Per-session "what was discussed" key points.
    queries.push(async () => {
        if (!await tableExists('team_communications_log')) return [];
        const f = dateFilter('tcl.created_at');
        return allP(`
            SELECT tcl.created_at AS ts,
                   s.user_id, u.username,
                   s.case_id, c.name AS case_name,
                   tcl.session_id,
                   'team' AS source,
                   'summary' AS role,
                   tcl.key_points AS content,
                   NULL AS tokens_in, NULL AS tokens_out,
                   NULL AS latency_ms,
                   tcl.agent_type AS model,
                   tcl.agent_type AS extra
            FROM team_communications_log tcl
            LEFT JOIN sessions s ON tcl.session_id = s.id
            LEFT JOIN users u ON s.user_id = u.id
            LEFT JOIN cases c ON s.case_id = c.id
            WHERE tcl.tenant_id = ? ${f.clause} ${sessionWhere('tcl.session_id')}
            ORDER BY tcl.created_at DESC LIMIT ?
        `, [tenant, ...f.params, ...sessionParam(), limit]);
    });

    // 3. llm_request_log → every LLM API call with prompt/response/tokens.
    queries.push(async () => {
        if (!await tableExists('llm_request_log')) return [];
        // Schema varies — discover columns once and adapt.
        const cols = await new Promise((resolve) => {
            dbAdapter.all(`PRAGMA table_info("llm_request_log")`, [], (err, rows) =>
                resolve(err ? [] : (rows || []).map(r => r.name)));
        });
        const has = (n) => cols.includes(n);
        const inTok  = has('prompt_tokens')     ? 'lrl.prompt_tokens'     : has('input_tokens')  ? 'lrl.input_tokens'  : 'NULL';
        const outTok = has('completion_tokens') ? 'lrl.completion_tokens' : has('output_tokens') ? 'lrl.output_tokens' : 'NULL';
        const latency= has('latency_ms')        ? 'lrl.latency_ms'        : has('duration_ms')   ? 'lrl.duration_ms'   : 'NULL';
        const sessCol= has('session_id') ? 'lrl.session_id' : 'NULL';
        const f = dateFilter('lrl.request_timestamp');
        return allP(`
            SELECT lrl.request_timestamp AS ts,
                   lrl.user_id, u.username,
                   NULL AS case_id, NULL AS case_name,
                   ${sessCol} AS session_id,
                   'llm' AS source,
                   COALESCE(lrl.status, 'request') AS role,
                   COALESCE(lrl.error_message, lrl.model) AS content,
                   ${inTok} AS tokens_in, ${outTok} AS tokens_out,
                   ${latency} AS latency_ms,
                   lrl.model AS model,
                   lrl.status AS extra
            FROM llm_request_log lrl
            LEFT JOIN users u ON lrl.user_id = u.id
            WHERE lrl.tenant_id = ? ${f.clause}
                  ${sessionId && has('session_id') ? `AND lrl.session_id = ?` : ''}
            ORDER BY lrl.request_timestamp DESC LIMIT ?
        `, [tenant, ...f.params, ...(sessionId && has('session_id') ? [sessionId] : []), limit]);
    });

    // 4. tts_usage → daily usage by provider (no per-playback voice field).
    queries.push(async () => {
        if (!await tableExists('tts_usage')) return [];
        const f = dateFilter('tu.created_at');
        return allP(`
            SELECT tu.created_at AS ts,
                   tu.user_id, u.username,
                   NULL AS case_id, NULL AS case_name,
                   NULL AS session_id,
                   'tts' AS source,
                   tu.provider AS role,
                   tu.provider AS content,
                   NULL AS tokens_in, NULL AS tokens_out,
                   NULL AS latency_ms,
                   tu.provider AS model,
                   NULL AS extra
            FROM tts_usage tu
            LEFT JOIN users u ON tu.user_id = u.id
            WHERE tu.tenant_id = ? ${f.clause}
            ORDER BY tu.created_at DESC LIMIT ?
        `, [tenant, ...f.params, limit]);
    });

    // 5b. oyon_emotion_records → camera-based facial emotion samples.
    queries.push(async () => {
        if (!await tableExists('oyon_emotion_records')) return [];
        // Admin route, admin policy: the tenant's admin view switch and the
        // row's admin_can_view (F-03).
        const oyon = await oyonReadScope(req, { alias: 'oer', staffOnly: true });
        if (!oyon) return [];
        const f = dateFilter('oer.window_start');
        return allP(`
            SELECT oer.window_start AS ts,
                   oer.user_id, oer.student_name_snapshot AS username,
                   oer.case_id, oer.case_title_snapshot AS case_name,
                   oer.session_id,
                   'oyon' AS source,
                   'face' AS role,
                   COALESCE(oer.dominant_emotion, 'unknown') AS content,
                   NULL AS tokens_in, NULL AS tokens_out,
                   NULL AS latency_ms,
                   'face-cam' AS model,
                   oer.dominant_emotion AS extra
            FROM oyon_emotion_records oer
            WHERE oer.tenant_id = ? ${f.clause}
                  ${sessionId ? 'AND oer.session_id = ?' : ''}
                  AND ${oyon.sql}
            ORDER BY oer.window_start DESC LIMIT ?
        `, [String(tenant), ...f.params, ...(sessionId ? [String(sessionId)] : []), ...oyon.params, limit]);
    });

    // 5. emotion_logs → student emotion samples (self-report).
    queries.push(async () => {
        if (!await tableExists('emotion_logs')) return [];
        const f = dateFilter('el.timestamp');
        return allP(`
            SELECT el.timestamp AS ts,
                   s.user_id, u.username,
                   s.case_id, c.name AS case_name,
                   el.session_id,
                   'emotion' AS source,
                   'student' AS role,
                   el.emotion AS content,
                   NULL AS tokens_in, NULL AS tokens_out,
                   NULL AS latency_ms, NULL AS model,
                   NULL AS extra
            FROM emotion_logs el
            LEFT JOIN sessions s ON el.session_id = s.id
            LEFT JOIN users u ON s.user_id = u.id
            LEFT JOIN cases c ON s.case_id = c.id
            WHERE el.tenant_id = ? ${f.clause} ${sessionWhere('el.session_id')}
            ORDER BY el.timestamp DESC LIMIT ?
        `, [tenant, ...f.params, ...sessionParam(), limit]);
    });

    Promise.all(queries.map(q => q())).then(async (results) => {
        const flat = results.flat();
        // Sort on parsed time, not on the string. Every source now emits the
        // contract shape so a string sort would agree — but this is the one
        // place fourteen tables meet, and it should not silently mis-order the
        // day a fifteenth arrives carrying something else.
        const events = await enrichRowsWithCourses(flat
            .sort((a, b) => (timeMs(b.ts) ?? -Infinity) - (timeMs(a.ts) ?? -Infinity))
            .slice(0, limit), tenant);
        const sources = {};
        for (const r of flat) sources[r.source] = (sources[r.source] || 0) + 1;
        res.json({ events, sources });
    }).catch((e) => res.status(500).json({ error: e.message }));
});

// --- SYSTEM LOG per-source CSV export (admin only) ---
//
// One source → one CSV download, streamed page-by-page from SQLite so a
// 2M-row table doesn't blow the server. Not built client-side — the user
// clicks a chip's download button and the browser saves the file as it
// arrives. Optional ?from / ?to for date filtering.
//
// Each entry below pins (table, dateColumn, columns to export, tenant
// scoping). The :source param is matched against this map; anything not
// listed returns 404.
const EXPORT_SOURCES = {
    auth: {
        table: 'login_logs',
        dateCol: 'timestamp',
        tenant: true,
    },
    admin: {
        table: 'system_audit_log',
        dateCol: 'timestamp',
        tenant: true,
    },
    config: {
        table: 'settings_logs',
        dateCol: 'timestamp',
        tenant: true,
    },
    learning: {
        table: 'learning_events',
        dateCol: 'timestamp',
        tenant: true,
    },
    rejected: {
        table: 'learning_events_rejected',
        dateCol: 'received_at',
        tenant: true,
    },
    chat: {
        table: 'interactions',
        dateCol: 'timestamp',
        tenant: true,
    },
    alarm: {
        table: 'alarm_events',
        dateCol: 'triggered_at',
        tenant: true,
    },
    llm: {
        table: 'llm_request_log',
        dateCol: 'request_timestamp',
        tenant: true,
    },
    tts: {
        table: 'tts_usage',
        dateCol: 'created_at',
        tenant: true,
    },
    emotion: {
        table: 'emotion_logs',
        dateCol: 'timestamp',
        tenant: true,
    },
    oyon: {
        table: 'oyon_emotion_records',
        dateCol: 'window_start',
        tenant: true,
    },
    vitals: {
        table: 'session_vitals',
        dateCol: 'timestamp',
        tenant: true,
    },
    scenario: {
        table: 'scenario_events',
        dateCol: 'triggered_at',
        tenant: true,
    },
    client: {
        table: 'client_logs',
        dateCol: 'ts',
        tenant: true,
    },
};

function csvCellEscape(value) {
    if (value === null || value === undefined) return '';
    let s = typeof value === 'string' ? value : String(value);
    // Spreadsheet-injection guard.
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
}

router.get('/export/system-log/:source', authenticateToken, requireAdmin, async (req, res) => {
    const source = String(req.params.source || '').toLowerCase();
    const cfg = EXPORT_SOURCES[source];
    if (!cfg) return res.status(404).json({ error: `Unknown source: ${source}` });

    // Verify the table actually exists on this database. Older schemas may
    // not have every optional table.
    const exists = await new Promise((resolve) => {
        dbAdapter.get(
            `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`,
            [cfg.table], (err, row) => resolve(err ? false : !!row)
        );
    });
    if (!exists) return res.status(404).json({ error: `Table not in this DB: ${cfg.table}` });

    // Discover columns dynamically — schema varies across migrations.
    const tableCols = await new Promise((resolve, reject) => {
        dbAdapter.all(`PRAGMA table_info("${cfg.table}")`, [], (err, rows) => {
            err ? reject(err) : resolve((rows || []).map(r => r.name));
        });
    });
    // The same response redaction policy as the table view below: a hash,
    // token or secret column is never written to the file, PII stays (this
    // is the admin's own tenant's log). Audit 2026-10-26, L7-18.
    const classification = { pii: 'allow', internal: 'allow' };
    const cols = Object.keys(redactRow(Object.fromEntries(tableCols.map((c) => [c, 'x'])), classification));

    // Build the WHERE clause.
    const where = [];
    const params = [];
    if (cfg.tenant && tableCols.includes('tenant_id')) {
        where.push('tenant_id = ?');
        params.push(tenantId(req));
    }
    // Oyon rows follow the Oyon read policy: the tenant's admin view switch
    // and each row's admin_can_view (F-03).
    if (cfg.table.startsWith('oyon_')) {
        const oyon = await oyonReadScope(req, { staffOnly: true });
        if (!oyon) return res.status(403).json({ error: 'Oyon view disabled for this role', code: 'oyon_view_disabled' });
        where.push(oyon.sql);
        params.push(...oyon.params);
    }
    if (req.query.from) {
        where.push(`"${cfg.dateCol}" >= ?`);
        params.push(req.query.from);
    }
    if (req.query.to) {
        where.push(`"${cfg.dateCol}" < date(?, '+1 day')`);
        params.push(req.query.to);
    }
    const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';

    // Stream-friendly headers.
    const filename = `${source}_${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.write(cols.join(',') + '\n');

    // Page through SQLite so we never hold the whole result set in memory.
    // 5,000 rows per page is a reasonable trade-off between query overhead
    // and memory peak (~1 MB per page at typical row sizes).
    const PAGE = 5000;
    let offset = 0;
    let total = 0;

    try {
        while (true) {
            const sql = `SELECT * FROM "${cfg.table}" ${whereClause} ORDER BY "${cfg.dateCol}" ASC LIMIT ? OFFSET ?`;
            const rows = await new Promise((resolve, reject) => {
                dbAdapter.all(sql, [...params, PAGE, offset], (err, r) => err ? reject(err) : resolve(r || []));
            });
            if (rows.length === 0) break;
            for (const r of redactRows(rows, classification)) {
                res.write(cols.map(c => csvCellEscape(r[c])).join(',') + '\n');
            }
            total += rows.length;
            if (rows.length < PAGE) break;
            offset += PAGE;
            // Yield to the event loop between pages so the server stays
            // responsive to other requests during a multi-million-row export.
            await new Promise(r => setImmediate(r));
        }
        res.end();
        logger('analytics-routes').info('system-log export complete', {
            source, table: cfg.table, rows: total,
        });
        // A bulk export of log rows (login IPs, transcripts, the audit log) is
        // itself an audited act.
        auditSuccess(req, {
            action: 'EXPORT_SYSTEM_LOG',
            resourceType: 'system_log',
            resourceId: source,
            metadata: { table: cfg.table, rows: total, from: req.query.from || null, to: req.query.to || null },
        });
    } catch (err) {
        // Headers already sent; we can't switch to a JSON error. Log and
        // close cleanly so the partial CSV is what the client gets.
        logger('analytics-routes').warn('system-log export errored mid-stream', {
            source, error: err.message, written: total,
        });
        res.end();
    }
});

// --- SYSTEM LOG (firehose, admin only) ---
//
// Every timestamped event in the database, unioned and sorted. Coughs and
// birds included. Rows are normalised to one shape:
//   { ts, user_id, username, component, event, description,
//     origin, ip, ref_type, ref_id, status }
router.get('/system-log/feed', authenticateToken, requireAdmin, (req, res) => {
    const tenant = tenantId(req);
    const limit = clampLimit(req.query.limit, 1000, 10000);
    // Per-source cap defaults to the total cap so we never artificially
    // drop a recent row from one source to make room for an older row
    // from another. Override with ?per_source=N if you want the old
    // "fair representation across sources" behaviour.
    const perSource = clampLimit(req.query.per_source, limit, limit);
    const dateFrom = req.query.from || null;
    const dateTo = req.query.to || null;

    // String comparison, which is only sound because every stored instant is
    // the same shape — UTC ISO-8601, `Z`, milliseconds (RPS-1 §17, enforced by
    // migration 0050 and server/shared/time.js). Pass `sal.ts_utc` rather than
    // `sal.timestamp` for the audit log: that column keeps its original shape
    // because it is inside the tamper-evident hash.
    const dateFilter = (col) => {
        const parts = [];
        const params = [];
        if (dateFrom) { parts.push(`${col} >= ?`); params.push(dateFrom); }
        if (dateTo)   { parts.push(`${col} < date(?, '+1 day')`); params.push(dateTo); }
        return { clause: parts.length ? ' AND ' + parts.join(' AND ') : '', params };
    };

    // Helper: probes sqlite_master so the feed degrades gracefully when a
    // table doesn't exist on this tenant's schema (older DB, etc.).
    const tableExists = (name) => new Promise((resolve) => {
        dbAdapter.get(
            `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`,
            [name], (err, row) => resolve(err ? false : !!row)
        );
    });

    // Resolve [] on error so one broken source can't 500 the whole feed —
    // but LOG it: a silent [] is how the emotion feed vanished for months.
    // Regression lock context: bug report 2.9.15 #19.
    const allP = (sql, params) => new Promise((resolve) => {
        dbAdapter.all(sql, params, (err, rows) => {
            if (err) feedLog.warn('log feed subquery failed', { error: err.message });
            resolve(err ? [] : (rows || []));
        });
    });

    // ---- Every source. Each emits the canonical row shape. -----------
    // Per-source LIMIT is enforced at the SQL level so a giant table can't
    // starve sibling sources; the merged feed is sorted client-side and
    // capped at `limit`.

    const queries = [];

    // 1. system_audit_log → 'admin'
    queries.push(async () => {
        const f = dateFilter('sal.ts_utc');
        return allP(`
            SELECT sal.timestamp AS ts, sal.user_id, sal.username,
                   'admin' AS component, sal.action AS event,
                   COALESCE(sal.resource_name,
                       CASE WHEN sal.resource_type IS NOT NULL
                            THEN sal.resource_type || ' #' || sal.resource_id
                            ELSE sal.action END) AS description,
                   'web' AS origin, sal.ip_address AS ip,
                   sal.resource_type AS ref_type, sal.resource_id AS ref_id,
                   sal.status AS status
            FROM system_audit_log sal
            WHERE sal.tenant_id = ? ${f.clause}
            ORDER BY sal.ts_utc DESC LIMIT ?
        `, [tenant, ...f.params, perSource]);
    });

    // 2. ALL learning_events → 'learning' (verb tells you what)
    queries.push(async () => {
        const f = dateFilter('le.timestamp');
        return allP(`
            SELECT le.timestamp AS ts, le.user_id, u.username,
                   'learning' AS component, le.verb AS event,
                   COALESCE(le.object_name,
                            le.message_content,
                            le.result,
                            le.verb) AS description,
                   'web' AS origin,
                   json_extract(le.context, '$.ip') AS ip,
                   le.object_type AS ref_type,
                   le.object_id AS ref_id,
                   le.severity AS status
            FROM learning_events le
            LEFT JOIN users u ON le.user_id = u.id
            WHERE le.tenant_id = ? ${f.clause}
            ORDER BY le.timestamp DESC LIMIT ?
        `, [tenant, ...f.params, perSource]);
    });

    // 3. ALL client_logs → 'client' (every level, not just error/warn)
    queries.push(async () => {
        const f = dateFilter('cl.ts');
        return allP(`
            SELECT cl.ts AS ts, cl.user_id, u.username,
                   'client' AS component, cl.level AS event,
                   cl.msg AS description,
                   'web' AS origin, NULL AS ip,
                   cl.component AS ref_type, NULL AS ref_id,
                   cl.level AS status
            FROM client_logs cl
            LEFT JOIN users u ON cl.user_id = u.id
            WHERE cl.tenant_id = ? ${f.clause}
            ORDER BY cl.ts DESC LIMIT ?
        `, [tenant, ...f.params, perSource]);
    });

    // 4. login_logs → 'auth' (raw, before the dual-write into learning_events)
    queries.push(async () => {
        const f = dateFilter('ll.timestamp');
        return allP(`
            SELECT ll.timestamp AS ts, ll.user_id, ll.username,
                   'auth' AS component, ll.action AS event,
                   ll.username || ' ' || ll.action AS description,
                   'web' AS origin, ll.ip_address AS ip,
                   NULL AS ref_type, NULL AS ref_id,
                   CASE WHEN ll.action = 'failed_login' THEN 'failure' ELSE 'success' END AS status
            FROM login_logs ll
            WHERE ll.tenant_id = ? ${f.clause}
            ORDER BY ll.timestamp DESC LIMIT ?
        `, [tenant, ...f.params, perSource]);
    });

    // 5. settings_logs → 'config' (raw)
    queries.push(async () => {
        const f = dateFilter('sl.timestamp');
        return allP(`
            SELECT sl.timestamp AS ts, sl.user_id, u.username,
                   'config' AS component, sl.setting_type AS event,
                   COALESCE(sl.setting_name, sl.setting_type) ||
                   COALESCE(': ' || sl.old_value || ' → ' || sl.new_value, '') AS description,
                   'web' AS origin, NULL AS ip,
                   sl.setting_type AS ref_type, sl.case_id AS ref_id,
                   'success' AS status
            FROM settings_logs sl
            LEFT JOIN users u ON sl.user_id = u.id
            WHERE sl.tenant_id = ? ${f.clause}
            ORDER BY sl.timestamp DESC LIMIT ?
        `, [tenant, ...f.params, perSource]);
    });

    // 6. interactions (raw chat rows) → 'chat'
    queries.push(async () => {
        if (!await tableExists('interactions')) return [];
        const f = dateFilter('i.timestamp');
        return allP(`
            SELECT i.timestamp AS ts, s.user_id, u.username,
                   'chat' AS component, i.role AS event,
                   substr(i.content, 1, 200) AS description,
                   'web' AS origin, NULL AS ip,
                   'session' AS ref_type, CAST(i.session_id AS TEXT) AS ref_id,
                   'success' AS status
            FROM interactions i
            LEFT JOIN sessions s ON i.session_id = s.id
            LEFT JOIN users u ON s.user_id = u.id
            WHERE i.tenant_id = ? ${f.clause}
            ORDER BY i.timestamp DESC LIMIT ?
        `, [tenant, ...f.params, perSource]);
    });

    // 7. alarm_events → 'alarm'
    queries.push(async () => {
        if (!await tableExists('alarm_events')) return [];
        const f = dateFilter('ae.triggered_at');
        return allP(`
            SELECT ae.triggered_at AS ts, s.user_id, u.username,
                   'alarm' AS component,
                   ae.vital_sign || ' ' || ae.threshold_type AS event,
                   ae.vital_sign || ' ' || ae.threshold_type ||
                   COALESCE(' = ' || ae.actual_value, '') AS description,
                   'web' AS origin, NULL AS ip,
                   'session' AS ref_type, CAST(ae.session_id AS TEXT) AS ref_id,
                   CASE WHEN ae.acknowledged_at IS NOT NULL THEN 'acked' ELSE 'active' END AS status
            FROM alarm_events ae
            LEFT JOIN sessions s ON ae.session_id = s.id
            LEFT JOIN users u ON s.user_id = u.id
            WHERE ae.tenant_id = ? ${f.clause}
            ORDER BY ae.triggered_at DESC LIMIT ?
        `, [tenant, ...f.params, perSource]);
    });

    // 8. llm_request_log → 'llm'
    queries.push(async () => {
        if (!await tableExists('llm_request_log')) return [];
        const f = dateFilter('lrl.request_timestamp');
        return allP(`
            SELECT lrl.request_timestamp AS ts, lrl.user_id, u.username,
                   'llm' AS component, lrl.model AS event,
                   lrl.model || ' ' || COALESCE(lrl.status, '') AS description,
                   'api' AS origin, NULL AS ip,
                   'model' AS ref_type, lrl.model AS ref_id,
                   lrl.status AS status
            FROM llm_request_log lrl
            LEFT JOIN users u ON lrl.user_id = u.id
            WHERE lrl.tenant_id = ? ${f.clause}
            ORDER BY lrl.request_timestamp DESC LIMIT ?
        `, [tenant, ...f.params, perSource]);
    });

    // 9. tts_usage → 'tts'
    queries.push(async () => {
        if (!await tableExists('tts_usage')) return [];
        const f = dateFilter('tu.created_at');
        return allP(`
            SELECT tu.created_at AS ts, tu.user_id, u.username,
                   'tts' AS component, tu.provider AS event,
                   tu.provider AS description,
                   'api' AS origin, NULL AS ip,
                   'provider' AS ref_type, tu.provider AS ref_id,
                   'success' AS status
            FROM tts_usage tu
            LEFT JOIN users u ON tu.user_id = u.id
            WHERE tu.tenant_id = ? ${f.clause}
            ORDER BY tu.created_at DESC LIMIT ?
        `, [tenant, ...f.params, perSource]);
    });

    // 10. emotion_logs → 'emotion'
    queries.push(async () => {
        if (!await tableExists('emotion_logs')) return [];
        const f = dateFilter('el.timestamp');
        return allP(`
            SELECT el.timestamp AS ts, s.user_id, u.username,
                   'emotion' AS component, el.emotion AS event,
                   el.emotion AS description,
                   'web' AS origin, NULL AS ip,
                   'session' AS ref_type, CAST(el.session_id AS TEXT) AS ref_id,
                   'info' AS status
            FROM emotion_logs el
            LEFT JOIN sessions s ON el.session_id = s.id
            LEFT JOIN users u ON s.user_id = u.id
            WHERE el.tenant_id = ? ${f.clause}
            ORDER BY el.timestamp DESC LIMIT ?
        `, [tenant, ...f.params, perSource]);
    });

    // 11. oyon_emotion_records → 'oyon'
    queries.push(async () => {
        if (!await tableExists('oyon_emotion_records')) return [];
        const oyon = await oyonReadScope(req, { alias: 'oer', staffOnly: true });
        if (!oyon) return [];
        const f = dateFilter('oer.window_start');
        return allP(`
            SELECT oer.window_start AS ts, oer.user_id, u.username,
                   'oyon' AS component,
                   COALESCE(oer.dominant_emotion, 'sample') AS event,
                   COALESCE(oer.dominant_emotion, 'unknown') ||
                   COALESCE(' (' || ROUND(oer.confidence, 2) || ')', '') AS description,
                   'web' AS origin, NULL AS ip,
                   'session' AS ref_type, CAST(oer.session_id AS TEXT) AS ref_id,
                   'info' AS status
            FROM oyon_emotion_records oer
            LEFT JOIN users u ON oer.user_id = u.id
            WHERE oer.tenant_id = ? ${f.clause}
              AND ${oyon.sql}
            ORDER BY oer.window_start DESC LIMIT ?
        `, [tenant, ...f.params, ...oyon.params, perSource]);
    });

    // 12. session_vitals → 'vitals' (every monitor sample)
    queries.push(async () => {
        if (!await tableExists('session_vitals')) return [];
        const f = dateFilter('sv.timestamp');
        return allP(`
            SELECT sv.timestamp AS ts, s.user_id, u.username,
                   'vitals' AS component, 'sample' AS event,
                   'HR ' || COALESCE(CAST(sv.hr AS TEXT), '?') ||
                   ' SpO2 ' || COALESCE(CAST(sv.spo2 AS TEXT), '?') AS description,
                   'web' AS origin, NULL AS ip,
                   'session' AS ref_type, CAST(sv.session_id AS TEXT) AS ref_id,
                   'info' AS status
            FROM session_vitals sv
            LEFT JOIN sessions s ON sv.session_id = s.id
            LEFT JOIN users u ON s.user_id = u.id
            WHERE sv.tenant_id = ? ${f.clause}
            ORDER BY sv.timestamp DESC LIMIT ?
        `, [tenant, ...f.params, perSource]);
    });

    // 13. scenario_events → 'scenario'
    queries.push(async () => {
        if (!await tableExists('scenario_events')) return [];
        const f = dateFilter('se.triggered_at');
        return allP(`
            SELECT se.triggered_at AS ts, NULL AS user_id, NULL AS username,
                   'scenario' AS component,
                   COALESCE(se.event_type, 'event') AS event,
                   COALESCE(se.message, se.event_name, se.event_type) AS description,
                   'engine' AS origin, NULL AS ip,
                   'scenario' AS ref_type, CAST(se.case_id AS TEXT) AS ref_id,
                   'info' AS status
            FROM scenario_events se
            WHERE se.tenant_id = ? AND se.is_triggered = 1
                  AND se.triggered_at IS NOT NULL ${f.clause}
            ORDER BY se.triggered_at DESC LIMIT ?
        `, [tenant, ...f.params, perSource]);
    });

    // 14. plugin_jobs → 'plugin' (RPS-1 §11b server slot)
    //
    // A plugin's server work had no way into this view. A slide import that
    // ran for four minutes wrote plugin_jobs rows and nothing else — and
    // plugin_jobs was not one of the sources here, so the only trace an
    // operator could see was the learner's click that started it. The work
    // itself, and every failure of it, was invisible.
    queries.push(async () => {
        if (!await tableExists('plugin_jobs')) return [];
        const f = dateFilter('pj.created_at');
        return allP(`
            SELECT pj.created_at AS ts, pj.created_by AS user_id, u.username,
                   'plugin' AS component,
                   pj.kind AS event,
                   pj.plugin_id || ' ' || pj.state ||
                       COALESCE(' — ' || pj.error, '')
                       || COALESCE(' (' || pj.phase || ')', '') AS description,
                   'server' AS origin, NULL AS ip,
                   'plugin_asset' AS ref_type, pj.asset_id AS ref_id,
                   CASE pj.state
                       WHEN 'failed' THEN 'failure'
                       WHEN 'done' THEN 'success'
                       ELSE 'info' END AS status
            FROM plugin_jobs pj
            LEFT JOIN users u ON pj.created_by = u.id
            WHERE pj.tenant_id = ? ${f.clause}
            ORDER BY pj.created_at DESC LIMIT ?
        `, [tenant, ...f.params, perSource]);
    });

    Promise.all(queries.map(q => q())).then(async (results) => {
        const flat = results.flat();
        // Sort on parsed time, not on the string. Every source now emits the
        // contract shape so a string sort would agree — but this is the one
        // place fourteen tables meet, and it should not silently mis-order the
        // day a fifteenth arrives carrying something else.
        const events = await enrichRowsWithCourses(flat
            .sort((a, b) => (timeMs(b.ts) ?? -Infinity) - (timeMs(a.ts) ?? -Infinity))
            .slice(0, limit), tenant);
        // Per-source counts so you can see what fired and what was empty.
        const sources = {};
        for (const r of flat) {
            sources[r.component] = (sources[r.component] || 0) + 1;
        }
        res.json({ events, sources });
    }).catch((e) => res.status(500).json({ error: e.message }));
});

// --- SYSTEM LOG (raw DB table view, admin only) ---
//
// One log table at a time, no joins. The dumpable tables are an explicit
// allowlist — the same tenant-scoped log tables the CSV export above offers
// (EXPORT_SOURCES). The route used to accept any name present in
// sqlite_master and only tenant-scoped the tables that had a tenant_id, so
// an admin could dump `platform_settings` (cleartext LLM / TTS API keys),
// `users` (password hashes) and `active_sessions` (token hashes) whole
// (security audit 2026-10-24, #1). Every row now also passes through the
// response redaction policy, so a secret or hash column never leaves even
// if one is added to a log table later.
const SYSTEM_LOG_TABLES = Object.freeze(
    Object.fromEntries(Object.values(EXPORT_SOURCES).map((cfg) => [cfg.table, cfg]))
);

function systemLogTableConfig(name) {
    return Object.prototype.hasOwnProperty.call(SYSTEM_LOG_TABLES, name) ? SYSTEM_LOG_TABLES[name] : null;
}

// GET /api/system-log/tables — the dumpable tables with this tenant's row count.
router.get('/system-log/tables', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const tenant = tenantId(req);
        const tables = await Promise.all(Object.keys(SYSTEM_LOG_TABLES).sort().map(async (name) => {
            // `name` comes from SYSTEM_LOG_TABLES (a server-side constant), never from the request.
            const row = await dbAdapter.get(`SELECT COUNT(*) AS n FROM "${name}" WHERE tenant_id = ?`, [tenant]);
            return { name, count: row?.n ?? 0 };
        }));
        res.json({ tables });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// GET /api/system-log/table/:name — rows of one allowlisted log table, this tenant only.
router.get('/system-log/table/:name', authenticateToken, requireAdmin, async (req, res) => {
    const { name } = req.params;
    const cfg = systemLogTableConfig(name);
    if (!cfg) return res.status(404).json({ error: `Unknown table: ${name}` });
    const limit = clampLimit(req.query.limit, 500, 5000);
    const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);

    try {
        // cfg.table and cfg.dateCol come from EXPORT_SOURCES (constant map); the
        // request only chose the key.
        const cols = await dbAdapter.all(`PRAGMA table_info("${cfg.table}")`, []);
        const colNames = cols.map((c) => c.name);
        const orderCol = colNames.includes('id') ? 'id' : cfg.dateCol;
        let rows;
        if (cfg.table === 'oyon_emotion_records') {
            // Oyon rows follow the Oyon read policy (F-03): admin view switch
            // on, and only rows captured with admin_can_view.
            const oyon = await oyonReadScope(req, { staffOnly: true });
            if (!oyon) return res.status(403).json({ error: 'Oyon view disabled for this role', code: 'oyon_view_disabled' });
            rows = await dbAdapter.all(
                'SELECT * FROM oyon_emotion_records WHERE tenant_id = ? AND admin_can_view = 1 ORDER BY id DESC LIMIT ? OFFSET ?',
                [tenantId(req), limit, offset]
            );
        } else {
            rows = await dbAdapter.all(
                `SELECT * FROM "${cfg.table}" WHERE tenant_id = ? ORDER BY "${orderCol}" DESC LIMIT ? OFFSET ?`,
                [tenantId(req), limit, offset]
            );
        }
        const classification = { pii: 'allow', internal: 'allow' };
        const redacted = redactRows(rows, classification);
        // Column list after the same policy, so a hidden column (token_hash,
        // password_hash) is not advertised either.
        const columns = Object.keys(redactRow(Object.fromEntries(colNames.map((c) => [c, 'x'])), classification));
        res.json({
            table: cfg.table,
            columns,
            rows: redacted,
            limit,
            offset,
            total_returned: redacted.length,
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// --- ALARM ENDPOINTS ---

// POST /api/alarms/log - Log an alarm event
router.post('/alarms/log', authenticateToken, async (req, res) => {
    const { session_id, vital_sign, threshold_type, threshold_value, actual_value } = req.body;

    if (session_id && !await verifySessionOwnership(session_id, req.user, res)) return;

    const sql = `INSERT INTO alarm_events (session_id, vital_sign, threshold_type, threshold_value, actual_value, tenant_id, triggered_at)
                 VALUES (?, ?, ?, ?, ?, ?, ${SQL_NOW})`;

    dbAdapter.run(sql, [session_id, vital_sign, threshold_type, threshold_value, actual_value, tenantId(req)], function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ id: this.lastID });
    });
});

// PUT /api/alarms/:id/acknowledge - Acknowledge an alarm
//
// Stage-3 audit: pre-fix this had no ownership check (any authenticated user
// could ack any alarm by ID — a textbook IDOR) AND re-stamped acknowledged_at
// on every call (network retries corrupted the audit trail). The fix folds
// both: JOIN to sessions to verify the requester owns the session (or admin),
// and only stamp if acknowledged_at IS NULL so retries return the original
// timestamp.
router.put('/alarms/:id/acknowledge', authenticateToken, (req, res) => {
    const alarmId = req.params.id;
    const canSupervise = hasRoleAtLeast(req.user, ROLE_RANKS.educator);

    const ownerSql = `
        SELECT a.id, a.acknowledged_at, s.user_id AS session_user_id
        FROM alarm_events a
        LEFT JOIN sessions s ON a.session_id = s.id
        WHERE a.id = ? AND a.tenant_id = ?
    `;
    dbAdapter.get(ownerSql, [alarmId, tenantId(req)], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.status(404).json({ error: 'Alarm not found' });

        // Bound to a session: only the session owner or educator/admin can ack.
        // Orphan alarms (no session_id) are educator/admin-only.
        const allowed = canSupervise || (row.session_user_id != null && row.session_user_id === req.user.id);
        if (!allowed) return res.status(403).json({ error: 'Access denied' });

        // Idempotent: if already acked, return the original timestamp.
        if (row.acknowledged_at) {
            return res.json({
                message: 'Alarm already acknowledged',
                acknowledged_at: row.acknowledged_at,
                already_acknowledged: true
            });
        }

        const updateSql = `UPDATE alarm_events SET acknowledged_at = CURRENT_TIMESTAMP WHERE id = ? AND tenant_id = ? AND acknowledged_at IS NULL`;
        dbAdapter.run(updateSql, [alarmId, tenantId(req)], function (updateErr) {
            if (updateErr) return res.status(500).json({ error: updateErr.message });
            // Re-read the just-stamped value so the caller can record it.
            dbAdapter.get(`SELECT acknowledged_at FROM alarm_events WHERE id = ? AND tenant_id = ?`, [alarmId, tenantId(req)], (readErr, fresh) => {
                if (readErr) return res.status(500).json({ error: readErr.message });
                res.json({
                    message: 'Alarm acknowledged',
                    acknowledged_at: fresh?.acknowledged_at,
                    already_acknowledged: false
                });
            });
        });
    });
});

// GET /api/alarms/config - Get default alarm config
router.get('/alarms/config', authenticateToken, (req, res) => {
    const sql = `SELECT * FROM alarm_config WHERE tenant_id = ? AND user_id IS NULL`;
    
    dbAdapter.all(sql, [tenantId(req)], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ config: rows });
    });
});

// GET /api/alarms/config/:userId - Get alarm config for specific user
//
// Stage-3 audit: pre-fix this had no scope check, so any authenticated user
// could read any other user's alarm thresholds by guessing their ID. Now
// only the user themself or reviewer+ can read.
router.get('/alarms/config/:userId', authenticateToken, (req, res) => {
    const userId = parseInt(req.params.userId, 10);
    if (!Number.isInteger(userId)) {
        return res.status(400).json({ error: 'invalid userId' });
    }
    if (userId !== req.user.id && !canReadAcrossUsers(req.user)) {
        return res.status(403).json({ error: 'Access denied' });
    }

    const sql = `SELECT * FROM alarm_config WHERE tenant_id = ? AND user_id = ?`;
    dbAdapter.all(sql, [tenantId(req), userId], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ config: rows });
    });
});

// POST /api/alarms/config - Save alarm config (global default or per-user)
//
// Admin-only because the only client today (useAlarms.saveConfig) writes
// global defaults (user_id: null), which affect every user. Without this
// guard, any authenticated student could overwrite the global thresholds.
// The PatientMonitor UI already hides the Save button for non-admins; this
// closes the corresponding server-side gap.
router.post('/alarms/config', authenticateToken, requireAdmin, (req, res) => {
    const { user_id, vital_sign, high_threshold, low_threshold, enabled } = req.body;
    
    // Check if config exists
    const checkSql = `SELECT * FROM alarm_config WHERE tenant_id = ? AND user_id ${user_id ? '= ?' : 'IS NULL'} AND vital_sign = ?`;
    const checkParams = user_id ? [tenantId(req), user_id, vital_sign] : [tenantId(req), vital_sign];
    
    dbAdapter.get(checkSql, checkParams, (err, row) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        
        if (row) {
            // Update existing
            const updateSql = `UPDATE alarm_config SET high_threshold = ?, low_threshold = ?, enabled = ? WHERE id = ? AND tenant_id = ?`;
            dbAdapter.run(updateSql, [high_threshold, low_threshold, enabled ? 1 : 0, row.id, tenantId(req)], function(err) {
                if (err) {
                    return res.status(500).json({ error: err.message });
                }
                auditSuccess(req, {
                    action: 'update_alarm_config',
                    resourceType: 'alarm_config',
                    resourceId: String(row.id),
                    resourceName: vital_sign,
                    oldValue: row,
                    newValue: { user_id: user_id || null, vital_sign, high_threshold, low_threshold, enabled: enabled ? 1 : 0 }
                });
                res.json({ message: 'Alarm config updated' });
            });
        } else {
            // Insert new
            const insertSql = `INSERT INTO alarm_config (user_id, vital_sign, high_threshold, low_threshold, enabled, tenant_id) 
                               VALUES (?, ?, ?, ?, ?, ?)`;
            dbAdapter.run(insertSql, [user_id, vital_sign, high_threshold, low_threshold, enabled ? 1 : 0, tenantId(req)], function(err) {
                if (err) {
                    return res.status(500).json({ error: err.message });
                }
                auditSuccess(req, {
                    action: 'create_alarm_config',
                    resourceType: 'alarm_config',
                    resourceId: String(this.lastID),
                    resourceName: vital_sign,
                    newValue: { user_id: user_id || null, vital_sign, high_threshold, low_threshold, enabled: enabled ? 1 : 0 }
                });
                res.json({ id: this.lastID });
            });
        }
    });
});

// --- CASE VERSIONS ---

// GET /api/cases/:caseId/versions - Get version history for a case

// Maps this request's query params onto the shared buildEventFilter().
// The aggregation SQL + the TNA pipeline + the verb-merge map now live in
// server/lib/learningEventAggregates.js so the teacher cohort scope can
// serve byte-identical shapes through its own authz boundary. This
// wrapper only exists to keep the admin endpoints reading from req.query
// exactly as before — behaviour is unchanged (regression-locked by
// tests/server/analytics-tna.test.js).
function buildLearningEventWhere(req, { alias = '', includeUser = true } = {}) {
    const { case_id, course_id, user_id, session_id, room, start_date, end_date } = req.query || {};
    return buildEventFilter({
        tenantId: tenantId(req),
        caseId: case_id,
        courseId: course_id,
        userId: includeUser ? user_id : undefined,
        // Both were accepted by buildEventFilter and forwarded by nothing —
        // which is why the admin dashboard could never narrow to a session or
        // a room server-side.
        sessionId: session_id,
        room,
        startDate: start_date,
        endDate: end_date,
        alias,
    });
}

// GET /api/analytics/events — the server-filtered, paged event set behind the
// admin dashboard. Uses the SAME filter object as every aggregate endpoint,
// which is the whole point: the stat cards and the sequence networks then
// describe one population. Replaces `/learning-events/all?limit=`, which took
// only a limit and left every filter to the client over the newest N rows.
router.get('/analytics/events', authenticateToken, async (req, res) => {
    const canReview = canReadAcrossUsers(req.user);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 2000, 1), 5000);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
    // A learner sees their own rows only, whatever they ask for.
    const filter = canReview
        ? buildLearningEventWhere(req, { alias: 'le.' })
        : buildEventFilter({ ...filterArgsFrom(req), userId: req.user.id, alias: 'le.' });
    try {
        const [rows, totalRow] = await Promise.all([
            dbAdapter.all(
                `SELECT le.*,
                        s.case_id AS session_case_id,
                        c.name AS case_name,
                        u.username,
                        ${COURSE_META_SQL('le.user_id', 'le.tenant_id')}
                   FROM learning_events le
                   LEFT JOIN sessions s ON le.session_id = s.id
                   LEFT JOIN cases c ON COALESCE(s.case_id, le.case_id) = c.id AND c.tenant_id = le.tenant_id
                   LEFT JOIN users u ON le.user_id = u.id
                   ${filter.where}
                  ORDER BY le.timestamp DESC, le.id DESC
                  LIMIT ? OFFSET ?`,
                [...filter.params, limit, offset],
            ),
            dbAdapter.get(`SELECT COUNT(*) AS n FROM learning_events le
                ${filter.where}`, filter.params),
        ]);
        // Learners get the case code, never the authoring title (F-21).
        res.json(await withLearnerCaseLabels({
            events: redactRows(rows || []),
            total: totalRow?.n ?? 0,
            limit,
            offset,
        }, req.user.role, tenantId(req), dbAdapter));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

function filterArgsFrom(req) {
    const { case_id, course_id, session_id, room, start_date, end_date } = req.query || {};
    return { tenantId: tenantId(req), caseId: case_id, courseId: course_id, sessionId: session_id, room, startDate: start_date, endDate: end_date };
}

// GET /api/analytics/tna-sequences — LAILA-shaped TNA sequence builder
//
// Returns parallel arrays { sequences[][], objectTypeSequences[][] } so the
// client can flip between verb-only, object-only, combined-state, and raw
// verb:object views without re-fetching. Mirrors the contract of
// LAILA-v3 server/src/services/activityLog.service.ts:getTnaSequences().
//
// Pipeline (in order):
//   1. SELECT learning_events filtered by case_id / user_id / date / session
//   2. Optional verb merge via TNA_VERB_MERGE_MAP (skipMerges=true bypasses;
//      client-side resolver chain handles the same job in the new dashboard)
//   3. Count verb frequencies; rare verbs (< minVerbPct) become 'OTHER'
//   4. Group by ('actor' = user_id) or ('actor-session' = user_id::session_id)
//   5. Min-length filter: drop sequences with fewer than minSequenceLength events
//   6. P95 chunking: split sequences longer than the 95th-percentile length
//      into non-overlapping chunks (prevents one runaway tab from blowing up
//      the distance matrix in the Clusters tab)
router.get('/analytics/tna-sequences', authenticateToken, requireAdmin, async (req, res) => {
    const {
        min_sequence_length = '2',
        min_verb_pct = '0.05',
        skip_merges,
        group_by = 'actor-session',
    } = req.query;
    const minLen = Math.max(2, parseInt(min_sequence_length, 10) || 2);
    const minVerbPct = Math.max(0, parseFloat(min_verb_pct) || 0);
    const skipMerges = String(skip_merges) === 'true';
    const grouping = group_by === 'actor' ? 'actor' : 'actor-session';
    const lens = typeof req.query.lens === 'string' ? req.query.lens : 'tna';
    const filter = buildLearningEventWhere(req, { alias: 'le.' });
    try {
        const result = await aggTnaSequences(dbAdapter, filter, {
            minLen, minVerbPct, skipMerges, grouping, lens,
        });
        res.json(result);
    } catch (err) {
        (req.log || routesAdminLog).error('tna sequences query failed', { error: err.message });
        res.status(500).json({ error: err.message });
    }
});

// The five activity-bundle endpoints below now delegate to
// server/lib/learningEventAggregates.js. Behaviour + response shapes are
// unchanged (regression-locked by tests/server/analytics-tna.test.js);
// the helper is what the teacher cohort scope reuses to serve the SAME
// shapes through loadOwnedCohort() instead of requireAdmin.

// GET /api/analytics/daily-counts — events per calendar day for the timeline.
router.get('/analytics/daily-counts', authenticateToken, requireAdmin, async (req, res) => {
    try {
        res.json(await aggDailyCounts(dbAdapter, buildLearningEventWhere(req)));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/analytics/hourly-counts — dense 7×24 day-of-week × hour grid
// in the shape LAILA's ActivityHeatmap expects ([{dow,hour,count}]).
router.get('/analytics/hourly-counts', authenticateToken, requireAdmin, async (req, res) => {
    try {
        res.json(await aggHourlyCounts(dbAdapter, buildLearningEventWhere(req)));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/analytics/timeline-series — verb-broken-out daily counts in
// the shape LAILA's ActivityTimelineChart expects ({days, verbs, series});
// top 10 verbs, remainder folded into a synthetic 'OTHER' series.
router.get('/analytics/timeline-series', authenticateToken, requireAdmin, async (req, res) => {
    try {
        res.json(await aggTimelineSeries(dbAdapter, buildLearningEventWhere(req)));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/analytics/summary — top-line stat-card numbers.
router.get('/analytics/summary', authenticateToken, requireAdmin, async (req, res) => {
    try {
        res.json(await aggSummary(dbAdapter, buildLearningEventWhere(req)));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/analytics/stats — verb + object type frequency for donut charts.
router.get('/analytics/stats', authenticateToken, requireAdmin, async (req, res) => {
    try {
        res.json(await aggStats(dbAdapter, buildLearningEventWhere(req)));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/analytics/top-resources — most-touched object_type+name (the
// simulator equivalent of LAILA's top resources). Useful to spot which
// labs / treatments / patients the cohort gravitates to.
router.get('/analytics/top-resources', authenticateToken, requireAdmin, async (req, res) => {
    try {
        res.json(await aggTopResources(dbAdapter, buildLearningEventWhere(req), req.query.limit));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/analytics/filter-options — courses, cases + students for dropdown filters.
router.get('/analytics/filter-options', authenticateToken, requireAdmin, (req, res) => {
    dbAdapter.all(
        `SELECT id, name AS title FROM cases WHERE tenant_id = ? AND deleted_at IS NULL ORDER BY name`,
        [tenantId(req)],
        (err1, cases) => {
            if (err1) return res.status(500).json({ error: err1.message });
            dbAdapter.all(
                `SELECT id, name AS title
                   FROM cohorts
                  WHERE tenant_id = ? AND deleted_at IS NULL
                  ORDER BY name`,
                [tenantId(req)],
                (err2, courses) => {
                    if (err2) return res.status(500).json({ error: err2.message });
                    dbAdapter.all(
                        `SELECT DISTINCT u.id, u.username, u.name AS fullname, u.email
                           FROM users u
                           JOIN learning_events le ON le.user_id = u.id AND le.tenant_id = ?
                          WHERE u.tenant_id = ?
                          ORDER BY u.username`,
                        [tenantId(req), tenantId(req)],
                        (err3, users) => {
                            if (err3) return res.status(500).json({ error: err3.message });
                            // Rooms present in the data, labelled from the one
                            // room list (core + plugin + lessons). Indexed by
                            // idx_learning_events_room.
                            dbAdapter.all(
                                `SELECT room AS id, COUNT(*) AS count FROM learning_events
                                  WHERE tenant_id = ? AND room IS NOT NULL AND room != ''
                                  GROUP BY room ORDER BY count DESC`,
                                [tenantId(req)],
                                (err4, rooms) => {
                                    if (err4) return res.status(500).json({ error: err4.message });
                                    res.json({
                                        cases: cases || [],
                                        courses: courses || [],
                                        users: users || [],
                                        rooms: (rooms || []).map((r) => ({ id: r.id, count: r.count, label: roomLabel(r.id), labelKey: roomLabelKey(r.id) })),
                                    });
                                },
                            );
                        }
                    );
                }
            );
        }
    );
});

// ============================================================
// EMOTION LOGS
// ============================================================

// POST /api/emotion-logs - Log a doctor emotion during a session
router.post('/emotion-logs', authenticateToken, async (req, res) => {
    const { session_id, case_id, emotion } = req.body;
    const user_id = req.user.id;

    if (!emotion || typeof emotion !== 'string' || !emotion.trim()) {
        return res.status(400).json({ error: 'emotion is required' });
    }
    // A self-report is filed against the caller's own session (its case comes
    // from the session), or a case the caller may open (F-16).
    let scope;
    try {
        scope = await resolveCallerSessionCase(req, res, { session_id, case_id });
    } catch (err) {
        (req.log || feedLog).error('emotion log scope check failed', { error: err.message });
        return res.status(500).json({ error: 'Could not save the emotion log' });
    }
    if (!scope) return;

    dbAdapter.run(
        `INSERT INTO emotion_logs (session_id, user_id, case_id, emotion, tenant_id, timestamp) VALUES (?, ?, ?, ?, ?, ${SQL_NOW})`,
        [scope.session_id || null, user_id, scope.case_id || null, emotion.trim(), tenantId(req)],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ id: this.lastID });
        }
    );
});

// GET /api/emotion-logs - Retrieve all emotion logs (admin only)
router.get('/emotion-logs', authenticateToken, requireAdmin, (req, res) => {
    const sql = `
        SELECT
            el.id,
            el.timestamp,
            el.emotion,
            el.session_id,
            el.case_id,
            u.username,
            u.name AS student_name,
            u.email,
            c.name AS case_name
        FROM emotion_logs el
        LEFT JOIN users u ON el.user_id = u.id
        LEFT JOIN cases c ON el.case_id = c.id AND c.tenant_id = el.tenant_id
        WHERE el.tenant_id = ?
        ORDER BY el.timestamp DESC
        LIMIT 2000
    `;
    dbAdapter.all(sql, [tenantId(req)], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// ─── Reflection Questionnaire ────────────────────────────────────────────────

// GET /api/export/questionnaire-responses - Export questionnaire responses as CSV (admin only)
router.get('/export/questionnaire-responses', authenticateToken, requireAdmin, (req, res) => {
    const { start_date, end_date } = req.query;

    let sql = `
        SELECT
            qr.id,
            qr.session_id,
            qr.user_id,
            u.username,
            u.email,
            qr.case_id,
            c.name AS case_name,
            qr.submitted_at,
            qr.responses
        FROM questionnaire_responses qr
        LEFT JOIN users u ON qr.user_id = u.id
        LEFT JOIN cases c ON qr.case_id = c.id AND c.tenant_id = qr.tenant_id
        WHERE qr.tenant_id = ?
    `;
    const params = [tenantId(req)];
    if (start_date) { sql += ' AND qr.submitted_at >= ?'; params.push(start_date); }
    if (end_date)   { sql += ' AND qr.submitted_at <= ?'; params.push(end_date); }
    sql += ' ORDER BY qr.submitted_at DESC';

    dbAdapter.all(sql, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });

        // Flatten responses JSON into individual columns
        const flat = rows.map(row => {
            let resp = {};
            try { resp = typeof row.responses === 'string' ? JSON.parse(row.responses) : (row.responses || {}); } catch {}
            const arrToStr = v => Array.isArray(v) ? v.join('; ') : (v !== null && v !== undefined ? String(v) : '');
            return {
                id: row.id,
                session_id: row.session_id ?? '',
                user_id: row.user_id,
                username: row.username ?? '',
                email: row.email ?? '',
                case_id: row.case_id ?? '',
                case_name: row.case_name ?? '',
                submitted_at: row.submitted_at,
                diagnosis: arrToStr(resp.diagnosis),
                diagnosis_confidence: resp.diagnosisConfidence !== undefined ? resp.diagnosisConfidence : '',
                how_decision_was_made: arrToStr(resp.decisionProcess),
                key_factors: arrToStr(resp.keyFactors),
                possible_treatment: arrToStr(resp.treatment),
                treatment_confidence: resp.treatmentConfidence !== undefined ? resp.treatmentConfidence : '',
                areas_to_improve: arrToStr(resp.improvements),
                would_do_differently: arrToStr(resp.doDifferently),
            };
        });

        const HEADERS = [
            'id','session_id','user_id','username','email','case_id','case_name','submitted_at',
            'diagnosis','diagnosis_confidence','how_decision_was_made','key_factors',
            'possible_treatment','treatment_confidence','areas_to_improve','would_do_differently',
        ];
        const csv = flat.length > 0
            ? convertToCSV(flat)
            : HEADERS.map(h => `"${h}"`).join(',');
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename=questionnaire_responses.csv');
        res.send(csv);
    });
});

// POST /api/questionnaire-responses - Save a questionnaire submission
router.post('/questionnaire-responses', authenticateToken, async (req, res) => {
    const { session_id, case_id, responses } = req.body;
    const user_id = req.user.id;

    if (!responses || typeof responses !== 'object') {
        return res.status(400).json({ error: 'responses is required and must be an object' });
    }
    // The row is the caller's reflection on their OWN session (its case is
    // taken from the session) or on a case they may open. A client-supplied
    // case_id used to be stored as sent and read back joined to `cases` with
    // no tenant check, so any student could list every case title on the
    // install, other tenants' and deleted ones included (F-16 / L2-03).
    let scope;
    try {
        scope = await resolveCallerSessionCase(req, res, { session_id, case_id });
    } catch (err) {
        (req.log || feedLog).error('questionnaire scope check failed', { error: err.message });
        return res.status(500).json({ error: 'Could not save the questionnaire' });
    }
    if (!scope) return;

    // One reflection per learner and session (or per case, without a
    // session): the route used to store unlimited rows (audit 2026-10-26,
    // F-39). The existence check is inside the INSERT — one statement — so two
    // identical requests arriving together cannot both pass it.
    if (!scope.session_id && !scope.case_id) {
        return res.status(400).json({ error: 'session_id or case_id is required' });
    }
    const sql = `
        INSERT INTO questionnaire_responses (session_id, user_id, case_id, responses, tenant_id)
        SELECT ?, ?, ?, ?, ?
        WHERE NOT EXISTS (
            SELECT 1 FROM questionnaire_responses
             WHERE tenant_id = ? AND user_id = ?
               AND ((? IS NOT NULL AND session_id = ?) OR (? IS NULL AND session_id IS NULL AND case_id = ?))
        )
    `;
    const sessionId = scope.session_id || null;
    const caseId = scope.case_id || null;
    const tenant = tenantId(req);
    dbAdapter.run(sql, [
        sessionId, user_id, caseId, JSON.stringify(responses), tenant,
        tenant, user_id, sessionId, sessionId, sessionId, caseId,
    ], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) {
            return res.status(409).json({ error: 'This questionnaire has already been submitted', code: 'already_submitted' });
        }
        res.json({ id: this.lastID });
    });
});

// GET /api/questionnaire-responses - Get questionnaire responses (admin: all; user: own)
router.get('/questionnaire-responses', authenticateToken, (req, res) => {
    let sql, params;

    if (canReadAcrossUsers(req.user)) {
        sql = `
            SELECT qr.id, qr.session_id, qr.case_id, qr.submitted_at, qr.responses,
                   u.username, u.email,
                   c.name as case_name
            FROM questionnaire_responses qr
            LEFT JOIN users u ON qr.user_id = u.id
            LEFT JOIN cases c ON qr.case_id = c.id AND c.tenant_id = qr.tenant_id AND c.deleted_at IS NULL
            WHERE qr.tenant_id = ?
            ORDER BY qr.submitted_at DESC
        `;
        params = [tenantId(req)];
    } else {
        sql = `
            SELECT qr.id, qr.session_id, qr.case_id, qr.submitted_at, qr.responses,
                   c.name as case_name
            FROM questionnaire_responses qr
            LEFT JOIN cases c ON qr.case_id = c.id AND c.tenant_id = qr.tenant_id AND c.deleted_at IS NULL
            WHERE qr.tenant_id = ? AND qr.user_id = ?
            ORDER BY qr.submitted_at DESC
        `;
        params = [tenantId(req), req.user.id];
    }

    dbAdapter.all(sql, params, async (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        const parsed = rows.map(r => ({
            ...r,
            responses: typeof r.responses === 'string' ? JSON.parse(r.responses) : r.responses,
        }));
        // Learners see the case code, never the authoring title (F-21).
        res.json(await withLearnerCaseLabels({ responses: parsed }, req.user.role, tenantId(req), dbAdapter));
    });
});

// ==================== DISCUSSION NOTES ====================
// Free-form notes the learner writes during the case-debrief discussion screen.
// Per-user scoped: each user gets their own row per session. Distinct from
// clinical_notes (charted patient notes) which uses a separate /notes route.

// GET /sessions/:sessionId/discussion-notes — current user's discussion note

export default router;
