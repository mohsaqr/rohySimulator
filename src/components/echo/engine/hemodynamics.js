// Based on EchoSim (js/hemodynamics.js, commit e237e10), MIT, Copyright (c) 2026 Lasker Daemon; changed for Echoyon.
// See LICENSE-EchoSim and NOTICE.md.
//
// hemodynamics.js — a lumped-parameter closed-loop circulation model.
//
// Replaces the old kinematic "scale the cavity by a phase curve" hack with a
// real, self-consistent circulation: a time-varying-elastance left ventricle
// (E(t)·(V−V0)) coupled to a two-element Windkessel systemic afterload (R,C),
// a mitral inflow (resistance + inertance) fed by a compliant, contracting left
// atrium that fills from the pulmonary veins, and
// an aortic valve that opens only when Plv > Pao, and a right heart (RA, RV,
// pulmonary Windkessel) fed by the systemic venous return and draining into the
// LA through the pulmonary vascular resistance. Integrating this to its limit
// cycle yields a physiological LV pressure–volume loop, from which EDV / ESV /
// stroke volume / EF and the instantaneous transvalvular gradients emerge —
// rather than being hand-set. Pathology shifts real parameters (contractility,
// valve resistance, afterload, filling pressure) so the loop moves the way a
// diseased heart's loop actually moves.
//
// Everything is pressure in mmHg, volume in mL, time in s, flow in mL/s,
// elastance in mmHg/mL, compliance in mL/mmHg, resistance in mmHg·s/mL. The
// heavy integration runs ONCE per pathology and is memoised; per-frame callers
// (geometryAt) hit a cheap sampled/interpolated trace.
//
// References: Suga–Sagawa time-varying elastance; Stergiopulos two-element
// Windkessel; standard closed-loop lumped circulation (CircAdapt-style, reduced).

import { clamp } from './mathutils.js';
import { dcmSeverityOf } from './scenarios.js';
import { BoundedMap, dialsPath, flagsOf, gradedOf, mix, tamponadeOf } from './dials.js';
import { CaseUnreachableError, InputError } from '../errors.js';

const CYCLE = 0.833;          // reference cycle length (s) at ~72 bpm
// Heart rate (review 12, MOT-2 / PAT-9). A case may run at its own rate: path.hr
// (bpm), or the case's intrinsic one — cardiac tamponade carries the sinus
// tachycardia that holds its output up as the stroke volume falls (110 bpm). Its
// circulation is solved on its own cycle, 60 / hr. The activation and relaxation
// times (TC, TR and the RV's) and the atrial activation (its peak's lead on the
// next contraction, and its width) are times at the reference rate shortened with
// sqrt(RR): the QT interval, the electromechanical systole and the LV ejection
// time all shorten roughly with the square root of the R-R interval (Bazett;
// Weissler et al., Circulation 1968: QS2 395 -> 315 ms and LVET 291 -> 226 ms
// from 72 to 110 bpm, x0.80 and x0.78 against sqrt(RR) x0.81), so diastole takes
// up most of the shorter cycle. The RV activation delay is conduction, constant
// in seconds. As a fraction of the case's own cycle, a time x of the reference
// cycle becomes x * s counted from the onset of systole and 1 - (1 - x) * s
// counted back from the next one, s = sqrt(CYCLE / cycle); at 72 bpm s = 1 and
// every number is as before. The filling waves keep pace too: the AV inflow
// inertances scale with RR (circParams), so the E wave's own time course — its
// acceleration and deceleration, ~ sqrt(L C) against the chamber elastances —
// also shortens with sqrt(RR) (the heart-rate-corrected deceleration time,
// DT / sqrt(RR)), and E and A stay two waves at a sinus tachycardia instead of
// fusing into one.
const HR_REF = 72;
export const TAMPONADE_HR = 110;   // the tamponade case's sinus tachycardia (bpm)
export function heartRate(path = {}) { return path && path.hr > 0 ? path.hr : path && path.tamponade ? TAMPONADE_HR : HR_REF; }
export function cycleOf(path = {}) { const hr = heartRate(path); return hr === HR_REF ? CYCLE : 60 / hr; }
// (Echoyon: at very fast rates the shortening stops where systole and the isovolumic
// relaxation would take more than SYSTOLE_MAX of the cycle, from about 142 bpm; the same
// limit as the clock's own, electrophysiology.js mechPhase)
const SYSTOLE_MAX = 0.72;
function timeScale(path) { const c = cycleOf(path); return c === CYCLE ? 1 : Math.min(SYSTOLE_MAX / REF_MVO, Math.sqrt(CYCLE / c)); }
// The cardiac PHASE every caller passes (hemodynamics(), geometryAt(), the
// playback clock, the audit tools) stays the reference, event-anchored phase: 0
// the onset of systole, 0.42 aortic closure, 0.513 mitral opening, 0.80 the A-wave
// onset — the reference cycle's events (electrophysiology.js PH_*), at any rate.
// A case solved on its own cycle stores its trace by TIME (a fraction of its own
// cycle); timeOfPhase maps a phase onto it and phaseOfTime back. Systole and the
// isovolumic relaxation (0 -> mitral opening) scale by s, atrial systole (A-wave
// onset -> the next contraction) by s back from the end, and early diastole
// between them takes what is left; so the curves drawn on the event timing (the
// atrial reservoir / conduit / booster curve, the venous waves, the valve
// envelopes, the stand-in ECG) stay in step with the solved trace. Identity at
// 72 bpm. caseTiming: the case's cycle (s), its scale and its events as fractions
// of its own cycle (null at the reference rate), for the rhythm engine's warp.
const REF_MVO = 0.513, REF_ATR = 0.80;
// Echoyon: the two events inside the cycle, one rule for the map, its inverse and the
// clock. Early filling keeps at least EARLY_MIN of the cycle: as the rate rises (from
// about 128 bpm) atrial systole gives way to it and follows straight after it, one fused
// filling wave. Always 0 < mvo < atr < 1.
const EARLY_MIN = 0.05;
export function eventKnots(s) {
  const mvo = REF_MVO * s;
  return { mvo, atr: Math.max(mvo + EARLY_MIN, 1 - (1 - REF_ATR) * s) };
}
export function caseTiming(path = {}) {
  const s = timeScale(path), c = cycleOf(path);
  if (s === 1) return null;
  return { rr: c, s, avo: 0.072 * s, avc: 0.421 * s, ...eventKnots(s), phaseOf: (t) => phaseOfTimeS(t, s) };
}
// seconds per unit of phase in systole (and atrial systole) for this case: the
// reference cycle at 72 bpm, shortened with sqrt(RR) (valve time constants)
export function phaseSeconds(path = {}) { const s = timeScale(path); return s < SYSTOLE_MAX / REF_MVO ? CYCLE / s : s * cycleOf(path); }
export function phaseOfTime(t, path = {}) { return phaseOfTimeS(t, timeScale(path)); }
function phaseOfTimeS(t, s) {
  if (s === 1) return t;
  const p = t - Math.floor(t), { mvo: m, atr: a } = eventKnots(s);
  if (p <= m) return p / s;
  if (p >= a) return a > 1 - (1 - REF_ATR) * s ? 1 - (1 - p) * (1 - REF_ATR) / (1 - a) : 1 - (1 - p) / s;
  return REF_MVO + (p - m) * (REF_ATR - REF_MVO) / (a - m);
}
export function timeOfPhase(x, path = {}) { return timeOfPhaseS(x, timeScale(path)); }
function timeOfPhaseS(x, s) {
  if (s === 1) return x;
  const p = x - Math.floor(x), { mvo: m, atr: a } = eventKnots(s);
  if (p <= REF_MVO) return p * s;
  if (p >= REF_ATR) return a > 1 - (1 - REF_ATR) * s ? 1 - (1 - p) * (1 - a) / (1 - REF_ATR) : 1 - (1 - p) * s;
  return m + (p - REF_MVO) * (a - m) / (REF_ATR - REF_MVO);
}
// Ventricular activation is ASYMMETRIC: contraction to peak elastance takes
// longer than the relaxation that follows, and end-systole sits at the peak. A
// symmetric bump over 0..0.40 put peak elastance at tau 0.20, which ended
// ejection there and gave an LV ejection time of only ~125 ms (normal 280-320)
// with a peak aortic flow of ~1190 mL/s (normal ~450) — the stroke volume was
// right but it was expelled far too fast, so the LV then sat frozen at ESV for
// the rest of systole. TC puts peak elastance (end-systole, aortic closure) at
// ~333 ms post-QRS. TR sets the isovolumic pressure fall: 0.12 gives an IVRT of
// ~85 ms (normal 70-100) with mitral opening at phase ~0.50; a slower decay
// (0.22) stretched IVRT to ~150 ms, the impaired-relaxation pattern.
const TC = 0.40;              // contraction: activation rises to peak (end-systole)
const TR = 0.14;              // relaxation: activation decays back to zero
// Right-ventricular timing, kept in ONE place (heart-rate support scales these
// with the cycle). The RV free wall is activated ~25 ms after the LV (the
// right bundle reaches the free wall last) and relaxes on its own time (relax).
// With the low, compliant pulmonary load this puts tricuspid
// closure (T1) after mitral closure (M1), pulmonary closure (P2) after aortic (A2,
// the physiological split of S2) and a shorter isovolumic relaxation than the LV's.
// delay: activation delay as a fraction of the reference cycle (0.03 ~ 25 ms);
// contract: RV activation rise time to its peak (cycle fraction; the LV's is TC),
// a little longer: with the delay, P2 follows A2 by ~30 ms and the RVOT envelope
// peaks in mid-systole;
// relax: RV activation decay time (cycle fraction; the LV's is TR), shorter than
// the LV's: the RV only has to fall from ~25 to ~5 mmHg, so its isovolumic
// relaxation is brief (~50 ms against the LV's ~75) and the tricuspid valve opens
// ~7 ms before the mitral (relax 0.075; the pressure-loaded RV of pulmonary
// hypertension or mitral stenosis relaxes more slowly, TRrv in rightHeartParams).
// raLead: how far (cycle fraction) the RA booster peaks ahead of the LA's: 0.02,
// ~17 ms, as in vivo (the sinus node is in the RA, which is activated 10-20 ms
// before the LA). In this lumped model an AV valve shuts when its flow stops. The
// tricuspid A wave outlasts the mitral's although the RA contracts first: the RV
// is activated later (delay) and, as its last filling lifts the annulus back,
// the RA keeps its pressure (raDesc), so T1 follows M1 by ~25 ms. (Before the
// annular descent was modelled the RA kick had to lag the LA's, -0.02, to hold
// the tricuspid valve open that long.)
// (review 13, MOT-2: -0.008. The RA booster is now broader (raW, raW2 ~0.09-0.1):
// it starts to rise ~70 ms before the LA's and peaks with it (~7 ms after), and
// its relaxation — the start of the x descent — overlaps the QRS:
// with the review-12 lead of 0.02 and a narrow kick the RA had fully relaxed
// ~60 ms before the RV contracted and the veins' rebound made the largest
// hepatic-vein forward wave a pre-ejection surge.)
// A pathology may override it (p.raLead: the ASD's shunt calibration); the
// lesions that keep the review-12 right atrium (RA_LEGACY) use 0.02.
export const RV_TIMING = { delay: 0.03, contract: 0.41, relax: 0.075, raLead: -0.008 };
const NSAMPLE = 240;          // samples stored per output cycle
const STEPS = 3000;           // integration steps per cycle
const NCYCLE = 60;            // cycles run to reach the limit cycle (the right heart's volumes settle slowly)

// Ventricular activation e(τ) in [0,1]: a raised-sine rise to peak elastance at
// τ = TC (end-systole), then a faster raised-cosine decay to zero at TC+TR, zero
// through the rest of diastole. τ is the cardiac phase in [0,1) (0 == onset of
// systole). Both joins are C1 (zero slope at τ=0, τ=TC and τ=TC+TR).
// tr (default TR) is the case's relaxation time: circParams sets it per pathology
// (slower in concentric LVH / aortic stenosis — impaired relaxation).
function activation(tau, tr = TR, tc = TC) {
  if (tau < tc) { const u = tau / tc, sn = Math.sin(Math.PI * 0.5 * u), cs = 0.5 * (1 - Math.cos(Math.PI * u)); const w = 0.4; return sn * (1 - w) + cs * w; }
  if (tau < tc + tr) { const c = Math.cos(Math.PI * 0.5 * (tau - tc) / tr); return c * c; }
  return 0;
}

// Left-atrial activation (atrial systole): a Gaussian bump peaking ~80 ms before
// the QRS, so that the inertial A-wave flow it drives has decelerated to zero
// just as the ventricle contracts (mitral closure at the QRS, T1 ~25 ms later);
// wrap-safe so its tail continues across tau = 0. It raises the LA elastance, so
// the a-wave and the A wave come out of the LA volume it holds.
// w2 (optional): the width after the peak (the relaxation), when it differs from
// the rise's (the right atrium, rightHeartParams raW2)
// (the rise takes the 4 w before the peak and the relaxation the rest of the
// cycle: with the two sides split half a cycle from the peak, a slow relaxation —
// w2 ~0.3 in the failing right atrium of MS — was still at 5 % there and the RA
// pressure stepped, a spike on the caval flow in late systole)
function atrialAct(tau, at = 0.905, w = 0.045, w2 = w) {
  let dd = tau - at; dd -= Math.floor(dd);
  if (dd > Math.max(0.5, 1 - 4 * w)) dd -= 1;
  const d = dd / (dd > 0 ? w2 : w);
  return Math.exp(-d * d);
}

// LA / LV filling parameters of the normal heart, and the earlier calibration the
// remodelled-LA lesions (MR, MS, DCM) were tuned on (see circParams).
const LA_NORMAL = { ElaMin: 0.305, aWave: 2.7, kLa: 0.0112, Rpv: 0.0695, laDesc: 6.6, V0la: 37.4, aW: 0.0472, kPv: 0.263,
  Emin: 0.0596, Lmv: 0.00159, Rmv: 0.00998, TR: 0.138, aAt: 0.89, Emax: 2.74 };
const LA_LEGACY = { ElaMin: 0.20, aWave: 1.1, kLa: 0, Rpv: 0.040, laDesc: 20, V0la: 10, aW: 0.045, kPv: 0,
  Emin: 0.085, Lmv: 0.0009, Rmv: 0.009, TR: 0.14, aAt: 0.905, Emax: 2.7,
  // (and the aortic coupling they were graded on: a stiffer aorta, a smaller
  // characteristic impedance and a larger LVOT inertance; review 12 rounded the
  // normal ejection, see circParams)
  Lao: 0.0015, Zc: 0.08, Cao: 1.5, Rsys: 0.95 };
// The review-12 right heart (RV elastances, RA booster and its timing, the annular
// descent without its diastolic return, the central veins) that the lesions with
// their own remodelled right heart were calibrated on (circParams applies it before
// their overrides). Review 13 retuned the normal right heart (circParams); these
// cases keep their graded PASP / RAP / TR / shunt / tamponade calibration.
const RA_LEGACY = { Ermax: 0.62, Ermin: 0.034, V0rv: 20, Era: 0.13, aRa: 1.0, raW: 0.045, raW2: null, V0ra: 8,
  raDesc: 38, raDescRet: null, Csv: 6, svLink: 0.3, raLead: 0.02, Rpvr: 0.085 };
const legacyRA = (path) => !!(path.rvpo || path.tr || path.asd || path.tamponade || path.dilated || path.mitralStenosis);

