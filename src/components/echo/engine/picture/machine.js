// The machine picture: forms the grey picture from what the sampling loop of echo.js found at
// every point (tissue, echo strength, impedance), laid out in beams and depths as a scanner's
// own data are, and turned into the sector at the very end.
//
//   points of the heart -> interfaces -> beams x depths: scattered echo (complex) and mirror echo
//   -> beam width -> strength, contact, shadow, noise -> dB -> sector -> grey
//
// The numbers come from profile.js. A picture depends only on what it is given: nothing is
// carried over from the picture before it (what is kept between frames are tables of a fixed
// geometry, made again when their key changes).
import { TISSUE } from '../cardiac-model.js';
import { beamGrid, blurAcross, blurAlong, keptPower, kernelTable } from './beam.js';
import { greyTable, LEVELS, LOW_DB, STEP_DB } from './display.js';
import { hash32, noiseTile, SCATTER, scatterAt, slowAt, TILE_H, TILE_W, turning } from './random.js';
import { settingsAt } from './profile.js';

const BEAMS = 224, ROWS = 480, COARSE = 4;          // of a full-size picture; slow things are worked out on every 4th
const ACROSS = 0.055, ALONG = 0.032, THROUGH = 0.25; // the scatterers' lattice (cm): across the beam, along it, through the plane
const LN10_20 = Math.LN10 / 20, DB = 10 / Math.LN10;
const amp = (db) => Math.exp(db * LN10_20);
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** What a sampled point is to the scatterers: blood, the ventricles, the rest of the heart, or tissue that stands still. */
export const POINT = Object.freeze({ BLOOD: 0, VENTRICLE: 1, STILL: 2, HEART: 3 });
const FLUID = new Uint8Array(32);
for (const k of [TISSUE.LV, TISSUE.RV, TISSUE.LA, TISSUE.RA, TISSUE.AORTA, TISSUE.VEIN, TISSUE.PERICARDIUM]) FLUID[k] = 1;
const { MYO, VALVE, VWALL, PERI_LINE, PERICARDIUM, LUNG, LIVER, FAT, OUTSIDE } = TISSUE;

export class MachinePicture {
  constructor(width, height, scale) {
    const n = this.n = width * height;
    this.width = width; this.height = height;
    this.beams = Math.round(BEAMS * scale / COARSE) * COARSE; this.rows = Math.round(ROWS * scale / COARSE) * COARSE;
    this.cBeams = this.beams / COARSE; this.cRows = this.rows / COARSE;
    // what the sampling loop leaves here for every pixel, besides the arrays of EchoView
    this.point = new Uint8Array(n);                 // POINT
    this.askew = new Int8Array(n);                  // in hundredths: in a ventricle's wall 1 - cos^2 of beam and wall normal; in a valve 1 for a chorda, 0 for a leaflet; in the chest wall -1
    this.wallStep = Math.max(1, Math.round(2 * scale));
    this.shift = null;                              // (a swinging or quivering heart: its displacement there, 3 numbers)
    const m = this.beams * this.rows, c = this.cBeams * this.cRows, f = (k) => new Float32Array(k);
    for (const k of ['even', 'tmp', 'mirror']) this[k] = f(n);
    for (const k of ['I', 'Q', 'S', 'I2', 'Q2', 'a', 'b', 'c', 'd', 'db', 'stillI', 'stillQ']) this[k] = f(m);
    for (const k of ['cStep', 'cSkew', 'cCount', 'cFibre', 'cHeart', 'cDiffuse', 'cMirror', 'cNoise', 'cTmp', 'cGain']) this[k] = f(c);
    this.stillOk = new Uint8Array(m); this.pad = f(this.beams + 64);
    this.keys = {};
  }

  /** Take over a profile and an amount of realism. */
  use(profile, realism) { this.settings = settingsAt(profile, realism); }

  /** Make something again when its key is not the one it was made for. */
  keep(name, key, make) { if (this.keys[name] !== key) { make(); this.keys[name] = key; } }

  // Everything that depends only on the depth, the sector and the buffer.
  geometry(F, depthCm, mask, steer) {
    const { beams, rows, width, height, n } = this, grid = this.grid = beamGrid(beams, rows, F.half, depthCm * 0.94 / 0.92, steer);
    this.sin = Float64Array.from(grid.theta, Math.sin); this.cos = Float64Array.from(grid.theta, Math.cos);
    this.pixel = new Int32Array(beams * rows);                    // the nearest pixel of every sample
    for (let j = 0; j < rows; j++) for (let b = 0; b < beams; b++) {
      let r = grid.depthOf(j) * F.pxPerCm, q = -1;
      for (let k = 0; k < 4 && q < 0; k++, r -= 0.7) {            // (a sample on the rim takes the pixel just inside it)
        const x = Math.round(F.cx + this.sin[b] * r * (1 - 0.006 * k)), y = Math.round(F.apexPx + this.cos[b] * r);
        if (x >= 0 && x < width && y >= 0 && y < height && mask[y * width + x]) q = y * width + x;
      }
      this.pixel[j * beams + b] = q;
    }
    let count = 0;                                                // and for every pixel the four samples round it
    for (let q = 0; q < n; q++) count += mask[q];
    this.inside = new Int32Array(count); this.corner = new Int32Array(count); this.cell = new Int32Array(count); this.fb = new Float32Array(count); this.fr = new Float32Array(count);
    for (let q = 0, i = 0; q < n; q++) {
      if (!mask[q]) continue;
      const dx = q % width - F.cx, dy = Math.floor(q / width) - F.apexPx;
      const b = grid.beamAt(Math.atan2(dx, dy)), r = Math.min(rows - 1.001, Math.max(0, Math.hypot(dx, dy) / F.pxPerCm / grid.dDepth - 0.5));
      this.inside[i] = q; this.corner[i] = Math.floor(r) * beams + Math.floor(b); this.fb[i] = b % 1; this.fr[i] = r % 1;
      this.cell[i] = Math.min(this.cRows - 1, Math.floor((r + 0.5) / COARSE)) * this.cBeams + Math.min(this.cBeams - 1, Math.floor((b + 0.5) / COARSE));
      i++;
    }
  }

