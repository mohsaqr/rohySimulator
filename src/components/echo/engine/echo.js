// Based on EchoSim (js/echo.js, commit e237e10), MIT, Copyright (c) 2026 Lasker Daemon; changed for Echoyon.
// See LICENSE-EchoSim and NOTICE.md.
//
// echo.js
// Renders the 2D ultrasound "machine" view by sampling the analytic cardiac
// model along the imaging plane. Produces a fan-shaped B-mode sector with
// speckle, depth attenuation + time-gain compensation and log compression, a
// translucent colour-Doppler overlay obeying the "Blue Away, Red Towards"
// (BART) convention with a wall filter and aliasing, on-image anatomical
// labels, live measurements, and a scrolling spectral-Doppler trace.

import { classify, velocityAt, geometryAt, hemoSummary, hemodynamics, TISSUE, VALVE_DEFS, FLOW, AORTIC_CUSPS, shuntLabel, stenosisCw, FLOW_AXES, FLOW_SITES, membSite, valveAt, asdStream } from './cardiac-model.js';
import { LM, rapEstimate, diaphragmBelow, rwmaBlend, lumenDist, hepaticVeinSegs, mitralLift, setIvcBreath, ivcBreath } from './anatomy.js';
import { clamp } from './mathutils.js';
import { ALL_VIEWS, sectorHalfOf, applyTrack, retrack } from './views.js';
// (a case on its own cycle — tamponade's tachycardia — and its breath)
import { breathPath, geometryOfBeat, phaseOfTime, timeOfPhase, respPath, SWING_LAST } from './cardiac-model.js';
import { standInLeadII } from './electrophysiology.js';
import { hasEffusion } from './dials.js';
import { InputError } from '../errors.js';
import { MachinePicture, POINT } from './picture/machine.js';
import { MACHINE_1, pictureProfile, readRealism } from './picture/profile.js';

// Human-readable labels for the flow compartment that produced the frame's peak
// velocity (surfaced to the UI as metrics.peakLabel for teaching context).
// The case's lesion jet and its cycle peak velocity (m/s) from the model, or
// null when the case has no lesion jet (normal, effusion, RWMA, ...).
function lesionPeak(H, path = {}) {
  if (!H) return null;
  if (path.aorticStenosis && H.vAoPeak > 0) return { v: H.vAoPeak, label: 'AS jet' };
  if (path.mitralStenosis && H.vMitPeak > 0) return { v: H.vMitPeak, label: 'MS inflow' };
  if (path.vsd) { const v = hemoSummary(path).vVsdPeak; if (v > 0) return { v, label: 'VSD jet' }; }
  if (path.tr && H.vTRPeak > 0) return { v: H.vTRPeak, label: 'TR jet' };
  if (H.vMRPeak > 0 && (path.mr || path.dilated)) return { v: H.vMRPeak, label: 'MR jet' };
  if (path.asd) { const v = hemoSummary(path).vAsdPeak; if (v > 0) return { v, label: 'ASD jet' }; }
  return null;
}
const FLOW_LABELS = {
  [FLOW.MITRAL_IN]: 'LV inflow (E)',
  [FLOW.TRICUSPID_IN]: 'RV inflow',
  [FLOW.LVOT]: 'LVOT',
  [FLOW.RVOT]: 'RVOT',
  [FLOW.MR_JET]: 'MR jet',
  [FLOW.AS_JET]: 'AS jet',
  [FLOW.VSD_JET]: 'VSD jet',
  [FLOW.ASD_JET]: 'ASD jet',
  [FLOW.TR_JET]: 'TR jet',
  [FLOW.PV_FLOW]: 'pulmonary vein',
  [FLOW.HV_FLOW]: 'hepatic vein',
  [FLOW.AORTA]: 'aortic flow',
  [FLOW.LAA_FLOW]: 'LA appendage',
};

// Echogenicity of the body wall at fractional depth f (0 = skin, 1 = pleura /
// pericardium) with speckle samples n, nn: a bright dermis, hypoechoic
// subcutaneous fat crossed by thin septa, bright fascia, striated muscle.
function chestWall(f, n, nn) {
  if (f < 0.1) return 0.55 + 0.3 * n;                               // skin
  if (f < 0.42) return 0.1 + 0.12 * n + (nn > 0.93 ? 0.35 : 0);     // subcutaneous fat, fibrous septa
  if (f < 0.47) return 0.6 + 0.25 * n;                              // superficial fascia
  if (f < 0.9) return 0.2 + 0.18 * n + (Math.sin(f * 60) > 0.8 ? 0.12 : 0); // muscle, striated
  return 0.55 + 0.3 * nn;                                            // deep fascia / intercostal membrane
}

// Backscatter of each tissue class in dB relative to the strongest diffuse
// reflector (pericardium / diaphragm ~0 dB). The display is log-compressed over
// a ~55 dB dynamic range, so blood (-52) is near-black, myocardium (-28) mid-grey,
// valves (-15) bright and calcium (-4) near-white. The fibrous pericardium /
// liver capsule scatters only modestly (-24): its bright line is the specular
// interface echo (_specular, Z 1.85), so a thick or grazing cut through the
// layer never renders as a solid bright slab. Converted once to amplitude.
const DB = {
  blood: -60, myo: -28, valve: -15, calc: -4, peri: -24, liver: -32, fat: -36,
  vwall: -26, vein: -52, soft: -46, lung: -48, medi: -38,
  // the fossa ovalis: a thin, smooth fibrous membrane (the valve of the foramen
  // ovale) scatters little of its own; it is seen by its interface echo, a
  // specular lobe (Z_FOSSA), so it shows where it faces the beam (subcostal, TEE)
  // and drops out where the beam runs along it (apical four-chamber)
  fossa: -50,
  // the posterior mediastinum round the oesophagus and descending aorta through a
  // TEE sector (fat and loose connective tissue with fibrous septa, as the
  // transthoracic medi, 2 dB brighter): the 90 deg sector's edge beams cross 5-8 cm
  // of it beside the heart at 5.5 MHz, and it must read as tissue, never as a
  // fluid-dark gap
  mediTee: -36,
};
const AMP = Object.fromEntries(Object.entries(DB).map(([k, v]) => [k, Math.pow(10, v / 20)]));
// distal shadow behind a calcific-AS nodule (per cm of calcium crossed; the
// generic calcified-valve value is 2.4)
const CALC_NODULE_ATT = 5.0;
// amplitude gain of a calcific-AS nodule over the calcified-leaflet value (+6 dB:
// the brightest reflector in the image) and of the sclerotic, thickened cusp
// between the nodules over a normal cusp (+3 dB)
const CALC_NODULE_GAIN = 2.0, SCLEROTIC_GAIN = 1.4;
// coarse-sampling thin-valve guard: reach from the aortic / pulmonary valve
// centre (cm, squared) — the cusps lie within ~1.5 cm of it (<= ~1 cm
// downstream, <= the annular radius ~1.2 cm out)
const THIN_GUARD_R2 = 1.7 * 1.7;
// Spontaneous echo contrast: amplitude gain (x1.5..x6, mean ~x3: +3.5 to +15.5 dB
// over blood at -60 dB, so the densest wisps reach -44 dB and stay >= 16 dB below
// myocardium at -28 dB) of LA blood in a smooth cloud pattern that swirls about
// the LA centre with the cardiac phase, so the smoke drifts rather than
// flickering like the speckle. Faint smoke with crisp LA walls: echogenicity
// near that of tissue would be 'sludge' (pre-thrombotic) and reads as a mass.
function secSmoke(x, y, z, G) {
  const c = G.A.la.c, a = 2 * Math.PI * G.phase * 0.5;
  const dx = x - c[0], dz = z - c[2], dy = y - c[1];
  const u = dx * Math.cos(a) - dz * Math.sin(a), w = dx * Math.sin(a) + dz * Math.cos(a);
  const f = 0.5 + 0.5 * Math.sin(2.3 * u + 0.7 + 0.9 * dy) * Math.cos(1.9 * w - 0.4) * Math.sin(1.7 * dy + 1.6 * u + 1.1);
  return 1.5 + 4.5 * f * f;
}
// Legacy linear echogenicity (0..1, tuned for the old power-law display) mapped
// onto the same log scale, for the body-wall layers and effusion lines.
const DR_REF = 55;
function legacyAmp(e) {
  const g = Math.pow(e < 0 ? 0 : e > 1 ? 1 : e, 0.78);
  return Math.pow(10, (g - 1) * DR_REF / 20);
}
// Scatterer field. Each tissue voxel of ~0.35 mm holds a random complex
// scatterer amplitude, looked up by hashing its MATERIAL coordinates, so the
// speckle it produces after PSF convolution is carried by the tissue as it
// moves (as on a real scanner) instead of the walls sliding through a fixed
// screen texture. Returns an approximately unit-variance Gaussian sample.
// (Blood, re-drawn every frame, and the colour estimator's noise use this
// nearest-cell form; tissue uses the smooth field scatSmooth below.)
const SCAT_CELL = 1 / 0.035;
// Tissue scatterers (review 13): a SMOOTH field. Complex scatterer amplitudes sit
// on a lattice (cells SCAT_CELL_CM in the scan plane, SCAT_CELL_EL_CM across it,
// in the plane's own axes), hashed from the integer lattice coordinates, and are
// trilinearly interpolated, then renormalised by the root sum of the squared
// weights so the variance is the same everywhere. A sample point that moves by
// a fraction of a cell (a fraction of a pixel) therefore changes its value only a
// little: speckle carried by tissue that moves between frames stays correlated
// (the premise of speckle tracking) instead of being re-drawn whenever the motion
// is not a whole number of cells. The elevation cell (~1 mm, of the order of the
// slice thickness) sets how fast the speckle decorrelates with through-plane
// motion. scatSmooth(u, v, e, salt) takes lattice coordinates (position / cell)
// and returns the in-phase part; the quadrature part is left in SCAT_Q[0].
export const SCAT_CELL_CM = 0.042, SCAT_CELL_EL_CM = 0.25;
export const SCAT_Q = new Float64Array(1);
const HK1 = 0x8da6b343 | 0, HK2 = 0xd8163841 | 0, HK3 = 0xcb1ab31f | 0;
export function scatSmooth(u, v, e, salt) {
  const fu0 = Math.floor(u), fv0 = Math.floor(v), fe0 = Math.floor(e);
  const fu = u - fu0, fv = v - fv0, fe = e - fe0;
  const a0 = Math.imul(fu0, HK1), a1 = (a0 + HK1) | 0;
  const bb = Math.imul(fv0, HK2), b0 = bb ^ salt, b1 = ((bb + HK2) | 0) ^ salt;
  const c0 = Math.imul(fe0, HK3), c1 = (c0 + HK3) | 0;
  const gu = 1 - fu, gv = 1 - fv, ge = 1 - fe;
  let I = 0, Q = 0;
  // the eight lattice corners: weight, then two triangular-distributed parts of one hash
  for (let k = 0; k < 8; k++) {
    let h = ((k & 1) ? a1 : a0) ^ ((k & 2) ? b1 : b0) ^ ((k & 4) ? c1 : c0);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    h ^= h >>> 15;
    const w = ((k & 1) ? fu : gu) * ((k & 2) ? fv : gv) * ((k & 4) ? fe : ge);
    I += w * ((h & 255) + ((h >>> 8) & 255) - 255);
    Q += w * (((h >>> 16) & 255) + ((h >>> 24) & 255) - 255);
  }
  // unit variance: the corner values have SD 104.5 (two bytes); divide by the
  // root sum of the squared weights
  const n = (gu * gu + fu * fu) * (gv * gv + fv * fv) * (ge * ge + fe * fe);
  const s = 1 / (104.5 * Math.sqrt(n));
  SCAT_Q[0] = Q * s;
  return I * s;
}
// Autocorrelation of that field along one lattice axis at a lag of tau cells,
// averaged over the sub-cell phase (the trilinear field is a tensor product, so its
// correlation is the product over the axes). A smooth field is correlated between
// neighbouring pixels, which raises the power of the PSF-convolved field above the
// white-field value the speckle normalisation assumes: _psfBlur divides that
// excess out (scatterer populations whose lattice pitch differs, the moving heart
// in particular, would otherwise differ in brightness through the cycle).
const SCAT_R = (() => {
  const NT = 192, P = 512, out = new Float64Array(NT + 2);
  for (let t = 0; t <= NT; t++) {
    const tau = t / 64;
    let acc = 0;
    for (let k = 0; k < P; k++) {
      const x = (k + 0.5) / P, y = x + tau, ny = Math.floor(y), fy = y - ny;
      // x weights cells 0 (1 - x) and 1 (x); y weights cells ny (1 - fy) and ny + 1 (fy)
      let dot = 0;
      if (ny === 0) dot = (1 - x) * (1 - fy) + x * fy;
      else if (ny === 1) dot = x * (1 - fy);
      else if (ny === -1) dot = (1 - x) * fy;
      acc += dot / Math.sqrt(((1 - x) * (1 - x) + x * x) * ((1 - fy) * (1 - fy) + fy * fy));
    }
    out[t] = acc / P;
  }
  return out;
})();
function scatR(tau) {
  const t = Math.abs(tau) * 64;
  if (t >= 192) return 0;
  const i = t | 0, f = t - i;
  return SCAT_R[i] * (1 - f) + SCAT_R[i + 1] * f;
}
// scatterer population by tissue kind: 0 blood (re-drawn every frame), 1 the heart
// (material coordinates), 2 stationary (fixed relative to the probe), 3 decided by
// position (the pericardium / liver capsule, fat, vessel walls: see render)
const SCAT_CLASS = new Uint8Array(32).fill(2);
for (const k of [TISSUE.LV, TISSUE.RV, TISSUE.LA, TISSUE.RA, TISSUE.AORTA, TISSUE.VEIN]) SCAT_CLASS[k] = 0;
for (const k of [TISSUE.MYO, TISSUE.VALVE, TISSUE.PERICARDIUM]) SCAT_CLASS[k] = 1;
for (const k of [TISSUE.PERI_LINE, TISSUE.FAT, TISSUE.VWALL]) SCAT_CLASS[k] = 3;
function scatGauss(ix, iy, iz, salt) {
  let h = Math.imul(ix, 0x8da6b343) ^ Math.imul(iy, 0xd8163841) ^ Math.imul(iz, 0xcb1ab31f) ^ salt;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  // Irwin-Hall sum of the four bytes: mean 510, variance 4 * (256^2 - 1) / 12
  const sum = (h & 255) + ((h >>> 8) & 255) + ((h >>> 16) & 255) + ((h >>> 24) & 255);
  return (sum - 510) * 0.006766;
}

// Intrinsic attenuation (dB / cm / MHz, one way) by tissue class: blood and
// effusion attenuate little, which is where posterior enhancement comes from.
const ALPHA = {
  [TISSUE.LV]: 0.18, [TISSUE.RV]: 0.18, [TISSUE.LA]: 0.18, [TISSUE.RA]: 0.18,
  [TISSUE.AORTA]: 0.18, [TISSUE.VEIN]: 0.18, [TISSUE.PERICARDIUM]: 0.1,
  [TISSUE.MYO]: 0.52, [TISSUE.VALVE]: 0.8, [TISSUE.PERI_LINE]: 0.8, [TISSUE.VWALL]: 0.7,
  [TISSUE.LIVER]: 0.5, [TISSUE.FAT]: 0.6, [TISSUE.OUTSIDE]: 0.42, [TISSUE.LUNG]: 0.5,
};
// Default TGC slope: compensates the average soft-tissue/blood path, so tissue
// is roughly flat with depth and the far field slightly darker and noisier.
const ALPHA_TGC = 0.38;
// how far past the displayed depth a beam is followed for the pleura alone (cm)
const PLEURA_BEYOND = 2.0;
// pleural-line shaping across beams (_marchArtifacts): a step between neighbouring
// beams that ends a segment (cm), the lateral Gaussian of the local linear fit
// (cm), and the largest second difference of the per-beam depth (cm per beam)
const PLEURA_JUMP = 0.5, PLEURA_SMOOTH = 0.8, PLEURA_D2 = 0.06;
// frame budget of the Auto sampler (ms): a 30 Hz live loop
const AUTO_BUDGET_MS = 33;

// Characteristic acoustic impedance of each tissue class (MRayl; blood 1.61,
// myocardium ~1.68, fat ~1.38, dense fibrous tissue ~1.8), used for the specular
// interface echoes. OUTSIDE (mediastinal fat / connective tissue) is set low so
// the parietal pericardium stands out as the strongest reflector, as on a scan.
const PERI_K = TISSUE.PERI_LINE, PERI_GAIN = 8;      // pericardial interface: gain, cos^16 lobe
// views whose extracardiac OUTSIDE tissue is all moderately echogenic mediastinal /
// abdominal soft tissue (suprasternal and subcostal windows)
const MEDI_VIEWS = { SSN: 1, SUBCOSTAL: 1, SC_IVC: 1 };
// (TEE: the band above the diaphragm's dome sheet that reads as solid tissue, cm)
const TEE_DIAPH_BAND = 3.0;
// fluid labels (blood pools, venous blood, effusion), indexed by tissue kind
const FLUID_K = new Uint8Array(16);
for (const k of [TISSUE.LV, TISSUE.RV, TISSUE.LA, TISSUE.RA, TISSUE.AORTA, TISSUE.VEIN, TISSUE.PERICARDIUM]) FLUID_K[k] = 1;
// Colour Doppler: the blood pools each flow may colour (a bit per TISSUE kind).
// The colour pass asks velocityAt only for the flows allowed in the sample's own
// pool, so a flow field that runs on past its chamber (a shunt column wider than
// the RA, a vein's stream line continued through the atrial wall) can neither
// paint a foreign lumen nor hide the flow that belongs there. Labels: the PA
// lumen carries the great-artery (AORTA) label, the pulmonary veins the LA's, the
// cavae and coronary sinus the RA's; the ascending-aorta flow starts above the
// sinotubular junction. Every flow tag has an entry (an audit row checks it); a
// tag without one may colour any blood pool, so a new flow is never lost.
const _kb = (...ks) => ks.reduce((m, k) => m | (1 << k), 0);
const ANY_POOL = _kb(TISSUE.LV, TISSUE.RV, TISSUE.LA, TISSUE.RA, TISSUE.AORTA, TISSUE.VEIN);
export const FLOW_POOLS = {
  [FLOW.MITRAL_IN]: _kb(TISSUE.LA, TISSUE.LV),
  [FLOW.TRICUSPID_IN]: _kb(TISSUE.RA, TISSUE.RV),
  [FLOW.LVOT]: _kb(TISSUE.LV, TISSUE.AORTA),
  [FLOW.RVOT]: _kb(TISSUE.RV, TISSUE.AORTA),
  [FLOW.MR_JET]: _kb(TISSUE.LV, TISSUE.LA),
  [FLOW.AS_JET]: _kb(TISSUE.LV, TISSUE.AORTA),
  [FLOW.VSD_JET]: _kb(TISSUE.LV, TISSUE.RV),
  [FLOW.ASD_JET]: _kb(TISSUE.LA, TISSUE.RA),
  [FLOW.TR_JET]: _kb(TISSUE.RV, TISSUE.RA),
  [FLOW.PV_FLOW]: _kb(TISSUE.LA),
  [FLOW.HV_FLOW]: _kb(TISSUE.VEIN, TISSUE.RA),
  [FLOW.AORTA]: _kb(TISSUE.AORTA),
};
// (the appendage's own flow, where the model has one: the LAA lumen is the LA's)
if (FLOW.LAA_FLOW != null) FLOW_POOLS[FLOW.LAA_FLOW] = _kb(TISSUE.LA);
// ... and per tissue kind, the flows it may show (a bit per FLOW tag)
const POOL_FLOWS = new Uint32Array(16);
for (const f of Object.values(FLOW)) {
  if (f === FLOW.NONE) continue;
  const m = FLOW_POOLS[f] != null ? FLOW_POOLS[f] : ANY_POOL;
  for (let k = 0; k < 16; k++) if (m & (1 << k)) POOL_FLOWS[k] |= 1 << f;
}
// bodyClassify's echo value of the fossa ovalis membrane (VWALL with an echo
// below this; every other vessel wall is 0.3-0.55), and the membrane's acoustic
// impedance (dense collagen, as the parietal pericardium)
const FOSSA_ECHO = 0.2, Z_FOSSA = 1.85, FOSSA_GAIN = 1.6, FOSSA_R = 0.07; // FOSSA_R: the membrane's interface reflection (the smoothed step's peak)
const Z_OF = {
  [TISSUE.OUTSIDE]: 1.62, [TISSUE.MYO]: 1.68, [TISSUE.LV]: 1.61, [TISSUE.RV]: 1.61,
  [TISSUE.LA]: 1.61, [TISSUE.RA]: 1.61, [TISSUE.AORTA]: 1.61, [TISSUE.VALVE]: 1.72,
  [TISSUE.PERICARDIUM]: 1.61, [TISSUE.LUNG]: 1.62, [TISSUE.PERI_LINE]: 1.85,
  [TISSUE.LIVER]: 1.66, [TISSUE.VEIN]: 1.61, [TISSUE.FAT]: 1.40, [TISSUE.VWALL]: 1.70,
};

// Structures expected to lie in each standard imaging plane. When the UI sets
// this.viewName, _labels() only annotates structures on this list (plus the
// tightened geometric plane test); when unset it falls back to geometry alone.
const VIEW_WHITELIST = {
  PLAX: ['LV', 'LA', 'Ao', 'AV', 'MV', 'RVOT', 'DAo', 'CS'],
  PSAX: ['LV', 'RV'],
  PSAX_MV: ['LV', 'RV', 'MV'],
  PSAX_AV: ['RCC', 'LCC', 'NCC', 'RVOT', 'RA', 'LA', 'PA', 'TV'],
  MELAA: ['LAA', 'LA', 'LV', 'PA'],
  A4C: ['LV', 'RV', 'LA', 'RA', 'MV', 'TV', 'DAo'],
  A5C: ['LV', 'RV', 'LA', 'RA', 'AV', 'Ao'],
  A2C: ['LV', 'LA', 'MV', 'LAA', 'CS', 'DAo'],
  A3C: ['LV', 'LA', 'MV', 'AV', 'Ao'],
  SUBCOSTAL: ['LV', 'RV', 'LA', 'RA', 'Liver'],
  SSN: ['Asc Ao', 'Arch', 'RPA', 'LA', 'DAo'],
};
// Fixed anatomical label anchors beyond the chamber centroids (heart space).
const _mid = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const EXTRA_LABELS = [
  ['RVOT', LM.RVOT[1]],
  ['PA', _mid(LM.PV, LM.PA_BIF, 0.45)],
  ['DAo', LM.DTA_P],
];

// sampling resolution of the offscreen buffer (upscaled to the visible canvas).
// Raised from 240x300 toward modality-grade spatial resolution: a real adult TTE
// cine is ~0.3-0.5 mm axial / 1-2 mm lateral. At depth 15 cm this buffer gives
// ~0.36 mm/px axially, so endocardial borders and speckle grain resolve finely on
// capable hardware; the FPS-adaptive stride (up to 3) coarsens the SAMPLING on slow
// machines while the larger buffer still upscales less blockily than before (the
// sampler then also looks inside each block for semilunar-valve tissue thinner
// than the block, so a shut aortic valve keeps its 'Y' at any stride).
// The buffer is wide enough for the WHOLE sector at full depth (fan radius
// SH * 0.94 px at a 0.66 rad half-angle, ~242 px either side of the apex), so the
// fan keeps its curved bottom and is never cut off at the sides in deep views.
const BUF_W = 496;
const BUF_H = 420;
// Display scale (px per cm): the sector's full depth fills 92 % of the buffer
// height, unless the sector is then too wide for the buffer (the 90 deg TEE
// sector: half-width depth x sin 45 deg = 273 px against 248), when the fan's far
// corners (it runs 2 % past the displayed depth) are fitted inside the width
// (4 px margin) instead. The TTE sectors (+/-0.66 rad) keep the height scale.
export function sectorPxPerCm(depthCm, half, SW = BUF_W, SH = BUF_H) {
  return Math.min((SH * 0.92) / depthCm, (SW / 2 - 4) / (depthCm * (0.94 / 0.92) * Math.sin(Math.min(half, Math.PI / 2))));
}
const WALL_FILTER = 0.06; // m/s colour dead-zone (suppresses near-zero flow)

// Elevational (out-of-plane) beam geometry. A cardiac phased array focuses the
// elevation plane with a FIXED acoustic lens, so the slab is thinnest at a set
// depth (~8 cm) and thickens both nearer and deeper: roughly 2.5 mm full
// thickness at the elevation focus out to ~9 mm in the near field, matching
// published slice-thickness measurements for adult cardiac probes.
// Receive-beam constants. RX_W is the (depth-independent) receive beam width the
// scanner maintains by growing the aperture at constant F-number; RX_APERTURE_CM
// is the depth at which the physical aperture is fully open, beyond which the
// F-number can no longer be held and the receive beam widens in proportion to depth.
const RX_W = 2.6;
const RX_APERTURE_CM = 8.0;

const ELEV_FOCUS = 8.0;   // cm — fixed by the lens, NOT steerable
const ELEV_MIN = 0.09;    // cm half-thickness at the elevation focus (~1.8 mm slab)
const ELEV_DIV = 0.025;   // cm half-thickness added per cm away from that focus
// Stratified 2x2 dither over the slab. Four offsets spanning the thickness, laid
// out so that ANY 2x2 neighbourhood sums to zero: the smallest averaging window
// the PSF can supply already cancels the local bias, which is what keeps the
// Monte-Carlo estimate from reading as mottle rather than as partial-volume
// softening. A larger (e.g. 4x4 Bayer) pattern samples the slab more finely but
// needs a wider kernel to cancel, and visibly blotches where the beam is tight.
const ELEV_DITHER = Float32Array.from([-1, 0.333, -0.333, 1]); // sums to zero

// ---- spectral Doppler: standard sample sites and per-view defaults ----------
// A scanner's PW gate / CW cursor is put where the standard dataset takes each
// trace: mitral inflow PW at the leaflet tips (A4C), LVOT PW just below the
// aortic valve and CW through it (A5C), TR CW (A4C / RVIT / PSAX-AV), and so on.
// Each site is a point in heart space, fixed while the heart moves through it
// (as a real gate is), placed on the valve as it sits in the phase the trace is
// read in: diastole ('E', at peak inflow) for inflow, systole ('S') otherwise.
// `axis` is the flow direction there, for the beam-to-flow angle readout.
// `align`: a lesion jet (CW) or vein (PW) the sonographer brings into line with
// the beam by angling to a modified window when the view's own beam crosses it
// too steeply (off-axis apical for an eccentric MR jet, a rocked subcostal for
// the hepatic veins, parasternal sweeps for a VSD jet).
const _add = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const DAX = FLOW_AXES;
const mrAxis = (path) => (path.mr ? DAX.mrEcc : DAX.mr);
const hasMR = (path) => !!(path.mr || path.dilated);
const _hvSeg = (A) => hepaticVeinSegs(A)[1];                 // the middle hepatic vein
const _hvAt = (A) => { const v = _hvSeg(A); return _add(v.a, v.u, 1.6); };
const _pvVein = (A) => A.pv.veins.find((v) => v.name === 'LSPV') || A.pv.veins[0];
const _pvAt = (A) => { const v = _pvVein(A), u = [v.b[0] - v.w[0], v.b[1] - v.w[1], v.b[2] - v.w[2]], l = Math.hypot(...u); return _add(v.w, [u[0] / l, u[1] / l, u[2] / l], 0.5); };
// (the appendage axis out of the appendage: emptying flow is + along it)
const _laaAxis = (A) => { const g = A.la.aa[0], u = [g.a[0] - g.b[0], g.a[1] - g.b[1], g.a[2] - g.b[2]], l = Math.hypot(...u); return [u[0] / l, u[1] / l, u[2] / l]; };
const _laaAt = (A) => _add(A.la.aa[0].a, _laaAxis(A), -1.0);
const ASD_SITE = { name: 'Atrial septum', label: 'shunt flow at the atrial septal defect (RA side)', mode: 'PW', ref: 'S',
  at: (A, p, G, P, pr) => asdGate(G, P, pr).q, axis: (p, G, P, pr) => asdGate(G, P, pr).ax, box: (A, p, G, P, pr) => asdBox(G, P, pr) };
