// The registers held on this server (server/services/registers.js) and the two
// search routes that use them. The fixtures are a few lines of the real files
// with the label sections cut short.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import bcrypt from 'bcrypt';
import sqlite3 from 'sqlite3';
import { chooseLabel, createRegisters, normalise } from '../../server/services/registers.js';
import { searchRxNorm } from '../../server/services/rxnormProxy.js';
import { searchOpenFda } from '../../server/services/openfdaProxy.js';
import { searchLoinc } from '../../server/services/loincProxy.js';
import { cacheClear, getFetch, setFetch } from '../../server/services/proxyCache.js';
import { startTestServer } from '../utils/startTestServer.js';

const FIXTURES = path.resolve(import.meta.dirname, '..', 'fixtures', 'registers');
const FILES = {
    rxnorm: 'rxnorm_prescribable.jsonl.gz',
    fda_labels: 'fda_labels.part01.jsonl.gz',
    loinc: 'loinc.jsonl.gz',
};
const linesOf = (name) => fs.readFileSync(path.join(FIXTURES, `${name}.jsonl`), 'utf8');
const countOf = (name) => linesOf(name).trim().split('\n').length;
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const install = (dir, name, text = linesOf(name)) => {
    const file = path.join(dir, FILES[name]);
    fs.writeFileSync(file, zlib.gzipSync(text));
    return file;
};
const names = (hits) => hits.map((h) => h.display_name);

let root, dir, indexDir, log, open;
const store = (options = {}) => {
    const registers = createRegisters({ dir, indexDir, log, ...options });
    open.push(registers);
    return registers;
};

beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'rohy-registers-'));
    dir = path.join(root, 'registers');
    indexDir = path.join(root, 'index');
    fs.mkdirSync(dir);
    fs.mkdirSync(indexDir);
    log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    open = [];
});
afterEach(async () => {
    await Promise.all(open.map((r) => r.close()));
    fs.rmSync(root, { recursive: true, force: true });
});