  // What makes the scatterers of unit strength come out of the beam at unit strength, at every
  // 16th row and five angles; stretch(a, b): lattice cells moved by a step of a cm across the
  // sector and b cm down it. The ventricles' lattice stretches with them: without this their
  // brightness would change through the beat.
  powers(stretch) {
    const { grid, kernels: K } = this, { rows, beams, dDepth } = grid, out = new Float32Array((Math.ceil(rows / 16) + 1) * 5);
    for (let k = 0; k * 16 < rows + 16; k++) for (let a = 0; a < 5; a++) {
      const j = Math.min(rows - 1, k * 16), b = Math.round(a / 4 * (beams - 1)), s = this.sin[b], c = this.cos[b], w = grid.depthOf(j) * grid.stepAt(b);
      const [u0, v0, e0] = stretch(c * w, -s * w), [u1, v1, e1] = stretch(s * dDepth, c * dDepth);
      out[k * 5 + a] = 1 / Math.sqrt(2 * keptPower(K.across[j], u0, v0, e0, K.turn[j]) * keptPower(K.along[j], u1, v1, e1));
    }
    return out;
  }

  // The interfaces, from the smoothed impedance map of EchoView: the mirror echo of every
  // pixel, and, on the coarse grid, how much interface is near and how askew the beam meets it.
  interfaces(view, W, F, outlineDb) {
    const { mirror, cStep, cSkew, cCount, cFibre, cHeart, askew, inside, cell, width: w } = this, Z = view._zsm, kind = view._kind, calc = view._calcB, h = Math.max(1, view._stride);
    const K = 4 / 3, f = view._fossaN, fl2 = f ? f[0] * f[0] + f[1] * f[1] : 0, plain = 0.6 * amp(W.mirrorDb), wallEcho = plain * amp(-outlineDb), strong = 8 * amp(W.strongDb), half = W.mirrorPower / 2, halfStrong = W.strongPower / 2;
    for (const a of [mirror, cStep, cSkew, cCount, cFibre, cHeart]) a.fill(0);
    for (let i = 0; i < inside.length; i++) {
      const q = inside[i], x = q % w, y = (q / w) | 0, c = cell[i], k = kind[q];
      cCount[c]++;
      if (k === MYO) { cFibre[c] += askew[q] / 100; cHeart[c]++; }
      if (x < h || x >= w - h || y < h || y >= this.height - h) continue;
      const gx = Z[q + h] - Z[q - h], gy = Z[q + h * w] - Z[q - h * w], g2 = gx * gx + gy * gy;
      if (g2 < 1e-6) continue;
      const dx = x - F.cx, dy = y - F.apexPx, r2 = dx * dx + dy * dy, g = Math.sqrt(g2), along = gx * dx + gy * dy, c2 = along * along / (g2 * r2);   // cos^2 of the incidence
      cStep[c] += g; cSkew[c] += g * (1 - c2);
      const R = K * g / (2 * Z[q] + 1e-6);
      let echo;
      if (fl2 > 1e-12 && calc[q] === 3 && k === VWALL) {           // (the fossa ovalis: see _specular in echo.js)
        const cf2 = (f[0] * dx + f[1] * dy) ** 2 / (fl2 * r2);
        echo = view.fossaEcho * cf2 * cf2;
      } else if (k === PERI_LINE || kind[q - h] === PERI_LINE || kind[q + h] === PERI_LINE || kind[q - h * w] === PERI_LINE || kind[q + h * w] === PERI_LINE) echo = strong * R * Math.pow(c2, halfStrong);
      else echo = (this.isWall(kind, q, h) ? wallEcho : plain) * R * Math.pow(c2, half);
      if (FLUID[k] && FLUID[kind[q - 1]] && FLUID[kind[q + 1]] && FLUID[kind[q - w]] && FLUID[kind[q + w]]) echo *= 0.15;     // (it belongs to the border, not to the fluid)
      if (k === PERICARDIUM) echo *= 1 - 0.85 * W.coherent;           // (nor to pericardial fluid's edge: its depth is read there)
      mirror[q] = echo;
    }
  }

  /** Is this the border of a wall (and not of a valve or a capsule)? */
  isWall(kind, q, h) { const w = h * this.width; for (const o of [0, h, -h, w, -w]) if (kind[q + o] === VALVE) return false; for (const o of [0, h, -h, w, -w]) if (kind[q + o] === MYO || kind[q + o] === VWALL) return true; return false; }

  // A Gaussian over the coarse grid, `cm` wide each way (its standard deviation). Sums, not means.
  coarseBlur(f, cm) {
    const { cBeams: nb, cRows: nr, cTmp: t, grid } = this, dz = grid.dDepth * COARSE;
    const kernel = (sigma) => { const r = Math.min(8, Math.ceil(2.2 * sigma)); return Array.from({ length: r + 1 }, (_, i) => Math.exp(-0.5 * (i / Math.max(sigma, 1e-3)) ** 2)); };
    for (let j = 0; j < nr; j++) {
      const k = kernel(cm / ((j + 0.5) * dz * grid.dTheta * COARSE)), r = k.length - 1, o = j * nb;
      for (let b = 0; b < nb; b++) { let s = 0; for (let p = Math.max(0, b - r), e = Math.min(nb - 1, b + r); p <= e; p++) s += k[Math.abs(p - b)] * f[o + p]; t[o + b] = s; }
    }
    const k = kernel(cm / dz), r = k.length - 1;
    f.fill(0);
    for (let j = 0; j < nr; j++) for (let p = Math.max(0, j - r), e = Math.min(nr - 1, j + r); p <= e; p++) { const w = k[Math.abs(p - j)]; for (let b = 0; b < nb; b++) f[j * nb + b] += w * t[p * nb + b]; }
  }

