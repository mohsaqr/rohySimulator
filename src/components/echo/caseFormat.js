// The case format: what is wrong with this heart, in continuous values with units.
// CASE_FORMAT.md describes it; schemas/echo-case-1.0.schema.json is the same in JSON
// Schema (a test keeps the two in step).
import { CaseFormatError } from './errors.js';

export const SCHEMA_VERSION = '1.0.0';
export const TERRITORIES = Object.freeze(['septal', 'anteroseptal', 'anterior', 'lateral', 'inferior', 'inferolateral', 'apical']);
export const VALVE_LESIONS = Object.freeze(['aortic_stenosis', 'mitral_regurgitation', 'mitral_stenosis', 'tricuspid_regurgitation']);
export const VALVE_GRADES = Object.freeze(['mild', 'moderate', 'severe']);
/** Range of every number in the format. */
export const LIMITS = Object.freeze({
  ejection_fraction_pct: Object.freeze([15, 70]),
  end_diastolic_volume_ml: Object.freeze([60, 280]),
  severity: Object.freeze([0, 1]),
  scar: Object.freeze([0, 1]),
  effusion_cm: Object.freeze([0, 3]),
  tamponade: Object.freeze([0, 1]),
  strain: Object.freeze([0, 1]),
  aortic_valve_area_cm2: Object.freeze([0.6, 1.7]),
  mitral_regurgitant_fraction_pct: Object.freeze([5, 60]),
  speckle_seed: Object.freeze([0, 2147483647]),
});
// a valve stated by a measured value has the lesion that value belongs to
const STATES = { aortic_valve_area_cm2: 'aortic_stenosis', mitral_regurgitant_fraction_pct: 'mitral_regurgitation' };
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Every problem in a case, as [{ path, message }]; an empty list for a valid one. */
export function caseIssues(input) {
  const issues = [];
  const say = (path, message) => { issues.push({ path, message }); };
  const object = (v, path, keys) => {
    if (v === undefined) return {};
    if (!isObject(v)) { say(path, 'must be an object'); return {}; }
    for (const k of Object.keys(v)) if (!keys.includes(k)) say(`${path}.${k}`, `is not part of the format (known here: ${keys.join(', ')})`);
    return v;
  };
  const number = (o, key, path, { integer = false } = {}) => {
    const v = o[key];
    if (v === undefined) return;
    const [lo, hi] = LIMITS[key];
    if (typeof v !== 'number' || !Number.isFinite(v)) say(`${path}.${key}`, `must be a number, got ${v === null ? 'null' : typeof v === 'number' ? v : typeof v}`);
    else if (v < lo || v > hi) say(`${path}.${key}`, `must be between ${lo} and ${hi}, got ${v}`);
    else if (integer && !Number.isInteger(v)) say(`${path}.${key}`, `must be a whole number, got ${v}`);
  };
  if (!isObject(input)) { say('case', 'must be an object'); return issues; }
  const c = object(input, 'case', ['schema_version', 'case_id', 'findings', 'circulation', 'speckle_seed']);
  if (c.schema_version !== SCHEMA_VERSION) say('case.schema_version', `must be "${SCHEMA_VERSION}", got ${JSON.stringify(c.schema_version)}`);
  if (c.case_id !== undefined && (typeof c.case_id !== 'string' || !c.case_id.trim())) say('case.case_id', 'must be a text that is not empty');
  number(c, 'speckle_seed', 'case', { integer: true });
  const circ = object(c.circulation, 'case.circulation', ['follows_heart_rate']);
  if (circ.follows_heart_rate !== undefined && typeof circ.follows_heart_rate !== 'boolean') say('case.circulation.follows_heart_rate', 'must be true or false');

  const f = object(c.findings, 'case.findings', ['left_ventricle', 'pericardium', 'right_ventricle', 'valves']);
  const lv = object(f.left_ventricle, 'case.findings.left_ventricle', ['ejection_fraction_pct', 'end_diastolic_volume_ml', 'regional']);
  number(lv, 'ejection_fraction_pct', 'case.findings.left_ventricle');
  number(lv, 'end_diastolic_volume_ml', 'case.findings.left_ventricle');
  if (lv.regional !== undefined) {
    if (!Array.isArray(lv.regional)) say('case.findings.left_ventricle.regional', 'must be a list');
    else {
      const seen = new Set();
      lv.regional.forEach((r, i) => {
        const at = `case.findings.left_ventricle.regional[${i}]`, o = object(r, at, ['territory', 'severity', 'scar']);
        if (!TERRITORIES.includes(o.territory)) say(`${at}.territory`, `must be one of ${TERRITORIES.join(', ')}, got ${JSON.stringify(o.territory)}`);
        else if (seen.has(o.territory)) say(`${at}.territory`, `"${o.territory}" is listed twice`);
        seen.add(o.territory);
        if (o.severity === undefined) say(`${at}.severity`, 'is required');
        number(o, 'severity', at); number(o, 'scar', at);
      });
    }
  }
  const pc = object(f.pericardium, 'case.findings.pericardium', ['effusion_cm', 'tamponade']);
  number(pc, 'effusion_cm', 'case.findings.pericardium'); number(pc, 'tamponade', 'case.findings.pericardium');
  if (pc.tamponade > 0 && !(pc.effusion_cm > 0)) say('case.findings.pericardium.tamponade', 'needs fluid: set effusion_cm above 0');
  number(object(f.right_ventricle, 'case.findings.right_ventricle', ['strain']), 'strain', 'case.findings.right_ventricle');
  const v = object(f.valves, 'case.findings.valves', ['lesions', 'grade', ...Object.keys(STATES)]);
  if (v.lesions !== undefined) {
    if (!Array.isArray(v.lesions)) say('case.findings.valves.lesions', 'must be a list');
    else v.lesions.forEach((l, i) => { if (!VALVE_LESIONS.includes(l)) say(`case.findings.valves.lesions[${i}]`, `must be one of ${VALVE_LESIONS.join(', ')}, got ${JSON.stringify(l)}`); });
  }
  for (const [key, lesion] of Object.entries(STATES)) {
    number(v, key, 'case.findings.valves');
    if (v[key] !== undefined && Array.isArray(v.lesions) && v.lesions.includes(lesion)) say(`case.findings.valves.${key}`, `states the ${lesion.replace('_', ' ')} itself: take "${lesion}" out of the list`);
  }
  if (v.grade !== undefined && !VALVE_GRADES.includes(v.grade)) say('case.findings.valves.grade', `must be one of ${VALVE_GRADES.join(', ')}, got ${JSON.stringify(v.grade)}`);
  if (Array.isArray(v.lesions) && v.lesions.length && v.grade === undefined) say('case.findings.valves.grade', 'is required when a lesion is listed');
  return issues;
}

