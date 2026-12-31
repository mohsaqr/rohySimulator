// The author's editor without the screen. A control shows a value of the document and writes it
// back at the same place; a document nobody touched stays exactly what it was. Pure functions.
import { LIMITS, TERRITORIES, VALVE_GRADES, VALVE_LESIONS } from '../case.js';
import { BEAT_LIMITS, heartMark } from '../caseDocument.js';

const LV = ['heart', 'findings', 'left_ventricle'], VALVES = ['heart', 'findings', 'valves'], PERICARDIUM = ['heart', 'findings', 'pericardium'];

/** The value at a path, undefined when there is none. */
export const valueAt = (document, path) => path.reduce((v, k) => v?.[k], document);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** The document with another value at a path; undefined takes it out. The one given stays as it
 *  is, and comes back itself when that is the value it has. */
export function withValue(document, path, value) {
  if (same(valueAt(document, path), value)) return document;
  const [k, ...rest] = path, next = Array.isArray(document) ? [...document] : { ...document };
  if (rest.length) next[k] = withValue(document?.[k] ?? {}, rest, value);
  else if (value === undefined) delete next[k];
  else next[k] = value;
  return next;
}

// percent: the document holds a share (0..1), the author reads per cent. optional: it may be
// left unstated; start: what it is stated as first. usual: what counts when it is left out.
const number = (key, path, range, step, unit, more = {}) => Object.freeze({ key, path, range, step, unit, digits: step < 0.1 ? 2 : step < 1 ? 1 : 0, usual: 0, ...more });
const share = (key, path, range, more) => number(key, path, range, 0.05, ' %', { percent: true, digits: 0, ...more });
export const NUMBERS = Object.freeze({
  ejectionFraction: number('finding_ejection_fraction', [...LV, 'ejection_fraction_pct'], LIMITS.ejection_fraction_pct, 1, ' %', { optional: true, start: 60 }),
  filledVolume: number('finding_filled_volume', [...LV, 'end_diastolic_volume_ml'], LIMITS.end_diastolic_volume_ml, 5, ' mL', { optional: true, start: 115 }),
  fluid: number('finding_fluid', [...PERICARDIUM, 'effusion_cm'], LIMITS.effusion_cm, 0.1, ' cm'),
  tamponade: share('finding_tamponade', [...PERICARDIUM, 'tamponade'], LIMITS.tamponade),
  strain: share('finding_strain', ['heart', 'findings', 'right_ventricle', 'strain'], LIMITS.strain),
  aorticArea: number('finding_aortic_area', [...VALVES, 'aortic_valve_area_cm2'], LIMITS.aortic_valve_area_cm2, 0.05, ' cm\u00b2', { optional: true, start: 1 }),
  mitralFraction: number('finding_mitral_fraction', [...VALVES, 'mitral_regurgitant_fraction_pct'], LIMITS.mitral_regurgitant_fraction_pct, 1, ' %', { optional: true, start: 30 }),
  rate: number('beat_rate', ['beat', 'rate_bpm'], BEAT_LIMITS.rate_bpm, 1, ' /min', { usual: 72 }),
  response: share('beat_response', ['beat', 'response'], BEAT_LIMITS.response, { usual: 1 }),
  realism: share('learner_realism', ['learner', 'realism', 'value'], [0, 1], { usual: 1 }),
});
/** The controls that are no numbers: switches, choices, texts. */
export const FIELDS = Object.freeze({
  hasStudy: ['has_study'], followsRate: ['heart', 'circulation', 'follows_heart_rate'], grain: ['heart', 'speckle_seed'],
  regional: [...LV, 'regional'], lesions: [...VALVES, 'lesions'], grade: [...VALVES, 'grade'],
  rhythm: ['beat', 'rhythm'], mechanics: ['beat', 'mechanics'], doppler: ['learner', 'doppler'], realismLocked: ['learner', 'realism', 'locked'],
  expected: ['rubric', 'expected'], notes: ['rubric', 'notes'],
});

/** A number as the author reads it. */
export const numberText = ({ percent, digits, unit }, v) => `${(percent ? v * 100 : v).toFixed(digits)}${unit}`;

