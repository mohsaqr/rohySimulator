// Regression lock: eight of the nine built-in cases told the patient its own diagnosis in the first line of its instructions ("with diabetic ketoacidosis (DKA)", "experiencing a heart attack"), and three greetings opened with a stage direction the voice read aloud
//
// Two halves. The seeders: what a NEW install is given. Migration 0077: what an
// install seeded before the fix is corrected to — exercised on a throwaway
// sqlite file with the old values read back out of the migration's own WHERE
// clauses, so the test matches exactly what the migration matches.

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb } from '../utils/seedDb.js';
import { defaultCases } from '../../server/seeders/cases.js';

const MIGRATION = fs.readFileSync(
    path.resolve(__dirname, '../../migrations/0077_seeded_patients_no_diagnosis.sql'), 'utf8',
);
const unquote = (sqlText) => sqlText.replace(/''/g, "'");
const PROMPT_UPDATES = [...MIGRATION.matchAll(/^UPDATE cases SET system_prompt = '((?:[^']|'')*)' WHERE system_prompt = '((?:[^']|'')*)';$/gm)]
    .map((m) => ({ next: unquote(m[1]), old: unquote(m[2]) }));
const GREETING_UPDATES = [...MIGRATION.matchAll(/json_set\(config, '\$\.greeting', '((?:[^']|'')*)'\) WHERE .* END = '((?:[^']|'')*)';$/gm)]
    .map((m) => ({ next: unquote(m[1]), old: unquote(m[2]) }));

// What the patient must not be handed: the name of what is wrong with them.
// (Sarah Thompson's own long-standing asthma is history she knows; "exacerbation" is the diagnosis.)
const DIAGNOSIS = /sepsis|septic|ketoacidosis|\bDKA\b|exacerbation|\bstroke\b|\bMCA\b|experiencing a heart attack|myocardial|STEMI|anaphylaktische Reaktion durchmacht|cursando una cetoacidosis|ictus ischemico|ictus/i;
const DOES_NOT_KNOW = /do not know|don't know|weißt nicht|no sabes|non sai/i;
const STAGE_DIRECTION = /\*[^*]+\*/;

let testDb;
let dbAdapter;
let LANGUAGE_CASES;

beforeAll(async () => {
    testDb = await createTestDb({ seed: false, label: 'seeded-no-diagnosis' });
    process.env.ROHY_DB = testDb.dbPath;
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'seeded-no-diagnosis-tests';
    ({ default: dbAdapter } = await import('../../server/dbAdapter.js'));
    const { dbReady } = await import('../../server/db.js');
    await dbReady;
    ({ LANGUAGE_CASES } = await import('../../server/seedLanguageCases.js'));
}, 60_000);

afterAll(async () => {
    await testDb?.cleanup();
});

const opening = (prompt) => prompt.split(/\n\n|PRESENTATION|COMPORTAMIENTO/)[0];
// cases.js stores each config as the JSON text it inserts; seedLanguageCases.js keeps objects.
const configOf = (c) => (typeof c.config === 'string' ? JSON.parse(c.config) : c.config) || {};

describe('the seeded cases (new installs)', () => {
    it('no patient is told its diagnosis, and every one is told it does not know', () => {
        const all = [...defaultCases, ...LANGUAGE_CASES];
        expect(all).toHaveLength(9);
        const told = all.filter((c) => DIAGNOSIS.test(opening(c.system_prompt))).map((c) => c.name);
        expect(told).toEqual([]);
        const unsure = all.filter((c) => !DOES_NOT_KNOW.test(c.system_prompt)).map((c) => c.name);
        expect(unsure).toEqual([]);
    });

    it('no greeting carries a stage direction', () => {
        const greetings = [...defaultCases, ...LANGUAGE_CASES]
            .flatMap((c) => [c.greeting, configOf(c).greeting])
            .filter(Boolean);
        expect(greetings.length).toBeGreaterThanOrEqual(4);
        expect(greetings.filter((g) => STAGE_DIRECTION.test(g))).toEqual([]);
    });

    it('the seeders carry exactly the text the migration writes', () => {
        const prompts = [...defaultCases, ...LANGUAGE_CASES].map((c) => c.system_prompt);
        expect(PROMPT_UPDATES).toHaveLength(8);
        expect(PROMPT_UPDATES.filter((u) => !prompts.includes(u.next))).toEqual([]);
        const greetings = [...defaultCases, ...LANGUAGE_CASES].map((c) => configOf(c).greeting);
        expect(GREETING_UPDATES).toHaveLength(3);
        expect(GREETING_UPDATES.filter((u) => !greetings.includes(u.next))).toEqual([]);
    });
});

describe('migration 0077 (installs seeded before the fix)', () => {
    const insertCase = (name, prompt, config) => dbAdapter.run(
        `INSERT INTO cases (name, description, system_prompt, config, tenant_id) VALUES (?, 'd', ?, ?, 1)`,
        [name, prompt, config],
    );
    const byName = (name) => dbAdapter.get(`SELECT system_prompt, config FROM cases WHERE name = ?`, [name]);

    it('the old values it matches are the ones that named the diagnosis and carried the stage direction', () => {
        expect(PROMPT_UPDATES.filter((u) => !DIAGNOSIS.test(opening(u.old)))).toEqual([]);
        expect(PROMPT_UPDATES.filter((u) => DIAGNOSIS.test(opening(u.next)))).toEqual([]);
        expect(GREETING_UPDATES.filter((u) => !STAGE_DIRECTION.test(u.old))).toEqual([]);
        expect(GREETING_UPDATES.filter((u) => STAGE_DIRECTION.test(u.next))).toEqual([]);
    });

    it('changes only the opening of each prompt', () => {
        // Everything after the first paragraph break (or, for the one-paragraph
        // Spanish prompt, after its behaviour heading) is the text that shipped.
        const tail = (prompt) => prompt.slice(prompt.search(/\n\n|COMPORTAMIENTO/));
        expect(PROMPT_UPDATES.filter((u) => tail(u.old) !== tail(u.next)).map((u) => u.old.slice(0, 40))).toEqual([]);
    });

    it('corrects shipped text in place, keeps an educator edit, and leaves the rest of the config alone', async () => {
        const config = (greeting) => JSON.stringify({ patient_name: 'P', greeting, initialVitals: { hr: 108 } });
        await Promise.all(PROMPT_UPDATES.map((u, i) => insertCase(`old-${i}`, u.old, '{}')));
        await insertCase('renamed copy', PROMPT_UPDATES[0].old, '{}');
        await insertCase('educator prompt', `${PROMPT_UPDATES[0].old}\nEDUCATOR NOTE`, config(GREETING_UPDATES[0].old));
        await insertCase('educator greeting', 'p', config(`${GREETING_UPDATES[1].old} EDITED`));
        await insertCase('shipped greeting', 'p', config(GREETING_UPDATES[2].old));
        await insertCase('broken config', 'p', '{not json');

        await testDb.exec(MIGRATION);

        const corrected = await Promise.all(PROMPT_UPDATES.map((_, i) => byName(`old-${i}`)));
        expect(corrected.map((row) => row.system_prompt)).toEqual(PROMPT_UPDATES.map((u) => u.next));
        expect((await byName('renamed copy')).system_prompt).toBe(PROMPT_UPDATES[0].next);

        const educatorPrompt = await byName('educator prompt');
        expect(educatorPrompt.system_prompt).toBe(`${PROMPT_UPDATES[0].old}\nEDUCATOR NOTE`);
        expect(JSON.parse(educatorPrompt.config)).toEqual({ patient_name: 'P', greeting: GREETING_UPDATES[0].next, initialVitals: { hr: 108 } });

        expect(JSON.parse((await byName('educator greeting')).config).greeting).toBe(`${GREETING_UPDATES[1].old} EDITED`);
        expect(JSON.parse((await byName('shipped greeting')).config))
            .toEqual({ patient_name: 'P', greeting: GREETING_UPDATES[2].next, initialVitals: { hr: 108 } });
        expect((await byName('broken config')).config).toBe('{not json');
    });

    it('is a no-op the second time', async () => {
        const before = await dbAdapter.all(`SELECT id, system_prompt, config FROM cases ORDER BY id`, []);
        await testDb.exec(MIGRATION);
        expect(await dbAdapter.all(`SELECT id, system_prompt, config FROM cases ORDER BY id`, [])).toEqual(before);
    });
});
