// What a case author saves for the echo room, and everything that is asked about it: what
// is wrong with it, whether a learner may open it, what the learner's browser is given.
//
// A host reads this file for every one of its users, so it stays light: the heart's own
// rules come from caseFormat.js, and nothing here works a heart out. No function throws, whatever
// was stored, and none changes what it is given.
import { caseIssues, readCase, SCHEMA_VERSION } from './caseFormat.js';
import { fill } from './i18n.js';
import { ISSUE_KEYS, MECHANICS_KEYS, RHYTHM_KEYS, TEXTS } from './texts.js';

export const ECHO_DOCUMENT_VERSION = '1.0.0';
export const RHYTHMS = Object.freeze(Object.keys(RHYTHM_KEYS));
/** How far each number of the beat goes. */
export const BEAT_LIMITS = Object.freeze({ rate_bpm: Object.freeze([20, 220]), response: Object.freeze([0, 1]) });
export const RUBRIC_LIMITS = Object.freeze({ expected: 30, expectedLength: 300, notesLength: 8000 });
/** The largest document a host stores, in bytes. */
export const DOCUMENT_MAX_BYTES = 64 * 1024;
export const ISSUE_CODES = Object.freeze(Object.keys(ISSUE_KEYS));

const MECHANICS = Object.keys(MECHANICS_KEYS);       // (as MECHANICS of rhythm.js, which would bring the engine with it; a test compares them)
const FIELDS = Object.freeze({
  document: ['schema_version', 'has_study', 'heart', 'heart_confirmed', 'beat', 'learner', 'rubric'],
  beat: ['rate_bpm', 'rhythm', 'mechanics', 'response'],
  learner: ['doppler', 'realism'],
  realism: ['value', 'locked'],
  rubric: ['expected', 'notes'],
});
const BEAT = Object.freeze({ rate_bpm: 72, rhythm: 'regular', mechanics: 'beating', response: 1 });

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isWithin = (v, [lo, hi]) => typeof v === 'number' && v >= lo && v <= hi;
const isText = (v, length) => typeof v === 'string' && v.length <= length;

// The heart without its name: a name can tell the finding, so it is never handed on.
function nameless(heart) {
  if (!isObject(heart)) return heart;
  const rest = { ...heart };
  delete rest.case_id;
  return rest;
}
// A heart with its defaults, in the form a case is stated in: what is not stated is left out
// (readCase writes null there, which the format itself does not take).
function stated(heart) {
  const known = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null));
  const { schema_version, findings, circulation, speckle_seed } = readCase(nameless(heart));
  return { schema_version, findings: Object.fromEntries(Object.entries(findings).map(([k, v]) => [k, known(v)])), circulation, speckle_seed };
}

const readable = (heart) => isObject(heart) && !caseIssues(nameless(heart)).length;
// A text's hash (cyrb53, 53 bits, as 14 hexadecimal digits). It keeps two hearts apart; it guards nothing.
function hashOf(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16).padStart(14, '0');
}
/**
 * The mark of a heart's findings, for `heart_confirmed`; null for a heart that cannot be read.
 * Findings can contradict each other, and only the heart model finds that out. The editor's
 * worker has it, a host's list does not: so the editor writes down which heart was worked out,
 * and a study opens only with that heart. The mark says that and no more; anyone can make it.
 * The same findings have the same mark in any order, with defaults written out or left out.
 * What cannot make a heart impossible (rate, grain) is not in it, nor is a version of the model.
 */