describe('RxNorm on this server', () => {
    beforeEach(() => { install(dir, 'rxnorm'); });

    it('puts the ingredient first for the beginning of its name', async () => {
        const hits = await store().search('rxnorm', 'aspir');
        expect(hits[0]).toMatchObject({ rxcui: '1191', display_name: 'aspirin', tty: 'IN' });
        // Several ingredients before one product, although its name is shorter.
        expect(names(hits)).toEqual(['aspirin', 'aspirin / caffeine', 'aspirin 81 MG Oral Tablet', 'aspirin Pill']);
    });

    // [title, the word that found it] of each hit.
    const shown = (hits) => hits.map((h) => [h.display_name, h.found_by]);

    it('shows a drug by its international name, and finds it by that name at once', async () => {
        const registers = store();
        const hits = await registers.search('rxnorm', 'paracetamol');
        expect(shown(hits)).toEqual([['paracetamol', null], ['paracetamol 500 MG Oral Tablet', null], ['oxycodone / paracetamol', null]]);
        expect(hits[0]).toMatchObject({ rxcui: '161', tty: 'IN' });
        expect(shown(await registers.search('rxnorm', 'salbutamol'))).toEqual([['salbutamol', null], ['salbutamol sulfate', null]]);
    });

    it('finds it by the United States name too, and says that this is what matched', async () => {
        const registers = store();
        expect(shown(await registers.search('rxnorm', 'acetaminophen'))).toEqual([
            ['paracetamol', 'acetaminophen'], ['oxycodone / paracetamol', 'acetaminophen'], ['paracetamol 500 MG Oral Tablet', 'acetaminophen'],
        ]);
        expect(shown(await registers.search('rxnorm', 'acetam 500'))).toEqual([['paracetamol 500 MG Oral Tablet', 'acetaminophen']]);
        expect(shown(await registers.search('rxnorm', 'albuterol sulf'))).toEqual([['salbutamol sulfate', 'albuterol']]);
    });

    it('leads from a brand to its own ingredient, and from a combination\'s brand to the combination only', async () => {
        const registers = store();
        expect(shown(await registers.search('rxnorm', 'lipitor'))).toEqual([['atorvastatin', 'Lipitor']]);
        expect(shown(await registers.search('rxnorm', 'tylenol'))).toEqual([['paracetamol', 'Tylenol']]);
        expect(shown(await registers.search('rxnorm', 'percocet'))).toEqual([['oxycodone / paracetamol', 'Percocet']]);
    });

    it('carries no brand name, maker or United States name on a hit but in `found_by`', async () => {
        install(dir, 'fda_labels');
        const registers = store();
        const brands = [...linesOf('rxnorm').trim().split('\n'), ...linesOf('fda_labels').trim().split('\n')].map(JSON.parse)
            .flatMap((e) => [...(e.brands ?? []), e.manufacturer]).filter((name) => name && !/^(acetaminophen|ibuprofen|warfarin|glyburide|oxycodone|atorvastatin)/i.test(name));
        for (const query of ['tylenol', 'acetaminophen', 'lipitor', 'percocet', 'glyburide']) {
            const hits = [...await registers.search('rxnorm', query), ...await registers.search('openfda', query)];
            expect(hits.length, query).toBeGreaterThan(0);
            const texts = ['found_by', 'indications', 'contraindications', 'side_effects', 'boxed_warning', 'warnings'];
            for (const hit of hits) {
                expect(hit.found_by.toLowerCase(), query).toContain(query);
                expect(hit).not.toHaveProperty('synonym');
                const text = JSON.stringify(Object.fromEntries(Object.entries(hit).filter(([key]) => !texts.includes(key))));
                expect(text).not.toMatch(/acetaminophen|glyburide/i);
                expect(brands.filter((name) => text.includes(name))).toEqual([]);
            }
        }
    });

    it('puts the exact name before longer ones, and drug names before products', async () => {
        expect(names(await store().search('rxnorm', 'atorvastatin'))).toEqual([
            'atorvastatin', 'atorvastatin calcium',
            'atorvastatin 10 MG Oral Tablet',
        ]);
    });

    it('puts a name that begins with the query before one that has it inside', async () => {
        expect(names(await store().search('rxnorm', 'calcium')).slice(0, 2)).toEqual(['calcium carbonate', 'edetate calcium']);
    });

    it('finds the words of a query when they are apart, and nothing when one is missing', async () => {
        const registers = store();
        expect(names(await registers.search('rxnorm', 'aspirin tablet'))).toEqual(['aspirin 81 MG Oral Tablet']);
        expect(await registers.search('rxnorm', 'aspirin injection')).toEqual([]);
    });

    it('answers with the keys the online search answers with', async () => {
        const restore = getFetch();
        setFetch(async (url) => ({
            ok: true,
            json: async () => (String(url).includes('approximateTerm')
                ? { approximateGroup: { candidate: [{ rxcui: '1191', name: 'aspirin', score: '10' }] } }
                : { properties: { rxcui: '1191', name: 'aspirin', tty: 'IN' } }),
        }));
        cacheClear();
        const [online] = await searchRxNorm('aspirin').finally(() => { setFetch(restore); cacheClear(); });
        const [held] = await store().search('rxnorm', 'aspirin');
        expect(Object.keys(held)).toEqual(expect.arrayContaining(Object.keys(online).filter((key) => key !== 'synonym')));
        expect(held).toMatchObject({ external_source: 'rxnorm', external_id: '1191', tty: 'IN' });
    });

    it('invariants: every word of the query begins a word of the hit; case and accents do not matter', async () => {
        const registers = store();
        const entries = new Map(linesOf('rxnorm').trim().split('\n').map(JSON.parse).map((e) => [e.rxcui, e]));
        for (const query of ['a', 'as', 'tylenol', 'oral tablet', '10 mg', 'morphine', 'aspirin tablet', 'mg tablet']) {
            const hits = await registers.search('rxnorm', query, { limit: 50 });
            expect(hits.length, query).toBeGreaterThan(0);
            for (const hit of hits) {
                const entry = entries.get(hit.rxcui);
                const texts = [entry.name, entry.inn, ...(entry.synonyms ?? []), ...(entry.brands ?? [])].map((t) => normalise(t).split(' '));
                expect(texts.some((words) => normalise(query).split(' ').every((q) => words.some((w) => w.startsWith(q)))), `${query} -> ${hit.display_name}`).toBe(true);
            }
            expect(await registers.search('rxnorm', query.toUpperCase(), { limit: 50 })).toEqual(hits);
        }
        expect(await registers.search('rxnorm', 'Áspirin')).toEqual(await registers.search('rxnorm', 'aspirin'));
    });

    it('keeps to the limit, whatever it is given, and takes signs in a query as spaces', async () => {
        const registers = store();
        expect(await registers.search('rxnorm', 'a', { limit: 2 })).toHaveLength(2);
        expect(await registers.search('rxnorm', 'a', { limit: -1 })).toHaveLength(1);
        expect(await registers.search('rxnorm', '%_%')).toEqual([]);
        expect(names(await registers.search('rxnorm', "aspirin' OR 1=1"))).toEqual([]);
    });
});

