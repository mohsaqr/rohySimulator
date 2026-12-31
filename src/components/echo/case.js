// A case for the engine: what is wrong with this heart, as the `path` the model is solved for.
// The format itself is in caseFormat.js, which does without the heart model, so that a host
// can check a stored case without loading it.
import { heartPath } from './heart.js';
import { VALVE_GRADES } from './caseFormat.js';
import { statedValveFlags } from './valves.js';

export { SCHEMA_VERSION, TERRITORIES, VALVE_LESIONS, VALVE_GRADES, LIMITS, caseIssues, readCase } from './caseFormat.js';
const FLAG = { aortic_stenosis: 'aorticStenosis', mitral_regurgitation: 'mr', mitral_stenosis: 'mitralStenosis', tricuspid_regurgitation: 'tr' };

/** The engine's `path` for a case from readCase(); hr (bpm): the rate its circulation
 *  runs at, or null for the reference rate. */
export function casePath(c, hr = null) {
  const { left_ventricle: lv, pericardium: pc, right_ventricle: rv, valves } = c.findings;
  const flags = Object.fromEntries(valves.lesions.map((l) => [FLAG[l], true]));
  if (valves.lesions.length) flags.grade = valves.grade;
  // (a graded stenosis is a point on the same scale as a stated valve area)
  if (flags.aorticStenosis) flags.degree = { aortic: VALVE_GRADES.indexOf(valves.grade) };
  const findings = {
    efPct: lv.ejection_fraction_pct, edvMl: lv.end_diastolic_volume_ml, rvStrain: rv.strain,
    tamponade: pc.tamponade, effusionCm: pc.effusion_cm,
    regional: lv.regional.map((r) => ({ region: r.territory, sev: r.severity, scar: r.scar })),
  };
  return heartPath(findings, statedValveFlags(findings, flags, { aortic: valves.aortic_valve_area_cm2, mitral: valves.mitral_regurgitant_fraction_pct }), hr);
}
