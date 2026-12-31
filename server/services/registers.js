// The public registers held as files on this server: RxNorm, the openFDA drug
// labels and LOINC. When a register's file is in the folder, a search is
// answered from it and nothing leaves the server; when it is not, search()
// returns null and the caller asks the online service as before.
//
// Why a search file and not memory: the label register alone is 75 million
// characters of text. Each register is read ONCE into its own small SQLite
// file beside the main database, which is then opened read-only. It is derived
// data: it can be deleted at any time and is rebuilt when the register's
// checksum (or INDEX_FORMAT) changes. It is not in the main database because
// that file is copied whole before every migration.
//
// A register that is present but cannot be read makes search() THROW. It does
// not fall back to the online service: a server that holds the file was set up
// to send no searches out, and a quiet fallback would hide the damaged file.
//
// A drug is shown by its international name (`inn`), which the registers give
// when it differs from their own United States name. That name, other synonyms
// and brand names are words to find a drug by; a hit carries one of them only
// as `found_by`, when it is what matched the query.
//
// This module only moves text. Names and label sections pass through as the
// publisher wrote them. It does not import db.js, so it can be used (and
// tested) without opening the main database.

import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import sqlite3 from 'sqlite3';
import { logger } from '../logger.js';

const deflate = promisify(zlib.deflateRaw);
const inflate = promisify(zlib.inflateRaw);

export const DEFAULT_REGISTERS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'registers');

/** Raise when the layout or the weights below change: every index is rebuilt. */
const INDEX_FORMAT = '3';
/** A failed load is not repeated on every keystroke, but is tried again after this. */
const RETRY_MS = 60_000;
const BATCH = 100; // entries; each is compressed at the same time as the rest of its batch
const COMPRESS_OVER = 2000; // characters
const MAX_QUERY = 200; // characters
const MAX_HITS = 50;

/** A register file that is on the disk but cannot be used. */
export class RegisterError extends Error {
    constructor(message) {
        super(message);
        this.name = 'RegisterError';
        this.code = 'register_unreadable';
    }
}

