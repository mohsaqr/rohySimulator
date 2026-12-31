// Random patterns for the picture, all of them fixed by a seed: the tissue's scatterers, slow
// patterns, and a tile of receiver noise. Nothing here keeps a state between calls.

const H1 = 0x8da6b343 | 0, H2 = 0xd8163841 | 0, H3 = 0xcb1ab31f | 0;
export function hash32(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, H1) ^ Math.imul(b | 0, H2) ^ Math.imul(c | 0, H3);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}
/** Normal random numbers in a fixed order. */
export function normals(n, seed) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = (hash32(i, seed, 1) + 0.5) / 4294967296, v = hash32(i, seed, 2) / 4294967296;
    out[i] = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  return out;
}

// ---- scatterers ----
// A lattice of random complex numbers fixed in the tissue, read between its points and scaled
// to the same variance everywhere (as scatSmooth in echo.js). Some of the scatterers turn in
// the course of the beat, each a whole number of times: the grain changes slowly, is carried
// by the tissue all the same, and closes with the beat.
const CLASSES = 32, TURNS = [5, -6, 7, -4, 6, -7, 4, -5];
/** How far each class of scatterers has turned at a phase of the beat. share (0 to 1): how many
 *  turn. (A whole number of classes turns; the last one is weakened, so that any share counts.) */
export function turning(phase, share) {
  const cos = new Float32Array(CLASSES).fill(1), sin = new Float32Array(CLASSES), n = Math.min(1, Math.max(0, share)) * CLASSES;
  for (let k = 0; k < Math.ceil(n); k++) {
    const a = 2 * Math.PI * TURNS[k % TURNS.length] * phase, part = Math.min(1, n - k);
    const x = 1 - part + part * Math.cos(a), y = part * Math.sin(a), r = Math.sqrt(x * x + y * y);
    if (r > 1e-6) { cos[k] = x / r; sin[k] = y / r; }
  }
  return { cos, sin };
}
export const SCATTER = new Float64Array(2);
/** The scatterers at lattice position (u, v, e): SCATTER = [in phase, in quadrature], variance 1 each. */
export function scatterAt(u, v, e, salt, turn) {
  const u0 = Math.floor(u), v0 = Math.floor(v), e0 = Math.floor(e), fu = u - u0, fv = v - v0, fe = e - e0;
  const gu = 1 - fu, gv = 1 - fv, ge = 1 - fe, cos = turn.cos, sin = turn.sin;
  const a0 = Math.imul(u0, H1), a1 = (a0 + H1) | 0, bb = Math.imul(v0, H2), b0 = bb ^ salt, b1 = ((bb + H2) | 0) ^ salt, c0 = Math.imul(e0, H3), c1 = (c0 + H3) | 0;
  let I = 0, Q = 0;
  for (let k = 0; k < 8; k++) {
    let h = ((k & 1) ? a1 : a0) ^ ((k & 2) ? b1 : b0) ^ ((k & 4) ? c1 : c0);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    h ^= h >>> 15;
    const w = ((k & 1) ? fu : gu) * ((k & 2) ? fv : gv) * ((k & 4) ? fe : ge);
    const p = ((h & 255) + ((h >>> 8) & 255) - 255) * w, q = (((h >>> 16) & 255) + ((h >>> 24) & 255) - 255) * w;
    const t = (h & 3) | ((h >>> 6) & 12) | ((h >>> 12) & 16), c = cos[t], s = sin[t];   // (low bits of the bytes: they hardly bear on p and q)
    I += p * c - q * s; Q += p * s + q * c;
  }
  const s = 1 / (104.5 * Math.sqrt((gu * gu + fu * fu) * (gv * gv + fv * fv) * (ge * ge + fe * fe)));
  SCATTER[0] = I * s; SCATTER[1] = Q * s;
}
const LAG_STEPS = 64, LAG_TABLE = (() => {
  const P = 256, out = new Float64Array(2 * LAG_STEPS + 2);
  for (let i = 0; i <= 2 * LAG_STEPS; i++) {
    let sum = 0;
    for (let k = 0; k < P; k++) {
      const x = (k + 0.5) / P, y = x + i / LAG_STEPS, n = Math.floor(y), f = y - n;
      const dot = n === 0 ? (1 - x) * (1 - f) + x * f : n === 1 ? x * (1 - f) : 0;
      sum += dot / Math.sqrt((x * x + (1 - x) * (1 - x)) * (f * f + (1 - f) * (1 - f)));
    }
    out[i] = sum / P;
  }
  return out;
})();
/** Correlation of the scatterers with themselves `lag` lattice cells away along one axis. */
export function lagCorrelation(lag) {
  const t = Math.abs(lag) * LAG_STEPS;
  if (t >= 2 * LAG_STEPS) return 0;
  const i = t | 0;
  return LAG_TABLE[i] + (LAG_TABLE[i + 1] - LAG_TABLE[i]) * (t - i);
}