export function heartMark(input) {
  if (!isObject(input) || !readable(input.heart)) return null;
  const { findings } = stated(input.heart), { left_ventricle: lv, valves } = findings, by = (a, b) => (a.territory < b.territory ? -1 : 1);
  const listed = { ...findings, left_ventricle: { ...lv, regional: [...lv.regional].sort(by) }, valves: { ...valves, lesions: [...valves.lesions].sort() } };
  return hashOf(JSON.stringify(listed, (_, v) => (isObject(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)));
}

const BEAT_RULES = Object.freeze({
  rate_bpm: (v) => isWithin(v, BEAT_LIMITS.rate_bpm),
  rhythm: (v) => RHYTHMS.includes(v),
  mechanics: (v) => MECHANICS.includes(v),
  response: (v) => isWithin(v, BEAT_LIMITS.response),
});
/** A complete beat, in a document's names: what is missing in `beat` or cannot be used is taken from `usual`. */
export function readBeat(beat, usual = BEAT) {
  const given = isObject(beat) ? beat : {};
  return Object.fromEntries(Object.entries(usual).map(([k, v]) => [k, BEAT_RULES[k](given[k]) ? given[k] : v]));
}
function readOffer(learner) {
  const given = isObject(learner) ? learner : {}, { value, locked } = isObject(given.realism) ? given.realism : {};
  return { doppler: given.doppler === true, realism: { value: isWithin(value, [0, 1]) ? value : 1, locked: locked === true } };
}
// (what is too long is cut, not dropped: it is the teacher's own writing)
function readRubric(rubric) {
  const { expected, notes } = isObject(rubric) ? rubric : {};
  return {
    expected: (Array.isArray(expected) ? expected : []).filter((v) => typeof v === 'string').slice(0, RUBRIC_LIMITS.expected).map((v) => v.slice(0, RUBRIC_LIMITS.expectedLength)),
    notes: typeof notes === 'string' ? notes.slice(0, RUBRIC_LIMITS.notesLength) : '',
  };
}

/** A new document: a normal heart, and no echo study until the author says there is one. */
export const blankEchoDocument = () => readEchoDocument(null);

/**
 * A complete and valid document, for the editor. What is missing or cannot be used has its
 * default. A heart that cannot be read comes back normal, and then the study is switched
 * off: the author must look at it before a learner sees a normal heart in its place.
 * heart_confirmed is kept only when it belongs to this heart, else it is null.
 */
export function readEchoDocument(input) {
  const given = isObject(input) ? input : {}, hasHeart = readable(given.heart), mark = heartMark(given);
  return {
    schema_version: ECHO_DOCUMENT_VERSION,
    has_study: given.has_study === true && hasHeart,
    heart: stated(hasHeart ? given.heart : { schema_version: SCHEMA_VERSION }),
    heart_confirmed: mark !== null && given.heart_confirmed === mark ? mark : null,
    beat: readBeat(given.beat),
    learner: readOffer(given.learner),
    rubric: readRubric(given.rubric),
  };
}

/** The size of a document as it is stored, in bytes (Infinity for what cannot be stored at all). */
export function echoDocumentBytes(input) {
  let text;
  try { text = JSON.stringify(input ?? null); } catch (e) {
    if (e instanceof TypeError || e instanceof RangeError) return Infinity;      // (it goes round in a circle, or too deep: no JSON)
    throw e;
  }
  return new TextEncoder().encode(text ?? '').length;
}

/** The text of an issue in the user's language. say: textsFrom(t). */
export const issueText = (say, issue) => say(ISSUE_KEYS[issue.code], issue.values);

/**
 * Every problem in a document: [{ level, code, path, message, values }]. message is English;
 * issueText() gives it in another language. Nothing stored (null) is no problem.
 * An 'error' keeps the room closed. As long as the author has not said that there is a study,
 * problems are warnings, except a document that is no object or too large to store. What is
 * wrong in the part for the teacher is a warning always: no learner sees it.
 */
export function echoDocumentIssues(input) {
  if (input === null || input === undefined) return [];
  const issues = [], open = input.has_study === true ? 'error' : 'warning';
  const say = (code, path, values = {}, level = open) => { issues.push({ level, code, path, message: fill(TEXTS[ISSUE_KEYS[code]], values), values }); };
  if (!isObject(input)) { say('not_an_object', '', {}, 'error'); return issues; }
  const unknown = (o, known, path, level) => { for (const k of Object.keys(o)) if (!known.includes(k)) say('unknown_field', `${path}${k}`, { field: `${path}${k}` }, level); };
  // a part of the document, or null when there is none to look at
  const part = (o, key, path, level) => {
    if (o[key] === undefined) return null;
    if (!isObject(o[key])) { say('section_format', path, { field: path }, level); return null; }
    unknown(o[key], FIELDS[key], `${path}.`, level);
    return o[key];
  };
  const bytes = echoDocumentBytes(input);
  if (bytes > DOCUMENT_MAX_BYTES) say('too_large', '', { size: String(Math.ceil(bytes / 1024)), limit: String(DOCUMENT_MAX_BYTES / 1024) }, 'error');
  unknown(input, FIELDS.document, '');
  if (input.schema_version !== ECHO_DOCUMENT_VERSION) say('schema_version', 'schema_version', { expected: ECHO_DOCUMENT_VERSION });
  if (typeof input.has_study !== 'boolean') say('has_study', 'has_study');
  else if (!input.has_study) say('no_study', 'has_study');

  if (input.heart === undefined) say('heart_missing', 'heart');
  else {
    for (const { path, message } of caseIssues(nameless(input.heart))) {
      const field = path.replace(/^case\.?/, '');
      say('heart_format', field ? `heart.${field}` : 'heart', { field: field || 'heart', problem: message });
    }
    const mark = heartMark(input);
    if (input.has_study === true && mark !== null && input.heart_confirmed !== mark) say('heart_not_confirmed', 'heart_confirmed');
    if (isObject(input.heart) && input.heart.case_id !== undefined) say('heart_name', 'heart.case_id', {}, 'warning');
  }

  const beat = part(input, 'beat', 'beat');
  if (beat) {
    const [low, high] = BEAT_LIMITS.rate_bpm.map(String), codes = { rate_bpm: 'beat_rate', rhythm: 'beat_rhythm', mechanics: 'beat_state', response: 'beat_response' };
    for (const [k, code] of Object.entries(codes)) if (beat[k] !== undefined && !BEAT_RULES[k](beat[k])) say(code, `beat.${k}`, k === 'rate_bpm' ? { low, high } : {});
  }
  const learner = part(input, 'learner', 'learner');
  if (learner) {
    if (learner.doppler !== undefined && typeof learner.doppler !== 'boolean') say('learner_doppler', 'learner.doppler');
    const realism = part(learner, 'realism', 'learner.realism');
    if (realism && ((realism.value !== undefined && !isWithin(realism.value, [0, 1])) || (realism.locked !== undefined && typeof realism.locked !== 'boolean'))) say('learner_realism', 'learner.realism');
  }
  const rubric = part(input, 'rubric', 'rubric', 'warning');
  if (rubric) {
    const { expected = [], notes = '' } = rubric;
    if (!Array.isArray(expected) || expected.length > RUBRIC_LIMITS.expected || !expected.every((v) => isText(v, RUBRIC_LIMITS.expectedLength))) say('rubric', 'rubric.expected', {}, 'warning');
    if (!isText(notes, RUBRIC_LIMITS.notesLength)) say('rubric', 'rubric.notes', {}, 'warning');
  }
  return issues;
}

/** Whether a learner may open the room: the author said that there is a study, and nothing in it is wrong. */
export function echoDocumentServable(input) {
  return isObject(input) && input.has_study === true && !echoDocumentIssues(input).some((i) => i.level === 'error');
}

/** What a host's list shows: { count, labelKey }. The key is the host's own. */
export function echoDocumentSummary(input) {
  const has = isObject(input) && input.has_study === true;
  return { count: has ? 1 : 0, labelKey: has ? 'echo_summary_study' : 'echo_summary_empty' };
}

/**
 * What the learner's browser gets: { schema_version, has_study, heart, beat, learner }, or
 * null when there is no study to open. The rubric and the heart's name are not in it. The heart's
 * findings are: the picture is drawn from them, in that browser. No screen shows them.
 */
export function learnerEcho(input) {
  if (!echoDocumentServable(input)) return null;
  const { schema_version, has_study, heart, beat, learner } = readEchoDocument(input);
  return { schema_version, has_study, heart, beat, learner };
}
