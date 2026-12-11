// Regression lock: a patient record always carries a vitals object (every slot null until filled), which is truthy — so "read the record, else the monitor's newest row" never reached the monitor row and the patient prompt had no CURRENT PATIENT STATE at all
//
// Real migrations on a throwaway sqlite file, the dbAdapter singleton pointed
// at it; the readers are called directly.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb } from '../utils/seedDb.js';

let testDb;
let dbAdapter;
let currentVitals;
let loadPatientLiveState;
let buildPatientSystemPrompt;

const EMPTY_RECORD_STATE = JSON.stringify({
    vitals: { hr: null, bp_sys: null, bp_dia: null, rr: null, spo2: null, temp: null, pain: null },
    elapsed_minutes: 3,
});

async function newSession() {
    const user = await dbAdapter.run(
        `INSERT INTO users (username, name, email, password_hash, role, tenant_id, status)
         VALUES (?, 'S', ?, 'x', 'student', 1, 'active')`,
        [`cv-${Math.random().toString(36).slice(2)}`, `cv-${Math.random().toString(36).slice(2)}@example.com`],
    );
    const patientCase = await dbAdapter.run(
        `INSERT INTO cases (name, description, system_prompt, config, tenant_id) VALUES ('cv case', 'd', 'p', '{}', 1)`, [],
    );
    const session = await dbAdapter.run(
        `INSERT INTO sessions (case_id, user_id, student_name, status, tenant_id) VALUES (?, ?, 'S', 'active', 1)`,
        [patientCase.lastID, user.lastID],
    );
    return session.lastID;
}

const monitorRow = (sessionId, { hr, spo2, bp_sys = 120, bp_dia = 80, rr = 16, temp = 37, elapsed = 1000 }) => dbAdapter.run(
    `INSERT INTO session_vitals (session_id, elapsed_ms, hr, spo2, bp_sys, bp_dia, rr, temp, source, tenant_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'monitor', 1)`,
    [sessionId, elapsed, hr, spo2, bp_sys, bp_dia, rr, temp],
);

const recordState = (sessionId, state) => dbAdapter.run(
    `INSERT INTO patient_record_documents (session_id, record_id, patient_info, current_state, document, tenant_id)
     VALUES (?, ?, '{}', ?, '{}', 1)`,
    [sessionId, `record-${sessionId}`, state],
);

beforeAll(async () => {
    testDb = await createTestDb({ seed: false, label: 'current-vitals' });
    process.env.ROHY_DB = testDb.dbPath;
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'current-vitals-tests';
    ({ default: dbAdapter } = await import('../../server/dbAdapter.js'));
    const { dbReady } = await import('../../server/db.js');
    await dbReady;
    ({ currentVitals } = await import('../../server/services/situationBrief.js'));
    ({ loadPatientLiveState } = await import('../../server/services/patientPersona.js'));
    ({ buildPatientSystemPrompt } = await import('../../server/shared/patientPrompt.js'));
}, 60_000);

afterAll(async () => {
    await testDb?.cleanup();
});

describe('currentVitals', () => {
    it('reads the monitor row when the synced record has only empty slots, and the patient is told', async () => {
        const sessionId = await newSession();
        await recordState(sessionId, EMPTY_RECORD_STATE);
        await monitorRow(sessionId, { hr: 132, spo2: 88, bp_sys: 82, bp_dia: 48, rr: 30, temp: 36.9 });

        expect(await currentVitals({ sessionId, tenant: 1 }))
            .toEqual({ hr: 132, rr: 30, spo2: 88, temp: 36.9, bp_sys: 82, bp_dia: 48 });

        const { vitals } = await loadPatientLiveState({ sessionId, tenant: 1 });
        const prompt = buildPatientSystemPrompt({ patientCase: { system_prompt: 'p', config: {} }, vitals });
        expect(prompt).toContain('## CURRENT PATIENT STATE');
        expect(prompt).toContain('Heart rate: 132 bpm');
        expect(prompt).toContain('Blood pressure: 82/48 mmHg');
    });

    it('follows the newest monitor row, so a changed vital reaches the patient', async () => {
        const sessionId = await newSession();
        await monitorRow(sessionId, { hr: 80, spo2: 98, elapsed: 1000 });
        await monitorRow(sessionId, { hr: 80, spo2: 93, elapsed: 9000 });
        expect((await currentVitals({ sessionId, tenant: 1 })).spo2).toBe(93);
    });

    it('prefers the monitor reading to a stale record value, and takes pain from the record', async () => {
        const sessionId = await newSession();
        await recordState(sessionId, JSON.stringify({ vitals: { hr: 150, pain: 8 } }));
        await monitorRow(sessionId, { hr: 90, spo2: 97 });
        const vitals = await currentVitals({ sessionId, tenant: 1 });
        expect(vitals.hr).toBe(90);
        expect(vitals.pain).toBe(8);
    });

    it('falls back to the record when the monitor wrote nothing', async () => {
        const sessionId = await newSession();
        await recordState(sessionId, JSON.stringify({ vitals: { hr: 118, spo2: 91 } }));
        expect(await currentVitals({ sessionId, tenant: 1 })).toEqual({ hr: 118, spo2: 91 });
    });

    it('is null when nothing was recorded, and for another tenant', async () => {
        const sessionId = await newSession();
        expect(await currentVitals({ sessionId, tenant: 1 })).toBeNull();
        await monitorRow(sessionId, { hr: 90, spo2: 97 });
        expect(await currentVitals({ sessionId, tenant: 2 })).toBeNull();
    });
});