/** The form names and queries are compared in: lower case, no accents, single spaces for everything else. */
export function normalise(text) {
    return String(text ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// ---- The three registers ----------------------------------------------------
//
// names(entry)  the searched texts, each with a weight: among texts that match
//               a query equally well, the smaller weight comes first.
// tie(entry)    decides between entries that are still level; after it, the
//               order of the file.
// titleOf(entry) of a drug register: the name a hit is shown by.
// toHit(entry)  the hit, with the keys the online proxy of that source gives,
//               but for brand names, manufacturer and synonym.
// keys(entry)   exact keys the entry can be fetched by, each with the number of
//               substance codes the entry has (1 for a key that is not one).

const list = (value) => (Array.isArray(value) ? value : []);

// Drug names before products; within them ingredients first.
const NAME_KINDS = ['IN', 'PIN', 'MIN'];
const PRODUCT_KINDS = ['SCD', 'GPCK', 'SCDF', 'SCDG'];
const titleOfDrug = (e) => e.inn || e.name;

const rxnorm = {
    label: 'RxNorm',
    files: /^rxnorm_prescribable\.jsonl\.gz$/,
    summary: 'rxnorm_prescribable.summary.json',
    provenance: { sourceKey: 'rxnorm_v2026-05', basedOn: 'rxnorm_v2026-05' },
    isEntry: (e) => typeof e.rxcui === 'string' && typeof e.kind === 'string' && typeof e.name === 'string',
    names: (e) => {
        const isName = NAME_KINDS.includes(e.kind);
        const kind = (isName ? NAME_KINDS : PRODUCT_KINDS).indexOf(e.kind);
        const base = (isName ? 0 : 100) + (kind === -1 ? 9 : kind);
        return [
            ...[e.inn, e.name].map((text) => ({ text, weight: base })),
            ...[...list(e.synonyms), ...list(e.brands)].map((text) => ({ text, weight: base + 10 })),
        ];
    },
    tie: (e) => titleOfDrug(e).length,
    // `ingredients` lists the register's own names, so that is the key.
    keys: (e) => [`rxcui:${e.rxcui}`, ...(['IN', 'PIN'].includes(e.kind) ? [`name:${e.name}`] : [])].map((key) => [key, 1]),
    titleOf: titleOfDrug,
    toHit: (e) => ({
        external_source: 'rxnorm',
        external_id: e.rxcui,
        rxcui: e.rxcui,
        display_name: titleOfDrug(e),
        score: null,
        tty: e.kind,
        name_source: 'register',
        dose_forms: list(e.dose_forms),
        strengths: list(e.strengths),
        schedule: list(e.schedule),
    }),
};

const substancesOf = (e) => String(e.substances || '').split(' / ').filter(Boolean);
const titleOfLabel = (e) => e.inn || e.substances.toLowerCase();

const openfda = {
    label: 'openFDA drug labels',
    files: /^fda_labels\.part\d+\.jsonl\.gz$/,
    summary: 'fda_labels.summary.json',
    provenance: { sourceKey: 'openfda_v2026-05', basedOn: 'openfda_v2026-05' },
    isEntry: (e) => typeof e.set_id === 'string' && typeof e.substances === 'string' && typeof e.product_type === 'string',
    names: (e) => {
        // The drug's names before the brands and the names of the other labels
        // it stands for; prescription before over-the-counter.
        const base = e.product_type === 'HUMAN OTC DRUG' ? 10 : 0;
        return [
            ...[e.inn, e.generic_name, e.substances, ...substancesOf(e)].map((text) => ({ text, weight: base })),
            ...[e.brand_name, ...list(e.brands), ...list(e.generics), ...list(e.synonyms)].map((text) => ({ text, weight: base + 1 })),
        ];
    },
    // Fewer substances first, then the entry that stands for more labels.
    tie: (e) => substancesOf(e).length * 1e6 - (Number(e.labels) || 0),
    // The substance codes are a key only when every substance has one: with a
    // code missing, a combination would pass for a label of what is left.
    keys: (e) => {
        const codes = [...new Set(list(e.unii))];
        return [[`set:${e.set_id}`, 1], ...(codes.length === substancesOf(e).length ? codes.map((code) => [`unii:${code}`, codes.length]) : [])];
    },
    titleOf: titleOfLabel,
    toHit: (e) => {
        const codes = list(e.rxcui);
        const classes = list(e.pharm_class);
        return {
            external_source: 'openfda',
            external_id: e.set_id,
            // An entry can stand for many labels, and its codes are those of
            // all of them. One is given only when it is certain to belong to
            // the label shown; `rxcuis` has them all.
            rxcui: (e.labels === 1 || codes.length === 1) ? (codes[0] || null) : null,
            display_name: titleOfLabel(e),
            generic_name: titleOfLabel(e),
            ndc_primary: e.ndc || null,
            atc: classes.find((c) => c.endsWith('[EPC]')) || classes[0] || null,
            indications: e.indications_and_usage || null,
            contraindications: e.contraindications || null,
            side_effects: e.adverse_reactions || null,
            boxed_warning: e.boxed_warning || null,
            warnings: e.warnings || e.warnings_and_cautions || null,
            rxcuis: codes,
            route: e.route || null,
            product_type: e.product_type,
        };
    },
};

const loinc = {
    label: 'LOINC',
    files: /^loinc\.jsonl\.gz$/,
    summary: 'loinc.summary.json',
    // Its own row: `loinc_v2.82` counts the laboratory tests that carry a LOINC
    // code and is rewritten with that count at every start.
    provenance: { sourceKey: 'loinc_register', basedOn: 'loinc_v2.82' },
    isEntry: (e) => typeof e.loinc === 'string' && Boolean(e.component || e.long_name),
    names: (e) => [
        ...[e.component, e.long_name, e.loinc].map((text) => ({ text, weight: 0 })),
        { text: e.short_name, weight: 1 },
    ],
    // LOINC's own rank of how common a test is; 0 and null both mean "not ranked".
    tie: (e) => (Number(e.rank) > 0 ? Number(e.rank) : 1e9),
    keys: () => [],
    toHit: (e) => ({
        external_source: 'loinc',
        external_id: e.loinc,
        loinc_code: e.loinc,
        display_name: e.long_name || e.component,
        component: e.component || null,
        loinc_long_name: e.long_name || null,
        ucum_unit: e.unit || null,
    }),
};

const REGISTERS = Object.freeze({ rxnorm, openfda, loinc });

// ---- From a drug to its label ------------------------------------------------
//
// By substance code only, never by name: every ingredient of the drug must have
// a code on the label, and the label no other substance. So a combination is
// never the label of one of its ingredients, and no exact join means no label.

const INJECTED = ['INTRAVENOUS', 'INTRAMUSCULAR', 'SUBCUTANEOUS', 'INTRADERMAL', 'INTRATHECAL', 'EPIDURAL', 'INTRAVITREAL',
    'INTRA-ARTICULAR', 'INTRA-ARTERIAL', 'INFILTRATION', 'PERINEURAL', 'PARENTERAL', 'SUBARACHNOID', 'INTRALESIONAL', 'INTRACAVERNOUS'];
/** RxNorm dose form -> the routes a label for it can name. The first that fits counts. */
const FORM_ROUTES = [
    [/\bInhal/, ['RESPIRATORY (INHALATION)']],
    [/\bNasal/, ['NASAL']],
    [/\bOphthalmic/, ['OPHTHALMIC']],
    [/\bOtic/, ['AURICULAR (OTIC)']],
    [/\bRectal|^Enema/, ['RECTAL']],
    [/\bVaginal/, ['VAGINAL']],
    [/\bSublingual/, ['SUBLINGUAL', 'ORAL']],
    [/\bBuccal/, ['BUCCAL', 'ORAL']],
    [/\bTransdermal/, ['TRANSDERMAL']],
    [/\bTopical/, ['TOPICAL', 'CUTANEOUS']],
    [/\bOral|^Chewable|^Tablet|\bPill$/, ['ORAL']],
    [/\bInject|\bInjector|Syringe|Cartridge/, INJECTED],
];
const routesOfForm = (form) => FORM_ROUTES.find(([pattern]) => pattern.test(form))?.[1] ?? null;

/** The routes a drug's dose forms point to: those of its forms when they all say the same, else null. */
function routesOf(entry) {
    // A dose-form concept has its form only at the end of its name.
    const forms = ['SCDF', 'SCDG'].includes(entry.kind) ? [entry.name] : list(entry.dose_forms);
    const routes = new Set(forms.map(routesOfForm));
    return routes.size === 1 ? [...routes][0] : null;
}

/**
 * The best of the labels that join `drug`, or null: the route the dose forms point to; prescription before over-the-counter;
 * the label that stands for more published labels; the ingredient's own code
 * before the code of one of its forms; the set id.
 *
 * "Own code" comes late because a label names the salt that is sold. The label
 * with the ingredient's own code is a homeopathic product for levothyroxine,
 * opium tincture for morphine and an eye drop for cetirizine.
 */
export function chooseLabel(drug, ingredients, labels) {
    const routes = routesOf(drug);
    const onRoute = (label) => Boolean(routes) && String(label.route || '').split(' / ').some((r) => routes.includes(r));
    const placeOf = (label) => [
        onRoute(label) ? 0 : 1,
        label.product_type === 'HUMAN OTC DRUG' ? 1 : 0,
        -(Number(label.labels) || 0),
        ingredients.filter((i) => !list(i.unii).some((code) => label.unii.includes(code))).length,
    ];
    return labels
        .filter((label) => ingredients.every((i) => [...list(i.unii), ...list(i.form_unii)].some((code) => label.unii.includes(code))))
        // A product is one form by one route: a label for another is not its label.
        .filter((label) => !routes || !PRODUCT_KINDS.includes(drug.kind) || onRoute(label))
        .map((label) => ({ label, place: placeOf(label) }))
        .sort((a, b) => {
            const at = a.place.findIndex((value, i) => value !== b.place[i]);
            return at === -1 ? (a.label.set_id < b.label.set_id ? -1 : 1) : a.place[at] - b.place[at];
        })[0]?.label ?? null;
}

/** What a label says, as an editor needs it: the hit's keys and the sections a list of hits leaves out. */
function labelDetails(label) {
    const classes = list(label.pharm_class);
    const established = classes.filter((c) => c.endsWith('[EPC]'));
    return {
        ...openfda.toHit(label),
        drug_class: (established.length > 0 ? established : classes).join('; ') || null,
        interactions: label.drug_interactions || null,
    };
}

// ---- Why a hit was found -----------------------------------------------------

const wordsOf = (text) => normalise(text).split(' ').filter(Boolean);

/** How well `text` matches a query, as search() orders it in SQL; null when it does not. */
function tierOf(text, query) {
    const [norm, phrase] = [` ${normalise(text)}`, ` ${query}`];
    if (!query.split(' ').every((word) => norm.includes(` ${word}`))) return null;
    if (norm === phrase) return 0;
    if (norm.startsWith(phrase)) return 1;
    return norm.includes(phrase) ? 2 : 3;
}

/**
 * The words that found an entry when its title did not: those of the matching
 * name that the query asked for and the title does not have ("acetaminophen",
 * for "acetaminophen 500 MG Oral Tablet" under the title "paracetamol 500 MG
 * Oral Tablet"). Else null.
 */
function foundBy(register, entry, query) {
    const title = register.titleOf(entry);
    if (tierOf(title, query) !== null) return null;
    const [match] = register.names(entry)
        .map(({ text, weight }) => ({ text, weight, tier: tierOf(text, query) }))
        .filter(({ tier }) => tier !== null)
        .sort((a, b) => a.tier - b.tier || a.weight - b.weight || a.text.length - b.text.length);
    if (!match) return null;
    const asked = query.split(' ');
    const known = new Set(wordsOf(title));
    // Labels write many names in capitals only.
    const text = match.text === match.text.toUpperCase() ? match.text.toLowerCase() : match.text;
    const tokens = text.split(/\s+/)
        .filter((token) => wordsOf(token).some((word) => !known.has(word) && asked.some((q) => word.startsWith(q))))
        .map((token) => token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''));
    return [...new Set(tokens)].join(' ') || null;
}

// ---- A second SQLite file ---------------------------------------------------

function openDb(file, mode) {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(file, mode, (err) => (err ? reject(err) : resolve({
            exec: promisify(db.exec.bind(db)),
            all: promisify(db.all.bind(db)),
            run: promisify(db.run.bind(db)),
            close: promisify(db.close.bind(db)),
        })));
    });
}