  // Slow things, on the coarse grid: the strength factors of the scattered and the mirror echo.
  coarse(F, W, T) {
    const { cBeams: nb, cRows: nr, grid, cStep, cSkew, cCount, cFibre, cHeart, cDiffuse, cMirror, point, pixel } = this;
    for (const f of [cStep, cSkew, cCount, cFibre, cHeart]) this.coarseBlur(f, W.alongDepthCm);
    const fine = hash32(F.seed, 31), broad = hash32(F.seed, 32), patterned = T.fineDb > 0 || T.broadDb > 0, at = [0, 0, 0];
    for (let j = 0; j < nr; j++) for (let b = 0; b < nb; b++) {
      const c = j * nb + b, near = Math.min(1, cStep[c] / (cCount[c] + 1e-6) / W.alongFullStep);
      let loss = W.alongLossDb * near * cSkew[c] / (cStep[c] + 1e-9), slow = 0;
      if (cHeart[c] > 1e-3) loss += W.fibreLossDb * cFibre[c] / cHeart[c];
      if (patterned) {
        const jj = j * COARSE + 2, bb = b * COARSE + 2, q = pixel[jj * grid.beams + bb], p = q < 0 ? POINT.STILL : point[q];
        this.home(F, this.sin[bb] * grid.depthOf(jj), this.cos[bb] * grid.depthOf(jj), p === POINT.BLOOD ? POINT.VENTRICLE : p, q, at);     // (blood lies in the heart: so the pattern of a thin wall is not cut off at its edge)
        slow = T.fineDb * slowAt(at[0] / T.fineCm, at[1] / T.fineCm, at[2] / T.fineCm, fine) + T.broadDb * slowAt(at[0] / T.broadCm, at[1] / T.broadCm, at[2] / T.broadCm, broad);
      }
      cDiffuse[c] = amp(slow - loss); cMirror[c] = amp(slow);
    }
  }

  // Where the tissue at a sample lies in the heart at rest (or, for tissue that does not beat,
  // in the body): the place its scatterers and its pattern belong to. (After setScat in echo.js.)
  // s, c: its place in the picture's plane, cm across from the probe and down.
  home(F, s, c, p, q, out) {
    let x = F.pos[0] + c * F.dir[0] + s * F.lat[0], y = F.pos[1] + c * F.dir[1] + s * F.lat[1], w = F.pos[2] + c * F.dir[2] + s * F.lat[2];
    if (p === POINT.STILL) { x -= F.track[0]; y -= F.track[1]; w -= F.track[2]; } else {
      if (F.shifted && q >= 0) { x += this.shift[3 * q]; y += this.shift[3 * q + 1]; w += this.shift[3 * q + 2]; }
      if (y < F.baseY + 0.3) { y = F.apexY + (y - F.apexY) * F.stretchAlong; x *= F.stretchAcross; w *= F.stretchAcross; } else y -= F.baseDrop;
    }
    out[0] = x; out[1] = y; out[2] = w;
  }