// ---- wall motion ----
const regionalOf = (document) => valueAt(document, FIELDS.regional) ?? [];
/** The territories a row may choose from: its own, and those no other row has. */
export const territoriesFor = (document, row = -1) => { const taken = regionalOf(document).filter((_, i) => i !== row).map((r) => r.territory); return TERRITORIES.filter((t) => !taken.includes(t)); };
/** One more territory, the next free one; the same document when all are listed. */
export function addTerritory(document) {
  const [territory] = territoriesFor(document);
  return territory ? withValue(document, FIELDS.regional, [...regionalOf(document), { territory, severity: 0.8, scar: 0 }]) : document;
}
export const removeTerritory = (document, row) => withValue(document, FIELDS.regional, regionalOf(document).filter((_, i) => i !== row));
export const changeTerritory = (document, row, change) => withValue(document, FIELDS.regional, regionalOf(document).map((r, i) => (i === row ? { ...r, ...change } : r)));
export const SEVERITY = share('finding_severity', null, LIMITS.severity), SCAR = share('finding_scar', null, LIMITS.scar);

// ---- valve lesions: a grade belongs to a list that is not empty ----
export function switchLesion(document, lesion, on) {
  const listed = valueAt(document, FIELDS.lesions) ?? [], next = VALVE_LESIONS.filter((l) => (l === lesion ? on : listed.includes(l)));
  const grade = next.length ? valueAt(document, FIELDS.grade) ?? VALVE_GRADES[1] : undefined;
  return withValue(withValue(document, FIELDS.lesions, next), FIELDS.grade, grade);
}

// ---- the teacher's list: one finding on a line ----
export const linesOf = (expected) => (expected ?? []).join('\n');
export const expectedOf = (text) => text.split('\n').map((l) => l.trim()).filter((l) => l !== '');

/**
 * The document after its heart was worked out: heart_confirmed says so, or no longer does when
 * the heart cannot be shown. answer: what the session's onReading() is told. An answer about
 * another heart than the document's changes nothing.
 */
export function confirmHeart(document, answer) {
  const mark = answer?.reading || answer?.unreachable ? heartMark({ heart: answer.heart }) : null;
  if (mark === null || heartMark(document) !== mark) return document;
  if (answer.reading) return withValue(document, ['heart_confirmed'], mark);
  return document.heart_confirmed === mark ? { ...document, heart_confirmed: null } : document;
}

/**
 * What was set next to what was measured, for echo.read()'s answer: [{ key, territory, set,
 * setKey, measured }]. set and measured are finished texts; set is null when nothing was
 * stated. setKey: what was set, when that is another thing than what is measured (a degree of
 * tamponade is set, a pressure is measured).
 */
export function readingRows({ set, measured }) {
  const { left_ventricle: lv, pericardium, right_ventricle: rv, valves } = set, { leftVentricle, solved } = measured;
  const say = (v, digits, unit) => (v == null ? null : `${v.toFixed(digits)}${unit}`), percent = (v) => say(v * 100, 0, ' %');
  const row = (key, stated, read, more = {}) => ({ key, territory: null, set: stated, setKey: null, measured: read, ...more });
  return [
    row('finding_ejection_fraction', say(lv.ejection_fraction_pct, 0, ' %'), say(leftVentricle.ejectionFractionPct, 1, ' %')),
    row('finding_filled_volume', say(lv.end_diastolic_volume_ml, 0, ' mL'), say(leftVentricle.endDiastolicVolumeMl, 0, ' mL')),
    ...lv.regional.map((r) => row('reading_wall_movement', percent(r.severity), say(leftVentricle.wallMovementPct[r.territory], 0, ' %'), { territory: r.territory, setKey: 'finding_severity' })),
    row('finding_fluid', say(pericardium.effusion_cm, 1, ' cm'), say(measured.effusionCm, 2, ' cm')),
    row('finding_right_atrial_pressure', percent(pericardium.tamponade), say(solved.rightAtrialPressure, 1, ' mmHg'), { setKey: 'finding_tamponade' }),
    row('finding_ventricle_ratio', percent(rv.strain), say(measured.rightVentricle.ratio, 2, ''), { setKey: 'finding_strain' }),
    ...(solved.valves.aorticAreaCm2 === null ? [] : [row('finding_aortic_area', say(valves.aortic_valve_area_cm2, 2, ' cm\u00b2'), say(solved.valves.aorticAreaCm2, 2, ' cm\u00b2'))]),
    ...(solved.valves.regurgitantFractionPct < 1 ? [] : [row('finding_mitral_fraction', say(valves.mitral_regurgitant_fraction_pct, 0, ' %'), say(solved.valves.regurgitantFractionPct, 0, ' %'))]),
  ];
}