// ---- Reading a register -----------------------------------------------------

async function sha256(file) {
    const hash = crypto.createHash('sha256');
    await pipeline(fs.createReadStream(file), hash);
    return hash.digest('hex');
}

/** Entries of one gzip JSON-lines file, in batches. Throws RegisterError on the first thing that is not one. */
async function readEntries(register, file, onBatch) {
    const name = path.basename(file);
    let lineNo = 0;
    let batch = [];
    const take = (line) => {
        lineNo += 1;
        if (line === '') return;
        let entry;
        try {
            entry = JSON.parse(line);
        } catch {
            throw new RegisterError(`${name}, line ${lineNo}: not JSON`);
        }
        if (entry === null || typeof entry !== 'object' || !register.isEntry(entry)) {
            throw new RegisterError(`${name}, line ${lineNo}: not a ${register.label} entry`);
        }
        batch.push(entry);
    };
    const flush = async (size) => {
        while (batch.length > 0 && batch.length >= size) {
            const ready = batch.slice(0, BATCH);
            batch = batch.slice(BATCH);
            await onBatch(ready);
        }
    };
    // What stopped the reading. pipeline() cannot be trusted to hand it back:
    // when the reader below throws, Node 22 rejects with an AbortError for the
    // streams it then closes, where later versions reject with the error itself.
    let stopped = null;
    try {
        await pipeline(fs.createReadStream(file), zlib.createGunzip(), async (chunks) => {
            try {
                const decoder = new TextDecoder('utf-8', { fatal: true });
                let rest = '';
                for await (const chunk of chunks) {
                    const lines = (rest + decoder.decode(chunk, { stream: true })).split('\n');
                    rest = lines.pop();
                    lines.forEach(take);
                    await flush(BATCH);
                }
                take(rest + decoder.decode());
                await flush(1);
            } catch (err) {
                stopped = err;
                throw err;
            }
        });
    } catch (err) {
        const cause = stopped ?? err;
        // zlib's and the decoder's own errors do not say which file they mean.
        const damaged = /^(Z_|ERR_ENCODING_INVALID_ENCODED_DATA)/.test(cause.code || '');
        throw damaged ? new RegisterError(`${name}: damaged file (${cause.message})`) : cause;
    }
}