  // The scattered echo of every sample (its tissue's strength times its scatterers: I, Q) and
  // the mirror echo (S).
  scatter(F, set, view, heartPower) {
    const { grid, I, Q, S, pixel, point, askew, even, mirror, stillI, stillQ, stillOk, stillPower, cBeams: nb, cRows: nr, cDiffuse, cMirror } = this, { beams, rows } = grid, T = set.structure, A = set.around, coherent = set.walls.coherent, loose = 1 - coherent, renewal = set.grain.renewal;
    const turn = turning(F.phase, renewal), heart = hash32(F.seed, 41) | 0, still = hash32(F.seed, 42) | 0, blood = F.frameSalt | 0, at = [0, 0, 0], kind = view._kind;
    const [u0, u1, u2] = F.lat.map((v) => v / ACROSS), [v0, v1, v2] = F.dir.map((v) => v / ALONG), [e0, e1, e2] = F.normal.map((v) => v / THROUGH);
    const byKind = new Float32Array(32).fill(1);
    byKind[OUTSIDE] = amp(-A.tissueDb); byKind[LUNG] = amp(-A.lungDb); byKind[FAT] = amp(-A.fatDb); byKind[LIVER] = amp(-A.liverDb); byKind[PERICARDIUM] = amp(-A.fluidDb); byKind[VALVE] = amp(-T.leafletDb);
    const chord = amp(-T.chordDb);
    for (let j = 0; j < rows; j++) {
      const z = grid.depthOf(j), jc = Math.min(nr - 1.001, Math.max(0, (j - 1.5) / COARSE)), j0 = jc | 0, fj = jc - j0, pj = j / 16, pr = pj | 0, pf = pj - pr;
      for (let b = 0; b < beams; b++) {
        const o = j * beams + b, q = pixel[o];
        if (q < 0) { I[o] = Q[o] = S[o] = 0; continue; }
        const p = point[q], bc = Math.min(nb - 1.001, Math.max(0, (b - 1.5) / COARSE)), b0 = bc | 0, fb = bc - b0, c = j0 * nb + b0;
        const w00 = (1 - fj) * (1 - fb), w01 = (1 - fj) * fb, w10 = fj * (1 - fb), w11 = fj * fb;
        const m = mirror[q] === 0 ? 0 : mirror[q] * (cMirror[c] * w00 + cMirror[c + 1] * w01 + cMirror[c + nb] * w10 + cMirror[c + nb + 1] * w11);
        S[o] = coherent * m;
        const faint = p === POINT.BLOOD && this.walled && FLUID[kind[q]] && kind[q] !== PERICARDIUM ? this.rimAt(q) : 0;       // (a wall's faint outer end, outside its surface)
        if (p === POINT.BLOOD && m === 0 && faint === 0 && even[q] < 1.5e-3) { I[o] = Q[o] = 0; continue; }          // (blood's own echo lies below everything the receiver shows)
        let e = Math.max(faint, even[q]) * (askew[q] < 0 ? 1 : byKind[kind[q]]);
        if (p !== POINT.BLOOD || faint > 0) e *= cDiffuse[c] * w00 + cDiffuse[c + 1] * w01 + cDiffuse[c + nb] * w10 + cDiffuse[c + nb + 1] * w11;
        if (kind[q] === VALVE && askew[q] > 0) e *= chord;
        else if (this.walled && (kind[q] === MYO || kind[q] === VWALL || p === POINT.BLOOD)) e *= this.wallAt(q);
        e += loose * m;
        let re, im;
        if (p === POINT.STILL && renewal === 0 && stillOk[o]) { re = stillI[o]; im = stillQ[o]; } else {
          this.home(F, this.sin[b] * z, this.cos[b] * z, p, q, at);
          scatterAt(at[0] * u0 + at[1] * u1 + at[2] * u2, at[0] * v0 + at[1] * v1 + at[2] * v2, at[0] * e0 + at[1] * e1 + at[2] * e2, p === POINT.BLOOD && faint === 0 ? blood : p === POINT.STILL ? still : heart, turn);
          re = SCATTER[0]; im = SCATTER[1];
          if (p === POINT.STILL && renewal === 0) { stillI[o] = re; stillQ[o] = im; stillOk[o] = 1; }
        }
        const pw = p === POINT.VENTRICLE ? heartPower : stillPower, a = b / (beams - 1) * 3.999, a0 = a | 0, fa = a - a0, k = pr * 5 + a0;
        e *= (pw[k] * (1 - fa) + pw[k + 1] * fa) * (1 - pf) + (pw[k + 5] * (1 - fa) + pw[k + 6] * fa) * pf;
        I[o] = e * re; Q[o] = e * im;
      }
    }
  }

  // What stays the same while the probe is held still, on the coarse grid: cGain (dB), the
  // strength in two directions and the uneven contact; cNoise (dB), how much noise there is.
  gains(F, set, depthCm) {
    const { cBeams: nb, cRows: nr, grid, cGain, cNoise } = this, G = set.strength, C = set.contact, N = set.noise, salt = hash32(F.seed, 51), bSalt = hash32(F.seed, 52), nSalt = hash32(F.seed, 53), peak = G.peakShare * depthCm;
    for (let b = 0; b < nb; b++) {
      const bb = b * COARSE + 1.5, th = (grid.theta[bb | 0] + grid.theta[(bb | 0) + 1]) / 2, s = Math.sin(th), c = Math.cos(th), u = [0, 1, 2].map((k) => c * F.dir[k] + s * F.lat[k]), foot = [0, 1, 2].map((k) => F.pos[k] - F.track[k] + C.chestCm * u[k]);
      const side = Math.max(0, (Math.abs(th) / grid.half - G.sideFrom) / (1 - G.sideFrom)), aside = side * side * (1.6 - 0.6 * side);
      const lone = C.beamDb * smooth((-slowAt(foot[0] / C.beamCm, foot[1] / C.beamCm, foot[2] / C.beamCm, bSalt) - C.beamFrom) / 0.8);
      for (let j = 0; j < nr; j++) {
        const z = (j + 0.5) * COARSE * grid.dDepth, o = j * nb + b, t = z < peak ? 1 - z / peak : (z - peak) / (depthCm - peak);
        const g = slowAt(foot[0] / C.patchCm + u[0] * z / C.patchLongCm, foot[1] / C.patchCm + u[1] * z / C.patchLongCm, foot[2] / C.patchCm + u[2] * z / C.patchLongCm, salt);
        const uneven = C.patchDb * Math.max(-2, Math.min(1.5, g)) - C.weakDb * smooth((-g - C.weakFrom) / 0.7) - lone;
        cGain[o] = -(z < peak ? G.nearDb : G.farDb) * t * t - G.sideDb * aside + uneven * smooth(z / C.chestCm);
        cNoise[o] = N.perCmDb * z + N.sideDb * aside + N.patchDb * slowAt((foot[0] + u[0] * z) / N.patchCm, (foot[1] + u[1] * z) / N.patchCm, (foot[2] + u[2] * z) / N.patchCm, nSalt);
      }
    }
  }

  // Attenuation, enhancement behind fluid and shadow (dB) on the march's own grid, laid out in
  // rows, the shadows' edges softened across the beams.
  paths(view, C) {
    const NA = view._NA, NS = view._NS, field = this.field ??= new Float32Array(NA * NS), row = new Float32Array(NA), soft = C.shadowSoftDeg / (2 * this.grid.half / NA * 180 / Math.PI), r = Math.min(16, Math.max(3, Math.ceil(2.5 * soft)));
    const k = Array.from({ length: r + 1 }, (_, i) => Math.exp(-0.5 * i * i / (soft * soft + 2.5)));
    for (let s = 0; s < NS; s++) {
      for (let a = 0; a < NA; a++) {
        const o = a * NS + s, t = smooth((view._pastFluid[o] - 1) / 4), near = view._capNear[o], cap = Math.min(near, C.enhanceNearDb) * (1 - t) + Math.min(near, C.enhanceFarDb) * t;
        row[a] = 2 * DB * Math.log(view._shadowGain[o]) + Math.min(cap, view._pathDb[o]);
      }
      for (let a = 0; a < NA; a++) {
        let sum = 0, w = 0;
        for (let p = Math.max(0, a - r), e = Math.min(NA - 1, a + r); p <= e; p++) { const g = k[Math.abs(p - a)]; sum += g * row[p]; w += g; }
        field[s * NA + a] = sum / w;
      }
    }
    return field;
  }