// Per-pathology circulation parameters. Normal values are calibrated to
// EDV≈121, ESV≈47, EF≈61%, aortic ~125/76, LVEDP≈8.
// RWMA: the infarcted territory no longer ejects, so the global end-systolic
// elastance is the remote myocardium's alone. Set per territory so the solved
// LVEF is what the drawn LV (territory frozen, remote walls compensating) ejects:
// a large LAD infarct (septal, apex) ~40 %, a smaller circumflex/RCA one a little
// higher (typical post-infarct LVEF 35-50 %). Scaled with the severity (0.85 =
// the default, akinetic scar).
const RWMA_EMAX = { septal: 1.3, anteroseptal: 1.3, anterior: 1.35, apical: 1.35, lateral: 1.4, inferior: 1.4, inferolateral: 1.45, posterior: 1.45 };
function rwmaEmax(path) {
  const spec = typeof path.rwma === 'object' ? path.rwma : {};
  const name = spec.region || (typeof path.rwma === 'string' ? path.rwma : 'septal');
  const sev = spec.severity != null ? Math.max(0, Math.min(1, spec.severity)) : 0.85;
  const e = RWMA_EMAX[name] || RWMA_EMAX.septal;
  return 2.7 - (2.7 - e) * sev / 0.85;
}
// the RWMA territory and severity change the solved loop: part of the cache key
function rwmaSig(path) {
  if (!path.rwma) return '';
  return ':' + (typeof path.rwma === 'object' ? (path.rwma.region || 'septal') + '/' + (path.rwma.severity ?? '') : path.rwma);
}