const packed = (entry) => {
    const json = JSON.stringify(entry);
    return json.length > COMPRESS_OVER ? deflate(json) : json;
};
const unpacked = async (body) => JSON.parse(typeof body === 'string' ? body : (await inflate(body)).toString('utf8'));

/** Searched texts of an entry: one row per different text, with its best weight, a space in front of every word. */
function nameRows(register, entry) {
    const best = new Map();
    for (const { text, weight } of register.names(entry)) {
        const norm = normalise(text);
        if (norm && !(best.get(norm) <= weight)) best.set(norm, weight);
    }
    return [...best].map(([norm, weight]) => [` ${norm}`, weight]);
}

async function buildIndex(register, files, checksum, target) {
    // Made under another name and renamed when complete, so a stopped build is
    // never taken for an index.
    const temp = `${target}.building-${process.pid}`;
    await fsp.rm(temp, { force: true });
    let db = null;
    try {
        db = await openDb(temp, sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE);
        await db.exec(`
            PRAGMA journal_mode = OFF;
            PRAGMA synchronous = OFF;
            CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE entries (id INTEGER PRIMARY KEY, tie INTEGER NOT NULL, body NOT NULL);
            CREATE TABLE names (entry INTEGER NOT NULL, weight INTEGER NOT NULL, text TEXT NOT NULL);
            CREATE TABLE keys (key TEXT NOT NULL, entry INTEGER NOT NULL, codes INTEGER NOT NULL, PRIMARY KEY (key, entry)) WITHOUT ROWID;
            BEGIN;
        `);
        let rows = 0;
        for (const file of files) {
            await readEntries(register, file, async (batch) => {
                const first = rows + 1;
                rows += batch.length;
                const bodies = await Promise.all(batch.map(packed));
                await Promise.all(batch.map((entry, i) =>
                    db.run('INSERT INTO entries (id, tie, body) VALUES (?, ?, ?)', [first + i, register.tie(entry), bodies[i]])));
                // One statement for the batch: there are several names to an entry.
                await db.run('INSERT INTO names (entry, weight, text) SELECT value ->> 0, value ->> 1, value ->> 2 FROM json_each(?)',
                    [JSON.stringify(batch.flatMap((entry, i) => nameRows(register, entry).map(([text, weight]) => [first + i, weight, text])))]);
                await db.run('INSERT INTO keys (key, entry, codes) SELECT value ->> 0, value ->> 1, value ->> 2 FROM json_each(?)',
                    [JSON.stringify(batch.flatMap((entry, i) => register.keys(entry).map(([key, codes]) => [key, first + i, codes])))]);
            });
        }
        if (rows === 0) throw new RegisterError(`${files.map((f) => path.basename(f)).join(', ')}: no entries`);
        await db.run('INSERT INTO meta (key, value) VALUES (?, ?), (?, ?), (?, ?)',
            ['format', INDEX_FORMAT, 'checksum', checksum, 'rows', String(rows)]);
        await db.exec('COMMIT');
        await db.close();
        db = null;
        await fsp.rename(temp, target);
    } catch (err) {
        await db?.close().catch(() => {});
        await fsp.rm(temp, { force: true });
        throw err;
    }
}