  // From the echoes (two looks: I, Q and I2, Q2; mirror S) to their strength in dB (db).
  detect(F, set, view) {
    const { grid, I, Q, S, I2, Q2, db, cBeams: nb, cRows: nr, cGain, cNoise, pixel } = this, { beams, rows, half, theta, dDepth } = grid, N = set.noise, A = set.artefacts, kind = view._kind;
    const NA = view._NA, NS = view._NS, gain = view.gain, tile = noiseTile(), field = this.paths(view, set.contact), kS = NS * dDepth / view.depthCm;
    const lobe = amp(A.lobeDb), copy = amp(A.echoDb), from = amp(A.fromDb), back = Math.max(1, Math.round(A.echoCm / dDepth)), lobes = lobe > 2e-4, copies = copy > 2e-4, wall = view.nearFieldCm || 0;
    const oy = F.frameSalt >>> 23, ox = (F.frameSalt >>> 8) & 255, side = this.side ??= new Float32Array(beams), gRow = new Float32Array(nb), nRow = new Float32Array(nb), pRow = new Float32Array(NA), floor = gain * amp(N.floorDb), speck = gain * amp(N.speckDb);
    const aAt = Float32Array.from(theta, (t) => Math.min(NA - 1.001, Math.max(0, (t + half) / (2 * half) * NA - 0.5)));
    for (let j = 0; j < rows; j++) {
      const z = grid.depthOf(j), o = j * beams, jc = Math.min(nr - 1.001, Math.max(0, (j - 1.5) / COARSE)), j0 = jc | 0, fj = jc - j0;
      for (let b = 0, c = j0 * nb; b < nb; b++, c++) { gRow[b] = amp(cGain[c] * (1 - fj) + cGain[c + nb] * fj); nRow[b] = amp(cNoise[c] * (1 - fj) + cNoise[c + nb] * fj); }
      const sj = Math.min(NS - 1.001, Math.max(0, (j + 0.5) * kS - 0.5)), s0 = (sj | 0) * NA, fs = sj - (sj | 0);
      for (let a = 0; a < NA; a++) pRow[a] = gain * amp(field[s0 + a] * (1 - fs) + field[s0 + NA + a] * fs);
      const clutter = z > wall && wall > 0.5 ? amp(N.clutterDb) * Math.min(1, (z - wall) / 0.4) * Math.exp(-(z - wall) / N.clutterCm) : 0;
      const spread = lobes && this.sideLobes(j, set, from, lobe, side), tj = ((j + oy) & (TILE_H - 1)) * TILE_W, cj = ((j + 97) & (TILE_H - 1)) * TILE_W, jb = (j - back) * beams;
      for (let b = 0; b < beams; b++) {
        const bc = Math.min(nb - 1.001, Math.max(0, (b - 1.5) / COARSE)), b0 = bc | 0, fb = bc - b0, a0 = aAt[b] | 0, fa = aAt[b] - a0, i = o + b;
        const g = (gRow[b0] * (1 - fb) + gRow[b0 + 1] * fb) * (pRow[a0] * (1 - fa) + pRow[a0 + 1] * fa), na = nRow[b0] * (1 - fb) + nRow[b0 + 1] * fb;
        const t = tj | ((b + ox) & 255), u = cj | (b & 255);
        let late = spread ? side[b] : 0;
        if (copies && jb >= 0) { const m = S[jb + b]; if (m > from) late += copy * (m - from); }
        if (late > 0 && pixel[i] >= 0 && kind[pixel[i]] === PERICARDIUM) late = 0;    // (never inside pericardial fluid: it must not look like something else)
        late = late * g + clutter;
        const nx = na * (floor * tile.re[t] + speck * tile.speckRe[t]) + late * tile.re[u], ny = na * (floor * tile.im[t] + speck * tile.speckIm[t]) + late * tile.im[u];
        const x = (I[i] + S[i]) * g + nx, y = Q[i] * g + ny, x2 = (I2[i] + S[i]) * g + nx, y2 = Q2[i] * g + ny;
        db[i] = 0.5 * (x * x + y * y + x2 * x2 + y2 * y2);
      }
    }
    if (view._lungDepth.some((v) => v < 1e8)) this.lung(view, set);
    if (set.grain.average > 0) this.average(db, set.grain.average);
    for (let i = 0; i < db.length; i++) db[i] = DB * Math.log(db[i] + 1e-13);
  }

  /** Side lobes in one row: what is strong enough, spread over some beam widths each way. False when there is none. */
  sideLobes(j, set, from, lobe, side) {
    const { S, grid: { beams } } = this, o = j * beams;
    let any = false;
    for (let b = 0; b < beams && !any; b++) any = S[o + b] > from;
    if (!any) return false;
    side.fill(0);
    const reach = Math.min(40, Math.max(2, Math.round((this.kernels.across[j].length - 1) / 3 * 2.355 * set.artefacts.lobeWidths)));
    for (let b = 0; b < beams; b++) {
      const m = lobe * (S[o + b] - from);
      if (m > 0) for (let p = Math.max(0, b - reach), e = Math.min(beams - 1, b + reach); p <= e; p++) side[p] = Math.max(side[p], m * (1 - 0.7 * Math.abs(p - b) / reach));
    }
    return true;
  }