export const DOPPLER_SITES = {
  mvTips: { name: 'Mitral inflow', label: 'mitral inflow at the leaflet tips', mode: 'PW', ref: 'E',
    at: (A) => _add(A.valves.mitral.c, DAX.mitralIn, 0.5), axis: () => DAX.mitralIn, box: (A) => A.valves.mitral.c },
  mvCw: { name: 'Mitral valve CW', label: 'CW through the mitral valve', mode: 'CW', ref: (p) => (hasMR(p) ? 'S' : 'E'), align: true,
    at: (A) => A.valves.mitral.c,
    axis: (p) => (hasMR(p) ? mrAxis(p) : DAX.mitralIn),
    box: (A, p) => (hasMR(p) ? _add(A.valves.mitral.c, mrAxis(p), 1.5) : A.valves.mitral.c) },
  lvot: { name: 'LVOT', label: 'LVOT, just below the aortic valve', mode: 'PW', ref: 'S',
    at: (A) => _add(A.valves.aortic.c, DAX.lvot, -1.0), axis: () => DAX.lvot, box: (A) => A.valves.aortic.c },
  avCw: { name: 'Aortic valve CW', label: 'CW through the aortic valve', mode: 'CW', ref: 'S', align: true,
    at: (A) => A.valves.aortic.c, axis: () => DAX.lvot, box: (A) => A.valves.aortic.c },
  tvTips: { name: 'Tricuspid inflow', label: 'tricuspid inflow at the leaflet tips', mode: 'PW', ref: 'E',
    at: (A) => _add(A.valves.tricuspid.c, DAX.tricuspidIn, 0.5), axis: () => DAX.tricuspidIn, box: (A) => A.valves.tricuspid.c },
  tvCw: { name: 'Tricuspid valve CW', label: 'CW through the tricuspid valve', mode: 'CW', ref: (p) => (p.tr ? 'S' : 'E'), align: true,
    at: (A) => A.valves.tricuspid.c, axis: (p) => (p.tr ? DAX.tr : DAX.tricuspidIn),
    box: (A, p) => (p.tr ? _add(A.valves.tricuspid.c, DAX.tr, 1.5) : A.valves.tricuspid.c) },
  rvot: { name: 'RVOT', label: 'RVOT, below the pulmonary valve', mode: 'PW', ref: 'S',
    at: (A) => _add(A.valves.pulmonic.c, DAX.rvot, -0.5), axis: () => DAX.rvot, box: (A) => A.valves.pulmonic.c },
  // the shunt: the sample volume in the stream on the RA side of the defect
  // (asdGate), its axis the stream's own direction there (across the septum,
  // IAS_N, at the defect, turning toward the tricuspid valve in the RA); the colour
  // box over the septum, centred 0.8 cm into the RA on the stream, so that it holds
  // the defect and the column leaving it
  asd: ASD_SITE,
  // the same, recorded from the subcostal window, where the operator rocks the
  // probe to line the beam up with the shunt (as for the hepatic veins): the
  // subcostal 4C plane here meets the septal normal at ~55 deg (the septum faces
  // horizontally, its normal 49 deg out of that plane), so the view's own beam
  // crosses the shunt too steeply to record it
  asdSc: { ...ASD_SITE, align: true },
  vsd: { name: 'VSD CW', label: 'CW across the VSD', mode: 'CW', ref: 'S', align: true,
    at: (A, p, G) => (p.vsd === 'perimembranous' ? membSite(G).c : FLOW_SITES.vsd),
    axis: (p, G) => (p.vsd === 'perimembranous' ? membSite(G).rad : DAX.vsd),
    box: (A, p, G) => (p.vsd === 'perimembranous' ? membSite(G).c : FLOW_SITES.vsd) },
  ascAo: { name: 'Ascending aorta CW', label: 'CW down the ascending aorta', mode: 'CW', ref: 'S',
    at: (A) => _add(A.valves.aortic.c, DAX.lvot, 1.5), axis: () => DAX.lvot, box: (A) => _add(A.valves.aortic.c, DAX.lvot, 1.5) },
  hvPw: { name: 'Hepatic vein PW', label: 'middle hepatic vein, ~1.5 cm from the IVC', mode: 'PW', ref: 'S', align: true,
    at: (A) => _hvAt(A), axis: (p, G) => { const u = _hvSeg(G.A).u; return [-u[0], -u[1], -u[2]]; }, box: (A) => _hvAt(A) },
  // TEE venous / appendage sites (review 12): pulmonary-vein PW (S, D and the
  // atrial reversal Ar) 0.5 cm inside the left upper vein's ostium, and the LAA
  // emptying velocity ~1 cm inside the appendage ostium (normal > 0.4 m/s), both
  // from the ME LAA view; the operator angles the beam down the vein / appendage.
  pvPw: { name: 'Pulmonary vein PW', label: 'left upper pulmonary vein, 0.5 cm inside its ostium', mode: 'PW', ref: 'S', align: true,
    at: (A) => _pvAt(A), axis: (p, G) => _pvVein(G.A).ax, box: (A) => _pvAt(A) },
  laaPw: { name: 'LAA emptying PW', label: 'left atrial appendage, ~1 cm inside its ostium', mode: 'PW', ref: 'E', align: true,
    at: (A) => _laaAt(A), axis: (p, G) => _laaAxis(G.A), box: (A) => _laaAt(A) },
  // (review 13, TEE-7 / WI14) the UE arch SAX window for pulmonic flow: CW through
  // the pulmonic valve and PW in the main pulmonary artery 1 cm beyond it, the
  // operator angling the beam down the trunk
  pulmCw: { name: 'Pulmonic valve CW', label: 'CW through the pulmonic valve', mode: 'CW', ref: 'S', align: true,
    at: (A) => A.valves.pulmonic.c, axis: () => DAX.rvot, box: (A) => A.valves.pulmonic.c },
  paPw: { name: 'Main PA PW', label: 'main pulmonary artery, 1 cm beyond the pulmonic valve', mode: 'PW', ref: 'S', align: true,
    at: (A) => _add(A.valves.pulmonic.c, DAX.rvot, 1.0), axis: () => DAX.rvot, box: (A) => _add(A.valves.pulmonic.c, DAX.rvot, 1.0) },
  // (the proximal descending aorta at the isthmus, 1.5 cm beyond the left subclavian origin)
  descAoPw: { name: 'Descending aorta PW', label: 'proximal descending aorta, beyond the left subclavian', mode: 'PW', ref: 'S',
    at: () => LM.DTA_PW.p, axis: () => LM.DTA_PW.u, box: () => LM.DTA_PW.p },
};
// Spectral Doppler is only recorded with the beam within ~20 deg of the flow
// (the cosine error is then < 6 %). ALIGN_RES is the residual angle a
// sonographer typically achieves when angling to a modified window.
export const DOPPLER_MAX_ANGLE = 20;
const ALIGN_RES = 8;
// The PW sample volume on a secundum ASD shunt: in the stream on the RA side of
// the defect (cardiac-model asdStream), slid along it (up to 1.2 cm) to where the
// view's beam records the highest velocity (v cos theta: the beam lined up with
// the flow, still near the defect), among points ASD_GATE_MARGIN deg inside
// DOPPLER_MAX_ANGLE and within 1.2 cm of the plane (the slab siteGeometry takes a
// site as lying in); with none, just past the septum (0.2 cm). The flow
// crosses the septum along its normal and turns toward the tricuspid valve in
// the RA, so the ME AV short axis (whose beam meets the septal normal at ~39 deg)
// records it ~1 cm into the RA, where the stream has turned toward its beam.
// The gate keeps ASD_GATE_MARGIN deg inside the limit, so the angle the display
// quotes is not sitting on it.
const ASD_GATE_MARGIN = 2;
let _asdGateMemo = null;
function asdGate(G, P, probe) {
  const m = _asdGateMemo;
  if (m && m.G === G && m.P === P && m.pr === probe) return m.r;
  const st = asdStream(G, 0.1, 1.2), N = probe && probe.normal;
  const cMax = Math.cos((DOPPLER_MAX_ANGLE - ASD_GATE_MARGIN) * Math.PI / 180);
  let best = null, bv = 0;
  for (const s of st) {
    const dx = s.q[0] - P[0], dy = s.q[1] - P[1], dz = s.q[2] - P[2], l = Math.hypot(dx, dy, dz) || 1;
    if (N && Math.abs(dx * N[0] + dy * N[1] + dz * N[2]) > 1.2) continue;   // out of the slice
    const c = Math.abs(dx * s.ax[0] + dy * s.ax[1] + dz * s.ax[2]) / l;
    if (c >= cMax && s.k * c > bv) { bv = s.k * c; best = s; }
  }
  if (!best) best = st[2];
  const r = { q: best.q, ax: best.ax };
  _asdGateMemo = { G, P, pr: probe, r };
  return r;
}
// The colour box for the shunt study: centred on the stream 0.8 cm into the RA
// when the slice holds it there (within ASD_BOX_SLICE cm of the plane: the A4C, ME
// bicaval, ME 4C and subcostal planes, which cut the defect). A plane that passes
// beside the defect (the ME AV short axis: the stream just past the septum lies
// ~1 cm out of it and curves back into the slice toward the tricuspid valve) shows
// the column only further into the RA, so there the box is centred on the part of
// the column the slice does cut: the stream points weighted by their speed and by
// how much of the column's width (asdStream w) reaches the plane.
const ASD_BOX_SLICE = 0.7;
function asdBox(G, P, probe) {
  const near = asdStream(G, 0.4, 0.8)[2].q, N = probe && probe.normal;
  if (!N || !P) return near;
  const off = (q) => (q[0] - P[0]) * N[0] + (q[1] - P[1]) * N[1] + (q[2] - P[2]) * N[2];
  if (Math.abs(off(near)) <= ASD_BOX_SLICE) return near;
  let W = 0; const c = [0, 0, 0];
  for (const s of asdStream(G, 0.2, 5)) {
    const w = s.k * Math.max(0, 1 - Math.abs(off(s.q)) / (1.3 * s.w));
    W += w; c[0] += w * s.q[0]; c[1] += w * s.q[1]; c[2] += w * s.q[2];
  }
  return W > 0 ? [c[0] / W, c[1] / W, c[2] / W] : near;
}
// Where the Doppler beam meets a site, seen from probe (pos/dir/lat/normal) with
// sector half-angle `half` and display depth `depthCm`: the gate (or CW focus)
// is the site projected into the plane, on a beam from the transducer, clamped
// into the sector; when the site lies within ~1.2 cm of the plane the beam is
// aimed through it (the slice has elevation thickness and the operator
// fine-tilts). With `align`, a beam crossing the flow at more than
// DOPPLER_MAX_ANGLE is re-aimed through the same point along the flow axis (a
// modified window), leaving ALIGN_RES of residual angle.
function siteGeometry(site, path, Gr, P, probe, half, depthCm, align) {
  const D = probe.dir, L = probe.lat, N = probe.normal;
  const polar = (q) => {
    const rx = q[0] - P[0], ry = q[1] - P[1], rz = q[2] - P[2];
    const al = rx * D[0] + ry * D[1] + rz * D[2], la = rx * L[0] + ry * L[1] + rz * L[2];
    return { theta: Math.atan2(la, al), depth: Math.hypot(al, la), off: rx * N[0] + ry * N[1] + rz * N[2] };
  };
  const q = site.at(Gr.A, path, Gr, P, probe);
  const g = polar(q);
  const theta = clamp(g.theta, -half * 0.97, half * 0.97);
  let depth = clamp(g.depth, 0.8, depthCm * 0.94);
  const ct = Math.cos(theta), st = Math.sin(theta);
  let dir = [ct * D[0] + st * L[0], ct * D[1] + st * L[1], ct * D[2] + st * L[2]];
  const inside = Math.abs(g.theta) <= half * 0.97 && g.depth <= depthCm * 0.94 && g.depth >= 0.8;
  const through = inside && Math.abs(g.off) <= 1.2;
  if (through) {
    const rx = q[0] - P[0], ry = q[1] - P[1], rz = q[2] - P[2], rl = Math.hypot(rx, ry, rz) || 1;
    dir = [rx / rl, ry / rl, rz / rl];
    depth = rl;
  }
  const ax = site.axis(path, Gr, P, probe);
  let cosA = dir[0] * ax[0] + dir[1] * ax[1] + dir[2] * ax[2];
  const rawAngle = Math.acos(Math.min(1, Math.abs(cosA))) * 180 / Math.PI;
  let P0 = P, aligned = false;
  if (align && through && rawAngle > DOPPLER_MAX_ANGLE) {
    const sg = cosA >= 0 ? 1 : -1;
    const a = [ax[0] * sg, ax[1] * sg, ax[2] * sg];
    let pr = [dir[0] - a[0] * Math.abs(cosA), dir[1] - a[1] * Math.abs(cosA), dir[2] - a[2] * Math.abs(cosA)];
    const pl = Math.hypot(pr[0], pr[1], pr[2]) || 1;
    pr = [pr[0] / pl, pr[1] / pl, pr[2] / pl];
    const r = ALIGN_RES * Math.PI / 180, cr = Math.cos(r), sr = Math.sin(r);
    dir = [a[0] * cr + pr[0] * sr, a[1] * cr + pr[1] * sr, a[2] * cr + pr[2] * sr];
    P0 = [q[0] - dir[0] * depth, q[1] - dir[1] * depth, q[2] - dir[2] * depth];
    cosA = sg * cr;
    aligned = true;
  }
  return {
    q, theta, depth, dir, P0, cosA, aligned, rawAngleDeg: rawAngle, through,
    angleDeg: Math.acos(Math.min(1, Math.abs(cosA))) * 180 / Math.PI,
    offPlane: Math.abs(g.off), outside: !inside, box: polar(site.box(Gr.A, path, Gr, P, probe)),
  };
}
// The Doppler sites of the lesions a case carries (the shunt, the stenotic or
// regurgitant valve): where its colour box belongs when the view shows the lesion.
function lesionSites(path) {
  const L = [];
  if (path.asd) L.push('asd', 'asdSc');
  if (path.vsd) L.push('vsd');
  if (path.aorticStenosis) L.push('avCw');
  if (path.mr || path.mitralStenosis || path.dilated) L.push('mvCw');
  if (path.tr) L.push('tvCw');
  return L;
}
// Candidate standard sites per view, in order of preference (lesion first). Only
// a candidate the view's beam reaches within DOPPLER_MAX_ANGLE of the flow (after
// angling to a modified window, for an `align` site) is used; otherwise the next.
// Spectral Doppler is not part of the PLAX, PSAX mitral or subcostal 4C datasets.
function siteCandidates(view, path) {
  const mr = hasMR(path), ms = !!path.mitralStenosis, as = !!path.aorticStenosis, tr = !!path.tr, dcm = !!path.dilated;
  const L = [];
  switch (view) {
    case 'PSAX': if (path.vsd) L.push('vsd'); break;
    case 'PSAX_AV': if (tr) L.push('tvCw'); L.push('rvot'); break;
    case 'A4C': case 'ME4C':
      // DCM: the restrictive E/A on PW at the tips is the A4C trace (its MR is read in A2C/A3C)
      if (ms || (mr && !dcm)) L.push('mvCw');
      if (tr) L.push('tvCw');
      if (path.vsd) L.push('vsd');
      if (path.asd) L.push('asd');
      L.push('mvTips');
      break;
    case 'A5C': if (as) L.push('avCw'); L.push('lvot'); break;
    case 'A3C': if (as) L.push('avCw'); if (mr || ms) L.push('mvCw'); L.push('lvot'); break;
    // (mitral inflow PW is recorded in the A4C, not part of the A2C dataset: the
    // A2C keeps only CW through an MR / MS valve)
    case 'A2C': if (mr || ms) L.push('mvCw'); break;
    case 'ME2C': if (mr || ms) L.push('mvCw'); L.push('mvTips'); break;
    case 'RVIT': if (tr) L.push('tvCw'); L.push('tvTips'); break;
    case 'SC_IVC': L.push('hvPw'); break;
    // the subcostal window is where a secundum ASD's shunt is recorded on TTE (ASE
    // ASD guideline); nothing else is a standard subcostal 4C trace
    case 'SUBCOSTAL': if (path.asd) L.push('asdSc'); break;
    case 'SSN': L.push('descAoPw'); break;
    case 'MELAX': if (mr || ms) L.push('mvCw'); L.push('mvTips'); break;
    case 'MEAVSAX': if (tr) L.push('tvCw'); if (path.asd) L.push('asd'); L.push('rvot'); break;
    case 'MEBICAVAL': if (path.asd) L.push('asd'); break;
    case 'MERVIO': if (tr) L.push('tvCw'); L.push('rvot'); break;
    case 'MELAA': L.push('laaPw', 'pvPw'); break;
    // (review 13, TEE-7 / WI14) the UE arch SAX: the main PA in long axis, the
    // pulmonic valve in the far field, flow roughly along the beam
    case 'UEARCHSAX': L.push('pulmCw', 'paPw'); break;
    // the TEE windows for the continuity equation: AV CW and LVOT PW both aligned
    case 'TGLAX': case 'DTG5C': L.push('avCw', 'lvot'); break;
    default: break;                  // PLAX, PSAX_MV, SUBCOSTAL, TGSAX, DESCAO
  }
  return L;
}
// Beam-flow geometry of a site from a view's standard probe (as a default sees it).
const _defCache = new WeakMap();
export function defaultSiteGeometry(view, key, path = {}) {
  let m = _defCache.get(path);
  if (!m) { m = new Map(); _defCache.set(path, m); }
  const ck = view + '|' + key;
  if (m.has(ck)) return m.get(ck);
  const vw = ALL_VIEWS[view], site = DOPPLER_SITES[key];
  let r = null;
  if (vw && site) {
    const ref = typeof site.ref === 'function' ? site.ref(path) : site.ref;
    const Gr = refPhases(path)[ref];
    let probe = vw.probe(), P = probe.pos;
    // (a view that pivots to follow its landmark keeps the transducer and turns the plane)
    if (vw.track) { const tp = applyTrack(probe, vw, Gr.A); P = tp.pos; if (vw.trackMode === 'pivot') probe = tp; }
    r = siteGeometry(site, path, Gr, P, probe, sectorHalfOf(vw), vw.depth || 16, !!site.align);
  }
  m.set(ck, r);
  return r;
}
// The view's standard spectral-Doppler site for a pathology (null: no standard
// trace in this view): the first candidate the view's beam meets within
// DOPPLER_MAX_ANGLE of the flow, inside the sector and near the plane.
export function dopplerDefault(view, path = {}) {
  for (const key of siteCandidates(view, path)) {
    const g = defaultSiteGeometry(view, key, path);
    if (g && !g.outside && g.through && g.angleDeg <= DOPPLER_MAX_ANGLE) return key;
  }
  return null;
}
// Phase a site is placed in: peak mitral inflow ('E') or peak ejection ('S').
const _refPhaseCache = new WeakMap();
function refPhases(path) {
  let r = _refPhaseCache.get(path);
  if (r) return r;
  const s = hemoSummary(path);
  let e = 0.56, eq = -1;
  for (let ph = 0.45; ph < 0.8; ph += 0.01) { const q = hemodynamics(ph, path).Qmv; if (q > eq) { eq = q; e = ph; } }
  let sp = 0.2, sq = -1;
  for (let ph = 0.04; ph < 0.4; ph += 0.01) { const q = hemodynamics(ph, path).Qao; if (q > sq) { sq = q; sp = ph; } }
  r = { E: geometryAt(e, path), S: geometryAt(sp, path), tMin: s.tMinVol };
  _refPhaseCache.set(path, r);
  return r;
}
// Doppler transmit frequency (MHz) for a given imaging frequency: cardiac PW/CW
// and colour run lower than the B-mode (~2 MHz transthoracic, ~3.5-4 MHz TEE).
const dopF = (fImg) => (fImg > 4 ? 3.8 : 2.0);
// Highest unambiguous (Nyquist) velocity (m/s) for a sample at depth d (cm):
// PRF <= c / (2 d), v_N = PRF c / (4 f0) = c^2 / (8 f0 d).
const nyqLimit = (dCm, fMHz) => (1540 * 1540) / (8 * fMHz * 1e6 * Math.max(0.5, dCm) / 100);
// deterministic hash -> [0,1)
function hash01(a, b) {
  let h = Math.imul(a, 0x8da6b343) ^ Math.imul(b, 0xd8163841);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

// Whether colour Doppler is on when a view loads. Off where the lesion is
// MORPHOLOGICAL and colour would paint over it: calcified, restricted aortic
// cusps (AS) in the parasternal long axis, the short-axis valve views and the
// TEE long axis; the domed, fish-mouth mitral valve (MS) in the parasternal and
// TEE long axis and the mitral short axis. A coexisting regurgitant lesion keeps
// colour on (its jet is then the finding). The learner can always switch it on.
export function colourDefault(view, path = {}) {
  if (hasMR(path) || path.tr || path.vsd || path.asd) return true;
  if (path.aorticStenosis && (view === 'PLAX' || view === 'PSAX_AV' || view === 'MEAVSAX' || view === 'MELAX')) return false;
  if (path.mitralStenosis && (view === 'PLAX' || view === 'PSAX_MV' || view === 'MELAX')) return false;
  return true;
}
// Colour scale (Nyquist, m/s) and box width (share of the sector) a case opens
// with. A shunt study for a secundum ASD (a ~1 m/s laminar left-to-right flow)
// narrows the box over the septum and lowers the scale to ~45 cm/s so the
// low-velocity shunt fills with colour (and its core aliases); every other case
// keeps the standard 62 cm/s box of 0.45 of the sector. (A VSD jet runs at
// 4-5 m/s: its colour is a mosaic at any scale, so it keeps the standard one.)
export const COLOUR_STD = { nyquist: 0.62, box: 0.45 };
export function colourPreset(view, path = {}) {
  if (path.asd) return { nyquist: 0.46, box: 0.3 };
  return COLOUR_STD;
}

// ---- Doppler whose settings say nothing about the case (Echoyon) --------------
// EchoSim puts the colour box and the sample site on the case's own lesion and fits the
// scales to its jet. With `neutralDoppler` on, where they are, how the beam is angled and
// every scale are properties of the view: worked out once, from the view's standard probe
// and the NORMAL heart, and kept in the probe's own coordinates. What the learner chooses
// (dopplerSite, dopplerPlace, colourPlace, dopplerMode, the scales) is the only other thing
// they depend on. The flow that is then measured there is the case's own.
const NORMAL_HEART = Object.freeze({});
const NEUTRAL_LESIONS = Object.freeze({ aorticStenosis: true, mr: true, tr: true });   // (the valves a CW line can be put through)
const NEUTRAL_PW = 1.2;                        // m/s of the PW scale where the depth allows it
const NEUTRAL_BOX = { PLAX: 'mvTips', PSAX_MV: 'mvTips', SUBCOSTAL: 'tvTips' };
const _neutral = new Map();
function neutralGeometry(view, key) {
  const id = view + '|' + key;
  if (_neutral.has(id)) return _neutral.get(id);
  const vw = ALL_VIEWS[view], site = DOPPLER_SITES[key];
  let r = null;
  if (vw && site) {
    const Gr = refPhases(NORMAL_HEART)[typeof site.ref === 'function' ? site.ref(NORMAL_HEART) : site.ref];
    const pr = applyTrack(vw.probe(), vw, Gr.A), half = sectorHalfOf(vw);
    const g = siteGeometry(site, NORMAL_HEART, Gr, pr.pos, pr, half, vw.depth || 16, !!site.align);
    const own = (q) => [pr.dir, pr.lat, pr.normal].map((e) => q[0] * e[0] + q[1] * e[1] + q[2] * e[2]);
    r = Object.freeze({ theta: g.theta, depth: g.depth, angleDeg: g.angleDeg, rawAngleDeg: g.rawAngleDeg, aligned: g.aligned, outside: g.outside, through: g.through,
      dir: own(g.dir), from: own([g.P0[0] - pr.pos[0], g.P0[1] - pr.pos[1], g.P0[2] - pr.pos[2]]),
      box: { theta: clamp(g.box.theta, -half, half), depth: g.box.depth } });
  }
  _neutral.set(id, r);
  return r;
}
/** The Doppler sites a view offers, the same in every case: [{ key, name, mode, standard }].
 *  `standard`: where the sample is until another is chosen (none in a view without one). */
export function dopplerSites(view) {
  const standard = dopplerDefault(view, NORMAL_HEART) || (ALL_VIEWS[view] || {}).doppler || null;
  const keys = [...new Set([standard, ...siteCandidates(view, NEUTRAL_LESIONS)])].filter((k) => { const g = k && neutralGeometry(view, k); return g && !g.outside && g.through; });
  return keys.map((key) => ({ key, name: DOPPLER_SITES[key].name, mode: DOPPLER_SITES[key].mode, standard: key === standard }));
}

function domCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  return canvas;
}

// what _marchArtifacts leaves for the machine picture
const MARCH = ['_shadowGain', '_pathDb', '_pastFluid', '_capNear', '_lungDepth', '_lungSpec', '_lungTaper', '_lungGrain', '_lungAir'];

export class EchoView {
  // createCanvas(width, height): how the offscreen sampling buffer is made (the page's
  // own canvas elements unless the host passes something else)
  constructor(canvas, spectralCanvas = null, { createCanvas = domCanvas, bufferScale = 1 } = {}) {
    // bufferScale: the size of the sampling buffer as a share of the full one (1: upstream's).
    // A smaller one makes every stage cheaper, not only the sampling.
    if (typeof bufferScale !== 'number' || !(bufferScale >= 0.25 && bufferScale <= 1)) throw new InputError(`bufferScale must be a number from 0.25 to 1, got ${String(bufferScale)}`);
    const SW = this.SW = Math.round(BUF_W * bufferScale), SH = this.SH = Math.round(BUF_H * bufferScale);
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.buf = createCanvas(SW, SH);
    this.bctx = this.buf.getContext('2d');
    this.img = this.bctx.createImageData(SW, SH);

    this.spectral = spectralCanvas;
    this.sctx = spectralCanvas ? spectralCanvas.getContext('2d') : null;
    this.spectralHistory = [];

    // Colour and spectral Doppler, and the on-screen metrics that name a lesion. Off:
    // none of their code runs, so nothing on the picture can depend on them.
    this.doppler = true;
    // Echoyon: settings that do not depend on the case (see neutralGeometry above), and what
    // the learner may choose: dopplerPlace / colourPlace { theta (rad), depth (cm) } put the
    // sample or the colour box anywhere in the sector; cwScale (m/s) is the CW range each way.
    // beatVolumes: the beat that is playing (src/rhythm.js), for the trace; beat: its number.
    this.neutralDoppler = false;
    this.dopplerPlace = null;
    this.colourPlace = null;
    this.cwScale = 5;
    this.beatVolumes = null;
    this.beat = null;
    // Speckle seed (a 32-bit integer): which realisation of the tissue and blood
    // scatterers is drawn. 0 is upstream's.
    this.seed = 0;

    this.gain = 1.0;
    this.depthCm = 17;         // display depth
    this.sectorHalf = 0.66;    // ~38 degrees each side
    this.nyquist = 0.62;       // m/s colour scale limit
    this.colorOn = true;
    this.showColorBox = true;
    this.showLabels = true;    // on-image anatomical labels (toggled by UI)
    this.viewName = undefined; // optional standard-view name set by the UI (PLAX/PSAX/A4C/A2C/SUBCOSTAL)

    // live measurements consumed by the UI each frame. gcnr/cnr/speckleSNR are a
    // live image-quality self-validation readout computed from the rendered
    // B-mode each frame (see _computeImageQuality).
    this.metrics = { lvidd: null, lvids: null, ef: null, peakVel: null, peakGrad: null, effusion: null, peakLabel: null, severity: null, severityLabel: null,
      gcnr: null, cnr: null, speckleSNR: null, pasp: null, mapse: null, fps: null };
    this._lastFrameT = 0;      // wall-clock of the previous rendered frame
    this._emaFrameMs = 0;      // smoothed frame interval -> displayed frame rate

    // transducer centre frequency (MHz). Real adult TTE phased arrays run
    // ~2-3.5 MHz; the PSF widths scale with 1/freq (higher freq => tighter beam,
    // finer speckle). The probe object carries no frequency, so it lives here.
    this.freqMHz = 2.7;
    // thickness (cm) of body wall between the transducer face and the first
    // thoracic structure: chest wall for parasternal/apical windows, abdominal
    // wall for subcostal, ~0 for TEE (only the oesophageal wall). Set per view.
    this.nearFieldCm = 1.8;
    // Tissue harmonic imaging: transmit at f, receive at 2f. Off by default so the
    // fundamental image (and the gCNR/speckle figures validated against it) is
    // unchanged; turning it on is a genuine, measurable contrast improvement.
    this.harmonic = false;
    // Transmit focal depth (cm). null = auto, tracking 55% of the display depth
    // the way a scanner's default focus sits in the middle of the field. Setting
    // it explicitly is a real skill: put the focus on what you are measuring.
    this.focusCm = null;
    // Persistence (frame averaging), 0..0.85. Scanners blend each new frame with
    // the previous ones to suppress speckle noise; the cost is temporal blurring,
    // so high persistence smears fast-moving structures — valves especially. It
    // is a genuine trade-off control, not a quality slider.
    this.persistence = 0;
    // log-compression dynamic range (dB) and the elevation (slice-thickness)
    // lens of the current probe — TEE probes have a much thinner slab
    this.dynRange = 55;
    this.elevFocus = ELEV_FOCUS; this.elevMin = ELEV_MIN; this.elevDiv = ELEV_DIV;
    // Elevational slice thickness (out-of-plane partial-volume averaging). On by
    // default because every real probe has it; exposed so it can be switched off
    // to show learners exactly what artefact it is responsible for.
    this.elevation = true;
    this._prevGrey = null;     // lazily allocated when persistence is first used

    // running peak jet velocity since the pathology last changed — a stable
    // source for velocity-based severity grading (see _computeMetrics).
    this._peakVelMax = 0;

    // steered spectral gate: world point + line-of-sight velocity of this frame's
    // peak flow (null when no significant flow — _spectral falls back to centre).
    this._peakGate = null;

    // Spectral Doppler. The gate / CW cursor sits at the view's standard site
    // (dopplerDefault) unless the user picks one (dopplerSite = a DOPPLER_SITES
    // key); dopplerMode 'auto' uses the site's mode (PW or CW), 'PW' / 'CW' force
    // it. pwNyquist null = the PRF limit at the gate depth. rrSec scales the
    // time axis. spectralData exposes the last sweep (per-column velocities,
    // mode, scale, aliasing) for the UI and the audits.
    this.dopplerSite = null;
    this.dopplerAlign = false;          // (a picked site angled to its flow, as the standard site)
    this.dopplerMode = 'auto';
    this.pwNyquist = null;
    this.rrSec = 60 / 72;
    this._dGate = null;
    this.spectralData = null;
    this._specCache = null;
    // Colour box (ROI): width as a fraction of the sector, centred on the
    // Doppler site. A wider / deeper box costs frame rate (more colour lines,
    // each a packet of pulses) and a deeper one lowers the Nyquist limit (PRF).
    this.cboxSize = 0.45;
    this.colorNyquist = this.nyquist;
    this._cbox = null;
    this._lfocus = null;       // colour-box centre on the lesion in view (null: none in the plane)

    // memoised fixed-phase geometry for _computeMetrics (recomputed only when the
    // path/pathology object identity changes).
    this._lastMetricsPath = null;
    this._ged = null;
    this._ges = null;

    // reusable scratch for beam direction (avoid per-pixel allocation)
    this._bd = [0, 0, 0];

    // FPS-adaptive sampling: sample the sector on a coarser grid (stride) and
    // block-fill when a frame's sampling cost exceeds the budget, restoring full
    // resolution when there's headroom. Keeps the app smooth on slow hardware.
    this._stride = 1;
    this._emaMs = 0;
    this._qualityHeadroom = 0;

    // deterministic speckle texture
    this.noise = new Float32Array(SW * SH);
    let s = 12345;
    for (let i = 0; i < this.noise.length; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      this.noise[i] = (s / 0x7fffffff);
    }
    // Pre-correlate the speckle so it has a realistic grain instead of 1-pixel
    // uncorrelated white noise: a small separable 3-tap blur (correlation length
    // ~2px) followed by a contrast stretch that restores the variance the blur
    // removed. Deterministic (operates on the seeded buffer above).
    this._correlateNoise();

    // --- scatterer + PSF image-formation scratch (COLE-style) -----------------
    // The B-mode is formed as tissue reflectivity (with sub-resolution scatterer
    // speckle) convolved with a depth/frequency-dependent separable PSF, then
    // display-processed (TGC, artifacts, log compression). These reusable buffers
    // hold the intermediate reflectivity field and the per-pixel context needed
    // for the post-passes, so nothing is allocated per frame.
    this._refl = new Float32Array(SW * SH);   // linear reflectivity (pre-PSF, then blurred in place)
    this._tmp = new Float32Array(SW * SH);    // scratch for the separable blur
    this._depth = new Float32Array(SW * SH);  // cm depth per pixel (0 outside fan)
    this._abin = new Float32Array(SW * SH);   // artifact beam position per pixel (fractional bin)
    this._kind = new Uint8Array(SW * SH);     // tissue kind per pixel (TISSUE.*)
    this._calcB = new Uint8Array(SW * SH);    // valve calcification per pixel (0, 1 calcified, 2 calcific-AS nodule; 3 the fossa ovalis membrane)
    this._scls = new Uint8Array(SW * SH);     // scatterer population per pixel (see render: setScat)
    this._w2 = new Float32Array(SW * SH);     // squared backscatter amplitude (the speckle's expected power)
    this._zimp = new Float32Array(SW * SH);   // acoustic impedance per pixel (MRayl), for specular echoes
    this._zsm = new Float32Array(SW * SH);    // its smoothed copy (interface orientation)
    this._ztmp = new Float32Array(SW * SH);
    this.specular = true;                     // angle-dependent interface (specular) reflection
    this._mask = new Uint8Array(SW * SH);     // 1 = inside sector, 0 = background
    this._dcol = new Float32Array(SW * SH * 3); // Doppler colour (kept crisp, composited after PSF)
    this._dalpha = new Float32Array(SW * SH);   // Doppler overlay alpha

    // acoustic-artifact fields marched in polar (angle x depth) space each frame.
    this._NA = 128;                           // artifact beam count across the sector
    this._NS = 96;                            // depth samples per beam
    this._shadowGain = new Float32Array(this._NA * this._NS); // distal attenuation (shadowing)
    this._nodShadow = new Float32Array(this._NA * this._NS);  // (its calcific-AS nodule part, before the lateral spread)
    this._valveEnd = new Int16Array(this._NA);                 // per beam: the last depth sample in valve tissue (-1: none)
    this._enhGain = new Float32Array(this._NA * this._NS);    // attenuation x TGC (incl. enhancement)
    this._lungDepth = new Float32Array(this._NA);            // pleural-line depth per beam (or 1e9)
    this._lungSlope = new Float32Array(this._NA);            // its d(ln depth)/d(angle): incidence
    this._lungTaper = new Float32Array(this._NA);            // fade toward the ends of the line
    this._lungGrain = new Float32Array(this._NA);            // coarse lateral granularity
    this._lungSpec = new Float32Array(this._NA);             // specular weight (incidence, neighbour-capped)
    this._lungAir = new Float32Array(this._NA);              // share of an air hit (fades where the lung ends)
    this._spk = new Float32Array(SW * SH);                   // fully developed speckle (post-PSF)
    this._sI = new Float32Array(SW * SH);                    // scatterer field, in-phase
    this._sQ = new Float32Array(SW * SH);                    // ... and quadrature
    this._frame = 0;

    // Precomputed normalised 1-D Gaussian PSF kernels indexed by integer radius
    // 0..RMAX. The blur picks a kernel per pixel from its depth/frequency, so no
    // exp() runs in the hot loop. r=0 is the identity (near-field crispness).
    // Echoyon: realism (0 to 1, see picture/profile.js). 0: the picture formed below, as
    // upstream draws it. Above 0: formed by picture/machine.js from the same sampled points.
    this._realism = 0;
    this._profile = MACHINE_1;
    this._machine = null;                                    // (made when it is first needed)
    this._sampled = null;                                    // the frame the arrays above were sampled in
    this._bufferScale = bufferScale;
    this.fossaEcho = FOSSA_GAIN * FOSSA_R;

    this._RMAX = 12;
    this._kern = [];
    for (let r = 0; r <= this._RMAX; r++) {
      const k = new Float32Array(2 * r + 1);
      const sig = Math.max(0.5, r * 0.62);
      let sum = 0;
      for (let t = -r; t <= r; t++) { const wv = Math.exp(-(t * t) / (2 * sig * sig)); k[t + r] = wv; sum += wv; }
      for (let t = 0; t < k.length; t++) k[t] /= sum;
      this._kern.push(k);
    }
    // sum of squared weights per kernel: the variance a unit-variance white
    // field keeps after convolution (to normalise the speckle envelope)
    this._kernPow = this._kern.map((k) => k.reduce((a, v) => a + v * v, 0));
  }

  /** How much the picture is like a machine's: 0 (the sharp picture) to 1. Throws InputError. */
  get realism() { return this._realism; }
  set realism(v) { this._realism = readRealism(v); if (this._machine) this._machine.use(this._profile, this._realism); }
  /** The numbers at realism 1: from pictureProfile() (picture/profile.js), or a profile's name. */
  get profile() { return this._profile; }
  set profile(p) {
    if (typeof p !== 'string' && (p === null || typeof p !== 'object')) throw new InputError('A picture profile is a name or what pictureProfile() gives');
    this._profile = typeof p === 'string' ? pictureProfile(p) : pictureProfile(p.name, Object.fromEntries(Object.entries(p).filter(([, v]) => typeof v === 'object')));
    this.realism = this._realism;
  }

  // The machine picture's own arrays, ready for a frame's sampling loop.
  _machineFor(G) {
    if (!this._machine) {
      const n = this.SW * this.SH, m = this._NA * this._NS;
      this._machine = new MachinePicture(this.SW, this.SH, this._bufferScale);
      this._machine.use(this._profile, this._realism);
      this._pathDb = new Float32Array(m); this._pastFluid = new Float32Array(m); this._capNear = new Float32Array(m);   // (what the march finds: attenuation less depth gain, cm since the last fluid, its limit of enhancement)
      this._machine.shift = null; this._shiftSize = 3 * n;
    }
    if (G.swing && !this._machine.shift) this._machine.shift = new Float32Array(this._shiftSize);
    return this._machine;
  }

  /**
   * Form the picture again from the points already sampled, with the realism, profile, gain or
   * focus now set: the heart is not looked at again. Only after a render() at a realism above
   * 0; returns false (and draws nothing) when there is nothing to form it from.
   */
  repaint() {
    if (!this._sampled || !(this._realism > 0)) return false;
    this._machine.form(this, this._sampled, this.img.data);
    if (this.doppler && this.colorOn) this._colourOver(this.img.data);
    this._paint(null, null, null);
    return true;
  }

