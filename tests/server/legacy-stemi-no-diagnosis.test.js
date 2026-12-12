// Regression lock: the original STEMI case (kept beside v2 on an install where an educator had edited it) still opened the patient's instructions with "experiencing an acute myocardial infarction (STEMI)" — 0077 corrected the other eight seeded cases and missed this one
//
// Migration 0078 on a throwaway sqlite file, with the old and new prompts read
// back out of the migration's own statements; then the boot upgrader, which
// must still recognise a corrected prompt as a never-edited case.

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb } from '../utils/seedDb.js';
import { STEMI_V2_CASE } from '../../server/seeders/stemiV2.js';
import {
    LEGACY_STEMI_NAME, LEGACY_STEMI_SYSTEM_PROMPT, LEGACY_STEMI_SYSTEM_PROMPT_2026_07,
    LEGACY_STEMI_SYSTEM_PROMPT_NO_DIAGNOSIS, LEGACY_STEMI_SYSTEM_PROMPT_2026_07_NO_DIAGNOSIS,
    LEGACY_STEMI_OPENING_NO_DIAGNOSIS, LEGACY_STEMI_SYSTEM_PROMPTS,
} from '../../server/seeders/stemiLegacy.js';

const MIGRATION = fs.readFileSync(
    path.resolve(__dirname, '../../migrations/0078_legacy_stemi_no_diagnosis.sql'), 'utf8',
);
const unquote = (sqlText) => sqlText.replace(/''/g, "'");
const UPDATES = [...MIGRATION.matchAll(/^UPDATE cases SET system_prompt = '((?:[^']|'')*)' WHERE system_prompt = '((?:[^']|'')*)';$/gm)]
    .map((m) => ({ next: unquote(m[1]), old: unquote(m[2]) }));
const DIAGNOSIS = /myocardial|infarct|STEMI|heart attack/i;
const opening = (prompt) => prompt.split('\n\n')[0];
const tail = (prompt) => prompt.slice(prompt.indexOf('\n\n'));

let testDb;
let dbAdapter;
let upgradeStemiCaseForTenant;

const insertCase = async (tenant, name, prompt) => (await dbAdapter.run(
    `INSERT INTO cases (name, system_prompt, config, version, is_default, is_available, tenant_id) VALUES (?, ?, ?, 1, 1, 1, ?)`,
    [name, prompt, JSON.stringify({ patient_name: 'John Martinez' }), tenant],
)).lastID;
const promptOf = async (id) => (await dbAdapter.get('SELECT system_prompt FROM cases WHERE id = ?', [id])).system_prompt;

beforeAll(async () => {
    testDb = await createTestDb({ seed: true, label: 'legacy-stemi-no-diagnosis' });
    process.env.ROHY_DB = testDb.dbPath;
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'legacy-stemi-no-diagnosis-tests';
    ({ default: dbAdapter } = await import('../../server/dbAdapter.js'));
    const { dbReady } = await import('../../server/db.js');
    await dbReady;
    ({ upgradeStemiCaseForTenant } = await import('../../server/seedStemiCase.js'));
}, 60_000);

afterAll(async () => {
    await testDb?.cleanup();
});

describe('migration 0078 (the original STEMI case)', () => {
    it('matches both shipped prompts and writes the corrected ones the upgrader lists', () => {
        expect(UPDATES).toEqual([
            { old: LEGACY_STEMI_SYSTEM_PROMPT, next: LEGACY_STEMI_SYSTEM_PROMPT_NO_DIAGNOSIS },
            { old: LEGACY_STEMI_SYSTEM_PROMPT_2026_07, next: LEGACY_STEMI_SYSTEM_PROMPT_2026_07_NO_DIAGNOSIS },
        ]);
        expect(LEGACY_STEMI_SYSTEM_PROMPTS).toEqual(expect.arrayContaining(UPDATES.flatMap((u) => [u.old, u.next])));
    });

    it('the opening no longer names the diagnosis, says he does not know, and nothing else changes', () => {
        expect(UPDATES.filter((u) => !DIAGNOSIS.test(opening(u.old)))).toEqual([]);
        expect(UPDATES.map((u) => opening(u.next))).toEqual([LEGACY_STEMI_OPENING_NO_DIAGNOSIS, LEGACY_STEMI_OPENING_NO_DIAGNOSIS]);
        expect(DIAGNOSIS.test(LEGACY_STEMI_OPENING_NO_DIAGNOSIS)).toBe(false);
        expect(LEGACY_STEMI_OPENING_NO_DIAGNOSIS).toMatch(/do not know/);
        expect(UPDATES.filter((u) => tail(u.old) !== tail(u.next))).toEqual([]);
    });

    it('corrects a case that carries a shipped prompt, keeps an educator edit, and is a no-op the second time', async () => {
        const shipped = await Promise.all(UPDATES.map((u, i) => insertCase(20 + i, LEGACY_STEMI_NAME, u.old)));
        const renamed = await insertCase(22, 'My chest pain case', UPDATES[1].old);
        const edited = await insertCase(23, LEGACY_STEMI_NAME, `${UPDATES[1].old}\nEDUCATOR NOTE`);

        await testDb.exec(MIGRATION);

        expect(await Promise.all(shipped.map(promptOf))).toEqual(UPDATES.map((u) => u.next));
        expect(await promptOf(renamed)).toBe(UPDATES[1].next);
        expect(await promptOf(edited)).toBe(`${UPDATES[1].old}\nEDUCATOR NOTE`);

        const before = await dbAdapter.all('SELECT id, system_prompt FROM cases ORDER BY id', []);
        await testDb.exec(MIGRATION);
        expect(await dbAdapter.all('SELECT id, system_prompt FROM cases ORDER BY id', [])).toEqual(before);
    });

    it('a corrected, never-edited case is still upgraded to v2 in place', async () => {
        const ids = await Promise.all(UPDATES.map((u, i) => insertCase(30 + i, LEGACY_STEMI_NAME, u.next)));
        expect(await upgradeStemiCaseForTenant(30)).toBe('in_place');
        expect(await upgradeStemiCaseForTenant(31)).toBe('in_place');
        expect(await Promise.all(ids.map(promptOf))).toEqual([STEMI_V2_CASE.system_prompt, STEMI_V2_CASE.system_prompt]);
    });
});
