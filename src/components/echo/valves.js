// Valve lesions stated by what is measured at them: how far along its grades each valve has
// to be so that the solved circulation gives the stated valve area or regurgitant fraction.
import { CaseUnreachableError } from './errors.js';
import { valveReadings } from './engine/cardiac-model.js';
import { BoundedMap, dialsPath } from './engine/dials.js';
import { heartPath } from './heart.js';

// `flag`: the engine's name of the lesion; `reading`: what valveReadings calls the value;
// `tol`: how near it is solved to.
const STATED = {
  aortic: { flag: 'aorticStenosis', reading: 'aorticAreaCm2', tol: 0.005, unit: 'cm2', name: 'an aortic valve area' },
  mitral: { flag: 'mr', reading: 'regurgitantFractionPct', tol: 0.1, unit: '%', name: 'a mitral regurgitant fraction' },
};
const WORST = 2, NONE = -1;                                     // degree: -1 no lesion, 0 mild, 1 moderate, 2 severe
const _solved = new BoundedMap(96);

// The degree of one valve at which its reading is `want`; the reading changes one way with
// the degree, so the two ends bracket it (regula falsi, the Illinois form).
function degreeOf(read, want, { tol, unit, name }) {
  let a = NONE, b = WORST, fa = read(a) - want, fb = read(b) - want;
  if (Math.abs(fb) <= tol) return b;
  if (Math.abs(fa) <= tol) return a;
  if (fa * fb > 0) {
    const [lo, hi] = [fa + want, fb + want].sort((x, y) => x - y), text = (v) => (v > 50 && unit !== '%' ? 'no limit' : `${v.toFixed(unit === '%' ? 0 : 2)} ${unit}`);
    throw new CaseUnreachableError(`This heart cannot have ${name} of ${want} ${unit}: it can be from ${text(lo)} to ${text(hi)}.`);
  }
  let side = 0;
  for (let i = 0; i < 40; i++) {
    const c = (a * fb - b * fa) / (fb - fa), fc = read(c) - want;
    if (Math.abs(fc) <= tol) return c;
    if (fc * fb > 0) { b = c; fb = fc; if (side === -1) fa /= 2; side = -1; } else { a = c; fa = fc; if (side === 1) fb /= 2; side = 1; }
  }
  throw new CaseUnreachableError(`${name} of ${want} ${unit} was not found for this heart.`);
}

/**
 * The engine's valve flags for stated values, { aortic: cm2 | null, mitral: % | null }, in
 * a heart with these findings (as heartPath takes them) and these other flags. The rest of
 * the case holds: the ejection fraction and volume are solved again at every step.
 */
export function statedValveFlags(findings, flags, stated) {
  const valves = Object.keys(STATED).filter((v) => stated[v] != null);
  if (!valves.length) return flags;
  const id = JSON.stringify([findings, flags, stated]);
  let degree = _solved.get(id);
  const all = (d) => ({ ...flags, ...Object.fromEntries(valves.map((v) => [STATED[v].flag, true])), degree: { ...flags.degree, ...d } });
  if (!degree) {
    degree = Object.fromEntries(valves.map((v) => [v, 0]));
    // (the pump function left to the circulation depends a little on the valve, and one valve
    // on the other: again until all of them hold together)
    let off = [];
    for (let round = 0; round < 8; round++) {
      const { dials } = heartPath(findings, all(degree));
      const read = (v, d) => valveReadings(dialsPath(dials, all({ ...degree, [v]: d })))[STATED[v].reading];
      off = valves.filter((v) => Math.abs(read(v, degree[v]) - stated[v]) > 2 * STATED[v].tol);
      if (round && !off.length) break;
      for (const v of valves) degree = { ...degree, [v]: degreeOf((d) => read(v, d), stated[v], STATED[v]) };
    }
    if (off.length) throw new CaseUnreachableError('The stated valve values cannot be shown together in this heart.');
    _solved.set(id, degree);
  }
  return all(degree);
}