function circParams(path) {
  if (path.dials) return dialParams(path);
  const p = {
    Emax: 2.7,   // end-systolic elastance (contractility)
    Emin: 0.085, // diastolic (passive) elastance / stiffness
    V0: 10,      // unstressed LV volume
    // Left atrium: a compliant chamber, Pla = Ela(t)·(Vla − V0la), filled from the
    // pulmonary veins (a venous pressure behind a small resistance Rpv) and
    // emptied through the mitral valve. Ela rises by aWave·ElaMin at atrial
    // systole (the booster pump), so the a-wave, the reservoir filling in systole,
    // the MR v-wave and the E-wave deceleration all come from the LA volume.
    // Pla0 is the chronic MEAN LA pressure: the pulmonary venous pressure behind
    // Rpv is set, cycle by cycle, to Pla0 + Rpv x (mean vein inflow), so the mean
    // LAP of the solved loop is Pla0 while its waveform (a, x, v, y) is free.
    Pla0: 8.0,
    Rpv: 0.040,  // pulmonary-vein -> LA resistance (phasic S/D vein flow, a still diastasis)
    ElaMin: 0.20, // passive LA elastance (stiff in MS, compliant in chronic MR)
    aWave: 1.1,  // atrial activation: Ela rises to ElaMin·(1 + aWave) at the A wave
    V0la: 10,    // unstressed LA volume
    // passive LA stiffening with stretch (Pla ∝ x(1 + kLa x)): the full atrium
    // at end-systole is stiffer than the emptier one at atrial contraction, so
    // the reservoir v-wave stands at least as tall as the booster a-wave
    kLa: 0,
    aAt: 0.905, aW: 0.045,   // LA activation: peak phase and width (atrialAct)
    kPv: 0,      // share of the PA pulse transmitted to the pulmonary veins
    // Annular descent: as the LV long axis shortens in systole the mitral annulus
    // is pulled toward the apex and the LA lengthens, so the atrium gains capacity
    // (its reservoir phase, and the systolic pulmonary-vein S wave). laDesc is the
    // capacity gained at a normal end-systole (annulus area x MAPSE, ~8 cm2 x 1.5 cm);
    // it follows the LV long-axis shortening, rho^0.24 as in the geometry.
    laDesc: 20,
    Rmv: 0.009,  // mitral (inflow) resistance
    // Mitral inertance (blood mass across the annulus): the E wave accelerates over
    // ~80-100 ms instead of jumping to its peak, overshoots, decelerates to a
    // near-still diastasis, then the A wave.
    Lmv: 0.0009,
    // Stenotic mitral ORIFICE (MS): a Bernoulli loss, dP = Kmv·Q² (= 4v² with
    // v = Q / area), on top of Rmv. With it the transmitral velocity falls
    // linearly as the LA empties (the "ski slope"), at a rate set by the orifice
    // area and the chamber elastances — the pressure half-time.
    Kmv: 0,
    // Rao 0.018 gave a peak LV→aorta gradient of ~14 mmHg in a NORMAL heart,
    // which on echo reads as mild aortic stenosis; a normal valve is 2-5 mmHg.
    // AS overrides Rao explicitly per grade below, so this only affects normals.
    Rao: 0.006,
    // (aortic-valve resistance, ∝ 1/AVA)
    // Ejection shape (LVOT PW, review 12): with a small characteristic
    // impedance (0.08) and a large LVOT inertance (0.0015) the aortic flow shot
    // up to a sharp early peak (~530 mL/s, peak/mean 2.2) and trailed off in a
    // long inertial tail, so the LVOT PW peak (Q/CSA) was ~1.5 m/s with a VTI of
    // 19 cm, or (scaled to a 1 m/s peak) a VTI of 14 cm. A larger characteristic
    // impedance (0.12) and a short inertance (0.0002) give the rounder flow of the
    // normal LVOT (peak ~425 mL/s, peak/mean ~1.7: ~1.17 m/s and a VTI of ~19 cm
    // through a 2.15 cm LVOT) at the same SV, EF and ejection time, ~131/69 mmHg.
    // The total arterial compliance is near the adult's ~1.5-2 mL/mmHg: a more
    // compliant Windkessel (3.0) lowered the late-systolic aortic pressure, so
    // ejection ran on (aortic closure ~2 ms later, A2 ~28 ms after the end of the
    // T wave) at a higher peak (1.19 m/s). (Zc sets both the peak and the closure:
    // 0.13 gives ~1.12 m/s but puts A2 30 ms past the end of the T wave,
    // verify-timing; a larger inertance lengthens the cusp closure but sharpens
    // the peak, 1.2-1.3 m/s at 0.0005-0.003.)
    Lao: 0.0002, // LVOT / proximal-aortic inertance (mmHg·s²/mL)
    Zc: 0.12,    // aortic characteristic impedance (mmHg·s/mL)
    Rsys: 0.92,  // systemic vascular resistance
    Cao: 2.0,    // arterial (Windkessel) compliance (sets pulse pressure)
    Pven: 4,     // downstream systemic venous pressure
    Rmr: Infinity, // mitral regurgitant-orifice resistance (∞ = competent)
    TR: TR,      // LV relaxation time (activation decay, s/cycle): slower = impaired relaxation
    TC: TC,      // LV contraction time (activation rise to end-systole, cycle fraction; heart rate scales it)
    rvDelay: RV_TIMING.delay,   // RV activation delay (cycle fraction; heart rate scales it)
    // ---- right heart (lumped, solved in the same loop) ----
    // A varying-elastance RV (same activation clock as the LV) filled from a
    // compliant, contracting RA through the tricuspid valve (resistance +
    // inertance), ejecting through the pulmonary valve into a pulmonary
    // Windkessel (characteristic impedance Zpa, compliance Cpa) that drains
    // through the pulmonary vascular resistance Rpvr to the LA. The RA is fed by
    // the systemic venous return (phasic, through Rsv from a venous pressure set
    // cycle by cycle so the MEAN return equals the systemic flow), so the RA
    // pressure is not prescribed: it rises until the RV pumps that return. RV
    // systolic pressure, PA pressure, RAP, the TR jet (RV-RA gradient) and the
    // VSD / ASD gradients all come from these solved curves.
    // (review 13, MOT-2/MOT-4: the normal right heart retuned together — RV
    // elastances, RA booster and its timing, the annular descent and its diastolic
    // return, the central veins — on a sweep over the hepatic-vein, tricuspid-inflow
    // and RA-pressure targets. Review 12's very compliant RV (Ermin 0.034) rose only
    // ~1 mmHg through the E wave and, with the RA capacity squeezed back as fast as
    // the RV refilled, the RA-RV gradient never reversed: a monophasic tricuspid
    // plateau peaking ~170 ms after opening, no y descent. A stiffer RV (Ermin
    // 0.0495) with a stronger end-systolic elastance (1.0; V0rv 31 keeps RVEDV ~123
    // mL and RVEF ~57 %) gives E ~115 ms after opening, a trough ~0.43 E, DT ~210
    // ms and a separate A, E/A ~1.3, with the RV ejection one wave, longer than the
    // LV's (pulmonic opening ~17 ms before the aortic, T1 ~28 ms after M1). Lesions
    // with their own remodelled right heart keep the review-12 values, RA_LEGACY.)
    Ermax: 0.784, // RV end-systolic elastance
    Ermin: 0.0472, // RV passive elastance
    // RV unstressed volume (review 12: 30 gave a low-normal RVEF of 51 %, 20 gave
    // ~55 %; review 13: 25.2 with the stiffer, stronger RV gives RVEF ~57 %, RVEDV
    // ~123 mL — mid-normal by CMR — which the drawn RV ejects)
    V0rv: 25.2,
    Rtv: 0.005, Ltv: 0.0008,   // tricuspid resistance / inertance
    Rpvl: 0.003, Lpa: 0.00135, // pulmonary valve resistance / RVOT inertance (review 12: 0.0012 -> 0.00135,
                               // the normal RVOT envelope's rounded peak, acceleration time ~125 ms)
    Zpa: 0.025, Cpa: 3.2,      // PA characteristic impedance / compliance
    // pulmonary vascular resistance (~1.3 Wood units; review 13: 0.078, not 0.085 —
    // the retuned, stiffer and stronger normal RV with its higher RAP had lifted the
    // normal RV systolic pressure by ~1 mmHg to 30; lesions with the review-12 right
    // heart keep 0.085 through RA_LEGACY unless they set their own)
    Rpvr: 0.078,
    // Pulmonary wave reflection: the forward pressure wave (Zpa x Qpa) returns
    // from the arterioles as a reflected wave of relative size reflG after a
    // round-trip time reflT (s). In the normal, compliant, low-resistance bed it
    // is small and arrives after the flow peak (a late-peaking, rounded RVOT
    // envelope, acceleration time ~130 ms). In pulmonary arterial hypertension the
    // stiff proximal arteries and the narrowed distal bed make it large and early:
    // it decelerates the ejection in mid-systole (the mid-systolic notch) and
    // shortens the acceleration time. null: derived from Rpvr and Cpa (simulate).
    reflG: null, reflT: null,
    TRrv: RV_TIMING.relax,   // RV relaxation time (activation decay, cycle fraction)
    TCrv: RV_TIMING.contract, // RV contraction time (activation rise to its peak, cycle fraction)
    // Ventricular interdependence: while the activated RV's pressure exceeds the
    // LV's (the septum bowed into the LV in the late, prolonged RV systole of
    // pressure overload) a share kVI of the difference is added to the LV pressure.
    kVI: 0,
    // passive RA elastance (review 13: 0.407 over a 13 mL unstressed volume, a
    // stiffer RA whose pressure falls with its volume as it empties into the
    // filling RV — the y descent, ~1.15 mmHg in the 0.12 cycle after opening)
    Era: 0.407,
    // RA booster (activation raises Era by aRa x Era, timed by RV_TIMING.raLead).
    // The normal RA's a-wave stands at or just above its v-wave (review 12, MOT-7).
    // The x descent of the annulus (raDesc) lowers the v-wave, so a booster of 1.0
    // gave a ~4.4, v ~3.6 mmHg; without the descent 1.0 left v > a (the left-atrial
    // pattern). (review 13: over the stiffer RA a booster of 0.87 gives a ~5.8, v
    // ~4.9 mmHg and a hepatic-vein atrial reversal ~0.10 m/s lasting ~55 ms.)
    aRa: 0.873,
    // RA activation width (atrialAct; heart rate scales it): review 13, 0.092
    // (was 0.045) with a relaxation width raW2 0.098 — a booster that rises over
    // ~75 ms and relaxes into the QRS, so the AR wave is smooth and the atrial
    // relaxation hands over to the annular descent without a pre-ejection forward
    // surge in the hepatic veins
    raW: 0.0919, raW2: 0.0977,
    V0ra: 13,    // RA unstressed volume
    Rsv: 0.018,  // systemic vein -> RA resistance (phasic caval S / D inflow)
    // Tricuspid annular descent: as the RV long axis shortens in systole the
    // tricuspid annulus is pulled toward the apex (TAPSE ~2-2.5 cm over a ~9 cm2
    // annulus) and the RA gains capacity, as the LA does (laDesc). Its pressure
    // then falls through ejection (the x descent) and the caval / hepatic-vein
    // inflow peaks in systole: the S wave that dominates the normal hepatic-vein
    // trace (S > D). Follows the RV volume ratio, rho_RV^0.24, as laDesc does the LV's.
    // (38 mL at an RV ejection fraction of 0.6: hepatic S/D ~1.6 with the solved
    // RV of review 12, RVEF ~55 %; a pathology may override it, rightHeartParams.)
    // (review 13: 38.6 mL with the retuned RV, hepatic S/D ~1.4)
    raDesc: 38.6,
    // ... and its diastolic return (review 13, MOT-4; null: none). Review 12's
    // descent followed the RV volume in diastole too, so as the RV refilled the RA
    // capacity shrank as fast and the RA pressure was held up after tricuspid
    // opening (no y descent, a monophasic tricuspid inflow). The annulus returns on
    // its own clock: [t0, t1, fe, te] (cycle fractions after tricuspid opening) — a
    // share fe of the capacity held at opening is released over te, the rest over
    // [t0, t1] (smoothsteps); the RA empties into the filling RV, the y descent.
    raDescRet: [0.266, 0.469, 0.455, 0.2445],
    kLv: 0, Vk: 0, // restrictive LV: extra passive stiffness kLv (mmHg/mL2) above volume Vk (mL)
    Atr: 0,      // effective TR orifice (cm2), Bernoulli
    Ppc: 0,      // pericardial pressure (mmHg), added to every chamber (tamponade)
    // pericardial stiffness (mmHg/mL): a tense, fluid-filled sac holds the total
    // cardiac volume nearly fixed, so its pressure rises as the heart's total
    // volume rises (end-diastole) — the instant the just-emptied RA (late diastole /
    // early systole) and RV (early diastole) are compressed below zero transmural
    // pressure and their free walls invert
    Kpc: 0,
    Vref: null,  // total heart volume the pericardial pressure is referred to (null: own mean)
    qvrRef: null, // mean venous return (mL/s) the factor vr scales (null: this circulation's own systemic flow)
    vr: 1,       // venous-return factor (respiration in tamponade)
    // Compliant central veins (review 12): the caval / hepatic-vein segment next
    // to the RA is a capacitance (Csv, mL/mmHg) between the venous reservoir and
    // the atrium, filled through Rsv x (1 - svLink) and drained into the RA through
    // the short junction, Rsv x svLink (the mean pressure drop stays Rsv x the
    // venous return). Slow RA pressure changes (the x and y descents) still draw the
    // S and D waves through the whole Rsv; a brisk atrial kick pushes blood back into
    // the soft veins (the hepatic AR wave). Veins are compliant only while partly
    // collapsed: once the RA pressure distends them (the plethoric IVC that barely
    // collapses, ASE 2010: RAP >= 8-15 mmHg; the anatomy's ivcOfRap distends the
    // drawn IVC over 4.6-9 mmHg) they are stiff (CsvMin), and a tall a or c-v wave
    // meets the whole Rsv instead of driving a fast backward jet through the
    // junction alone (hepatic reversal ~0.5 m/s in severe TR or PH, not 1.5).
    // (review 13, MOT-2: Csv 2.08, svLink 0.585, was 6 / 0.3. The soft segment stored
    // the atrial backflow and returned it as a rebound: the largest hepatic forward
    // wave, ~0.47 m/s, came ~65 ms before contraction, larger than S. Stiffer
    // veins behind a longer junction keep the AR and return it as a small wave:
    // the normal S peaks at ~0.25 of the cycle, any earlier forward peak <= 0.5 S.)
    Csv: 2.08, CsvMin: 0.3, svLink: 0.585,
    // Lsv: inertance of the blood column in the caval junction (mmHg s2/mL; 0: none,
    // the junction is the plain resistance above — every case but tamponade, whose
    // block explains it)
    Lsv: 0,
  };
  // graded severity (mild/moderate/severe) for valve lesions; default severe so
  // presets that set only the flag keep their original "severe by design" behaviour.
  const g = gradeOf(path), graded = (table, valve, none) => gradedOf(table, path, g, valve, none);
  // Normal LA pressure waveform (review 11): with a compliant, linear LA whose
  // booster raised its elastance 2x, the a-wave (13.5) towered over the v-wave
  // (9.6) — the right-atrial pattern. A normal LA has v >= a (a ~8-11, v ~10-13
  // at a mean of 8): its passive wall stiffens with stretch (kLa), so the full
  // reservoir at end-systole is stiff while the emptier atrium at its kick is
  // compliant; the RV's systolic pulse reaches the pulmonary veins (kPv); and a
  // larger unstressed volume carries a stronger but lower-pressure booster. The
  // LV relaxes and fills a little more compliantly (Emin, inertance) so EDV,
  // E/A, DT and the aortic pressure stay where they were. Lesions with their own
  // remodelled LA (MR, MS, DCM) keep the earlier calibration (LA_LEGACY).
  Object.assign(p, LA_NORMAL);
  if (path.mr || path.mitralStenosis || path.dilated || path._legacyLA) Object.assign(p, LA_LEGACY);
  if (legacyRA(path)) Object.assign(p, RA_LEGACY);
  if (path.aorticStenosis) {                                      // small AVA → LV pressure overload
    p.Rao = graded({ mild: 0.068, moderate: 0.125, severe: 0.268 }, 'aortic', p.Rao);
    p.Emax = graded({ mild: 3.85, moderate: 4.3, severe: 4.72 }, 'aortic', p.Emax);   // compensatory, well above normal (2.7)
    // compensated AS keeps a normal-to-high blood pressure (~120-140/70-80): the
    // systemic vascular resistance is raised, so the LV (not the aorta) carries
    // the valve gradient — LV systolic pressure ~190-210 in severe AS
    // (review 12: x1.62 on a stiff aorta held the diastolic pressure at ~99
    // mmHg; an elderly, mildly stiffened aorta (Cao 1.6) behind a moderately
    // raised resistance gives ~125-130/75-80 with LV systolic ~200 mmHg)
    p.Rsys *= graded({ mild: 1.15, moderate: 1.22, severe: 1.3 }, 'aortic', 1);
    p.Cao = 1.6;
    // concentric LVH relaxes slowly and is stiff (grade I diastolic dysfunction):
    // a long IVRT, a small E with a long deceleration time, filling shifted to
    // the atrial kick (E/A < 0.8) — a hypertrophied, enlarged LA with a vigorous
    // booster and a mildly raised mean pressure
    p.TR = graded({ mild: 0.19, moderate: 0.215, severe: 0.255 }, 'aortic', p.TR);
    p.Emin = graded({ mild: 0.13, moderate: 0.145, severe: 0.165 }, 'aortic', p.Emin);
    p.aWave = graded({ mild: 2.9, moderate: 4.0, severe: 6.3 }, 'aortic', p.aWave);   // (severe: relaxation and booster retuned with the lower afterload, review 12)
    p.Pla0 = graded({ mild: 8.5, moderate: 9.2, severe: 10.1 }, 'aortic', p.Pla0);
    p.V0la = graded({ mild: 38, moderate: 41, severe: 44.6 }, 'aortic', p.V0la);
    p.ElaMin = 0.24; p.kLa = 0.0068; p.aAt = 0.905;
  }
  if (path.lvh && !path.dilated && !path.aorticStenosis) { p.Emin = 0.12; }               // stiff, hypertrophied → higher LVEDP
  if (path.dilated) {
    // Contractility, filling pressure, LA mechanics and remodelling change
    // together. EF is still measured from the solved PV loop, never replaced with a
    // target. Severe DCM: a raised filling pressure into a stiffer, overfilled LV
    // and a failing, dilated atrium (weak booster) give the RESTRICTIVE pattern
    // that goes with an LVEF ~27 % and functional MR (tall E, DT < 150 ms, E/A > 2);
    // impaired DCM sits between, with a pseudonormal pattern.
    Object.assign(p, {
      borderline: { Emax: 2.00, Emin: 0.065, V0: 24, Rsys: 1.10, Cao: 1.45, Pla0: 10 },
      impaired: { Emax: 1.21, Emin: 0.068, V0: 27, Rsys: 1.20, Cao: 1.4, Pla0: 14, ElaMin: 0.28, V0la: 25, aWave: 0.6, laDesc: 14 },
      // severe (review 12): the restrictive LV is stiff at the top of its
      // pressure-volume curve (kLv above Vk mL): the atrial kick meets a steeply
      // rising LV pressure, so little blood crosses the mitral valve (a small A,
      // E/A > 2) and the rest is pushed back up the pulmonary veins: the
      // prominent Ar of a raised LVEDP (Ar >= 0.35 m/s; ASE/EACVI 2016). The LA
      // keeps a weak booster (aWave 0.9 of a stiff, dilated atrium); a lower vein
      // resistance (Rpv) lets the kick reach the veins.
      // (review 13, MOT-8. With the review-12 timing (aAt 0.905) the A wave stopped
      // at the a-wave peak, ~80 ms before contraction, the LA had relaxed fully
      // before the QRS — a silent pre-QRS gap — and the A wave's momentum pushed
      // ~1.4 mL into the steep top of the LV curve: LVEDP 9-10 mmHg above the a-wave
      // peak. A later kick against a limb that rises like a wall (kLv 0.45 above
      // 222 mL, or 0.097 above 221 mL) met a ventricle that the mid-diastolic
      // conduit flow had already filled onto the limb: the PW trace showed that
      // passive flow as a hump of ~0.3 m/s rising from the P-wave onset and
      // peaking ~60 ms before the a wave, with the kick itself moving < 1 mL or
      // adding a second small bump behind a notch. So the limb is gradual (kLv
      // 0.015 above 200 mL): the restrictive ventricle stiffens progressively from
      // the end of the E wave, the E wave runs into it and stops (flow ~0.04 m/s
      // in mid-diastole, no conduit hump), and the atrium contracts late and long
      // (aAt 0.953, aW 0.066; booster 0.69) with a low vein resistance (Rpv
      // 0.025). The trace has ONE late-diastolic wave, made by the atrial
      // contraction: A ~0.34 m/s peaking with the LA a wave (phase ~0.92), below
      // 0.1 m/s ~35 ms before contraction with the atrium still contracting;
      // LVEDP sits ~2 mmHg above the a-wave peak; E/A ~3.2, DT ~120 ms, PV Ar
      // ~0.4 m/s ending ~10 ms after the A.)
      severe: { Emax: 0.60, Emin: 0.0742, V0: 30, Rsys: 1.30, Cao: 1.4, Pla0: 18, ElaMin: 0.35, V0la: 40, aWave: 0.69, laDesc: 8, Rpv: 0.025, kLv: 0.015, Vk: 200,
        aAt: 0.953, aW: 0.066, Lmv: 0.00063 },
    }[dcmSeverityOf(path)]);
  }
  // DCM: annular dilatation and leaflet tethering leave a central FUNCTIONAL MR
  // (moderate: regurgitant fraction ~30 % in severe DCM) even with structurally normal leaflets
  if (path.dilated && !path.mr) { p.Rmr = ({ borderline: 3.47, impaired: 1.78, severe: 1.005 })[dcmSeverityOf(path)]; }
  if (path.mr) {
    // Regurgitant orifice + congested LA, plus the chronic volume-overload
    // REMODELLING of primary MR: the LV dilates (unstressed volume V0 rises) so it
    // is not emptied to nothing through the low-resistance leak — EF stays
    // high-normal (~65-75 %) with a dilated, hyperdynamic ventricle. Calibrated to
    // ASE grading: regurgitant fraction ~24 / 35 / 54 %, volume ~22 / 40 / 80 mL.
    // Chronic MR keeps the forward stroke volume by ejecting a larger total volume
    // over a near-normal time, not by emptying faster: with normal contractility
    // the unloaded LV reached its end-systolic volume ~190 ms into severe-MR
    // ejection at a peak aortic flow ~1.3x normal, so the cusps opened for only
    // two-thirds of systole. The (subclinically) lower end-systolic elastance of
    // chronic volume overload gives LVET ~230 ms at a near-normal peak aortic flow.
    // The LA takes the regurgitant volume in systole: a dilated chamber (V0la up)
    // whose pressure climbs to a v-wave (severe: >= 25 mmHg) that blunts the
    // late-systolic MR velocity, then empties fast into the LV (a tall E wave,
    // E-dominant inflow); its booster function wanes as it dilates.
    p.Rmr = path.degree?.mitral == null ? graded({ mild: 1.58, moderate: 0.835, severe: 0.32 }, 'mitral')
      : 1 / graded({ mild: 1 / 1.58, moderate: 1 / 0.835, severe: 1 / 0.32 }, 'mitral', 0);   // (between grades: the size of the leak, not its resistance)
    p.Pla0 = graded({ mild: 9, moderate: 12, severe: 17 }, 'mitral', p.Pla0);
    p.V0 = graded({ mild: 20, moderate: 34, severe: 40 }, 'mitral', p.V0);
    p.Emax = Math.min(p.Emax, graded({ mild: 2.7, moderate: 2.4, severe: 1.8 }, 'mitral', p.Emax));
    p.ElaMin = graded({ mild: 0.25, moderate: 0.32, severe: 0.4 }, 'mitral', p.ElaMin);
    p.V0la = graded({ mild: 25, moderate: 38, severe: 50 }, 'mitral', p.V0la);
    p.aWave = graded({ mild: 0.9, moderate: 0.7, severe: 0.5 }, 'mitral', p.aWave);
    p.laDesc = graded({ mild: 18, moderate: 14, severe: 10 }, 'mitral', p.laDesc);
  }
  if (path.mitralStenosis) {                                      // narrow inflow, high LAP
    // a Bernoulli orifice (effective area ~0.68 x the planimetered MS_AREA, the
    // contraction of the funnel-shaped jet) behind a dilated, STIFF atrium filled
    // through congested pulmonary veins: the LA rises to a v-wave in systole and
    // empties slowly through the whole of diastole, so the gradient (and the CW
    // velocity) decays along a ski slope whose pressure half-time follows the
    // area; the fibrosed atrium keeps only a weak booster (reduced A bump). The
    // rigid rheumatic annulus barely descends.
    const aEff = 0.684 * MS_AREA[g];
    p.Kmv = 1 / (2500 * aEff * aEff);
    p.Rmv = 0.005;
    p.Pla0 = ({ mild: 12, moderate: 16, severe: 20 })[g];
    p.ElaMin = ({ mild: 0.4, moderate: 0.6, severe: 0.8 })[g];
    p.V0la = ({ mild: 50, moderate: 60, severe: 70 })[g];
    p.Rpv = ({ mild: 0.2, moderate: 0.35, severe: 0.5 })[g];
    p.laDesc = ({ mild: 12, moderate: 8, severe: 5 })[g];
    p.aWave = 0.6;
  }
  if (path.rvpo) {
    // pulmonary hypertension: the failing right heart delivers less to the left
    // and the flattened, leftward-shifted septum stiffens LV filling — the D-shaped
    // LV is underfilled (EDV ~90 mL). Review 12 (MOT-8): severe PAH shows the
    // impaired-relaxation pattern (mitral E/A < 1, IVRT >= 100 ms), from slow LV
    // relaxation, the septum pushed into the LV while the slowly relaxing RV still
    // holds pressure in early diastole (ventricular interdependence, kVI), and a
    // small, stiff LA that empties late, by its booster
    Object.assign(p, { Pla0: 8, Emin: 0.15, TR: 0.26, kVI: 0.5, aWave: 7, ElaMin: 0.24, kLa: 0.0068, V0la: 20 });
  }
  if (path.rwma) { p.Emax = Math.min(p.Emax, rwmaEmax(path)); }  // regional dysfunction → low global contractility
  // secundum ASD: the defect makes the two atria one chamber in practice; the
  // systolic capacity the descending annuli open is shared through it, and the
  // LA's (laDesc) already decompresses that common atrium. A separate RA descent
  // on top lowered only the RA side and raised the interatrial gradient (shunt
  // velocity) above what an unrestrictive defect shows.
  if (path.asd) p.raDesc = 0;
  if (path.vsd) {
    // chronic restrictive VSD (review 12): the shunt has volume-loaded the left
    // heart for years. The pulmonary venous return carries the shunt back to the
    // LA (mean LAP up a little) into an eccentrically dilated LV (unstressed
    // volume up), which ejects the shunt on top of a normal forward output: the
    // systemic stroke volume and blood pressure stay normal and the LV EDV rises
    // with Qp:Qs (~1.35), rather than the shunt stealing from the aorta as an
    // acute defect would.
    p.Pla0 = 10; p.V0 = 39;
  }
  Object.assign(p, shuntParams(path), rightHeartParams(path, g));
  if (path.tamponade) {
    // the sympathetic drive of tamponade (review 12, MOT-9) besides its sinus
    // tachycardia (heartRate): both ventricles relax faster (lusitropy: TR, TRrv)
    // and the atria contract harder (rightHeartParams aWave, aRa), later after the
    // P wave (a short PR) and more briefly (aAt, aW, raW, raLead). Against the
    // pericardial constraint, filling is a short E (the ventricle soon full) and
    // a preserved A from both atria — in each respiratory phase — instead of one
    // wave fused across the short diastole
    // (review 13, MOT-2: the RA booster rises as briefly as before, raW, peaks ~3 ms
    // after the LA's, raLead, and relaxes over about twice that, raW2; see
    // rightHeartParams. A relaxation slower still, 0.08, held the emptied atrium
    // below its unstressed volume at the QRS, and the drawn inversion then closed
    // the RA lumen under the free wall.)
    Object.assign(p, { TR: 0.105, TRrv: 0.047, aAt: 0.913, aW: 0.038, raW: 0.02, raW2: 0.045, raLead: -0.0054 });
    // and the LV contracts harder (inotropy): the small, underfilled LV stays
    // hyperdynamic, LVEF ~57 % (not the borderline-low EF of a normal LV that
    // fills to only ~65 mL)
    p.Emax = 3.45;
    // the pericardial pressure is transmitted to the LA too: a high absolute LAP
    // over a small transmural filling pressure -> an underfilled LV, low SV.
    // Inspiration lowers the pulmonary venous (LA filling) pressure while it
    // raises the venous return to the right heart; expiration the reverse.
    p.Pla0 = p.Ppc + p.laOff + (path.resp === 'insp' ? -p.respLa : path.resp === 'exp' ? p.respLa * 0.55 : 0);
    // ventricular interdependence inside the tense sac: the inspiratory surge
    // into the RV bows the septum into the LV, which fills against a stiffer
    // chamber (Emin up); in expiration the septum swings back
    if (path.resp) p.Emin *= path.resp === 'insp' ? 1 + p.septShift : 1 - 0.5 * p.septShift;
    // the venous return swings about the apnoeic systemic flow (the systemic
    // veins are a reservoir that outlasts a breath), not about this phase's output
    if (path.resp) p.qvrRef = solved({ ...path, resp: undefined }).sum.forwardSV / cycleOf(path);
  }
  // heart rate (see heartRate): the case's timing shortened with sqrt(RR)
  const s = timeScale(path);
  if (s !== 1) {
    p.TC *= s; p.TR *= s; p.TCrv *= s; p.TRrv *= s;
    p.rvDelay *= s * s;                                  // conduction: constant in seconds
    p.aAt = 1 - (1 - p.aAt) * s; p.aW *= s; p.raW *= s; if (p.raW2) p.raW2 *= s;
    p.raLead = (p.raLead != null ? p.raLead : RV_TIMING.raLead) * s;
    // the filling waves keep pace: the E wave's time course (acceleration and
    // deceleration, the heart-rate-corrected DT/sqrt(RR)) is set by the inflow
    // inertance against the chamber elastances, a period ~ sqrt(L C), so the
    // inertances scale with RR for the E wave to shorten with sqrt(RR) too
    p.Lmv /= s * s; p.Ltv /= s * s;
  }
  return p;
}

