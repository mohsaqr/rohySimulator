// A patient who gets worse or better: the case at any moment between two stated ones.
// Every number in the case format moves in a straight line from one end to the other, so a
// case in between is always a valid one (fluid is there whenever there is tamponade). What
// can only be there or not - which valve lesions there are, and their grade - cannot change
// gradually and is refused.
import { casePath, LIMITS, readCase, SCHEMA_VERSION } from './case.js';
import { geometryAt, hemoSummary } from './engine/cardiac-model.js';
import { lumenDist } from './engine/anatomy.js';
import { tracedVolume } from './heart.js';
import { InputError, TransitionError } from './errors.js';

const between = (a, b, f) => (f <= 0 ? a : f >= 1 ? b : a + (b - a) * f);

// A value that one end states and the other leaves to the circulation: written out as what
// that heart shows. (Both leave it: it stays unstated, and follows the rest.)
function writtenOut(c, other) {
  const lv = c.findings.left_ventricle, olv = other.findings.left_ventricle, out = { ...lv };
  const needEf = lv.ejection_fraction_pct === null && olv.ejection_fraction_pct !== null, needEdv = lv.end_diastolic_volume_ml === null && olv.end_diastolic_volume_ml !== null;
  if (!needEf && !needEdv) return c;
  const path = casePath(c);
  const kept = (key, v) => Math.min(LIMITS[key][1], Math.max(LIMITS[key][0], v));     // (a heart's own value may lie just outside what a case may state)
  if (needEf) out.ejection_fraction_pct = kept('ejection_fraction_pct', path.dials.efPct ?? hemoSummary(path).EF);
  if (needEdv) out.end_diastolic_volume_ml = kept('end_diastolic_volume_ml', tracedVolume(geometryAt(0, path)));
  return { ...c, findings: { ...c.findings, left_ventricle: out } };
}

/** Why two cases cannot turn into each other, as [{ path, message }]; empty when they can. */
export function transitionIssues(from, to) {
  const a = readCase(from), b = readCase(to), issues = [], va = a.findings.valves, vb = b.findings.valves;
  if (JSON.stringify([...va.lesions].sort()) !== JSON.stringify([...vb.lesions].sort())) issues.push({ path: 'case.findings.valves.lesions', message: 'must be the same at both ends: a lesion is there or it is not' });
  else if (va.grade !== vb.grade && va.lesions.length) issues.push({ path: 'case.findings.valves.grade', message: 'must be the same at both ends: there is nothing between two grades' });
  for (const k of Object.keys(va)) if (k !== 'lesions' && k !== 'grade' && (va[k] === null) !== (vb[k] === null)) issues.push({ path: `case.findings.valves.${k}`, message: 'must be stated at both ends or at neither' });
  if (a.circulation.follows_heart_rate !== b.circulation.follows_heart_rate) issues.push({ path: 'case.circulation.follows_heart_rate', message: 'must be the same at both ends' });
  return issues;
}

/**
 * The case at `fraction` (0..1) of the way from one case to another, ready for setCase.
 * A value only one end states is written out at the other as what that heart shows, at
 * fraction 0 and 1 too. The patient stays the same: case_id and speckle_seed are those of
 * `from`. Throws CaseFormatError for a case that is not valid, TransitionError (with
 * `issues`) for two that cannot turn into each other. Whether the model can show the case
 * in between is known when it is solved (CaseUnreachableError), as for any case.
 */
export function transition(from, to, fraction) {
  if (typeof fraction !== 'number' || !(fraction >= 0 && fraction <= 1)) throw new InputError(`fraction must be a number from 0 to 1, got ${String(fraction)}`);
  const issues = transitionIssues(from, to);
  if (issues.length) throw new TransitionError(issues);
  const ra = readCase(from), rb = readCase(to), a = writtenOut(ra, rb).findings, b = writtenOut(rb, ra).findings;
  const mixed = (x, y) => Object.fromEntries(Object.keys(x).filter((k) => typeof x[k] === 'number').map((k) => [k, between(x[k], y[k], fraction)]));
  const walls = new Map();
  for (const [i, list] of [a.left_ventricle.regional, b.left_ventricle.regional].entries()) for (const r of list) walls.set(r.territory, { ...walls.get(r.territory), [i]: r });
  const none = { severity: 0, scar: 0 }, regional = [...walls].map(([territory, w]) => ({ territory, ...mixed(w[0] || none, w[1] || none) }));
  return {
    schema_version: SCHEMA_VERSION,
    ...(ra.case_id !== null && { case_id: ra.case_id }),
    findings: {
      left_ventricle: { ...mixed(a.left_ventricle, b.left_ventricle), regional },
      pericardium: mixed(a.pericardium, b.pericardium),
      right_ventricle: mixed(a.right_ventricle, b.right_ventricle),
      valves: { ...mixed(a.valves, b.valves), lesions: a.valves.lesions, ...(a.valves.grade !== null && { grade: a.valves.grade }) },
    },
    circulation: { ...ra.circulation },
    speckle_seed: ra.speckle_seed,
  };
}

