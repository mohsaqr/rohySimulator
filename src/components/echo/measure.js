// Reading the drawn heart back, as a caliper or a traced outline would: every value here
// comes from the geometry the picture is drawn from, sampled in the view's own plane,
// never from the case. (`solved` is the exception and says so.)
import { classify, geometryAt, hemoSummary, lvCavityVolume, TISSUE, valveReadings } from './engine/cardiac-model.js';
import { lumenDist } from './engine/anatomy.js';
import { norm, vadd, vdot, vscale, vsub } from './engine/mathutils.js';
import { cavityOutline, discVolume, inPlane, planeOf } from './outline.js';

/** Depth (cm) of the fluid behind the left ventricle in the parasternal long axis: the
 *  middle of three calipers set on the wall 2, 2.5 and 3 cm below the mitral annulus,
 *  each turned until it crosses the fluid by the shortest way. 0 when there is none. */
export function effusionDepth(G, path) {
  const { n, dir, onto } = planeOf('PLAX', G), M = G.A.valves.mitral.c;
  const axis = norm(inPlane([0, -1, 0], n)), back = norm(vsub(dir, vscale(axis, vdot(dir, axis))));
  const fluid = (q) => classify(q[0], q[1], q[2], G, path).tissue === TISSUE.PERICARDIUM;
  const across = (from, u) => {
    let r = 0;
    while (r < 6 && fluid(vadd(from, vscale(u, r + 0.01)))) r += 0.01;
    return r;
  };
  const depths = [2, 2.5, 3].map((below) => {
    const o = vadd(onto([0, M[1], 0]), vscale(axis, below));
    let r = 1;
    while (r < 9 && !fluid(vadd(o, vscale(back, r)))) r += 0.01;
    if (r >= 9) return 0;
    const wall = vadd(o, vscale(back, r));
    let best = Infinity;
    for (let deg = -50; deg <= 50; deg += 2) {
      const a = deg * Math.PI / 180;
      best = Math.min(best, across(wall, vadd(vscale(back, Math.cos(a)), vscale(axis, Math.sin(a)))));
    }
    return best;
  });
  return depths.sort((x, y) => x - y)[1];
}

/** Widest right- and left-ventricular cavity (cm) 1 to 3.5 cm below the annuli in the
 *  four-chamber view; a strand thinner than 3 mm does not end a caliper. */
export function ventricleWidths(G, path) {
  const { n, onto } = planeOf('A4C', G), A = G.A;
  const M = onto(A.valves.mitral.c), T = onto(A.valves.tricuspid.c), across = norm(inPlane(vsub(M, T), n)), down = norm(inPlane([0, -1, 0], n));
  const widest = (code, from) => {
    let best = 0;
    for (let below = 1; below <= 3.5; below += 0.25) {
      const c = vadd(from, vscale(down, below));
      let run = 0, gap = 0;
      for (let s = -8; s <= 8; s += 0.02) {
        const q = vadd(c, vscale(across, s)), t = classify(q[0], q[1], q[2], G, path).tissue;
        if (t === code) { run += 0.02 + gap; gap = 0; best = Math.max(best, run); } else if (run > 0 && (gap += 0.02) > 0.3) { run = 0; gap = 0; }
      }
    }
    return best;
  };
  return { rv: widest(TISSUE.RV, T), lv: widest(TISSUE.LV, M) };
}

const ANGLE = { septal: Math.PI, anteroseptal: 0.75 * Math.PI, anterior: Math.PI / 2, lateral: 0, inferior: -Math.PI / 2, inferolateral: -Math.PI / 4 };
/** Inward movement of each territory's inner wall from filled to emptied, in % of its
 *  distance from the ventricle's axis (0: the wall stands still). */
export function wallMovement(ed, es) {
  const reach = (G, ang, y) => {
    let r = 0;
    while (r < 6 && lumenDist(r * Math.cos(ang), y, r * Math.sin(ang), G.A, 'LV') < 0) r += 0.01;
    return r;
  };
  const at = (ang, share) => {
    const y = ed.A.lv.apexY + share * (ed.A.valves.mitral.c[1] - ed.A.lv.apexY), a = reach(ed, ang, y);
    return a > 0 ? 100 * (1 - reach(es, ang, y) / a) : 0;
  };
  const out = Object.fromEntries(Object.entries(ANGLE).map(([name, ang]) => [name, at(ang, 0.42)]));
  out.apical = [0, 1, 2, 3].reduce((s, q) => s + at(q * Math.PI / 2, 0.2), 0) / 4;
  return out;
}

/**
 * Measure a case's drawn heart at end-diastole and end-systole.
 * In tamponade: the heart between breaths and unmoved by its swing.
 */
export function measureHeart(path) {
  const s = hemoSummary(path), ed = geometryAt(0, path), es = geometryAt(s.tMinVol, path);
  const o = (G) => ({ a4c: cavityOutline(G, 'A4C'), a2c: cavityOutline(G, 'A2C') });
  const oEd = o(ed), oEs = o(es), ef = (a, b) => 100 * (1 - b / a);
  const edv = discVolume(oEd.a4c, oEd.a2c), esv = discVolume(oEs.a4c, oEs.a2c), vEd = lvCavityVolume(ed.A), vEs = lvCavityVolume(es.A);
  const w = ventricleWidths(ed, path);
  return {
    leftVentricle: {
      ejectionFractionPct: ef(edv, esv),                           // biplane method of discs
      ejectionFractionA4cPct: ef(discVolume(oEd.a4c), discVolume(oEs.a4c)),
      endDiastolicVolumeMl: edv, endSystolicVolumeMl: esv,
      cavityVolumeMl: { endDiastolic: vEd, endSystolic: vEs, ejectionFractionPct: ef(vEd, vEs) },   // the whole cavity, counted
      wallMovementPct: wallMovement(ed, es),
    },
    effusionCm: effusionDepth(ed, path),
    rightVentricle: { basalWidthCm: w.rv, leftBasalWidthCm: w.lv, ratio: w.rv / w.lv },
    solved: {                                                      // the circulation behind the picture, not the picture
      ejectionFractionPct: s.EF, endDiastolicVolumeMl: s.EDV, endSystolicVolumeMl: s.ESV,
      rvEndDiastolicVolumeMl: s.RVEDV, rvEjectionFractionPct: s.RVEF, rvSystolicPressure: s.RVSP, rightAtrialPressure: s.RAP,
      aorticPressure: [s.PaoSys, s.PaoDia], pericardialPressure: s.Ppc, rightAtrialCollapseShare: s.raInvFrac, heartRate: s.hr,
      valves: valveReadings(path),                                  // (the heading of Doppler: areas, jets and regurgitant fraction)
    },
  };
}