  /** Mix every sample's power with that of its neighbours (0: not at all, 1: 1-2-1 each way). */
  average(p, s) {
    const { beams, rows } = this.grid, t = this.a, k = 0.25 * s, m = 1 - 2 * k;
    for (let j = 0; j < rows; j++) { const o = j * beams; for (let b = 0; b < beams; b++) t[o + b] = m * p[o + b] + k * (p[o + (b ? b - 1 : 0)] + p[o + (b < beams - 1 ? b + 1 : b)]); }
    for (let j = 0; j < rows; j++) { const o = j * beams, u = j ? -beams : 0, d = j < rows - 1 ? beams : 0; for (let b = 0; b < beams; b++) p[o + b] = m * t[o + b] + k * (t[o + b + u] + t[o + b + d]); }
  }

  // Beyond the pleura there is only the pleura: its line, its repeats and a haze (after
  // _composite in echo.js, where the reasons for each term are given). In power, before dB.
  lung(view, set) {
    const { grid, db, cGain, cBeams: nb } = this, { beams, rows, half, theta } = grid, NA = view._NA, tile = noiseTile(), at = (f, a, t) => f[a] * (1 - t) + f[Math.min(NA - 1, a + 1)] * t, dim = amp(-set.around.hazeDb);
    for (let b = 0; b < beams; b++) {
      const aj = Math.min(NA - 1, Math.max(0, (theta[b] + half) / (2 * half) * NA - 0.5)), a0 = aj | 0, fa = aj - a0, d0 = view._lungDepth[a0], d1 = view._lungDepth[Math.min(NA - 1, a0 + 1)];
      const line = d0 < 1e8 && d1 < 1e8 ? d0 * (1 - fa) + d1 * fa : Math.min(d0, d1);
      if (line > 1e8) continue;
      const facing = at(view._lungSpec, a0, fa), taper = at(view._lungTaper, a0, fa), grain = 0.6 + 0.8 * at(view._lungGrain, a0, fa), air = 0.3 + 0.7 * at(view._lungAir, a0, fa);
      for (let j = Math.max(0, Math.floor((line - 0.05) / grid.dDepth)); j < rows; j++) {
        const z = grid.depthOf(j), o = j * beams + b;
        if (z <= line - 0.05) continue;
        const u = (((j + 141) & (TILE_H - 1)) * TILE_W) | ((b + 77) & 255), spk = Math.sqrt(tile.re[u] ** 2 + tile.im[u] ** 2), w = (z >= line ? 1 : (z - line + 0.05) / 0.05) * air, sig = 0.06 + 0.004 * z;
        let first = 0, more = 0;
        for (let m = 1, a = 0.1, sp = facing; m <= 4; m++, a *= 0.5, sp *= facing) { const x = (z - m * line) / (sig * (1 + 0.3 * (m - 1))), g = a * Math.exp(-x * x); if (m === 1) first = g * facing * taper * grain; else more += g * sp * taper; }
        first *= 0.62 + 0.43 * spk;
        if (z > line) first += 0.022 * facing * taper * grain * 1.128 * spk * Math.exp(-(z - line) / 0.3);
        const haze = 0.007 * (0.35 + 0.65 * facing) * (0.6 + 0.4 * Math.exp(-(z - line) / 3)) * 1.128 * spk;
        const g = view.gain * amp(cGain[Math.min(this.cRows - 1, j >> 2) * nb + (b >> 2)]), e = Math.sqrt(db[o]) * (1 - 0.98 * w) + w * (first * (0.55 + 0.9 * spk) + dim * (more * 1.128 * spk + haze)) * g;
        db[o] = e * e;
      }
    }
  }

  /**
   * Form the picture into `data` (RGBA). view: the EchoView that holds the sampled points; F:
   * the frame they were sampled in (see _frameOf in echo.js).
   */
  form(view, F, data) {
    const set = this.settings, mask = view._mask, w = this.width, h = Math.max(1, view._stride), { dir: d, lat: l, normal: n } = F, sx = F.stretchAcross, sy = F.stretchAlong;
    this.keep('geometry', `${view._fanKey}|${set.beam.steer}`, () => { this.geometry(F, view.depthCm, mask, set.beam.steer); this.keys = { geometry: null }; });
    this.keep('kernels', JSON.stringify([set.beam, set.grain.compound, view.focusCm, view.freqMHz, view.harmonic]), () => {
      const f = Math.min(2, Math.max(0.5, 3 / view.freqMHz)), [across, along] = view._harmonicScale();
      this.kernels = kernelTable(this.grid, set.beam, view._focusCm(), { across: f * across, along: f * along }, set.grain.compound);
      this.stillPower = this.powers((a, b) => [a / ACROSS, b / ALONG, 0]);
    });
    const place = [F.seed, ...F.pos.map((v, i) => v - F.track[i]), ...d, ...l].map((v) => Math.round(v * 1e6)).join('|');
    this.keep('gains', `${place}|${JSON.stringify([set.strength, set.contact, set.noise])}`, () => this.gains(F, set, view.depthCm));
    this.keep('still', place, () => this.stillOk.fill(0));
    this.keep('display', JSON.stringify(set.display), () => { this.greys = greyTable(set.display); });
    const heartPower = this.powers((a, b) => {
      const x = sx * (a * l[0] + b * d[0]), y = sy * (a * l[1] + b * d[1]), z = sx * (a * l[2] + b * d[2]);
      return [(x * l[0] + y * l[1] + z * l[2]) / ACROSS, (x * d[0] + y * d[1] + z * d[2]) / ALONG, (x * n[0] + y * n[1] + z * n[2]) / THROUGH];
    });
    // the echo strength, evened out over the sampling's pattern through the plane (1-2-1 each way)
    const e = view._refl, t = this.tmp, out = this.even, { inside } = this;
    for (let i = 0; i < inside.length; i++) { const q = inside[i], x = q % w; t[q] = 0.25 * ((x >= h && mask[q - h] ? e[q - h] : e[q]) + 2 * e[q] + (x < w - h && mask[q + h] ? e[q + h] : e[q])); }
    for (let i = 0; i < inside.length; i++) { const q = inside[i], u = q - h * w, v = q + h * w; out[q] = 0.25 * ((u >= 0 && mask[u] ? t[u] : t[q]) + 2 * t[q] + (v < this.n && mask[v] ? t[v] : t[q])); }

    this.interfaces(view, set.walls, F, set.across.outlineDb);
    this.coarse(F, set.walls, set.structure);
    const { across: X, along: L, broken: B } = set;
    this.walled = X.edgeDb + X.coreDb + L.varyDb + B.gapDb + B.pointDb > 0;
    if (this.walled) this.walls(view, F, set);
    this.scatter(F, set, view, heartPower);
    this.beam(set.grain.compound > 0);
    this.detect(F, set, view);
    this.sector(data, set.display.amount);
  }