  /** The points sampled for the frame just drawn, as plain data to be kept (about 0.8 MB at full
   *  size), or null. usePoints() takes them back, on any EchoView of the same size, depth and sector. */
  takePoints() {
    if (!this._sampled) return null;
    const M = this._machine, at = this._mask.reduce((n, v) => n + v, 0), refl = new Float32Array(at), kind = new Uint8Array(at), calc = new Uint8Array(at), point = new Uint8Array(at), askew = new Int8Array(at), shift = this._sampled.shifted ? new Float32Array(3 * at) : null;
    for (let q = 0, i = 0; q < this._mask.length; q++) {
      if (!this._mask[q]) continue;
      refl[i] = this._refl[q]; kind[i] = this._kind[q]; calc[i] = this._calcB[q]; point[i] = M.point[q]; askew[i] = M.askew[q];
      if (shift) for (let k = 0; k < 3; k++) shift[3 * i + k] = M.shift[3 * q + k];
      i++;
    }
    const march = Object.fromEntries(MARCH.map((k) => [k, this[k].slice()]));
    return { fan: this._fanKey, frame: structuredClone(this._sampled), stride: this._stride, fossa: this._fossaN, refl, kind, calc, point, askew, shift, march };
  }

  /** Take back points from takePoints() and form the picture from them, as repaint() does. */
  usePoints(P) {
    if (!P || P.fan !== this._fanKey) throw new InputError('These points were sampled at another size, depth or sector');
    const M = this._machine;
    if (P.shift && !M.shift) M.shift = new Float32Array(this._shiftSize);
    for (let q = 0, i = 0; q < this._mask.length; q++) {
      if (!this._mask[q]) continue;
      this._refl[q] = P.refl[i]; this._kind[q] = P.kind[i]; this._calcB[q] = P.calc[i]; M.point[q] = P.point[i]; M.askew[q] = P.askew[i];
      if (P.shift) for (let k = 0; k < 3; k++) M.shift[3 * q + k] = P.shift[3 * i + k];
      i++;
    }
    for (const k of MARCH) this[k].set(P.march[k]);
    this._sampled = P.frame; this._stride = P.stride; this._fossaN = P.fossa;
    this._impedance();
    return this.repaint();
  }

  // Lateral (across-beam) PSF radius in px for a given depth. Lateral resolution
  // is worse than axial (wider beam) and both degrade with depth (beam
  // divergence) and improve with frequency (freqScale = ref/freq, <1 = tighter).
  // Coefficients are scaled to the SW=336/SH=420 buffer so the PHYSICAL beam
  // width (mm) matches the prior validated image (gCNR/speckle unchanged); the
  // sharpness gain comes from the denser sampling, not a tighter point spread.
  // A focused beam is NARROWEST AT ITS FOCUS and diverges on both sides of it —
  // it does not simply widen with depth from the transducer face. Modelling the
  // focus properly is what makes "set your focus at the structure of interest"
  // a real, learnable skill here rather than a decorative control. The residual
  // `depth` term carries the aperture/attenuation penalty that still degrades the
  // far field even at focus.
  _focusCm() {
    return this.focusCm == null ? this.depthCm * 0.55 : this.focusCm;
  }

  // TWO-WAY beam. The round-trip point spread is the PRODUCT of the transmit and
  // receive beam patterns, and the two behave completely differently:
  //
  //  - Transmit is focused ONCE, at a depth the operator picks, so it is narrow
  //    at that focus and diverges either side of it.
  //  - Receive is DYNAMICALLY refocused as each echo returns, so it is in focus
  //    at every depth. Its width is set by the F-number, which the scanner holds
  //    constant by expanding the active aperture with depth — giving essentially
  //    depth-independent receive resolution until the physical aperture runs out,
  //    after which the F-number (and the beam) grows linearly with depth.
  //
  // Combining them as Gaussians (1/w² = 1/w_tx² + 1/w_rx²) means the round-trip
  // beam is never wider than the narrower of the two, so the in-focus receive
  // beam limits how badly the image degrades away from the transmit focus. That
  // is why real scanners stay usable off-focus, and it is the physics a
  // transmit-only model gets wrong: it over-punishes the near and far field.
  _latRadius(depth, freqScale, focus, pxPerCm) {
    // FWHM ~ lambda * F-number: ~2.2 mm at the focus for a 3 MHz adult phased
    // array, widening away from it (and beyond the fully open aperture)
    const wTx = 0.22 * (1 + 0.09 * Math.abs(depth - focus));   // focused once
    const wRx = depth <= RX_APERTURE_CM ? 0.2 : 0.2 * (depth / RX_APERTURE_CM);
    const fw = Math.sqrt(wTx * wRx) * freqScale;               // round trip (cm)
    return clamp(Math.round(fw / 2.355 / 0.62 * pxPerCm), 0, this._RMAX);
  }

  // Axial (along-beam) PSF radius in px: set by the pulse length, ~0.6-0.8 mm
  // FWHM, nearly independent of depth — so lateral is 2-3x worse than axial.
  _axRadius(depth, freqScale, pxPerCm) {
    const fw = (0.065 + depth * 0.002) * freqScale;
    return clamp(Math.round(fw / 2.355 / 0.62 * pxPerCm), 0, this._RMAX);
  }

  // Tissue-harmonic beam narrowing. Harmonic energy is generated in tissue in
  // proportion to the SQUARE of the local fundamental pressure, so it only forms
  // in the intense core of the beam: the effective harmonic beam is substantially
  // narrower than the fundamental one, and the effective pulse is shorter. The
  // lateral gain is the larger of the two, which is why harmonic imaging cleans up
  // side-lobe smear across a cavity so much more than it sharpens along the beam.
  // Returns [lateralFactor, axialFactor] applied on top of freqScale.
  _harmonicScale() {
    return this.harmonic ? [0.62, 0.80] : [1, 1];
  }

