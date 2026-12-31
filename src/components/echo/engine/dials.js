// The continuous findings of a case, as the engine reads them. Not from EchoSim.
//
// EchoSim's engine takes a `path` object of on/off flags. Echoyon adds one more field,
// path.dials (dialsPath below), and the engine modules read a finding through the
// functions here: with flags only they give EchoSim's value exactly, with dials the
// weight or size of the finding.

/** a at w <= 0, b at w >= 1 (exactly), a straight line between. */
export const mix = (a, b, w) => (w <= 0 ? a : w >= 1 ? b : a + (b - a) * w);

/** Degree of tamponade, 0..1. */
export const tamponadeOf = (path) => (path.dials ? path.dials.tamponade : path.tamponade ? 1 : 0);
/** Right-ventricular pressure load (strain), 0..1. */
export const rvStrainOf = (path) => (path.dials ? path.dials.rvStrain : path.rvpo ? 1 : 0);
/** Whether there is pericardial fluid. */
export const hasEffusion = (path) => (path.dials ? path.dials.effusionCm > 0 : !!path.effusion);

/** Weight of dilated remodelling (a wider mitral annulus, a relatively thinner wall,
 *  tethered leaflets), 0..1. */
export const dilatedOf = (path) => (path.dials ? path.dials.dilated : 0);

/** A value of a graded valve lesion. table: { mild, moderate, severe }; valve: 'aortic' or
 *  'mitral'. The grade's own value, or, when the path states how far along the grades that
 *  valve is (path.degree[valve]: -1 none, 0 mild, 1 moderate, 2 severe, anything between),
 *  the straight line between its neighbours. `none`: the value without the lesion. */
export function gradedOf(table, path, grade, valve, none) {
  const at = path.degree?.[valve];
  if (at == null) return table[grade];
  return at < 0 ? mix(none, table.mild, at + 1) : at <= 1 ? mix(table.mild, table.moderate, at) : mix(table.moderate, table.severe, at - 1);
}

/** Weight of the thick wall of a ventricle that works against pressure, 0..1: all of it in
 *  every grade of aortic stenosis, less below the mildest. */
export const hypertrophyOf = (path) => (path.lvh ? 1 : !path.aorticStenosis ? 0 : path.degree?.aortic == null ? 1 : Math.min(1, Math.max(0, path.degree.aortic + 1)));

const FLAGS = ['aorticStenosis', 'lvh', 'mr', 'mitralStenosis', 'tr', 'asd', 'vsd', 'grade', 'degree'];
/** The preset flags of a path that may stand beside dials (valve lesions). */
export function flagsOf(path) {
  const out = {};
  for (const f of FLAGS) if (path[f]) out[f] = path[f];
  return out;
}

/** Heart rate (bpm) the circulation of a case is solved at: 72, rising to the 110 of
 *  full tamponade (the rates EchoSim's normal heart and tamponade were set up at). */
export const referenceRate = (tamponade) => mix(72, 110, tamponade);

/**
 * Build the engine's `path` from dial values.
 * dials: { efPct|null, edvMl|null (what the circulation is solved for), dilated, rvStrain, tamponade, effusionCm, regional: [{ region, sev, scar }] }
 * flags: preset valve flags; hr: the rate the circulation runs at (default: referenceRate).
 */
export function dialsPath(dials, flags = {}, hr = null) {
  const d = {
    efPct: dials.efPct ?? null, edvMl: dials.edvMl ?? null, dilated: dials.dilated || 0, rvStrain: dials.rvStrain || 0,
    tamponade: dials.tamponade || 0, effusionCm: dials.effusionCm || 0,
    regional: (dials.regional || []).filter((r) => r.sev > 0 || r.scar > 0),
  };
  // one text per circulation: what only the drawing reads is not part of it
  d.key = JSON.stringify([d.efPct, d.edvMl, d.rvStrain, d.tamponade, flagsOf(flags)]);
  return { ...flagsOf(flags), dials: Object.freeze(d), hr: hr ?? referenceRate(d.tamponade) };
}

/** A Map that forgets its oldest entry beyond `max` (a dial being dragged makes a new
 *  case at every step). */
export class BoundedMap extends Map {
  constructor(max) { super(); this.max = max; }
  set(k, v) {
    super.set(k, v);
    if (this.size > this.max) this.delete(this.keys().next().value);
    return this;
  }
}
