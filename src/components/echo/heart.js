// From a case's findings to the engine's `path`: what the circulation is solved for, and
// how the drawing is fitted so that tracing it gives the case's numbers back.
import { geometryAt, hemoSummary } from './engine/cardiac-model.js';
import { rwmaBlend } from './engine/anatomy.js';
import { BoundedMap, dialsPath } from './engine/dials.js';
import { cavityOutline, discVolume } from './outline.js';
import { CaseUnreachableError } from './errors.js';

// Remodelling of a dilated ventricle grows with the stated end-diastolic volume: none up
// to 120 mL, EchoSim's severe dilated heart from 225 mL.
const dilatedWeight = (edv) => (edv > 120 ? Math.min(1, (edv - 120) / 105) : 0);

/** Share (0..1) of the ventricle's inward movement that is lost to its regional findings:
 *  the mean over the wall, from the apex to just below the annulus. */
export function movementLost(regional) {
  if (!regional.length) return 0;
  const { A } = geometryAt(0, dialsPath({ regional }));
  let sum = 0, n = 0;
  for (let i = 0; i < 16; i++) for (let j = 0; j < 48; j++) {
    const y = A.lv.apexY + (i + 0.5) / 16 * 7.5, a = j * Math.PI / 24;
    sum += rwmaBlend(2.5 * Math.cos(a), y, 2.5 * Math.sin(a), A); n++;
  }
  return sum / n;
}

/** Biplane volume (mL) of the cavity traced in the four- and two-chamber views. */
export const tracedVolume = (G) => discVolume(cavityOutline(G, 'A4C'), cavityOutline(G, 'A2C'));

// The drawn cavity follows the solved volume, but a traced outline misses the outflow
// tract and a wall that stands still leaves its share to the others. Two factors make the
// trace agree: `volume` (the size of the cavity, only for a stated volume) and `kappa`
// (how much of the volume change the walls that can move carry out).
const FIT = { kappa: [0.05, 3], volume: [0.8, 1.6], efTol: 0.1, edvTol: 0.3, efMiss: 1, edvMiss: 3 };
function solve(f, x0, x1, [lo, hi], tol) {
  let a = x0, fa = f(a), b = Math.min(hi, Math.max(lo, x1(fa))), fb = f(b);
  for (let i = 0; i < 10 && Math.abs(fb) > tol && fb !== fa; i++) {
    const c = Math.min(hi, Math.max(lo, b - fb * (b - a) / (fb - fa)));
    a = b; fa = fb; b = c; fb = f(b);
  }
  return Math.abs(fa) < Math.abs(fb) ? { x: a, off: fa } : { x: b, off: fb };
}
const _fits = new BoundedMap(96);
function fitOf(path, efPct, edvMl) {
  const { key, dilated, regional } = path.dials, id = JSON.stringify([key, dilated, regional, edvMl]);
  let fit = _fits.get(id);
  if (fit) return fit;
  const ed = (volume) => tracedVolume(geometryAt(0, { ...path, fit: { kappa: 1, volume } }));
  let volume = 1;
  if (edvMl != null) {
    const r = solve((v) => ed(v) - edvMl, 1, (off) => edvMl / (edvMl + off), FIT.volume, FIT.edvTol);
    if (Math.abs(r.off) > FIT.edvMiss) throw new CaseUnreachableError(`A ventricle of ${edvMl} mL cannot be drawn with the case's other findings (${Math.abs(r.off).toFixed(0)} mL off).`);
    volume = r.x;
  }
  const edv = ed(volume), tMin = hemoSummary(path).tMinVol;
  const miss = (kappa) => 100 * (1 - tracedVolume(geometryAt(tMin, { ...path, fit: { kappa, volume } })) / edv) - efPct;
  const r = solve(miss, 1, (off) => 1 - off / efPct, FIT.kappa, FIT.efTol);
  if (Math.abs(r.off) > FIT.efMiss) {
    throw new CaseUnreachableError(`The walls that still move cannot give an ejection fraction of ${efPct.toFixed(0)} % in this case (it is drawn at ${(efPct + r.off).toFixed(0)} %): lower the regional severity or change the ejection fraction.`);
  }
  fit = Object.freeze({ kappa: r.x, volume });
  _fits.set(id, fit);
  return fit;
}

/**
 * The engine's path for a heart.
 * findings: { efPct|null, edvMl|null, rvStrain, tamponade, effusionCm, regional: [{ region, sev, scar }] }.
 *  - No stated EF: the circulation's own, less the movement its regional findings take away.
 *  - No stated volume: the circulation's own at a normal pump function (a low EF alone
 *    does not make the ventricle large).
 * hr (bpm): the rate the circulation runs at; null: the reference rate, where the stated
 * values hold. The ventricle and the fit are always those of the reference rate.
 */
export function heartPath(findings, flags = {}, hr = null) {
  const { efPct, edvMl, ...rest } = findings;
  const own = hemoSummary(dialsPath({ ...rest, regional: [] }, flags)), regional = rest.regional || [];
  const lost = movementLost(regional), solveEf = efPct ?? (lost > 0 ? own.EF * (1 - lost) : null);
  const dials = { ...rest, efPct: solveEf, edvMl: edvMl ?? (solveEf != null ? own.EDV : null), dilated: dilatedWeight(edvMl) };
  const at = dialsPath(dials, flags);
  const fit = fitOf(at, solveEf ?? own.EF, edvMl ?? null);
  return { ...dialsPath(dials, flags, hr), fit };
}
