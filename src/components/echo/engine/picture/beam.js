// The beams: where they lie, how wide they are at every depth, and what their width does to a
// field laid out in rows (depths) of beams.
import { lagCorrelation } from './random.js';

const FWHM = 2.3548;                             // full width at half height of a Gaussian, in standard deviations
const MOST = 32;                                 // the longest half kernel (samples)

/**
 * The grid of beams and depths. steer 1: the beams are spread evenly in the sine of their
 * angle, as a phased array sends them, so the same number of samples is 1 / cos wider at an
 * angle; steer 0: evenly in the angle itself.
 */
export function beamGrid(beams, rows, half, reach, steer) {
  const angleAt = (b) => { const u = 2 * (b + 0.5) / beams - 1; return (1 - steer) * half * u + steer * Math.asin(u * Math.sin(half)); };
  const theta = Float64Array.from({ length: beams }, (_, b) => angleAt(b)), middle = angleAt(beams / 2) - angleAt(beams / 2 - 1), dDepth = reach / rows;
  // the beam (a fraction) at an angle, from a table
  const N = 2048, back = new Float32Array(N + 2);
  for (let i = 0, b = 0; i <= N + 1; i++) {
    const th = -half + 2 * half * i / N;
    while (b < beams - 2 && theta[b + 1] < th) b++;
    back[i] = Math.min(beams - 1.001, Math.max(0, b + (th - theta[b]) / (theta[b + 1] - theta[b])));
  }
  return {
    beams, rows, half, theta, dTheta: middle, dDepth, depthOf: (j) => (j + 0.5) * dDepth,
    beamAt(th) { const x = Math.min(N, Math.max(0, (th + half) / (2 * half) * N)), i = x | 0; return back[i] + (back[i + 1] - back[i]) * (x - i); },
    stepAt: (b) => (theta[Math.min(beams - 1, b + 1)] - theta[Math.max(0, b - 1)]) / (Math.min(beams - 1, b + 1) - Math.max(0, b - 1)),
  };
}

/**
 * Widths of the point spread (full width at half height of the amplitude, cm) at a depth.
 * beam: the `beam` section of settingsAt(); focus: depth of the sent focus (cm); scale:
 * { across, along }, the probe's frequency against 3 MHz.
 * Across, 1/w^2 = 1/send^2 + 1/receive^2. At amount 0 the rule is the one of echo.js (the
 * geometric mean of its two widths); between, the width goes from one to the other.
 */
export function beamWidths(depth, beam, focus, scale = { across: 1, along: 1 }) {
  const sharpAcross = Math.sqrt(0.22 * (1 + 0.09 * Math.abs(depth - focus)) * 0.2 * Math.max(1, depth / 8)), sharpAlong = 0.065 + 0.002 * depth;
  const send = beam.sendCm * (1 + beam.sendSpread * Math.abs(depth - focus)), receive = beam.receiveCm * Math.max(1, depth / beam.receiveFullCm);
  const across = 1 / Math.sqrt(1 / (send * send) + 1 / (receive * receive)), along = beam.alongCm + beam.alongPerCm * depth, t = beam.amount;
  return { across: (sharpAcross + (across - sharpAcross) * t) * scale.across, along: (sharpAlong + (along - sharpAlong) * t) * scale.along };
}

/** Half of a Gaussian kernel (middle first) of a width given in samples, summing to 1 as a
 *  whole and reaching 2.6 standard deviations. Any width, not only whole samples. */
export function halfKernel(width, most = MOST) {
  const s = width / FWHM;
  if (s < 0.2) return Float32Array.of(1);
  const r = Math.min(most, Math.ceil(2.6 * s)), k = new Float32Array(r + 1);
  let sum = 0;
  for (let t = 0; t <= r; t++) { k[t] = Math.exp(-0.5 * (t / s) ** 2); sum += t ? 2 * k[t] : k[t]; }
  return k.map((v) => v / sum);
}

/**
 * Kernels for every depth: { across, along }: half kernels per row; { even, odd }: the across
 * kernel seen from a little to one side (its cosine and sine part). Two looks from both sides
 * at the same scatterers, `compound` 1, have hardly any grain in common.
 */
export function kernelTable(grid, beam, focus, scale, compound = 0) {
  const across = [], along = [], even = [], odd = [], turn = [];
  for (let j = 0; j < grid.rows; j++) {
    const z = grid.depthOf(j), w = beamWidths(z, beam, focus, scale), samples = Math.min(w.across / (z * grid.dTheta), MOST / 3 * FWHM), k = halfKernel(samples), a = 1.25 * compound / Math.max(0.5, samples / FWHM);
    across.push(k); along.push(halfKernel(w.along / grid.dDepth, 12)); turn.push(a);
    even.push(k.map((v, t) => v * Math.cos(a * t))); odd.push(k.map((v, t) => v * Math.sin(a * t)));
  }
  return { across, along, even, odd, turn };
}

/** Blur `f` across the beams into `out` with the half kernels given for each row (odd: the
 *  kernel changes its sign on the left side). `pad`: scratch, beams + 2 x 32. */
export function blurAcross(f, out, grid, kernels, pad, isOdd = false) {
  const { beams, rows } = grid, R = MOST, sign = isOdd ? -1 : 1;
  for (let j = 0; j < rows; j++) {
    const k = kernels[j], r = k.length - 1, o = j * beams, k0 = k[0];
    for (let b = 0; b < beams; b++) pad[R + b] = f[o + b];
    for (let t = 1; t <= r; t++) { pad[R - t] = pad[R + t - 1]; pad[R + beams + t - 1] = pad[R + beams - t]; }    // (the field goes on past the sector's sides as in a mirror)
    for (let b = 0; b < beams; b++) out[o + b] = k0 * pad[R + b];
    for (let t = 1; t <= r; t++) { const w = k[t], v = sign * w; for (let b = 0; b < beams; b++) out[o + b] += v * pad[R + b - t] + w * pad[R + b + t]; }
  }
}

/** Blur `f` along the beams into `out`. */
export function blurAlong(f, out, grid, kernels) {
  const { beams, rows } = grid;
  for (let j = 0; j < rows; j++) {
    const k = kernels[j], r = k.length - 1, o = j * beams, k0 = k[0];
    for (let b = 0; b < beams; b++) out[o + b] = k0 * f[o + b];
    for (let t = 1; t <= r; t++) {
      const w = k[t], up = (j - t < 0 ? t - j - 1 : j - t) * beams, dn = (j + t >= rows ? 2 * rows - 1 - j - t : j + t) * beams;
      for (let b = 0; b < beams; b++) out[o + b] += w * (f[up + b] + f[dn + b]);
    }
  }
}

/** Power a field of correlated scatterers keeps through one half kernel when one sample's step
 *  moves (du, dv, de) lattice cells, seen `turn` (radians a sample) from the side. */
export function keptPower(k, du, dv, de, turn = 0) {
  const r = k.length - 1;
  let sum = 0;
  for (let lag = 0; lag <= 2 * r; lag++) {
    const c = lagCorrelation(lag * du) * lagCorrelation(lag * dv) * lagCorrelation(lag * de);
    if (c === 0) break;
    let s = 0;
    for (let t = -r; t + lag <= r; t++) s += k[Math.abs(t)] * k[Math.abs(t + lag)];
    sum += (lag ? 2 : 1) * c * s * Math.cos(turn * lag);
  }
  return Math.max(sum, 1e-6);
}