describe('openFDA labels on this server', () => {
    beforeEach(() => { install(dir, 'fda_labels'); });
    const entry = (test) => linesOf('fda_labels').trim().split('\n').map(JSON.parse).find(test);

    it('takes `warnings` from whichever warning section the label has, word for word', async () => {
        const registers = store();
        const older = entry((e) => e.brand_name === 'ibuprofen');
        const newer = entry((e) => e.brand_name === 'Warfarin Sodium');
        expect(older.warnings_and_cautions).toBeUndefined();
        expect(newer.warnings).toBeUndefined();
        expect((await registers.search('openfda', 'ibuprofen'))[0].warnings).toBe(older.warnings);
        expect((await registers.search('openfda', 'warfarin'))[0]).toMatchObject({
            warnings: newer.warnings_and_cautions,
            boxed_warning: newer.boxed_warning,
            indications: newer.indications_and_usage,
            contraindications: newer.contraindications,
            side_effects: newer.adverse_reactions,
            external_id: newer.set_id,
        });
    });

    it('puts the prescription label before the over-the-counter one', async () => {
        const hits = await store().search('openfda', 'ibuprofen');
        expect(hits.map((h) => h.product_type)).toEqual(['HUMAN PRESCRIPTION DRUG', 'HUMAN OTC DRUG']);
    });

    it('finds a label by a brand of another label it stands for, and by substance', async () => {
        const registers = store();
        const [hit] = await registers.search('openfda', 'lipitor');
        expect(hit).toMatchObject({ display_name: 'atorvastatin calcium trihydrate', route: 'ORAL', found_by: 'Lipitor' });
        // Nine codes of many labels: none is certain to be this product's.
        expect(hit.rxcui).toBeNull();
        expect(hit.rxcuis).toHaveLength(9);
        expect((await registers.search('openfda', 'calcium trihydrate'))[0].external_id).toBe(hit.external_id);
    });

    it('answers with the keys the online search answers with', async () => {
        const restore = getFetch();
        setFetch(async () => ({ ok: true, json: async () => ({ results: [{}] }) }));
        cacheClear();
        const [online] = await searchOpenFda('ibuprofen').finally(() => { setFetch(restore); cacheClear(); });
        const [held] = await store().search('openfda', 'ibuprofen');
        expect(Object.keys(held)).toEqual(expect.arrayContaining(Object.keys(online).filter((key) => !['brand_name', 'manufacturer'].includes(key))));
    });

    it('titles a label by the drug\'s international name, and gives the route that tells two apart', async () => {
        const hits = await store().search('openfda', 'paracetamol');
        expect(hits.map((h) => [h.display_name, h.generic_name, h.route, h.found_by])).toEqual([
            ['paracetamol', 'paracetamol', 'INTRAVENOUS', null],
            ['oxycodone hydrochloride / paracetamol', 'oxycodone hydrochloride / paracetamol', 'ORAL', null],
            ['paracetamol', 'paracetamol', 'ORAL', null],
        ]);
        const [glibenclamide] = await store().search('openfda', 'glyburide');
        expect(glibenclamide).toMatchObject({ display_name: 'glibenclamide', found_by: 'glyburide' });
    });

    it('reads all parts of a register that comes in several files', async () => {
        const lines = linesOf('fda_labels').trim().split('\n');
        install(dir, 'fda_labels', lines.slice(0, 2).join('\n'));
        fs.writeFileSync(path.join(dir, 'fda_labels.part02.jsonl.gz'), zlib.gzipSync(lines.slice(2).join('\n')));
        const onLoaded = vi.fn();
        expect(await store({ onLoaded }).search('openfda', 'warfarin')).toHaveLength(1);
        expect(onLoaded.mock.calls[0][0].rows).toBe(lines.length);
    });
});