/**
 * The case at a time on a course of several stated cases: points [{ at, case }] in the
 * order of their times (any unit). Before the first and after the last it stays as it is.
 */
export function caseAlong(points, at) {
  if (!Array.isArray(points) || points.length < 2 || points.some((p) => !p || !Number.isFinite(p.at)) || points.some((p, i) => i && !(p.at > points[i - 1].at))) throw new InputError('A course needs at least two points { at, case }, each later than the one before');
  if (!Number.isFinite(at)) throw new InputError(`at must be a number, got ${String(at)}`);
  let i = points.findIndex((p) => p.at >= at);
  i = i < 0 ? points.length - 1 : Math.max(1, i);
  const [p, q] = [points[i - 1], points[i]];
  return transition(p.case, q.case, Math.min(1, Math.max(0, (at - p.at) / (q.at - p.at))));
}

const AROUND = Array.from({ length: 48 }, (_, i) => { const y = 1 - (2 * i + 1) / 48, a = i * 2.39996, r = Math.sqrt(1 - y * y); return [r * Math.cos(a), y, r * Math.sin(a)]; });
const REACH = 8;                                                              // cm: a ray longer than this left through a vein
const CHAMBERS = [['LV', (A) => [0, (A.lv.apexY + A.valves.mitral.c[1]) / 2, 0]], ['RV', (A) => A.rv.c], ['LA_BODY', (A) => A.la.c], ['RA_NOFOLD', (A) => A.ra.c]];
// a point well inside the chamber: the right ventricle is a crescent, its centre is in the septum
const inside = (A, chamber, [x, y, z]) => Array.from({ length: 9 }, (_, i) => [x - i * 0.4, y, z]).reduce((a, b) => (lumenDist(...b, A, chamber) < lumenDist(...a, A, chamber) ? b : a));
/**
 * How far (mm) anything drawn moves between two cases at the same moment of the beat: the
 * largest distance between the inner walls of any chamber, looked at in 48 directions, at
 * the filled and at the emptied heart, or the change in the depth of the fluid. Solves both.
 */
export function transitionSize(from, to) {
  const pa = casePath(readCase(transition(from, to, 0))), pb = casePath(readCase(transition(from, to, 1)));
  const moments = [[geometryAt(0, pa).A, geometryAt(0, pb).A], [geometryAt(hemoSummary(pa).tMinVol, pa).A, geometryAt(hemoSummary(pb).tMinVol, pb).A]];
  const moved = moments.flatMap(([A, B]) => CHAMBERS.flatMap(([chamber, centre]) => {
    const c = inside(A, chamber, centre(A));
    return AROUND.map((u) => {
      const at = (r) => [c[0] + u[0] * r, c[1] + u[1] * r, c[2] + u[2] * r];
      let r = 0.1;
      while (r < REACH && lumenDist(...at(r), A, chamber) < 0) r += 0.02;
      return r < REACH ? 10 * Math.abs(lumenDist(...at(r), B, chamber) - lumenDist(...at(r), A, chamber)) : 0;   // (how far the other heart's wall is from this one's)
    });
  }));
  return Math.max(10 * Math.abs(pa.dials.effusionCm - pb.dials.effusionCm), ...moved);
}
/** Into how many steps to divide a change so that each moves the walls about stepMm. At
 *  0.5 mm (about a pixel and a half of the full-size picture, a tenth of what a wall moves in
 *  a beat) a step changes the picture less than the heartbeat does from one frame to the
 *  next; on a heart that stands still take 0.25. */
export function stepsFor(from, to, stepMm = 0.5) {
  if (typeof stepMm !== 'number' || !(stepMm > 0)) throw new InputError(`stepMm must be a number above 0, got ${String(stepMm)}`);
  return Math.max(1, Math.ceil(transitionSize(from, to) / stepMm));
}