/** Remove what a build left behind when the server was stopped in the middle of it. */
async function removeStoppedBuilds(target) {
    const dir = path.dirname(target);
    const prefix = `${path.basename(target)}.building-`;
    const isRunning = (pid) => {
        try { process.kill(pid, 0); return true; } catch (err) { return err.code === 'EPERM'; }
    };
    const left = (await fsp.readdir(dir)).filter((name) => name.startsWith(prefix) && !isRunning(Number(name.slice(prefix.length))));
    await Promise.all(left.map((name) => fsp.rm(path.join(dir, name), { force: true })));
}

/** The index at `target` if it was made from exactly this register, else null. */
async function openIndex(target, checksum) {
    if (!fs.existsSync(target)) return null;
    let db = null;
    try {
        db = await openDb(target, sqlite3.OPEN_READONLY);
        const meta = Object.fromEntries((await db.all('SELECT key, value FROM meta')).map((r) => [r.key, r.value]));
        if (meta.format === INDEX_FORMAT && meta.checksum === checksum) return { db, rows: Number(meta.rows) };
    } catch (err) {
        // Not a database, or not one of ours: it is derived, so build it again.
        if (!['SQLITE_NOTADB', 'SQLITE_CORRUPT', 'SQLITE_ERROR'].includes(err.code)) throw err;
    }
    await db?.close();
    return null;
}

// ---- Provenance -------------------------------------------------------------

const UNKNOWN_RELEASE = 'unknown';