// ---- continuous findings (Echoyon) -------------------------------------------
// EchoSim's presets are points in the space of circulation parameters: normal, full
// tamponade, full right-ventricular pressure load, a valve lesion of some grade. A case
// with dials lies between them.
//  - A parameter that IS a lesion (the pericardial pressure, the pulmonary vascular
//    resistance, a regurgitant orifice: OWNED) moves from normal by its lesion's own
//    weight, whatever else the case has, so one finding never dilutes another.
//  - Every other parameter is a weighted mean of the presets (weights sum to 1), so
//    two findings together stay inside the range the presets span.
// With one finding at weight 1 the result is that preset's own circulation.
// Then the ventricle itself: its contractility (Emax) and its size are SOLVED so that
// the ejection fraction and end-diastolic volume of the solved loop are the case's.
const OWNED = ['Ppc', 'Kpc', 'Lsv', 'Rpvr', 'Cpa', 'Zpa', 'reflG', 'reflT', 'Lpa', 'kVI', 'Atr', 'Kmv', 'Rao', 'asdA', 'vsdA', 'kLv', 'Vk'];
// a preset's parameters with the implied ones written out, so that they can be mixed
function explicitParams(path) {
  const p = circParams(path);
  if (p.reflG == null) p.reflG = 0.6 * p.Rpvr / (p.Rpvr + 0.35);
  if (p.reflT == null) p.reflT = clamp(0.045 * p.Cpa / 1.2, 0.04, 0.14);
  if (p.raW2 == null) p.raW2 = p.raW;
  if (p.raLead == null) p.raLead = RV_TIMING.raLead * timeScale(path);
  p.gmr = p.Rmr === Infinity ? 0 : 1 / p.Rmr;                   // (a conductance: 0 when competent)
  if (p.raDescRet == null) p.raDescRet = [0.266, 0.469, 1, 0.001];   // (all of it let go at once)
  p.filling = path.tamponade ? p.laOff : p.Pla0;                // mean LA pressure above the pericardial
  return p;
}
const BOTH_LOADS = 0.4;
const CONGESTION = { below: 55, perPoint: 0.36, max: 14 };       // LA pressure rise (mmHg) with a falling EF: 10 at 27 %
function mixedParams(path) {
  const d = path.dials, hr = heartRate(path), flags = flagsOf(path);
  const p0 = explicitParams({ hr }), valve = Object.keys(flags).some((f) => f !== 'grade');
  const presets = [];
  if (valve) presets.push([1, explicitParams({ ...flags, hr })]);
  if (d.rvStrain > 0) presets.push([d.rvStrain, explicitParams({ rvpo: true, hr })]);
  if (d.tamponade > 0) presets.push([d.tamponade, explicitParams({ tamponade: true, hr })]);
  const p = { ...p0 };
  if (presets.length) {
    const none = presets.reduce((a, [w]) => a * (1 - w), 1), sum = presets.reduce((a, [w]) => a + w, 0);
    const share = presets.map(([w]) => (1 - none) * w / sum);
    const mean = (at) => presets.reduce((a, [, q], i) => a + share[i] * at(q), none * at(p0));
    for (const k of Object.keys(p0)) {
      if (OWNED.includes(k) || k === 'gmr') p[k] = presets.reduce((a, [w, q]) => a + w * (q[k] - p0[k]), p0[k]);
      else if (k === 'raDescRet') p[k] = p0[k].map((_, i) => mean((q) => q.raDescRet[i]));
      else if (Number.isFinite(p0[k])) p[k] = mean((q) => q[k]);
    }
    p.reflG = Math.min(1, p.reflG);
    // (a loaded right ventricle that is also squeezed from outside: full tamponade is solved
    // at 110 a minute, and that much more flow through the whole added resistance asked of
    // the right ventricle a pressure of ~122 mmHg. The share BOTH_LOADS of the resistance is
    // let go where both are complete, which keeps the pressure across its wall at strain's own)
    p.Rpvr = p0.Rpvr + (p.Rpvr - p0.Rpvr) * (1 - BOTH_LOADS * d.rvStrain * d.tamponade);
    p.Cpa = Math.max(0.5, p.Cpa);
  }
  p.Rmr = p.gmr > 0 ? 1 / p.gmr : Infinity;
  if (d.efPct != null) {
    p.filling += (1 - 0.8 * d.tamponade) * Math.min(CONGESTION.max, CONGESTION.perPoint * Math.max(0, CONGESTION.below - d.efPct));
  }
  p.Pla0 = p.filling + p.Ppc;
  if (d.tamponade > 0) {
    const t = presets[presets.length - 1][1];
    p.breath = { la: d.tamponade * t.respLa, sept: d.tamponade * t.septShift };
  }
  return p;
}
// Mean arterial pressure is held inside this window while the ventricle is solved for a
// stated EF or volume (the vessels tighten or relax): without it an EF of 15 % in a
// ventricle of normal size leaves an arterial pressure of ~20 mmHg.
const MAP_HELD = [65, 105];
const SOLVE = { ef: 0.05, edv: 0.2, max: 60, size: [0.08, 8] };
// A larger ventricle is a softer one, up to SOFT times normal; beyond that it no longer
// fills in the time there is, and more volume takes more filling pressure (mmHg).
const SOFT = 2.2, LOAD = 12;
const sized = (base, size) => {
  const soft = Math.min(size, SOFT), load = LOAD * Math.log(size / soft);
  return { ...base, Emin: base.Emin / soft, V0: base.V0 * soft, Pla0: base.Pla0 + load };
};
/** The next guess of a fixed-point iteration from its last ones ({ g: the step's result, f: its change }):
 *  the mix of them whose change is smallest (Anderson 1965), kept within a factor e of `x`. */
function extrapolated(past, x) {
  const last = past[past.length - 1], m = past.length - 1;
  if (!m) return last.g;
  const dF = past.slice(0, m).map((q, i) => q.f.map((_, k) => past[i + 1].f[k] - q.f[k])), dG = past.slice(0, m).map((q, i) => q.g.map((_, k) => past[i + 1].g[k] - q.g[k]));
  const dot = (a, b) => a.reduce((t, q, k) => t + q * b[k], 0);
  // (least squares by the normal equations, with a trace of damping: two steps may be parallel)
  const M = dF.map((a, i) => [...dF.map((b, j) => dot(a, b) * (i === j ? 1 + 1e-6 : 1)), dot(a, last.f)]);
  for (let c = 0; c < m; c++) {
    if (!(Math.abs(M[c][c]) > 1e-18)) return last.g;
    for (let r = 0; r < m; r++) if (r !== c) { const q = M[r][c] / M[c][c]; for (let k = c; k <= m; k++) M[r][k] -= q * M[c][k]; }
  }
  const w = M.map((r, i) => r[m] / r[i]);
  return last.g.map((q, k) => x[k] + clamp(q - w.reduce((t, a, i) => t + a * dG[i][k], 0) - x[k], -1, 1));
}
/**
 * The three values step() accepts, found from `start`; null when they are out of reach.
 * step(x, search) says { done: true }, { next } (its next guess) or null (out of reach);
 * without `search` it makes a full run from rest, whose word alone counts.
 * First quickly: short runs that each go on from the last one, with the steps extrapolated
 * from the last few (Anderson, on the logarithms). What that finds counts only if a full
 * run agrees; if it does not, or nothing is found, one plain step after another.
 * -> { x, by: 'short runs' | 'full runs' }
 */
export function findVentricle(step, start) {
  let x = start;
  const past = [], search = { cycles: 12, state: null };
  let sure = false;
  for (let i = 0; i < 40; i++) {
    const r = step(x, search);
    if (!r) break;
    search.cycles = 4;
    if (r.done && sure) {
      for (let k = 0; k < 6; k++) {                    // (a full run, and if need be a small correction)
        const full = step(x);
        if (!full) break;
        if (full.done) return { x, by: 'short runs' };
        x = full.next;
      }
      break;
    }
    sure = !!r.done;
    if (sure) { search.cycles = 12; past.length = 0; continue; }     // (let it settle, and look again)
    const lx = x.map(Math.log), lg = r.next.map(Math.log);
    past.push({ g: lg, f: lg.map((q, k) => q - lx[k]) });
    if (past.length > 4) past.shift();
    x = extrapolated(past, lx).map(Math.exp);
  }
  x = start;
  for (let i = 0; i < SOLVE.max; i++) {
    const r = step(x);
    if (!r) return null;
    if (r.done) return { x, by: 'full runs' };
    x = r.next;
  }
  return null;
}
const _ventricle = new BoundedMap(96);
/** The search for a case's ventricle: its first values [Emax, size, Rsys] and one step of it
 *  (see findVentricle), at the case's reference rate. */
export function ventricleProblem(path) {
  const d = path.dials, at = { ...dialsPath(d, path) }, base = mixedParams(at), cyc = cycleOf(at);
  const target = d.efPct != null ? 1 - d.efPct / 100 : null;
  const step = ([Emax, size, Rsys], search) => {
    const near = search ? 0.4 : 1;                 // (a short run has to come closer: the full one may differ a little)
    const p = { ...sized(base, size), Emax, Rsys }, s = simulate(at, p, search).sum;
    const flow = s.forwardSV / cyc, R = clamp(base.Rsys, (MAP_HELD[0] - p.Pven) / flow, (MAP_HELD[1] - p.Pven) / flow);
    if ((target == null || Math.abs(s.EF - d.efPct) < SOLVE.ef * near) && (d.edvMl == null || Math.abs(s.EDV - d.edvMl) < SOLVE.edv * near) && Math.abs(R / Rsys - 1) < 0.01) return { done: true, sum: s };
    // each ventricle's volumes scale with its size; its end-systolic volume above V0 is
    // its end-systolic pressure over Emax
    const size1 = d.edvMl != null ? size * Math.pow(d.edvMl / s.EDV, 0.9) : size;
    let Emax1 = base.Emax / size1;
    if (target != null) {
      const esv = target * (d.edvMl ?? s.EDV), over = Math.max(0.5, s.ESV - p.V0), v0 = base.V0 * Math.min(size1, SOFT);
      if (esv - v0 < 2) return null;               // (it would have to empty below its unstressed volume)
      Emax1 = Emax * clamp(over / (esv - v0), 0.4, 2.5);
    }
    if (!(size1 > SOLVE.size[0] && size1 < SOLVE.size[1]) || !Number.isFinite(Emax1)) return null;
    return { next: [Emax1, size1, Rsys + 0.7 * (R - Rsys)] };
  };
  return { start: [base.Emax, 1, base.Rsys], step };
}
/** { Emax, size, Rsys } of the case's ventricle, solved once at its reference rate. */
function ventricleOf(path) {
  const d = path.dials;
  if (d.efPct == null && d.edvMl == null) return null;
  let v = _ventricle.get(d.key);
  if (v) return v;
  const { step, start } = ventricleProblem(path), found = findVentricle(step, start);
  if (found) {
    v = Object.freeze({ Emax: found.x[0], size: found.x[1], Rsys: found.x[2] });
    _ventricle.set(d.key, v);
    return v;
  }
  throw new CaseUnreachableError(`The heart model cannot reach ${[d.efPct != null ? `an ejection fraction of ${d.efPct} %` : null, d.edvMl != null ? `an end-diastolic volume of ${d.edvMl} mL` : null].filter(Boolean).join(' with ')} together with the case's other findings.`);
}
function dialParams(path) {
  const p = mixedParams(path), v = ventricleOf(path), t = path.dials.tamponade;
  if (v) Object.assign(p, sized(p, v.size), { Emax: v.Emax, Rsys: v.Rsys });
  if (t > 0 && path.resp) {                                     // (the breath of a tamponade, by its degree: see circParams)
    const insp = path.resp === 'insp';
    p.Pla0 += p.breath.la * (insp ? -1 : 0.55);
    p.Emin *= insp ? 1 + p.breath.sept : 1 - 0.5 * p.breath.sept;
    p.vr = mix(1, insp ? 1.52 : 0.75, t);
    p.qvrRef = solved({ ...path, resp: undefined }).sum.forwardSV / cycleOf(path);
  }
  return p;
}

