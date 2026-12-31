// Numbers a primitive's signed distance is never below, near a point. Not from EchoSim.
//
// Two facts carry everything built on these:
//  - smin(a, b, k) and smax(a, b, k) (sdf.js) never fall when a or b rises, and shifting
//    both shifts the result. So a chain of smooth unions evaluated on lower bounds of its
//    parts is a lower bound of the chain, blend included.
//  - smax(a, b, k) and ssub(a, b, k) are never below a, so carving may be left out.

import { smin } from '../sdf.js';

/** Taken off every stored bound: far more than rounding can add up to (the numbers are
 *  below 100 and a chain has fewer than 100 operations: about 1e-12). */
export const EPS = 1e-6;

/** Straight segments with a radius, packed: the start, the vector to the end, one over its
 *  squared length, the largest radius. */
export function packSegments(list) {
  const S = new Float64Array(list.length * 8);
  list.forEach(([a, b, r], i) => {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l2 = x * x + y * y + z * z;
    S.set([a[0], a[1], a[2], x, y, z, l2 > 1e-12 ? 1 / l2 : 0, r], i * 8);
  });
  return S;
}
/** Distance from a point to segment i of a packed list, less its radius. No capsule, tapered
 *  capsule or flat-ended cylinder along that segment is nearer: a taper only thins it, and a
 *  cylinder's flat ends lie inside the capsule's round ones. */
export function segmentBelow(S, i, x, y, z) {
  const o = i * 8, px = x - S[o], py = y - S[o + 1], pz = z - S[o + 2], bx = S[o + 3], by = S[o + 4], bz = S[o + 5];
  let t = (px * bx + py * by + pz * bz) * S[o + 6];
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = px - bx * t, dy = py - by * t, dz = pz - bz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - S[o + 7];
}

/** Beyond this (cm) a group is bounded by one ball round it: nothing is asked farther out. */
const FAR_ENOUGH = 2.5;
/** Segments joined by unions of blend radius k (0: plain), with the ball that holds them. */
export function groupSegments(list, k) {
  const c = [0, 1, 2].map((i) => { const v = list.flatMap(([a, b]) => [a[i], b[i]]); return v.length ? (Math.min(...v) + Math.max(...v)) / 2 : 0; });
  const R = list.reduce((m, [a, b, r]) => Math.max(m, r + Math.max(Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]))), 0);
  return { S: packSegments(list), n: list.length, k, x: c[0], y: c[1], z: c[2], R, blend: list.length * k / 6 };
}
/** Lower bound within rho of a point of a union that starts from `start` and takes in the
 *  group's segments one by one. A smooth union takes at most k / 6
 *  off the nearer of its two parts, so n of them take at most n k / 6 off the ball. */
export function groupBelow(G, x, y, z, rho, start = 1e9) {
  if (G.n === 0) return start;
  const dx = x - G.x, dy = y - G.y, dz = z - G.z, q = Math.sqrt(dx * dx + dy * dy + dz * dz) - G.R - rho;
  if (q - G.blend > FAR_ENOUGH) return Math.min(q, start) - G.blend;
  let d = start;
  if (G.k > 0) for (let i = 0; i < G.n; i++) d = smin(d, segmentBelow(G.S, i, x, y, z) - rho, G.k);
  else for (let i = 0; i < G.n; i++) { const e = segmentBelow(G.S, i, x, y, z) - rho; if (e < d) d = e; }
  return d;
}

/**
 * sdEllipsoid is k1 (k1 - 1) / k2 with k1 = |p / r|, k2 = |p / r^2|. Both are norms, so
 * within rho of the point k1 is at least k1 - rho / rMin and k2 at most k2 + rho / rMin^2;
 * and k1 / k2 lies between the smallest and the largest semi-axis. Hence, u, v, w being the
 * point in the ellipsoid's own axes:
 */
export function ellipsoidBelow(u, v, w, r1, r2, r3, rho) {
  const lo = Math.min(r1, r2, r3), a = u / r1, b = v / r2, c = w / r3;
  const k1 = Math.sqrt(a * a + b * b + c * c) - rho / lo;
  if (k1 < 1) return Math.max(r1, r2, r3) * (k1 - 1);
  const e = a / r1, f = b / r2, g = c / r3;
  return Math.max(lo * (k1 - 1), k1 * (k1 - 1) / (Math.sqrt(e * e + f * f + g * g) + rho / (lo * lo)));
}
/** A flat-ended cone (sdFrustum), from the distance to its segment less its larger radius:
 *  on the outside the field is the distance to the enclosing cylinder shortened by at most
 *  1 / sqrt(1 + slope^2), slope being the taper; inside it is not shortened. */
export const frustumBelow = (q, slope) => (q > 0 ? q / Math.sqrt(1 + slope * slope) : q);
