// Regression lock: the seeded list named drugs by American names or a brand; a rename in the seed file alone adds a second row beside each old one and leaves cases, orders and running sessions pointing at the old name
//
// Migration 0081 on throwaway databases. The state before it is made by the
// real seeders reading a copy of the seed file with the old names put back, so
// the rows and the medication codes are the ones an existing install holds.

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb } from '../utils/seedDb.js';
import { seedTreatmentEffects } from '../../scripts/seed-treatment-effects.js';
import { seedCuratedMedications } from '../../scripts/seed-curated-medications.js';
import { RETIRED_MEDICATION_CODES, RETIRED_TREATMENT_NAMES } from '../../server/shared/retiredTreatmentNames.js';

const MIGRATION = fs.readFileSync(
    path.resolve(__dirname, '../../migrations/0081_international_treatment_names.sql'), 'utf8',
);
const SEED_FILE = path.resolve(__dirname, '../../server/data/treatment_effects.json');
const OLD_NAMES = Object.keys(RETIRED_TREATMENT_NAMES);
const OLD_CODES = Object.keys(RETIRED_MEDICATION_CODES);
const OLD_NAME_OF = Object.fromEntries(Object.entries(RETIRED_TREATMENT_NAMES).map(([old, now]) => [now, old]));
const quiet = { log: () => {} };
const listed = (values) => values.map(() => '?').join(', ');
const open = [];

afterAll(async () => { await Promise.all(open.map((ctx) => ctx.cleanup())); });

async function seed(ctx, options = {}) {
    await seedTreatmentEffects(ctx.db, { ...quiet, ...options });
    await seedCuratedMedications(ctx.db, { ...quiet, ...options });
}

/** A database as it stands on an install that has never seen 0081. */
async function oldInstall(label) {
    const ctx = await createTestDb({ seed: true, label });
    open.push(ctx);
    const payload = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
    const dataPath = path.join(ctx.dir, 'old-names.json');
    fs.writeFileSync(dataPath, JSON.stringify({
        ...payload,
        rows: payload.rows.map((r) => ({ ...r, treatment_name: OLD_NAME_OF[r.treatment_name] ?? r.treatment_name })),
    }));
    await seed(ctx, { dataPath });
    return ctx;
}

const TABLES = ['treatment_effects', 'medications', 'case_treatments', 'treatment_orders', 'session_settings', 'custom_drug_group_items'];
const dump = async (ctx) => Object.fromEntries(await Promise.all(
    TABLES.map(async (table) => [table, await ctx.all(`SELECT * FROM ${table} ORDER BY rowid`)]),
));
const count = async (ctx, sql, params = []) => (await ctx.get(sql, params)).n;
const effectsNamed = (ctx, names) => count(ctx, `SELECT COUNT(*) AS n FROM treatment_effects WHERE is_active = 1 AND treatment_name IN (${listed(names)})`, names);
const idOf = async (ctx, table, column, value, route) => (await ctx.get(
    `SELECT id FROM ${table} WHERE ${column} = ? ${route ? 'AND route = ?' : ''}`, route ? [value, route] : [value],
))?.id;

async function addSession(ctx, { caseId, snapshot }) {
    const sessionId = (await ctx.run(`INSERT INTO sessions (case_id, user_id, student_name, tenant_id) VALUES (?, 1, 's', 1)`, [caseId])).lastID;
    await ctx.run('INSERT INTO session_settings (session_id, case_id, user_id, settings_snapshot, tenant_id) VALUES (?, ?, 1, ?, 1)', [sessionId, caseId, snapshot]);
    return sessionId;
}
const snapshotOf = async (ctx, sessionId) => (await ctx.get('SELECT settings_snapshot AS s FROM session_settings WHERE session_id = ?', [sessionId])).s;
const addTreatment = (ctx, caseId, type, name, medicationId = null) => ctx.run(
    `INSERT INTO case_treatments (case_id, treatment_type, treatment_name, medication_id, is_expected, points_if_ordered, tenant_id) VALUES (?, ?, ?, ?, 1, 5, 1)`,
    [caseId, type, name, medicationId],
);
const addOrder = async (ctx, sessionId, type, item, medicationId = null) => (await ctx.run(
    `INSERT INTO treatment_orders (session_id, treatment_type, treatment_item, medication_id, points_awarded, tenant_id) VALUES (?, ?, ?, ?, 5, 1)`,
    [sessionId, type, item, medicationId],
)).lastID;
const addCase = async (ctx) => (await ctx.run(`INSERT INTO cases (name, system_prompt, config, tenant_id) VALUES ('c', 'p', '{}', 1)`)).lastID;