// Right-heart parameters per pathology (see circParams for the model):
//  - PH (rvpo): a high PVR; a hypertrophied but failing RV (RAP ~12), moderate TR
//  - severe MS: post-capillary PH, the PA pressure riding on the LA pressure plus
//    a reactive rise in PVR, with a little functional TR
//  - TR: a regurgitant orifice by grade into a dilated, compliant RA and RV
//  - DCM: biventricular failure, weak and stiff RV -> raised RAP
//  - ASD: the dilated, compliant right heart of chronic volume overload
//  - tamponade: pericardial pressure on every chamber
// The `resp` sub-state ('insp' / 'exp') of the tamponade case shifts the venous
// return and the pulmonary-venous (LA filling) pressure in opposite directions:
// each respiratory phase is solved as its own steady state.
function rightHeartParams(path, g) {
  const r = {};
  // (PH: a stiff proximal PA — a high characteristic impedance — and an early,
  // large reflected wave from the narrowed distal bed, which decelerates the RV
  // ejection in mid-systole: the notched RVOT envelope with a short acceleration
  // and ejection time; the hypertrophied RV relaxes more slowly than the normal
  // one, so it still holds pressure as the LV starts to fill)
  if (path.rvpo) Object.assign(r, { Rpvr: 0.78, Ermax: 0.81, Ermin: 0.0898, V0rv: 26.6, Era: 0.0567, V0ra: 37, Atr: 0.0997, Cpa: 1.2,
    Zpa: 0.045, reflG: 1.0, reflT: 0.065, Lpa: 0.0009, TRrv: 0.12, aRa: 1.0 });
  // (review 13, MOT-2: the right atrium of MS. With the review-12 kick — brief,
  // fully relaxed before contraction — the largest hepatic-vein forward wave was
  // the rebound of its relaxation, an end-diastolic surge 3 x the systolic wave;
  // moving the kick ~35 ms behind the LA's only carried that wave past the QRS,
  // into the long isovolumic contraction of the failing RV (pulmonic opening at
  // phase 0.18), and made the RA contract after the LA. Now the RA contracts
  // first again (raLead 0.019: its a wave peaks ~30 ms before the LA's, the
  // tricuspid A with the mitral A, tricuspid closure ~25 ms after contraction
  // onset) with a softer booster (aRa 0.81) that rises over ~60 ms and relaxes
  // slowly, raW2 0.31 — the pressure-loaded, hypertrophied atrium relaxes through
  // systole, so its refilling and the annular descent (raDesc 48) make one
  // systolic wave that peaks in mid-ejection, behind the stiffer central veins of
  // the normal heart: no forward peak before the pulmonic valve opens above
  // ~0.7 x S. a ~12, v ~8.6, mean ~8.7 mmHg.)
  // (review 13, PAT-8: the severe valve at 0.85 cm2 passes less flow — cardiac output
  // 3.4, was 3.7 L/min — so at the old resistance the PA pressure and the RV volume
  // fell with it, TR Vmax 3.39 m/s: an 'intermediate' probability of pulmonary
  // hypertension and an RV no longer dilated. Severe: Rpvr 0.455 and an RV
  // end-systolic elastance of 0.40 keep the case as it was — PASP ~61 mmHg, TR Vmax
  // ~3.5 m/s, RAP ~8.8, RVEDV ~215 mL.)
  if (path.mitralStenosis) Object.assign(r, { Rpvr: ({ mild: 0.12, moderate: 0.22, severe: 0.455 })[g], Ermax: g === 'severe' ? 0.40 : 0.425, Ermin: 0.0544, V0rv: 26, Cpa: 2.2, Atr: g === 'severe' ? 0.04 : 0, TRrv: 0.09,
    raW: 0.07, raW2: 0.31, raLead: 0.019, aRa: 0.81, raDesc: 48.3, Csv: 2.5, svLink: 0.43 });
  // TR: the RV-RA gradient falls as the regurgitant volume swells the RA v-wave;
  // (review 12: the TR flows only in systole and isovolumic relaxation, simulate)
  // severe TR comes with a mildly raised PA pressure and a plethoric IVC (RAP ~12)
  if (path.tr && !path.rvpo) Object.assign(r, ({
    mild: { Atr: 0.156, Era: 0.058, V0ra: 26, V0rv: 12, Ermin: 0.0344, Ermax: 0.62, Rpvr: 0.188 },
    moderate: { Atr: 0.325, Era: 0.0303, V0ra: 62, V0rv: 18.7, Ermin: 0.065, Ermax: 0.6, Rpvr: 0.154 },
    // severe: the RA is "ventricularised" — a dilated (RA ~95-125 mL, not the
    // ~450 mL of a slack chamber) but full, stiff atrium whose systolic filling by
    // the regurgitant volume is a giant c-v wave well above its weak a-wave, and
    // whose y descent is steep; the volume-loaded RV is compliant (RAP ~12).
    // (raDesc 0: in severe TR the x descent is obliterated. The regurgitant jet
    // fills the RA from the first instant of RV contraction and the c-v wave takes
    // the place of the systolic fall in RA pressure, so the hepatic-vein S wave is
    // reversed. With the annular-descent capacity of a competent valve the RA would
    // absorb the regurgitant volume at an almost flat pressure: v - a ~2.6 mmHg and
    // forward systolic hepatic flow, the picture of mild TR.)
    // (Rsv 0.012: the dilated cavae and hepatic veins of severe TR (IVC ~2.5 cm)
    // resist less than normal veins, so the end-diastolic forward flow is small
    // when the c-v wave arrives and the systolic reversal is well above any
    // forward systolic flow: reversed / forward ~1.7.)
    // (review 13, MOT-4: Rtv / Ltv at 0.4 / 0.45 of the normal valve's — the annulus
    // of severe functional TR is dilated to about twice the normal area, and inflow
    // resistance and inertance fall with it. At tricuspid opening the giant v wave
    // stands ~9 mmHg above the relaxing RV; through the normal valve's inertance that
    // gradient accelerated the inflow slowly to a long, low E, 0.72 m/s at the tips.
    // Through the dilated annulus the returning regurgitant volume is a tall, brief
    // E above 1 m/s — one of the supportive signs of severe TR — on a steep y descent.)
    severe: { Atr: 0.9, Era: 0.4, V0ra: 80, aRa: 0.1, raDesc: 0, Rsv: 0.012, V0rv: 23.5, Ermin: 0.065, Ermax: 0.55, Rpvr: 0.199, Rtv: 0.002, Ltv: 0.00036 },
  })[g]);
  if (path.dilated) Object.assign(r, ({
    borderline: { Ermax: 0.5, Ermin: 0.04 }, impaired: { Ermax: 0.4, Ermin: 0.055, V0rv: 40 },
    // (review 13, MOT-2: as in MS, the failing right atrium contracts before the
    // left — raLead 0.045 on the late, long LA kick, aAt 0.953: its a wave peaks
    // ~30 ms before the LA's, the tricuspid A with the mitral A — and relaxes slowly
    // through systole, raW2 0.30, behind the stiffer central veins of the normal
    // heart. With a brief kick that had relaxed by the QRS the largest hepatic-vein
    // forward wave was the rebound of that relaxation in isovolumic contraction,
    // 1.2-1.5 x the systolic wave that followed; now the forward flow builds to a
    // low mid-systolic S, about equal to D — the blunted S of a raised RA pressure)
    severe: { Ermax: 0.235, Ermin: 0.078, V0rv: 36, Era: 0.182, V0ra: 23, aRa: 0.4, raW: 0.07, raW2: 0.30, raLead: 0.045, Csv: 2.5, svLink: 0.43 },
  })[dcmSeverityOf(path)]);
  // (ASD: a vigorous RA kick ~30 ms ahead of the LA's opens the dip in the L->R
  // flow; the volume-loaded atria contract a little later in diastole)
  // (review 13, PAT-6: the dilated annulus of the volume-loaded right heart leaks a
  // trivial TR, Atr 0.03 cm2, whose jet carries the raised RV systolic pressure —
  // the PASP the learner measures)
  if (path.asd) Object.assign(r, { Ermin: 0.02, V0rv: 60, Era: 0.1, V0ra: 25, aRa: 3, aAt: 0.915, raLead: 0.035, Atr: 0.03 });
  if (path.tamponade) {
    // (review 12, MOT-9: at its sinus tachycardia the RA keeps ~20-30 mL into late
    // diastole — a compliant atrium over a larger unstressed volume — so both atria
    // still contract into a filled ventricle: a tricuspid and a mitral A wave in
    // each respiratory phase. The RA wall buckles once it has emptied, after its
    // contraction, and stays in until it refills in systole. Equalised diastolic
    // pressures ~15 mmHg (RAP 15, LA 18); the swing between expiration and
    // inspiration (aortic ~113/69 vs ~85/52) is a pulsus paradoxus of ~28 mmHg, with
    // the mitral E falling ~27 % and the tricuspid E rising ~45 % in inspiration)
    // (with the annular descent and the compliant caval bed of the merged model:
    // raDesc 10, not the normal 38 — the small, underfilled RV inside a tense sac
    // ejects ~30 mL and its annulus travels little, so the RA gains only a small
    // systolic capacity; the full descent kept the RA below its buckling pressure
    // for 0.7 of the cycle and, returned by the atrial kick, made the tricuspid A
    // twice the E. Kpc 0.125, between the 0.07 of the tachycardic retune and the
    // 0.20 tuned with the descent at 72 bpm: the tense sac holds the diastolic
    // caval inflow down, and with the plethoric, low-resistance cavae and hepatic
    // veins (Rsv 0.009, as in severe TR) the hepatic-vein flow is systolic-dominant,
    // D/S < 0.4 in every breath, while E and A still stand apart on both valves.
    // A slightly stiffer RV (Ermin 0.018) ends the short E sooner and the RA
    // booster (aRa 4.8) is retuned to the larger atrial preload the descent leaves:
    // tricuspid A/E ~0.9-0.95, the A 7-13 % above the E-wave trough.)
    // (review 13, MOT-2: the caval junction also carries the inertia of its blood
    // column, Lsv. The plethoric cavae are stiff — no soft segment takes up the
    // atrial kick — so the kick has to move the whole column, which a contraction
    // of 10-20 ms cannot: the 16-ms reversal spikes and the forward rebounds that
    // drew vertical streaks before each QRS on the hepatic-vein strip are gone.
    // What reverses the flow now is the atrium's own filling. The RA fills while
    // the ventricles eject (the only time the tamponaded heart's volume falls: the
    // S wave, ~0.4-0.5 m/s), the constrained RV takes part of that in its short E,
    // and the rest returns to the cavae through the low junction resistance (Rsv
    // 0.005, was 0.009): a smooth diastolic reversal of ~0.14 m/s over ~80 ms, every
    // wave slower than 25 mL/s per 4 ms. For that the RA is more compliant (Era
    // 0.083, was 0.123) inside a slightly stiffer sac (Kpc 0.143), with a weaker
    // booster (aRa 3.06) whose relaxation is slower than its rise (circParams raW2).
    // Tricuspid A/E 0.74 in expiration and 0.94 in inspiration, the A 9-22 % above
    // the E-wave trough; the mitral E falls ~29 % and the tricuspid E rises ~44 %
    // in inspiration; pulsus ~28 mmHg.
    // Still open: the reversal is as large in inspiration as in expiration. Each
    // breath is its own steady state, so the expiratory fall in venous return is a
    // shift of the mean by ~50 mL/s, small against the ~±150 mL/s the RA exchanges
    // with the cavae in a beat; and a reversal twice the normal AR needs slopes
    // above 25 mL/s per 4 ms in inspiration.)
    Object.assign(r, { Ppc: 14, Kpc: 0.1426, Era: 0.0834, V0ra: 11.59, Ermin: 0.018, V0rv: 20, laOff: 3.7, respLa: 0.58, septShift: 0.33, V0la: 15, aWave: 9.4, aRa: 3.061,
      raDesc: 8.601, Rsv: 0.005, Lsv: 0.0004017 });
    // (vr: the venous return, up in inspiration as the pleural pressure falls;
    // 1.52, was 1.47, with the retuned atrium: RVEDV 104 mL in inspiration as before)
    if (path.resp === 'insp') r.vr = 1.52;
    if (path.resp === 'exp') r.vr = 0.75;
  }
  return r;
}

// ---- intracardiac shunts (self-contained) ---------------------------------
// Secundum ASD and VSD as Bernoulli orifices between the modelled LEFT heart and
// the solved RIGHT heart (RA / RV pressures from the same loop):
//   Q = A_eff x 50 sqrt(|dP|) mL/s  (v = sqrt(dP/4) m/s = 50 sqrt(dP) cm/s)
// ASD: LA -> RA through the cycle, driven by the small LA-RA difference (a few
// mmHg: ~1 m/s), largest in late systole (LA v wave) and early diastole, with a
// dip as both atria contract. VSD: LV -> RV, a fast jet in systole that follows
// the LV-RV gradient (RV systolic ~25 mmHg), a trickle in diastole. Either way
// the pulmonary circuit carries the shunt on top of the systemic output, so
// Qp:Qs = (forward SV + shunt volume) / forward SV; the LA keeps its chronic mean
// pressure (Pla0) because the pulmonary venous return rises with the shunt.
function shuntParams(path) {
  return {
    asdA: path.asd ? 0.66 : 0,     // effective ASD orifice (cm2): the ~1.4 x 0.7 cm oval defect (0.77 cm2) x Cd ~0.85
    vsdA: path.vsd ? 0.12 : 0,     // restrictive VSD vena contracta (cm2)
  };
}
const orifice = (A, dP) => (A > 0 ? A * 50 * dP / Math.sqrt(Math.abs(dP) + 0.05) : 0);

// Mitral valve area (cm^2) per grade: the ONE area the leaflet geometry (planimetry)
// is drawn to. circParams' Rmv/Pla0 are tuned so the Hakki area of the solved
// circulation agrees with it (verify-anatomy checks this).
// (review 13, PAT-8: severe 0.85, not 0.95, so the teaching case sits clearly
// below the 1.0 cm2 severe cut-off by every method — the Hakki area ~0.90, the
// pressure half-time ~250 ms (220/PHT ~0.88) and planimetry — instead of on it)
export const MS_AREA = { mild: 1.8, moderate: 1.3, severe: 0.85 };

// Normalise a pathology's severity grade to 'mild' | 'moderate' | 'severe'.
// Default 'severe' preserves the original single-severity presets.
export function gradeOf(path = {}) {
  const gr = path.grade;
  return (gr === 'mild' || gr === 'moderate' || gr === 'severe') ? gr : 'severe';
}

// shunt-jet velocity (m/s, signed) from the pressure difference across it (Bernoulli)
const shuntV = (dP) => (dP >= 0 ? 1 : -1) * Math.sqrt(Math.abs(dP) / 4);

// Compliance of the central veins (mL/mmHg) at a mean RA pressure P: Csv while
// they are partly collapsed (P <= 4.6 mmHg), CsvMin once fully distended (P >= 9),
// a smooth step between (the IVC's distension range in anatomy.js ivcOfRap)
function veinCompliance(p, P) {
  const t = clamp((P - 4.6) / (9 - 4.6), 0, 1), s = t * t * (3 - 2 * t);
  return p.Csv + (p.CsvMin - p.Csv) * s;
}

