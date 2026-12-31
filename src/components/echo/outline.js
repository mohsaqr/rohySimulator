// The outline of the left-ventricular cavity in an apical view, and the method of discs.
import { lumenDist } from './engine/anatomy.js';
import { ALL_VIEWS, applyTrack } from './engine/views.js';
import { norm, vadd, vdot, vscale, vsub } from './engine/mathutils.js';

const DISCS = 20, STEP = 0.05;                                    // Simpson discs; sampling step (cm)
export const inPlane = (v, n) => vsub(v, vscale(n, vdot(v, n)));

/** The image plane of a view on this frame's heart: its normal, beam direction and projection. */
export function planeOf(view, G) {
  const v = ALL_VIEWS[view], p = applyTrack(v.probe(), v, G.A), n = norm(p.normal);
  return { n, dir: p.dir, onto: (q) => vsub(q, vscale(n, vdot(vsub(q, p.pos), n))) };
}

/** The left-ventricular cavity outline in an apical view: its length (cm) from the mitral
 *  annulus to the apex and its width (cm) at the middle of each of 20 discs. */
export function cavityOutline(G, view) {
  const { n, onto } = planeOf(view, G), M = onto(G.A.valves.mitral.c);
  const inside = (q) => lumenDist(q[0], q[1], q[2], G.A, 'LV') < 0;
  // the apex: the furthest cavity point from the annulus, looking along lines a degree apart
  const down = norm(inPlane([0, -1, 0], n)), side = norm([down[1] * n[2] - down[2] * n[1], down[2] * n[0] - down[0] * n[2], down[0] * n[1] - down[1] * n[0]]);
  let axis = down, length = 0;
  for (let deg = -25; deg <= 25; deg++) {
    const a = deg * Math.PI / 180, u = vadd(vscale(down, Math.cos(a)), vscale(side, Math.sin(a)));
    let r = 14;
    while (r > 1 && !inside(vadd(M, vscale(u, r)))) r -= 0.02;
    if (r > length) { length = r; axis = u; }
  }
  const across = norm([axis[1] * n[2] - axis[2] * n[1], axis[2] * n[0] - axis[0] * n[2], axis[0] * n[1] - axis[1] * n[0]]);
  const widths = Array.from({ length: DISCS }, (_, i) => {
    const c = vadd(M, vscale(axis, length * (i + 0.5) / DISCS));
    let count = 0;
    for (let s = -6; s <= 6; s += STEP) if (inside(vadd(c, vscale(across, s)))) count++;
    return count * STEP;
  });
  return { length, widths };
}

/** Method of discs: volume (mL) from one outline, or from two (biplane). */
export function discVolume(a, b = a) {
  return Math.PI / 4 * Math.max(a.length, b.length) / DISCS * a.widths.reduce((s, w, i) => s + w * b.widths[i], 0);
}