describe('the lists', () => {
    const block = (table) => MIGRATION.match(new RegExp(`INSERT INTO ${table} [^;]*;`))[0];

    it('the migration and the import use the same names and codes', () => {
        const names = [...block('retired_names').matchAll(/\('([^']+)', '([^']+)'\)/g)].map((m) => [m[1], m[2]]);
        expect(names).toEqual(Object.entries(RETIRED_TREATMENT_NAMES));
        const codes = [...block('retired_codes').matchAll(/\('([^']+)', '([^']+)', '([^']+)'\)/g)].map((m) => [m[1], m[2], m[3]]);
        expect(codes.map(([old, now]) => [old, now])).toEqual(Object.entries(RETIRED_MEDICATION_CODES));
        expect(new Set(codes.map((c) => c[2]))).toEqual(new Set(Object.values(RETIRED_TREATMENT_NAMES)));
    });
});

describe('an existing install', () => {
    let ctx; let caseId; let sessionId; let before; let after;
    const rubric = [
        { treatment_type: 'medication', treatment_name: 'Aspirin', is_expected: 1, points_if_ordered: 10 },
        { treatment_type: 'medication', treatment_name: 'Albuterol', is_expected: true, points_if_ordered: 1.5, feedback_if_missed: 'Say "albuterol" — ü', custom_effect_override: '{"hr_effect":5}', nothing: null },
        { treatment_type: 'oxygen', treatment_name: 'Albuterol' },
        { treatment_type: 'medication', treatment_name: 'Penicillin G' },
    ];
    const LEFT_ALONE = ['{"case_treatments": [{"treatment_type":"medication","treatment_name":"Albuterol"}', '{"case_treatments": ["Albuterol", {"treatment_type":"medication","treatment_name":"Albuterol"}]}', '{"llm": {"model": "Albuterol"}}', null];
    let leftAlone;

    beforeAll(async () => {
        ctx = await oldInstall('treatment-names-old');
        caseId = await addCase(ctx);
        await Promise.all(OLD_NAMES.map((name) => addTreatment(ctx, caseId, 'medication', name)));
        await addTreatment(ctx, caseId, 'medication', 'Acetaminophen 1 g by mouth');
        await addTreatment(ctx, caseId, 'nursing', 'Acetaminophen');
        sessionId = await addSession(ctx, { caseId, snapshot: JSON.stringify({ llm: { model: 'm' }, case_treatments: rubric, case_treatments_snapshot_at: 't' }) });
        await Promise.all(OLD_NAMES.map((name) => addOrder(ctx, sessionId, 'medication', name)));
        await addOrder(ctx, sessionId, 'medication', 'acetaminophen');
        leftAlone = await Promise.all(LEFT_ALONE.map((snapshot) => addSession(ctx, { caseId, snapshot })));
        // A row a teacher added under an old name, on a route the list does not have.
        await ctx.run(`INSERT INTO treatment_effects (treatment_type, treatment_name, route, scope, tenant_id, created_by) VALUES ('medication', 'Acetaminophen', 'rectal', 'tenant', 2, 1)`);
        await ctx.run(`INSERT INTO medications (medication_code, generic_name, route, scope, tenant_id, created_by) VALUES ('tenant-1-x', 'Acetaminophen', 'rectal', 'tenant', 2, 1)`);
        before = await dump(ctx);
        await ctx.exec(MIGRATION);
        after = await dump(ctx);
    }, 60_000);

    it('starts from the old state, with the codes the seeder makes', async () => {
        expect(before.treatment_effects.filter((r) => OLD_NAMES.includes(r.treatment_name))).toHaveLength(13);
        expect(before.medications.map((r) => r.medication_code).filter((code) => OLD_CODES.includes(code)).sort()).toEqual([...OLD_CODES].sort());
    });

    it('renames the stored rows in place: same rows, same ids, only the name and the code differ', () => {
        const renamed = (row, column) => ({ ...row, [column]: RETIRED_TREATMENT_NAMES[row[column]] ?? row[column] });
        expect(after.treatment_effects).toEqual(before.treatment_effects.map((r) => renamed(r, 'treatment_name')));
        expect(after.medications).toEqual(before.medications.map((r) => (OLD_CODES.includes(r.medication_code)
            ? { ...renamed(r, 'generic_name'), medication_code: RETIRED_MEDICATION_CODES[r.medication_code] } : r)));
        expect(after.case_treatments).toEqual(before.case_treatments.map((r) => (r.treatment_type === 'medication' ? renamed(r, 'treatment_name') : r)));
        expect(after.treatment_orders).toEqual(before.treatment_orders.map((r) => renamed(r, 'treatment_item')));
    });

    it('renames the list a running session keeps, in order, and nothing else in it', async () => {
        const named = (item, name) => ({ ...item, treatment_name: name });
        expect(JSON.parse(await snapshotOf(ctx, sessionId))).toEqual({
            llm: { model: 'm' }, case_treatments_snapshot_at: 't',
            case_treatments: [rubric[0], named(rubric[1], 'Salbutamol'), rubric[2], named(rubric[3], 'Benzylpenicillin')],
        });
        expect(await Promise.all(leftAlone.map((id) => snapshotOf(ctx, id)))).toEqual(LEFT_ALONE);
    });

    it('every medication a case or an order names finds an active row', async () => {
        const unresolved = await ctx.all(`
            SELECT treatment_name AS name FROM case_treatments WHERE treatment_type = 'medication'
               AND treatment_name NOT IN (SELECT treatment_name FROM treatment_effects WHERE is_active = 1)
            UNION SELECT treatment_item FROM treatment_orders
             WHERE treatment_item NOT IN (SELECT treatment_name FROM treatment_effects WHERE is_active = 1)`);
        expect(unresolved.map((r) => r.name).sort()).toEqual(['Acetaminophen 1 g by mouth', 'acetaminophen']);
    });

    it('running it again changes nothing', async () => {
        await ctx.exec(MIGRATION);
        expect(await dump(ctx)).toEqual(after);
    });

    it('the seeders then land on the renamed rows: no second row, codes and class corrected', async () => {
        await seed(ctx);
        const now = await dump(ctx);
        expect(now.treatment_effects.map((r) => [r.id, r.treatment_name, r.route])).toEqual(after.treatment_effects.map((r) => [r.id, r.treatment_name, r.route]));
        expect(now.medications.map((r) => [r.id, r.medication_code])).toEqual(after.medications.map((r) => [r.id, r.medication_code]));
        expect(await effectsNamed(ctx, OLD_NAMES)).toBe(0);
        expect(await ctx.get(`SELECT generic_name, drug_class FROM medications WHERE medication_code = 'cur-benzylpenicillin-iv'`))
            .toEqual({ generic_name: 'Benzylpenicillin', drug_class: 'Penicillin' });
    });

    // The code needs no migration: both seeders write it on every start.
    it('a wrong code already stored is corrected by the next start, in both tables', async () => {
        await ctx.run(`UPDATE treatment_effects SET rxcui = '1827' WHERE treatment_name = 'Calcium gluconate'`);
        await ctx.run(`UPDATE medications SET rxcui = '1827' WHERE generic_name = 'Calcium gluconate'`);
        await seed(ctx);
        expect(await ctx.get(`SELECT e.rxcui AS effect, m.rxcui AS medication FROM treatment_effects e JOIN medications m ON m.id = e.medication_id WHERE e.treatment_name = 'Calcium gluconate'`))
            .toEqual({ effect: '1908', medication: '1908' });
    });
});

describe('where the new name is already taken', () => {
    let ctx; let ids; let before; let caseId; let sessionId;

    beforeAll(async () => {
        ctx = await oldInstall('treatment-names-taken');
        const oldEffect = await idOf(ctx, 'treatment_effects', 'treatment_name', 'Acetaminophen', 'IV');
        const oldDrug = await idOf(ctx, 'medications', 'medication_code', 'cur-acetaminophen-iv');
        // Another tenant's own row, switched off, holds the name on the same route.
        const newEffect = (await ctx.run(`INSERT INTO treatment_effects (treatment_type, treatment_name, route, scope, tenant_id, created_by, is_active) VALUES ('medication', 'Paracetamol', 'IV', 'tenant', 2, 1, 0)`)).lastID;
        const newDrug = (await ctx.run(`INSERT INTO medications (medication_code, generic_name, route, is_active, deleted_at) VALUES ('cur-paracetamol-iv', 'Paracetamol', 'iv', 0, '2026-01-01')`)).lastID;
        // Two rows that people added, one under each name, on one route.
        const ownOld = (await ctx.run(`INSERT INTO treatment_effects (treatment_type, treatment_name, route, scope, tenant_id, created_by) VALUES ('medication', 'Rifampin', 'IV', 'tenant', 1, 1)`)).lastID;
        const ownNew = (await ctx.run(`INSERT INTO treatment_effects (treatment_type, treatment_name, route, scope, tenant_id, created_by) VALUES ('medication', 'Rifampicin', 'IV', 'tenant', 2, 1)`)).lastID;
        ids = { oldEffect, oldDrug, newEffect, newDrug, ownOld, ownNew };
        caseId = await addCase(ctx);
        await addTreatment(ctx, caseId, 'medication', 'Acetaminophen', oldDrug);
        sessionId = await addSession(ctx, { caseId, snapshot: JSON.stringify({ case_treatments: [{ treatment_type: 'medication', treatment_name: 'Acetaminophen' }] }) });
        await addOrder(ctx, sessionId, 'medication', 'Acetaminophen', oldDrug);
        const both = (await ctx.run(`INSERT INTO custom_drug_groups (name, scope, tenant_id) VALUES ('both', 'platform', 1)`)).lastID;
        const one = (await ctx.run(`INSERT INTO custom_drug_groups (name, scope, tenant_id) VALUES ('one', 'platform', 1)`)).lastID;
        await ctx.run('INSERT INTO custom_drug_group_items (group_id, medication_id) VALUES (?, ?), (?, ?), (?, ?)', [both, oldDrug, both, newDrug, one, oldDrug]);
        ids = { ...ids, both, one };
        before = await dump(ctx);
        await ctx.exec(MIGRATION);
        await seed(ctx);
    }, 60_000);

    it('switches the old seeded row off, makes the standing one visible to everyone, and removes nothing', async () => {
        const now = await dump(ctx);
        TABLES.forEach((table) => expect(now[table].length, table).toBe(before[table].length));
        expect(await ctx.get('SELECT treatment_name, is_active FROM treatment_effects WHERE id = ?', [ids.oldEffect])).toEqual({ treatment_name: 'Acetaminophen', is_active: 0 });
        expect(await ctx.get('SELECT treatment_name, is_active, scope, medication_id FROM treatment_effects WHERE id = ?', [ids.newEffect]))
            .toEqual({ treatment_name: 'Paracetamol', is_active: 1, scope: 'platform', medication_id: ids.newDrug });
        expect(await ctx.get('SELECT medication_code, is_active FROM medications WHERE id = ?', [ids.oldDrug])).toEqual({ medication_code: 'cur-acetaminophen-iv', is_active: 0 });
        expect(await ctx.get('SELECT generic_name, is_active, deleted_at FROM medications WHERE id = ?', [ids.newDrug])).toEqual({ generic_name: 'Paracetamol', is_active: 1, deleted_at: null });
        expect(await count(ctx, `SELECT COUNT(*) AS n FROM treatment_effects WHERE is_active = 1 AND created_by IS NULL AND treatment_name IN (${listed(OLD_NAMES)})`, OLD_NAMES)).toBe(0);
        expect(await count(ctx, `SELECT COUNT(*) AS n FROM medications WHERE is_active = 1 AND is_curated = 1 AND generic_name IN (${listed(OLD_NAMES)})`, OLD_NAMES)).toBe(0);
    });

    it('the other route of the same drug is still renamed', async () => {
        expect(await idOf(ctx, 'treatment_effects', 'treatment_name', 'Paracetamol', 'oral'))
            .toBe(before.treatment_effects.find((r) => r.treatment_name === 'Acetaminophen' && r.route === 'oral').id);
    });

    it('moves every reference to the standing rows', async () => {
        expect(await ctx.get('SELECT treatment_name, medication_id FROM case_treatments WHERE case_id = ?', [caseId])).toEqual({ treatment_name: 'Paracetamol', medication_id: ids.newDrug });
        expect(await ctx.get('SELECT treatment_item, medication_id FROM treatment_orders WHERE session_id = ?', [sessionId])).toEqual({ treatment_item: 'Paracetamol', medication_id: ids.newDrug });
        expect(JSON.parse(await snapshotOf(ctx, sessionId)).case_treatments[0].treatment_name).toBe('Paracetamol');
        expect((await ctx.all('SELECT medication_id AS m FROM custom_drug_group_items WHERE group_id = ?', [ids.one])).map((r) => r.m)).toEqual([ids.newDrug]);
        expect((await ctx.all('SELECT medication_id AS m FROM custom_drug_group_items WHERE group_id = ?', [ids.both])).map((r) => r.m).sort()).toEqual([ids.oldDrug, ids.newDrug].sort());
    });

    it('leaves two rows that people added as they were', async () => {
        const own = (rows) => rows.filter((r) => [ids.ownOld, ids.ownNew].includes(r.id));
        expect(own((await dump(ctx)).treatment_effects)).toEqual(own(before.treatment_effects));
    });
});

describe('a fresh install', () => {
    let ctx;
    beforeAll(async () => {
        ctx = await createTestDb({ seed: true, label: 'treatment-names-fresh' });
        open.push(ctx);
        await seed(ctx);
    }, 60_000);

    it('has every new name and code from the seeders, and the migration changes nothing', async () => {
        const before = await dump(ctx);
        expect(await effectsNamed(ctx, OLD_NAMES)).toBe(0);
        expect(await effectsNamed(ctx, Object.values(RETIRED_TREATMENT_NAMES))).toBe(12);
        const codes = Object.values(RETIRED_MEDICATION_CODES);
        expect(await count(ctx, `SELECT COUNT(*) AS n FROM medications WHERE medication_code IN (${listed(codes)})`, codes)).toBe(12);
        await ctx.exec(MIGRATION);
        expect(await dump(ctx)).toEqual(before);
    });
});

describe('a case package made before the rename', () => {
    let dbAdapter; let prepareCaseRelated;
    beforeAll(async () => {
        const ctx = await createTestDb({ seed: true, label: 'treatment-names-import' });
        open.push(ctx);
        process.env.ROHY_DB = ctx.dbPath;
        process.env.JWT_SECRET = process.env.JWT_SECRET || 'treatment-names-tests';
        ({ default: dbAdapter } = await import('../../server/dbAdapter.js'));
        const { dbReady } = await import('../../server/db.js');
        await dbReady;
        ({ prepareCaseRelated } = await import('../../server/services/caseTransfer.js'));
    }, 60_000);

    // Regression lock: an imported case kept "Acetaminophen", which no longer names anything a learner can order
    it('arrives under the current names, linked to the right medication', async () => {
        const treatment = (treatment_name, medication = null, treatment_type = 'medication') => ({ treatment_type, treatment_name, medication });
        const old = OLD_NAMES.map((name) => treatment(name));
        const plan = await prepareCaseRelated({
            tenant: 1,
            related: {
                agents: [], investigations: [],
                treatments: [
                    ...old,
                    treatment('Acetaminophen', { medication_code: 'cur-acetaminophen-oral', generic_name: 'Acetaminophen' }),
                    treatment('Acetaminophen', { medication_code: null, generic_name: 'Acetaminophen' }),
                    treatment('Acetaminophen 1 g by mouth'), treatment('Acetaminophen', null, 'nursing'), treatment('Paracetamol'),
                ],
            },
        });
        expect(plan.warnings).toEqual([]);
        expect(plan.treatments.map(({ t }) => t.treatment_name)).toEqual([
            ...Object.values(RETIRED_TREATMENT_NAMES), 'Paracetamol', 'Paracetamol', 'Acetaminophen 1 g by mouth', 'Acetaminophen', 'Paracetamol',
        ]);
        const linked = plan.treatments.slice(old.length, old.length + 2).map((p) => p.medicationId);
        const oral = await dbAdapter.get(`SELECT id FROM medications WHERE medication_code = 'cur-paracetamol-oral'`, []);
        expect(linked[0]).toBe(oral.id);
        expect((await dbAdapter.get('SELECT generic_name FROM medications WHERE id = ?', [linked[1]])).generic_name).toBe('Paracetamol');
    });
});