// Integrate the closed loop to its limit cycle and return a sampled trace of one
// cycle plus scalar summary (EDV/ESV/SV/EF/pressures/gradients/regurg fraction).
// `search`: { cycles, state }: a short run that goes on from the state another one ended in
// (state: null for the first) and leaves its own there. Without it: the full run from rest.
function simulate(path, p = circParams(path), search = null) {
  const cycT = cycleOf(path), tw = { cyc: cycT, s: timeScale(path) };   // the case's cycle (s) and time scale
  const dt = cycT / STEPS;
  let Vlv = 120, Pao = 80, Qao = 0, Vla = 50, Qmv = 0;
  let edvPrev = 120, edvRun = 0;      // last cycle's EDV (annular-descent reference)
  let Ppv = p.Pla0 + p.Rpv * 90, qpvSum = 0;   // pulmonary venous pressure (see Pla0)
  const descNorm = 1 - Math.pow(0.4, 0.24);
  // LVOT/aortic inertance (mmHg·s²/mL) and aortic characteristic impedance (mmHg·s/mL)
  const L = p.Lao, Zc = p.Zc;
  // right heart: RV / RA volumes, PA (Windkessel) pressure, tricuspid and
  // pulmonary-valve flows, and the systemic venous pressure that feeds the RA
  let Vrv = 140, Vra = 45, Ppa = 14, Qtv = 0, Qpa = 0;
  let rvEdvPrev = 140, rvEdvRun = 0;  // last cycle's RV EDV (tricuspid annular-descent reference)
  // the RA descent's diastolic return (raDescRet): the capacity held at tricuspid
  // opening, and the time since (cycle fractions); rvSys: the RV has contracted
  let descHold = 0, tSinceTvo = 1, rvSys = false;
  let qsysSum = 0, qvrTarget = 85 * p.vr, praSum = 0, Psv = 4 + p.Ppc + p.Rsv * qvrTarget;
  // compliant central veins (see circParams): junction / upstream resistances,
  // the vein pressure and its compliance (set each cycle from the mean RAP)
  const RsvJ = p.Rsv * p.svLink, RsvU = p.Rsv - RsvJ;
  let Pcv = Psv - RsvU * qvrTarget, Ccv = p.Csv;
  let QvrI = qvrTarget;   // the inertial caval flow (Lsv)
  let ppaSum = 0, ppaMean = Ppa, pulseSum = 0, pulseMean = 0;
  let vtotSum = 0, vtotMean = Vlv + Vla + Vrv + Vra;
  // pulmonary wave reflection: coefficient and round-trip delay (see circParams)
  const reflG = p.reflG != null ? p.reflG : 0.6 * p.Rpvr / (p.Rpvr + 0.35);
  const reflT = p.reflT != null ? p.reflT : clamp(0.045 * p.Cpa / 1.2, 0.04, 0.14);
  const nRefl = Math.max(1, Math.round(reflT / dt));
  let qpaHist = new Float64Array(STEPS);          // Qpa over the last cycle (ring)
  const cycles = search ? search.cycles : NCYCLE, from = search?.state ? 1 : 0;
  if (from) ({ Vlv, Pao, Qao, Vla, Qmv, edvPrev, edvRun, Ppv, qpvSum, Vrv, Vra, Ppa, Qtv, Qpa, rvEdvPrev, rvEdvRun, descHold, tSinceTvo, rvSys, qsysSum, qvrTarget, praSum, Psv, Pcv, Ccv, QvrI, ppaSum, ppaMean, pulseSum, pulseMean, vtotSum, vtotMean, qpaHist } = search.state);

  const tr = {
    phase: new Float64Array(NSAMPLE), Plv: new Float64Array(NSAMPLE),
    Pao: new Float64Array(NSAMPLE), Vlv: new Float64Array(NSAMPLE),
    Qmv: new Float64Array(NSAMPLE), Qao: new Float64Array(NSAMPLE),
    Qmr: new Float64Array(NSAMPLE), Pla: new Float64Array(NSAMPLE),
    Vla: new Float64Array(NSAMPLE), Qpv: new Float64Array(NSAMPLE),
    Qasd: new Float64Array(NSAMPLE), Qvsd: new Float64Array(NSAMPLE),
    dPasd: new Float64Array(NSAMPLE), dPvsd: new Float64Array(NSAMPLE),
    Prv: new Float64Array(NSAMPLE), Pra: new Float64Array(NSAMPLE), Ppa: new Float64Array(NSAMPLE),
    Vrv: new Float64Array(NSAMPLE), Vra: new Float64Array(NSAMPLE),
    Qtv: new Float64Array(NSAMPLE), Qpa: new Float64Array(NSAMPLE), Qtr: new Float64Array(NSAMPLE),
    Qvr: new Float64Array(NSAMPLE), Ppc: new Float64Array(NSAMPLE),
  };

  for (let cyc = 0; cyc < cycles; cyc++) {
    const record = cyc === cycles - 1;
    let sIdx = 0;
    if (cyc + from > 0) {
      edvPrev = edvRun; rvEdvPrev = rvEdvRun; Ppv = p.Pla0 + p.Rpv * qpvSum / STEPS;
      // venous return: its mean equals the systemic flow of the last cycle (x the
      // respiratory factor); the RA pressure is whatever the RV needs to pump it
      qvrTarget = p.vr * (p.qvrRef != null ? p.qvrRef : qsysSum / STEPS);
      Psv = praSum / STEPS + p.Rsv * qvrTarget;
      Ccv = veinCompliance(p, praSum / STEPS);
      ppaMean = ppaSum / STEPS; pulseMean = pulseSum / STEPS; vtotMean = vtotSum / STEPS;
    }
    edvRun = 0; rvEdvRun = 0; qpvSum = 0; qsysSum = 0; praSum = 0; ppaSum = 0; pulseSum = 0; vtotSum = 0;
    for (let s = 0; s < STEPS; s++) {
      const tau = s / STEPS;
      const a = activation(tau, p.TR, p.TC);
      // the RV on its own activation: delayed, with its own rise and decay times (RV_TIMING)
      const tauR = tau - p.rvDelay < 0 ? tau - p.rvDelay + 1 : tau - p.rvDelay;
      const aR = activation(tauR, p.TRrv, p.TCrv);
      const E = p.Emin + (p.Emax - p.Emin) * a;
      const vtot = Vlv + Vla + Vrv + Vra;
      vtotSum += vtot;
      const Ppc = p.Ppc + p.Kpc * (vtot - (p.Vref != null ? p.Vref : vtotMean));   // pericardial pressure
      const Erv = p.Ermin + (p.Ermax - p.Ermin) * aR;
      const Prv = Erv * (Vrv - p.V0rv) + Ppc;
      // (kLv: the steep end of a restrictive LV's passive pressure-volume curve)
      const PlvOwn = E * (Vlv - p.V0) + (p.kLv ? (1 - a) * p.kLv * Math.max(0, Vlv - p.Vk) ** 2 : 0) + Ppc;
      // interdependence: the septum is pushed into the LV while the RV is still
      // activated (its prolonged systole and slow relaxation) and its pressure
      // exceeds the LV's — the LV's early filling, not its end-diastolic volume
      const Plv = PlvOwn + p.kVI * Math.min(1, 5 * aR) * Math.max(0, Prv - PlvOwn);
      if (Vlv > edvRun) edvRun = Vlv;
      const desc = p.laDesc * Math.max(0, 1 - Math.pow(Math.min(1, Vlv / edvPrev), 0.24)) / descNorm;
      const xla = Math.max(0, Vla - p.V0la - desc);
      const Pla = p.ElaMin * xla * (1 + p.kLa * xla + p.aWave * atrialAct(tau, p.aAt, p.aW)) + Ppc;
      // right heart (same activation clock); the RA contracts ~25 ms before the LA.
      // Transmural RA pressure may fall below zero in tamponade (the wall buckles).
      // (descRa: the tricuspid annulus descends as the RV ejects and enlarges the
      // RA, the x-descent; it follows the RV volume, so it runs on the RV's clock)
      if (Vrv > rvEdvRun) rvEdvRun = Vrv;
      let descRa = p.raDesc ? p.raDesc * Math.max(0, 1 - Math.pow(Math.min(1, Vrv / rvEdvPrev), 0.24)) / descNorm : 0;
      // (after tricuspid opening the annulus returns on its own, slower clock: the
      // capacity the descent opened is held, then released over raDescRet, so the RA
      // empties into the filling RV — the y descent — instead of being squeezed
      // back to its end-diastolic capacity as fast as the RV refills)
      if (p.raDescRet && descHold > 0) {
        const [t0, t1, fe = 0, te = 0.1] = p.raDescRet, ss = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
        descRa = Math.max(descRa, descHold * (1 - fe * ss(tSinceTvo / te) - (1 - fe) * ss((tSinceTvo - t0) / (t1 - t0))));
      }
      const Pra = p.Era * (1 + p.aRa * atrialAct(tau, p.aAt - (p.raLead != null ? p.raLead : RV_TIMING.raLead), p.raW, p.raW2 || p.raW)) * (Vra - p.V0ra - descRa) + Ppc;
      // mitral valve: a diode with resistance AND inertance (semi-implicit, like
      // the aortic outflow below); it opens when LA > LV and shuts as the
      // forward flow decelerates to zero
      if (Qmv > 0 || Pla > Plv) {
        Qmv = (Qmv + dt / p.Lmv * (Pla - Plv)) / (1 + dt * (p.Rmv + p.Kmv * Qmv) / p.Lmv);
        if (Qmv < 0) Qmv = 0;
      }
      if (Qtv > 0 || Pra > Prv) {                         // tricuspid valve (as the mitral)
        Qtv = (Qtv + dt / p.Ltv * (Pra - Prv)) / (1 + dt * p.Rtv / p.Ltv);
        if (Qtv < 0) Qtv = 0;
      }
      tSinceTvo += 1 / STEPS;
      if (aR > 0.5) rvSys = true;
      else if (rvSys && Qtv > 0) { rvSys = false; descHold = descRa; tSinceTvo = 0; }   // tricuspid opening
      // pulmonary-vein inflow (bidirectional: atrial systole pushes a little back)
      // (the RV's systolic pulse reaches the veins through the pulmonary bed: a
      // share kPv of the PA systolic pressure rise rides on the venous pressure,
      // zero-mean over the cycle, which lifts the LA v-wave in late systole)
      const pPulse = Math.max(0, Ppa - ppaMean);
      pulseSum += pPulse;
      const Qpv = (Ppv + p.kPv * (pPulse - pulseMean) - Pla) / p.Rpv;
      qpvSum += Qpv;
      // aortic outflow has INERTIA (blood mass in the LVOT / proximal aorta) and
      // meets the aorta's characteristic impedance: the flow accelerates over
      // ~80-100 ms to a mid-systolic peak instead of jumping to its maximum the
      // instant the valve opens. Semi-implicit (stable) update; the valve closes
      // when the forward flow decelerates to zero.
      if (Qao > 0 || Plv > Pao) {
        Qao = (Qao + dt / L * (Plv - Pao)) / (1 + dt * (p.Rao + Zc) / L);
        if (Qao < 0) Qao = 0;
      }
      // the pressure the RV ejects into: the PA Windkessel plus the reflected
      // wave of the flow nRefl steps ago (Zpa x Qpa is the forward wave)
      const Pref = reflG * p.Zpa * qpaHist[(s - nRefl + STEPS) % STEPS];
      if (Qpa > 0 || Prv > Ppa + Pref) {                  // pulmonary valve / RVOT
        Qpa = (Qpa + dt / p.Lpa * (Prv - Ppa - Pref)) / (1 + dt * (p.Rpvl + p.Zpa) / p.Lpa);
        if (Qpa < 0) Qpa = 0;
      }
      qpaHist[s] = Qpa;
      // MR only while the mitral valve is shut and the LV activated (QRS through
      // isovolumic relaxation), as for TR below: forward and regurgitant flow
      // cannot share one open orifice, and the 2-3 mmHg by which the LV pressure
      // overshoots the LA's after the E and A waves (inertial inflow still
      // running) is not a regurgitant gradient. Diastolic MR belongs to AV block.
      const Qmr = (p.Rmr !== Infinity && Plv > Pla && Qmv <= 0 && a > 0.01) ? (Plv - Pla) / p.Rmr : 0;
      // TR only while the tricuspid valve is shut and the RV activated (systole
      // and isovolumic relaxation): no leak while forward flow still crosses the
      // valve, nor through the closed valve in late diastole
      const Qtr = Prv > Pra && Qtv <= 0 && aR > 0.01 ? orifice(p.Atr, Prv - Pra) : 0;
      const Qsys = (Pao - p.Pven) / p.Rsys;
      qsysSum += Qsys;
      // caval inflow (phasic) through the compliant central veins: the vein
      // pressure is updated semi-implicitly (stable at any compliance; a stiff
      // vein, Ccv -> 0, is the plain resistance Rsv)
      // (Lsv > 0: the junction also carries the inertia of its blood column, so the
      // caval flow follows the vein-to-atrium pressure difference with a lag,
      // L dQ/dt = Pcv - Pra - RsvJ Q, semi-implicit like the valve inflows; the vein
      // is then filled from upstream and drained by that flow)
      const kcv = dt / Ccv;
      let Qvr;
      if (p.Lsv > 0) {
        QvrI = (QvrI + dt / p.Lsv * (Pcv - Pra)) / (1 + dt * RsvJ / p.Lsv);
        Pcv = (Pcv + kcv * (Psv / RsvU - QvrI)) / (1 + kcv / RsvU);
        Qvr = QvrI;
      } else {
        Pcv = (Pcv + kcv * (Psv / RsvU + Pra / RsvJ)) / (1 + kcv * (1 / RsvU + 1 / RsvJ));
        Qvr = (Pcv - Pra) / RsvJ;
      }
      praSum += Pra; ppaSum += Ppa;
      const Qlung = (Ppa - Pla) / p.Rpvr;                 // through the pulmonary bed
      const dPasd = p.asdA ? Pla - Pra : 0, dPvsd = p.vsdA ? Plv - Prv : 0;
      const Qasd = orifice(p.asdA, dPasd), Qvsd = orifice(p.vsdA, dPvsd);
      Vlv += (Qmv - Qao - Qmr - Qvsd) * dt;
      Vla += (Qpv + Qmr - Qmv - Qasd) * dt;
      Pao += ((Qao - Qsys) / p.Cao) * dt;
      Vrv += (Qtv + Qvsd - Qpa - Qtr) * dt;
      Vra += (Qvr + Qasd + Qtr - Qtv) * dt;
      Ppa += ((Qpa - Qlung) / p.Cpa) * dt;
      if (Vlv < 0) Vlv = 0;
      if (Vrv < 0) Vrv = 0;
      if (Vra < 0) Vra = 0;

      if (record) {
        // write this step into every sample slot it covers
        const target = Math.floor((s + 1) * NSAMPLE / STEPS);
        while (sIdx < target && sIdx < NSAMPLE) {
          tr.phase[sIdx] = sIdx / NSAMPLE;
          tr.Plv[sIdx] = Plv; tr.Pao[sIdx] = Pao + Zc * Qao; tr.Vlv[sIdx] = Vlv;   // Pao: ascending-aortic pressure
          tr.Qmv[sIdx] = Qmv; tr.Qao[sIdx] = Qao; tr.Qmr[sIdx] = Qmr; tr.Pla[sIdx] = Pla;
          tr.Vla[sIdx] = Vla; tr.Qpv[sIdx] = Qpv;
          tr.Qasd[sIdx] = Qasd; tr.Qvsd[sIdx] = Qvsd; tr.dPasd[sIdx] = dPasd; tr.dPvsd[sIdx] = dPvsd;
          tr.Prv[sIdx] = Prv; tr.Pra[sIdx] = Pra; tr.Ppa[sIdx] = Ppa + p.Zpa * Qpa + Pref;
          tr.Vrv[sIdx] = Vrv; tr.Vra[sIdx] = Vra; tr.Qtv[sIdx] = Qtv; tr.Qpa[sIdx] = Qpa; tr.Qtr[sIdx] = Qtr;
          tr.Qvr[sIdx] = Qvr; tr.Ppc[sIdx] = Ppc;
          sIdx++;
        }
      }
    }
  }

  if (search) search.state = { Vlv, Pao, Qao, Vla, Qmv, edvPrev, edvRun, Ppv, qpvSum, Vrv, Vra, Ppa, Qtv, Qpa, rvEdvPrev, rvEdvRun, descHold, tSinceTvo, rvSys, qsysSum, qvrTarget, praSum, Psv, Pcv, Ccv, QvrI, ppaSum, ppaMean, pulseSum, pulseMean, vtotSum, vtotMean, qpaHist };

  // summary scalars from the recorded cycle
  let EDV = -1e9, ESV = 1e9, PlvSys = -1e9, PaoSys = -1e9, PaoDia = 1e9;
  let grad = 0, fwd = 0, regurg = 0, tMin = 0, PlaAtSys = 0, gradMV = 0, mvSum = 0, mvN = 0;
  let QaoMax = 0, QmvMax = 0, QmrMax = 0, iQmax = 0, iOpen = -1, iClose = -1, mrGradMax = 0;
  let shunt = 0, vAsdMax = 0, vAsdMin = 0, vVsdMax = 0;
  const dtS = cycT / NSAMPLE;
  for (let i = 0; i < NSAMPLE; i++) {
    if (tr.Vlv[i] > EDV) EDV = tr.Vlv[i];
    if (tr.Vlv[i] < ESV) { ESV = tr.Vlv[i]; tMin = tr.phase[i]; }
    if (tr.Plv[i] > PlvSys) { PlvSys = tr.Plv[i]; PlaAtSys = tr.Pla[i]; }
    if (tr.Pao[i] > PaoSys) PaoSys = tr.Pao[i];
    if (tr.Pao[i] < PaoDia) PaoDia = tr.Pao[i];
    if (tr.Qao[i] > 1 && tr.Qao[i] * p.Rao > grad) grad = tr.Qao[i] * p.Rao;   // transvalvular drop
    if (tr.Qao[i] > QaoMax) { QaoMax = tr.Qao[i]; iQmax = i; }
    if (tr.Qao[i] > 1) { if (iOpen < 0) iOpen = i; iClose = i; }
    if (tr.Qmv[i] > 1) {                                   // transmitral LA-LV gradient during filling
      const dm = tr.Pla[i] - tr.Plv[i];
      if (dm > gradMV) gradMV = dm;
      mvSum += dm; mvN++;
    }
    if (tr.Qmv[i] > QmvMax) QmvMax = tr.Qmv[i];
    if (tr.Qmr[i] > QmrMax) QmrMax = tr.Qmr[i];
    if (tr.Qmr[i] > 0.5 && tr.Plv[i] - tr.Pla[i] > mrGradMax) mrGradMax = tr.Plv[i] - tr.Pla[i];
    fwd += tr.Qao[i] * dtS;
    regurg += tr.Qmr[i] * dtS;
    shunt += (tr.Qasd[i] + tr.Qvsd[i]) * dtS;
    vAsdMax = Math.max(vAsdMax, shuntV(tr.dPasd[i])); vAsdMin = Math.min(vAsdMin, shuntV(tr.dPasd[i]));
    vVsdMax = Math.max(vVsdMax, shuntV(tr.dPvsd[i]));
  }
  const SV = EDV - ESV;
  const sum = {
    EDV, ESV, SV, EF: EDV > 0 ? (SV / EDV) * 100 : 0,
    PlvSys, PaoSys, PaoDia, PlaAtSys, gradient: grad,
    // transmitral gradient (mmHg): peak and diastolic mean, and the Hakki valve area
    // (cardiac output L/min over sqrt(mean gradient)) — what continuity/PHT would report
    gradientMV: gradMV, meanGradMV: mvN ? mvSum / mvN : 0,
    mvaHakki: mvN && mvSum > 0 ? (SV * 60 / cycT / 1000) / Math.sqrt(mvSum / mvN) : 0,
    forwardSV: fwd, regurgVol: regurg,
    regurgFraction: SV > 0 ? clamp(regurg / SV, 0, 1) : 0,
    tMinVol: tMin,
    QaoMax, QmvMax, QmrMax, // per-cycle peak flows, for jet-velocity envelopes
    mrGradMax,              // peak LV-LA gradient while regurgitating (MR jet Vmax = sqrt(/4))
    accelTime: (iQmax - iOpen) * dtS, ejectTime: (iClose - iOpen + 1) * dtS,
    aAt: p.aAt,             // LA activation peak (phase): times the drawn atrium's booster
    // (review 13, MOT-1: the ventricles' relaxation times, cycle fractions of the
    // case's own cycle, which time the annuli's diastolic recoil, cardiac-model.js)
    TRlv: p.TR, TRrv: p.TRrv, rvDelay: p.rvDelay,
    Pla0: p.Pla0,           // chronic LA pressure (drives LA remodelling in the anatomy)
    // intracardiac shunt (ASD / VSD): net left-to-right volume per beat, the
    // pulmonary-to-systemic flow ratio and the shunt-jet velocities (m/s, + = L->R)
    shuntVol: shunt, QpQs: fwd > 0 ? (fwd + shunt) / fwd : 1,
    vAsdPeak: vAsdMax, vAsdMin, vVsdPeak: vVsdMax,
  };
  Object.assign(sum, laMetrics(tr, tw), inflowMetrics(tr, tw), rightMetrics(tr, p, fwd, tw));
  sum.hr = heartRate(path); sum.cycle = cycT;
  if (p.Kpc) { let v = 0; for (let i = 0; i < NSAMPLE; i++) v += tr.Vlv[i] + tr.Vla[i] + tr.Vrv[i] + tr.Vra[i]; sum.vtotMean = v / NSAMPLE; }
  // isovolumic relaxation: aortic closure to mitral opening
  if (sum.mvoPhase != null && iClose >= 0) sum.ivrt = (sum.mvoPhase * NSAMPLE - iClose - 1) * dtS;
  // (the phases the summary reports are cardiac phases, as hemodynamics() takes)
  if (tw.s !== 1) {
    sum.tMinVol = phaseOfTimeS(sum.tMinVol, tw.s);
    if (sum.mvoPhase != null) sum.mvoPhase = phaseOfTimeS(sum.mvoPhase, tw.s);
  }
  return { tr, sum, params: p };
}