// ---- slow patterns ----
const N = 32, LATTICE = normals(N * N * N, 0x51ed27), TO_ONE = 1.562;     // (reading between the points lowers the spread; TO_ONE restores it)
/** A smooth random pattern (mean 0, spread 1) at a point given in cells; `salt` chooses which. */
export function slowAt(x, y, z, salt) {
  x += salt & 31; y += (salt >>> 5) & 31; z += (salt >>> 10) & 31;
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  let u = x - x0, v = y - y0, w = z - z0;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const X0 = x0 & 31, X1 = (x0 + 1) & 31, Y0 = (y0 & 31) << 5, Y1 = ((y0 + 1) & 31) << 5, Z0 = (z0 & 31) << 10, Z1 = ((z0 + 1) & 31) << 10, L = LATTICE;
  const a = L[X0 | Y0 | Z0] * (1 - u) + L[X1 | Y0 | Z0] * u, b = L[X0 | Y1 | Z0] * (1 - u) + L[X1 | Y1 | Z0] * u;
  const c = L[X0 | Y0 | Z1] * (1 - u) + L[X1 | Y0 | Z1] * u, d = L[X0 | Y1 | Z1] * (1 - u) + L[X1 | Y1 | Z1] * u;
  return TO_ONE * ((a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w);
}

// ---- receiver noise ----
export const TILE_W = 256, TILE_H = 512;
let tile = null;
/** Two tiles of complex noise, made once. `re`, `im`: even noise of power 1, a little smoothed
 *  as a receiver does. `speckRe`, `speckIm`: the same strength gathered in specks and small
 *  clumps: most of it is nearly nothing, a little of it is several times stronger. */
export function noiseTile() {
  if (tile) return tile;
  const n = TILE_W * TILE_H, smoothed = (seed, K) => {
    const a = normals(n, seed), t = new Float32Array(n), b = new Float32Array(n), r = K.length - 1;
    for (let i = 0; i < n; i++) { let s = K[0] * a[i]; for (let d = 1; d <= r; d++) s += K[d] * (a[(i & ~(TILE_W - 1)) | ((i + d) & (TILE_W - 1))] + a[(i & ~(TILE_W - 1)) | ((i - d) & (TILE_W - 1))]); t[i] = s; }
    for (let i = 0; i < n; i++) { let s = K[0] * t[i]; for (let d = 1; d <= r; d++) s += K[d] * (t[(i + d * TILE_W) & (n - 1)] + t[(i - d * TILE_W) & (n - 1)]); b[i] = s; }
    let power = 0;
    for (let i = 0; i < n; i++) power += b[i] * b[i];
    const k = Math.sqrt(n / power);
    for (let i = 0; i < n; i++) b[i] *= k;
    return b;
  };
  const re = smoothed(11, [1, 0.7, 0.25]).map((v) => v * Math.SQRT1_2), im = smoothed(12, [1, 0.7, 0.25]).map((v) => v * Math.SQRT1_2), clump = smoothed(13, [1, 0.8, 0.45, 0.15]);
  const speckRe = new Float32Array(n), speckIm = new Float32Array(n);
  let power = 0;
  for (let i = 0; i < n; i++) { const g = Math.exp(1.3 * clump[i]); speckRe[i] = g * re[i]; speckIm[i] = g * im[i]; power += speckRe[i] ** 2 + speckIm[i] ** 2; }
  const k = Math.sqrt(n / power);
  for (let i = 0; i < n; i++) { speckRe[i] *= k; speckIm[i] *= k; }
  tile = { re, im, speckRe, speckIm };
  return tile;
}