/** The case with every default written out. Throws CaseFormatError with all problems. */
export function readCase(input) {
  const issues = caseIssues(input);
  if (issues.length) throw new CaseFormatError(issues);
  const f = input.findings || {}, lv = f.left_ventricle || {}, pc = f.pericardium || {}, v = f.valves || {};
  return {
    schema_version: SCHEMA_VERSION,
    case_id: input.case_id ?? null,
    findings: {
      left_ventricle: {
        ejection_fraction_pct: lv.ejection_fraction_pct ?? null,
        end_diastolic_volume_ml: lv.end_diastolic_volume_ml ?? null,
        regional: (lv.regional || []).map((r) => ({ territory: r.territory, severity: r.severity, scar: r.scar ?? 0 })),
      },
      pericardium: { effusion_cm: pc.effusion_cm ?? 0, tamponade: pc.tamponade ?? 0 },
      right_ventricle: { strain: f.right_ventricle?.strain ?? 0 },
      valves: { lesions: [...new Set(v.lesions || [])], grade: v.lesions?.length ? v.grade : null, aortic_valve_area_cm2: v.aortic_valve_area_cm2 ?? null, mitral_regurgitant_fraction_pct: v.mitral_regurgitant_fraction_pct ?? null },
    },
    circulation: { follows_heart_rate: input.circulation?.follows_heart_rate ?? false },
    speckle_seed: input.speckle_seed ?? 0,
  };
}