describe('the label of a drug', () => {
    const labels = linesOf('join_fda_labels').trim().split('\n').map(JSON.parse);
    const drugs = linesOf('join_rxnorm').trim().split('\n').map(JSON.parse);
    const drug = (name) => drugs.find((e) => e.name === name);
    const detailsOf = (name, registers = store()) => registers.details('rxnorm', drug(name).rxcui);
    const shown = ({ label }) => {
        const entry = labels.find((l) => l.set_id === label?.external_id);
        return entry ? `${entry.brand_name} | ${entry.route}` : null;
    };
    beforeEach(() => {
        install(dir, 'rxnorm', linesOf('join_rxnorm'));
        install(dir, 'fda_labels', linesOf('join_fda_labels'));
    });

    it('is found by the drug\'s own code', async () => {
        const details = await detailsOf('atorvastatin calcium');
        expect(drug('atorvastatin calcium').unii).toEqual(['48A5M73Z4Q']);
        expect(shown(details)).toBe('Lipitor | ORAL');
        install(dir, 'fda_labels', JSON.stringify(labels.find((l) => l.substances === 'ATORVASTATIN')));
        expect(shown(await detailsOf('atorvastatin'))).toBe('Atorvastatin calcium | ORAL');
        // The salt's code is not on that label, and the ingredient's label is not the salt's.
        expect((await detailsOf('atorvastatin calcium')).label).toBeNull();
    });

    it('is found by the code of one of its forms', async () => {
        const { label } = await detailsOf('morphine');
        expect(drug('morphine').unii).not.toContain('X3P646A2J0');
        expect(label).toMatchObject({ display_name: 'morphine sulfate', route: 'ORAL' });
    });

    // Regression lock: the only label with levothyroxine's own code is a
    // homeopathic product; the drug's label names its sodium salt.
    it('is a prescription label before an over-the-counter one, whichever code each has', async () => {
        expect(shown(await detailsOf('levothyroxine'))).toBe('levothyroxine sodium | ORAL');
        // Also when the over-the-counter label stands for more labels.
        const levothyroxine = drug('levothyroxine');
        const [cord, tablet] = ['Thyroxine Cord', 'levothyroxine sodium'].map((name) => labels.find((l) => l.brand_name === name));
        expect(chooseLabel(levothyroxine, [levothyroxine], [{ ...cord, labels: 9999 }, tablet])).toBe(tablet);
        install(dir, 'fda_labels', JSON.stringify(cord));
        expect(shown(await detailsOf('levothyroxine'))).toBe('Thyroxine Cord | ORAL');
    });

    it('is never a combination for one ingredient, nor one ingredient for a combination', async () => {
        const combinations = labels.filter((l) => l.unii.length > 1);
        expect(combinations.map((l) => l.brand_name)).toEqual(expect.arrayContaining(['Caduet', 'NP Thyroid', 'RenThyroid']));
        install(dir, 'fda_labels', combinations.map((l) => JSON.stringify(l)).join('\n'));
        expect((await detailsOf('levothyroxine')).label).toBeNull();
        expect((await detailsOf('atorvastatin')).label).toBeNull();
        expect(shown(await detailsOf('amlodipine / atorvastatin'))).toBe('Caduet | ORAL');
        install(dir, 'fda_labels', labels.filter((l) => l.unii.length === 1).map((l) => JSON.stringify(l)).join('\n'));
        expect((await detailsOf('amlodipine / atorvastatin')).label).toBeNull();
    });

    it('is not taken from a label that has fewer codes than substances', async () => {
        const caduet = labels.find((l) => l.brand_name === 'Caduet');
        install(dir, 'fda_labels', JSON.stringify({ ...caduet, unii: ['48A5M73Z4Q'] }));
        expect((await detailsOf('atorvastatin')).label).toBeNull();
    });

    it('is null when nothing joins, however alike the names are', async () => {
        expect(await detailsOf('ceftriaxone')).toMatchObject({ generic_name: 'ceftriaxone', label: null });
        expect((await detailsOf('aspirin / caffeine')).label).toBeNull();
        install(dir, 'fda_labels', JSON.stringify({ ...labels.find((l) => l.brand_name === 'Lipitor'), unii: ['0000000000'] }));
        expect((await detailsOf('atorvastatin')).label).toBeNull();
        expect((await detailsOf('atorvastatin')).label).toBeNull();
    });

    it('is for the route of the product, and not for another', async () => {
        expect(shown(await detailsOf('levothyroxine sodium 0.025 MG Oral Tablet'))).toBe('levothyroxine sodium | ORAL');
        expect(shown(await detailsOf('1 ML levothyroxine sodium 0.1 MG/ML Injection'))).toBe('Levothyroxine Sodium | INTRAVENOUS');
        expect(shown(await detailsOf('levothyroxine Oral Tablet'))).toBe('levothyroxine sodium | ORAL');
        expect(shown(await detailsOf('levothyroxine Injectable Product'))).toBe('Levothyroxine Sodium | INTRAVENOUS');
        install(dir, 'fda_labels', labels.filter((l) => l.route === 'INTRAVENOUS').map((l) => JSON.stringify(l)).join('\n'));
        expect((await detailsOf('levothyroxine sodium 0.025 MG Oral Tablet')).label).toBeNull();
        // An ingredient is not one product: any route will do when there is no other.
        expect(shown(await detailsOf('levothyroxine'))).toBe('Levothyroxine Sodium | INTRAVENOUS');
    });

    it('invariant: does not depend on the order of the labels; ties go to the lower set id', async () => {
        const levothyroxine = drug('levothyroxine');
        const single = labels.filter((l) => l.unii.length === 1);
        const twin = { ...labels.find((l) => l.labels === 289), set_id: '00000000-twin' };
        const orders = [[...single, twin], [twin, ...single], [...single, twin].reverse()];
        expect(orders.map((list) => chooseLabel(levothyroxine, [levothyroxine], list).set_id)).toEqual(Array(3).fill('00000000-twin'));
        expect(chooseLabel(levothyroxine, [levothyroxine], [])).toBeNull();
    });

    it('comes word for word, with its names and whether it is controlled', async () => {
        const registers = store();
        const entry = labels.find((l) => l.brand_name === 'MS Contin');
        const details = await detailsOf('morphine', registers);
        expect(details).toMatchObject({
            generic_name: 'morphine',
            is_controlled: true,
            label: {
                external_id: entry.set_id,
                boxed_warning: entry.boxed_warning,
                indications: entry.indications_and_usage,
                contraindications: entry.contraindications,
                side_effects: entry.adverse_reactions,
                interactions: entry.drug_interactions,
                ndc_primary: entry.ndc,
            },
        });
        expect(await registers.details('openfda', entry.set_id)).toMatchObject({ is_controlled: true, label: details.label });
        expect(await detailsOf('atorvastatin', registers)).toMatchObject({ generic_name: 'atorvastatin', is_controlled: false });
        expect(details).not.toHaveProperty('brand_names');
        expect(details.label).not.toHaveProperty('manufacturer');
    });

    it('comes with the drug\'s international name: a product\'s is that of its ingredients', async () => {
        const registers = store();
        const nameOf = async (name) => (await detailsOf(name, registers)).generic_name;
        expect(await nameOf('acetaminophen')).toBe('paracetamol');
        expect(await nameOf('acetaminophen / oxycodone')).toBe('oxycodone / paracetamol');
        expect(await nameOf('acetaminophen 325 MG / oxycodone hydrochloride 5 MG Oral Tablet')).toBe('oxycodone / paracetamol');
        // A salt keeps its own name, and is not taken for its base.
        expect(await nameOf('atorvastatin calcium')).toBe('atorvastatin calcium');
        expect((await detailsOf('acetaminophen / oxycodone', registers)).label.display_name).toBe('oxycodone hydrochloride / paracetamol');
        expect((await detailsOf('atorvastatin', registers)).label.drug_class).toBeNull();
    });

    it('says null when the register, or the drug in it, is not there', async () => {
        const registers = store();
        expect(await registers.details('rxnorm', '0')).toBeNull();
        expect(await registers.details('loinc', '2345-7')).toBeNull();
        fs.rmSync(path.join(dir, FILES.fda_labels));
        expect(await detailsOf('atorvastatin')).toMatchObject({ generic_name: 'atorvastatin', label: null });
        fs.rmSync(path.join(dir, FILES.rxnorm));
        expect(await detailsOf('atorvastatin')).toBeNull();
    });

    it('is found in a search by a synonym once labels have them', async () => {
        const [first, ...rest] = labels;
        install(dir, 'fda_labels', [{ ...first, synonyms: ['paracetamol'] }, ...rest].map((l) => JSON.stringify(l)).join('\n'));
        expect((await store().search('openfda', 'paracet')).map((h) => h.external_id)).toEqual([first.set_id]);
    });
});