  // Separable [0.25,0.5,0.25] blur of the noise buffer (treated as SW x SH),
  // then a stretch about the 0.5 mean to restore speckle contrast. Run once.
  _correlateNoise() {
    const SW = this.SW, SH = this.SH;
    const n = this.noise, w = SW, h = SH;
    const tmp = new Float32Array(n.length);
    for (let y = 0; y < h; y++) {           // horizontal pass
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const a = n[row + (x > 0 ? x - 1 : x)];
        const b = n[row + x];
        const c = n[row + (x < w - 1 ? x + 1 : x)];
        tmp[row + x] = 0.25 * a + 0.5 * b + 0.25 * c;
      }
    }
    for (let x = 0; x < w; x++) {            // vertical pass + contrast restore
      for (let y = 0; y < h; y++) {
        const a = tmp[(y > 0 ? y - 1 : y) * w + x];
        const b = tmp[y * w + x];
        const c = tmp[(y < h - 1 ? y + 1 : y) * w + x];
        const blur = 0.25 * a + 0.5 * b + 0.25 * c;
        n[y * w + x] = clamp(0.5 + (blur - 0.5) * 2.66, 0, 1); // ~restore std
      }
    }
  }

  // beam direction in heart space for a given fan angle (theta from centre),
  // written into the reusable scratch array this._bd.
  beamDir(probe, theta) {
    const c = Math.cos(theta), s = Math.sin(theta);
    this._bd[0] = c * probe.dir[0] + s * probe.lat[0];
    this._bd[1] = c * probe.dir[1] + s * probe.lat[1];
    this._bd[2] = c * probe.dir[2] + s * probe.lat[2];
    return this._bd;
  }

  render(G, path, probe, shimmer) {
    const SW = this.SW, SH = this.SH;
    const data = this.img.data;
    const cx = SW * 0.5;
    const apexY = SH * 0.04;
    const pxPerCm = sectorPxPerCm(this.depthCm, this.sectorHalf, SW, SH);
    const half = this.sectorHalf;
    const P = probe.pos;
    let peakSpeed = 0, peakFlow = FLOW.NONE;
    // world point + line-of-sight velocity of the peak-flow sample this frame,
    // used to steer the spectral (PW) gate onto the actual jet.
    let pkx = 0, pky = 0, pkz = 0, pkLos = 0, pkTurb = false, hasPeak = false;
    // spectral gate first: the colour box is centred on it
    const dGate = this.doppler ? this._resolveGate(G, path, probe) : null;
    const cb = this._colorBox(dGate);
    const cT0 = cb.t0, cT1 = cb.t1, cD0 = cb.d0, cD1 = cb.d1, cNyq = cb.nyq;
    const colorOn = this.doppler && this.colorOn;
    const t0 = (typeof performance !== 'undefined' ? performance.now() : 0);
    const st = this._stride;
    const refl = this._refl, depthBuf = this._depth, abin = this._abin;
    const kindBuf = this._kind, maskBuf = this._mask, dcol = this._dcol, dalpha = this._dalpha;
    const NA = this._NA, halfInv = 1 / (2 * half);
    const elevOn = this.elevation !== false;
    // The stochastic slice-thickness estimate needs neighbouring samples to
    // average. When the sampler is coarsened on slow hardware each block carries a
    // SINGLE offset, so the reconstruction can no longer cancel and the effect
    // would read as blotching rather than partial-volume softening. Scale the
    // slab back with the stride: honest about what the sampling can support.
    const elevAmp = 1 / st;
    // hoist the plane normal out of the loop: repeated element reads off a plain
    // array are measurably slower than locals at this call frequency
    const eN = probe.normal, enx = eN[0], eny = eN[1], enz = eN[2];
    // Material (reference, end-diastolic) coordinates for the scatterer field:
    // undo the apex-anchored longitudinal shortening and the radial contraction
    // of the ventricles, and the annular descent of the atria, so each piece of
    // tissue keeps its own scatterers through the cycle. Blood scatterers are
    // re-drawn every frame (flowing red cells decorrelate).
    const sI = this._sI, sQ = this._sQ;
    const Av = G.A, apxY = Av.axial.apexY, lsyInv = 1 / Av.axial.lsy;
    const baseY = Av.lv.M[1], dMy = Av.lv.M[1] - LM.M[1];
    const rS = 2 / (1 + Av.lv.sS);
    const bloodSalt = ((++this._frame) * 0x9e3779b1) ^ this.seed;
    const heartSalt = 0x9b05688c ^ this.seed, stillSalt = 0x1b873593 ^ this.seed;
    const mach = this._realism > 0 ? this._machineFor(G) : null;
    this._sampled = null;
    const wallY = Av.lv.M[1], wallLong = Math.max(1, wallY - Av.lv.apexY + 0.5), wallShape = (3 / wallLong) ** 2;   // (the ventricles' outer form, for the normal of their walls)
    let anyCalc = false;       // (a calcified valve was sampled: the march checks valves in the plane)
    // Store the sampled scatterer/context of the st x st block anchored at (i,j)
    // into the reflectivity + context buffers. The B-mode grey is NOT formed here:
    // reflectivity is first PSF-convolved, then display-processed (TGC, artifacts,
    // log compression) and finally composited with the crisp Doppler overlay.
    // (the fan runs 2 % past the displayed depth: SH x 0.94 px when the depth fills
    // 92 % of the height, proportionally less when a wide sector is fitted to the width)
    const rMax = this.depthCm * pxPerCm * (0.94 / 0.92);
    // The sector mask, depth, beam angle and artefact-beam index of every pixel
    // depend only on the depth, the sector width and the buffer: tabulated once
    // per geometry (no per-pixel trigonometry in the sampling loop), and copied
    // into the per-frame buffers here. Outside the fan nothing else is written.
    const F = this._fanGeometry(cx, apexY, pxPerCm, half, rMax);
    const fMask = F.mask, fDepth = F.depth, fTheta = F.theta;
    const calcBuf = this._calcB;
    maskBuf.set(fMask); depthBuf.set(fDepth); abin.set(F.abin);
    refl.fill(0); kindBuf.fill(TISSUE.OUTSIDE); dalpha.fill(0); calcBuf.fill(0);
    // The in-plane position of a pixel is linear in its buffer coordinates
    // (depth x cos(theta) is the row offset, depth x sin(theta) the column offset):
    // world = P + (y - apexY) x dir / pxPerCm + (x - cx) x lat / pxPerCm.
    const pd = probe.dir, pl = probe.lat;
    const rdx = pd[0] / pxPerCm, rdy = pd[1] / pxPerCm, rdz = pd[2] / pxPerCm;
    const cdx = pl[0] / pxPerCm, cdy = pl[1] / pxPerCm, cdz = pl[2] / pxPerCm;
    const bd = this._bd;
    const tS0 = (typeof performance !== 'undefined' ? performance.now() : 0);

    // --- scatterers (review 13) ---
    // Three populations:
    //  - blood (cardiac and venous): re-drawn every frame (flowing red cells
    //    decorrelate), a nearest-cell white field;
    //  - the heart and what moves with it (myocardium, valves, the pericardial
    //    layers, epicardial fat, the walls of the great-artery roots and the atrial
    //    septum): the smooth field at the tissue's MATERIAL coordinates (the
    //    cardiac map), so its speckle is carried by the moving walls;
    //  - everything else (chest wall, mediastinum, lung, liver and the abdominal
    //    tissue, the descending aorta and the arch): stationary, the smooth field at
    //    the point's position relative to the probe as the operator holds it, i.e.
    //    world coordinates less the view's automatic landmark track. Its speckle is
    //    a fixed pattern while the probe is held still (computed once and cached)
    //    and moves with the anatomy when the probe is moved.
    // The lattice is aligned with the scan plane, and the scatterer is read at the
    // IN-PLANE point, not at the elevation-dithered classification sample: a
    // screen-fixed dither would re-draw moving tissue's speckle at every pixel step.
    const vwT = ALL_VIEWS[this.viewName];
    const trk = vwT && vwT.track && G.A ? vwT.track(G.A) : null;
    const tox = trk ? trk[0] : 0, toy = trk ? trk[1] : 0, toz = trk ? trk[2] : 0;
    // (the in-plane cell is at most one pixel: where the pixels are finer than
    // SCAT_CELL_CM, a shallow TEE sector, a coarser lattice would set the speckle
    // grain instead of the PSF)
    const cellCm = Math.min(SCAT_CELL_CM, 1 / pxPerCm);
    const iC = 1 / cellCm, iE = 1 / SCAT_CELL_EL_CM;
    const lux = pl[0] * iC, luy = pl[1] * iC, luz = pl[2] * iC;     // lattice axes: across the beam,
    const lvx = pd[0] * iC, lvy = pd[1] * iC, lvz = pd[2] * iC;     // along it,
    const lex = enx * iE, ley = eny * iE, lez = enz * iE;           // and across the plane
    const r6 = (v) => Math.round(v * 1e6);
    const statKey = [this.seed, this._fanKey, r6(P[0] - tox), r6(P[1] - toy), r6(P[2] - toz), r6(pd[0]), r6(pd[1]), r6(pd[2]), r6(pl[0]), r6(pl[1]), r6(pl[2])].join('|');
    if (!this._statI) { this._statI = new Float32Array(SW * SH); this._statQ = new Float32Array(SW * SH); this._statOk = new Uint8Array(SW * SH); }
    if (this._statKey !== statKey) { this._statOk.fill(0); this._statKey = statKey; }
    const statI = this._statI, statQ = this._statQ, statOk = this._statOk;
    const avY = Av.valves.aortic.c[1];
    // the scatterer population of a sample of kind k at (x, y, z): 0 blood, 1 heart, 2 stationary
    const scatClass = (k, x, y, z) => {
      const c = SCAT_CLASS[k];
      if (c !== 3) return c;
      // (the liver capsule and gastric wall below the diaphragm are not the heart's,
      // nor the walls of the descending aorta, the arch and its branches)
      if (diaphragmBelow(x, y, z) > 0.1) return 2;
      if (k === TISSUE.VWALL && (y > avY + 3.5 || lumenDist(x, y, z, Av, 'DESC') < 0.6)) return 2;
      return 1;
    };
    // The scatterer of pixel q at its in-plane position (x, y, z), weighted by the
    // sample's backscatter amplitude e (each scatterer's echo is as strong as the
    // tissue that holds it, so blood beside a wall adds almost nothing to the wall's
    // speckle); (sx, sy, sz): the swinging heart's displacement at the block's
    // sample. scls records the population for the speckle normalisation in
    // _psfBlur: 0 blood, 1 ventricular (the map scales the lattice), 2 stationary,
    // 3 the rest of the heart.
    const scls = this._scls;
    // (blood, re-drawn every frame, is read at the elevation-dithered sample, eo
    // across the plane, as before: its cells are then independent between
    // neighbouring pixels even where a pixel is smaller than a cell, as the white-
    // field speckle normalisation assumes)
    const setScat = (q, c, x, y, z, sx, sy, sz, e, eo) => {
      if (c === 0) {
        const ix = Math.floor((x + enx * eo) * SCAT_CELL), iy = Math.floor((y + eny * eo) * SCAT_CELL), iz = Math.floor((z + enz * eo) * SCAT_CELL);
        sI[q] = e * scatGauss(ix, iy, iz, bloodSalt); sQ[q] = e * scatGauss(ix, iy, iz, bloodSalt ^ 0x5bd1e995);
        scls[q] = 0;
      } else if (c === 1) {
        let mx = x + sx, my = y + sy, mz = z + sz;
        if (my < baseY + 0.3) { my = apxY + (my - apxY) * lsyInv; mx *= rS; mz *= rS; scls[q] = 1; }
        else { my -= dMy; scls[q] = 3; }
        // (the seed is arbitrary, like every speckle seed: it picks one realisation.
        // Image measures of thin structures read through the speckle are noisy, the
        // MS AML body / tip thickness ratio on the image above all: 0.54-0.76 over
        // the blood seeds on review 13's build, 0.58-0.89 over heart seeds here, with
        // the same mean cross-profile)
        sI[q] = e * scatSmooth(mx * lux + my * luy + mz * luz, mx * lvx + my * lvy + mz * lvz, mx * lex + my * ley + mz * lez, heartSalt);
        sQ[q] = e * SCAT_Q[0];
      } else {
        if (!statOk[q]) {
          const mx = x - tox, my = y - toy, mz = z - toz;
          statI[q] = scatSmooth(mx * lux + my * luy + mz * luz, mx * lvx + my * lvy + mz * lvz, mx * lex + my * ley + mz * lez, stillSalt);
          statQ[q] = SCAT_Q[0]; statOk[q] = 1;
        }
        sI[q] = e * statI[q]; sQ[q] = e * statQ[q];
        scls[q] = 2;
      }
    };
    // the lattice displacement (in cells: across, along and through the plane) of one
    // pixel step across (dx) and down (dy) the image: the same for every population
    // but the ventricles, whose map stretches the lattice
    {
      const p0 = 1 / (pxPerCm * cellCm);
      const lat = (vx, vy, vz) => [(vx * pl[0] + vy * pl[1] + vz * pl[2]) * p0, (vx * pd[0] + vy * pd[1] + vz * pd[2]) * p0,
        (vx * enx + vy * eny + vz * enz) * p0 * cellCm / SCAT_CELL_EL_CM];
      this._scatStep = {
        flat: { dx: [p0, 0, 0], dy: [0, p0, 0] },
        vent: { dx: lat(rS * pl[0], lsyInv * pl[1], rS * pl[2]), dy: lat(rS * pd[0], lsyInv * pd[1], rS * pd[2]) },
      };
    }

    // bj/bi are SAMPLING-BLOCK indices, carried incrementally so the elevation
    // dither can be looked up without a per-sample division in the hot loop.
    for (let j = 0, bj = 0; j < SH; j += st, bj++) {
      for (let i = 0, bi = 0; i < SW; i += st, bi++) {
        // sample at the block anchor, or (coarse sampling, block straddling the
        // fan border) at its first pixel inside the fan
        let sx = i, sy = j;
        if (!fMask[j * SW + i]) {
          if (st === 1) continue;
          let found = false;
          for (let bj2 = j; bj2 < j + st && bj2 < SH && !found; bj2++) {
            for (let bi2 = i; bi2 < i + st && bi2 < SW; bi2++) if (fMask[bj2 * SW + bi2]) { sx = bi2; sy = bj2; found = true; break; }
          }
          if (!found) continue;
        }
        const sIdx = sy * SW + sx;
        const dx = sx - cx;
        const dy = sy - apexY;
        const theta = fTheta[sIdx];
        const depth = fDepth[sIdx]; // cm along the beam
        const rInv = 1 / (depth * pxPerCm);
        bd[0] = (dy * pd[0] + dx * pl[0]) * rInv;
        bd[1] = (dy * pd[1] + dx * pl[1]) * rInv;
        bd[2] = (dy * pd[2] + dx * pl[2]) * rInv;
        let wx = P[0] + dy * rdx + dx * cdx;
        let wy = P[1] + dy * rdy + dx * cdy;
        let wz = P[2] + dy * rdz + dx * cdz;

        // --- elevational slice thickness (partial-volume averaging) ------------
        // A scan plane is not a mathematical surface: the beam has a finite
        // thickness OUT of plane, set by a fixed acoustic lens, so each pixel
        // reports the average over a slab, not a point. That is why real echo
        // shows structures fading in and out at plane edges and why thin
        // structures look softer than a geometric cut would suggest. The slab is
        // thinnest at the ELEVATION FOCUS — which, unlike the transmit focus, is
        // fixed by the lens and cannot be steered; that is a genuine constraint
        // operators work around by angling the probe, not a control they have.
        // Sampling is stochastic: each pixel takes ONE sample at a dithered
        // offset across the slab, and the PSF convolution downstream averages
        // neighbours that sampled different offsets — a Monte-Carlo estimate of
        // the partial-volume average at essentially no extra sampling cost.
        let eOff = 0;
        if (elevOn) {
          const hw = (this.elevMin + Math.abs(depth - this.elevFocus) * this.elevDiv) * elevAmp;
          // indexed by SAMPLING BLOCK, not pixel, so the pattern survives striding
          const off = hw * ELEV_DITHER[((bj & 1) << 1) | (bi & 1)];
          wx += enx * off; wy += eny * off; wz += enz * off;
          eOff = off;
        }

        let t = classify(wx, wy, wz, G, path);
        // Coarse sampling (stride 2-3, slow hardware) takes ONE sample per block,
        // so a semilunar-valve structure thinner than the block (~1 mm: a shut
        // cusp's coaptation seam, a thin cusp lying along the beam) can fall
        // between samples and vanish — one arm of the closed aortic 'Y', a gap in
        // a cusp. Where the block's sample is blood within reach of the aortic or
        // pulmonary valve, also test the block's diagonal pixels for valve tissue
        // (any 1-px line through the block, vertical or horizontal, crosses one)
        // and keep what is found there: what full-resolution sampling would show.
        if (st > 1 && (t.tissue === TISSUE.AORTA || t.tissue === TISSUE.LV || t.tissue === TISSUE.RV)) {
          const va = Av.valves.aortic.c, vp = Av.valves.pulmonic.c;
          const da = (wx - va[0]) ** 2 + (wy - va[1]) ** 2 + (wz - va[2]) ** 2;
          const dp = (wx - vp[0]) ** 2 + (wy - vp[1]) ** 2 + (wz - vp[2]) ** 2;
          if (da < THIN_GUARD_R2 || dp < THIN_GUARD_R2) {
            for (let q = 1; q < st; q++) {
              if (sx + q >= SW || sy + q >= SH || !fMask[(sy + q) * SW + sx + q]) continue;
              const ddx = sx + q - cx, ddy = sy + q - apexY;
              const v2 = valveAt(P[0] + ddy * rdx + ddx * cdx + enx * eOff, P[1] + ddy * rdy + ddx * cdy + eny * eOff,
                P[2] + ddy * rdz + ddx * cdz + enz * eOff, G, path);
              if (v2) { t = v2; break; }
            }
          }
        }
        const tissue = t.echo; // capture before velocityAt reuses singletons
        const kind = t.tissue;
        // (calcB also flags the fossa ovalis membrane, 3: see FOSSA_ECHO)
        const tCalc = kind === TISSUE.VALVE ? (t.calc | 0) : kind === TISSUE.VWALL && tissue < FOSSA_ECHO ? 3 : 0;
        if (tCalc && tCalc < 3) anyCalc = true;

        // the scatterer population of this sample (blood / heart / stationary), and
        // (a swinging heart carries its scatterers) classify's displacement of the
        // heart drawn here
        const isBloodK = kind === TISSUE.LV || kind === TISSUE.RV || kind === TISSUE.LA ||
                         kind === TISSUE.RA || kind === TISSUE.AORTA;
        const wx0 = wx - enx * eOff, wy0 = wy - eny * eOff, wz0 = wz - enz * eOff;   // (in the plane)
        const sCls = scatClass(kind, wx0, wy0, wz0);
        const swx = G.swing ? SWING_LAST.dx : 0, swy = G.swing ? SWING_LAST.dy : 0, swz = G.swing ? SWING_LAST.dz : 0;

        // --- B-mode grey from echogenicity, speckle & depth gain ---
        // Correlated speckle sampled at a depth-dependent scale so the grain
        // coarsens slightly in the far field (deeper = larger speckle cells).
        const sc = 1 + depth * 0.06;
        // Depth-dependent offset (deterministic) so successive far-field bands
        // sample DIFFERENT regions of the noise buffer instead of magnifying and
        // repeating one enlarged top-left patch. The offsets wrap independently
        // in x and y so the grain spans the whole SW*SH buffer at every depth.
        const dOff = (depth * 11.0) | 0;
        const si = (((i / sc) | 0) + dOff) % SW;
        const sj = (((j / sc) | 0) + dOff * 3) % SH;
        // (screen-fixed: the body wall lies under the transducer and does not move)
        const n = this.noise[(sj * SW + si) % this.noise.length];
        const nn = this.noise[(sj * SW + ((si + 37) % SW)) % this.noise.length];
        // Mean backscatter AMPLITUDE of the sampled tissue (see DB). No speckle
        // here: fully developed speckle multiplies the field AFTER the PSF, as
        // the interference of sub-resolution scatterers does on a real scanner.
        const calc = tCalc >= 1;
        let e, askew = 0;
        if (kind === TISSUE.MYO) {
          e = AMP.myo * Math.pow(10, 0.6 * (tissue - 0.55)); // papillaries/crista a touch brighter
          // Fibre anisotropy: ventricular myofibres run circumferentially, and
          // backscatter is strongest when the beam crosses them at right angles
          // (along the wall normal) — so in PSAX the anterior and inferior
          // segments read brighter than the septal and lateral ones. Kept to
          // ~2 dB: any more and the PLAX posterior wall (beam along its normal)
          // outshines the septum and merges with the pericardial line beneath it.
          if (mach) {
            // (the angle between the beam and the wall's own normal, that of an ellipsoid round
            // the ventricles; what it costs in brightness is up to picture/machine.js)
            if (wy < baseY + 0.3) {
              const ny = Math.min(0, wy - wallY) * wallShape, c = bd[0] * wx + bd[1] * ny + bd[2] * wz;
              askew = 1 - c * c / (wx * wx + ny * ny + wz * wz + 1e-6);
            }
          } else if (wy < baseY + 0.3) {
            const rr = Math.hypot(wx, wz);
            if (rr > 0.5) {
              const c = (bd[0] * wx + bd[2] * wz) / rr;
              e *= Math.sqrt(0.6 + 0.4 * c * c);
            }
          }
          // effusion: the visceral pericardium (epicardium) is a thin bright line
          // on the myocardium where the fluid begins one short step further along
          // the beam — drawn on the wall side so the fluid itself stays black
          if (hasEffusion(path) && classify(wx + 0.08 * bd[0], wy + 0.08 * bd[1], wz + 0.08 * bd[2], G, path).tissue === TISSUE.PERICARDIUM) e = AMP.peri * 3;
          // chronic infarct: the thinned akinetic segment is fibrous scar, up to
          // ~6 dB brighter than the viable myocardium round it
          else if (path.dials && G.A.lv.rwma && lumenDist(wx, wy, wz, G.A, 'LV_EPI') < 0.05) {
            rwmaBlend(wx, wy, wz, G.A);
            const g = G.A.lv.rwma.scarNow;
            if (g > 0.05) e *= 1 + Math.min(1, g);
          }
          else if (path.rwma && G.A.lv.rwma && G.A.lv.rwma.chronic && lumenDist(wx, wy, wz, G.A, 'LV_EPI') < 0.05) {
            const g = rwmaBlend(wx, wy, wz, G.A) / Math.max(0.01, G.A.lv.rwma.sev);
            if (g > 0.05) e *= 1 + Math.min(1, g);
          }
        }
        else if (kind === TISSUE.VALVE) e = calc ? AMP.calc * (t.calc === 2 ? CALC_NODULE_GAIN : 1) : AMP.valve * (tissue >= 1 ? SCLEROTIC_GAIN : 1);
        else if (kind === TISSUE.LV || kind === TISSUE.RV ||
                 kind === TISSUE.LA || kind === TISSUE.RA ||
                 kind === TISSUE.AORTA) {
          e = AMP.blood;
          // rheumatic MS: spontaneous echo contrast ('smoke') in the stagnant LA and
          // its appendage — faint swirling clouds of aggregated red cells, slowly
          // rotating through the cycle (the blood speckle still re-draws each frame)
          if (kind === TISSUE.LA && path.mitralStenosis && path.grade !== 'mild') e *= secSmoke(wx, wy, wz, G);
        }
        else if (kind === TISSUE.PERICARDIUM) {
          // effusion: a transudate is anechoic, as dark as the blood pool or darker
          // (no cells to scatter), so it reads as a black band between two bright
          // pericardial layers
          e = AMP.blood * 0.7;
        }
        else if (depth < this.nearFieldCm && (kind === TISSUE.OUTSIDE || kind === TISSUE.LUNG || kind === TISSUE.LIVER)) {
          // body wall under the transducer: skin (bright), subcutaneous fat
          // (dark, fine septa), then muscle with bright fascial planes — bands at
          // constant depth, so they curve with the sector as on a real scanner
          // (subcostally the abdominal wall lies over the liver)
          e = legacyAmp(chestWall(depth / this.nearFieldCm, n, nn));
          askew = -1;
        }
        else if (kind === TISSUE.PERI_LINE) e = AMP.peri * Math.pow(10, 0.5 * (tissue - 0.3)); // pericardium / Glisson
        else if (kind === TISSUE.LIVER) e = AMP.liver;
        else if (kind === TISSUE.FAT) e = AMP.fat;
        else if (kind === TISSUE.VWALL) e = tCalc === 3 ? AMP.fossa : AMP.vwall;
        else if (kind === TISSUE.VEIN) e = AMP.vein;
        else if (kind === TISSUE.LUNG) e = AMP.lung;
        else {
          // mediastinal / thoracic soft tissue: fat and loose connective tissue,
          // moderately echogenic, never fluid-dark. All of it in a TEE sector (the
          // mediastinum around the oesophagus: mediTee), and directly under a transthoracic
          // window (anterior mediastinal fat, the arch's concavity from the notch,
          // the abdominal wall over the liver), easing deeper to the darker
          // soft-tissue background beside and behind the heart. Below the diaphragm
          // (subcostal windows) it is abdominal wall / retroperitoneal tissue, and
          // from the notch the superior mediastinum round the arch, and through the
          // liver window the posterior mediastinum behind the heart: medi throughout.
          // Through a TEE sector, the left hemidiaphragm and the soft tissue below
          // it (gastric fundus wall, spleen) read as solid muscle / abdominal
          // viscera, as echogenic as muscle, not as mediastinal fat: the 90 deg ME
          // sector reaches them beyond the LV inferolateral wall and apex. So does
          // the band TEE_DIAPH_BAND cm above the dome sheet behind and below the
          // heart, where the muscular posterior slope of the hemidiaphragm and its
          // crura rise behind the inferior pericardium: the far field beyond the
          // heart is solid tissue all the way down, never a fluid-dark gap.
          const db = diaphragmBelow(wx, wy, wz);
          if (this.nearFieldCm < 0.5 && db > -TEE_DIAPH_BAND) e = AMP.myo;
          else if (this.nearFieldCm < 0.5) e = AMP.mediTee;
          else if (MEDI_VIEWS[this.viewName] || db > 0.5) e = AMP.medi;
          else {
            const u = clamp((depth - this.nearFieldCm - 2.5) / 2.5, 0, 1);
            e = AMP.medi + (AMP.soft - AMP.medi) * u;
          }
        }

        if (mach && kind === TISSUE.VALVE && tissue < 0.7) askew = 1;    // (a chorda: see picture/machine.js)
        // reflectivity `e` is the scatterer field; TGC / artifacts / log
        // compression are applied AFTER the PSF convolution (see _psfBlur +
        // composite pass below). Only capture the crisp Doppler overlay here.
        let dR = 0, dG = 0, dB = 0, dA = 0;

        // --- colour Doppler overlay ---
        if (colorOn && depth >= cD0 && depth <= cD1 && theta >= cT0 && theta <= cT1) {
          // (in a blood pool, only the flows that belong to it: FLOW_POOLS)
          // The velocity is read at the slab's centre (in the plane), not at this
          // pixel's dithered elevation offset: the colour is written crisp, with no
          // PSF pass to average neighbours that sampled different offsets, so where
          // a flow's edge grazes the plane (the ASD column's skirt in the subcostal
          // 4-chamber) the 2 x 2 dither showed as a grid of dots.
          // (swinging heart: the flow moves with the heart, by the displacement
          // classify() gave this pixel's sample; velocityAt applies it itself only
          // when it is asked at that very sample, which the slab centre is not)
          const swq = G.swing && eOff !== 0 && SWING_LAST.x === wx && SWING_LAST.y === wy && SWING_LAST.z === wz;
          const vel = velocityAt(wx - enx * eOff + (swq ? SWING_LAST.dx : 0), wy - eny * eOff + (swq ? SWING_LAST.dy : 0), wz - enz * eOff + (swq ? SWING_LAST.dz : 0), G, path, isBloodK ? POOL_FLOWS[kind] : 0);
          if (vel && vel.speed > 0.05) {
            // line-of-sight velocity: beamDir points away from probe
            let los = vel.vx * bd[0] + vel.vy * bd[1] + vel.vz * bd[2];
            const alos = Math.abs(los);
            // Steer the spectral gate to the TRUE peak-SPEED sample anywhere along
            // the beam — tracked independently of the wall filter / line-of-sight
            // projection so a jet running across the beam (small los, large speed,
            // e.g. severe MR) still fixes the gate on its real core, not on the
            // peak line-of-sight sample (which under-reads the true jet velocity).
            if (vel.speed > peakSpeed) {
              peakSpeed = vel.speed;
              peakFlow = vel.flow;
              pkx = wx; pky = wy; pkz = wz;
              pkLos = los; pkTurb = vel.turbulent; hasPeak = true;
            }
            // One PRF for the whole colour box (set by its deepest line), so one
            // Nyquist limit; the wall filter scales with it.
            const nyqEff = cNyq;
            const wf = WALL_FILTER * nyqEff / Math.max(this.nyquist, 1e-3);
            if (alos > wf) {           // wall filter: suppress near-zero flow
              // Colour writes only over a genuine blood pool (LV/RV/LA/RA/AORTA)
              // AND where the pre-gain echo is truly anechoic, so the low-
              // echogenicity speckle tail of myocardium never takes colour.
              const isBlood = kind === TISSUE.LV || kind === TISSUE.RV ||
                              kind === TISSUE.LA || kind === TISSUE.RA ||
                              kind === TISSUE.AORTA;
              if (isBlood && e < 0.01) {
                // Turbulent flow holds a random spread of velocities in every
                // resolution cell, so its colour is a random mosaic: a per-cell
                // random velocity (hashed from ~1.5 mm cells, re-drawn each frame
                // like the blood scatterers) whose spread grows with the jet speed.
                // Laminar flow keeps clean colour (and a clean reversal if it aliases).
                // The spread grows with the cell's velocity variance; a high-
                // variance (mosaic) core keeps the flow's direction hue in most
                // cells (the mean of a broad spectrum still leans the jet's way),
                // so a jet toward the probe stays red-yellow and one away blue-cyan.
                let jitter = 0, vr = vel.variance || 0;
                if (vr > 0.02) {
                  const jc = 6.5, cx0 = Math.floor(wx * jc), cy0 = Math.floor(wy * jc), cz0 = Math.floor(wz * jc);
                  jitter = scatGauss(cx0, cy0, cz0, bloodSalt ^ 0x2545f491) * nyqEff * vr * Math.min(1.1, 0.35 + alos / (3 * nyqEff));
                  // per-cell variance estimate: noisy, as a scanner's is
                  vr = clamp(vr * (0.75 + 0.5 * hash01(cx0 * 73856093 ^ cy0 * 19349663, cz0 ^ bloodSalt)), 0, 1);
                } else {
                  // Laminar flow is not a perfectly flat fill either: each ~2 mm colour
                  // cell holds an autocorrelation ESTIMATE of the mean velocity from a
                  // few pulses, re-drawn every frame. After the scanner's spatial
                  // filtering a laminar estimate scatters by only a few per cent of
                  // the Nyquist limit: a part set by the ensemble length and the
                  // signal-to-noise ratio (LAMINAR_FLOOR, a fraction of the Nyquist
                  // limit) and a part that grows with the spectral width, i.e. with
                  // the velocity (LAMINAR_MOTTLE). So a laminar stream that exceeds
                  // the limit aliases as ONE coherent island bounded by a smooth
                  // isovelocity contour (bright yellow straight to bright cyan), not
                  // as a mosaic: a mosaic is the variance branch above (turbulence).
                  // (The noise is a smooth field over ~2 mm cells, interpolated, so it
                  // shows no square tiles, and it is read at the in-plane point: the
                  // elevation dither would checkerboard it.)
                  const dv = clamp(scatSmooth(wx0 * 5, wy0 * 5, wz0 * 5, bloodSalt ^ 0x51ed270b), -2, 2) * (LAMINAR_MOTTLE * alos + LAMINAR_FLOOR * nyqEff);
                  // (the estimate keeps the flow's sign: noise does not flip a cell,
                  // nor does it wrap a cell that the flow itself does not alias)
                  const lim = alos < 0.97 * nyqEff ? 0.97 * nyqEff : 1e9;
                  los = los < 0 ? Math.max(-lim, Math.min(-0.5 * wf, los + dv)) : Math.min(lim, Math.max(0.5 * wf, los + dv));
                }
                const col = dopplerColor(los, nyqEff, vr, jitter);
                // colour REPLACES the grey wherever flow is detected (write priority)
                dA = 0.92;
                dR = col[0]; dG = col[1]; dB = col[2];
              }
            }
          }
        }

        if (st === 1) {
          refl[sIdx] = e; kindBuf[sIdx] = kind; calcBuf[sIdx] = tCalc; dalpha[sIdx] = dA;
          if (dA > 0) { const c3 = sIdx * 3; dcol[c3] = dR; dcol[c3 + 1] = dG; dcol[c3 + 2] = dB; }
          if (mach) this._keepPoint(mach, sIdx, sCls, wy0 + swy < baseY + 0.3, askew, swx, swy, swz, G.swing);
          else setScat(sIdx, sCls, wx0, wy0, wz0, swx, swy, swz, e, eOff);
        } else {
          // coarse sampling: the tissue label / reflectivity / colour are shared by
          // the block (the sector mask, depth and beam index stay per pixel, so the
          // fan keeps a smooth curved border and the TGC / PSF do not step block by
          // block), but every pixel draws its OWN scatterers at its own position.
          // A block-constant scatterer field would read as blotchy 3 px speckle and,
          // being spatially correlated, would leave the speckle envelope several dB
          // too bright after the PSF (whose normalisation assumes an uncorrelated field).
          for (let bj2 = j; bj2 < j + st && bj2 < SH; bj2++) {
            for (let bi2 = i; bi2 < i + st && bi2 < SW; bi2++) {
              const q = bj2 * SW + bi2;
              if (!fMask[q]) continue;
              refl[q] = e; kindBuf[q] = kind; calcBuf[q] = tCalc; dalpha[q] = dA;
              if (dA > 0) { const c3 = q * 3; dcol[c3] = dR; dcol[c3 + 1] = dG; dcol[c3 + 2] = dB; }
              const pdx = bi2 - cx, pdy = bj2 - apexY;
              if (mach) this._keepPoint(mach, q, sCls, P[1] + pdy * rdy + pdx * cdy + swy < baseY + 0.3, askew, swx, swy, swz, G.swing);
              else setScat(q, sCls, P[0] + pdy * rdx + pdx * cdx, P[1] + pdy * rdy + pdx * cdy, P[2] + pdy * rdz + pdx * cdz, swx, swy, swz, e, eOff);
            }
          }
        }
      }
    }

    // A stenotic jet seen in the plane is read the way a CW sweep reads it: at its
    // vena contracta, i.e. the modelled peak (the 2-D sample rarely lands on the
    // core). The frame value follows the flow envelope; `cw` is the cycle peak.
    let cwPeak = 0;
    if (hasPeak) {
      const cw = stenosisCw(peakFlow, G.hemo, path);
      cwPeak = cw.peak;
      if (cwPeak > 0 && cwPeak * cw.env > peakSpeed) peakSpeed = cwPeak * cw.env;
    }
    // record the steered spectral gate for _spectral() (null => fall back to centre)
    this._peakGate = hasPeak ? {
      cw: cwPeak,                     // modelled cycle-peak jet speed for a stenosis seen in this plane (else 0)
      x: pkx, y: pky, z: pkz, los: pkLos, turbulent: pkTurb,
      speed: peakSpeed,               // true jet-core peak SPEED this frame (== metrics.peakVel)
      jet: pkTurb || peakSpeed > 1.8 || cwPeak > 0, // genuine jet: turbulent core, or clearly above inflow velocities
    } : null;

    this._anyCalc = anyCalc;
    // --- image formation: acoustic artifacts, PSF convolution, composite -------
    // (per-stage wall time, for the Auto sampler and metrics.stageMs)
    const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);
    const tS1 = now();
    // the fossa ovalis membrane's normal in the image plane (lateral, axial): its
    // interface echo takes the incidence from the anatomy, not from the pixel
    // staircase of a 1-2 px membrane, whose local gradient is noise
    const iasN = G.A && G.A.ias ? G.A.ias.n : null;
    this._fossaN = iasN ? [iasN[0] * pl[0] + iasN[1] * pl[1] + iasN[2] * pl[2], iasN[0] * pd[0] + iasN[1] * pd[1] + iasN[2] * pd[2]] : null;
    if (mach) this._impedance();
    else if (this.specular) this._specular(cx, apexY);  // interface echoes: impedance steps facing the beam
    const tS2 = now();
    this._marchArtifacts(G, path, probe, half);   // shadowing / enhancement (polar)
    const tS3 = now();
    if (mach) {
      // everything the machine picture needs to know of this frame, as plain numbers
      this._sampled = {
        pos: [P[0], P[1], P[2]], dir: [pd[0], pd[1], pd[2]], lat: [pl[0], pl[1], pl[2]], normal: [enx, eny, enz], track: [tox, toy, toz], half, pxPerCm, cx, apexPx: apexY,
        seed: this.seed | 0, frameSalt: bloodSalt >>> 0, phase: G.phase || 0, shifted: !!G.swing, apexY: apxY, baseY, baseDrop: dMy, stretchAlong: lsyInv, stretchAcross: rS,
      };
      mach.form(this, this._sampled, data);
    } else this._psfBlur();                        // depth/frequency separable PSF
    const tS4 = now();
    if (!mach) this._composite(data, cx, apexY, pxPerCm, half); // TGC + artifacts + log-compress + Doppler + gCNR
    else if (colorOn) this._colourOver(data);
    const tS5 = now();

    const geo = this._paint(G, path, probe);
    if (this.doppler && !this.neutralDoppler) this._computeMetrics(G, path, peakSpeed, peakFlow);   // (they name the lesion)
    const tS6 = now();
    if (this.doppler) this._spectral(G, path, probe);

    // Budget the whole image pipeline, including artifacts, PSF, compositing,
    // labels and metrics. Sampling alone understated latency substantially.
    const tNow = performance.now();
    const ms = tNow - t0;
    const r1 = (v) => Math.round(v * 10) / 10;
    this.metrics.stageMs = {
      sample: r1(tS1 - tS0), specular: r1(tS2 - tS1), march: r1(tS3 - tS2), psf: r1(tS4 - tS3),
      composite: r1(tS5 - tS4), overlays: r1(tS6 - tS5), spectral: r1(tNow - tS6), total: r1(ms), stride: st,
    };
    if (this._lastFrameT) {
      const iv = tNow - this._lastFrameT;
      if (iv > 0 && iv < 1000) this._emaFrameMs = this._emaFrameMs
        ? this._emaFrameMs * 0.9 + iv * 0.1 : iv;
    }
    this._lastFrameT = tNow;
    this.metrics.fps = this._emaFrameMs ? 1000 / this._emaFrameMs : null;
    this._autoStride(ms, tS1 - tS0);
  }

  // One sampled point, for the machine picture (the counterpart of setScat above).
  _keepPoint(mach, q, sCls, low, askew, x, y, z, moved) {
    mach.point[q] = sCls === 1 ? (low ? POINT.VENTRICLE : POINT.HEART) : sCls === 0 ? POINT.BLOOD : POINT.STILL;
    mach.askew[q] = Math.round(100 * askew);
    if (moved) { mach.shift[3 * q] = x; mach.shift[3 * q + 1] = y; mach.shift[3 * q + 2] = z; }
  }

  // The colour overlay on a machine picture (as at the end of _composite).
  _colourOver(data) {
    const dalpha = this._dalpha, dcol = this._dcol;
    for (let i = 0; i < dalpha.length; i++) {
      const a = dalpha[i];
      if (a > 0) for (let c = 0; c < 3; c++) data[4 * i + c] = data[4 * i + c] * (1 - a) + dcol[3 * i + c] * a;
    }
  }

  // The formed picture onto the visible canvas, with the overlays.
  _paint(G, path, probe) {
    const SW = this.SW, SH = this.SH, cx = SW * 0.5, apexY = SH * 0.04, half = this.sectorHalf, pxPerCm = sectorPxPerCm(this.depthCm, half, SW, SH);
    this.bctx.putImageData(this.img, 0, 0);

    // paint to visible canvas
    const ctx = this.ctx;
    const W = this.canvas.width, H = this.canvas.height;
    ctx.fillStyle = this._realism > 0 ? this._machine.ground() : '#05070c';
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const scale = Math.min(W / SW, H / SH) * 0.98;
    const ox = (W - SW * scale) / 2;
    const oy = (H - SH * scale) / 2;
    ctx.drawImage(this.buf, ox, oy, SW * scale, SH * scale);

    const geo = { ox, oy, scale, cx, apexY, pxPerCm, half };
    // expose the current display geometry so an external measurement overlay can
    // convert canvas pixels ↔ centimetres. A straight-line displacement of `dpx`
    // display pixels is `dpx * cmPerPx` centimetres in the imaging plane (the sector
    // scales radial and lateral distance identically), so 2-D calipers are exact.
    this._geo = geo;
    this.cmPerPx = 1 / (scale * pxPerCm);
    this._overlays(ctx, geo);
    if (this.doppler) this._dopplerOverlay(ctx, geo);
    if (this.showLabels && G) this._labels(ctx, geo, G, path, probe);
    return geo;
  }

  // Auto sampler. Only the sampling loop scales with the sampling density (about
  // 1 / stride^2); the specular pass, artefact march, PSF, compositing, overlays
  // and the spectral trace cost the same at every stride. Both parts are tracked
  // (EMAs), and the cost of the next finer stride is PROJECTED from the measured
  // split: fixed + sampling x (stride / (stride - 1))^2. The sampler steps coarser
  // when the measured frame exceeds the budget, and finer only after 30 frames in
  // which the projection fits under 85 % of it. A finer stride that had to be
  // abandoned again soon after is retried only after twice as long each time, so
  // a projection that is a little optimistic cannot make it oscillate.
  _autoStride(ms, sampMs) {
    const k = 0.15;
    this._emaMs = this._emaMs ? this._emaMs * (1 - k) + ms * k : ms;
    this._emaSampMs = this._emaSampMs ? this._emaSampMs * (1 - k) + sampMs * k : sampMs;
    this._autoFrames = (this._autoFrames || 0) + 1;
    if (this._pinStride) {
      this._stride = this._pinStride;
      this._qualityHeadroom = 0;
      return;
    }
    const st = this._stride;
    const reseed = (to) => {
      // carry the measured split over to the new stride instead of restarting the EMAs
      const fixed = Math.max(0, this._emaMs - this._emaSampMs);
      this._emaSampMs *= (st / to) ** 2;
      this._emaMs = fixed + this._emaSampMs;
      this._stride = to;
      this._qualityHeadroom = 0;
      this._autoFrames = 0;
    };
    if (this._emaMs > AUTO_BUDGET_MS && st < 3 && this._autoFrames >= 4) {
      // abandoning a stride shortly after stepping down to it: back off longer next time
      if (this._lastFinerAt != null && this._autoFrames < 60) this._finerWait = Math.min(960, (this._finerWait || 30) * 2);
      this._lastFinerAt = null;
      reseed(st + 1);
    } else if (st > 1) {
      const fixed = Math.max(0, this._emaMs - this._emaSampMs);
      const finer = fixed + this._emaSampMs * (st / (st - 1)) ** 2;
      this._qualityHeadroom = finer < 0.85 * AUTO_BUDGET_MS ? this._qualityHeadroom + 1 : 0;
      if (this._qualityHeadroom >= (this._finerWait || 30)) {
        this._lastFinerAt = st - 1;
        reseed(st - 1);
      }
    }
  }

  // Per-pixel fan geometry (sector mask, depth in cm, beam angle, artefact-beam
  // index), cached for the current depth / sector width; and for the artefact
  // march the nearest buffer pixel of every (beam, depth) sample (-1 outside).
  _fanGeometry(cx, apexY, pxPerCm, half, rMax) {
    const SW = this.SW, SH = this.SH;
    const NA = this._NA, NS = this._NS;
    const key = `${pxPerCm}|${half}|${rMax}|${NA}|${NS}|${this.depthCm}`;
    if (this._fanKey === key) return this._fan;
    const n = SW * SH;
    const F = this._fan || (this._fan = { mask: new Uint8Array(n), depth: new Float32Array(n), theta: new Float32Array(n), abin: new Float32Array(n), mIdx: new Int32Array(NA * NS) });
    const halfInv = 1 / (2 * half), r2Max = rMax * rMax;
    for (let j = 0; j < SH; j++) {
      const dy = j - apexY;
      for (let i = 0; i < SW; i++) {
        const idx = j * SW + i, dx = i - cx;
        const th = Math.atan2(dx, dy);
        const inside = dy > 0 && Math.abs(th) <= half && dx * dx + dy * dy <= r2Max;
        F.mask[idx] = inside ? 1 : 0;
        F.depth[idx] = inside ? Math.sqrt(dx * dx + dy * dy) / pxPerCm : 0;
        F.theta[idx] = inside ? th : 0;
        F.abin[idx] = inside ? clamp((th + half) * halfInv * NA - 0.5, 0, NA - 1) : 0;
      }
    }
    if (F.mIdx.length !== NA * NS) F.mIdx = new Int32Array(NA * NS);
    const dStep = this.depthCm / NS;
    for (let a = 0; a < NA; a++) {
      const th = -half + (a + 0.5) / NA * 2 * half, sn = Math.sin(th), cs = Math.cos(th);
      for (let s = 0; s < NS; s++) {
        const r = (s + 0.5) * dStep * pxPerCm;
        const x = Math.round(cx + sn * r), y = Math.round(apexY + cs * r);
        const q = y * SW + x;
        F.mIdx[a * NS + s] = x >= 0 && x < SW && y >= 0 && y < SH && F.mask[q] ? q : -1;
      }
    }
    this._fanKey = key;
    return F;
  }

  // Specular (interface) reflection. Tissue scatters DIFFUSELY (speckle, set per
  // tissue above) but every boundary between tissues of different acoustic
  // impedance is also a mirror: it returns an echo proportional to the reflection
  // coefficient (Z2 - Z1) / (Z2 + Z1), and only when it faces the transducer — a
  // mirror tilted away sends its echo elsewhere. So interfaces perpendicular to
  // the beam are bright (the posterior pericardium in PLAX, the septum and
  // posterior wall), while walls running ALONG the beam fade: the lateral-wall and
  // interatrial-septal "drop-out" of the apical views, a classic pitfall (a false
  // ASD). Computed on the sampled raster from a [1,2,1]-smoothed impedance map:
  // the kernel exactly cancels the 2x2 elevation dither (which would otherwise
  // read as a spurious, direction-dependent step and paint curved interfaces as
  // facets) and gives a smooth interface normal; the gradient magnitude is the
  // step size and its radial share the incidence angle. Added to the
  // reflectivity BEFORE the PSF, so interface echoes take the beam's real width.
  _specular(cx, apexY) {
    const SW = this.SW, SH = this.SH;
    const kind = this._kind, mask = this._mask, Z = this._zimp;
    const n = SW * SH;
    // the interface echoes go to their own buffer and join the reflectivity in
    // _psfBlur AFTER the elevation-dither average: that average (taps at +-2
    // sampling blocks) would otherwise smear a bright line several px into the
    // fluid beside it at coarse sampling
    if (!this._specAdd) this._specAdd = new Float32Array(n);
    const refl = this._specAdd; refl.fill(0); this._specPending = true;
    const calcB = this._calcB;
    this._impedance();
    const h = Math.max(1, this._stride), Zs = this._zsm;
    const GAIN = 0.6, K = 4 / 3;                         // K: peak of the smoothed step
    let fN = this._fossaN;
    if (fN) { const l = Math.hypot(fN[0], fN[1]); fN = l > 1e-6 ? [fN[0] / l, fN[1] / l] : null; }
    for (let j = h; j < SH - h; j++) {
      const dy = j - apexY;
      if (dy <= 0) continue;
      for (let i = h; i < SW - h; i++) {
        const idx = j * SW + i;
        if (!mask[idx]) continue;
        const gx = Zs[idx + h] - Zs[idx - h], gy = Zs[idx + h * SW] - Zs[idx - h * SW];
        const g2 = gx * gx + gy * gy;
        if (g2 < 1e-6) continue;
        const dx = i - cx;
        const r = Math.sqrt(dx * dx + dy * dy);
        const g = Math.sqrt(g2);
        const gr = (gx * dx + gy * dy) / r;
        const c = (gr < 0 ? -gr : gr) / g;                     // cos(incidence)
        const c2 = c * c;
        const R = K * g / (2 * Zs[idx] + 1e-6);                // reflection coefficient
        const c4 = c2 * c2;                                  // narrow specular lobe: near-parallel walls drop out
        // the parietal pericardium (and the liver capsule / diaphragm it fuses
        // with) is a dense collagen sheet between soft tissues: the strongest
        // reflector of a parasternal image: a strong but narrow (cos^16) lobe, so it
        // is a thin saturated line where the beam meets it square-on (the PLAX
        // posterior pericardium) rather than a broad bright band under the wall
        const pk = PERI_K;
        const peri = kind[idx] === pk || kind[idx - h] === pk || kind[idx + h] === pk ||
          kind[idx - h * SW] === pk || kind[idx + h * SW] === pk;
        const c8 = c4 * c4;
        // the fossa ovalis membrane is thin and smooth on both faces: a broader
        // lobe (cos^4) on the anatomical septal normal (_fossaN), so it still
        // shows at the 30-40 deg the subcostal and bicaval beams meet it, while
        // the apical beam, running along it (~78 deg), gets nothing - the apical
        // 'drop-out' of the fossa
        const fos = fN && calcB[idx] === 3 && kind[idx] === TISSUE.VWALL;
        let lobe;
        if (fos) {
          const cf = Math.abs(fN[0] * dx + fN[1] * dy) / r, cf2 = cf * cf;
          // (and a membrane's reflection coefficient, not the local staircase's)
          lobe = FOSSA_GAIN * cf2 * cf2 * FOSSA_R / (R + 1e-6);
        } else lobe = peri ? PERI_GAIN * c8 * c8 : GAIN * c8;
        // the interface echo belongs to the boundary, not the lumen: the smoothed
        // step spans +-2h px, so (at coarse sampling especially) it would otherwise
        // spill a grey haze several px into a blood pool or effusion. Keep it on
        // the boundary pixel and the tissue side; inside the fluid it fades out.
        if (FLUID_K[kind[idx]] && FLUID_K[kind[idx - 1]] && FLUID_K[kind[idx + 1]] &&
            FLUID_K[kind[idx - SW]] && FLUID_K[kind[idx + SW]]) lobe *= 0.15;
        refl[idx] += lobe * R * (0.75 + 0.5 * this.noise[idx % this.noise.length]);
      }
    }
  }

  // The acoustic impedance of every pixel, smoothed ([1,2,1] each way, see above), in _zsm.
  _impedance() {
    const SW = this.SW, SH = this.SH, n = SW * SH, kind = this._kind, calcB = this._calcB, Z = this._zimp;
    for (let i = 0; i < n; i++) Z[i] = kind[i] === TISSUE.VWALL && calcB[i] === 3 ? Z_FOSSA : Z_OF[kind[i]] || 1.45;
    const h = Math.max(1, this._stride);
    const Zs = this._zsm, T = this._ztmp;
    for (let j = 0; j < SH; j++) {                       // [1,2,1]/4 at spacing h, x then y
      const o = j * SW;
      for (let i = 0; i < SW; i++) {
        const l = i - h < 0 ? 0 : i - h, r = i + h >= SW ? SW - 1 : i + h;
        T[o + i] = 0.25 * (Z[o + l] + 2 * Z[o + i] + Z[o + r]);
      }
    }
    for (let j = 0; j < SH; j++) {
      const u = (j - h < 0 ? 0 : j - h) * SW, d = (j + h >= SH ? SH - 1 : j + h) * SW, o = j * SW;
      for (let i = 0; i < SW; i++) Zs[o + i] = 0.25 * (T[u + i] + 2 * T[o + i] + T[d + i]);
    }
  }

  // March the sector in polar (angle x depth) space and accumulate two acoustic
  // artifact fields distal along each beam, gated by the tissue kinds already in
  // the model: (a) acoustic SHADOWING behind calcified/strongly-reflective valves
  // (attenuate everything deeper along the beam), and (b) posterior acoustic
  // ENHANCEMENT behind echo-free blood/effusion (brighten distal tissue). ~NA*NS
  // classify() calls — far fewer than the Cartesian sampling loop.
  _marchArtifacts(G, path, probe, half) {
    const SW = this.SW, SH = this.SH;
    const NA = this._NA, NS = this._NS;
    const shadow = this._shadowGain, enh = this._enhGain, lungD = this._lungDepth, nodSh = this._nodShadow, vEnd = this._valveEnd;
    let anyNod = false;
    const forMachine = this._realism > 0;
    const P = probe.pos;
    const dStep = this.depthCm / NS;
    // Attenuation is cumulative along each beam and tissue-specific; the TGC ramp
    // assumes an average path. Behind a long blood (or effusion) column the beam
    // has lost less than the TGC restores — posterior ENHANCEMENT — while thin
    // structures (papillary muscles, chordae) cost a dB or two and cast no
    // visible streak. The harmonic is attenuated at a higher effective frequency
    // on the way back, so its far field is softer: the penetration trade-off.
    const f = this.freqMHz, fAtt = this.harmonic ? f * 1.5 : f;
    const kAtt = 2 * fAtt * dStep, kTgc = 2 * f * ALPHA_TGC;
    // The tissue kind (and valve calcification) of each march sample is read from
    // what the sampling loop has just classified at the nearest buffer pixel
    // (this._fan.mIdx); classify() runs only where the buffer cannot answer: a
    // sample outside the sampled fan, the in-plane pleural surface (whose depth is
    // refined by bisection, and must not inherit the elevation dither of the
    // buffer's labels) and the pleura followed past the displayed depth.
    const mIdx = this._fan.mIdx, kindB = this._kind, calcB = this._calcB, anyCalcF = this._anyCalc;
    const inPlane = (d, bx, by, bz) => classify(P[0] + d * bx, P[1] + d * by, P[2] + d * bz, G, path).tissue;
    for (let a = 0; a < NA; a++) {
      const theta = -half + (a + 0.5) / NA * 2 * half;
      const bd = this.beamDir(probe, theta);
      const bx = bd[0], by = bd[1], bz = bd[2];
      let sh = 1;            // persistent distal shadow behind calcium
      let shN = 1;           // (a calcific-AS nodule's shadow, applied once the beam leaves it)
      let shNod = 1;         // the nodule shadows applied so far on this beam
      let att = 0;           // accumulated attenuation (dB)
      let lastFluid = -1e9;  // depth of the last blood / effusion sample on this beam
      let runStart = -1e9, runLen = 0, runPeri = false;   // that fluid run: start, length, effusion?
      lungD[a] = 1e9;
      vEnd[a] = -1;
      let lungScan = 0;      // (samples already searched in the plane for the pleura)
      const base = a * NS;
      for (let s = 0; s < NS; s++) {
        const depth = (s + 0.5) * dStep;
        const q = mIdx[base + s];
        let kind, tc;
        if (q >= 0) {
          kind = kindB[q]; tc = calcB[q];
          // a calcified valve's shadow is cast beam by beam: near a valve the
          // dithered label is replaced by the in-plane one, as the march always took
          if (anyCalcF && (kind === TISSUE.VALVE || kindB[q - 1] === TISSUE.VALVE || kindB[q + 1] === TISSUE.VALVE ||
              kindB[q - SW] === TISSUE.VALVE || kindB[q + SW] === TISSUE.VALVE || kindB[q - SW - 1] === TISSUE.VALVE ||
              kindB[q - SW + 1] === TISSUE.VALVE || kindB[q + SW - 1] === TISSUE.VALVE || kindB[q + SW + 1] === TISSUE.VALVE)) {
            const t = classify(P[0] + depth * bx, P[1] + depth * by, P[2] + depth * bz, G, path);
            kind = t.tissue; tc = kind === TISSUE.VALVE ? (t.calc | 0) : 0;
          }
        } else { const t = classify(P[0] + depth * bx, P[1] + depth * by, P[2] + depth * bz, G, path); kind = t.tissue; tc = kind === TISSUE.VALVE ? (t.calc | 0) : 0; }
        // strong reflector: calcified valve (AS/MS) casts a distal shadow
        // (calc 2: a dense calcium nodule of calcific AS — its leading echo stays
        // bright, and everything beyond it lies in a deeper shadow)
        if (kind === TISSUE.VALVE) vEnd[a] = s;
        if (kind === TISSUE.VALVE && tc === 2) { shN *= Math.exp(-CALC_NODULE_ATT * dStep); anyNod = true; }
        else {
          shNod *= shN; shN = 1;
          if (kind === TISSUE.VALVE && tc === 1) sh *= Math.exp(-2.4 * dStep);
        }
        if (sh < 0.16) sh = 0.16; // shadow, not pure black
        // (the chest wall's near field is not lung, and a pleural surface must be a
        // real air interface: the lung continues at least 0.4 cm deeper). The
        // buffer's label is only a hint (its elevation dither can find the surface
        // a little early or late): the surface is searched for in the plane itself,
        // from four samples shallower.
        if (kind === TISSUE.LUNG && lungD[a] > 1e8 && depth > this.nearFieldCm && s >= lungScan) {
          for (let s2 = Math.max(0, s - 4), s3 = Math.min(NS - 1, s + 4); s2 <= s3; s2++) {
            const d2 = (s2 + 0.5) * dStep;
            if (d2 <= this.nearFieldCm || inPlane(d2, bx, by, bz) !== TISSUE.LUNG || inPlane(d2 + 0.4, bx, by, bz) !== TISSUE.LUNG) continue;
            // refine the pleural depth by bisection so the pleural line and its
            // A-line reverberations stay smooth across beams (no depth staircase)
            let lo = d2 - dStep, hi = d2;
            for (let it = 0; it < 5; it++) {
              const mid = 0.5 * (lo + hi);
              if (inPlane(mid, bx, by, bz) === TISSUE.LUNG) hi = mid; else lo = mid;
            }
            lungD[a] = hi;
            break;
          }
          lungScan = s + 5;
        }
        const al = ALPHA[kind];
        att += 0.5 * (al === undefined ? 0.5 : al) * kAtt;   // to the sample centre
        shadow[base + s] = sh;
        nodSh[base + s] = shNod;
        if (kind === TISSUE.LV || kind === TISSUE.RV || kind === TISSUE.LA || kind === TISSUE.RA ||
            kind === TISSUE.AORTA || kind === TISSUE.VEIN || kind === TISSUE.PERICARDIUM) {
          if (depth - lastFluid > 1.5 * dStep) runStart = depth;   // a new fluid run starts
          lastFluid = depth;
          runPeri = kind === TISSUE.PERICARDIUM;
          runLen = depth - runStart + dStep;
        }
        // enhancement capped at +2.5 dB behind the fluid (+2 dB behind a thin
        // effusion, under 2 cm): a scanner's TGC/processing keeps a deep organ, the
        // soft tissue behind the atria, or the posterior LV wall from outshining
        // the septum. (The easing term below only matters when cNear > 2.5.)
        const past = depth - lastFluid;
        const cNear = runPeri && runLen < 2 ? 1.5 : 2, cFar = Math.min(2.5, cNear);
        const cap = past < 3 ? cNear : past > 5 ? cFar : cNear - (cNear - cFar) * (past - 3) * (past - 3) * (6 - past) / 4;
        enh[base + s] = Math.pow(10, Math.min(cap, kTgc * depth - att) / 20);
        if (forMachine) { this._pathDb[base + s] = kTgc * depth - att; this._pastFluid[base + s] = past; this._capNear[base + s] = cNear; }   // (which eases the enhancement with `past` itself: cFar here always equals cNear)
        att += 0.5 * (al === undefined ? 0.5 : al) * kAtt;
      }
      // The far arc is an edge of the sector like its sides: a pleura that runs out
      // through it has not ended. Follow the beam PLEURA_BEYOND cm past the
      // displayed depth for the pleural depth alone, so the line's incidence and
      // its end taper are taken from where the pleura really goes. (Without it a
      // pleural line leaving through the far arc was faded out over its last beams
      // as if the lung stopped there — the far corner of the suprasternal sector.)
      // (Steps of two samples, bisected over both: a pleural surface must have
      // 0.4 cm of lung behind it, which a 2-sample step cannot step over.)
      if (lungD[a] > 1e8) {
        for (let depth = (NS + 1.5) * dStep; depth < this.depthCm + PLEURA_BEYOND + dStep; depth += 2 * dStep) {
          if (inPlane(depth, bx, by, bz) !== TISSUE.LUNG || inPlane(depth + 0.4, bx, by, bz) !== TISSUE.LUNG) continue;
          let lo = depth - 2 * dStep, hi = depth;
          for (let it = 0; it < 6; it++) {
            const mid = 0.5 * (lo + hi);
            if (inPlane(mid, bx, by, bz) === TISSUE.LUNG) hi = mid; else lo = mid;
          }
          lungD[a] = hi;
          break;
        }
      }
    }
    // Calcific-AS nodules: the beam is wider (~2-3 mm) than the ~1 mm slits
    // between neighbouring nodules and the fibrous gaps between them, so a beam
    // threading a gap is still shadowed by the nodules either side — beyond the
    // valve, spread each nodule's shadow over the neighbouring beams (the darkest
    // of the three), which keeps a lone unshadowed beam from drawing a bright
    // radial streak behind the valve. (Within the valve each beam keeps its own.)
    if (anyNod) {
      for (let a = 0; a < NA; a++) {
        const b0 = a * NS, bl = (a > 0 ? a - 1 : a) * NS, br = (a < NA - 1 ? a + 1 : a) * NS;
        for (let s = 0; s < NS; s++) {
          const n = s > vEnd[a] ? Math.min(nodSh[bl + s], nodSh[b0 + s], nodSh[br + s]) : nodSh[b0 + s];
          shadow[b0 + s] = Math.max(0.16, shadow[b0 + s] * n);
        }
      }
    }
    // the gain field varies across beams only as fast as the beam is wide: blur
    // it laterally (+-1.8 deg, triangular) so a fluid column's edge does not cast
    // a razor-straight radial step of enhancement into the far field
    {
      const col = new Float32Array(NA);
      for (let s = 0; s < NS; s++) {
        for (let a = 0; a < NA; a++) col[a] = enh[a * NS + s];
        for (let a = 0; a < NA; a++) {
          let sw = 0, sv = 0;
          for (let k = -3; k <= 3; k++) {
            const b = a + k; if (b < 0 || b >= NA) continue;
            const w = 4 - Math.abs(k); sw += w; sv += w * col[b];
          }
          enh[a * NS + s] = sv / sw;
        }
      }
    }
    // The pleural line is drawn from the first lung hit on each beam. A lung margin
    // cut obliquely is ragged at the scale of a few beams, and drawn as it is it
    // reads as garlands with cusps, each cusp's apex beam taken as met squarely
    // (bright, ringing) between flanks met at a graze: radial streaks. So:
    // (1) the line is split into segments wherever neighbouring beams jump by more
    //     than PLEURA_JUMP (the margin runs along the beam there): each segment ends
    //     with the usual taper instead of being joined across the step into a cusp;
    // (2) within a segment the depth is a median of 5 beams, then a local linear fit
    //     over a Gaussian of PLEURA_SMOOTH cm across the beams (a line, not a
    //     moving average, so a sloping line keeps its slope up to its ends), then
    //     its second difference is limited to PLEURA_D2 cm per beam;
    // (3) the incidence is the slope of that fit (least squares), not the central
    //     difference of two neighbours;
    // (4) each beam's specular weight (its incidence lobe, which also scales the
    //     comet tail and the haze beyond the line) is capped at 1.5 x the median of
    //     its neighbours' (+-4 beams), so no lone beam - a short piece between two
    //     steps has no slope of its own - rings brighter than the beams beside it.
    const slope = this._lungSlope, taper = this._lungTaper, grain = this._lungGrain, lspec = this._lungSpec, lAir = this._lungAir;
    const dTh = 2 * half / NA;
    const raw = lungD.slice(0, NA), med = new Float32Array(NA), segOf = new Int16Array(NA).fill(-1);
    const segs = [], win = [0, 0, 0, 0, 0];
    for (let a0 = 0; a0 < NA; a0++) {
      if (raw[a0] > 1e8) continue;
      let a1 = a0; while (a1 + 1 < NA && raw[a1 + 1] < 1e8) a1++;
      // median of 5 along the run of lung beams (a lone outlying beam is not a step)
      for (let a = a0; a <= a1; a++) {
        let n = 0;
        for (let k = -2; k <= 2; k++) { const b = a + k; if (b >= a0 && b <= a1) win[n++] = raw[b]; }
        for (let i = 1; i < n; i++) { const v = win[i]; let j = i - 1; while (j >= 0 && win[j] > v) { win[j + 1] = win[j]; j--; } win[j + 1] = v; }
        med[a] = n & 1 ? win[n >> 1] : 0.5 * (win[(n >> 1) - 1] + win[n >> 1]);
        if (a === a0 || Math.abs(med[a] - med[a - 1]) > PLEURA_JUMP) segs.push([a, a]);
        segs[segs.length - 1][1] = a; segOf[a] = segs.length - 1;
      }
      a0 = a1;
    }
    for (const [s0, s1] of segs) {
      for (let a = s0; a <= s1; a++) {
        const sb = PLEURA_SMOOTH / (dTh * med[a]), r = Math.min(Math.ceil(2.5 * sb), 40);
        let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
        for (let b = Math.max(s0, a - r), e = Math.min(s1, a + r); b <= e; b++) {
          const x = b - a, w = Math.exp(-0.5 * x * x / (sb * sb));
          sw += w; sx += w * x; sy += w * med[b]; sxx += w * x * x; sxy += w * x * med[b];
        }
        const den = sw * sxx - sx * sx;
        const k1 = den > 1e-9 ? (sw * sxy - sx * sy) / den : 0;
        lungD[a] = (sy - k1 * sx) / sw;
        slope[a] = k1 / (dTh * lungD[a]);
      }
      for (let it = 0; it < 40; it++) {
        let moved = false;
        for (let a = s0 + 1; a < s1; a++) {
          const dd = lungD[a - 1] - 2 * lungD[a] + lungD[a + 1];
          if (Math.abs(dd) > PLEURA_D2) { lungD[a] += 0.5 * (dd - Math.sign(dd) * PLEURA_D2); moved = true; }
        }
        if (!moved) break;
      }
    }
    // a taper that fades the line over its last ~3 beams wherever it stops inside
    // the sector or at a step (no square-cut ends), and a coarse lateral grain (a
    // real pleural line is granular, not a wire)
    // (At a step the beam still meets air on both sides: only the line fades there,
    // the shadow beyond it does not - `lAir`, the share of an air hit, fades only
    // where the lung itself stops.)
    const sStep = (t) => { const u = Math.min(1, (t - 0.5) / 6), sm = u * u * (3 - 2 * u); return sm * sm; };
    for (let a = 0; a < NA; a++) {
      taper[a] = 0; lAir[a] = 0;
      if (segOf[a] < 0) { slope[a] = 0; continue; }
      const [s0, s1] = segs[segOf[a]];
      const l0 = s0 > 0 ? a - s0 + 1 : 7, r0 = s1 < NA - 1 ? s1 - a + 1 : 7;
      taper[a] = sStep(Math.min(7, l0, r0));
      lAir[a] = sStep(Math.min(7, s0 > 0 && raw[s0 - 1] > 1e8 ? l0 : 7, s1 < NA - 1 && raw[s1 + 1] > 1e8 ? r0 : 7));
    }
    {
      const sv = new Float32Array(NA), nb = [];
      for (let a = 0; a < NA; a++) {
        if (segOf[a] < 0) { sv[a] = -1; continue; }
        const ci = 1 / (1 + slope[a] * slope[a]);
        sv[a] = 0.02 + 0.98 * ci * ci * ci;
      }
      for (let a = 0; a < NA; a++) {
        lspec[a] = 0;
        if (sv[a] < 0) continue;
        nb.length = 0;
        for (let k = -4; k <= 4; k++) if (k && a + k >= 0 && a + k < NA && sv[a + k] >= 0) nb.push(sv[a + k]);
        let v = sv[a];
        if (nb.length >= 2) { nb.sort((x, y) => x - y); v = Math.min(v, 1.5 * nb[nb.length >> 1]); }
        lspec[a] = v;
      }
    }
    for (let a = 0; a < NA; a++) {
      let sw = 0, sv = 0;
      for (let k = -2; k <= 2; k++) {
        let h = Math.imul(a + k + 977, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13;
        const w = 3 - Math.abs(k); sw += w; sv += w * ((h >>> 0) / 4294967296);
      }
      grain[a] = Math.min(1, Math.max(0, (sv / sw - 0.5) * 2.2 + 0.5));
    }
  }

  // Separable, spatially-varying Gaussian PSF convolution of the reflectivity
  // field: lateral (horizontal, across-beam) then axial (vertical, along-beam).
  // Both widths grow with depth (beam divergence) and shrink with frequency, and
  // lateral is always wider than axial — so the near field is crisp and the far
  // field blurs, lateral resolution is worse than axial, and the baked-in speckle
  // grain coarsens with depth exactly as real B-mode speckle tracks the PSF.
  _psfBlur() {
    const SW = this.SW, SH = this.SH;
    const w = SW, h = SH, refl = this._refl, tmp = this._tmp, depthBuf = this._depth;
    const mask = this._mask, kern = this._kern;
    const pxPerCm = sectorPxPerCm(this.depthCm, this.sectorHalf, SW, SH);
    // the speckle's expected power is set by each sample's own amplitude (before
    // the elevation-dither average below)
    const w2 = this._w2;
    if (this.elevation === false) for (let i = 0; i < w * h; i++) w2[i] = refl[i] * refl[i];
    // Resolve the stochastic slice-thickness estimate locally first: a
    // [1,2,1] x [1,2,1] average exactly cancels the 2x2 elevation dither, so no
    // periodic hatch survives even where the PSF is narrow (the TEE near field).
    if (this.elevation !== false) {
      const hs = Math.max(1, this._stride);
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const idx = row + x;
          if (!mask[idx]) { tmp[idx] = 0; continue; }
          w2[idx] = refl[idx] * refl[idx];
          const l = x - hs >= 0 && mask[idx - hs] ? refl[idx - hs] : refl[idx];
          const r = x + hs < w && mask[idx + hs] ? refl[idx + hs] : refl[idx];
          tmp[idx] = 0.25 * (l + 2 * refl[idx] + r);
        }
      }
      // (the interface echoes from _specular are added in the same sweep)
      const sa = this._specPending ? this._specAdd : null;
      this._specPending = false;
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const idx = row + x;
          if (!mask[idx]) { if (sa) refl[idx] += sa[idx]; continue; }
          const u = y - hs >= 0 && mask[idx - hs * w] ? tmp[idx - hs * w] : tmp[idx];
          const d = y + hs < h && mask[idx + hs * w] ? tmp[idx + hs * w] : tmp[idx];
          refl[idx] = 0.25 * (u + 2 * tmp[idx] + d) + (sa ? sa[idx] : 0);
        }
      }
    }
    if (this._specPending) {                     // interface echoes from _specular
      const sa = this._specAdd;
      for (let i = 0; i < w * h; i++) refl[i] += sa[i];
      this._specPending = false;
    }
    const freqScale = clamp(3.0 / this.freqMHz, 0.5, 2.0); // ref 3 MHz; higher freq => tighter PSF
    const [hLat, hAx] = this._harmonicScale();
    const latScale = freqScale * hLat, axScale = freqScale * hAx;
    const focus = this._focusCm();
    // The PSF radius is a function of DEPTH ALONE, so evaluating the two-way beam
    // (a sqrt and a divide) per pixel is pure waste — tabulate it once per frame
    // and let the hot loop do an array lookup instead.
    const LN = 256;
    if (!this._latLut) { this._latLut = new Uint8Array(LN); this._axLut = new Uint8Array(LN); }
    const latLut = this._latLut, axLut = this._axLut;
    const dMax = this.depthCm || 1;
    for (let i = 0; i < LN; i++) {
      const d = (i + 0.5) * dMax / LN;
      latLut[i] = this._latRadius(d, latScale, focus, pxPerCm);
      axLut[i] = this._axRadius(d, axScale, pxPerCm);
    }
    const lutK = LN / dMax;
    // (each pixel's row of the radius tables: fixed for a fan geometry)
    if (this._liKey !== this._fanKey || !this._liBuf) {
      if (!this._liBuf) this._liBuf = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) { const li = (depthBuf[i] * lutK) | 0; this._liBuf[i] = li >= LN ? LN - 1 : li; }
      this._liKey = this._fanKey;
    }
    const liBuf = this._liBuf;
    let rLatMax = 0, rAxMax = 0;
    for (let i = 0; i < LN; i++) { if (latLut[i] > rLatMax) rLatMax = latLut[i]; if (axLut[i] > rAxMax) rAxMax = axLut[i]; }
    // Speckle: the complex scatterer field convolved with the SAME PSF, then
    // envelope-detected — fully developed (Rayleigh) speckle whose grain is the
    // resolution cell (wider laterally, growing with depth) and which moves with
    // the tissue that carries the scatterers. (The reflectivity, the two scatterer
    // components and their expected power share each pass's taps: one sweep blurs
    // all four.) The scatterers are amplitude-weighted (render: setScat), so the
    // expected power is the amplitude squared blurred with the squared kernel.
    // A tissue field is smooth (correlated between neighbouring pixels), which
    // would raise its convolved power above that: each tissue sample is first
    // scaled by the excess the PSF passes through it would give it (_scatExcess).
    const sI = this._sI, sQ = this._sQ, spk = this._spk;
    this._sepBlur(null, null, null, null, 0, 0);     // (builds the tap tables)
    {
      const st = this._scatStep, RM1 = this._RMAX + 1, bin = this._bBin, scls = this._scls;
      const key = JSON.stringify(st.flat);
      if (this._exFlatKey !== key) {
        this._exFlat = [this._scatExcess(st.flat, this._offLx, this._offLy), this._scatExcess(st.flat, this._offAx, this._offAy)];
        this._exFlatKey = key;
      }
      // (the ventricular lattice step changes every frame: only the radii in use)
      const exV = [this._scatExcess(st.vent, this._offLx, this._offLy, rLatMax), this._scatExcess(st.vent, this._offAx, this._offAy, rAxMax)];
      const exF = this._exFlat;
      // The excess assumes the pass's neighbours hold the same field at the same
      // amplitude. Where they do not (a thin bright layer between dark ones, the
      // border between two populations, whose fields are independent), the
      // correlated cross terms are missing and the full correction would leave the
      // layer too dark: it is scaled by eta, the mean over the two adjacent taps of
      // min(1, neighbour amplitude / own amplitude), 0 for another population.
      const L = 2 * this._RMAX + 1, RMx = this._RMAX, N = w * h;
      const oLx = this._offLx, oLy = this._offLy, oAx = this._offAx, oAy = this._offAy;
      if (!this._offL) {
        const NL = 181 * L;
        this._offL = new Int32Array(NL); this._offA = new Int32Array(NL);
        for (let o = 0; o < NL; o++) { this._offL[o] = oLy[o] * w + oLx[o]; this._offA[o] = oAy[o] * w + oAx[o]; }
      }
      const offL = this._offL, offA = this._offA;
      const eta = (idx, c, e2, off, b) => {
        const o = b * L + RMx;
        let s = 0, q = idx + off[o - 1];
        if (q >= 0 && q < N && mask[q] && scls[q] === c) { const r = w2[q]; s += r >= e2 ? 1 : Math.sqrt(r / e2); }
        q = idx + off[o + 1];
        if (q >= 0 && q < N && mask[q] && scls[q] === c) { const r = w2[q]; s += r >= e2 ? 1 : Math.sqrt(r / e2); }
        return 0.5 * s;
      };
      for (let idx = 0; idx < N; idx++) {
        const c = scls[idx];
        if (c === 0 || !mask[idx]) continue;
        const e2 = w2[idx]; if (!(e2 > 0)) continue;
        const li = liBuf[idx];
        const ex = c === 1 ? exV : exF, b = bin[idx], o = b * RM1;
        const rl = latLut[li], ra = axLut[li];
        const xl = rl === 0 ? 1 : 1 + (ex[0][o + rl] - 1) * eta(idx, c, e2, offL, b);
        const xa = ra === 0 ? 1 : 1 + (ex[1][o + ra] - 1) * eta(idx, c, e2, offA, b);
        const s = 1 / Math.sqrt(xl * xa);
        sI[idx] *= s; sQ[idx] *= s;
      }
    }
    if (!this._tmp2) { this._tmp2 = new Float32Array(w * h); this._tmp3 = new Float32Array(w * h); this._tmp4 = new Float32Array(w * h); }
    this._sepBlur3(refl, sI, sQ, w2, tmp, this._tmp2, this._tmp3, this._tmp4, latLut, axLut, lutK, LN);
    for (let idx = 0; idx < w * h; idx++) {
      if (!mask[idx]) { spk[idx] = 1; continue; }
      const pw = 2 * w2[idx];                              // expected I^2 + Q^2
      spk[idx] = pw > 1e-30 ? Math.sqrt((sI[idx] * sI[idx] + sQ[idx] * sQ[idx]) / pw) : 1;
    }
  }

  // The power of the PSF-convolved smooth scatterer field relative to that of a
  // white field, for one pass (taps at the offsets ox / oy of each beam-direction
  // bin, kernel radius r), per [bin x (RMAX + 1) + r]: sum over tap pairs of
  // k_i k_j R(lag) / the white field's sum (the same pairs at lag zero: taps that
  // round onto one pixel). R: the field's autocorrelation at the lattice
  // displacement of the pair (st: the lattice step of one pixel across, dx, and
  // down, dy, the image). Pairs more than three taps apart are beyond its reach.
  _scatExcess(st, ox, oy, rTop = this._RMAX) {
    const NB = 181, RM = this._RMAX, L = 2 * RM + 1, out = new Float32Array(NB * (RM + 1));
    const Rt = new Float64Array(49);                     // R at pixel lags -3..3 x -3..3
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++)
      Rt[(a + 3) * 7 + b + 3] = scatR(a * st.dx[0] + b * st.dy[0]) * scatR(a * st.dx[1] + b * st.dy[1]) * scatR(a * st.dx[2] + b * st.dy[2]);
    for (let bn = 0; bn < NB; bn++) {
      out[bn * (RM + 1)] = 1;
      for (let r = 1; r <= rTop; r++) {
        const k = this._kern[r];
        let white = 0, smooth = 0;
        for (let t = -r; t <= r; t++) {
          const kt = k[t + r], o0 = bn * L + t + RM;
          white += kt * kt; smooth += kt * kt;
          for (let m = 1; m <= 3 && t + m <= r; m++) {
            const ddx = ox[o0 + m] - ox[o0], ddy = oy[o0 + m] - oy[o0];
            if (ddx < -3 || ddx > 3 || ddy < -3 || ddy > 3) continue;
            const kk = 2 * kt * k[t + m + r];
            smooth += kk * Rt[(ddx + 3) * 7 + ddy + 3];
            if (ddx === 0 && ddy === 0) white += kk;
          }
        }
        out[bn * (RM + 1) + r] = smooth / white;
      }
    }
    return out;
  }

  // In-place separable Gaussian convolution of `f` (lateral, then axial), with
  // per-pixel radii from the depth lookup tables; masked pixels are excluded.
  // Both passes run along the BEAM's own axes, not the screen's: the lateral pass
  // along the depth arc (perpendicular to the beam through the pixel) and the
  // axial pass along the beam, so the resolution cell, and the speckle grain it
  // sets, tilts with the beam and follows the arcs at the edges of the fan.
  // (Nearest-pixel taps along the rotated axes; the directions are cached.)
  // Four fields at once (reflectivity, scatterer I and Q with the kernel; the
  // speckle's expected power with the squared kernel): every pixel's taps, kernel
  // and mask tests are shared. Where the whole tap line lies inside the fan (both
  // end taps inside the mask: the fan is convex) the taps are summed with no
  // per-tap mask test or renormalisation (the kernels sum to one).
  _sepBlur3(f0, f1, f2, f3, t0, t1, t2, t3, latLut, axLut, lutK, LN) {
    const SW = this.SW, SH = this.SH;
    const w = SW, h = SH, depthBuf = this._depth, mask = this._mask, kern = this._kern;
    this._sepBlur(null, null, null, null, 0, 0);     // (builds the tap tables)
    const NB = 181, RM = kern.length - 1, L = 2 * RM + 1, bin = this._bBin, liBuf = this._liBuf;
    if (!this._offL) {
      this._offL = new Int32Array(NB * L); this._offA = new Int32Array(NB * L);
      for (let o = 0; o < NB * L; o++) { this._offL[o] = this._offLy[o] * w + this._offLx[o]; this._offA[o] = this._offAy[o] * w + this._offAx[o]; }
    }
    // (scatterers outside the fan are never written: zero them, so a tap that
    // rounds onto the rim outside the mask reads nothing)
    for (let idx = 0; idx < w * h; idx++) if (!mask[idx]) { f1[idx] = 0; f2[idx] = 0; f3[idx] = 0; }
    const pass = (a0, a1, a2, a3, d0, d1, d2, d3, lut, off, ox, oy) => {
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const idx = row + x;
          if (!mask[idx]) { d0[idx] = 0; d1[idx] = 0; d2[idx] = 0; d3[idx] = 0; continue; }
          const r = lut[liBuf[idx]];
          if (r === 0) { d0[idx] = a0[idx]; d1[idx] = a1[idx]; d2[idx] = a2[idx]; d3[idx] = a3[idx]; continue; }
          const k = kern[r], base = bin[idx] * L + RM;
          let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
          if (x >= r && x < w - r && y >= r && y < h - r && mask[idx + off[base - r]] && mask[idx + off[base + r]]) {
            for (let t = -r; t <= r; t++) {
              const j2 = idx + off[base + t], wv = k[t + r];
              s0 += a0[j2] * wv; s1 += a1[j2] * wv; s2 += a2[j2] * wv; s3 += a3[j2] * wv * wv;
            }
            d0[idx] = s0; d1[idx] = s1; d2[idx] = s2; d3[idx] = s3;
            continue;
          }
          let wsum = 0;
          for (let t = -r; t <= r; t++) {
            const xx = x + ox[base + t], yy = y + oy[base + t];
            if (xx < 0 || xx >= w || yy < 0 || yy >= h) continue;
            const j2 = yy * w + xx;
            if (!mask[j2]) continue;
            const wv = k[t + r]; s0 += a0[j2] * wv; s1 += a1[j2] * wv; s2 += a2[j2] * wv; s3 += a3[j2] * wv * wv; wsum += wv;
          }
          if (wsum > 0) { const iw = 1 / wsum; d0[idx] = s0 * iw; d1[idx] = s1 * iw; d2[idx] = s2 * iw; d3[idx] = s3 * iw * iw; }
          else { d0[idx] = a0[idx]; d1[idx] = a1[idx]; d2[idx] = a2[idx]; d3[idx] = a3[idx]; }
        }
      }
    };
    pass(f0, f1, f2, f3, t0, t1, t2, t3, latLut, this._offL, this._offLx, this._offLy);
    pass(t0, t1, t2, t3, f0, f1, f2, f3, axLut, this._offA, this._offAx, this._offAy);
  }

  _sepBlur(f, tmp, latLut, axLut, lutK, LN) {
    const SW = this.SW, SH = this.SH;
    const w = SW, h = SH, depthBuf = this._depth, mask = this._mask, kern = this._kern;
    // per-pixel beam direction, quantised to NB bins over +-90 deg, and for each
    // bin the integer pixel offsets of every tap along the arc and along the beam
    const NB = 181, RM = kern.length - 1;
    if (!this._bBin) {
      const cx = SW * 0.5, apexY = SH * 0.04;
      this._bBin = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const th = Math.atan2(x - cx, Math.max(1e-3, y - apexY));
        this._bBin[y * w + x] = Math.max(0, Math.min(NB - 1, Math.round((th / Math.PI + 0.5) * (NB - 1))));
      }
      const L = 2 * RM + 1;
      this._offLx = new Int16Array(NB * L); this._offLy = new Int16Array(NB * L);
      this._offAx = new Int16Array(NB * L); this._offAy = new Int16Array(NB * L);
      for (let b = 0; b < NB; b++) {
        const th = (b / (NB - 1) - 0.5) * Math.PI, sn = Math.sin(th), cs = Math.cos(th);
        for (let t = -RM; t <= RM; t++) {
          const o = b * L + t + RM;
          this._offLx[o] = Math.round(t * cs); this._offLy[o] = Math.round(-t * sn);   // along the arc
          this._offAx[o] = Math.round(t * sn); this._offAy[o] = Math.round(t * cs);    // along the beam
        }
      }
    }
    if (!f) return;
    const bin = this._bBin, L = 2 * RM + 1;
    const pass = (src, dst, lut, ox, oy) => {
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const idx = row + x;
          if (!mask[idx]) { dst[idx] = 0; continue; }
          let li = (depthBuf[idx] * lutK) | 0; if (li >= LN) li = LN - 1;
          const r = lut[li];
          if (r === 0) { dst[idx] = src[idx]; continue; }
          const k = kern[r], base = bin[idx] * L + RM;
          let acc = 0, wsum = 0;
          if (x >= r && x < w - r && y >= r && y < h - r) {     // interior: no bounds tests
            for (let t = -r; t <= r; t++) {
              const j2 = idx + oy[base + t] * w + ox[base + t];
              if (!mask[j2]) continue;
              const wv = k[t + r]; acc += src[j2] * wv; wsum += wv;
            }
          } else {
            for (let t = -r; t <= r; t++) {
              const xx = x + ox[base + t], yy = y + oy[base + t];
              if (xx < 0 || xx >= w || yy < 0 || yy >= h) continue;
              const j2 = yy * w + xx;
              if (!mask[j2]) continue;
              const wv = k[t + r]; acc += src[j2] * wv; wsum += wv;
            }
          }
          dst[idx] = wsum > 0 ? acc / wsum : src[idx];
        }
      }
    };
    pass(f, tmp, latLut, this._offLx, this._offLy);
    pass(tmp, f, axLut, this._offAx, this._offAy);
  }

  // Form the displayed B-mode from the PSF-convolved reflectivity: depth
  // attenuation + TGC, acoustic artifacts (shadow/enhancement + near-field
  // reverberation), log compression, then composite the crisp Doppler overlay.
  // Simultaneously accumulate myocardium-vs-LV-blood grey samples for the live
  // image-quality readout (gCNR / CNR / speckle-SNR).
  _composite(data, cx, apexY, pxPerCm, half) {
    const SW = this.SW, SH = this.SH;
    const refl = this._refl, depthBuf = this._depth, kindBuf = this._kind, mask = this._mask;
    const abin = this._abin, dcol = this._dcol, dalpha = this._dalpha;
    const shadow = this._shadowGain, enh = this._enhGain;
    const NS = this._NS, dInv = NS / this.depthCm;
    const gain = this.gain;
    // harmonic mode: steeper depth attenuation (the harmonic is attenuated at 2f),
    // a small overall gain-up as the scanner compensates, and near-total
    // suppression of near-field reverberation — those multiple internal echoes are
    // a FUNDAMENTAL-frequency artifact, and clearing them is harmonic imaging's
    // single most recognisable signature at the top of the sector.
    const pers = clamp(this.persistence || 0, 0, 0.85);
    if (pers > 0 && !this._prevGrey) this._prevGrey = new Float32Array(SW * SH);
    const prevGrey = this._prevGrey;
    const harm = this.harmonic;
    const gainComp = harm ? 1.26 : 1.0;
    // near-field reverberation arises in the chest wall between the transducer and
    // the first strong interface: it scales with that wall (≈ nothing for TEE)
    const revbGain = (harm ? 0.16 : 1.0) * Math.min(1, (this.nearFieldCm || 0) / 1.4);
    // clutter beyond the chest wall (transthoracic windows only; below): wall
    // thickness, strength by window (apical strongest) and the bands' lateral phase
    const nfW = this.nearFieldCm || 0;
    const cltK = nfW < 0.5 ? 0 : (harm ? 0.16 : 1.0) * (nfW < 1.5 ? 1 : 0.6);
    const cltPh = 2 * Math.PI * 1.6 / Math.max(1, this._NA);
    const dTh = 2 * half / this._NA;                 // beam spacing (rad) of the artifact grid
    // Per-pixel constants of a fan geometry (cached with it): the attenuation-
    // table cell, and the clutter envelope (below) with the wall pixel it reads
    // its speckle from. None of them changes from frame to frame.
    const cKey = `${this._fanKey}|${nfW}|${cx}|${apexY}`;
    if (this._cltKey !== cKey) {
      const n = SW * SH;
      if (!this._cltEnv) { this._cltEnv = new Float32Array(n); this._cltSrc = new Int32Array(n); this._aBase = new Int32Array(n); }
      const env = this._cltEnv, src = this._cltSrc, aB = this._aBase;
      for (let j = 0; j < SH; j++) for (let i = 0; i < SW; i++) {
        const idx = j * SW + i;
        env[idx] = 0; src[idx] = idx; aB[idx] = 0;
        if (!mask[idx]) continue;
        const depth = depthBuf[idx];
        let s = (depth * dInv) | 0; if (s >= NS) s = NS - 1;
        aB[idx] = Math.round(abin[idx]) * NS + s;
        if (!(nfW >= 0.5 && depth > nfW)) continue;
        const u = depth - nfW;
        const b2 = (depth - 2 * nfW) / 0.17, b3 = (depth - 3 * nfW) / 0.17;
        const ph = abin[idx] * cltPh;
        const cl = CLT_HAZE * Math.min(1, u / 0.4) * Math.exp(-u / 2.5) +
          CLT_BAND * ((b2 < 4 && b2 > -4 ? Math.exp(-0.5 * b2 * b2) * (0.6 + 0.4 * Math.sin(ph + 0.7)) : 0) +
            (b3 < 4 && b3 > -4 ? 0.5 * Math.exp(-0.5 * b3 * b3) * (0.6 + 0.4 * Math.sin(1.3 * ph + 2.4)) : 0));
        if (!(cl > 1e-5)) continue;
        env[idx] = cl;
        // the wall pixel at the same phase within the wall, on this beam
        const dW = depth - nfW * Math.floor(depth / nfW), f = dW / depth;
        const si = Math.round(cx + (i - cx) * f), sj = Math.round(apexY + (j - apexY) * f), sq = sj * SW + si;
        if (si >= 0 && si < SW && sj >= 0 && mask[sq]) src[idx] = sq;
      }
      this._cltKey = cKey;
    }
    const cltEnv = this._cltEnv, cltSrc = this._cltSrc, aBase = this._aBase;
    const spk = this._spk, lungD = this._lungDepth;
    // pleural echo at normal incidence: about level with the parietal pericardium
    // on a transthoracic image (which stays the brightest line of a parasternal
    // view); brighter through the thin oesophageal wall
    const pleuraAmp = (this.nearFieldCm || 0) < 0.5 ? 0.45 : 0.1;
    const lSlope = this._lungSlope, lTaper = this._lungTaper, lGrain = this._lungGrain, lSpec = this._lungSpec, lAir = this._lungAir;
    // Mirror-image artefact: the aerated lung behind a TEE view is a near-perfect
    // specular mirror, so echoes from the tissue in front of it (classically the
    // descending aorta) return a second time and appear mirrored about the pleural
    // line, at depth 2*d_pleura - d. The linear (pre-compression) echo of each
    // pixel is kept so the mirrored copy can be read back from the shallower,
    // already-composited part of the same beam. Modelled for the descending-aorta
    // views, where the lung meets the aorta face-on; the lung at the edges of the
    // other TEE sectors and the transthoracic pleura are not mirrored here.
    // (short axis and long axis alike: in the long axis the pleura runs parallel to
    // the aorta and a second, fainter and blurred tube lies beyond it)
    const mirAmp = (this.nearFieldCm || 0) < 0.5 && (this.viewName === 'DESCAO' || this.viewName === 'DESCAOLAX') ? 0.38 : 0;
    // the reflecting plane: tangent to the pleura on the beam that meets it most
    // squarely (well inside the line), as [x, y, nx, ny] in buffer px
    let mirP = null;
    if (mirAmp > 0) {
      let best = 0.35, a0 = -1;
      for (let a = 0; a < this._NA; a++) {
        if (lungD[a] > 1e8 || lTaper[a] < 0.9) continue;
        const sa = Math.abs(lSlope[a]); if (sa < best) { best = sa; a0 = a; }
      }
      if (a0 >= 0) {
        const th0 = -half + (a0 + 0.5) / this._NA * 2 * half, s0 = lSlope[a0];
        const n0 = Math.hypot(1, s0), sn = Math.sin(th0), cs = Math.cos(th0);
        // normal = (e_r - s e_theta) / |..|, e_r = (sin, cos), e_theta = (cos, -sin)
        mirP = [cx + sn * lungD[a0] * pxPerCm, apexY + cs * lungD[a0] * pxPerCm, (sn - s0 * cs) / n0, (cs + s0 * sn) / n0];
      }
    }
    this._mirP = mirP;                             // (exposed for the headless audits)
    if (!this._lin) this._lin = new Float32Array(SW * SH);
    const lin = this._lin;
    const DRinv = 20 / (this.dynRange || 55);
    // image-quality accumulators (target = myocardium, background = LV blood)
    const NB = 48; const hMyo = new Float32Array(NB), hLv = new Float32Array(NB);
    let nM = 0, sM = 0, sM2 = 0, nL = 0, sL = 0, sL2 = 0;
    for (let j = 0; j < SH; j++) {
      for (let i = 0; i < SW; i++) {
        const idx = j * SW + i;
        const k = idx * 4;
        if (!mask[idx]) { data[k] = 4; data[k + 1] = 6; data[k + 2] = 10; data[k + 3] = 255; continue; }
        const depth = depthBuf[idx];
        // depth attenuation (exp) partly compensated by a TGC ramp, + user gain.
        // Harmonic imaging pays a PENETRATION penalty: the harmonic is a
        // second-order effect, an order of magnitude weaker than the fundamental
        // and itself attenuated at twice the frequency, so the far field goes
        // softer. That trade-off (cleaner near/mid field, worse deep penetration)
        // is the honest reason harmonics are not simply "better" everywhere.
        let b = refl[idx] * spk[idx] * gain * gainComp;
        // attenuation x TGC (incl. posterior enhancement) and calcific shadowing
        const abase = aBase[idx];
        b *= shadow[abase] * enh[abase];
        lin[idx] = b;
        // aerated lung: a bright pleural line then reverberation A-lines at
        // multiples of its depth, fading — no anatomy is seen through air
        // Gated by the BEAM's pleural depth (not the per-pixel tissue label, whose
        // elevation dither would comb the pleural border into a ladder): beyond the
        // pleura the beam carries only the pleural echo and its reverberations.
        {
          // pleural depth interpolated continuously across beams (no per-bin steps)
          const af = abin[idx], ab0 = af | 0, ab1 = ab0 + 1 < this._NA ? ab0 + 1 : ab0, fr = af - ab0;
          const dl = lungD[ab1] < 1e8 && lungD[ab0] < 1e8 ? lungD[ab0] * (1 - fr) + lungD[ab1] * fr
            : Math.min(lungD[ab0], lungD[ab1]);
          if (dl < 1e8 && depth > dl - 0.05) {
            const w = depth >= dl ? 1 : (depth - dl + 0.05) / 0.05;   // soft entry into the air
            // pleural line (m = 1) smooth and continuous, A-lines fainter and more
            // speckled, over a low grey reverberation haze (air is not echo-free)
            // the pleura is a specular reflector: its echo falls off with the
            // incidence angle (a cos^6 lobe), and it
            // is blurred axially by the pulse (widening with depth), not a 1-px wire
            // (cos^6 with a near-zero floor: a pleura turned toward the beam axis
            // fades out; it ends by tapering over a few beams, never square-cut)
            const slope = lSlope[ab0] * (1 - fr) + lSlope[ab1] * fr;
            const ci = 1 / (1 + slope * slope), spec = lSpec[ab0] * (1 - fr) + lSpec[ab1] * fr;
            const tp = lTaper[ab0] * (1 - fr) + lTaper[ab1] * fr;
            const gr = 0.6 + 0.8 * (lGrain[ab0] * (1 - fr) + lGrain[ab1] * fr);
            const sig = 0.06 + 0.004 * depth;
            let al = 0, pl = 0;
            // A-lines: reverberations between the pleura and the transducer face, at
            // integer multiples of the pleural depth (concentric with the transducer),
            // each round trip ~6 dB down (amplitude x 0.5). The m-th reverberation
            // has met the pleura m times, so it needs a pleura facing the beam (spec^m):
            // a grazing pleura gives a line but no A-lines.
            for (let m = 1, amp = pleuraAmp, sp = spec; m <= 4; m++, amp *= 0.5, sp *= spec) {
              const q = (depth - m * dl) / (sig * (1 + 0.3 * (m - 1))), g = amp * Math.exp(-q * q);
              if (m === 1) pl = g * spec * tp * gr; else al += g * sp * tp;
            }
            // The line is a rough air interface, not a wire: besides the coarse
            // lateral grain it carries the system's own speckle along its length
            // (granular, of varying intensity), and it rings: a short comet-tail of
            // reverberation clutter trails just beyond it, speckled and decaying
            // over a few mm.
            const sP = spk[idx] * 1.128;
            pl *= 0.62 + 0.38 * sP;
            if (depth > dl) pl += 0.22 * pleuraAmp * spec * tp * gr * sP * Math.exp(-(depth - dl) / 0.3);
            // 'dirty' acoustic shadow beyond the air: low-level reverberation clutter
            // (~ -40 dB, below tissue) that carries the system's speckle like any echo
            // (fully developed: the PSF-convolved speckle field, mean-normalised) — no
            // smooth CG gradient and no per-beam streaks. Most of it is multiple
            // reflection off the pleura, so it follows the pleural incidence (a pleura
            // the beam grazes sends its echo away and leaves a darker, noisier shadow)
            // and fades slowly with distance beyond the line.
            const sN = spk[idx] * 1.128;
            let haze = 0.007 * (0.35 + 0.65 * spec) * (0.6 + 0.4 * Math.exp(-(depth - dl) / 3)) * sN;
            // mirror image of the tissue in front of the pleura (TEE): the beam
            // reflects off the pleura, so the echo at depth d comes from the point
            // the reflected beam reaches, i.e. the image point mirrored across the
            // reflecting plane (the pleura's tangent plane where it faces the probe
            // squarely; see mirP below). The copy replaces most of the reverberation
            // haze where it falls, so its lumen reads dark too.
            // The replica took the longer path (attenuation) and was defocused by the
            // curved reflector, so it is weaker (~ -10 dB) and laterally blurred (a
            // ~2.5 mm FWHM smear across the receiving beam), its lumen carries clutter
            // (the haze is only partly displaced), and it re-speckles at the mirror point.
            let mir = 0;
            if (mirP && depth >= dl) {
              const ddx = i - mirP[0], ddy = j - mirP[1];
              const dist = ddx * mirP[2] + ddy * mirP[3];
              if (dist > 0) {
                const fx = i - 2 * dist * mirP[2], fy = j - 2 * dist * mirP[3];
                const mx = Math.round(fx), my = Math.round(fy);
                if (mx >= 0 && mx < SW && my >= 0 && my < j) {
                  const q = my * SW + mx;
                  if (mask[q]) {
                    // fade toward the mirrored sector edges and apex, so the copy
                    // has no hard mirrored fan border
                    const mdx = mx - cx, mdy = my - apexY;
                    const eF = clamp((half - Math.abs(Math.atan2(mdx, mdy))) / 0.15, 0, 1);
                    const aF = clamp((Math.hypot(mdx, mdy) / pxPerCm - 0.3) / 0.5, 0, 1);
                    const mv = tp * (0.4 + 0.6 * ci) * Math.min(1, (depth - dl) / 0.15) * eF * eF * aF *
                      Math.min(1, dist / (0.4 * pxPerCm));
                    // receiving beam's lateral direction at this pixel, reflected into
                    // the source half-space; Gaussian taps (sigma 1.2 mm) along it
                    const pdx = i - cx, pdy = j - apexY, pr = Math.hypot(pdx, pdy) || 1;
                    let lx = pdy / pr, ly = -pdx / pr;
                    const ln = lx * mirP[2] + ly * mirP[3]; lx -= 2 * ln * mirP[2]; ly -= 2 * ln * mirP[3];
                    const stepPx = 0.04 * pxPerCm;
                    let sw = 0, sv = 0;
                    for (let t = -6; t <= 6; t++) {
                      const tx = Math.round(fx + t * stepPx * lx), ty = Math.round(fy + t * stepPx * ly);
                      if (tx < 0 || tx >= SW || ty < 0 || ty >= j) continue;
                      const qq = ty * SW + tx; if (!mask[qq]) continue;
                      const wt = Math.exp(-(t * 0.4 / 1.2) * (t * 0.4 / 1.2) / 2); sw += wt; sv += wt * lin[qq];
                    }
                    mir = mirAmp * mv * (sw > 0 ? sv / sw : lin[q]) * sN;
                    haze *= 1 - 0.45 * mv;
                  }
                }
              }
            }
            const wa = w * (0.3 + 0.7 * (lAir[ab0] * (1 - fr) + lAir[ab1] * fr)); // a partial air hit where the lung ends
            b = b * (1 - wa) + wa * (0.02 * b + (pl * (0.55 + 0.9 * spk[idx]) + al * sN + haze) * gain + mir);
          }
        }
        // subtle near-field reverberation: faint repeating echoes close to the
        // transducer (multiple internal reflections), fading fast with depth.
        if (depth < 2.4 && revbGain > 0) {
          b += revbGain * 0.012 * Math.exp(-depth / 0.8) * spk[idx];   // speckled, no fixed banding
        }
        // ... and beyond the chest wall (fundamental imaging): echoes that bounced
        // between the transducer face and the wall's layers return one wall
        // thickness W later per extra round trip, so the wall's echo pattern is
        // repeated beyond it: a speckled clutter haze over the first centimetres
        // past the wall, fading over ~2.5 cm (the apical third of the LV in the
        // apical views, the RV in the parasternal ones: the classic mimic of an
        // apical thrombus), and faint, laterally coherent bands at 2W and 3W (the
        // deep fascia / intercostal membrane repeated), varying slowly across the
        // beams. About -50 dB on this scale (20-25 dB below myocardium), strongest
        // through the apical window; harmonic imaging (revbGain) removes ~85% of it.
        // It carries the wall's own stationary speckle, read back at the matching
        // depth within the wall on the same beam, so it stays put while the probe
        // is held still.
        if (cltK > 0) { const cl = cltEnv[idx]; if (cl > 0) b += cltK * cl * spk[cltSrc[idx]] * gain; }
        // receiver noise floor: blood and echo-free regions are never digital zero —
        // a faint speckled floor (~-52 dB) that rises slightly with depth (TGC gain)
        b += 0.00012 * (0.5 + spk[idx]) * (1 + depth * 0.06) * gain;
        // log compression over the dynamic range
        b = b > 1e-9 ? 1 + Math.log10(b) * DRinv : 0;
        b = b < 0 ? 0 : b > 1 ? 1 : b;
        // persistence: exponential blend with the previous frame's grey. Applied
        // AFTER compression so it averages what is displayed, as a scanner does.
        if (pers > 0) { b = b * (1 - pers) + prevGrey[idx] * pers; prevGrey[idx] = b; }
        // image-quality sampling on the B-mode grey (pre-Doppler)
        const kind = kindBuf[idx];
        if (kind === TISSUE.MYO) { const bi = b * NB | 0; hMyo[bi < NB ? bi : NB - 1]++; nM++; sM += b; sM2 += b * b; }
        else if (kind === TISSUE.LV) { const bi = b * NB | 0; hLv[bi < NB ? bi : NB - 1]++; nL++; sL += b; sL2 += b * b; }
        let R = b * 255, Gc = b * 255, Bc = b * 245;
        const a = dalpha[idx];
        if (a > 0) {
          const c3 = idx * 3;
          R = R * (1 - a) + dcol[c3] * a;
          Gc = Gc * (1 - a) + dcol[c3 + 1] * a;
          Bc = Bc * (1 - a) + dcol[c3 + 2] * a;
        }
        data[k] = R; data[k + 1] = Gc; data[k + 2] = Bc; data[k + 3] = 255;
      }
    }
    this._computeImageQuality(hMyo, hLv, NB, nM, sM, sM2, nL, sL, sL2);
  }

  // gCNR (generalized contrast-to-noise ratio, histogram-overlap form), CNR, and
  // speckle-SNR from the rendered B-mode — a live self-validation readout of image
  // quality between myocardium (target) and LV-cavity blood (background).
  _computeImageQuality(hMyo, hLv, NB, nM, sM, sM2, nL, sL, sL2) {
    const m = this.metrics;
    if (nM < 30 || nL < 30) { m.gcnr = null; m.cnr = null; m.speckleSNR = null; return; }
    // gCNR = 1 - OVL, where OVL is the overlap area of the two normalised histograms
    let ovl = 0;
    for (let b = 0; b < NB; b++) {
      const pm = hMyo[b] / nM, pl = hLv[b] / nL;
      ovl += pm < pl ? pm : pl;
    }
    m.gcnr = clamp(1 - ovl, 0, 1);
    const muM = sM / nM, muL = sL / nL;
    const vM = Math.max(0, sM2 / nM - muM * muM), vL = Math.max(0, sL2 / nL - muL * muL);
    m.cnr = Math.abs(muM - muL) / Math.sqrt(vM + vL + 1e-9);
    const sdM = Math.sqrt(vM);
    m.speckleSNR = sdM > 1e-6 ? muM / sdM : null; // fully-developed Rayleigh speckle ~1.91
  }

  _overlays(ctx, g) {
    const SW = this.SW, SH = this.SH;
    const { ox, oy, scale, cx, apexY, pxPerCm, half } = g;
    ctx.save();
    ctx.strokeStyle = 'rgba(120,180,160,0.18)';
    ctx.fillStyle = 'rgba(150,220,190,0.65)';
    ctx.font = '10px monospace';
    ctx.lineWidth = 1;
    // a depth ruler down the right-hand side of the image (as on a scanner) with a
    // tick every centimetre and a label every 2 cm, so every depth to the bottom of
    // the field can be read. (No depth arcs across the sector: a scanner marks depth
    // only at the edge of the image, never with lines over the blood pools.)
    const W = this.canvas.width;
    const rx = Math.min(W - 4, ox + SW * scale + 18);         // ruler x (canvas px)
    const yOf = (d) => oy + (apexY + d * pxPerCm) * scale;
    ctx.strokeStyle = 'rgba(150,220,190,0.55)';
    ctx.beginPath();
    ctx.moveTo(rx, yOf(0)); ctx.lineTo(rx, yOf(this.depthCm));
    for (let d = 0; d <= this.depthCm + 1e-6; d += 1) {
      const tl = d % 2 === 0 ? 6 : 3;
      ctx.moveTo(rx - tl, yOf(d)); ctx.lineTo(rx, yOf(d));
    }
    ctx.stroke();
    if ('textAlign' in ctx) { ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; }
    for (let d = 2; d <= this.depthCm; d += 2) ctx.fillText(d + '', rx - 8, yOf(d));
    // Focal-zone marker on the depth ruler — the caret every scanner puts beside
    // it so the operator can see where the beam is narrowest.
    const fz = this._focusCm();
    if (fz > 0.5 && fz < this.depthCm) {
      const fy = yOf(fz), fx = rx + 1;
      ctx.fillStyle = 'rgba(150,220,190,0.95)';
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + 7, fy - 4);
      ctx.lineTo(fx + 7, fy + 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Resolve this frame's spectral-Doppler site onto the imaging plane: the gate
  // (PW) or CW focus is the site projected into the plane, on a beam from the
  // transducer, clamped into the sector. Records the beam-to-flow angle, which
  // is what every Doppler reading depends on (v_measured = v cos(theta)).
  // Where the colour box goes in a view with no spectral trace: on the lesion
  // the view shows (the shunt, the stenotic or regurgitant valve), else on the
  // valve the view is built around; mid-sector when none lies in the plane.
  _colourFocus(G, path, probe) {
    const L = lesionSites(path);
    L.push(({ PLAX: 'mvTips', PSAX_MV: 'mvTips', SUBCOSTAL: 'tvTips' })[this.viewName]);
    const half = this.sectorHalf;
    for (const key of L) {
      const site = key && DOPPLER_SITES[key];
      if (!site) continue;
      const ref = typeof site.ref === 'function' ? site.ref(path) : site.ref;
      const Gr = refPhases(path)[ref] || G;
      const g = siteGeometry(site, path, Gr, probe.pos, probe, half, this.depthCm, false);
      if (g.outside || g.offPlane > 1.5) continue;
      return { theta: clamp(g.box.theta, -half, half), depth: clamp(g.box.depth, 1, this.depthCm * 0.9) };
    }
    return null;
  }

  // The gate of `neutralDoppler`: its place, beam and box from the view alone, carried by
  // the probe as it is now (a view that follows a landmark: as it stands at the site's
  // reference moment, so that the beam keeps still through the beat).
  _neutralGate(G, path, probe) {
    const place = this.dopplerPlace, view = this.viewName, vw = ALL_VIEWS[view], half = this.sectorHalf;
    const key = this.dopplerSite || dopplerSites(view).find((d) => d.standard)?.key || null, site = key ? DOPPLER_SITES[key] : null;
    const n = key ? neutralGeometry(view, key) : null, held = (p) => ({ theta: clamp(p.theta, -half * 0.97, half * 0.97), depth: clamp(p.depth, 0.8, this.depthCm * 0.94) });
    this._lfocus = null; this._dGate = null;
    this._cfocus = this.colourPlace ? held(this.colourPlace) : null;
    if (!n && !place) {
      const b = NEUTRAL_BOX[view] && neutralGeometry(view, NEUTRAL_BOX[view]);
      if (b && !this._cfocus) this._cfocus = held(b.box);
      return null;
    }
    const Gr = refPhases(path)[site ? (typeof site.ref === 'function' ? site.ref(NORMAL_HEART) : site.ref) : 'S'];
    const pr = vw && vw.track && G.A ? retrack(probe, vw, G.A, Gr.A) : probe;
    const at = held(place || n), own = place ? [Math.cos(at.theta), Math.sin(at.theta), 0] : n.dir, from = place ? [0, 0, 0] : n.from;
    const world = (c) => [0, 1, 2].map((i) => c[0] * pr.dir[i] + c[1] * pr.lat[i] + c[2] * pr.normal[i]);
    const dir = world(own), off = world(from), P0 = [pr.pos[0] + off[0], pr.pos[1] + off[1], pr.pos[2] + off[2]];
    const mode = this.dopplerMode === 'PW' || this.dopplerMode === 'CW' ? this.dopplerMode : place ? 'PW' : site.mode, p = [0, 1, 2].map((i) => P0[i] + dir[i] * at.depth);
    this._dGate = { key: place ? null : key, name: place ? 'placed' : site.name, label: place ? 'sample volume placed by hand' : site.label, mode, theta: at.theta, depth: at.depth, dir, P0, p, q: p,
      angleDeg: place ? null : n.angleDeg, cosA: null, aligned: !place && n.aligned, rawAngleDeg: place ? null : n.rawAngleDeg, user: !!(place || this.dopplerSite), steep: false, offPlane: 0, outside: false,
      box: place ? at : held(n.box) };
    return this._dGate;
  }

  _resolveGate(G, path, probe) {
    if (this.neutralDoppler) return this._neutralGate(G, path, probe);
    const user = !!this.dopplerSite;
    const key = this.dopplerSite || dopplerDefault(this.viewName, path) || (ALL_VIEWS[this.viewName] || {}).doppler || null;   // (a view's own standard site)
    const site = key ? DOPPLER_SITES[key] : null;
    this._cfocus = null;
    this._lfocus = null;
    if (!site) { this._dGate = null; this._cfocus = this._colourFocus(G, path, probe); return null; }
    // A view that tracks a landmark slides the probe with the cycle; the Doppler
    // beam is set once, from where the probe sits at the site's reference phase,
    // so it stays put (and its one-cycle sweep stays cached) while the image tracks.
    const vw = ALL_VIEWS[this.viewName];
    const refOf = (st) => {
      const Gr = refPhases(path)[typeof st.ref === 'function' ? st.ref(path) : st.ref] || G;
      let P = probe.pos, pr = probe;
      if (vw && vw.track && G.A && Gr.A) {
        // (a pivoting view keeps the transducer: the reference-phase plane instead)
        const t = retrack(probe, vw, G.A, Gr.A);
        P = t.pos; if (vw.trackMode === 'pivot') pr = t;
      }
      return [Gr, P, pr];
    };
    const half = this.sectorHalf;
    // The colour box sits over the lesion the view is used for, whatever site
    // gives the trace: a lesion's own site that this view lists ahead of the trace
    // site (siteCandidates) but whose flow the beam crosses too steeply to record,
    // when the lesion lies in the slice. (The secundum ASD in the A4C: the shunt
    // crosses the beam at ~75 deg, so the trace is the mitral inflow, and the box
    // goes over the atrial septum.) An operator-placed gate keeps the box on it.
    if (!user) {
      const les = lesionSites(path);
      for (const k of siteCandidates(this.viewName, path)) {
        if (k === key) break;
        if (!les.includes(k)) continue;
        const [Gl, Pl, prl] = refOf(DOPPLER_SITES[k]);
        const b = siteGeometry(DOPPLER_SITES[k], path, Gl, Pl, prl, half, this.depthCm, false).box;
        if (Math.abs(b.off) > 1.0 || Math.abs(b.theta) > half * 0.97 || b.depth > this.depthCm * 0.94) continue;
        this._lfocus = { theta: b.theta, depth: clamp(b.depth, 1, this.depthCm * 0.9) };
        break;
      }
    }
    const [Gr, P, prRef] = refOf(site);
    // the view's standard site is recorded aligned (angling to a modified window
    // where the jet needs it); a site the operator picks is taken as the beam
    // meets it, and flagged when that is too steep to measure
    // (a user-picked site is recorded as the beam meets it, unless dopplerAlign:
    // the operator angles to a modified window, as for the standard site)
    const sg = siteGeometry(site, path, Gr, P, prRef, half, this.depthCm, (!user || !!this.dopplerAlign) && !!site.align);
    const modeDef = typeof site.mode === 'function' ? site.mode(path) : site.mode;
    const mode = this.dopplerMode === 'PW' || this.dopplerMode === 'CW' ? this.dopplerMode : modeDef;
    this._dGate = {
      key, name: site.name, label: site.label, mode, theta: sg.theta, depth: sg.depth, dir: sg.dir, P0: sg.P0,
      p: [sg.P0[0] + sg.dir[0] * sg.depth, sg.P0[1] + sg.dir[1] * sg.depth, sg.P0[2] + sg.dir[2] * sg.depth],
      q: sg.q, angleDeg: sg.angleDeg, cosA: sg.cosA, aligned: sg.aligned, rawAngleDeg: sg.rawAngleDeg, user,
      steep: sg.angleDeg > DOPPLER_MAX_ANGLE,
      offPlane: sg.offPlane, outside: sg.outside,
      box: { theta: clamp(sg.box.theta, -half, half), depth: clamp(sg.box.depth, 1, this.depthCm * 0.9) },
    };
    return this._dGate;
  }

  // Colour box (ROI) for this frame: centred on the lesion the view is used for
  // (_lfocus; an operator-placed gate: on that gate), else on the Doppler site (or mid-sector),
  // `cboxSize` of the sector wide. Sets the box Nyquist limit (capped by the PRF
  // its deepest line allows) and a modelled acquisition frame rate: each frame
  // fires the B-mode lines plus, per colour line, a packet of pulses to the box
  // bottom, so a wider or deeper box is slower.
  _colorBox(gate) {
    const half = this.sectorHalf;
    const size = clamp(this.cboxSize || 0.45, 0.15, 1);
    const bw = size * half;
    const fb = this.neutralDoppler ? this._cfocus || (gate && gate.box) : gate && gate.user ? gate.box : this._lfocus || (gate ? gate.box : this._cfocus);
    const tc = fb ? clamp(fb.theta, -half + bw, half - bw) : 0;
    const span = Math.min(this.depthCm * 0.92, 3 + 0.6 * this.depthCm * size);
    const dc = fb ? fb.depth : this.depthCm * 0.5;
    let d1 = Math.min(this.depthCm * 0.94, dc + span * 0.5);
    const d0 = Math.max(0.4, d1 - span);
    d1 = Math.min(this.depthCm * 0.94, d0 + span);
    const fD = dopF(this.freqMHz);
    const nyq = Math.min(this.nyquist, nyqLimit(d1, fD));
    const tB = 2 * this.depthCm / 154000, tC = 2 * d1 / 154000;     // s per line (c = 1540 m/s)
    const nC = Math.round(64 * bw / half), ENS = 8;
    const fps = 1 / (128 * tB + (this.colorOn ? nC * ENS * tC : 0));
    this.colorNyquist = nyq;
    this.metrics.acqFps = fps;
    this._cbox = { t0: tc - bw, t1: tc + bw, d0, d1, nyq, fps, prf: nyq * 4 * fD * 1e6 / 1540 };
    return this._cbox;
  }

  // Doppler cursor on the image: the beam line, the PW sample volume (two short
  // bars) or the CW focus mark, and the colour box outline.
  _dopplerOverlay(ctx, g) {
    const { ox, oy, scale, cx, apexY, pxPerCm } = g;
    const toXY = (th, d) => [ox + (cx + Math.sin(th) * d * pxPerCm) * scale, oy + (apexY + Math.cos(th) * d * pxPerCm) * scale];
    ctx.save();
    const b = this._cbox;
    if (this.colorOn && this.showColorBox && b) {
      ctx.strokeStyle = 'rgba(120,210,255,0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const A0 = Math.PI / 2 - b.t1, A1 = Math.PI / 2 - b.t0;
      ctx.arc(ox + cx * scale, oy + apexY * scale, b.d0 * pxPerCm * scale, A0, A1);
      ctx.lineTo(...toXY(b.t0, b.d1));
      ctx.arc(ox + cx * scale, oy + apexY * scale, b.d1 * pxPerCm * scale, A1, A0, true);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = 'rgba(150,220,255,0.85)';
      ctx.font = '10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`CF ±${Math.round(b.nyq * 100)} cm/s  PRF ${(b.prf / 1000).toFixed(1)} kHz  ${Math.round(b.fps)} Hz`, 6, 14);
    }
    const mm = this._mmOverlay;
    if (mm) {
      // the M-mode cursor (or the tissue-Doppler sample) in the sector
      const [x0, y0] = toXY(mm.a[0], mm.a[1]), [x1, y1] = toXY(mm.b[0], mm.b[1]);
      ctx.strokeStyle = 'rgba(255,225,140,0.85)';
      ctx.setLineDash([5, 3]);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.setLineDash([]);
      if (mm.gate) { const [xg, yg] = toXY(mm.gate[0], mm.gate[1]); ctx.strokeRect(xg - 4, yg - 3, 8, 6); }
    }
    const dg = (this.traceMode === 'mmode' || this.traceMode === 'tdi') ? null : this._dGate;
    if (dg && this.showDopplerCursor !== false) {
      const [x0, y0] = toXY(dg.theta, 0.2), [x1, y1] = toXY(dg.theta, this.depthCm * 0.94);
      ctx.strokeStyle = 'rgba(235,235,235,0.55)';
      ctx.setLineDash([2, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.setLineDash([]);
      const nx = Math.cos(dg.theta), ny = -Math.sin(dg.theta);     // across the beam (screen)
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 1.5;
      if (dg.mode === 'PW') {
        for (const s of [-0.18, 0.18]) {
          const [xs, ys] = toXY(dg.theta, dg.depth + s);
          ctx.beginPath(); ctx.moveTo(xs - nx * 6, ys - ny * 6); ctx.lineTo(xs + nx * 6, ys + ny * 6); ctx.stroke();
        }
      } else {
        const [xs, ys] = toXY(dg.theta, dg.depth);
        ctx.beginPath();
        ctx.moveTo(xs, ys - 5); ctx.lineTo(xs + 4, ys); ctx.lineTo(xs, ys + 5); ctx.lineTo(xs - 4, ys); ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Project each structure's 3D centroid onto the sector and label it, but only
  // for structures the imaging plane actually cuts through.
  _labels(ctx, g, G, path, probe) {
    const items = [
      ['LV', G.lv.c], ['RV', G.rv.c], ['LA', G.la.c], ['RA', G.ra.c], ['Ao', G.aorta.c],
      ['MV', VALVE_DEFS.mitral.c], ['TV', VALVE_DEFS.tricuspid.c], ['AV', VALVE_DEFS.aortic.c],
      ...EXTRA_LABELS,
    ];
    if (G.A && G.A.cs) items.push(['CS', G.A.cs[1].b]);
    // subcostal: the liver is the near-field acoustic window along the beam
    if (this.viewName === 'SUBCOSTAL') items.push(['Liver', [probe.pos[0] + probe.dir[0] * 3.2, probe.pos[1] + probe.dir[1] * 3.2, probe.pos[2] + probe.dir[2] * 3.2]]);
    // suprasternal: the ascending aorta, the arch summit and the RPA where the plane cuts it
    if (this.viewName === 'SSN') {
      items.push(['Asc Ao', LM.AO_ASC_TOP], ['Arch', LM.AO_ARCH_MID]);
      if (G.A && G.A.pa) {
        // (the RPA is its first two branch segments: the dip onto the LA roof, then to the hilum)
        const off = (q) => (q[0] - probe.pos[0]) * probe.normal[0] + (q[1] - probe.pos[1]) * probe.normal[1] + (q[2] - probe.pos[2]) * probe.normal[2];
        for (const [a, b] of G.A.pa.branch.slice(0, 2)) {
          const oa = off(a), ob = off(b);
          if (oa * ob < 0) { const t = oa / (oa - ob); items.push(['RPA', [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]]); break; }
        }
      }
    }
    // aortic-valve short axis: name the three cusps (R/L/N-coronary) at their centroids
    if (this.viewName === 'PSAX_AV') for (const c of AORTIC_CUSPS) items.push([c.name, c.p]);
    // LAA view: label the appendage body (mid-lobe of the appendage chain)
    if (this.viewName === 'MELAA' && G.A && G.A.la.aa && G.A.la.aa.length) {
      const s = G.A.la.aa[Math.floor(G.A.la.aa.length / 2)];
      items.push(['LAA', [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2, (s.a[2] + s.b[2]) / 2]]);
    } else if (this.viewName === 'A2C' && G.A && G.A.la.aa) {
      const s = G.A.la.aa[1];
      items.push(['LAA', [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2, (s.a[2] + s.b[2]) / 2]]);
    }
    // optional per-view whitelist: only label structures expected in this view
    const whitelist = this.viewName ? VIEW_WHITELIST[this.viewName] : null;
    ctx.save();
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (const [name, c] of items) {
      if (whitelist && !whitelist.includes(name)) continue;     // not expected in this view
      const rx = c[0] - probe.pos[0], ry = c[1] - probe.pos[1], rz = c[2] - probe.pos[2];
      const along = rx * probe.dir[0] + ry * probe.dir[1] + rz * probe.dir[2];
      const lat = rx * probe.lat[0] + ry * probe.lat[1] + rz * probe.lat[2];
      const nrm = rx * probe.normal[0] + ry * probe.normal[1] + rz * probe.normal[2];
      if (along <= 0.3 || along > this.depthCm) continue;      // out of depth
      if (Math.abs(Math.atan2(lat, along)) > this.sectorHalf * 0.96) continue; // out of sector
      // plane-cut test: a structure whitelisted for the active view is expected
      // in-plane, so allow a looser out-of-plane tolerance (chambers are large
      // and their centroid can sit a little off the exact scan plane).
      const nrmTol = (whitelist && whitelist.includes(name)) ? 1.7 : 0.8;
      if (Math.abs(nrm) > nrmTol) continue;                     // plane doesn't truly cut it
      const rpix = Math.hypot(along, lat) * g.pxPerCm;
      const theta = Math.atan2(lat, along);
      const bx = g.cx + Math.sin(theta) * rpix;
      const by = g.apexY + Math.cos(theta) * rpix;
      const px = g.ox + bx * g.scale, py = g.oy + by * g.scale;
      const w = ctx.measureText(name).width + 8;
      ctx.fillStyle = 'rgba(8,14,22,0.62)';
      ctx.fillRect(px - w / 2, py - 8, w, 16);
      ctx.fillStyle = 'rgba(120,230,255,0.95)';
      ctx.textAlign = 'center';
      ctx.fillText(name, px, py + 1);
    }
    ctx.restore();
  }

  _computeMetrics(G, path, peakSpeed, peakFlow) {
    const vol = (r) => (4 / 3) * Math.PI * r[0] * r[1] * r[2];
    // the two fixed-phase geometries only depend on `path`; memoise them and
    // recompute only when the path/pathology object identity changes.
    if (path !== this._lastMetricsPath) {
      this._ged = geometryAt(0.0, path);   // end-diastole
      // end-systole = the circulation's minimum-volume instant (not a fixed phase)
      this._ges = geometryAt(hemoSummary(path).tMinVol, path);
      this._lastMetricsPath = path;
      this._peakVelMax = 0;                 // reset the peak-velocity tracker
    }
    const ged = this._ged, ges = this._ges;
    const edv = vol(ged.lv.r), esv = vol(ges.lv.r);
    // LVIDd / LVIDs and the effusion depth are the report's own calipers
    // (report.js lvLinear / effusionDepth), handed in once per case by the UI as
    // `modelMeasures` (too costly to measure per frame); '—' until they arrive.
    const mm = this.modelMeasures && this.modelMeasures.path === path ? this.modelMeasures : null;
    this.metrics.lvidd = mm ? mm.lvidd : null;
    this.metrics.lvids = mm ? mm.lvids : null;
    this.metrics.ef = edv > 0 ? ((edv - esv) / edv) * 100 : null;
    // MAPSE — mitral annular plane systolic excursion (mm): the LV base descends
    // toward the fixed apex in systole (apex-anchored contraction). Normal ≥ 10 mm;
    // a longitudinal-function marker reduced in DCM / infarction.
    const annED = ged.lv.c[1] + ged.lv.r[1], annES = ges.lv.c[1] + ges.lv.r[1];
    this.metrics.mapse = (annED - annES) * 10; // cm → mm
    // Peak V: a case with a lesion jet shows that jet's cycle peak from the model
    // (the value the CW trace, the PASP and the report use), whatever the frame;
    // otherwise the fastest flow in this frame's plane, labelled 'this frame'.
    const lp = lesionPeak(G.hemo, path);
    const pk = lp ? lp.v : (peakSpeed > 0.1 ? peakSpeed : null);
    this.metrics.peakVel = pk;
    this.metrics.peakGrad = pk != null ? 4 * pk * pk : null; // simplified Bernoulli
    this.metrics.peakCycle = !!lp;
    this.metrics.peakLabel = lp ? lp.label + ', cycle peak'
      : (pk != null ? (FLOW_LABELS[peakFlow] || 'flow') + ', this frame' : null);
    this.metrics.effusion = path.effusion ? (mm ? mm.effusion : null) : null;

    // --- severity grading (BSE/ASE valve thresholds), surfaced to the UI ---
    // Grade off the peak jet velocity seen since the pathology last changed: the
    // per-frame peak dips when the jet isn't firing, so the max over the cycle is
    // what the grade should reflect. Deterministic per case.
    if (peakSpeed > this._peakVelMax) this._peakVelMax = peakSpeed;
    const pv = this._peakVelMax;
    // regurgitations/shunts carry a severity grade (mild/moderate/severe); default
    // severe so single-severity presets are unchanged. AS/PS self-grade off velocity.
    const gr = (path.grade === 'mild' || path.grade === 'moderate' || path.grade === 'severe') ? path.grade : 'severe';
    let severity = null, severityLabel = null;
    if (path.aorticStenosis) {
      // grade off the model's continuity peak (what a CW sweep captures) rather than
      // the plane-dependent 2-D sample, so the band is robust to the imaging window.
      const av = Math.max(pv, (G.hemo && G.hemo.vAoPeak) || 0);
      // peak velocity bands (peak gradient 4v^2: <20 / 20-39 / 40-59 / >=60 mmHg)
      if (av >= 5.0) severity = 'very severe';
      else if (av >= 4.0) severity = 'severe';
      else if (av >= 3.0) severity = 'moderate';
      else if (av >= 2.5) severity = 'mild';
      if (severity) severityLabel = severity + ' AS';
    } else if (path.pulmonaryStenosis || path.pulmonicStenosis || path.ps) {
      if (pv > 4) severity = 'severe';
      else if (pv >= 3) severity = 'moderate';
      else if (pv > 0.1) severity = 'mild';
      if (severity) severityLabel = severity + ' PS';
    } else if (path.mr) {            // graded by regurgitant fraction in the model
      severity = gr; severityLabel = gr + ' MR';
    } else if (path.tr) {
      severity = gr; severityLabel = gr + ' TR';
    } else if (path.vsd || path.asd) {
      // a ~1 cm VSD with a ~4.5 m/s jet is restrictive, never 'large' (a large VSD is
      // non-restrictive and overloads the LA/LV; this circulation has no Qp:Qs)
      const sl = shuntLabel(path);
      severity = sl.severity; severityLabel = sl.label;
    } else if (path.mitralStenosis) {
      // graded by the modelled diastolic mean gradient / valve area
      severity = gr; severityLabel = gr + ' MS';
    }
    // normal / effusion / dcm: severity null (dcm severity comes from EF in the UI)
    this.metrics.severity = severity;
    this.metrics.severityLabel = severityLabel;
    // estimated PA systolic pressure from the peak TR jet: PASP = 4·V_TR² + RAP.
    // Use the model's TR jet velocity (what a CW sweep captures) rather than the
    // plane-dependent 2-D sample. RAP is read off the modelled IVC (size + sniff
    // collapse), so the estimate agrees with the plethoric IVC of TR / PH.
    const vTR = (G.hemo && G.hemo.vTRPeak) || 0;
    if (vTR > 1.5) {            // (TR, or the functional TR of severe MS)
      const rap = rapEstimate(G.A.ivc);
      this.metrics.pasp = 4 * vTR * vTR + rap;
    } else {
      this.metrics.pasp = null;
    }
  }

  // Spectral Doppler over one cardiac cycle at the resolved site (_resolveGate).
  // PW reads a small sample volume at the gate; CW reads EVERY velocity along
  // the whole beam (its envelope is the maximum along the line). Both measure
  // only the component along the beam (v cos theta), and PW wraps (aliases)
  // above its Nyquist limit, set by the PRF the gate depth allows. The display
  // is a greyscale power spectrum: laminar PW is a thin bright band with a dark
  // window under it, turbulent flow and CW fill toward the baseline.
  _spectral(G, path, probe) {
    if (!this.sctx) return;
    // the trace panel's other modes: M-mode and tissue Doppler
    this._mmOverlay = null;
    const neutral = this.neutralDoppler, volumes = this.beatVolumes;
    if (neutral) { /* spectral Doppler only: the other two write their findings on the trace */ } else if (this.traceMode === 'mmode') { this._mmode(G, path, probe); return; }
    if (!neutral && this.traceMode === 'tdi') { this._tdi(G, path, probe); return; }
    const ctx = this.sctx;
    const W = this.spectral.width, H = this.spectral.height;
    const plotH = Math.max(20, Math.round(H * 0.84));
    const step = 2;
    const cols = Math.min(1024, Math.ceil(W / step));
    const gate = this._dGate;
    if (!gate) {
      ctx.fillStyle = '#04060a';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(150,200,240,0.6)';
      ctx.font = '10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('No standard spectral Doppler trace in this view', 6, plotH * 0.5);
      ctx.fillText('(no site the beam meets within ' + DOPPLER_MAX_ANGLE + '° of the flow)', 6, plotH * 0.5 + 13);
      this._drawEcg(ctx, W, H, plotH, G);
      this.spectralData = { mode: null, site: null, cols: 0, vs: new Float32Array(0) };
      return;
    }
    const mode = gate.mode;
    const fD = dopF(this.freqMHz);
    const P = gate.P0 || probe.pos, dir = gate.dir;
    // The sweep is cached: a view that tracks a landmark moves the probe a
    // little every frame, and re-sampling a cycle per frame is far too slow, so
    // it is redone only when the beam moves by more than ~1.5 deg or 3 mm.
    const key = [mode, gate.key, cols, this.depthCm, neutral ? 'n' : '', volumes ? Object.values(volumes).join() : ''].join('|');
    let S = this._specCache;
    const moved = !S || Math.hypot(gate.p[0] - S.p[0], gate.p[1] - S.p[1], gate.p[2] - S.p[2]) > 0.3 ||
      dir[0] * S.dir[0] + dir[1] * S.dir[1] + dir[2] * S.dir[2] < 0.99966;
    if (!S || S.key !== key || S.path !== path || moved) {
      S = this._specCache = this._sweep(path, P, dir, gate, mode, cols, key);
      S.p = gate.p.slice(); S.dir = dir.slice();
    }
    // ---- spectral envelope (per column, each direction) ----
    // CW: the fastest scatterer on the beam, smoothed in time by the analysis
    // window (~8 ms Gaussian, as the FFT window of a scanner smooths it), so the
    // onset ramps over tens of ms. PW: the modal velocity of the sample volume.
    // The scale and the peak readout are both taken from this same envelope,
    // which is also what the bright edge of the trace is drawn on.
    if (!S.env || S.envMode !== mode) {
      const eP = new Float32Array(cols), eN = new Float32Array(cols), vP = new Float32Array(cols), vN = new Float32Array(cols);
      for (let c = 0; c < cols; c++) {
        let mp = 0, mn = 0, rp = 0, rn = 0;
        for (let k = S.start[c]; k < S.start[c + 1]; k++) {
          const v = S.v[k];
          if (v > mp) { mp = v; rp = S.t[k]; } else if (-v > mn) { mn = -v; rn = S.t[k]; }
        }
        eP[c] = mp; eN[c] = mn; vP[c] = rp; vN[c] = rn;
      }
      if (mode === 'CW') {
        const sig = Math.max(0.6, 0.008 / (this.rrSec || 0.833) * cols), R = Math.ceil(2.5 * sig);
        const wk = []; let ws = 0;
        for (let i = -R; i <= R; i++) { const w = Math.exp(-0.5 * (i / sig) * (i / sig)); wk.push(w); ws += w; }
        const sm = (a) => { const o = new Float32Array(cols); for (let c = 0; c < cols; c++) { let t = 0; for (let i = -R; i <= R; i++) t += wk[i + R] * a[(c + i + cols) % cols]; o[c] = t / ws; } return o; };
        S.envP = sm(eP); S.envN = sm(eN);
      } else { S.envP = eP; S.envN = eN; }
      S.varP = vP; S.varN = vN;
      let pm = 0, nm = 0;
      for (let c = 0; c < cols; c++) { pm = Math.max(pm, S.envP[c]); nm = Math.max(nm, S.envN[c]); }
      S.envPosMax = pm; S.envNegMax = nm; S.env = true; S.envMode = mode;
    }
    // PW velocity scale: set to fit the signal (as the sonographer would), but
    // never above the Nyquist limit the PRF allows at the gate depth, so flow
    // faster than that limit wraps around (aliases)
    const nyqMax = nyqLimit(gate.depth, fD);
    const fit = [0.4, 0.6, 0.8, 1.0, 1.2, 1.5, 2.0, 2.5, 3.0].find((x) => x >= 1.25 * Math.max(S.posMax, S.negMax)) || 3.0;
    const nyqPW = this.pwNyquist ? (neutral ? Math.min(nyqMax, this.pwNyquist) : this.pwNyquist) : Math.min(nyqMax, neutral ? NEUTRAL_PW : fit);
    // ---- scale and baseline ----
    // CW: the baseline is placed so each direction gets the share of the plot
    // its envelope needs (at least a quarter when both carry real flow: MR with
    // its inflow), and the scale so the whole envelope fits inside with ~10 %
    // headroom (no clipping at the edge).
    let fTop, kpx;
    if (neutral) { fTop = 0.5; kpx = plotH * 0.5 / (mode === 'PW' ? nyqPW : this.cwScale); }
    else if (mode === 'PW') {
      // PW: the baseline sits mid-plot. A one-way signal faster than the Nyquist
      // limit gets the baseline shifted (as the sonographer does), which gives that
      // direction up to twice the limit, when the whole signal then fits (the
      // ~1.3 m/s shunt of a secundum ASD at a 13 cm subcostal gate, limit ~1.1 m/s);
      // a jet faster than that still wraps: CW. Not with an operator-set scale.
      fTop = 0.5; kpx = plotH * 0.5 / nyqPW;
      const big = Math.max(S.posMax, S.negMax), small = Math.min(S.posMax, S.negMax);
      const need = (v) => (v > 0.03 ? v * 1.1 + 0.08 : 0.04);          // room a direction needs (band + headroom)
      if (!this.pwNyquist && big > nyqPW && need(big) + need(small) <= 2 * nyqPW) {
        // (flow above the baseline also keeps clear of the header line at the top, as far as the other direction allows)
        const up = S.posMax >= S.negMax;
        fTop = Math.max(need(big) / (2 * nyqPW), up ? Math.min(big / (2 * nyqPW) + 14 / plotH, 1 - need(small) / (2 * nyqPW)) : 0);
        if (!up) fTop = 1 - fTop;
      }
    }
    else {
      const pe = Math.max(S.envPosMax, 0.05), ne = Math.max(S.envNegMax, 0.05);
      if (pe > 0.25 && ne > 0.25) fTop = clamp(pe / (pe + ne), 0.25, 0.75);
      else fTop = pe < ne ? 0.24 : 0.76;
      const head = 1.12;
      // flow above the baseline keeps clear of the header line at the top
      const hdr = fTop > 0.5 ? 13 : 0;
      kpx = Math.min((fTop * plotH - hdr) / (head * Math.max(pe, 0.3)), (1 - fTop) * plotH / (head * Math.max(ne, 0.3)));
    }
    const zeroY = fTop * plotH;
    const vTop = zeroY / kpx, vBot = -(plotH - zeroY) / kpx;                                      // display range
    const scale = mode === 'PW' ? nyqPW : (S.envNegMax > S.envPosMax ? -vBot : vTop);
    // ---- power spectrum raster (cols x plotH) ----
    const NP = cols * plotH;
    if (!this._specP || this._specP.length < NP) this._specP = new Float32Array(NP);
    const Pw = this._specP; Pw.fill(0, 0, NP);
    const dv = 1 / kpx;                                  // m/s per row
    const vMid = (vTop + vBot) / 2;                      // (0 unless the PW baseline is shifted)
    const wrap = (u) => (mode === 'PW' ? u - 2 * nyqPW * Math.round((u - vMid) / (2 * nyqPW)) : u);
    const addAt = (c, u, w) => {
      const uu = wrap(u);
      if (uu > vTop || uu < vBot) return;
      const r = Math.min(plotH - 1, Math.max(0, Math.round((vTop - uu) / dv)));
      Pw[r * cols + c] += w;
    };
    let wrapped = 0;
    for (let c = 0; c < cols; c++) {
      for (let k = S.start[c]; k < S.start[c + 1]; k++) {
        const v = S.v[k], w = S.w[k], vr = S.t[k], av = Math.abs(v), sg = v < 0 ? -1 : 1;
        if (av < 0.03) continue;
        if (mode === 'PW' && (v > vTop + 1e-9 || v < vBot - 1e-9)) wrapped++;
        if (mode === 'PW') {
          // spectral band: laminar = narrow band just below the modal velocity
          // (dark window beneath); disturbed flow broadens it toward the baseline
          const lo = Math.max(0, av * (0.86 - 0.71 * vr) - 0.03), hi = av + 0.035 + 0.06 * vr;
          const n = Math.max(2, Math.ceil((hi - lo) / (dv * 0.7)));
          for (let i = 0; i <= n; i++) {
            const u = lo + (hi - lo) * i / n, t = (u - lo) / (hi - lo + 1e-9);
            addAt(c, sg * u, w * (0.35 + 0.65 * t) * (u > av ? Math.max(0, 1 - (u - av) / (hi - av + 1e-9)) : 1) / n * 6);
          }
        } else {
          // CW: each scatterer on the beam adds a line at its own velocity,
          // broadened inward (toward the baseline) by its variance
          const so = 0.02, si = 0.04 + 0.1 * vr;
          const n0 = Math.ceil(2.5 * si / dv), n1 = Math.ceil(2.5 * so / dv);
          for (let i = -n0; i <= n1; i++) { const d = i * dv, u = av + d; if (u > 0) addAt(c, sg * u, 0.12 * w * Math.exp(-(d / (d < 0 ? si : so)) * (d / (d < 0 ? si : so)))); }
        }
      }
      if (mode === 'CW') {
        // the CW envelope: a dense bright edge over the outer ~13 % at the
        // instantaneous maximum, a softer fill toward the baseline beneath it
        for (const sg of [1, -1]) {
          const e = sg > 0 ? S.envP[c] : S.envN[c];
          if (e < 0.08) continue;
          const vr = sg > 0 ? S.varP[c] : S.varN[c];
          const nr = Math.ceil(e / dv), B = 2.2;
          for (let i = 0; i <= nr; i++) {
            const u = i * dv, f = u / e;
            let w;
            if (f >= 0.87) w = B * (0.65 + 0.35 * (f - 0.87) / 0.13);
            else w = B * (0.025 + 0.045 * vr) * (0.3 + 0.7 * Math.pow(f / 0.87, 1.6));
            addAt(c, sg * Math.min(u, e), w);
          }
          const ro = 0.022 + 0.02 * vr;                    // the edge's soft outer roll-off
          for (let i = 1; i * dv < 2.5 * ro; i++) addAt(c, sg * (e + i * dv), B * Math.exp(-((i * dv) / ro) * ((i * dv) / ro)));
        }
      }
    }
    // normalise on a high percentile, add speckle (exponential power) and a
    // receiver-noise floor, log-compress over ~32 dB
    let pref = 0;
    { const sample = []; for (let i = 0; i < NP; i += 7) if (Pw[i] > 0) sample.push(Pw[i]);
      sample.sort((a, b) => a - b); pref = sample.length ? sample[Math.floor(sample.length * 0.97)] : 1; }
    // the plotted envelope, read back off the raster: per column the outermost
    // row holding >= 5 % of that column's maximum
    let rasterPos = 0, rasterNeg = 0;
    for (let c = 0; c < cols; c++) {
      let mx = 0;
      for (let r = 0; r < plotH; r++) mx = Math.max(mx, Pw[r * cols + c]);
      if (mx <= 0) continue;
      for (let r = 0; r < plotH; r++) if (Pw[r * cols + c] >= 0.05 * mx) { rasterPos = Math.max(rasterPos, vTop - r * dv); break; }
      for (let r = plotH - 1; r >= 0; r--) if (Pw[r * cols + c] >= 0.05 * mx) { rasterNeg = Math.max(rasterNeg, -(vTop - r * dv)); break; }
    }
    if (!this._specImg || this._specImg.width !== W || this._specImg.height !== H) this._specImg = ctx.createImageData(W, H);
    const img = this._specImg, d = img.data;
    const DR = 32, gain = this.gain || 1;
    for (let r = 0; r < H; r++) {
      for (let x = 0; x < W; x++) {
        const o = (r * W + x) * 4;
        let I = 0;
        if (r < plotH) {
          const c = Math.min(cols - 1, (x / step) | 0);
          const u = hash01(c * 7 + (x & 1), r);
          const p = (Pw[r * cols + c] / pref) * gain * (-Math.log(1 - 0.995 * u)) + 0.0015 * hash01(r * 13 + 5, c * 3 + x);
          I = (10 * Math.log10(p + 1e-9) + DR) / DR;
          I = I < 0 ? 0 : I > 1 ? 1 : I;
        }
        d[o] = 4 + I * 232; d[o + 1] = 6 + I * 236; d[o + 2] = 10 + I * 240; d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // ---- overlays: grid + velocity labels, baseline, cursor, readouts ----
    ctx.font = '9px monospace';
    const gstep = [0.2, 0.5, 1, 2].find((s) => s * kpx >= 13) || 2;   // label spacing >= 13 px
    ctx.lineWidth = 1;
    for (let v = -Math.floor(-vBot / gstep) * gstep; v <= vTop + 1e-6; v += gstep) {
      if (Math.abs(v) < 1e-6) continue;
      const y = zeroY - v * kpx;
      if (y < 4 || y > plotH - 2) continue;
      ctx.strokeStyle = 'rgba(90,130,170,0.18)';
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W - 30, y); ctx.stroke();
      ctx.fillStyle = 'rgba(150,200,240,0.75)';
      ctx.textAlign = 'right';
      ctx.fillText((v > 0 ? '+' : '') + v.toFixed(1), W - 3, y + 3);
    }
    ctx.strokeStyle = 'rgba(140,190,230,0.6)';
    ctx.beginPath(); ctx.moveTo(0, zeroY); ctx.lineTo(W, zeroY); ctx.stroke();
    const nb = S.nb || 1;
    ctx.strokeStyle = 'rgba(255,90,77,0.8)';
    // (the cursor at the frame's time in the cycle: timeOfPhase, the identity at 72 bpm)
    const tNow = ((timeOfPhase(G.phase, path) % 1) + 1) % 1;
    // (a breath of several beats: the cursor sits in the beat the B-mode is
    // playing — G.beat, the rhythm engine's count, on the same breath)
    const beatNo = G.beat ?? this.beat, bNow = nb > 1 && beatNo != null ? ((beatNo % nb) + nb) % nb : -1;
    for (let b = 0; b < nb; b++) {
      if (bNow >= 0 && b !== bNow) continue;
      const cxp = (tNow + b) / nb * W;
      ctx.beginPath(); ctx.moveTo(cxp, 0); ctx.lineTo(cxp, H); ctx.stroke();
    }
    if (nb > 1 && !neutral) {                       // respiratory phase of each beat
      ctx.fillStyle = 'rgba(170,215,245,0.75)';
      ctx.textAlign = 'center';
      ctx.font = '9px monospace';
      for (let b = 0; b < nb; b++) ctx.fillText(specBeats(path)[b].resp === 'insp' ? 'insp' : 'exp', (b + 0.5) / nb * W, plotH - 4);
      ctx.font = '10px monospace';
    }
    ctx.textAlign = 'left';
    // readouts sit on a dark backing so the trace never runs through them
    const label = (t, x, y, col, font, align = 'left') => {
      ctx.font = font; ctx.textAlign = align;
      const w = ctx.measureText ? (ctx.measureText(t).width || 0) : 0;
      ctx.fillStyle = 'rgba(4,6,10,0.72)';
      ctx.fillRect(align === 'right' ? x - w - 2 : x - 2, y - 9, w + 4, 11);
      ctx.fillStyle = col; ctx.fillText(t, x, y);
    };
    label(neutral ? `${mode}  ${gate.name}  m/s` : `${mode}  ${gate.name}  θ ${Math.round(gate.angleDeg)}°  m/s`, 4, 10, 'rgba(170,215,245,0.95)', '9px monospace');
    // (a CW trace above the baseline: the flag goes below it, clear of the envelope;
    // so do the two lines of a PW trace whose baseline is shifted down the plot)
    let y2 = fTop > 0.5 ? (mode === 'CW' ? plotH - 4 : plotH - (gate.steep || gate.aligned ? 15 : 4)) : 21;
    if (gate.steep) {
      // an operator-placed site the beam crosses too steeply: the trace is shown
      // but flagged, since v cos(theta) under-reads the flow
      label(`θ > ${DOPPLER_MAX_ANGLE}°: velocity underestimated`, 4, y2, 'rgba(255,95,80,0.98)', '600 10px monospace');
      y2 += 11;
    } else if (gate.aligned && !neutral) {
      label(`aligned: modified window (view θ ${Math.round(gate.rawAngleDeg)}°)`, 4, y2, 'rgba(150,200,240,0.8)', '9px monospace');
      y2 += 11;
    }
    if (mode === 'PW') label(`Nyquist ±${nyqPW.toFixed(2)}${fTop !== 0.5 ? ' (baseline shifted)' : ''}  gate ${gate.depth.toFixed(1)} cm`, 4, y2, 'rgba(150,200,240,0.8)', '9px monospace');
    // peak readout: from the same envelope the trace's edge is drawn on; PW only
    // when it is not aliased
    // (an aliased direction has no readable peak: the other one keeps its own)
    const pOk = mode !== 'PW' || S.envPosMax <= vTop + 1e-9, nOk = mode !== 'PW' || S.envNegMax <= -vBot + 1e-9;
    let peak = 0, sign = 1;
    if (nOk && (!pOk || S.envNegMax >= S.envPosMax)) { peak = S.envNegMax; sign = -1; } else if (pOk) { peak = S.envPosMax; }
    const aliased = mode === 'PW' && wrapped > 0;
    if (aliased && !neutral) label('aliased above Nyquist: use CW', W - 34, plotH - 3, 'rgba(255,190,110,0.95)', '600 10px monospace', 'right');
    if (peak > 0.12 && !neutral) {                   // (measuring it is the learner's work)
      const py = zeroY - sign * peak * kpx;
      ctx.strokeStyle = 'rgba(255,210,90,0.6)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W - 30, py); ctx.stroke();
      ctx.setLineDash([]);
      // the label goes on the side of the line away from the trace
      label('peak ' + peak.toFixed(1) + ' m/s', W - 34, sign > 0 ? Math.max(10, py - 3) : Math.min(plotH - 2, py + 11), 'rgba(255,225,140,0.95)', '600 10px monospace', 'right');
    }
    this._drawEcg(ctx, W, H, plotH, G, nb);
    this.spectralData = {
      mode, site: gate.key, label: gate.label, angleDeg: gate.angleDeg, cols, vs: S.vs.slice(0, cols),
      nyq: mode === 'PW' ? nyqPW : null, scale, baseline: fTop, wrapped, aliased,
      peak, peakSign: sign, posMax: S.posMax, negMax: S.negMax, beats: nb,
      // what is drawn: the per-column envelope in each direction, the display
      // limits, and the envelope read back off the raster (outermost row >= 5 %)
      envPos: S.envP.slice(0, cols), envNeg: S.envN.slice(0, cols), vTop, vBot,
      envMax: Math.max(rasterPos, rasterNeg), envSign: rasterNeg >= rasterPos ? -1 : 1,
      aligned: !!gate.aligned, steep: !!gate.steep, rawAngleDeg: gate.rawAngleDeg, rrSec: this.rrSec || 0.833,
    };
  }

  // Sector coordinates (angle, depth) of a world point for the overlays.
  _polar(probe, q) {
    const P = probe.pos, r0 = q[0] - P[0], r1 = q[1] - P[1], r2 = q[2] - P[2];
    const al = r0 * probe.dir[0] + r1 * probe.dir[1] + r2 * probe.dir[2], la = r0 * probe.lat[0] + r1 * probe.lat[1] + r2 * probe.lat[2];
    return [Math.atan2(la, al), Math.hypot(al, la)];
  }

  // M-mode: depth (down) against time (two beats; three with a sniff for the IVC)
  // along the view's chosen line, in the trace panel. The sweep is cached like a
  // spectral sweep. Readouts: annular excursion (TAPSE / MAPSE) or the IVC's
  // maximum and minimum diameter and collapse, each read off the trace itself
  // (mmodeRead), and a two-point caliper (depth and time differences).
  _mmode(G, path, probe) {
    const ctx = this.sctx, W = this.spectral.width, H = this.spectral.height;
    const plotH = Math.max(20, Math.round(H * 0.84));
    const lines = MMODE_LINES[this.viewName] || [];
    const pick = lines.find((l) => l[0] === this.mmodeKey) || lines[0] || ['beam', 'central beam'];
    const key = pick[0], ck = [this.viewName, key, this.depthCm, W, plotH].join('|');
    let S = this._mmCache;
    const moved = !S || Math.hypot(probe.pos[0] - S.pp[0], probe.pos[1] - S.pp[1], probe.pos[2] - S.pp[2]) > 1.0 ||
      probe.dir[0] * S.pd[0] + probe.dir[1] * S.pd[1] + probe.dir[2] * S.pd[2] < 0.99966;
    if (!S || S.ck !== ck || S.path !== path || moved) {
      const ln = mmodeLine(this.viewName, key, path, probe);
      const win = key === 'ivc' || ln.anatomical;            // a window about the landmark, or the whole beam
      const d0 = win ? Math.max(0, ln.depth - 3.2) : 0.5, d1 = win ? ln.depth + 3.2 : this.depthCm;
      // rows decoupled from the plot height: at least one per 0.8 mm of depth
      const cols = Math.max(40, Math.min(240, W >> 1)), rows = Math.max(40, Math.min(260, Math.max(plotH, Math.ceil((d1 - d0) / 0.08))));
      S = mmodeSweep(ln, path, cols, rows, d0, d1);
      S.read = key === 'tapse' || key === 'mapse' || key === 'ivc' || key === 'lv' || key === 'ao' ? mmodeRead(S) : null;
      S.ck = ck; S.path = path; S.pp = probe.pos.slice(); S.pd = probe.dir.slice(); S.line = ln; S.img = null;
      this._mmCache = S;
    }
    const ln = S.line, { cols, rows, d0, d1, nb } = S;
    this._mmOverlay = { a: this._polar(probe, [ln.P[0] + ln.dir[0] * Math.max(d0, 0.2), ln.P[1] + ln.dir[1] * Math.max(d0, 0.2), ln.P[2] + ln.dir[2] * Math.max(d0, 0.2)]),
      b: this._polar(probe, [ln.P[0] + ln.dir[0] * d1, ln.P[1] + ln.dir[1] * d1, ln.P[2] + ln.dir[2] * d1]) };
    if (!S.img || S.img.width !== W || S.img.height !== plotH) {
      const img = ctx.createImageData(W, plotH), px = img.data;
      for (let y = 0; y < plotH; y++) {
        const r = Math.min(rows - 1, (y * rows / plotH) | 0);
        for (let x = 0; x < W; x++) {
          const c = Math.min(cols - 1, (x * cols / W) | 0), i = c * rows + r, t = S.t[i];
          // speckle from the tissue's own scatterers (mmodeSweep), smoothed over
          // the axial pulse length within the same tissue: streaks that follow
          // the walls, not a fixed screen texture
          let a = S.sp[i], na = 1;
          if (r > 0 && S.t[i - 1] === t) { a += 0.6 * S.sp[i - 1]; na += 0.6; }
          if (r < rows - 1 && S.t[i + 1] === t) { a += 0.6 * S.sp[i + 1]; na += 0.6; }
          const n = Math.min(1.6, a / na), g0 = MM_GREY[t] ?? 0.3;
          const g = Math.max(0, Math.min(255, 255 * g0 * (g0 < 0.1 ? 0.4 + 0.8 * n : 0.45 + 0.75 * n)));
          const o = (y * W + x) * 4;
          px[o] = g; px[o + 1] = g; px[o + 2] = g * 0.96; px[o + 3] = 255;
        }
      }
      S.img = img;
    }
    ctx.putImageData(S.img, 0, 0);
    const yOf = (d) => (d - d0) / (d1 - d0) * plotH, rr = this.rrSec || 0.833;
    // depth scale (cm) on the right
    ctx.font = '9px monospace'; ctx.textAlign = 'right';
    for (let d = Math.ceil(d0); d < d1; d++) {
      const y = yOf(d);
      ctx.fillStyle = 'rgba(200,225,245,0.8)'; ctx.fillRect(W - 5, y, 5, 1);
      if ((d - Math.ceil(d0)) % 2 === 0 && y > 12 && y < plotH - 4) ctx.fillText(String(ln.anatomical || key === 'ivc' ? d - Math.ceil(d0) : d), W - 7, y + 3);
    }
    const label = (t, x, y, col, font = '9px monospace', align = 'left') => {
      ctx.font = font; ctx.textAlign = align;
      const w = ctx.measureText ? (ctx.measureText(t).width || 0) : 0;
      ctx.fillStyle = 'rgba(4,6,10,0.72)';
      ctx.fillRect(align === 'right' ? x - w - 2 : x - 2, y - 9, w + 4, 11);
      ctx.fillStyle = col; ctx.fillText(t, x, y);
    };
    label(`M-mode  ${pick[1]}${ln.anatomical ? '  (anatomical line)' : ''}  cm`, 4, 10, 'rgba(170,215,245,0.95)');
    const R = S.read;
    let readout = null;
    if (R && key === 'ivc') {
      readout = `IVC max ${(R.dMax * 10).toFixed(0)} mm  min ${(R.dMin * 10).toFixed(0)} mm  collapse ${Math.round(R.collapse * 100)}%`;
      label('sniff', W * 0.5, plotH - 4, 'rgba(150,200,240,0.9)', '9px monospace', 'center');
    } else if (R && (key === 'lv' || key === 'ao')) {
      // the end-diastolic calipers (inner edges) on the R-wave column
      const xe = (R.cED + 0.5) / cols * W;
      ctx.strokeStyle = 'rgba(255,210,90,0.85)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(xe, yOf(R.top)); ctx.lineTo(xe, yOf(R.bottom));
      for (const d of [R.top, R.bottom]) { ctx.moveTo(xe - 4, yOf(d)); ctx.lineTo(xe + 4, yOf(d)); }
      ctx.stroke();
      const mmOf = (v) => (v * 10).toFixed(0);
      readout = key === 'lv'
        ? `IVSd ${mmOf(R.ivsd)}  LVIDd ${mmOf(R.lvidd)}  PWd ${mmOf(R.pwd)}  LVIDs ${mmOf(R.lvids)} mm  FS ${Math.round(R.fs * 100)}%`
        : `Ao root ${mmOf(R.ao)} mm  LA ${mmOf(R.la_max)} mm`;
    } else if (R) {
      for (const d of [R.min, R.max]) {
        ctx.strokeStyle = 'rgba(255,210,90,0.6)'; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(0, yOf(d)); ctx.lineTo(W - 30, yOf(d)); ctx.stroke(); ctx.setLineDash([]);
      }
      readout = `${key === 'tapse' ? 'TAPSE' : 'MAPSE (lateral)'} ${(R.excursion * 10).toFixed(0)} mm`;
    }
    if (readout) label(readout, W - 34, 21, 'rgba(255,225,140,0.95)', '600 10px monospace', 'right');
    // caliper: two points placed on the trace
    let caliper = null;
    const cal = this.mmodeCal;
    if (cal && cal.length) {
      ctx.strokeStyle = 'rgba(120,255,160,0.95)'; ctx.lineWidth = 1;
      for (const q of cal) { ctx.beginPath(); ctx.moveTo(q.x - 4, q.y); ctx.lineTo(q.x + 4, q.y); ctx.moveTo(q.x, q.y - 4); ctx.lineTo(q.x, q.y + 4); ctx.stroke(); }
      if (cal.length > 1) {
        caliper = { dDepth: Math.abs(cal[1].y - cal[0].y) / plotH * (d1 - d0), dT: Math.abs(cal[1].x - cal[0].x) / W * nb * rr };
        label(`caliper ${(caliper.dDepth * 10).toFixed(0)} mm  ${Math.round(caliper.dT * 1000)} ms`, 4, 21, 'rgba(150,255,180,0.95)', '600 10px monospace');
      }
    }
    this._drawEcg(ctx, W, H, plotH, G, nb);
    this.mmodeData = { key, label: pick[1], d0, d1, plotH, W, nb, rrSec: rr, cols, rows, read: R, caliper, anatomical: !!ln.anatomical,
      excursion: R && (key === 'tapse' || key === 'mapse') ? R.excursion : null, ivc: R && key === 'ivc' ? { dMax: R.dMax, dMin: R.dMin, collapse: R.collapse } : null };
    this.spectralData = { mode: 'M', site: null, cols: 0, vs: new Float32Array(0) };
  }

  // Tissue Doppler (PW-TDI) of an annular site in the apical four-chamber view:
  // two beats of the annulus velocity along the beam on a low scale, with s', e',
  // a' and (mitral sites) E/e'.
  _tdi(G, path, probe) {
    const ctx = this.sctx, W = this.spectral.width, H = this.spectral.height;
    const plotH = Math.max(20, Math.round(H * 0.84));
    ctx.fillStyle = '#04060a'; ctx.fillRect(0, 0, W, H);
    this.spectralData = { mode: 'TDI', site: null, cols: 0, vs: new Float32Array(0) };
    if (this.viewName !== 'A4C') {
      ctx.fillStyle = 'rgba(150,200,240,0.6)'; ctx.font = '10px monospace'; ctx.textAlign = 'left';
      ctx.fillText('Tissue Doppler: use the apical four-chamber view', 6, plotH * 0.5);
      ctx.fillText('(the annulus moves along the beam from the apex)', 6, plotH * 0.5 + 13);
      this._drawEcg(ctx, W, H, plotH, G);
      this.tdiData = null;
      return;
    }
    const pick = TDI_SITES.find((l) => l[0] === this.tdiSite) || TDI_SITES[0], site = pick[0], rr = this.rrSec || 0.833;
    let T = this._tdiCache;
    if (!T || T.path !== path || T.site !== site || T.rrSec !== rr || Math.hypot(probe.pos[0] - T.pp[0], probe.pos[1] - T.pp[1], probe.pos[2] - T.pp[2]) > 1.0) {
      T = tdiTrace(site, path, probe.pos, rr);
      T.path = path; T.pp = probe.pos.slice();
      this._tdiCache = T;
    }
    const q = annulusPoint(G.A, site), pq = this._polar(probe, q);
    this._mmOverlay = { a: [pq[0], 0.2], b: [pq[0], Math.min(this.depthCm * 0.94, pq[1] + 1.5)], gate: pq };
    const full = Math.max(15, Math.ceil(Math.max(T.s, T.e, T.a) * 1.35 / 5) * 5), zeroY = plotH * 0.5, k = (plotH * 0.5 - 4) / full;
    // (review 13, PHY-11) the trace as a pulsed-wave spectral display on the
    // ECG's own time base (two beats across the full width, the column -> time
    // -> phase map _drawEcg uses): per column a narrow velocity distribution
    // about the annulus velocity (tissue moves as one: ~1-2 cm/s wide), a fill
    // toward the baseline that fades away from the envelope, speckled per
    // (column, velocity bin) and log-compressed, brightest at the envelope
    const ePath = (G && G.path) || path || {}, nbT = 2, n = T.v.length;
    const vAt = (ph) => { const f = ph * n - 0.5, i0 = Math.floor(f), w = f - i0; return T.v[((i0 % n) + n) % n] * (1 - w) + T.v[(((i0 + 1) % n) + n) % n] * w; };
    const tk = [W, plotH, full, nbT].join('|');
    if (!T.img || T.imgKey !== tk) {
      const img = ctx.createImageData(W, plotH), px = img.data, env = new Float32Array(W), colPh = new Float32Array(W);
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5) / W * nbT, b = Math.min(nbT - 1, Math.floor(u)), ph = phaseOfTime(u - b, ePath);
        colPh[x] = ph; env[x] = vAt(ph);
      }
      const DR = 30;
      for (let r = 0; r < plotH; r++) {
        const vr = (zeroY - (r + 0.5)) / k;
        for (let x = 0; x < W; x++) {
          const v = env[x], sig = 0.45 + 0.03 * Math.abs(v), dv = (vr - v) / sig;
          let p = Math.exp(-0.5 * dv * dv);
          // fill: between the baseline and the envelope, falling away from it
          if (v * vr > 0 && Math.abs(vr) < Math.abs(v)) p += 0.008 * Math.exp(-Math.abs(v - vr) / (1.0 + 0.2 * Math.abs(v)));
          p = p * (-Math.log(1 - 0.995 * hash01(x * 3 + 17, r * 5 + 3))) + 0.0012 * hash01(r * 13 + 5, x * 7 + 1);
          let I = (10 * Math.log10(p + 1e-9) + DR) / DR; I = I < 0 ? 0 : I > 1 ? 1 : I;
          const o = (r * W + x) * 4;
          px[o] = 4 + I * 232; px[o + 1] = 6 + I * 226; px[o + 2] = 10 + I * 196; px[o + 3] = 255;
        }
      }
      T.img = img; T.imgKey = tk; T.env = env; T.colPh = colPh;
    }
    ctx.putImageData(T.img, 0, 0);
    ctx.strokeStyle = 'rgba(150,200,240,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, zeroY); ctx.lineTo(W, zeroY); ctx.stroke();
    ctx.font = '9px monospace'; ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(200,225,245,0.8)';
    for (let v = -full; v <= full; v += 5) { if (!v) continue; const y = zeroY - v * k; ctx.fillRect(W - 5, y, 5, 1); if (v % 10 === 0 && y > 12 && y < plotH - 3) ctx.fillText(String(v), W - 7, y + 3); }
    const label = (t, x, y, col, font = '9px monospace', align = 'left') => {
      ctx.font = font; ctx.textAlign = align;
      const w = ctx.measureText ? (ctx.measureText(t).width || 0) : 0;
      ctx.fillStyle = 'rgba(4,6,10,0.72)';
      ctx.fillRect(align === 'right' ? x - w - 2 : x - 2, y - 9, w + 4, 11);
      ctx.fillStyle = col; ctx.fillText(t, x, y);
    };
    label(`TDI  ${pick[1]}  cm/s`, 4, 10, 'rgba(170,215,245,0.95)');
    const f1 = (x) => x.toFixed(1);
    label(`s' ${f1(T.s)}   e' ${f1(T.e)}   a' ${f1(T.a)}${T.EoverE ? `   E/e' ${f1(T.EoverE)}` : ''}`, W - 34, 21, 'rgba(255,225,140,0.95)', '600 10px monospace', 'right');
    this._drawEcg(ctx, W, H, plotH, G, 2);
    this.tdiData = { site, label: pick[1], s: T.s, e: T.e, a: T.a, E: T.E, EoverE: T.EoverE, scale: full, env: T.env, colPh: T.colPh, zeroY, k, plotH, W };
  }

  // One cycle of Doppler samples on the gate beam: PW, a 7-point (3 mm) sample volume
  // around the gate; CW, every 0.12 cm along the whole beam. Velocities are the
  // components toward the transducer (positive = toward, above the baseline);
  // `t` holds each sample's velocity variance (0..1).
  _sweep(path, P, dir, gate, mode, cols, key) {
    const offs = [];
    if (mode === 'PW') for (let o = -0.15; o <= 0.151; o += 0.05) offs.push(gate.depth + o);
    else for (let dd = 0.4; dd <= this.depthCm * 0.98; dd += 0.12) offs.push(dd);
    // CW insonates a beam a few mm wide: it is sampled on its axis and on four
    // lines 2 mm off it (lateral and elevation), so a jet whose orifice drifts
    // with the annulus through systole stays in the beam, as it does on a scanner
    const lines = [[0, 0, 0, 1]];
    if (mode === 'CW') {
      const e1 = Math.abs(dir[1]) < 0.9 ? [dir[2], 0, -dir[0]] : [0, -dir[2], dir[1]];
      const l1 = Math.hypot(...e1); for (let k = 0; k < 3; k++) e1[k] /= l1;
      const e2 = [dir[1] * e1[2] - dir[2] * e1[1], dir[2] * e1[0] - dir[0] * e1[2], dir[0] * e1[1] - dir[1] * e1[0]];
      for (const e of [e1, e2]) for (const sg of [0.2, -0.2]) lines.push([e[0] * sg, e[1] * sg, e[2] * sg, 0.6]);
    }
    const cap = cols * offs.length * lines.length;
    const v = new Float32Array(cap), w = new Float32Array(cap), t = new Float32Array(cap);
    const start = new Int32Array(cols + 1), vs = new Float32Array(cols);
    let n = 0, posMax = 0, negMax = 0;
    // tamponade: several beats across a breath (expiration, inspiration,
    // expiration), each read from that respiratory phase's solved circulation
    const neutral = this.neutralDoppler, volumes = this.beatVolumes;
    const beats = neutral ? [path, path, path] /* a breath */ : specBeats(path), nb = beats.length;
    for (let c = 0; c < cols; c++) {
      start[c] = n;
      const u = c * nb / cols, bi = Math.min(nb - 1, Math.floor(u));
      // (the columns are uniform in TIME: a case on its own cycle maps time to
      // its cardiac phase — phaseOfTime, the identity at 72 bpm)
      const ph = phaseOfTime(nb > 1 ? u - bi : c / cols, beats[bi]);
      if (neutral) beats[bi] = breathPath(path, bi, ph);            // (the breath the picture shows in that beat)
      const Gp = volumes ? geometryOfBeat(ph, beats[bi], volumes) : geometryAt(ph, beats[bi]);
      let best = 0;
      for (const ln of lines) for (const dd of offs) {
        const vel = velocityAt(P[0] + ln[0] + dir[0] * dd, P[1] + ln[1] + dir[1] * dd, P[2] + ln[2] + dir[2] * dd, Gp, beats[bi]);
        if (!vel) continue;
        const vt = -(vel.vx * dir[0] + vel.vy * dir[1] + vel.vz * dir[2]);
        if (Math.abs(vt) < 0.02) continue;
        const vr = vel.variance || 0;
        v[n] = vt; w[n] = (1 + 0.6 * vr) * ln[3]; t[n] = vr; n++;
        if (Math.abs(vt) > Math.abs(best)) best = vt;
      }
      const vc = best;            // the modal (brightest-edge) velocity of the column
      vs[c] = vc;
      if (best > posMax) posMax = best;
      if (-best > negMax) negMax = -best;
    }
    start[cols] = n;
    return { key, path, v, w, t, start, vs, posMax, negMax, nb };
  }

  // ECG strip and time scale under the spectrum (0.1 s ticks, 0.5 s major).
  _drawEcg(ctx, W, H, plotH, G, nb = 1) {
    ctx.fillStyle = '#04060a';
    ctx.fillRect(0, plotH, W, H - plotH);
    const mid = plotH + (H - plotH) * 0.62, amp = (H - plotH) * 0.5;
    ctx.strokeStyle = 'rgba(90,230,120,0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    // (Echoyon: a neutral trace has no lead of its own, whose voltages would follow the case)
    // (lead II from the rhythm strip's own wave sets and electromechanical delay,
    // electrophysiology standInLeadII: time across the strip is time since a
    // contraction onset, the traces' phaseOfTime base; R lies EM_DELAY before each
    // phase 0; the rhythm's P (none in AF, PR 280 ms in 1st-degree block); QRS
    // alternans on alternate beats, beat k being the one contracting at k R-R)
    const ePath = (G && G.path) || {}, rrE = this.rrSec || 0.833, rhy = this.rhythm || 'sinus';
    // The strip shows the breath the live beat (G.beat, the rhythm engine's count)
    // belongs to, so its tall and small complexes are the main ECG's: the swing
    // has a two-beat period and the breath three, so the parity flips each breath.
    const b0 = G && G.beat != null && nb > 1 ? G.beat - (((G.beat % nb) + nb) % nb) : 0;
    for (let x = 0; x <= W && !this.neutralDoppler; x += 1) {
      const u = x / W * nb;
      const y = mid - standInLeadII(u * rrE, ePath, rhy, rrE, (k) => b0 + k) * amp;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    const rr = (this.rrSec || 0.833) * nb;
    ctx.strokeStyle = 'rgba(150,200,240,0.55)';
    for (let k = 0, ts = 0; ts <= rr + 1e-6; k++, ts = k * 0.1) {
      const x = ts / rr * W, major = k % 5 === 0;
      ctx.beginPath(); ctx.moveTo(x, plotH); ctx.lineTo(x, plotH + (major ? 5 : 3)); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(150,200,240,0.55)';
    ctx.font = '8px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(this.neutralDoppler ? '0.1 s/tick' : 'ECG  0.1 s/tick', 4, H - 2);
  }
}

// Beats shown across the spectral display: one cycle, or for tamponade three
// beats over a breath (expiration, inspiration, expiration) so the reciprocal
// respiratory swing of mitral and tricuspid inflow shows. The path objects are
// built once per case so the per-case caches stay warm.
const _beatCache = new WeakMap();
function specBeats(path) {
  if (!path || !path.tamponade) return [path];
  let b = _beatCache.get(path);
  if (!b) {
    // (the breath of hemodynamics breathOf, which the B-mode plays by the beat count)
    const ex = respPath(path, 'exp'), ins = respPath(path, 'insp');
    b = [ex, ins, ex];
    _beatCache.set(path, b);
  }
  return b;
}

// Map a line-of-sight velocity (m/s) and a velocity variance (0..1) to RGB: a
// BART-plus-variance map. Negative los = towards probe = RED/yellow; positive =
// away = BLUE/cyan; variance adds GREEN in proportion while keeping the direction
// hue (towards + variance -> yellow-green, away + variance -> cyan-green), the
// 2-D map the colour bar shows.
// Aliasing is decoupled from brightness: the WRAPPED value only picks the hue /
// red-vs-blue direction (so a fast laminar jet still wraps into a clean
// reversal), while the TRUE (pre-wrap) flow strength drives intensity. In a
// high-variance cell the mean of the broad spectrum still leans the flow's way,
// so the hue follows the true direction (with a random magnitude), and only an
// occasional cell wraps.
// near-field clutter beyond the chest wall (_composite, fundamental imaging):
// amplitude of the haze where it starts and of the band at twice the wall depth
const CLT_HAZE = 0.006, CLT_BAND = 0.004;
// cell-to-cell scatter of the colour velocity estimate in laminar flow (fraction of
// the velocity, 1 SD; clipped at 2 SD): a few per cent, as a spatially filtered
// autocorrelation estimate of laminar flow scatters (review 13: 0.22 / 0.07 broke a
// laminar alias into a red / blue mosaic)
export const LAMINAR_MOTTLE = 0.02;
// ... and its velocity-independent part (fraction of the Nyquist limit, 1 SD)
export const LAMINAR_FLOOR = 0.02;
export function dopplerColor(los, nyq, variance, jitter) {
  const raw = Number.isFinite(los) ? los : 0;
  const jit = Number.isFinite(jitter) ? jitter : 0;
  const vr = typeof variance === 'number' ? clamp(variance, 0, 1) : (variance ? 0.85 : 0);
  const wrapArg = raw + jit;
  let v = wrapArg - 2 * nyq * Math.round(wrapArg / (2 * nyq));
  if (vr > 0.45 && Math.abs(raw) > nyq) {
    // mosaic core: direction from the true flow except where the jitter is large
    const keep = Math.abs(jit) < 0.9 * nyq;
    const m = Math.abs(v);
    v = keep ? (raw < 0 ? -m : m) : v;
  }
  const mag = clamp(Math.abs(v) / nyq, 0, 1);       // wrapped magnitude -> hue saturation
  const trueMag = clamp(Math.abs(raw) / nyq, 0, 1); // pre-wrap strength -> brightness
  const i = 0.45 + 0.55 * trueMag; // intensity envelope (bright for fast jets)
  let r, g, b;
  if (v < 0) {
    r = (150 + 105 * mag) * i; g = (20 + 210 * mag * mag) * i; b = 25 * i;
  } else {
    r = 25 * i; g = (30 + 200 * mag * mag) * i; b = (150 + 105 * mag) * i;
  }
  if (vr > 0) {
    r *= 1 - 0.35 * vr; b *= 1 - 0.35 * vr;
    g = Math.min(255, g + 180 * vr);
  }
  return [r, g, b];
}

// ---------------------------------------------------------------------------
// M-mode and tissue Doppler (the trace panel's two other modes).
//
// M-mode: one scan line of the current sector, sampled at every phase and laid
// out as depth against time. Each view offers its standard lines: PLAX through
// the LV at the mitral leaflet tips and through the aortic root and LA; A4C
// through the lateral tricuspid annulus (TAPSE) and the lateral mitral annulus
// (MAPSE); the subcostal IVC view across the IVC 2 cm from the RA, where the
// trace spans three beats with a sniff in the middle one. Any other view takes
// the central beam.
export const MMODE_LINES = {
  PLAX: [['lv', 'LV at the MV tips'], ['ao', 'Aortic root / LA']],
  A4C: [['tapse', 'TV lateral annulus (TAPSE)'], ['mapse', 'MV lateral annulus (MAPSE)']],
  SC_IVC: [['ivc', 'IVC with sniff']],
};
// Tissue Doppler sites (apical four-chamber view): the annular hinge points.
export const TDI_SITES = [['mvLat', 'MV lateral annulus'], ['mvSep', 'MV septal annulus'], ['tvLat', 'TV lateral annulus']];
// A point on the live AV annuli: the tricuspid free-wall rim (the TAPSE point),
// or the mitral rim on the side away from (lateral) or toward (septal) the right
// heart, at its own share of the annular excursion (mitralLift).
export function annulusPoint(A, site) {
  if (site === 'tvLat') return A.valves.tricuspid.lat;
  const c = A.lv.M, T = A.valves.tricuspid.c;
  let ux = c[0] - T[0], uz = c[2] - T[2];
  const l = Math.hypot(ux, uz) || 1, r = (A.lv.mvR || LM.MV_R) * (site === 'mvSep' ? -1 : 1);
  const x = c[0] + ux / l * r, z = c[2] + uz / l * r;
  return [x, c[1] + mitralLift(x, c[1], z, A), z];
}
// The M-mode line of a view: the in-plane beam through the line's landmark at
// end-diastole. Returns the beam (origin P, unit dir), its sector angle and the
// landmark's depth along it.
// MM_RIM: annular lines pass this far inside the rim, through the leaflet base
// (the bright annular echo whose excursion is measured). MM_ANAT: length of an
// anatomical line before its landmark. MM_IVC: the IVC is measured this far
// along its axis from the caval point in the RA floor, which is ~2 cm below the
// RA junction and just caudal to the hepatic veins' entry (ASE 2015: the maximum,
// end-expiratory diameter 1-2 cm from the RA junction, perpendicular to the vein).
export const MM_RIM = 0.4, MM_ANAT = 5, MM_IVC = 4.0;
// MM_LV: the LV line's aim, cm down the LV long axis from the ED mitral centre.
// (A 0.2 cm medial tilt clears the AV-groove fat the descending base brings
// behind the posterior wall in late systole, but the chord it cuts is ~1 mm
// shorter and the tamponade LVIDd then reads 3.6 mm under the report: kept
// in the plane.)
const MM_LV = 2.7;
export function mmodeLine(view, key, path, probe) {
  const A = geometryAt(0.99, path).A, P = probe.pos;
  let q = null;
  const out = (q, c, d) => { const x = q[0] - c[0], z = q[2] - c[2], l = Math.hypot(x, z) || 1; return [q[0] + x / l * d, q[1], q[2] + z / l * d]; };
  if (key === 'tapse') q = out(annulusPoint(A, 'tvLat'), A.valves.tricuspid.c, -MM_RIM);
  else if (key === 'mapse') q = out(annulusPoint(A, 'mvLat'), A.lv.M, -MM_RIM);
  else if (key === 'lv') {
    // (review 13, MOT-5: 1.6 cm straight down from the mitral centre the cursor
    // crossed the long axis at ~72 deg and met the posterior wall beside the AV
    // junction, so in systole the beam ran through the shut valve into the LA.
    // Aimed MM_LV cm down the long axis toward the apex, it cuts the leaflet tips
    // and the basal walls with LV myocardium behind the cavity through the cycle)
    const M = A.lv.M, ax = [A.lv.c[0] - M[0], A.lv.apexY - M[1], A.lv.c[2] - M[2]], l = Math.hypot(ax[0], ax[1], ax[2]);
    q = _add(M, [ax[0] / l, ax[1] / l, ax[2] / l], MM_LV);
  }
  // (review 13, MOT-9: 0.9 cm up the root the line ran past the 0.95 cm cusps'
  // tips. With the cusps lengthened to 1.4 cm, 0.6 cm up the root it cuts both
  // cusp bodies through ejection and the coaptation line in diastole; nearer
  // the valve the beam crosses the LA obliquely: 0.55 cm read the normal LA AP
  // 4.03 cm, 0.6 cm reads 3.93; with 1.3 cm cusps the closure line was lost
  // above 0.55 cm)
  else if (key === 'ao') q = _add(A.valves.aortic.c, LM.U_AO, 0.6);
  else if (key === 'ivc') { const v = A.ivc, l = Math.hypot(v.b[0] - v.a[0], v.b[1] - v.a[1], v.b[2] - v.a[2]); q = _add(v.a, [(v.b[0] - v.a[0]) / l, (v.b[1] - v.a[1]) / l, (v.b[2] - v.a[2]) / l], MM_IVC); }
  // The line is aimed at the landmark itself (the operator angles the cursor, and
  // tilts a degree or two, to put it through the structure); theta is where that
  // falls in the sector. Without a landmark it is the central beam.
  let theta = 0, depth = 8, dir = probe.dir.slice();
  if (q) {
    const r = [q[0] - P[0], q[1] - P[1], q[2] - P[2]];
    const al = r[0] * probe.dir[0] + r[1] * probe.dir[1] + r[2] * probe.dir[2], la = r[0] * probe.lat[0] + r[1] * probe.lat[1] + r[2] * probe.lat[2];
    theta = Math.atan2(la, al); depth = Math.hypot(r[0], r[1], r[2]);
    dir = [r[0] / depth, r[1] / depth, r[2] / depth];
  }
  // Annular lines are anatomical M-mode lines (a cursor laid along the annulus's
  // own path in the image, not through the sector apex): from a standard apical
  // window the lateral tricuspid annulus travels ~40 deg off the beam, and a beam
  // through the apex would read only the cosine of its excursion. The line runs
  // base-ward along the end-systole -> end-diastole direction of the landmark.
  if (key === 'tapse' || key === 'mapse') {
    const site = key === 'tapse' ? 'tvLat' : 'mvLat';
    const Gs = geometryAt(hemoSummary(path).tMinVol || 0.42, path).A, a = annulusPoint(A, site), b = annulusPoint(Gs, site);
    const d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], l = Math.hypot(d[0], d[1], d[2]);
    if (l > 0.05) {
      dir = [d[0] / l, d[1] / l, d[2] / l]; depth = MM_ANAT;
      return mmBeam({ P: _add(q, dir, -depth), dir, theta, depth, key, anatomical: true, q }, probe);
    }
  }
  return mmBeam({ P: P.slice(), dir, theta, depth, key }, probe);
}
// The beam's cross-section axes (review 13, PHY-6): elevation across the image
// plane, lateral in it, both perpendicular to the line.
function mmBeam(ln, probe) {
  const u = ln.dir, n = probe.normal || [0, 0, 1];
  let lat = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]];
  const ll = Math.hypot(lat[0], lat[1], lat[2]) || 1; lat = [lat[0] / ll, lat[1] / ll, lat[2] / ll];
  const elev = [lat[1] * u[2] - lat[2] * u[1], lat[2] * u[0] - lat[0] * u[2], lat[0] * u[1] - lat[1] * u[0]];
  ln.lat = lat; ln.elev = elev;
  return ln;
}
// The breath across the IVC trace (u in beats, 0..3): quiet breathing with one
// sniff over the middle beat.
export function mmodeBreath(u) {
  const quiet = 0.25 * 0.5 * (1 - Math.cos(2 * Math.PI * u / 3)), x = (u - 1.5) / 0.42, x2 = x * x;
  return Math.max(quiet, Math.exp(-x2 * x2));
}
// One M-mode sweep: the tissue class of every (time, depth) cell. Depth runs
// from d0 to d1 (cm) in `rows` cells, time over nb beats in `cols` columns.
export function mmodeSweep(line, path, cols, rows, d0, d1) {
  const nb = line.key === 'ivc' ? 3 : 2, t = new Uint8Array(cols * rows), dz = (d1 - d0) / rows, P = line.P, u = line.dir;
  const L = line.lat || null, E = line.elev, cnt = new Uint8Array(32);
  // speckle amplitude of every cell from the scatterers at its MATERIAL point
  // (review 13, PHY-6: the B-mode's own field and mapping), so the grain rides
  // with each wall through the cycle and the streaks follow the walls
  const sp = new Float32Array(cols * rows);
  const breath0 = ivcBreath({});
  for (let c = 0; c < cols; c++) {
    const b = c * nb / cols, ph = b - Math.floor(b);
    if (line.key === 'ivc') setIvcBreath(mmodeBreath(b));
    const G = geometryAt(ph, path), Av = G.A, apxY = Av.axial.apexY, lsyInv = 1 / Av.axial.lsy;
    const baseY = Av.lv.M[1], dMy = Av.lv.M[1] - LM.M[1], rS = 2 / (1 + Av.lv.sS), bSalt = Math.imul(c + 1, 0x9e3779b1);
    for (let r = 0; r < rows; r++) {
      const d = d0 + (r + 0.5) * dz, x = P[0] + u[0] * d, y = P[1] + u[1] * d, z = P[2] + u[2] * d;
      const k0 = classify(x, y, z, G, path).tissue;
      {
        let mx = x, my = y, mz = z, salt = 0;
        if (G.swing) { mx += SWING_LAST.dx; my += SWING_LAST.dy; mz += SWING_LAST.dz; }
        if (k0 === TISSUE.LV || k0 === TISSUE.RV || k0 === TISSUE.LA || k0 === TISSUE.RA || k0 === TISSUE.AORTA || k0 === TISSUE.VEIN) salt = bSalt;
        else if (my < baseY + 0.3) { my = apxY + (my - apxY) * lsyInv; mx *= rS; mz *= rS; }
        else my -= dMy;
        if (salt === 0 && L) {
          // tissue: render's smooth scatterer field (scatSmooth, the B-mode's own
          // tissue field and seed), on the line's lattice: SCAT_CELL_CM along the
          // beam and across it in the plane, SCAT_CELL_EL_CM through the plane
          const I = scatSmooth((mx * u[0] + my * u[1] + mz * u[2]) / SCAT_CELL_CM, (mx * L[0] + my * L[1] + mz * L[2]) / SCAT_CELL_CM,
            (mx * E[0] + my * E[1] + mz * E[2]) / SCAT_CELL_EL_CM, 0x9b05688c);
          sp[c * rows + r] = Math.hypot(I, SCAT_Q[0]) * 0.7071;
        } else {
          // blood (re-drawn each column) keeps the nearest-cell field, as in the B-mode
          const ix = Math.floor(mx * SCAT_CELL), iy = Math.floor(my * SCAT_CELL), iz = Math.floor(mz * SCAT_CELL);
          sp[c * rows + r] = Math.hypot(scatGauss(ix, iy, iz, salt), scatGauss(ix, iy, iz, salt ^ 0x5bd1e995)) * 0.7071;
        }
      }
      if (!L) { t[c * rows + r] = k0; continue; }
      // a beam, not a ray (review 13, PHY-6): the cell shows a thin bright
      // reflector (leaflet, pericardial line) anywhere in the beam's
      // cross-section, otherwise the class filling most of it
      cnt.fill(0); let best = -1, bn = 0, hit = -1;
      for (const [a, e] of MM_BUNDLE) {
        const k = a === 0 && e === 0 ? k0 : classify(x + L[0] * a + E[0] * e, y + L[1] * a + E[1] * e, z + L[2] * a + E[2] * e, G, path).tissue;
        if (k === TISSUE.VALVE) hit = k; else if (k === TISSUE.PERI_LINE && hit < 0) hit = k;
        if (++cnt[k] > bn) { bn = cnt[k]; best = k; }
      }
      t[c * rows + r] = hit >= 0 ? hit : best;
    }
  }
  setIvcBreath(breath0);
  return { t, sp, cols, rows, d0, d1, dz, nb, key: line.key, depth: line.depth };
}
// beam cross-section samples (cm): lateral -1/0/+1 mm x elevation -1.5/0/+1.5 mm
const MM_BUNDLE = [[0, 0], [-0.1, 0], [0.1, 0], [0, -0.15], [0, 0.15], [-0.1, -0.15], [0.1, -0.15], [-0.1, 0.15], [0.1, 0.15]];
const MM_ATR = new Set([TISSUE.LA, TISSUE.RA]);
// M-mode grey level of each tissue class (0..1)
const MM_GREY = { [TISSUE.OUTSIDE]: 0.3, [TISSUE.MYO]: 0.42, [TISSUE.LV]: 0.03, [TISSUE.RV]: 0.03, [TISSUE.LA]: 0.03, [TISSUE.RA]: 0.03,
  [TISSUE.AORTA]: 0.03, [TISSUE.VALVE]: 0.88, [TISSUE.PERICARDIUM]: 0.015, [TISSUE.LUNG]: 0.5, [TISSUE.PERI_LINE]: 0.95, [TISSUE.LIVER]: 0.36,
  [TISSUE.VEIN]: 0.03, [TISSUE.FAT]: 0.6, [TISSUE.VWALL]: 0.72 };
// Read an M-mode sweep the way a caliper does. For an annular line: the depth of
// the annulus echo (where the line passes the leaflet base into the atrium, the
// edge nearest the landmark, followed from column to column) and its excursion, deepest minus shallowest. For the IVC
// line: the lumen's width in every column, its maximum and minimum and the
// collapse 1 - min/max.
export function mmodeRead(S) {
  const { t, cols, rows, d0, dz } = S;
  if (S.key === 'ivc') {
    // the lumen (drawn as caval blood continuous with the RA) around the line's
    // landmark, which lies on the vein's axis
    const r0 = Math.round((S.depth - d0) / dz), lum = (c, r) => { const x = t[c * rows + r]; return x === TISSUE.RA || x === TISSUE.VEIN; };
    let dMax = 0, dMin = 1e9;
    const w = new Float32Array(cols);
    for (let c = 0; c < cols; c++) {
      let a = r0, b = r0;
      if (!lum(c, r0)) { w[c] = 0; dMin = 0; continue; }
      while (a > 0 && lum(c, a - 1)) a--;
      while (b < rows - 1 && lum(c, b + 1)) b++;
      w[c] = (b - a + 1) * dz;
      if (w[c] > dMax) dMax = w[c];
      if (w[c] < dMin) dMin = w[c];
    }
    return { width: w, dMax, dMin, collapse: dMax > 0 ? 1 - dMin / dMax : 0 };
  }
  if (S.key === 'lv' || S.key === 'ao') {
    // Parasternal lines, read inner edge to inner edge. The cavity under the
    // landmark (leaflets and cusps crossing it belong to it) in every column;
    // 'lv': the LV internal dimension at end-diastole (the last column before
    // the R wave) and at its systolic minimum, with the septum above and the
    // posterior wall below at end-diastole; 'ao': the aortic root at
    // end-diastole and, behind its posterior wall, the LA at its largest.
    const lv = S.key === 'lv', CAV = lv ? TISSUE.LV : TISSUE.AORTA;
    const inC = (c, r) => { const x = t[c * rows + r]; return x === CAV || x === TISSUE.VALVE; };
    const r0 = Math.max(0, Math.min(rows - 1, Math.round((S.depth - d0) / dz)));
    const span = (c) => {
      let m = -1;
      for (let k = 0; k < rows && m < 0; k++) { if (r0 - k >= 0 && t[c * rows + r0 - k] === CAV) m = r0 - k; else if (r0 + k < rows && t[c * rows + r0 + k] === CAV) m = r0 + k; }
      if (m < 0) return null;
      let a = m, b = m;
      while (a > 0 && inC(c, a - 1)) a--;
      while (b < rows - 1 && inC(c, b + 1)) b++;
      return [a, b];
    };
    const run = (c, r, step, K) => { let n = 0; while (r >= 0 && r < rows && t[c * rows + r] === K) { n++; r += step; } return n; };
    const cED = Math.max(0, Math.round(cols / S.nb) - 1), ed = span(cED);
    const width = new Float32Array(cols), la = new Float32Array(cols);
    let wMin = 1e9, laMax = 0;
    for (let c = 0; c < cols; c++) {
      const q = span(c); if (!q) continue;
      width[c] = (q[1] - q[0] + 1) * dz;
      if (width[c] < wMin) wMin = width[c];
      if (!lv) {
        // the LA: the first atrial cells within 1.5 cm behind the root's posterior wall
        let r = q[1] + 1; const lim = Math.min(rows, r + Math.round(1.5 / dz));
        while (r < lim && t[c * rows + r] !== TISSUE.LA) r++;
        if (r < lim) { la[c] = run(c, r, 1, TISSUE.LA) * dz; if (la[c] > laMax) laMax = la[c]; }
      }
    }
    if (!ed) return null;
    const dED = width[cED];
    return lv
      ? { width, cED, lvidd: dED, lvids: wMin, fs: dED > 0 ? 1 - wMin / dED : 0, ivsd: run(cED, ed[0] - 1, -1, TISSUE.MYO) * dz, pwd: run(cED, ed[1] + 1, 1, TISSUE.MYO) * dz, top: d0 + ed[0] * dz, bottom: d0 + (ed[1] + 1) * dz }
      : { width, la, cED, ao: dED, la_max: laMax, top: d0 + ed[0] * dz, bottom: d0 + (ed[1] + 1) * dz };
  }
  const edge = new Float32Array(cols), atr = (c, r) => MM_ATR.has(t[c * rows + r]);
  let prev = S.depth, lo = 1e9, hi = -1e9;
  for (let c = 0; c < cols; c++) {
    let best = -1, bd = 1e9;
    for (let r = 1; r < rows; r++) {
      if (!atr(c, r - 1) && atr(c, r)) {
        const d = d0 + r * dz, e = Math.abs(d - prev);
        if (e < bd) { bd = e; best = d; }
      }
    }
    if (best < 0) best = prev;
    edge[c] = best; prev = best;
    if (best < lo) lo = best;
    if (best > hi) hi = best;
  }
  return { edge, min: lo, max: hi, excursion: hi - lo };
}
// Tissue Doppler of an annular site from the probe at P: the annulus velocity
// along the beam, d(position)/dt by central differences of the live annulus
// point, in cm/s and positive toward the probe (s' up; e' and a' down, as on an
// apical trace). e' is the early-diastolic peak, a' the late one (after the P
// wave), s' the systolic peak after isovolumic contraction. E is the peak of
// the early mitral inflow at the leaflet tips (m/s).
export function tdiTrace(site, path, P, rrSec = 0.833, n = 240) {
  const A0 = geometryAt(0.99, path).A, q0 = annulusPoint(A0, site);
  let dx = q0[0] - P[0], dy = q0[1] - P[1], dz = q0[2] - P[2];
  const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
  const v = new Float32Array(n);
  let prev = annulusPoint(geometryAt(0, path).A, site);
  for (let i = 0; i < n; i++) {
    const cur = annulusPoint(geometryAt((i + 1) / n % 1, path).A, site);
    v[i] = -((cur[0] - prev[0]) * dx + (cur[1] - prev[1]) * dy + (cur[2] - prev[2]) * dz) / (rrSec / n);
    prev = cur;
  }
  const s = hemoSummary(path), tES = s.tMinVol || 0.42;
  // Isovolumic components (review 13, PHY-11): the annulus model moves only with
  // the solved volumes and its diastolic recoil, so it is still through both
  // isovolumic periods. Real PW-TDI shows a brief, often biphasic spike in
  // isovolumic contraction (toward the apex, then back; it can exceed s' and is
  // excluded from s' — here inside the first 60 ms of the ventricle's contraction,
  // before the s' window) and a small deflection in isovolumic relaxation. Added
  // here as shape only: ~+0.8 then -0.3 x s' at 22 / 46 ms after the ventricle's
  // activation (the RV's ~25 ms later), and ~2.5 cm/s toward the base midway
  // between aortic closure and mitral opening.
  {
    let s0 = 0;
    for (let i = 0; i < n; i++) { const ph = (i + 0.5) / n; if (ph > 0.06 && ph < tES) s0 = Math.max(s0, v[i]); }
    const ms = (ph) => timeOfPhase(ph, path) * rrSec * 1000, g = (t, c, w) => Math.exp(-0.5 * ((t - c) / w) * ((t - c) / w));
    const on = site === 'tvLat' ? ms(s.rvDelay || 0.03) : 0;
    const tAvc = ms(tES), tMvo = s.mvoPhase != null ? ms(s.mvoPhase) : tAvc;
    for (let i = 0; i < n; i++) {
      const tm = ms((i + 0.5) / n);
      v[i] += s0 * (0.8 * g(tm, on + 22, 7) - 0.3 * g(tm, on + 46, 7));
      if (site !== 'tvLat' && tMvo > tAvc + 20) v[i] -= 2.5 * g(tm, 0.5 * (tAvc + tMvo), 0.18 * (tMvo - tAvc));
    }
  }
  let sp = 0, ep = 0, ap = 0;
  for (let i = 0; i < n; i++) {
    const ph = (i + 0.5) / n;
    if (ph > 0.06 && ph < tES) sp = Math.max(sp, v[i]);
    else if (ph >= tES && ph < 0.76) ep = Math.max(ep, -v[i]);
    else if (ph >= 0.8) ap = Math.max(ap, -v[i]);
  }
  let E = 0;
  if (site !== 'tvLat') {
    const ax = DAX.mitralIn;
    for (let ph = 0.4; ph < 0.74; ph += 0.01) {
      const G = geometryAt(ph, path), q = _add(G.A.valves.mitral.c, ax, 0.5), w = velocityAt(q[0], q[1], q[2], G, path);
      if (w) E = Math.max(E, Math.abs(w.vx * ax[0] + w.vy * ax[1] + w.vz * ax[2]));
    }
  }
  return { v, s: sp, e: ep, a: ap, E, EoverE: ep > 0 && E > 0 ? E * 100 / ep : null, site, rrSec };
}