  // Each wall's own strength, in dB, from what the picture's plane shows of it:
  //  across it   strongest along its middle, falling all the way from there to nothing: there is no
  //              even part and no border. The fall ends a little outside the drawn surface, and
  //              where it ends wanders along the wall
  //  along it    a slow, irregular rise and fall, the same through its whole thickness
  //  broken      small gaps and brighter points
  // A wall is the heart's muscle and the walls of atria and vessels. For every point of it: d,
  // how far the nearest surface is (that is where blood, fluid or anything else that is no wall
  // begins; the sector's side and a valve are none), and m, how far the nearest point of the
  // wall's middle, which is where d is greatest across the wall. m / (m + d + reach) is then the
  // way from the middle to where the wall has faded out. The place along the wall is that nearest
  // point of the middle, where it lies in the heart at rest: so all of this moves with the wall.
  // Worked out on every second pixel.
  walls(view, F, set) {
    const step = this.wallStep, { width: w, height: h, point } = this, nw = Math.ceil(w / step), nh = Math.ceil(h / step), n = nw * nh, A = set.across, L = set.along, B = set.broken, kind = view._kind, mask = view._mask, cm = step / F.pxPerCm;
    const V = this.wall ??= { width: nw, height: nh, d: new Float32Array(n), m: new Float32Array(n), own: new Int32Array(n), level: new Float32Array(n), db: new Float32Array(n), gain: new Float32Array(n), cells: new Int32Array(n), rim: new Float32Array(n) }, { d, m, own, level, db, gain, cells, rim } = V, FAR = 1e6, D = Math.SQRT2;
    let count = 0;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      const c = y * nw + x, q = y * step * w + x * step, k = kind[q], wall = mask[q] && (k === MYO || k === VWALL);
      m[c] = FAR; own[c] = -1; db[c] = 0; gain[c] = wall ? 1 : 0; rim[c] = 0;
      if (wall && x > 0 && y > 0 && x < nw - 1 && y < nh - 1) { d[c] = FAR; cells[count++] = c; } else d[c] = wall || !mask[q] || k === VALVE ? FAR : 0;
    }
    const spread = (f, carry) => {                                // distances, by two sweeps over the wall
      for (let i = 0; i < count; i++) near(f, cells[i], -1, carry);
      for (let i = count - 1; i >= 0; i--) near(f, cells[i], 1, carry);
    };
    const near = (f, c, s, carry) => {
      let best = f[c], from = -1;
      for (let k = 0; k < 4; k++) { const o = c + s * (k === 0 ? 1 : k === 1 ? nw : k === 2 ? nw - 1 : nw + 1), v = f[o] + (k < 2 ? 1 : D); if (v < best) { best = v; from = o; } }
      if (from >= 0) { f[c] = best; if (carry) own[c] = own[from]; }
    };
    spread(d, false);
    for (let i = 0; i < count; i++) {                             // the middle: lower on both sides, some way across
      const c = cells[i], v = d[c];
      if (v >= FAR) continue;
      let top = 0;                                                // (a jagged edge has no middle: beside it the wall goes on inward)
      for (const o of [1, nw, nw - 1, nw + 1]) top = Math.max(top, d[c - o], d[c + o]);
      if (top > v + 0.6) continue;
      for (let k = 0; k < 4; k++) {
        const o = k === 0 ? 1 : k === 1 ? nw : k === 2 ? nw - 1 : nw + 1, a = d[c - o], b = d[c + o];
        if ((a < v - 0.5 && b < v + 0.01) || (b < v - 0.5 && a < v + 0.01)) { m[c] = 0; own[c] = c; break; }
      }
    }
    spread(m, true);
    const at = [0, 0, 0], salt = hash32(F.seed, 61), salt2 = hash32(F.seed, 62), place = (c) => { const x = (c % nw) * step, y = Math.floor(c / nw) * step, q = y * w + x; this.home(F, (x - F.cx) / F.pxPerCm, (y - F.apexPx) / F.pxPerCm, point[q] === POINT.BLOOD ? POINT.VENTRICLE : point[q], q, at); };
    for (let i = 0; i < count; i++) { const c = cells[i]; if (own[c] === c) { place(c); level[c] = slowAt(at[0] / L.lengthCm, at[1] / L.lengthCm, at[2] / L.lengthCm, salt); } }
    const reach = A.reachCm / cm, salt3 = hash32(F.seed, 63), strength = (c, way, half) => {      // way: from the middle, in cells; half: to the surface
      place(c);
      const [x, y, z] = at, wander = 1 + A.wander * Math.max(-2, Math.min(2, slowAt(x / A.wanderCm, y / A.wanderCm, z / A.wanderCm, salt3)));
      const share = Math.min(1.5, way / (half + reach) * wander), thick = Math.min(1, half * cm / A.thinCm);
      let v = thick * (A.coreDb - (A.coreDb + A.edgeDb) * share ** A.shape) + L.varyDb * level[own[c]];
      if (B.gapDb > 0 || B.pointDb > 0) { const f = slowAt(x / B.sizeCm, y / B.sizeCm, z / B.sizeCm, salt2); v += B.pointDb * smooth((f - 0.8) / 1.4) - B.gapDb * smooth((-f - 0.6) / 1.4); }
      return v;
    };
    for (let i = 0; i < count; i++) { const c = cells[i]; if (own[c] >= 0) { db[c] = strength(c, m[c], m[c] + d[c]); gain[c] = amp(db[c]); } }
    // Outside the surface found here, ring by ring. The faint end of the fall lies there; and pixels
    // are taken by turns at two depths through the slice, of which the cells above see one: where a
    // wall runs obliquely through the slice, the other shows some way out here. rim: how strong the
    // wall is in its middle, for the points out here that are drawn as blood.
    let from = 0, to = count;
    const rings = Math.round(A.overCm / cm);
    for (let k = 1; k <= rings; k++) {
      let next = to;
      for (let i = from; i < to; i++) {
        const s = cells[i];
        if (own[s] < 0) continue;
        for (const o of [1, -1, nw, -nw]) {
          const c = s + o;
          if (c < 0 || c >= n || gain[c] > 0 || next >= n) continue;
          const half = m[s] + d[s], q0 = own[s];
          own[c] = q0; m[c] = half + k; d[c] = -k; db[c] = strength(c, m[c], half); gain[c] = amp(db[c]); cells[next++] = c;
          if (k <= reach + 1) rim[c] = this.even[Math.floor(q0 / nw) * step * w + (q0 % nw) * step];
        }
      }
      from = to; to = next;
    }
  }
  /** The factor of a wall's strength at a pixel, between the points it was worked out for: those in the wall only. */
  rimAt(q) { return this.wall.rim[Math.min(this.wall.height - 1, Math.round(Math.floor(q / this.width) / this.wallStep)) * this.wall.width + Math.min(this.wall.width - 1, Math.round((q % this.width) / this.wallStep))]; }
  wallAt(q) {
    const { width: nw, height: nh, gain } = this.wall, step = this.wallStep, x = (q % this.width) / step, y = Math.floor(q / this.width) / step, i = Math.min(nw - 2, x | 0), j = Math.min(nh - 2, y | 0), fx = x - i, fy = y - j, c = j * nw + i;
    let sum = 0, all = 0;
    for (let k = 0; k < 4; k++) { const g = gain[c + (k & 1) + (k >> 1) * nw], f = (k & 1 ? fx : 1 - fx) * (k >> 1 ? fy : 1 - fy); if (g > 0) { sum += f * g; all += f; } }
    return all > 0 ? sum / all : 1;
  }

  // The beam's width: S, and the two looks at the scatterers (I, Q and I2, Q2).
  beam(two) {
    const { grid, kernels: K, pad, I, Q, S, I2, Q2, a, b, c, d } = this;
    blurAcross(S, a, grid, K.across, pad); blurAlong(a, S, grid, K.along);
    blurAcross(I, a, grid, K.even, pad); blurAcross(Q, b, grid, K.even, pad);
    if (!two) { blurAlong(a, I, grid, K.along); blurAlong(b, Q, grid, K.along); I2.set(I); Q2.set(Q); return; }
    blurAcross(I, c, grid, K.odd, pad, true); blurAcross(Q, d, grid, K.odd, pad, true);
    for (let i = 0; i < a.length; i++) { const x = a[i], y = b[i], u = c[i], v = d[i]; a[i] = x - v; b[i] = y + u; c[i] = x + v; d[i] = y - u; }
    blurAlong(a, I, grid, K.along); blurAlong(b, Q, grid, K.along); blurAlong(c, I2, grid, K.along); blurAlong(d, Q2, grid, K.along);
  }

  /** The colour round the sector: the sharp picture's at amount 0, black at 1; and as a style for the canvas round that. */
  dark() { return [5, 7, 12].map((v) => Math.round(v * (1 - this.settings.display.amount))); }
  ground() { return `rgb(${this.dark().join(',')})`; }

  // Beams and depths into the sector, and strength into grey (neutral, and black round the
  // sector; toward amount 0 the slight tint of the sharp picture).
  sector(data, amount) {
    const { inside, corner, fb, fr, db, greys, grid: { beams } } = this, px = new Uint32Array(data.buffer, data.byteOffset, this.n), k = 1 / STEP_DB, blue = 1 - (1 - amount) * 10 / 255, [r0, g0, b0] = this.dark(), shade = this.shade ??= new Uint32Array(LEVELS);
    for (let i = 0; i < LEVELS; i++) shade[i] = 0xff000000 | (Math.round(greys[i] * blue) << 16) | (greys[i] << 8) | greys[i];
    px.fill(0xff000000 | (b0 << 16) | (g0 << 8) | r0);
    for (let i = 0; i < inside.length; i++) {
      const c = corner[i], b = fb[i], r = fr[i], v = (db[c] * (1 - b) + db[c + 1] * b) * (1 - r) + (db[c + beams] * (1 - b) + db[c + beams + 1] * b) * r;
      let x = ((v - LOW_DB) * k) | 0; if (x < 0) x = 0; else if (x >= LEVELS) x = LEVELS - 1;
      px[inside[i]] = shade[x];
    }
  }
}