describe('LOINC on this server', () => {
    it('finds a test by name, short name and code, the more common one first', async () => {
        install(dir, 'loinc');
        const registers = store();
        expect((await registers.search('loinc', 'glucose')).map((h) => h.loinc_code)).toEqual(['2345-7', '2339-0']);
        expect((await registers.search('loinc', 'glucose serpl')).map((h) => h.loinc_code)).toEqual(['2345-7']);
        expect((await registers.search('loinc', '2951-2'))[0]).toEqual({
            external_source: 'loinc', external_id: '2951-2', loinc_code: '2951-2',
            display_name: 'Sodium [Moles/volume] in Serum or Plasma', component: 'Sodium',
            loinc_long_name: 'Sodium [Moles/volume] in Serum or Plasma', ucum_unit: null,
        });
    });

    it('answers with the keys the online search answers with', async () => {
        install(dir, 'loinc');
        const restore = getFetch();
        setFetch(async () => ({ ok: true, json: async () => [1, ['2345-7'], null, [['2345-7', 'Glucose', 'Glucose in Serum', 'mg/dL']]] }));
        cacheClear();
        const [online] = await searchLoinc('glucose').finally(() => { setFetch(restore); cacheClear(); });
        expect(Object.keys((await store().search('loinc', 'glucose'))[0])).toEqual(expect.arrayContaining(Object.keys(online)));
    });
});