// LA pressure and volume over the cycle: mean LAP, the systolic v-wave peak, the
// a-wave peak, and the reservoir (max), pre-atrial-contraction and minimum volumes
// with the passive (conduit) and active (booster) emptying fractions.
// Phase windows of the reference cycle moved onto a case's own cycle (heartRate,
// timeOfPhase; tw: { cyc, s }; identity at 72 bpm)
const TW_REF = { cyc: CYCLE, s: 1 };
const ws = (x, tw) => timeOfPhaseS(x, tw.s);
function laMetrics(tr, tw = TW_REF) {
  let pSum = 0, vWave = 0, aWaveP = 0, vMax = -1e9, vMin = 1e9;
  const vEnd = ws(0.56, tw), aOn = ws(0.84, tw), aEnd = ws(0.03, tw);
  for (let i = 0; i < NSAMPLE; i++) {
    const ph = tr.phase[i];
    pSum += tr.Pla[i];
    if (ph < vEnd && tr.Pla[i] > vWave) vWave = tr.Pla[i];
    if ((ph >= aOn || ph < aEnd) && tr.Pla[i] > aWaveP) aWaveP = tr.Pla[i];
    if (tr.Vla[i] > vMax) vMax = tr.Vla[i];
    if (tr.Vla[i] < vMin) vMin = tr.Vla[i];
  }
  const vPreA = tr.Vla[Math.round(aOn * NSAMPLE)];
  return {
    PlaMean: pSum / NSAMPLE, PlaVWave: vWave, PlaAWave: aWaveP,
    LAVmax: vMax, LAVmin: vMin, LAVpreA: vPreA,
    laPassiveEF: vMax > 0 ? (vMax - vPreA) / vMax : 0,
    laActiveEF: vPreA > 0 ? (vPreA - vMin) / vPreA : 0,
    laTotalEF: vMax > 0 ? (vMax - vMin) / vMax : 0,
    // booster share of the LA's total emptying (%), normally ~30-40 %
    laBoosterShare: vMax > vMin ? (vPreA - vMin) / (vMax - vMin) * 100 : 0,
  };
}

// Right heart from the solved curves: RV systolic / end-diastolic pressure, mean
// RAP and its a / v waves, PA systolic / diastolic / mean pressure, RV volumes,
// the TR jet (peak RV-RA systolic gradient -> Bernoulli velocity), the TR volume,
// Qp (RV forward volume) and Qp:Qs from the two outflows, and the share of the
// cycle the RA (transmural pressure < 0, i.e. inverted by the pericardium) and the
// RV are collapsed.
const RV_BUCKLE = 1.0;   // RV transmural pressure (mmHg) below which the free wall buckles
// (review 12, MOT-9: the RA free wall, thinner still, buckles the same way —
// pushed in by the pericardium once its distending pressure falls to ~1 mmHg,
// which a relaxing atrium reaches at its smallest volume, just after its
// contraction, against the end-diastolic peak of the pericardial pressure. Only
// under a pericardial pressure: without one nothing pushes the wall in)
const RA_BUCKLE = 1.0;
function rightMetrics(tr, p, fwdLV, tw = TW_REF) {
  let RVSP = -1e9, RVEDV = -1e9, RVESV = 1e9, raSum = 0, PASP = -1e9, PADia = 1e9, paSum = 0;
  let trGrad = 0, trVol = 0, qp = 0, raInv = 0, rvColl = 0, QtvMax = 0, QtrMax = 0, raA = -1e9, raV = -1e9, RVEDP = 0, raVmax = -1e9, raVmin = 1e9;
  const dtS = tw.cyc / NSAMPLE;
  const trEnd = ws(0.48, tw), aOn = ws(0.82, tw), aEnd = ws(0.03, tw), vOn = ws(0.25, tw), vEnd = ws(0.56, tw);
  for (let i = 0; i < NSAMPLE; i++) {
    const ph = tr.phase[i];
    if (tr.Prv[i] > RVSP) RVSP = tr.Prv[i];
    if (tr.Vrv[i] > RVEDV) { RVEDV = tr.Vrv[i]; RVEDP = tr.Prv[i]; }
    if (tr.Vrv[i] < RVESV) RVESV = tr.Vrv[i];
    raSum += tr.Pra[i]; paSum += tr.Ppa[i];
    if (tr.Ppa[i] > PASP) PASP = tr.Ppa[i];
    if (tr.Ppa[i] < PADia) PADia = tr.Ppa[i];
    if (ph < trEnd && tr.Prv[i] - tr.Pra[i] > trGrad) trGrad = tr.Prv[i] - tr.Pra[i];
    trVol += tr.Qtr[i] * dtS; qp += tr.Qpa[i] * dtS;
    if (p.Ppc > 0 && tr.Pra[i] - tr.Ppc[i] < RA_BUCKLE) raInv++;
    // (the thin RV free wall has almost no bending stiffness: it is pushed in
    // once its distending pressure falls to ~1 mmHg, in early diastole)
    if (tr.Prv[i] - tr.Ppc[i] < RV_BUCKLE) rvColl++;
    if (tr.Qtv[i] > QtvMax) QtvMax = tr.Qtv[i];
    if (tr.Qtr[i] > QtrMax) QtrMax = tr.Qtr[i];
    raVmax = Math.max(raVmax, tr.Vra[i]); raVmin = Math.min(raVmin, tr.Vra[i]);
    if ((ph >= aOn || ph < aEnd) && tr.Pra[i] > raA) raA = tr.Pra[i];
    if (ph >= vOn && ph < vEnd && tr.Pra[i] > raV) raV = tr.Pra[i];
  }
  // tricuspid E (early, rapid-filling) peak flow and the tricuspid A, the peak
  // inflow of atrial systole: from the RA's activation onset (2 widths before its
  // peak) or phase 0.8, whichever is later — at a tachycardia the E wave is still
  // decelerating at phase 0.8, and its tail is not the A wave (review 12, MOT-9)
  let tvE = 0, tvA = 0;
  const raOn = p.aAt - (p.raLead != null ? p.raLead : RV_TIMING.raLead) - 2 * p.raW;
  const eOn = ws(0.36, tw), tvAOn = Math.max(ws(0.8, tw), raOn - Math.floor(raOn)), eEnd = Math.max(ws(0.75, tw), tvAOn);
  for (let i = 0; i < NSAMPLE; i++) { const ph = tr.phase[i]; if (ph >= eOn && ph < eEnd) tvE = Math.max(tvE, tr.Qtv[i]); else if (ph >= tvAOn) tvA = Math.max(tvA, tr.Qtv[i]); }
  const RAP = raSum / NSAMPLE;
  return {
    RVSP, RVEDP, RVEDV, RVESV, RVSV: RVEDV - RVESV, RVEF: RVEDV > 0 ? (RVEDV - RVESV) / RVEDV * 100 : 0,
    RAP, RAPaWave: raA, RAPvWave: raV,
    PASP, PADia, mPAP: paSum / NSAMPLE,
    trGradMax: trGrad, trVmax: Math.sqrt(Math.max(0, trGrad) / 4), trRegurgVol: trVol,
    Qp: qp, QpQsRV: fwdLV > 0 ? qp / fwdLV : 1,
    Ppc: p.Ppc, raInvFrac: raInv / NSAMPLE, rvCollapseFrac: rvColl / NSAMPLE,
    QtvMax, QtvE: tvE, QtvA: tvA,
    QtrMax, Atr: p.Atr || 0,   // peak TR flow (mL/s) and the effective regurgitant orifice (cm2): size the colour jet
    RAVmax: raVmax, RAVmin: raVmin,   // solved RA volume range (mL)
  };
}

// Mitral-inflow (E/A) envelope metrics read off the modelled transmitral flow.
// The Doppler velocity is the flow scaled by a constant orifice area (and in MS
// the E-wave peak IS the Bernoulli peak gradient), so the timing and shape ratios
// below are what a PW/CW trace of the inflow shows:
//   eAccel  time from mitral opening to the E peak (s)
//   eDT     deceleration time: E peak to where the deceleration slope (fitted
//           between 85 % and 45 % of E) reaches baseline (s)
//   pht     pressure half-time: E peak to E/sqrt(2) on the velocity (s), the
//           early (steep) slope extrapolated if the A wave arrives first
//   diastasis  lowest flow between the E and A waves as a fraction of E
//   eaFlow  E / A peak-flow ratio; aPresent: an A-wave bump above the pre-A flow
function inflowMetrics(tr, tw = TW_REF) {
  const dtS = tw.cyc / NSAMPLE, Q = tr.Qmv;
  let iO = -1;
  for (let i = Math.round(ws(0.3, tw) * NSAMPLE); i < NSAMPLE; i++) if (Q[i] > 0.5) { iO = i; break; }
  if (iO < 0) return {};
  const iAon = Math.round(ws(0.86, tw) * NSAMPLE);
  let iE = iO;
  for (let i = iO; i < iAon; i++) { if (Q[i] > Q[iE]) iE = i; else if (Q[i] < 0.7 * Q[iE]) break; }
  const E = Q[iE];
  const cross = (frac) => {          // first time after the E peak the flow drops below frac·E
    for (let i = iE; i < iAon; i++) if (Q[i] <= frac * E) {
      const f = (Q[i - 1] - frac * E) / Math.max(1e-9, Q[i - 1] - Q[i]);
      return (i - 1 + f) * dtS;
    }
    return null;
  };
  const tE = iE * dtS, t85 = cross(0.85), t45 = cross(0.45);
  let eDT = null;
  if (t85 != null && t45 != null && t45 > t85) eDT = (t85 - tE) + 0.85 * (t45 - t85) / 0.40;
  else if (t85 != null) {             // slow (ski-slope) decay: slope from the peak to the pre-A flow
    const qA = Q[iAon - 1], tA = (iAon - 1) * dtS;
    eDT = E > qA ? (tA - tE) * E / (E - qA) : null;
  }
  let pht = cross(Math.SQRT1_2);
  if (pht != null) pht -= tE;
  else {
    // (review 13, PAT-8: the slope of the ski slope itself, from the E peak to its
    // lowest point before the A wave; the flow at a fixed phase was read on the
    // A wave's upstroke in severe MS, which flattened the slope)
    let iM = iE + 1;
    for (let i = iE + 1; i < iAon; i++) if (Q[i] < Q[iM]) iM = i;
    const qA = Q[iM], tA = iM * dtS;
    pht = E > qA ? (tA - tE) * (1 - Math.SQRT1_2) * E / (E - qA) : null;
  }
  // diastasis: the flow nadir between the E and A waves (up to the A-wave upstroke)
  let dMin = Infinity, q75 = 0;
  for (let i = iE; i < Math.round(ws(0.90, tw) * NSAMPLE); i++) dMin = Math.min(dMin, Q[i]);
  for (let i = Math.round(ws(0.75, tw) * NSAMPLE); i <= Math.round(ws(0.82, tw) * NSAMPLE); i++) q75 = Math.max(q75, Q[i]);
  let A = 0;
  for (let i = iAon - 4; i < NSAMPLE + 8; i++) A = Math.max(A, Q[i % NSAMPLE]);
  const preA = Q[iAon - 6];
  return {
    mvoPhase: iO / NSAMPLE, eAccel: (iE - iO) * dtS, eDT, pht, QmvE: E,
    diastasis: E > 0 ? dMin / E : 0, lateDiastolic: E > 0 ? q75 / E : 0, eaFlow: A > 0 ? E / A : null,
    aPresent: A > preA * 1.15 + 2,
  };
}