/** The release a register was made from, by its summary; the summary counts only if it is about these very files. */
async function releaseOf(register, dir, checksums, log) {
    let summary;
    try {
        summary = JSON.parse(await fsp.readFile(path.join(dir, register.summary), 'utf8'));
    } catch (err) {
        log.warn('register has no readable summary', { register: register.label, error: err.message });
        return UNKNOWN_RELEASE;
    }
    const stated = Array.isArray(summary?.parts) ? summary.parts.map((p) => p.sha256) : [summary?.out_sha256];
    if (stated.join() !== checksums.join()) {
        log.warn('register files are not the ones their summary describes', { register: register.label, files: checksums.length, stated: stated.length });
        return UNKNOWN_RELEASE;
    }
    return typeof summary.version === 'string' && summary.version ? summary.version : UNKNOWN_RELEASE;
}

// ---- The store --------------------------------------------------------------

/**
 * @param {object} options
 * @param {string} [options.dir]       folder of the register files
 * @param {string} options.indexDir    writable folder for the search files
 * @param {(loaded: {sourceKey: string, basedOn: string, version: string, rows: number, checksum: string}) => Promise<void>} [options.onLoaded]
 *        told once per loaded register; its failure is logged and does not stop the search
 */
export function createRegisters({ dir = DEFAULT_REGISTERS_DIR, indexDir, onLoaded = null, log = logger('registers') }) {
    /** source -> { signature, promise, failedAt } */
    const loaded = new Map();

    async function filesOf(register) {
        let names;
        try {
            names = await fsp.readdir(dir);
        } catch (err) {
            if (err.code === 'ENOENT') return [];
            throw err;
        }
        const files = names.filter((n) => register.files.test(n)).sort().map((n) => path.join(dir, n));
        return Promise.all(files.map(async (file) => {
            const { size, mtimeMs } = await fsp.stat(file);
            return { file, signature: `${file}:${size}:${mtimeMs}` };
        }));
    }

    async function load(source, files) {
        const register = REGISTERS[source];
        const started = Date.now();
        const checksums = await Promise.all(files.map(sha256));
        const checksum = checksums.length === 1
            ? checksums[0]
            : crypto.createHash('sha256').update(checksums.join('\n')).digest('hex');
        const target = path.join(indexDir, `registers-${source}.db`);
        await removeStoppedBuilds(target);
        let index = await openIndex(target, checksum);
        const built = !index;
        if (!index) {
            await buildIndex(register, files, checksum, target);
            index = await openIndex(target, checksum);
        }
        const version = await releaseOf(register, dir, checksums, log);
        log.info('register ready', { register: register.label, version, rows: index.rows, built, duration_ms: Date.now() - started });
        try {
            await onLoaded?.({ ...register.provenance, version, rows: index.rows, checksum });
        } catch (err) {
            log.error('register provenance not recorded', { register: register.label, error: err.message });
        }
        return index.db;
    }

    /** The open index of a source, or null when its file is not on this server. */
    async function indexOf(source) {
        const files = await filesOf(REGISTERS[source]);
        const signature = files.map((f) => f.signature).join('|');
        const current = loaded.get(source);
        const retry = current?.failedAt && Date.now() - current.failedAt > RETRY_MS;
        if (current && current.signature === signature && !retry) return current.promise;

        // The register was added, replaced or taken away since the last search.
        current?.promise.then((db) => db?.close()).catch(() => { /* logged when it failed */ });
        if (files.length === 0) {
            loaded.delete(source);
            return null;
        }
        const state = { signature, failedAt: null, promise: null };
        state.promise = load(source, files.map((f) => f.file)).catch((err) => {
            state.failedAt = Date.now();
            log.error('register unreadable', { register: REGISTERS[source].label, code: err.code, error: err.message });
            throw err;
        });
        loaded.set(source, state);
        return state.promise;
    }

    const entriesByKey = async (db, keys) => {
        const rows = await db.all(
            `SELECT body FROM entries WHERE id IN (SELECT entry FROM keys WHERE key IN (SELECT value FROM json_each(?))) ORDER BY id`,
            [JSON.stringify(keys)]);
        return Promise.all(rows.map((row) => unpacked(row.body)));
    };

    /** A drug's name without strength and form: a product's is its ingredients', in the order of the alphabet. */
    async function genericNameOf(drug, rxnormDb) {
        const names = PRODUCT_KINDS.includes(drug.kind) ? list(drug.ingredients) : [];
        if (names.length === 0) return titleOfDrug(drug);
        const ingredients = await entriesByKey(rxnormDb, names.map((name) => `name:${name}`));
        const shown = new Map(ingredients.map((i) => [i.name, titleOfDrug(i)]));
        return names.map((name) => shown.get(name) ?? name).sort().join(' / ');
    }

    /** The label of a RxNorm entry, or null. */
    async function labelOf(drug, rxnormDb, openfdaDb) {
        const names = list(drug.ingredients);
        const ingredients = ['IN', 'PIN'].includes(drug.kind)
            ? [drug]
            : await entriesByKey(rxnormDb, names.map((name) => `name:${name}`));
        if (ingredients.length === 0 || ingredients.length < names.length) return null;
        const codes = ingredients.flatMap((i) => [...list(i.unii), ...list(i.form_unii)]);
        const rows = await openfdaDb.all(
            `SELECT body FROM entries WHERE id IN (
                SELECT entry FROM keys WHERE codes = ? AND key IN (SELECT value FROM json_each(?)) GROUP BY entry HAVING COUNT(*) = codes)`,
            [ingredients.length, JSON.stringify(codes.map((code) => `unii:${code}`))]);
        return chooseLabel(drug, ingredients, await Promise.all(rows.map((row) => unpacked(row.body))));
    }

    return {
        /**
         * Everything the registers say of one hit, for the editor that adds it:
         * null when the hit's register, or the hit in it, is not on this server.
         * `label` is null when no label joins it exactly.
         */
        async details(source, id) {
            const db = source === 'rxnorm' || source === 'openfda' ? await indexOf(source) : null;
            if (!db) return null;
            const [entry] = await entriesByKey(db, [`${source === 'rxnorm' ? 'rxcui' : 'set'}:${id}`]);
            if (!entry) return null;
            const rxnormDb = source === 'rxnorm' ? db : await indexOf('rxnorm');
            const openfdaDb = source === 'openfda' ? db : await indexOf('openfda');
            const label = source === 'openfda' ? entry : openfdaDb && await labelOf(entry, rxnormDb, openfdaDb);
            const isDrug = source === 'rxnorm';
            // Controlled when the register schedules the drug itself or a
            // product among those its label is for.
            const products = label && rxnormDb ? await entriesByKey(rxnormDb, list(label.rxcui).map((code) => `rxcui:${code}`)) : [];
            return {
                generic_name: isDrug ? await genericNameOf(entry, rxnormDb) : titleOfLabel(entry),
                is_controlled: [...(isDrug ? [entry] : []), ...products].some((e) => list(e.schedule).length > 0),
                label: label ? labelDetails(label) : null,
            };
        },

        /**
         * Hits of `query` in the register of `source` ('rxnorm' | 'openfda' |
         * 'loinc'), best first; null when that register is not on this server.
         *
         * Every word of the query must begin a word of one searched text. A text
         * that IS the query comes before one that begins with it, then one that
         * has it inside, then one that has its words apart.
         */
        async search(source, query, { limit = 20 } = {}) {
            const db = await indexOf(source);
            if (!db) return null;
            const norm = normalise(String(query ?? '').slice(0, MAX_QUERY));
            if (!norm) return [];
            const phrase = ` ${norm}`;
            const words = [...new Set(norm.split(' '))].map((word) => ` ${word}`);
            const rows = await db.all(
                `SELECT e.body
                   FROM (SELECT entry, MIN(weight + 1000 * CASE
                                    WHEN text = ? THEN 0
                                    WHEN substr(text, 1, length(?)) = ? THEN 1
                                    WHEN instr(text, ?) > 0 THEN 2
                                    ELSE 3 END) AS place
                           FROM names
                          WHERE ${words.map(() => 'instr(text, ?) > 0').join(' AND ')}
                          GROUP BY entry) found
                   JOIN entries e ON e.id = found.entry
                  ORDER BY found.place, e.tie, e.id
                  LIMIT ?`,
                [phrase, phrase, phrase, phrase, ...words, Math.min(Math.max(1, Math.trunc(limit) || 1), MAX_HITS)]
            );
            const register = REGISTERS[source];
            return Promise.all(rows.map(async (row) => {
                const entry = await unpacked(row.body);
                return { ...register.toHit(entry), ...(register.titleOf ? { found_by: foundBy(register, entry, norm) } : {}) };
            }));
        },

        /** Load every register that is on this server, so that the first search does not wait for it. Failures are logged. */
        async prepare() {
            await Promise.allSettled(Object.keys(REGISTERS).map(indexOf));
        },

        async close() {
            const open = await Promise.allSettled([...loaded.values()].map((state) => state.promise));
            loaded.clear();
            await Promise.all(open.map((r) => r.value?.close()));
        },
    };
}