describe('a register comes, changes, goes, or is damaged', () => {
    it('says null when the file, or the whole folder, is not there', async () => {
        expect(await store().search('rxnorm', 'aspirin')).toBeNull();
        expect(await store({ dir: path.join(root, 'nowhere') }).search('rxnorm', 'aspirin')).toBeNull();
    });

    it('takes up a file that appears, and lets go of one that is removed, without a restart', async () => {
        const registers = store();
        expect(await registers.search('loinc', 'glucose')).toBeNull();
        const file = install(dir, 'loinc');
        expect(await registers.search('loinc', 'glucose')).toHaveLength(2);
        fs.rmSync(file);
        expect(await registers.search('loinc', 'glucose')).toBeNull();
    });

    it('is read once, and again only when the file is another one', async () => {
        install(dir, 'loinc');
        const built = () => log.info.mock.calls.map(([, fields]) => fields.built);
        await store().search('loinc', 'glucose');
        await store().search('loinc', 'glucose');
        expect(built()).toEqual([true, false]);
        install(dir, 'loinc', linesOf('loinc').split('\n')[2]);
        const registers = store();
        expect(await registers.search('loinc', 'glucose')).toEqual([]);
        expect(await registers.search('loinc', 'sodium')).toHaveLength(1);
        expect(built()).toEqual([true, false, true]);
        expect(fs.readdirSync(indexDir)).toEqual(['registers-loinc.db']);
    });

    it('builds a damaged search file again', async () => {
        install(dir, 'loinc');
        fs.writeFileSync(path.join(indexDir, 'registers-loinc.db'), 'not a database, and long enough to be looked at'.repeat(40));
        expect(await store().search('loinc', 'glucose')).toHaveLength(2);
    });

    // Regression lock: on Node 22 a wrong line or wrong encoding came out as an
    // AbortError ("The operation was aborted") and not as the register's own
    // error. Node 26 hid it, so this must keep running on the oldest Node the
    // project supports.
    it.each([
        ['a file cut short', () => zlib.gzipSync(linesOf('rxnorm')).subarray(0, 600), /damaged file/],
        ['a file that is not gzip', () => Buffer.from(linesOf('rxnorm')), /damaged file/],
        ['a line that is not JSON', () => zlib.gzipSync(`${linesOf('rxnorm')}{"rxcui": "1", \n`), new RegExp(`line ${countOf('rxnorm') + 1}: not JSON`)],
        ['a line of something else', () => zlib.gzipSync('{"a": 1}\n'), /line 1: not a RxNorm entry/],
        ['text that is not UTF-8', () => zlib.gzipSync(Buffer.from([0x22, 0xff, 0xfe, 0x22])), /damaged file/],
        ['no entries', () => zlib.gzipSync(''), /no entries/],
    ])('throws and logs for %s, and leaves no half-made search file', async (_, bytes, message) => {
        fs.writeFileSync(path.join(dir, FILES.rxnorm), bytes());
        const registers = store();
        await expect(registers.search('rxnorm', 'aspirin')).rejects.toMatchObject({ code: 'register_unreadable', message: expect.stringMatching(message) });
        expect(log.error).toHaveBeenCalledTimes(1);
        expect(fs.readdirSync(indexDir)).toEqual([]);
        // The next keystroke gets the same answer without reading it all again…
        await expect(registers.search('rxnorm', 'aspirin')).rejects.toMatchObject({ code: 'register_unreadable' });
        expect(log.error).toHaveBeenCalledTimes(1);
        // …and a repaired file is taken up at once.
        install(dir, 'rxnorm');
        expect((await registers.search('rxnorm', 'aspirin'))[0].rxcui).toBe('1191');
    });

    it('names the release only when the summary is about these files', async () => {
        const onLoaded = vi.fn();
        const file = install(dir, 'rxnorm');
        const summary = path.join(dir, 'rxnorm_prescribable.summary.json');
        const write = (out_sha256) => fs.writeFileSync(summary, JSON.stringify({ version: '2027-01-04', out_sha256 }));
        write(sha256(file));
        await store({ onLoaded }).search('rxnorm', 'aspirin');
        write('0'.repeat(64));
        await store({ onLoaded }).search('rxnorm', 'aspirin');
        expect(onLoaded.mock.calls.map(([l]) => l.version)).toEqual(['2027-01-04', 'unknown']);
        expect(onLoaded.mock.calls[0][0]).toMatchObject({ sourceKey: 'rxnorm_v2026-05', rows: countOf('rxnorm'), checksum: sha256(file) });
        expect(log.warn).toHaveBeenCalledTimes(1);
    });
});