// ---- memoisation ---------------------------------------------------------
// The integration is heavy but depends only on the pathology flags, so cache by
// a signature of the mechanically-relevant flags (identical to how echo.js
// memoises its fixed-phase geometries). Bounded: one entry per distinct case.
const _cache = new BoundedMap(96);
function sig(path) {
  return [path.aorticStenosis, path.lvh, path.dilated, path.mr, path.mitralStenosis,
    path.rwma ? 1 : 0, path.rvpo, path.asd, path.vsd, path.tr, path.tamponade, path._legacyLA].map((v) => (v ? 1 : 0)).join('') + ':' + gradeOf(path)
    + ':' + (path.dilated ? dcmSeverityOf(path) : '') + ':' + (tamponadeOf(path) && path.resp ? path.resp + (path.resp === 'mix' ? path.respW : '') : '')
    + (path.degree ? ':degree' + JSON.stringify(path.degree) : '') + (heartRate(path) !== HR_REF ? ':hr' + heartRate(path) : '') + (path.dials ? ':dials' + path.dials.key : '');
}
function solved(path) {
  const key = sig(path) + rwmaSig(path);
  let r = _cache.get(key);
  if (!r) {
    // (a blend between the expiratory and inspiratory states: respPath)
    r = tamponadeOf(path) && path.resp === 'mix'
      ? blendSolved(solved({ ...path, resp: 'exp', respW: undefined }), solved({ ...path, resp: 'insp', respW: undefined }), path.respW)
      : simulate(path);
    _cache.set(key, r);
    if (!path.dials && path.tamponade && !path.resp) Object.assign(r.sum, respMetrics(path));
  }
  return r;
}

// ---- a worked-out circulation as plain data (Echoyon) -------------------------
// Working a case out is the slow part of a new case. What was worked out can be handed to
// another copy of the engine (a worker), which then has nothing to solve.
const statePaths = (path) => (tamponadeOf(path) ? [path, respPath(path, 'exp'), respPath(path, 'insp')] : [path]);
/** The solved circulation of `path` (in tamponade: of its breath too), ready for structured cloning. */
export function solvedState(path) {
  return { ventricle: path.dials ? [path.dials.key, ventricleOf(path)] : null, circulations: statePaths(path).map((q) => [sig(q) + rwmaSig(q), solved(q)]) };
}
/** Take over what solvedState() gave, here or in another copy of the engine. path: the case
 *  it should be for; a state of another case, or something that is no such state, is refused
 *  (InputError) and nothing is taken over. */
export function loadSolvedState(data, path = null) {
  const { ventricle, circulations } = data || {};
  const pair = (v) => Array.isArray(v) && v.length === 2 && typeof v[0] === 'string';
  const whole = (ventricle === null || (pair(ventricle) && (ventricle[1] === null || ['Emax', 'size', 'Rsys'].every((k) => Number.isFinite(ventricle[1][k])))))
    && Array.isArray(circulations) && circulations.length > 0
    && circulations.every((c) => pair(c) && c[1]?.sum && c[1].params && c[1].tr?.Vlv?.length === NSAMPLE && Number.isFinite(c[1].sum.EDV));
  if (!whole) throw new InputError('This is not a solved state');
  if (path) {
    const want = statePaths(path).map((q) => sig(q) + rwmaSig(q));
    if ((path.dials?.key ?? null) !== (ventricle?.[0] ?? null) || want.length !== circulations.length || want.some((k, i) => k !== circulations[i][0])) throw new InputError('This solved state belongs to another case');
  }
  if (ventricle?.[1]) _ventricle.set(ventricle[0], Object.freeze({ ...ventricle[1] }));
  for (const [key, r] of circulations) if (!_cache.has(key)) _cache.set(key, r);
}

// ---- respiration (tamponade) ------------------------------------------------
// One breath spans three beats — expiration, inspiration, expiration — on the
// spectral display (echo.js specBeats) and, counted from playback, on the
// B-mode (breathOf: the respiratory phase of beat n). Each respiratory phase is
// its own solved circulation; respPath(path, w) gives the one path object per
// state of a case, w = the inspiratory share (0 expiration, 1 inspiration, or
// 'exp' / 'insp'), and in between a blend of the two solved states ('mix'),
// quantised to RESP_STEPS so each step's per-path caches stay warm: the B-mode
// carries a beat's state into the next across diastole instead of jumping at
// the QRS.
const BREATH = ['exp', 'insp', 'exp'];
export function breathOf(n) { return BREATH[((n % 3) + 3) % 3]; }
const RESP_STEPS = 12;
const _respPaths = new WeakMap();
export function respPath(path, w) {
  let r = _respPaths.get(path);
  if (!r) { r = []; _respPaths.set(path, r); }
  const x = w === 'insp' ? 1 : w === 'exp' ? 0 : clamp(+w || 0, 0, 1);
  const k = Math.round(x * RESP_STEPS);
  if (!r[k]) r[k] = k === 0 ? { ...path, resp: 'exp' } : k === RESP_STEPS ? { ...path, resp: 'insp' } : { ...path, resp: 'mix', respW: k / RESP_STEPS };
  return r[k];
}
function blendSolved(a, b, w) {
  const tr = {}, sum = {};
  for (const k of Object.keys(a.tr)) {
    const x = a.tr[k], y = b.tr[k], z = new Float64Array(x.length);
    for (let i = 0; i < x.length; i++) z[i] = x[i] + (y[i] - x[i]) * w;
    tr[k] = z;
  }
  for (const k of Object.keys(a.sum)) {
    const x = a.sum[k], y = b.sum[k];
    sum[k] = typeof x === 'number' && typeof y === 'number' ? x + (y - x) * w : w < 0.5 ? x : y;
  }
  return { tr, sum, params: w < 0.5 ? a.params : b.params };
}

// Tamponade: respiratory variation of the mitral and tricuspid E waves, from the
// inspiratory and expiratory steady states (each its own solved circulation).
// Mitral E falls in inspiration, tricuspid E rises: % = (max - min) / max.
function respMetrics(path) {
  const i = solved({ ...path, resp: 'insp' }).sum, e = solved({ ...path, resp: 'exp' }).sum;
  const v = (a, b) => (Math.max(a, b) > 0 ? (Math.max(a, b) - Math.min(a, b)) / Math.max(a, b) * 100 : 0);
  return {
    mvEResp: v(e.QmvE || 0, i.QmvE || 0), tvEResp: v(i.QtvE || 0, e.QtvE || 0),
    mvEInsp: i.QmvE, mvEExp: e.QmvE, tvEInsp: i.QtvE, tvEExp: e.QtvE, svInsp: i.SV, svExp: e.SV,
  };
}

// Reusable singleton so the ~per-frame call in geometryAt allocates nothing.
const _state = {
  phase: 0, Plv: 0, Pao: 0, Vlv: 0, Pla: 0, Qmv: 0, Qao: 0, Qmr: 0, vAsd: 0, vVsd: 0, Qasd: 0, Qvsd: 0,
  Prv: 0, Pra: 0, Ppa: 0, Ppc: 0, Vrv: 0, Vra: 0, Qtv: 0, Qpa: 0, Qtr: 0,
  Qvr: 0, Qpv: 0, Vla: 0,
  rho: 1, kv: 0, sum: null,
};

// Instantaneous circulation state at a cardiac phase (linear-interpolated from
// the cached limit-cycle trace). `rho` = Vlv/EDV (cavity-volume ratio that drives
// the geometry); `kv` = (EDV−Vlv)/(EDV−ESV) normalised contraction fraction.
export function hemodynamics(phase, path = {}) {
  const { tr, sum } = solved(path);
  // (a case on its own cycle stores its trace by time: timeOfPhase)
  const x = ((timeOfPhase(phase, path) % 1) + 1) % 1 * NSAMPLE;
  const i0 = Math.floor(x) % NSAMPLE;
  const i1 = (i0 + 1) % NSAMPLE;
  const f = x - Math.floor(x);
  const lerp = (arr) => arr[i0] + (arr[i1] - arr[i0]) * f;
  _state.phase = phase;
  _state.Plv = lerp(tr.Plv); _state.Pao = lerp(tr.Pao); _state.Vlv = lerp(tr.Vlv);
  _state.Pla = lerp(tr.Pla); _state.Qmv = lerp(tr.Qmv); _state.Qao = lerp(tr.Qao);
  _state.Qmr = lerp(tr.Qmr);
  // solved right heart and pericardium
  _state.Prv = lerp(tr.Prv); _state.Pra = lerp(tr.Pra); _state.Ppa = lerp(tr.Ppa); _state.Ppc = lerp(tr.Ppc);
  _state.Vrv = lerp(tr.Vrv); _state.Vra = lerp(tr.Vra);
  _state.Qtv = lerp(tr.Qtv); _state.Qpa = lerp(tr.Qpa); _state.Qtr = lerp(tr.Qtr);
  _state.Qasd = lerp(tr.Qasd); _state.Qvsd = lerp(tr.Qvsd);
  // solved venous inflow: caval (systemic veins -> RA) and pulmonary-venous
  // (veins -> LA) flow, mL/s (+ toward the atrium), for the venous Doppler traces
  _state.Qvr = lerp(tr.Qvr); _state.Qpv = lerp(tr.Qpv); _state.Vla = lerp(tr.Vla);
  _state.vAsd = shuntV(lerp(tr.dPasd)); _state.vVsd = shuntV(lerp(tr.dPvsd));
  _state.rho = sum.EDV > 0 ? clamp(_state.Vlv / sum.EDV, 0.05, 1) : 1;
  _state.kv = sum.SV > 0 ? clamp((sum.EDV - _state.Vlv) / sum.SV, 0, 1.2) : 0;
  _state.sum = sum;
  return _state;
}

// Scalar summary of the loop (EDV/ESV/SV/EF/pressures/gradient/regurg fraction).
export function hemoSummary(path = {}) { return solved(path).sum; }

/**
 * What an echo laboratory measures at the two valves, from the solved beat (Echoyon):
 *  - aorticAreaCm2: the continuity equation, forward stroke volume over the velocity-time
 *    integral of the jet (its velocity from the pressure drop, 4 v^2),
 *  - aorticPeakVelocity (m/s), aorticMeanGradient (mmHg, over the ejection),
 *  - regurgitantFractionPct: regurgitant over total left-ventricular stroke volume.
 * A valve without a stenosis has no area to speak of here (null).
 */
export function valveReadings(path) {
  const { tr, sum } = solved(path), dt = cycleOf(path) / NSAMPLE;
  let vti = 0, drop = 0, n = 0, peak = 0;
  for (let i = 0; i < NSAMPLE; i++) {
    if (!(tr.Qao[i] > 0.5)) continue;
    const dp = Math.max(0, tr.Plv[i] - tr.Pao[i]), v = Math.sqrt(dp / 4);
    vti += v * dt; drop += dp; n++; peak = Math.max(peak, v);
  }
  return {
    aorticAreaCm2: path.aorticStenosis && vti > 0 ? sum.forwardSV / (100 * vti) : null,
    aorticPeakVelocity: path.aorticStenosis ? peak : null, aorticMeanGradient: path.aorticStenosis && n ? drop / n : null,
    regurgitantFractionPct: 100 * (sum.regurgVol || 0) / Math.max(1e-9, sum.forwardSV + (sum.regurgVol || 0)),
  };
}

// LA phasic function relative to the normal heart: c = conduit (passive) and
// b = booster (active) emptying fractions of this circulation over the normal
// ones. The anatomy scales its atrial reservoir/conduit/booster curve by these,
// so the drawn LA empties as this case's LA does (a stiff MS atrium barely
// moves; a failing DCM atrium loses its booster). {c: 1, b: 1} for a normal heart.
const _laCache = new BoundedMap(96);
export function laPhasic(path = {}) {
  const key = sig(path) + rwmaSig(path);
  let r = _laCache.get(key);
  if (!r) {
    // (the remodelled-LA lesions are calibrated against the earlier normal LA,
    // LA_LEGACY, so they are compared with that normal circulation)
    const legacy = path.mr || path.mitralStenosis || path.dilated;
    const s = solved(path).sum, n = solved(legacy ? { _legacyLA: true } : {}).sum;
    // (a change under 1 % is the right heart's coupling noise, not LA disease)
    const rel = (a, b) => { const x = clamp(b > 0 ? a / b : 1, 0.15, 1.4); return Math.abs(x - 1) < 0.01 ? 1 : x; };
    r = key === sig({}) ? { c: 1, b: 1 } : { c: rel(s.laPassiveEF, n.laPassiveEF), b: rel(s.laActiveEF, n.laActiveEF) };
    _laCache.set(key, r);
  }
  return r;
}

// Mitral-inflow E/A ratio from the modelled diastolic flow: peak early (E, rapid
// filling just after mitral opening, which the mitral inertance puts ~100 ms
// later) over peak late (A, atrial kick). Normal filling is E-dominant (~1-2); it
// falls below 1 with impaired relaxation and exceeds 2 when a high LA pressure
// meets a stiff LV (restrictive). Memoised.
let _eaPath = null, _eaVal;
export function eaRatio(path = {}) {
  if (path === _eaPath) return _eaVal;
  const { tr } = solved(path);
  const tw = { cyc: cycleOf(path), s: timeScale(path) }, eOn = ws(0.36, tw), eEnd = ws(0.72, tw), aOn = ws(0.80, tw);
  let e = 0, a = 0;
  for (let i = 0; i < NSAMPLE; i++) {
    const ph = i / NSAMPLE, q = tr.Qmv[i];
    if (ph >= eOn && ph < eEnd) { if (q > e) e = q; }
    else if (ph >= aOn) { if (q > a) a = q; }
  }
  _eaVal = a > 0 ? e / a : null;
  _eaPath = path;
  return _eaVal;
}

// A sampled PV loop for one cardiac cycle: [{V, P}, …] (V in mL, P in mmHg),
// for the UI to draw the pressure–volume loop. n defaults to the native trace.
export function pvLoop(path = {}, n = 120) {
  const { tr } = solved(path);
  const out = [];
  for (let i = 0; i < n; i++) {
    const idx = Math.round(i * NSAMPLE / n) % NSAMPLE;
    out.push({ V: tr.Vlv[idx], P: tr.Plv[idx], phase: phaseOfTime(tr.phase[idx], path) });
  }
  return out;
}