describe('the search routes', () => {
    let server, folder, get, base;

    const query = (sql, params = []) => new Promise((resolve, reject) => {
        const db = new sqlite3.Database(server.dbPath);
        db.all(sql, params, (err, rows) => { db.close(); if (err) reject(err); else resolve(rows); });
    });

    beforeAll(async () => {
        base = fs.mkdtempSync(path.join(os.tmpdir(), 'rohy-registers-route-'));
        folder = path.join(base, 'registers');
        fs.mkdirSync(folder);
        server = await startTestServer({
            env: {
                ROHY_REGISTERS_DIR: folder,
                NODE_OPTIONS: `--import ${pathToFileURL(path.join(FIXTURES, 'no-outbound.mjs')).href}`,
            },
        });
        const hash = await bcrypt.hash('RegTests1!', 4);
        await query(`INSERT INTO users (username, name, email, password_hash, role, tenant_id, status)
                     VALUES ('reg-educator', 'reg-educator', 'reg@example.com', ?, 'educator', 1, 'active')`, [hash]);
        const login = await fetch(`${server.baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ username: 'reg-educator', password: 'RegTests1!' }),
        });
        const { token } = await login.json();
        get = async (url) => (await fetch(`${server.baseUrl}/api/catalogue${url}`, { headers: { authorization: `Bearer ${token}` } })).json();
    }, 90_000);

    afterAll(async () => {
        await server?.close();
        fs.rmSync(base, { recursive: true, force: true });
    });

    // Regression lock: a server without the register files searches online, as before.
    it('asks the online services when no register is on the server', async () => {
        const drugs = await get('/medications/search?q=aspirin');
        expect(drugs.hits).toEqual([]);
        expect(drugs.errors).toEqual([
            { source: 'rxnorm', message: 'outbound request blocked: rxnav.nlm.nih.gov', code: 'source_unavailable' },
            { source: 'openfda', message: 'outbound request blocked: api.fda.gov', code: 'source_unavailable' },
        ]);
        expect(await get('/medications/label?source=rxnorm&id=1191')).toEqual({ details: null });
        const labs = await get('/lab-tests/search?q=glucose');
        expect(labs.errors).toEqual([{ source: 'loinc', message: 'outbound request blocked: clinicaltables.nlm.nih.gov', code: 'source_unavailable' }]);
    });

    it('answers from the registers, with no outbound request, once their files are there', async () => {
        install(folder, 'rxnorm');
        // One register here and one not: each decides for itself.
        const half = await get('/medications/search?q=ibuprofen');
        expect(half.errors).toEqual([{ source: 'openfda', message: 'outbound request blocked: api.fda.gov', code: 'source_unavailable' }]);

        install(folder, 'fda_labels');
        install(folder, 'loinc');
        const drugs = await get('/medications/search?q=lipitor&sources=rxnorm,openfda&limit=20');
        expect(drugs.errors).toEqual([]);
        expect(drugs.hits.map((h) => `${h.external_source}:${h.display_name}`)).toEqual([
            'rxnorm:atorvastatin', 'openfda:atorvastatin calcium trihydrate',
        ]);
        expect(drugs.hits.map((h) => h.found_by)).toEqual(['Lipitor', 'Lipitor']);
        const labs = await get('/lab-tests/search?q=glucose');
        expect(labs).toMatchObject({ q: 'glucose', source: 'loinc', hits: [{ loinc_code: '2345-7' }, { loinc_code: '2339-0' }] });
        expect(labs.errors).toBeUndefined();
    });

    it('gives the label of a picked hit, and refuses a source it does not have', async () => {
        const { details } = await get('/medications/label?source=rxnorm&id=83367');
        const lipitor = linesOf('fda_labels').trim().split('\n').map(JSON.parse).find((e) => e.brand_name === 'Lipitor');
        expect(details).toMatchObject({ generic_name: 'atorvastatin', label: { external_id: lipitor.set_id, contraindications: lipitor.contraindications } });
        expect(await get('/medications/label?source=loinc&id=2345-7')).toEqual({ error: expect.stringContaining('source') });
        expect(await get('/medications/label?source=rxnorm')).toEqual({ error: expect.stringContaining('id') });
        expect((await fetch(`${server.baseUrl}/api/catalogue/medications/label?source=rxnorm&id=83367`)).status).toBe(401);
    });

    it('records what was loaded, and leaves the count of mapped laboratory tests alone', async () => {
        const rows = await query("SELECT source_key, rows_imported, checksum_sha256, license FROM data_sources WHERE source_key LIKE 'rxnorm%' OR source_key LIKE 'openfda%' OR source_key LIKE 'loinc%' ORDER BY source_key");
        const byKey = Object.fromEntries(rows.map((r) => [r.source_key, r]));
        expect(byKey['rxnorm_v2026-05']).toMatchObject({ rows_imported: countOf('rxnorm'), checksum_sha256: sha256(path.join(folder, FILES.rxnorm)) });
        expect(byKey['openfda_v2026-05']).toMatchObject({ rows_imported: countOf('fda_labels'), checksum_sha256: sha256(path.join(folder, FILES.fda_labels)) });
        expect(byKey.loinc_register).toMatchObject({ rows_imported: countOf('loinc'), license: byKey['loinc_v2.82'].license });
        expect(byKey['loinc_v2.82'].rows_imported).toBeGreaterThanOrEqual(150);
    });

    it('names a damaged register in `errors`, does not go online for it, and still answers from the other', async () => {
        fs.writeFileSync(path.join(folder, FILES.rxnorm), 'damaged');
        fs.writeFileSync(path.join(folder, FILES.loinc), 'damaged');
        const drugs = await get('/medications/search?q=ibuprofen');
        expect(drugs.errors).toEqual([{ source: 'rxnorm', message: expect.stringContaining('damaged file'), code: 'register_unreadable' }]);
        expect(await get('/medications/label?source=rxnorm&id=1191')).toMatchObject({ code: 'register_unreadable' });
        expect(drugs.hits.map((h) => h.external_source)).toEqual(['openfda', 'openfda']);
        const labs = await get('/lab-tests/search?q=glucose');
        expect(labs).toMatchObject({ hits: [], errors: [{ source: 'loinc', message: expect.stringContaining('damaged file'), code: 'register_unreadable' }] });
    });
});

describe('at the start of the server', () => {
    // Test servers skip this step, so the server here is not told that it is one.
    it('reads the registers in the background, before anyone searches', async () => {
        install(dir, 'loinc');
        const server = await startTestServer({ env: { ROHY_REGISTERS_DIR: dir, NODE_ENV: 'development' } });
        try {
            const db = new sqlite3.Database(server.dbPath);
            const loaded = () => new Promise((resolve, reject) => {
                db.get("SELECT rows_imported FROM data_sources WHERE source_key = 'loinc_register'", (err, row) => (err ? reject(err) : resolve(row?.rows_imported)));
            });
            await vi.waitFor(async () => expect(await loaded()).toBe(countOf('loinc')), { timeout: 20_000, interval: 100 });
            await new Promise((resolve) => db.close(resolve));
        } finally {
            await server.close();
        }
    }, 90_000);
});
