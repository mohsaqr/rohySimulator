// Based on EchoSim (js/anatomy.js, commit e237e10), MIT, Copyright (c) 2026 Lasker Daemon; changed for Echoyon.
// See LICENSE-EchoSim and NOTICE.md.
//
// anatomy.js — an anatomically-structured signed-distance model of the heart
// and the structures an echocardiographer sees around it.
//
// Both the 2D echo cross-section and the 3D marching-cubes surface sample this
// one field, so the two views are always consistent.
//
// Heart space (cm) is aligned with the LEFT-VENTRICULAR LONG AXIS:
//   +y  apex -> base (the LV long axis; apex at the bottom)
//   +x  toward the LV lateral wall (patient's left, tipped posterior-superior)
//   +z  anterior (toward the chest wall / RV, tipped superior)
// The LV long axis is the line x = z = 0.
//
// Geometry is built from LANDMARKS placed at adult reference dimensions (ASE /
// BSE chamber quantification, CT anatomy) rather than tuned per view, and every
// standard window is then derived from those landmarks (views.js). The spatial
// relationships a sonographer relies on are explicit: aorto-mitral fibrous
// continuity, septal-aortic continuity, the apical offset of the tricuspid
// septal leaflet, an RVOT that wraps anterior to the aortic root, atria that sit
// on their annuli and share a flat septum, the coronary sinus in the posterior
// AV groove, the descending aorta behind the left atrium, the pericardium, and
// the liver / IVC / hepatic veins that form the subcostal window.

import { smin, smax, ssub, sdSphere, sdEllipsoid, sdCapsule, sdRoundCone, sdCylinder, sdFrustum } from './sdf.js';
import { smoothstep } from './mathutils.js';
import { hemoSummary } from './hemodynamics.js';
import { dilatedOf, mix, rvStrainOf } from './dials.js';
import { culling } from './cull/cells.js';
import { AT, createHeartCells } from './cull/heart-bounds.js';

// ---- BSE/ASE normal reference ranges -------------------------------------
// Adult echocardiographic normal ranges (ASE/EACVI 2015 chamber quantification,
// men where sex-specific). Exported so the Measurements UI can draw the "normal
// band" next to each value and the anatomy audit (tools/verify-anatomy.mjs) can
// check the model against them. Centimetres except EF (%), areas (cm^2).
export const REF = {
  lviddNormal:  [4.2, 5.8],  // LV internal diameter, end-diastole
  lvidsNormal:  [2.5, 4.0],  // LV internal diameter, end-systole
  lvWallNormal: [0.6, 1.0],  // IVSd / PWd (septal / posterior wall thickness)
  efNormal:     [52, 72],    // ejection fraction (%)
  lvLengthNormal: [7.2, 9.4], // LV length, apex -> mitral annular plane (A4C, ED)
  laNormal:     [3.0, 4.0],  // LA antero-posterior diameter (PLAX, end-systole)
  raAreaNormal: [10, 18],    // RA area (<= 18 cm^2 normal)
  aoAnnulusNormal: [2.0, 2.9], // aortic annulus
  aoRootNormal: [2.9, 3.7],  // aortic sinus-of-Valsalva diameter
  aoAscNormal:  [2.2, 3.6],  // proximal ascending aorta
  lvotNormal:   [1.8, 2.4],  // LVOT diameter
  paNormal:     [1.5, 2.5],  // main pulmonary-artery diameter
  rvd1Normal:   [2.5, 4.1],  // RV basal diameter (RVD1)
  rvd3Normal:   [5.9, 8.3],  // RV base-apex length (RVD3)
  rvWallNormal: [0.1, 0.5],  // RV free-wall thickness
  tvOffsetNormal: [0.3, 1.2], // TV septal-leaflet apical displacement vs mitral
  ivcNormal:    [1.2, 2.1],  // IVC diameter (expiration)
  csNormal:     [0.4, 1.0],  // coronary sinus diameter
  dtaNormal:    [1.8, 2.8],  // descending thoracic aorta diameter
};

// ---- tiny vector helpers (build-time only; the hot path stays scalar) -------
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const mad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ---- the heart in the chest ------------------------------------------------
// The long axis runs from the base (right, posterior, superior) to the apex
// (left, anterior, inferior): ~45 deg off the sagittal plane and ~30 deg below
// the horizontal (apex direction 0.61 L, 0.61 A, 0.50 I). The rotation ABOUT the
// long axis is fixed clinically: heart +z is body-anterior projected
// perpendicular to the long axis — the parasternal short-axis "12 o'clock" (the
// anterior wall) — so +x is the lateral wall (3 o'clock), -x the septum
// (9 o'clock) and -z the inferior wall (6 o'clock). These are the patient's body
// axes in that heart space. They place the body-referenced structures — great
// vessels, pulmonary veins, descending aorta, diaphragm, liver — and set which
// way fluid is DEPENDENT.
const HEART_ROLL = 45 * Math.PI / 180;
const _roll = (v) => [v[0] * Math.cos(HEART_ROLL) - v[2] * Math.sin(HEART_ROLL), v[1], v[0] * Math.sin(HEART_ROLL) + v[2] * Math.cos(HEART_ROLL)];
// unrolled axes: for short structures attached to the heart whose ostia were
// laid out in heart space (the pulmonary veins) — they rotate WITH the heart
const BL0 = [0.632, -0.612, -0.476], BP0 = [0.0, 0.612, -0.791], BS0 = [0.775, 0.500, 0.386];
const BL = _roll([0.632, -0.612, -0.476]);  // patient left
const BP = _roll([0.0, 0.612, -0.791]);     // patient posterior
const BS = _roll([0.775, 0.500, 0.386]);    // patient superior
export const BODY_AX = {
  L: BL, R: mul(BL, -1), P: BP, A: mul(BP, -1), S: BS, I: mul(BS, -1),
};
// Body coordinates of a point: cm to the patient's left of the mid-sagittal plane
// (p . L = MIDLINE), anterior and superior. The great vessels beyond the root lie
// in the mediastinum, so their landmarks are laid out in this frame.
const MIDLINE = -2.0;                                  // p . L of the body mid-sagittal plane
const bodyAt = (l, a, s) => add(add(mul(BL, l + MIDLINE), mul(BODY_AX.A, a)), mul(BS, s));
const bodyDir = (l, a, s) => unit(add(add(mul(BL, l), mul(BODY_AX.A, a)), mul(BS, s)));

// ---- landmarks (end-diastolic reference geometry) --------------------------
// LV: a truncated prolate profile about x = z = 0. ED cavity length 8.3 cm
// (apex endocardium -> annular plane), widest 2 cm below the annulus with an
// endocardial semi-axis of 2.45 (LVIDd 4.9 cm), closing in over the top 2 cm to
// the mitral inflow and LV outflow funnels. Integrated volume ~115 mL — the
// circulation model's EDV — so geometry and haemodynamics agree in absolute
// terms, not just as ratios. Length/width 1.7 (normal sphericity > 1.5).
const LVP = {
  apexY: -8.3,       // endocardial apex (ED)
  len: 8.3,          // apex -> annular plane
  sEq: 6.3,          // equator (widest) height above the apex
  sTop: 7.95,        // top of the body profile (funnels carry it to the valves)
  b: 2.45,           // equatorial endocardial radius (LVIDd 4.9)
  rTop: 2.0,         // body radius where the base closes in
  wall: 0.9,         // basal / mid wall (IVSd = PWd = 0.9)
  apexWallFrac: 0.7, // apical wall thins to ~0.63 cm
};
// Remodelling at the base (review 13, PAT-1). A dilated (or under-filled) LV
// changes size at the leaflet-tip level too: the cavity scale lvScale holds up
// to BASE_FADE cm below the top of the body profile, and only the fibrous
// annulus holds back, following BASE_HOLD less of it (the annulus dilates ~35 %
// as much as the cavity: DCM x1.11). Before, the scale faded to 1 over the basal
// ~2.5 cm, so severe DCM measured a normal LVIDd (52 mm) at the report caliper.
// A dilated LV is also more spherical: above the equator the basal taper opens up,
// BASE_SPH of the dilatation more than the mid cavity (DCM: +2.8 % at the leaflet
// tips), which also returns the volume the held-back annulus gives up.
const BASE_HOLD = 0.65, BASE_FADE = 0.6, BASE_SPH = 0.12;
// The INLET septum is the exception. The sector of the base that faces the
// tricuspid annulus hangs from the central fibrous body, between the two
// atrioventricular rings, and the model keeps the tricuspid ring where it is: a
// dilated LV takes its basal width at the free wall, not by growing under the
// tricuspid orifice. Within SEPT_W0 of the direction SEPT_ANG (full weight, none
// beyond SEPT_W1: the PLAX caliper's septal end, 54 deg away, is not touched) the
// annular hold therefore reaches SEPT_FULL..SEPT_FADE cm below the top of the
// body instead of BASE_FADE, at SEPT_HOLD of its strength. Without it the DCM
// septum stood 1.25 cm into the RV under the tricuspid centre and the report's
// basal RV diameter read 43 mm with an RV of 201 mL (b262fd2 48 mm; now 55 mm,
// MR 35, VSD 38). The basal short axis of a dilated LV is therefore a little
// flatter on that side (DCM 0.5 cm); the papillary level stays round. At
// SEPT_HOLD 0.55-0.7 a sliver of septum is left between the RV and the pit of
// the membranous septum (cardiac-model.js membSite) and RVD1 reads 48 mm.
const SEPT_ANG = -3.054, SEPT_W0 = 0.38, SEPT_W1 = 0.87, SEPT_FADE = 2.8, SEPT_FULL = 1.3, SEPT_HOLD = 0.85;
const inletSeptum = (x, z) => {
  let da = Math.abs(Math.atan2(z, x) - SEPT_ANG);
  if (da > Math.PI) da = 2 * Math.PI - da;
  return 1 - smoothstep(SEPT_W0, SEPT_W1, da);
};
const PAP_FOLLOW = 1.4;      // how far the papillary muscles of a dilated LV follow its wall out (anatomyParams papAt)
const lvGrow = (L, s, x, z) => {
  if (L.lvScale === 1) return 1;
  const k = L.lvScale - 1, sph = k > 0 ? 1 + BASE_SPH * smoothstep(LVP.sEq - 2.0, LVP.sEq + 0.4, s) : 1;
  let hold = smoothstep(LVP.sTop - BASE_FADE, LVP.sTop, s);
  if (L.septHold && x !== undefined && s > LVP.sTop - SEPT_FADE) {
    const w = inletSeptum(x, z);
    if (w > 0) hold += (smoothstep(LVP.sTop - SEPT_FADE, LVP.sTop - SEPT_FULL, s) - hold) * w * L.septHold;
  }
  return 1 + k * sph * (1 - BASE_HOLD * hold);
};

// Mitral annulus centre: posterior to the LV long axis, so the LV outflow tract
// occupies the anteroseptal base and the A4C plane (apex-mitral-tricuspid)
// passes BEHIND the LVOT. Annulus 3.25 cm in A4C.
const M0 = [0.15, 0.0, -0.9];
const MV_R = 1.62;
// Aortic valve: anterior and rightward of the mitral, sharing the aorto-mitral
// curtain (annuli ~0.1 cm apart). The root axis is tipped ~49 deg anterior of the
// LV long axis — an aorto-septal angle of ~131 deg (normal 126 +/- 6 deg; it
// narrows with age and in the "sigmoid septum") — while keeping the RVOT, the
// aortic root and the LA on ONE line perpendicular to the root: the classic
// Ao/LA M-mode line of the PLAX view.
const A0 = [-1.52, 0.45, 0.88];              // ~10 o'clock (anteroseptal) of the LV axis
// the root axis lies IN the long-axis plane through the LV axis and the aortic
// valve (so the PLAX/A3C plane shows the whole root and ascending aorta)
const AO_TILT = 49 * Math.PI / 180;
const D_AO0 = unit([A0[0], 0, A0[2]]);
const U_AO = unit(add(mul([0, 1, 0], Math.cos(AO_TILT)), mul(D_AO0, Math.sin(AO_TILT))));
// the Ao/LA M-mode line: perpendicular to the root, pointing away from the chest wall
const AO_LA_DIR = unit(add(mul([0, 1, 0], Math.sin(AO_TILT)), mul(D_AO0, -Math.cos(AO_TILT))));
// annulus, sinus (max, at the cusp centres), sino-tubular junction, ascending:
// d 2.3 / 3.3 / 2.8 / 3.0 (stjR is the calibre at which the root cone meets the
// tubular aorta; the sino-tubular ridge, STJ_RIDGE, narrows the lumen at the
// junction itself to d ~2.5)
const AO = { annR: 1.15, sinusR: 1.65, stjR: 1.4, ascR: 1.5 };
// LV outflow tract: from the anteroseptal LV cavity up to the aortic annulus,
// d 2.2 cm, running close to the septum.
const LVOT0 = [-0.95, -2.1, 0.55];
const LVOT_R = 1.1;
const LVOT_MUSC = 0.6;      // share of the tract (from its lower end) walled by full-thickness septum
const LVOT_WALL = 0.85;     // diastolic thickness of that septum (share of the body's wall; it was 0.8, thinning to the root)
// Angle-dependent mitral annular excursion. The anterior annulus is the fibrous
// aorto-mitral curtain: it is continuous with the aortic annulus and descends with
// the root (~55 % of the long-axis shortening), while the muscular posterolateral
// annulus moves the full amount — so lateral MAPSE exceeds septal, the annular
// saddle deepens in systole and the curtain keeps its length. Weight at angle phi
// from the aorto-mitral direction: w = 1 - (1 - MV_W_CURTAIN)·((1 + cos phi)/2)^4
// (~0.55 at the curtain, ~0.7 at the A4C septal hinge, ~1 posterolaterally).
const MV_AP = unit([A0[0] - M0[0], 0, A0[2] - M0[2]]);   // horizontal, toward the aorta
const MV_W_CURTAIN = 0.55;
// mean weight round the annulus (the centre's share): mean of ((1+cos)/2)^4 = C(8,4)/4^4
const MV_W_MEAN = 1 - (1 - MV_W_CURTAIN) * 70 / 256;
function mvWeight(cosPhi) {
  const g = (1 + cosPhi) / 2, g2 = g * g;
  return 1 - (1 - MV_W_CURTAIN) * g2 * g2;
}
// Tricuspid annulus: right of the crux and 0.85 cm APICAL to the mitral — the
// septal-leaflet offset that identifies the morphological RV on A4C (Ebstein
// anomaly exaggerates it). Annulus 3.4 cm; inflow directed at the RV apex.
const T0 = [-4.25, -0.85, -0.1];
const TV_R = 1.7;

// PSAX-at-aortic-valve frame: looking up the root axis from the apex, anterior
// (toward the probe) up, patient-left to the right. Used to place the pulmonary
// valve and RVOT in the positions the PSAX-AV view shows them.
// The root frame (cusps, PV, coronary ostia) is built on the BODY anterior (the
// rolled axes the views use), so 12 o'clock of this frame is 12 o'clock on the
// PSAX-AV screen: closed commissures at ~2 / 10 / 6 o'clock and the infundibulum
// over the front of the root at ~11-12 o'clock (so the PLAX plane cuts the RVOT
// in front of the root). Built on the UNROLLED anterior it was turned ~31 deg
// about the root. _ANT0 (LM.ANT_HEART) stays the unrolled heart anterior: the
// short-axis probes use it.
const _ANT0 = mul(BP0, -1);
const _ANTB = mul(BP, -1);
const E_ANT = unit(sub(_ANTB, mul(U_AO, dot(_ANTB, U_AO))));
const E_SCR = unit(cross(U_AO, E_ANT));
const avFrame = (deg, r, h) => {
  const a = deg * Math.PI / 180;
  return add(add(A0, mul(U_AO, h)), add(mul(E_SCR, Math.cos(a) * r), mul(E_ANT, Math.sin(a) * r)));
};
// Pulmonary valve: anterior, leftward and ~1.2 cm higher than the aortic valve
// (~1-2 o'clock in PSAX-AV). The RVOT arcs over the front of the aortic root from
// the tricuspid side (~10 o'clock) to it — the RV "wraps" the aorta.
const PV0 = avFrame(26.46, 3.05, 1.25);            // the same world point as before the frame re-base
const PV_R = 1.1;                                    // annulus d 2.2
// Main PA: from the pulmonary valve it courses POSTERIORLY along the left of the
// aortic root (screen-right in PSAX-AV), a little up and to the left, to divide
// in the concavity of the aortic arch, above the LA roof and in front of the
// left main bronchus (2.2 cm left of the midline): the PSAX-AV view of the trunk,
// its bifurcation and the branch origins. Its LPA then passes under the arch,
// in front of the descending aorta, and its RPA dips onto the LA roof and runs to
// the right behind the ascending aorta and the SVC.
// The valve and the infundibulum face along U_PA (back, a little up and left);
// above the sinuses the trunk bends ~17 deg further up and to the left, so it is
// 4.2 cm long (adult 4-5 cm) and divides high in the arch concavity:
// the apical two-chamber plane then cuts ONE oval of trunk beyond the appendage
// (not the bifurcation and both branch origins), and the left AV groove between
// the LV base and the trunk is free for the appendage.
const PA_BIF = bodyAt(2.2, -1.2, 4.8);
const U_PA = unit(sub(bodyAt(1.6, -0.9, 3.8), PV0));
// The RPA leaves the underside of the bifurcation and dips back onto the LA roof
// (RPA_M, where the suprasternal plane cuts it, the LA a few mm beneath), then
// runs to the right hilum (RPA_E, 5.3 cm right of the midline) behind the
// ascending aorta and the SVC, over the right upper pulmonary vein and under the
// arch, rising ~1 cm: it crosses the parasternal long-axis plane (which rises
// toward the patient's right) beyond the sides of the PLAX and A3C sectors.
// (Back onto the posterior LA roof, rather than straight to the right, it crosses
// the apical two-chamber plane steeply, as one small round section.)
const RPA_O = mad(PA_BIF, BS, -0.8);
const RPA_M = bodyAt(1.2, -2.5, 2.7);
const RPA_E = bodyAt(-5.6, -2.8, 4.6);
const U_RPA = unit(sub(RPA_M, RPA_O));
// The LPA's first 1.9 cm runs close to the root's short-axis plane (to the left
// and a little back; U_LPA is taken perpendicular to the root axis and then
// tipped 19 deg caudally, the short-axis plane itself climbing steeply to the
// left and back): the standard PSAX-AV shows both branch origins ('trousers')
// without tipping the probe, and the branch stays ~0.2 cm clear of the underside
// of the arch. It then arches over the left main bronchus and descends to the
// left hilum (LPA_E), under the distal arch and in front of the descending aorta.
const U_LPA = (() => { const u = unit(add(add(mul(BL, 0.9), mul(BP, 0.3)), mul(BS, 0.1))); return unit(mad(unit(sub(u, mul(U_AO, dot(u, U_AO)))), U_AO, -0.35)); })();
const LPA_K = mad(PA_BIF, U_LPA, 1.9);
const LPA_E = bodyAt(5.2, -1.8, 4.4);
// (the infundibulum is separated from the LVOT / aortic root by the muscular
// outlet septum, so on PLAX its centre lies ~3.4 cm in front of the aortic-root
// centre, clear of the basal LV)
// In the root frame (on the body axes) the outflow channel starts in the RV
// inflow beneath the tricuspid annulus (165 deg, ~9.5 o'clock; the valve itself
// lies at ~147 deg) and runs forward under the supraventricular crest, and the
// mid-infundibulum arches over the front of the root at ~12.3 o'clock (80 deg):
// it lies in the PLAX plane (0.5 cm off it), so the PLAX beam through the aortic
// valve crosses 2-3 cm of RVOT before the anterior root wall, and in the ME RV
// inflow-outflow plane the inflow and the outflow are one chamber. (Toward
// 12 o'clock or higher, the infundibulum fills the anterior edge of the A3C
// sector; lower, it splits the ME RV inflow-outflow RV in two. Started further
// forward, at ~100-130 deg, the channel leaves the basal RV crescent of the
// mitral-level PSAX at end-systole.)
const RVOT_PTS = [avFrame(165, 3.4, -1.0), avFrame(80, 4.1, 0.2), mad(PV0, U_PA, -0.25)];

// Atria. Each sits on its (moving) AV annulus with a roof fixed in the chest, so
// the systolic descent of the AV plane STRETCHES them: that is how the atrial
// reservoir fills, and it keeps the atria attached to the valves at every phase.
// Lengths/widths are the END-SYSTOLIC (maximum) values measured clinically.
const MAPSE_REF = 1.55;                              // cm, from the circulation (see anatomyParams)
const TAPSE_REF = 2.5;
const RV_APEX_CREEP = 0.1;                           // RV apical endocardium: basal creep per cm of TAPSE
// The LA rises from the mitral annulus roughly in line with the LV long axis
// (A4C) and lies directly behind the aortic root on the Ao/LA M-mode line (PLAX,
// PSAX-AV) — "posterior" in the body is +y as much as -z in heart space.
// (tilted back so the chamber's long axis lies in the four-chamber plane: an
// apical cut then runs the full annulus-to-roof length at every phase)
const A_LA = unit([0.07, 1, -0.02]);
const A_RA = unit([-0.12, 1, 0.08]);
const LA_FLOOR0 = add(M0, [-0.15, 0, -0.05]);
const RA_FLOOR0 = add(T0, [0.45, 0.1, -0.2]);
const LA_ES = { len: 5.0, w1: 1.55, w2: 1.75 };       // A4C major 5.0, (cut) minor ~4.0, PLAX AP ~3.4
// the LA body sits back along the Ao/LA line, behind the root (PLAX AP ~3.3 cm)
const LA_POST = 0.8;
const RA_ES = { len: 4.0, w1: 1.95, w2: 1.9 };       // A4C major ~4.6, (cut) minor ~3.6, area ~17.4 cm2 (ES): ~10 % smaller than the LA
// Roofs follow part of their annulus's excursion (the atria are not pinned),
// placed so the end-systolic floor-to-roof length is exactly the ES value above.
// The LA roof follows only 12 %: the annular descent then stretches the LA long
// axis by ~25 % from minimum to maximum volume — nearly all of its long-axis
// change (the roof does not piston down toward the annulus as the LA empties).
const ROOF_FOLLOW = 0.35;
const LA_ROOF_FOLLOW = 0.12;
const LA_ROOF = mad(add(LA_FLOOR0, [0, -(1 - LA_ROOF_FOLLOW) * MAPSE_REF, 0]), A_LA, LA_ES.len);
// Tricuspid hinge. The septal rim sits on the central fibrous body beside the septal mitral hinge,
// so it descends with that hinge's share of the mitral excursion — on the LV's
// clock, whatever the LV does (in DCM it barely moves, and the septal offset is
// kept). The lateral rim adds the RV free wall's own longitudinal shortening on
// top (TAPSE, RV clock). Normal ES: septal ~1.2 cm, lateral (TAPSE) ~2.4 cm.
const TV_SEPT_W = mvWeight(dot(unit([T0[0] - M0[0], 0, T0[2] - M0[2]]), MV_AP));
const TV_SEPT_REF = TV_SEPT_W * MAPSE_REF / MV_W_MEAN;    // septal-rim descent, normal ES
const TV_FW = 1.28;                                        // free-wall share of the lateral-rim descent (TAPSE ~2.4)
const TV_SEPT_FRAC = TV_SEPT_REF / TAPSE_REF;
// the RA floor (with the coronary sinus and the caval tether) descends with the
// annulus centre (normal ES descent)
const RA_FLOOR_ES = TV_SEPT_REF + 0.5 * TV_FW;
// the RA body lies right-posterior of the aortic root: the non-coronary sinus
// indents only its anteromedial wall, it does not sit in the chamber's middle
// (RA_POST stays 1.0: moving the body forward to 0.5-0.6 cm shrinks the RA in the
// A4C and the ME4C, and leaves it unchanged (~3.2 cm2 at ED for RA_POST 0-1.5) in
// an apex-aimed, mitral-centred ME4C, which cuts the RA only at its edge)
const RA_POST = 1.0;
// RA_LAT: the body's offset along e1 (toward the septum); with the septal
// anchor the free wall then sits closer in, so the normal RA reads ~10 %
// smaller than the LA in the A4C (ASE: RA area <= 18 cm2) without shortening it
const RA_LAT = 0.4;
const RA_AWAY = (() => {
  const mid = mad(RA_FLOOR0, A_RA, 2.0), root = mad(A0, U_AO, 1.0);
  const v = sub(mid, root);
  return unit(sub(v, mul(A_RA, dot(v, A_RA))));
})();
const RA_ROOF = mad(add(RA_FLOOR0, [0, -(1 - ROOF_FOLLOW) * RA_FLOOR_ES, 0]), A_RA, RA_ES.len);
// Interatrial septum: a plane through the crux and the posterior aortic root
// (the non-coronary sinus abuts it), facing the RA. The atria overlap across it
// and are CUT by it, so they share one flat septal wall — thin over the fossa
// ovalis, thicker at the limbus.
const IAS_P = [-2.05, 1.3, -0.1];
const IAS_N = unit([-0.92, -0.05, 0.4]);
// fossa ovalis: the thin central membrane, low and posterior on the septum
// (posterior to the aortic root, where the A4C / subcostal planes cross the septum)
const FOSSA0 = [-2.33, 1.65, -0.8];
// horizontal direction within the septal plane, toward the posterior-right
// (septal frame: IAS_N across the septum, SEPT_V back along it)
const SEPT_V = unit(cross(IAS_N, unit(sub(BS, mul(IAS_N, dot(BS, IAS_N))))));
const ASD_HOLE = { up: 0.72, bk: 0.15, r: 0.39, rb: 1.0 };   // ASD centre offset in the septal frame (cm); half-heights up/down and front/back
const IAS = {
  // half-thicknesses: a ~6 mm muscular limbus round a ~1 mm fibrous fossa membrane
  tLimbus: 0.27, tFossa: 0.05, rFossa: 0.6,
  pen: { la: 0.5, ra: 1.3 },                          // septal-face overlap across the plane (cm)
  fossaC: sub(FOSSA0, mul(IAS_N, dot(sub(FOSSA0, IAS_P), IAS_N))),
};
// secundum ASD: an oval hole (~1.4 x 0.7 cm) in the fossa ovalis, centred ~0.7 cm
// above the fossa centre (mid-way along the septum the ME bicaval plane cuts) so a rim of
// septum stays on BOTH sides of it — the superior (SVC) and inferior (IVC) rims
// that device closure needs — rather than running into the septal margin
{
  const up = unit(sub([0, 1, 0], mul(IAS_N, dot([0, 1, 0], IAS_N))));
  const bk = cross(IAS_N, up);
  IAS.asdC = mad(mad(IAS.fossaC, up, ASD_HOLE.up), bk, ASD_HOLE.bk);
  IAS.asdR = ASD_HOLE.r; IAS.asdRb = ASD_HOLE.rb; IAS.asdU = up; IAS.asdB = bk;
}
// Caval orifices in the septal frame (IAS_N across the septum, SEPT_V back along
// it, from the fossa centre), cm. svcSd/ivcSd: distance on the RA side of the
// septal plane; svcV/ivcV: offset along SEPT_V (the SVC then slides further back
// until it clears the aortic root by aoGap); svcUp: SVC orifice height above the
// reference RA roof; ivcTilt: the IVC runs down and slightly back (SEPT_V share).
// sv*: the sinus venarum capsule between the orifices (fractions svT of the way
// SVC -> IVC, svBulge off the septum, its upper end svFwd forward along the
// septum so the RA covers the septum up to the SVC); flare*: the SVC orifice
// funnel toward the tricuspid valve.
// SVC course: the lower segment (cm, straight up the caval line), the height of
// the SVC top above its orifice (cm), and the side-to-side distance of the top to
// the patient's right of the ascending-aorta top (cm, centre to centre)
const SVC_LOW = 1.8, SVC_H = 3.9, SVC_SIDE = 2.8;
const CAVA = {
  svcSd: 1.0, svcV: 0.5, svcUp: 1.2, svcR: 0.8, aoGap: 0.15,
  ivcSd: 0.95, ivcV: -1.0, ivcTilt: 0.25,
  svBulge: 0.2, svR: 1.2, svT: [0.15, 0.7], svFwd: 0.5,
  flareUp: 1.0, flareLen: 1.5, flareR: 1.1,
};

// Aorta beyond the root: ascending aorta, arch and descending thoracic aorta.
// The DTA runs cranio-caudally behind the LA, slightly left of the spine; on
// PLAX it is the round echo-free structure just behind the atrioventricular
// groove — the landmark that separates a pericardial effusion (tracks ANTERIOR
// to it) from a left pleural effusion (posterior to it).
// The vessels beyond the root are laid out in BODY coordinates — cm to the
// patient's left of the mid-sagittal plane (MIDLINE), anterior, superior — since
// they are fixed in the mediastinum, not to the beating heart.
// Beyond the sino-tubular junction the ascending aorta turns from the root's
// (rightward) axis onto a course straight up and a little forward behind the
// sternum: one evenly curved tube (radius ~3 cm, no kink at the STJ) whose
// rightmost point, ~2.7 cm right of the midline, is its top; the arch then curves
// back to the LEFT from there, so the head vessels arise at and left of the
// midline. (The root axis points mostly to the right, so a gentler or later turn
// carried the ascending aorta ~3.2 cm right and the arch with it.)
const U_ASC = bodyDir(0, 0.3, 0.95);
const AO_STJ = mad(A0, U_AO, 2.1);
// The ascending aorta leaves the sino-tubular junction along the root axis and
// turns onto its cranial course at a constant rate over ASC_BEND cm (one evenly
// curved tube, no kink at the STJ), then runs straight to the top
const ASC_BEND = 3.2, ASC_LEN = 4.0;
const ASC_PTS = (() => {
  const th = Math.acos(Math.max(-1, Math.min(1, dot(U_AO, U_ASC))));
  const w = unit(sub(U_ASC, mul(U_AO, Math.cos(th))));        // U_AO -> U_ASC rotation, in their plane
  const n = 12, ds = ASC_LEN / n, pts = [AO_STJ];
  let p = AO_STJ;
  for (let i = 0; i < n; i++) {
    const a = th * Math.min(1, (i + 0.5) * ds / ASC_BEND);  // direction at the step's midpoint
    p = add(p, mul(add(mul(U_AO, Math.cos(a)), mul(w, Math.sin(a))), ds));
    pts.push(p);
  }
  return pts;
})();
const AO_ASC_TOP = ASC_PTS[ASC_PTS.length - 1];
// (posterolateral-left of the oesophagus, which lies directly against the LA)
const DTA_P = add(add(add(LA_FLOOR0, mul(BP, 4.7)), mul(BL, 0.22)), mul(BS, -0.6));
// (a cubic Hermite curve, for the arch below)
const hermite = (p0, t0, p1, t1, t) => {
  const t2 = t * t, t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
  return [0, 1, 2].map((k) => h00 * p0[k] + h10 * t0[k] + h01 * p1[k] + h11 * t1[k]);
};
// The descending aorta begins at the end of the arch beside the left side of the
// spine, ~2.5 cm left of the midline at the depth of the oesophagus and behind it
// (posterolateral to it, the oesophagus to its right and in front), and runs down
// along the spine: vertical, drifting a few mm back and toward the midline to the
// aorta behind the LA (DTA_P). (Before, its top lay 0.9 cm left of the midline and
// 1.2 cm in front of the oesophagus, the upper limb inclined forward and medially:
// the oesophagus ran through the proximal DTA.)
const DTA_TOP = bodyAt(2.9, -4.4, 5.6);
// The posterior mediastinal bed behind the atria that the oesophagus occupies:
// an enlarged LA abuts it but never overruns it (dLAlumen). It is the straight
// course from 6.6 cm above the aorta behind the LA, 1.8 cm in front and 1.2 cm to
// the right, down to it.
const POST_BED_TOP = add(add(DTA_P, mul(BS, 6.6)), add(mul(BP, -1.8), mul(BL, -1.2)));
// Behind the atria the aorta bows DTA_MID_OFF cm posteriorly and to the left of
// that bed (2.6 cm above the aorta behind the LA, 3.1 cm left of the midline), so
// it runs posterolateral to the oesophagus — the TEE probe's path — instead of
// across it; the bow is unchanged by the rebuilt arch above it.
const DTA_MID_OFF = [-0.2, 1.7];                       // cm: posterior, left
const DTA_MID = add(lerp3(DTA_P, POST_BED_TOP, 0.6), add(mul(BP, DTA_MID_OFF[0]), mul(BL, DTA_MID_OFF[1])));
const DTA_BOT = mad(DTA_P, BS, -9.0);
const DTA_R = 1.12;                                   // d 2.25
// The arch: a candy cane. From the top of the ascending aorta it rises up and to
// the left in front of the trachea, crests 1.1 cm left of the midline (a round
// summit, radius 3.1 cm, at the level of the head and neck branches), and runs back
// along the left side of the trachea and oesophagus, turning down into the
// descending aorta beside the spine. It is built in the plane of its three
// landmarks (ascending top, summit, descending top): the circular summit spans
// ARCH.A1 deg toward the ascending side and ARCH.A2 deg toward the descending
// side, and Hermite flanks (handles k1 / k2 x their chords) join it to the
// ascending and descending aorta along their own axes. The flanks open downward
// (~45 deg between the limbs in the suprasternal view), the ascending one to the
// right and front, the descending one back to the spine. It tapers from the
// ascending calibre to the descending.
const ARCH = { summit: bodyAt(1.0, -0.7, 9.15), R: 3.1, A1: 55, A2: 75, k1: 1.0, k2: 0.8 };
const ARCH_CURVE = (() => {
  const tIn = U_ASC, tOut = unit(sub(DTA_MID, DTA_TOP));
  const Sm = ARCH.summit, R = ARCH.R;
  const n = unit(cross(sub(Sm, AO_ASC_TOP), sub(DTA_TOP, AO_ASC_TOP)));
  const hx = unit(sub(sub(DTA_TOP, AO_ASC_TOP), mul(n, dot(sub(DTA_TOP, AO_ASC_TOP), n))));   // toward the descending side
  let up = cross(n, hx);
  if (dot(up, BS) < 0) up = mul(up, -1);
  const Cc = mad(Sm, up, -R);
  const arcP = (th) => add(Cc, add(mul(hx, R * Math.sin(th)), mul(up, R * Math.cos(th))));
  const arcT = (th) => unit(add(mul(hx, Math.cos(th)), mul(up, -Math.sin(th))));
  const t1 = -ARCH.A1 * Math.PI / 180, t2 = ARCH.A2 * Math.PI / 180;
  const P1 = arcP(t1), P2 = arcP(t2);
  const c1 = Math.hypot(...sub(P1, AO_ASC_TOP)), c2 = Math.hypot(...sub(DTA_TOP, P2));
  const dense = [];
  for (let k = 0; k < 60; k++) dense.push(hermite(AO_ASC_TOP, mul(tIn, ARCH.k1 * c1), P1, mul(arcT(t1), ARCH.k1 * c1), k / 60));
  for (let k = 0; k < 60; k++) dense.push(arcP(t1 + (t2 - t1) * k / 60));
  for (let k = 0; k <= 60; k++) dense.push(hermite(P2, mul(arcT(t2), ARCH.k2 * c2), DTA_TOP, mul(tOut, ARCH.k2 * c2), k / 60));
  // resampled at N equal steps of arc length
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(...sub(dense[i], dense[i - 1])));
  const N = 16, tot = cum[cum.length - 1], pts = [];
  let j = 1;
  for (let i = 0; i <= N; i++) {
    const s = tot * i / N;
    while (j < dense.length - 1 && cum[j] < s) j++;
    const f = (s - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1);
    pts.push(lerp3(dense[j - 1], dense[j], Math.max(0, Math.min(1, f))));
  }
  return { pts, r: R };
})();
const AO_ARCH_MID = ARCH_CURVE.pts[ARCH_CURVE.pts.length >> 1];
const ARCH_HEADS = 3;                                // brachiocephalic, left carotid, left subclavian (last in ARCH_SEGS)
// head and neck vessels: [origin as arc length from the summit (cm), radius,
// course (body l, a, s), length]: the innominate (largest, first) up and to the
// right toward the right sternoclavicular joint, the left common carotid straight
// up, the left subclavian up, left and back toward the left thoracic outlet —
// origins ~0.1 cm left of the midline, 1.2 cm and 2.2 cm left
// Each is drawn as two capsules: a PROXIMAL part rising from the roof IN the
// arch (suprasternal) plane, at 'tilt' degrees from the plane's 'up' toward the
// ascending aorta (the left subclavian tilted toward the sector centre so it
// stays in view), then a DISTAL part that keeps climbing toward the neck
// (course in body l, a, s; its cranial share >= 0.75) but leans back, out of the
// plane on its posterior side, so it passes BEHIND the innominate vein, which
// crosses in front of and above the proximal parts in the near field.
// [origin ds, radius, tilt (deg), proximal length, distal course (body l, a, s), distal length]
const ARCH_BRANCHES = [
  [-1.6, 0.6, 5, 1.5, [-0.65, -0.05, 0.76], 2.2],  // innominate: up and right toward the right sternoclavicular joint
  [0.0, 0.38, 0, 1.5, [0.05, -0.65, 0.76], 2.2],  // left common carotid: up into the neck, leaning back
  [1.6, 0.42, 15, 2.0, [0.55, -0.3, 0.78], 1.8],  // left subclavian: up, left and back toward the thoracic outlet
];
// the arch plane's normal (patient-left side), its 'up' (toward the notch) and
// its forward (toward the ascending aorta)
const ARCH_N = (() => { const n = unit(cross(sub(AO_ASC_TOP, AO_ARCH_MID), sub(DTA_TOP, AO_ARCH_MID))); return dot(n, BL) < 0 ? mul(n, -1) : n; })();
const ARCH_UP = unit(sub(BS, mul(ARCH_N, dot(BS, ARCH_N))));
const ARCH_FWD = (() => { const f = sub(AO_ASC_TOP, DTA_TOP); return unit(sub(f, mul(ARCH_UP, dot(f, ARCH_UP)))); })();
// the point of the arch centreline at arc length s from the ascending top
const ARCH_CUM = (() => { const p = ARCH_CURVE.pts, c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(...sub(p[i], p[i - 1]))); return c; })();
function archAt(s) {
  const pts = ARCH_CURVE.pts, cum = ARCH_CUM;
  let i = 1;
  while (i < pts.length - 1 && cum[i] < s) i++;
  const f = Math.max(0, Math.min(1, (s - cum[i - 1]) / (cum[i] - cum[i - 1])));
  return lerp3(pts[i - 1], pts[i], f);
}
// arc length of the summit (the arch's most cranial point)
const ARCH_SUMMIT_S = (() => { const p = ARCH_CURVE.pts; let k = 0; for (let i = 1; i < p.length; i++) if (dot(p[i], BS) > dot(p[k], BS)) k = i; return ARCH_CUM[k]; })();
// head and neck vessels: origins spread along the upper convexity of the arch
// (cumulative arc length), centred on its summit; [proximal, distal] capsules each
const ARCH_BRANCH_SEGS = (() => {
  const centre = lerp3(lerp3(AO_ASC_TOP, DTA_TOP, 0.5), AO_ARCH_MID, 0.5);
  return ARCH_BRANCHES.map(([ds, r, tilt, len, dc, dlen]) => {
    const p = archAt(ARCH_SUMMIT_S + ds);
    const o = mad(p, unit(sub(p, centre)), 0.5);
    const t = tilt * Math.PI / 180;
    const e = mad(o, unit(mad(mul(ARCH_UP, Math.cos(t)), ARCH_FWD, Math.sin(t))), len);
    const u = bodyDir(dc[0], dc[1], dc[2]);
    return [[o, e, r], [e, mad(e, u, dlen), r]];
  });
})();
const ARCH_SEGS = (() => {
  const pts = ARCH_CURVE.pts;
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const f = (i + 0.5) / (pts.length - 1);
    segs.push([pts[i], pts[i + 1], AO.ascR * 0.95 + (DTA_R - AO.ascR * 0.95) * f]);
  }
  // head and neck vessels: origins spread along the upper convexity of the arch
  // (cumulative arc length), centred on its summit
  const centre = lerp3(lerp3(AO_ASC_TOP, DTA_TOP, 0.5), AO_ARCH_MID, 0.5);
  // the head and neck vessels as [origin, END, radius] (their overall course,
  // last in ARCH_SEGS); their lumens are the ARCH_BRANCH_SEGS capsules
  for (const b of ARCH_BRANCH_SEGS) segs.push([b[0][0], b[1][1], b[0][2]]);
  return segs;
})();
// The suprasternal descending-aorta PW gate: in the proximal descending aorta
// DTA_PW_PAST cm (along the centreline) beyond the left subclavian origin, at the
// isthmus where the arch turns down, with the flow direction there (p, u).
const DTA_PW_PAST = 1.5;
const DTA_PW = (() => {
  const s = ARCH_SUMMIT_S + ARCH_BRANCHES[2][0] + DTA_PW_PAST;
  return { p: archAt(s), u: unit(sub(archAt(s + 0.4), archAt(s - 0.4))) };
})();

// Left brachiocephalic (innominate) vein: from behind the left sternoclavicular
// joint it crosses obliquely down and to the right, ANTERIOR to the arch's head
// and neck branches and just above the arch, to join the right one at the top of
// the SVC — the vein in the near field of the suprasternal view. Built against the
// live SVC top; its course is pushed forward until it clears every arch segment.
const BCV_R = 0.5, BCV_UP = 2.8, BCV_PUSH = 0.5, BCV_RUN = 3.9;       // d ~1 cm; height above the arch summit; in-plane run
const BCV_GAP = 0.2, BCV_LIFT = 0.6, BCV_FWD = 3.1;    // guard: least tissue kept from the arch and its branches (the design keeps ~0.23, so it never fires); extra rise allowed; forward offset of the crossing (toward the ascending aorta, so the branches climb behind its in-plane run)
function buildBCV(svc) {
  const top = svc.c || svc.b;                               // the SVC top
  // the suprasternal (arch) plane: it crosses it in the near field, above the
  // head and neck branches (which bend out of the plane behind it), then runs
  // out of the plane to the patient's left
  const n = ARCH_N, up = ARCH_UP, fwd = ARCH_FWD;
  let mid = mad(mad(AO_ARCH_MID, up, BCV_UP), fwd, BCV_FWD);
  // over the arch it runs ALONG the suprasternal plane for BCV_RUN cm, level
  // (the horizontal near-field tube of the suprasternal long-axis view, crossing
  // in front of and above the head-vessel origins), then turns out of the plane
  // toward the left sternoclavicular joint
  let m2 = mad(mad(mid, fwd, -BCV_RUN), up, 0.05);
  let left = mad(mad(m2, n, 3.0), up, 0.4);
  // it meets the SVC top from above (the confluence with the right vein)
  const hi = mad(top, BS, 1.4);
  const arts = ARCH_SEGS.slice(0, -ARCH_HEADS).concat(ARCH_BRANCH_SEGS.flat());
  const clear = () => {
    let g = 1e9;
    for (const [p, q, rv] of [[top, hi, BCV_R], [hi, mid, BCV_R], [mid, m2, BCV_R], [m2, left, BCV_R * 0.9]]) for (let t = 0; t <= 1.001; t += 0.05) {
      const c = lerp3(p, q, t);
      for (const [a, b, r] of arts) g = Math.min(g, sdCapsule(c[0], c[1], c[2], a[0], a[1], a[2], b[0], b[1], b[2], r) - rv);
    }
    return g;
  };
  // keep BCV_GAP of tissue from the arch and every branch: rise first (at most
  // BCV_LIFT), then move forward along the arch (at most BCV_PUSH: further
  // would carry the crossing out of the suprasternal sector)
  for (let it = 0; it < BCV_LIFT * 10 && clear() < BCV_GAP; it++) { mid = mad(mid, up, 0.1); m2 = mad(m2, up, 0.1); left = mad(left, up, 0.1); }
  for (let it = 0; it < BCV_PUSH * 10 && clear() < BCV_GAP; it++) { mid = mad(mid, fwd, 0.1); m2 = mad(m2, fwd, 0.1); left = mad(left, fwd, 0.1); }
  return [{ a: top, b: hi, r: BCV_R }, { a: hi, b: mid, r: BCV_R }, { a: mid, b: m2, r: BCV_R }, { a: m2, b: left, r: BCV_R * 0.9 }];
}
function dBCV(x, y, z, A) {
  let d = 1e9;
  for (const s of A.bcv) d = Math.min(d, sdCapsule(x, y, z, s.a[0], s.a[1], s.a[2], s.b[0], s.b[1], s.b[2], s.r));
  return d;
}

// Body-level references for the diaphragm / liver (subcostal window). The
// heart's diaphragmatic surface — the LV and RV inferior walls — is flat and
// runs ALONG the long axis, lying on the central tendon; so locally the
// diaphragm is a plane containing the long axis, facing inferoseptally (body
// inferior, projected perpendicular to the long axis). DIAPH_H is the height of
// the lowest point of the heart on that normal, plus the pericardium. The liver
// fills the right upper quadrant beneath it, and its left lobe reaches under the
// heart: the window the subcostal beam images through.
// The standard A4C is aimed A4C_TILT cm posterior (heart -z) of the crux, off
// the LVOT and aortic root (views.js uses the same tilt).
const A4C_TILT = 0.15;
// ... its apical end is aimed A4C_APEX_FWD cm in front (heart +z) of the true apex,
// and as the aortic root descends in systole the plane is tilted back by
// A4C_ROOT_TRACK cm per cm of descent (views.js a4cProbe / a4cTrack explain why).
// They are kept here because the moderator band is seated on that image plane.
const A4C_APEX_FWD = 0.5, A4C_ROOT_TRACK = 0.25;
const DIAPH_N = unit(add(BODY_AX.I, mul(BODY_AX.A, 0.0)));  // central tendon: near-horizontal
// Diaphragm height along DIAPH_N: just below the heart's most inferior
// epicardium (computed once from the ED geometry, so it follows the heart's
// orientation in the body rather than a hand-tuned number).
let DIAPH_H = null;
const DIAPH_BELOW = -0.18;                           // tendon plane sits 1.8 mm into the sac's lowest point
function diaphH() {
  if (DIAPH_H !== null) return DIAPH_H;
  const A = anatomyParams(0, 0, {}, null, 0);
  let best = -1e9;
  for (let x = -7; x <= 7; x += 0.2) for (let y = -10; y <= 6; y += 0.2) for (let z = -7; z <= 7; z += 0.2) {
    const h = x * DIAPH_N[0] + y * DIAPH_N[1] + z * DIAPH_N[2];
    if (h > best - 0.2 && epiDist(x, y, z, A) < 0 && h > best) best = h;
  }
  DIAPH_H = best + DIAPH_BELOW;
  return DIAPH_H;
}
// Gastric contact for the transgastric window: the probe sits on the inner surface
// of the stomach wall (GASTRIC.p, facing GASTRIC.n toward the heart), below the
// inferior wall. The stomach itself is ONE organ, LIV_LOBE.stomach (left upper
// quadrant, under the left dome, behind the left lobe), fitted so its lumen
// surface passes through p with its normal close to n; its wall is t thick.
// (The TG probe is slid a few degrees round the LV long axis from p, views.js
// TG_ROLL, no further than this lumen reaches.)
const GASTRIC = (() => {
  const n = unit([0.1, 0, 1]);
  return { n, p: mad([0, -3.6, 0], n, -4.6), t: 0.45 };
})();
// The rest of the stomach (review 13, TEE-4; body l / a / s, cm, as bodyAt): the
// hiatus, where the oesophagus (views.js TEE_GEJ) meets the cardia at the
// diaphragm, left of the midline in front of the descending aorta; the cardia, a
// tube from just below it into the fundus; the body, from the fundus down and
// forward along the greater curvature, then up into a rounded lumen (deep) on the
// LVOT axis continued beyond the apex, its upper surface deep.t cm from the aortic
// valve (~2.4 cm beyond the apical endocardium: the apical wall, the diaphragm and
// the gastric wall between); the deep transgastric probe rests there, its beam up
// the LV and LVOT to the valve. gap: the body lumen stays this far below the
// lifted diaphragm sheet; k: blend radius; gas: depth of the fundal gas cap.
const GASTRIC_BODY = (() => {
  const ax = unit(sub(A0, LVOT0)), deepT = 11.4, deepR = 1.9;
  const c = mad(A0, ax, -(deepT + deepR)), low = mad(A0, ax, -(deepT + deepR + 0.8));
  const hiatus = bodyAt(1.4, -3.0, -7.85), F = bodyAt(4.6, -0.3, -8.6), B = bodyAt(6.6, 2.6, -8.1);
  return {
    hiatus, ax, deepT,
    cardia: [mad(hiatus, BODY_AX.I, 0.35), bodyAt(3.2, -1.0, -8.4), 0.85, 1.1], fundus: bodyAt(3.6, -0.4, -7.5),
    tube: [[F, B, 1.8, 1.6], [B, low, 1.6, 1.5]], low,
    deep: { c, r: deepR }, k: 0.8, gap: 0.55, gas: 1.2,
  };
})();
// How far the diaphragm rises to meet the sac (cm): it lies flat under the heart's
// diaphragmatic surface and does not climb its sides, so the liver stays below the
// RV and RA instead of riding up beside them into the parasternal far field.
const DIAPH_WRAP = 1.5;

// Everything the rest of the app needs to place valves, flows, labels and views.
export const LM = {
  M: M0, MV_R, MV_AP, A: A0, U_AO, AO, LVOT0, LVOT_R, T: T0, TV_R, PV: PV0, PV_R, U_PA,
  PA_BIF, U_RPA, U_LPA, RVOT: RVOT_PTS, E_ANT, E_SCR,
  LV: LVP, apex: [0, LVP.apexY, 0],
  LA_ROOF, RA_ROOF, A_LA, A_RA, LA_FLOOR0, RA_FLOOR0, LA_ES, RA_ES,
  IAS_P, IAS_N, IAS, AO_STJ, AO_ASC_TOP, AO_ARCH_MID, DTA_P, DTA_TOP, DTA_BOT, DTA_R, DTA_PW,
  GASTRIC, GASTRIC_BODY, DIAPH_N, A4C_TILT, A4C_APEX_FWD, A4C_ROOT_TRACK, ANT_HEART: _ANT0, A4C_Z: (x, y) => onA4C(x, y), MIDLINE, MAPSE_REF, TAPSE_REF, TV_SEPT_FRAC,
};

// Coarse per-chamber sizes kept for the flow/measurement proxies in
// cardiac-model.js (single source of truth, no silent drift).
const CFG = {
  lv: { c: [0, LVP.apexY + LVP.len / 2, 0], r: [LVP.b, LVP.len / 2, LVP.b], wall: LVP.wall },
  // RV body: widest at ~9:30 o'clock (PSAX), so the crescent runs from the
  // anterior insertion (~12) round the septum to the inferior insertion (~7:30)
  rvBody: { c: [-2.22, -3.35, 0.6], r: [4.5, 4.05, 3.7] },
  rvWall: 0.38,      // RV free-wall thickness (normal <= 0.5 cm)
  dilatedScale: 1.34, // DCM: LVIDd 6.6 cm (severe), more spherical
  dilatedLong: 1.12,
  laDilation: 1.2,   // LA enlargement in DCM
};
// Four-chamber plane (through the apex, mitral and tricuspid centres), as z(x, y).
const A4C_N = (() => {
  const ap = [0, LVP.apexY - LVP.wall * LVP.apexWallFrac, 0];
  const crux = add(mul(add(M0, T0), 0.5), [0, 0, -A4C_TILT]);
  const n = unit(cross(sub(crux, ap), sub(M0, T0)));
  return { n, p: ap };
})();
function onA4C(x, y) {
  const { n, p } = A4C_N;
  return p[2] - (n[0] * (x - p[0]) + n[1] * (y - p[1])) / n[2];
}
// The four-chamber IMAGE plane (the A4C view's own plane at end-diastole: the same
// crux, the apical end A4C_APEX_FWD in front of the apex), as z(x, y). a4cViewDz
// is how far along z the view's tracking has moved it at this instant: with the
// apical window (apexShift, cm along y) and back with the root's descent (rootDy).
const A4C_VIEW_N = (() => {
  const ap = [0, LVP.apexY - LVP.wall * LVP.apexWallFrac, A4C_APEX_FWD];
  const crux = add(mul(add(M0, T0), 0.5), [0, 0, -A4C_TILT]);
  return { n: unit(cross(sub(crux, ap), sub(M0, T0))), p: ap };
})();
function onA4Cview(x, y) {
  const { n, p } = A4C_VIEW_N;
  return p[2] - (n[0] * (x - p[0]) + n[1] * (y - p[1])) / n[2];
}
const a4cViewDz = (apexShift, rootDy) => apexShift * A4C_VIEW_N.n[1] / A4C_VIEW_N.n[2] + A4C_ROOT_TRACK * rootDy;
// moderator band's free-wall insertion (anterior papillary muscle base) and
// septal end (on the septomarginal trabeculation), end-diastolic x/y; z on the
// four-chamber plane. MOD_FW_K: the insertion's systolic apical excursion per cm
// of TAPSE (anatomyParams).
const MOD_FW = [-6.2, -4.75, onA4C(-6.2, -4.75)];
const MOD_SEPT = [-2.9, -5.3];
const MOD_FW_K = 0.4;
// RV anterior papillary muscle (review 13, TTE-4 / ANA-9). It rises from the
// anterior (sternal) wall of the apical RV toward the anterior tricuspid leaflet;
// the moderator band meets it APM_BAND cm along the band from its septal end and
// runs on to the parietal wall (Ho and Nihoyannopoulos, Heart 2006: the band
// crosses "to the anterior papillary muscle and the parietal wall"). The muscle's
// axis lies in the RV inflow plane, which crosses the band 0.66-0.81 cm from its
// nominal septal end through the cycle (0.54-0.89 over the twelve cases), so that
// view shows the muscle rising from the anterior wall with its chordae and the
// band joining it; the junction is measured from the nominal end, so it stays in
// that plane when the band is run on to a shifted septum. (The muscle used to
// start at the band's free-wall end, 0.7-2.4 cm off that plane: only its tip was
// cut, and the band's own section floated in the RV as a round 0.34-0.61 cm2
// 'mass'. No RV inflow plane that spares the septum misses the band: rolls
// 10-38 / tilts 2-22 / CS weights 0.4-0.8 all cross it, or cut 6-15 % of septum.)
// APM_TIP: the chordae fan out this share of the way from the band to the point
// under the anterior leaflet the old tip reached (a head ~0.75 cm long above the
// band: at 0.4 its tip crossed the papillary short-axis plane at end-diastole in
// PH, MS and tamponade, a free 0.16-0.18 cm2 dot in the RV); the root runs back
// along the same line to the wall (seatRvPapillary). APM_R: radius at the root
// and the tip.
const APM_BAND = 0.72, APM_TIP = 0.22, APM_AIM = [-4.6, -2.5, 2.0], APM_R = [0.36, 0.18];
// RV posterior (inferior) papillary muscle: a short, broad muscle standing on the
// diaphragmatic wall near its septal junction, ~2 cm below the posterior annulus
// and leaning toward the posteroseptal commissure. PPM_E: its base as a direction
// on the RV body ellipsoid (it rides the wall); PPM_LEN: its length from the wall;
// PPM_LEAN: share of the lean toward the commissure against the wall normal.
const PPM_E = [-0.107, 0.089, -0.976], PPM_LEN = 1.15, PPM_LEAN = 0.4, PPM_R = [0.42, 0.24];
const RV_WEB = 0.4;                                   // thickness of the band-to-muscle web (cm)
// tricuspid annulus: in-plane direction from the septal toward the lateral (free-wall) rim
const TV_LAT = (() => {
  const n0 = unit(sub(T0, [-2.3, CFG.rvBody.c[1] - CFG.rvBody.r[1] + 0.6, 1.9]));
  const v = sub(T0, M0);
  return unit(sub(v, mul(n0, dot(v, n0))));
})();
export { CFG };

// ---- atrial phase function ------------------------------------------------
// The atria are RESERVOIRS, so their volume curve runs roughly ANTI-phase to the
// ventricles': they are distending while the ventricles eject, and emptying
// while the ventricles fill. Three overlapping mechanical roles, with phase 0 at
// AV-valve closure (QRS / onset of ventricular systole):
//
//   reservoir (0.00 -> 0.51)  mitral + tricuspid shut, so pulmonary-venous and
//                             caval inflow distends the atrium; descent of the
//                             AV plane during ejection adds to it. Atrial volume
//                             therefore PEAKS at AV-valve opening — the instant
//                             the ventricle is at its smallest.
//   conduit   (0.51 -> 0.69)  AV valves open (the circulation opens the mitral at
//                             ~0.50, after an ~85 ms IVRT): rapid early-diastolic emptying
//                             (the E wave), then a near-flat diastasis.
//   booster   (0.86 -> 1.00)  atrial systole (the A wave) empties the atrium to
//                             its minimum, reached exactly at the next AV-valve
//                             closure.
//
// The amplitudes satisfy A_RES === A_COND + A_BOOST, so the curve is exactly
// periodic — f(1) === f(0) — with no step or slope break across the wrap.
//
// Calibration: these are LINEAR volume-equivalent scale factors, so volume goes
// as f^3 (peak 1.17 / minimum 0.86). They are tuned on the DRAWN chamber body
// (voxel volume without the appendage and the vein tubes, as the ASE LA volume
// is measured; see tools/verify-atrial-phase.mjs): LAVmax ~51 mL, LAVmin ~22 mL,
// total emptying fraction ~56 %, passive (conduit) ~33 % and active (booster)
// ~34 % — normal adult values.
const A_MIN = 0.86, A_RES = 0.31, A_COND = 0.165, A_BOOST = 0.145;
const A_PEAK = A_MIN + A_RES;

// `amp` (optional, from the circulation: hemodynamics laPhasic) scales the
// conduit (c) and booster (b) emptying against the normal atrium; the reservoir
// fill is their sum, so the curve stays periodic and peaks at A_PEAK.
// tm (optional) = { mvo, aAt }: the case's solved mitral-opening phase and LA
// activation peak. The reservoir phase fills the atrium until the mitral valve
// opens, the conduit phase empties it over the next 0.18 of the cycle, and the
// booster runs from the atrial kick to the QRS. Without tm the normal timing
// (MVO 0.51, kick 0.89) is used. (Severe AS: a long IVRT puts MVO at ~0.60, so
// a fixed 0.51 emptied the LA through a shut mitral valve.)
export function atrialFill(phase, amp = null, tm = null) {
  const p = phase - Math.floor(phase);          // wrap into [0,1)
  const mvo = tm && tm.mvo > 0.3 && tm.mvo < 0.75 ? tm.mvo : 0.51;
  const aOn = tm && tm.aAt > 0.8 && tm.aAt < 0.97 ? Math.max(0.89, tm.aAt) : 0.89;
  const reservoir = smoothstep(0.00, mvo, p);
  const conduit   = smoothstep(mvo, Math.min(aOn - 0.02, mvo + 0.18), p);
  const booster   = smoothstep(aOn, 1.00, p);
  if (amp) {
    const ac = A_COND * amp.c, ab = A_BOOST * amp.b;
    return A_PEAK - (ac + ab) * (1 - reservoir) - ac * conduit - ab * booster;
  }
  return A_MIN + A_RES * reservoir - A_COND * conduit - A_BOOST * booster;
}

// The same for a beat of its own volumes (Echoyon, cardiac-model geometryOfBeat): the atrium
// fills from what it gave in the beat before (beat.before) and, once the valve opens,
// gives this beat's share (beat.now); full, and still, when it gives nothing.
function atrialFillOf(phase, amp, tm, beat) {
  if (!beat) return atrialFill(phase, amp, tm);
  const p = phase - Math.floor(phase), mvo = tm && tm.mvo > 0.3 && tm.mvo < 0.75 ? tm.mvo : 0.51, 
    // (the right atrium runs on its own phase; which beat it is in is the heart's, beat.at)
    w = beat.at < 0.25 ? beat.before : beat.at > 0.85 || p >= mvo ? beat.now : beat.before, a = amp || { c: 1, b: 1 };
  return atrialFill(phase, { c: a.c * w, b: a.b * w }, tm);
}

// An oriented ellipsoid anchored between a floor point on the annulus and a
// fixed roof. Its length is whatever the anchors dictate; the two widths are set
// so the volume follows the atrial curve (V ∝ fill^3) exactly:
//   len·w1·w2 = (fill/peak)^3 · lenES·w1ES·w2ES.
const FOSSA_PULL = 1;
const ATR_GAIN = 1.0;   // uniform (whole-chamber) share of the volume change
const ATR_REMODEL = 1.6;   // width exponent of the dilatation scale
const ATR_FREE = 0.5;   // free-wall share: compression along the septal normal
const ATR_LONG = 0.5;   // roof share: compression along the long axis toward the annulus
// The LA empties by annular descent (its long axis, via LA_ROOF_FOLLOW), by its
// lateral free wall moving in toward the fixed septum (LA_FREE) and by its
// antero-posterior width (LA_SPLIT puts the whole width change into e2), with no
// extra long-axis collapse of the roof (LA_LONG 0): from maximum to minimum the
// A4C major axis shortens ~26 % and the minor ~16 %, so the LA stays an oval
// taller than wide at its minimum (A4C height / width ~1.1 at end-diastole).
const LA_FREE = 0.18, LA_LONG = 0, LA_SPLIT = [0, 1];
function atrium(floor, roof, es, fill, lateral, widen, post = 0, postDir = null, split = null) {
  const ax = sub(roof, floor);
  const len = Math.hypot(ax[0], ax[1], ax[2]);
  const a = mul(ax, 1 / len);
  const e1 = unit(cross(a, [0, 0, 1]));
  const e2 = cross(e1, a);
  // the septal anchor (fixed septum) and the vein / appendage mouths add a
  // near-constant volume, so the free walls must move more than the bare
  // ellipsoid for the DRAWN chamber to reach the modelled emptying fractions
  const vol = Math.pow(fill / A_PEAK, 3 * ATR_GAIN);
  // chronic atrial dilatation (pressure/volume overload) enlarges the chamber in all
  // three directions: the roof rises away from the annulus and the walls bow out
  const grow = widen > 1 ? Math.pow(widen, ATR_REMODEL) : widen;
  const W = vol * es.len / len;
  const w = Math.sqrt(W) * grow;
  const wa1 = split ? Math.pow(W, split[0]) * grow : w, wa2 = split ? Math.pow(W, split[1]) * grow : w;
  // a dilating atrium balloons laterally (e1 lies in the four-chamber plane) and
  // lengthens, rather than growing backwards out of the 4C plane
  const lenG = len * (widen > 1 ? widen : 1);
  const lat = widen > 1 ? Math.pow(widen, 0.6) : 1;
  const c = add(add(mad(floor, a, lenG / 2), mul(e1, lateral * grow)), mul(postDir || e2, postDir ? post : -post));
  // the septum stays put while the free wall moves: extra emptying compresses the
  // chamber toward the septal plane (applied in sdAtrium about that plane)
  const f = Math.pow(fill / A_PEAK, 3 * ATR_FREE);
  const g = Math.pow(fill / A_PEAK, 3 * ATR_LONG);
  return { c, a, e1, e2, rl: lenG / 2 + 0.15, r1: es.w1 * wa1 * lat, r2: es.w2 * wa2, len: lenG, f, g, fl: floor };
}

// The interatrial septum is a shared wall that barely moves: the atrial volume
// change is carried by the free walls. So at every phase each atrium is
// stretched toward the septal plane (its free walls stay where they are) until
// its septal face crosses the plane by `pen` cm (sgn +1 for the LA, on the -n
// side; -1 for the RA); the septal cut then leaves one flat, broad septum
// between the chambers instead of an extracardiac gap.
function anchorToSeptum(E, sgn, pen) {
  const n = IAS_N;
  const an = dot(E.a, n), e1n = dot(E.e1, n), e2n = dot(E.e2, n);
  const h = Math.sqrt((E.r1 * e1n) ** 2 + (E.rl * an) ** 2 + (E.r2 * e2n) ** 2); // support along n
  const sd = dot(sub(E.c, IAS_P), n) * sgn;                 // centre depth, <0 on own side
  E.sn = mul(n, sgn);
  E.sw = Math.max(0, pen - (sd + h));
}

// Build the per-phase parameter bundle. k = contraction 0..1, kick = atrial
// kick 0..1, path = pathology flags. `mech` carries the volume-exact LV scaling
// from the lumped-parameter circulation (sShort/sLong/lvWall) so the SDF cavity
// tracks the modelled PV loop; when omitted a kinematic scaling is used (keeps
// anatomyParams callable standalone). `phase` drives the atrial reservoir curve;
// it cannot be recovered from k (two-valued in phase) so it is passed explicitly.
// RA pressure estimated from the IVC as a sonographer does (ASE 2010/2015):
// diameter <= 2.1 cm collapsing > 50 % on sniff -> 3 mmHg; > 2.1 cm collapsing
// < 50 % -> 15 mmHg; anything in between -> 8 mmHg.
export function rapEstimate(ivc) {
  const d = 2 * (ivc.rMax != null ? ivc.rMax : ivc.r), small = d <= 2.1, collapses = (ivc.collapse != null ? ivc.collapse : 0.55) > 0.5;
  return small && collapses ? 3 : !small && !collapses ? 15 : 8;
}
// IVC radius (cm) and sniff collapse (fraction) for a mean RA pressure (mmHg), the
// inverse of rapEstimate: <= ~5 mmHg a 1.8 cm IVC halving on sniff (RAP 3); 7-9
// a dilated (> 2.1 cm) IVC that still collapses (RAP 8); >= ~10 a plethoric
// 2.5 cm IVC collapsing < 50 % (RAP 15).
// Respiration. The IVC narrows as the intrathoracic pressure falls: by its sniff
// collapse fraction on a full sniff (breath 1) and by about a quarter of that in
// quiet inspiration (ASE 2010/2015 RA-pressure estimate: the maximum, expiratory
// diameter 1-2 cm from the RA and its percentage collapse on a sniff). The UI's
// respiratory clock sets the breath with setIvcBreath (0 = end expiration);
// path.sniff (0..1) overrides it, so a case can be drawn at a stated breath.
let _ivcBreath = 0;
export function setIvcBreath(s) { _ivcBreath = Math.max(0, Math.min(1, +s || 0)); }
export function ivcBreath(path = {}) { return path.sniff != null ? Math.max(0, Math.min(1, +path.sniff || 0)) : _ivcBreath; }
export function ivcOfRap(rap) {
  const t = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));
  return { r: 0.9 + 0.35 * t(rap, 4.6, 9), collapse: 0.55 - 0.4 * t(rap, 9.4, 10.6) };
}
// Right-heart loading per pathology (shared by the anatomy and the coarse proxies
// in cardiac-model). rvC scales RV contractility — TAPSE, free-wall (FAC) and
// outflow shortening: a pressure-overloaded RV in pulmonary hypertension is
// hypokinetic (TAPSE ~1.1 cm, FAC < 35 %), advanced DCM involves the RV too, and
// chronic severe MS (post-capillary PH) or severe TR depress it mildly.
// septum(kR) is the septal flattening toward the LV (0..1 of the LV radius) at RV
// contraction kR: PRESSURE overload flattens it through the cycle, worst at end-
// systole (eccentricity index ES > ED); VOLUME overload (severe TR, ASD) flattens
// it in diastole only, and its systolic recovery is the paradoxical septal motion.
const gradeKey = (path) => (path.grade === 'mild' || path.grade === 'moderate' ? path.grade : 'severe');
// tamponade: inspiratory diastolic septal flattening (fraction of the LV radius;
// 0.4: an end-diastolic PSAX eccentricity index ~1.14 in inspiration, ~0.97 in expiration)
const TAMP_SEPT_BOW = 0.4;
const PH_SEPT = [0.48, 0.12], PH_WIDEN = 0.04, PH_FWOUT = 0.11, PH_FWIN = 0.025;
// The same for a case with continuous findings: the pressure load by its degree, the
// inspiratory bow of tamponade by its degree, a valve lesion's own pattern; where two
// flatten the septum the larger does.
function dialHeartLoad(path) {
  const { dials, ...flags } = path, L = rightHeartLoad(flags), w = dials.rvStrain;
  const insp = dials.tamponade * (path.resp === 'insp' ? 1 : path.resp === 'mix' ? path.respW || 0 : 0);
  const flat = [];
  if (L.septum) flat.push(L.septum);
  if (w > 0) flat.push((kR) => w * (PH_SEPT[0] + PH_SEPT[1] * kR));
  if (insp > 0) flat.push((kR) => TAMP_SEPT_BOW * insp * (1 - kR));
  return { ...L, rvC: mix(L.rvC, 0.45, w), rvL: mix(L.rvL, 0.22, w), widen: w * PH_WIDEN, fwOut: w * PH_FWOUT, fwIn: w * PH_FWIN,
    septum: flat.length ? (kR) => flat.reduce((a, f) => Math.max(a, f(kR)), 0) : null };
}
export function rightHeartLoad(path = {}) {
  if (path.dials) return dialHeartLoad(path);
  const g = gradeKey(path);
  const msPH = path.mitralStenosis && g === 'severe';           // secondary (post-capillary) PH
  const trVol = path.tr && !path.rvpo ? ({ mild: 0, moderate: 0.5, severe: 1 })[g] : 0;
  const rvC = path.rvpo ? 0.45 : path.dilated ? 0.6 : msPH ? 0.8 : 1 - 0.2 * trVol;
  // longitudinal (free-wall annular) share: pressure overload hits the long axis
  // hardest — TAPSE falls to ~1.4 cm (the septal hinge still follows the LV)
  const rvL = path.rvpo ? 0.22 : rvC;
  // volume-overload septal pattern: severe TR, secundum ASD
  // (severe TR 0.46: RV volume overload flattens the septum in diastole only —
  // the LV eccentricity index is raised at end-diastole, ~1.2-1.3, and near 1 at
  // end-systole (Ryan et al., JACC 1985;5:918-27); review 12: the RV drawn at its
  // solved size needs 0.46 for an end-diastolic index of ~1.2)
  const vol = path.asd ? 1 : trVol;
  // tamponade (review 12, MOT-2): ventricular interdependence inside the tense
  // sac — on inspiration the venous surge into the RV pushes the septum into the
  // LV in diastole and it swings back in systole and on expiration (the
  // inspiratory share of a breath: hemodynamics respPath, 'insp' or a 'mix' blend)
  const insp = path.tamponade ? (path.resp === 'insp' ? 1 : path.resp === 'mix' ? path.respW || 0 : 0) : 0;
  // pressure overload flattens the septum through the whole cycle (review 13,
  // PAT-7): PH_SEPT[0] = 0.48 of the LV radius at end-diastole (it was 0.34: an
  // end-diastolic eccentricity index of 1.14, below the volume-overload cases;
  // Ryan 1985: 1.26 +/- 0.11) and 0.60 at end-systole (0.56: index ~1.45-1.5)
  const septum = path.rvpo ? (kR) => PH_SEPT[0] + PH_SEPT[1] * kR
    : msPH ? (kR) => 0.06 + 0.12 * kR
    : vol ? (kR) => (path.asd ? 0.55 : 0.46) * vol * (1 - kR)   // (the ASD's larger diastolic RV load)
    : insp > 0 ? (kR) => TAMP_SEPT_BOW * insp * (1 - kR) : null;
  // (widen: the D-shaped LV keeps its end-diastolic volume by bulging away from
  // the septum - the share of the LV radius added at end-diastole, none at
  // end-systole where the septal shift is unchanged)
  // (fwOut: the RV takes the space the flattened septum hands over in diastole at
  // its solved end-diastolic size - basal diameter 49 mm, dilated; pulling the
  // free wall in at end-diastole to give that volume back made it 45 mm, a normal
  // size in the report. The pressure-loaded free wall shortens less instead: at
  // end-systole it stands out by this share of the transverse semi-axis, which
  // holds the drawn area change and ejection fraction at the solved values)
  // (fwIn: with the diastolic tricuspid-rim shaping of the circulation round the
  // RV reached 193 mL at end-diastole, 6 % above its size before the septal
  // change; the end-diastolic free wall stands in by this share of the transverse
  // semi-axis, 188 mL, RVD1 still 49 mm; none at end-systole)
  return { rvC, rvL, septum, msPH, trVol, widen: path.rvpo ? PH_WIDEN : 0, fwOut: path.rvpo ? PH_FWOUT : 0, fwIn: path.rvpo ? PH_FWIN : 0 };
}
// Anterior systolic swing of the aortic root above its annulus (cm): gain x the LA reservoir filling
// (0 at its minimum, 1 at its maximum, from the atrial curve) x the reservoir
// amplitude of this circulation relative to normal (laPhasic). Added to the
// systolic descent of the root, the PLAX M-mode root excursion is ~1 cm normally
// and under 0.6 cm in DCM or MS. (gain: the swing at the sino-tubular junction)
const ROOT_SWING = { gain: 0.5 };
const SINUS_SHEAR = 0.45;   // the sinuses shear over the first 0.45 cm above the annulus
// (review 13, ANA-3: the cusp hinge ring itself stays on the fibrous skeleton. The
// shear starts SINUS_SHEAR0 above the hinge plane, and the sinuses flare only above
// SINUS_FLARE.h0, at no more than SINUS_FLARE.k cm of radius per cm of height: at
// the hinge plane the lumen is the annulus at every phase. The sinus spheres
// reached 0.18 cm below the hinge plane and, slid forward by the whole swing,
// 0.4 cm beyond the right coronary hinge at end-systole.)
const SINUS_SHEAR0 = 0.05;
const SINUS_FLARE = { h0: 0.05, k: 1.5, tol: 0.02 };   // (tol: the lumen at the hinge plane is never inside the hinge ring)
export function aorticRootSwing(phase, amp = null, tm = null, beat = null) {
  const lo = atrialFill(0, amp, tm), f = atrialFillOf(phase, amp, tm, beat);
  const fill = A_PEAK - lo > 1e-6 ? Math.max(0, Math.min(1, (f - lo) / (A_PEAK - lo))) : 0;
  const swing = amp ? (A_COND * amp.c + A_BOOST * amp.b) / A_RES : 1;
  return ROOT_SWING.gain * fill * Math.min(1, swing);
}
// septal root of the posteromedial papillary base: angle (rad, as papAt), share of
// the muscle's base-to-tip height it rises, base / top radius (cm)
const PM_ROOT = { ang: -2.7, up: 0.3, rb: 0.6, rt: 0.4 };
// LV papillary muscles (end-diastole). Each runs from its base, buried in the
// trabeculated wall at the apical-mid junction, to a free head ~2 cm below its
// commissure: [base, tip] radial distance from the LV long axis (cm) and angle
// (rad, as papAt), base radius rb and head radius rt (cm). The anterolateral
// muscle rises from ~3.5 o'clock in PSAX and leans forward so its head lies
// under its commissure; the posteromedial one rises from ~7.4 o'clock with its
// head against the inferior wall, clear of the (posteriorly tilted) ME4C and
// A4C planes, which show the anterolateral muscle alongside the lateral wall
// rather than an island in the mid cavity. The heads move in with the wall in
// systole by tipK of the short-axis shortening (they hang on the chordae under
// the commissures, which move in less than the wall).
// Broad bases: the lower 45 % of each muscle is filleted into the endocardium
// (fillet: blend width, cm; filTop: share of the base-to-head height up to
// which it is full, fading over filFade), and the web (below) carries the
// fillet up to 0.8-0.9 of the height on one wall-facing sector, so long-axis
// cuts (A4C, A2C, ME2C, ME commissural) show the body rising from the wall with
// a short free head, while the mid-papillary short axis (TG mid SAX, ~0.57 of
// the height; TTE PSAX ~0.7) shows a partial cleft on the other flank.
// In systole the thickening bodies abut the wall: the fillet rises by filSys of
// the height at full contraction (the cleft is an end-diastolic landmark), so
// no systolic plane shows a cleft beside a muscle.
// (The anterolateral head stands at 0.55 rad: the two heads, at end-diastole
// and end-systole, then lie within 0.4 cm of one transgastric two-chamber
// plane that also holds the mitral valve in the sector.)
// Review 13 (ANA-2, TEE-5, TTE-2): short free heads on wall-attached bodies.
// Each muscle also has a WEB: on a sector of its wall-facing side (web.off: the
// sector centre, degrees from the radial direction of the muscle's midpoint,
// + = counter-clockwise seen from the base; web.half: half-width, degrees,
// widening from half[0] to half[1] between webT[0] and webT[1] of the height)
// the fillet rises to web.top of the height, so the body is joined to the wall
// by a broad trabeculated web there and stands free only on the remaining
// flank, the partial cleft of the mid-papillary short axis. The posteromedial
// head moved out toward the inferior wall (1.15 -> 1.67 cm off the axis, at
// -1.75 rad), 0.8-0.9 cm clear of the ME4C plane; the anterolateral base moved
// out and round (1.7 cm at -0.05 rad -> 1.8 cm at -0.25 rad) with a slimmer base
// (rb 0.66) so its ES / ED area in the papillary PSAX stays >= 1. Sweep (scratch
// script, normal case; ED unless stated; '->' = before -> after):
//   ME4C PM section with blood on both sides within 0.8 cm, 7 phases  0.41-1.69 -> <= 0.15 cm2
//   ME4C PM head off the plane ED / ES                                0.38 / 0.36 -> 0.89 / 0.81 cm
//   ME2C free myocardial island                                       1.20 -> 0 cm2
//   MECOMM double barrel / lower-70 % cleft, 6 phases 0.65-0.2        0.55-1.00 / 0.25-0.55 -> 0 / 0 cm
//   A2C lower-70 % cleft; free length AL / PM                         0.35; 2.04 / 2.21 -> 0; 0.82 / 0.94 cm
//   TG mid SAX cleft share / widest (AL, PM)                          ringed (100 %) -> 19 % / 0.25, 18 % / 0.23 cm
//   PSAX ED sections ringed by blood; wall contact AL / PM            2 -> 0; 0 / 0 -> 21 / 35 % of the perimeter
//   PSAX AL area ES / ED                                              1.26 -> 1.02
//   unturned ME4C + 45..60 deg: trident / double barrel / LV pool     1.0-1.5 / 1.5-2.05 / 0.92 -> 0.25-0.45 / 0.35-1.0 / 0.85-0.93
// Trade-offs: a wider or higher anterolateral web (or a wider fillet that
// fills its 0.4-0.75 cm flank gap) closes the + 55-60 deg channel but raises the
// ED PSAX area (ES / ED < 1) and closes the TG mid SAX cleft; a posteromedial
// head at 1.7 cm touches the inferior wall (free length = head radius), at
// 1.65 cm the ME2C cuts it as an island unless the web covers the plane's
// side (-50 deg) above 0.6 of the height, which in turn closes the TG mid SAX
// cleft unless the web is narrower below webT[0].
const PAP = {
  alpm: { r: [1.8, 1.55], ang: [-0.25, 0.55], rt: 0.5, rb: 0.66, filTop: 0.45, web: { top: 0.9, half: [31, 31], off: 34 } },
  pmpm: { r: [1.85, 1.67], ang: [-2.3, -1.75], rt: 0.46, filTop: 0.45, web: { top: 0.82, half: [35, 55], off: -10 } },
  rb: 0.72, tipK: 0.5,
  fillet: 0.8, filTop: 0.4, filFade: 0.08, filSys: 0.4,
  webT: [0.6, 0.72], webEdge: 0.35,
};
export function anatomyParams(k, kick, path = {}, mech = null, phase = 0) {
  // Remodelling: when coupled to the circulation the LV size follows the modelled
  // EDV (eccentric dilatation in DCM / chronic MR, a smaller cavity in concentric
  // LVH / AS / MS) and the LA follows the chronic LA pressure; standalone, the
  // pathology flags give representative values.
  let lvScale = 1.0, lvLong = 1.0, lvWallMul = 1.0, laScale = 1.0, contract = 1.0;
  if (path.dilated) { contract = 0.26; lvScale = CFG.dilatedScale; lvLong = CFG.dilatedLong; lvWallMul = 0.82; laScale = CFG.laDilation; }
  if (path.lvh || path.aorticStenosis) lvWallMul = 1.55;
  if (mech && mech.lvScale) { lvScale = mech.lvScale; lvLong = mech.lvLong; }
  if (mech && mech.laScale) laScale = mech.laScale;

  // RV pressure/volume overload (pulmonary hypertension): the RV dilates and the
  // interventricular septum flattens toward the LV, so the LV reads D-shaped in
  // PSAX (the "D-sign"). rvpoScale enlarges the RV; septFlat clips the LV septum.
  // Volume overload (TR, secundum ASD) dilates the RV and RA too, without the
  // pressure-overload septal flattening; the RA enlarges with any of the three.
  // severe TR: a dilated RV (RVD1 > 4.1 cm) and RA; severe MS: the RV of its
  // secondary pulmonary hypertension
  const RH = rightHeartLoad(path);
  // RV size: coupled to the circulation (mech.rvSize, from the solved RV
  // end-diastolic volume in cardiac-model) the drawn RV holds the solved RVEDV;
  // standalone, the pathology flags give representative values
  const rvpoScale = mech && mech.rvSize != null ? mech.rvSize
    : (path.rvpo ? 1.3 : 1) * (path.asd ? 1.6 : path.tr && !path.rvpo ? 1.12 + 0.14 * RH.trVol : RH.msPH ? 1.15 : 1);
  const rvw = rvStrainOf(path);
  const raOwn = path.tr ? 1.35 + 0.05 * RH.trVol : path.asd ? 1.25 : RH.msPH ? 1.12 : 1;
  const raScale = path.rvpo ? 1.3 : Math.max(raOwn, mix(1, 1.3, rvw));

  // LV cavity scale: volume-exact from the circulation when coupled.
  const sS = mech ? mech.sShort : 1 - k * 0.28 * contract;
  const sL = mech ? mech.sLong : 1 - k * 0.19 * contract;
  const lvWall = mech ? mech.lvWall : LVP.wall * lvWallMul * (1 + k * 0.5 * contract);

  // Apex-anchored longitudinal contraction: the apex stays put and the base
  // (mitral annulus) descends by the full long-axis shortening — MAPSE. A
  // remodelled ventricle keeps its base on the fibrous skeleton and grows (or
  // shrinks) toward the apex.
  const apexY = LVP.apexY - (lvLong - 1) * LVP.len;
  const lsy = sL;
  const axialMap = (y0) => apexY + (y0 - LVP.apexY) * lsy * lvLong;
  const dM = axialMap(M0[1]) - M0[1];                      // posterolateral annular displacement (<= 0 in systole)
  // the annulus narrows ~12 % in systole, almost all of it in the muscular
  // posterior annulus: the fibrous anterior rim stays on the aorto-mitral curtain,
  // so the centre drifts toward the aorta as the radius shrinks
  const mvR0 = MV_R * (path.dilated ? 1.15 : mix(1, 1.15, dilatedOf(path)));   // annular dilatation in DCM
  const mvR = mvR0 * (1 - 0.12 * k);
  const mvShift = 0.85 * (mvR0 - mvR);
  // the centre descends by the mean of the angle-dependent excursion (mitralLift
  // adds each sector's share on top); the base level is the posterolateral one
  const Mlive = [M0[0] + MV_AP[0] * mvShift, M0[1] + MV_W_MEAN * dM, M0[2] + MV_AP[2] * mvShift];
  const Mbase = [M0[0], M0[1] + dM, M0[2]];
  // aortic root moves less than the mitral annulus (tethered to the arch), and
  // the aorto-mitral curtain moves with it
  const Alive = [A0[0], A0[1] + MV_W_CURTAIN * dM, A0[2]];
  // Above its annulus (which stays on the fibrous skeleton with the curtain) the
  // root also swings ANTERIORLY, toward the chest wall (-AO_LA_DIR), as the LA
  // fills behind it in ventricular systole, and back as the LA empties in
  // diastole: the parallel motion of both root walls on PLAX and M-mode (with the
  // descent, ~1 cm normally), which shrinks with the LA reservoir swing (low
  // stroke volume, a stiff or failing atrium). Applied at the STJ (buildAorta).
  const rootSwing = mul(AO_LA_DIR, -aorticRootSwing(phase, mech && mech.laAmp, null, mech && mech.atria));
  // the LVOT's lower end is part of the contracting LV body, so its offset from
  // the long axis follows the short-axis scaling (the basal septum moves in)
  const lvotIn = sS * Math.min(1, lvScale);              // (an under-filled LV: the septum comes in under the root)
  const LVOTlive = [LVOT0[0] * lvotIn, axialMap(LVOT0[1]), LVOT0[2] * lvotIn];

  // RV: apex-anchored too. The tricuspid annulus HINGES rather than translating:
  // its lateral rim descends toward the RV apex by TAPSE (~2.4 cm) while the
  // septal rim, tethered to the fibrous skeleton, moves with the septal mitral
  // hinge (~1.2 cm) — so the annular plane tilts toward the free wall in systole.
  // (TAPSE is, by definition, the lateral-annulus excursion.)
  // the right heart follows its own solved volume (kR from the circulation's RV:
  // delayed activation, T1 after M1, RV ejection starting earlier and ending later
  // than the LV's)
  // (kR: the solved RV's contraction fraction, (RVEDV - Vrv) / RV stroke volume)
  const kR = mech && mech.kRV != null ? mech.kRV : k;
  // RV contractility (short-axis / FAC share) and its longitudinal (TAPSE) share:
  // from the solved RV ejection fraction and afterload when coupled (mech.rvC,
  // mech.rvL), else the representative rightHeartLoad values
  const rvC = mech && mech.rvC != null ? mech.rvC : RH.rvC;
  const rvL = mech && mech.rvL != null ? mech.rvL : RH.rvL;
  const rvS = 1 - kR * 0.34 * rvC;                         // RV short-axis shortening (FAC ~45-50 % normal)
  // (the longitudinal share: mech.kRVlong, the RV's own diastolic recoil from
  // tricuspid opening, review 13 MOT-1; kR until then)
  const kRl = mech && mech.kRVlong != null ? mech.kRVlong : kR;
  const tapse = TAPSE_REF * kRl * rvL;
  const septFlat = RH.septum ? RH.septum(kR) : 0;          // phase-dependent septal flattening
  const septHold = lvScale > 1 ? SEPT_HOLD : 0;                    // a remodelled, dilated LV: its inlet septum stays on the skeleton (lvGrow)
  if (RH.widen) lvScale *= 1 + RH.widen * (1 - kR);        // (the flattened LV bulges away from the septum in diastole)
  // tricuspid rims: septal on the fibrous skeleton (the septal mitral hinge's
  // descent, LV clock); lateral = septal + the free wall's own shortening (RV clock)
  const tvSep = -TV_SEPT_W * dM;
  const tvLatDrop = tvSep + TV_FW * kRl * rvL;
  const tvDrop = 0.5 * (tvSep + tvLatDrop);                // annulus-centre (and RA floor) descent
  const Tlive = [T0[0], T0[1] - tvDrop, T0[2]];
  // The infundibulum and the pulmonary valve ride with the aortic root: they
  // descend with it (the curtain's share of the annular descent) and swing
  // anteriorly with it in systole (rootSwing; half of it at the proximal RVOT).
  // Fixed in the chest, the RVOT was carved away by the root's clearance shell
  // as the root swung toward it, and left the PSAX-AV plane that follows the root.
  const rootDrop = [0, MV_W_CURTAIN * dM, 0];
  const PVlive = add(add(PV0, rootDrop), rootSwing);
  const rvB = CFG.rvBody;
  // a dilated LV displaces the RV crescent outward rather than crushing it
  const push = (lvScale - 1) * LVP.b * 0.9;
  const rvDir = unit([rvB.c[0], 0, rvB.c[2]]);
  const rvApexY = rvB.c[1] - rvB.r[1] - (lvLong - 1) * LVP.len * 0.5;
  // the RV apical endocardium creeps basally in systole (apical trabecular
  // thickening) as the LV's does, so the LV still forms the apex at end-systole
  const rvCreep = RV_APEX_CREEP * tapse;
  const rvRy = rvB.r[1] * rvpoScale - tvLatDrop * 0.5 + (lvLong - 1) * LVP.len * 0.25 - rvCreep * 0.5;
  const rvW = rvpoScale * (1 + (lvScale - 1) * 0.35);
  const rv = {
    c: [rvB.c[0] - (rvpoScale - 1) * 1.2 + rvDir[0] * push, rvApexY + rvCreep + rvRy, rvB.c[2] + (rvpoScale - 1) * 0.6 + rvDir[2] * push],
    r: [rvB.r[0] * rvS * rvW * (1 + RH.fwOut * kR) * (1 - RH.fwIn * (1 - kR)), rvRy, rvB.r[2] * rvS * rvW],
  };
  // annulus normal, facing the RA, tilted by the lateral-minus-septal excursion
  const tvN = unit(mad(unit(sub(Tlive, [-2.3, rvApexY + 0.6, 1.9])), TV_LAT, (tvLatDrop - tvSep) / (2 * TV_R)));
  const tvLat = mad(Tlive, unit(sub(TV_LAT, mul(tvN, dot(TV_LAT, tvN)))), TV_R);   // lateral rim (TAPSE point)
  const inflow = { c: mad(Tlive, tvN, -1.6), r: [2.25 * rvS * rvpoScale, 1.8 * (1 - 0.15 * kR * rvC), 2.1 * rvS * rvpoScale] };
  const rvot = [
    add(add(RVOT_PTS[0], rootDrop), mul(rootSwing, 0.5)),
    add(RVOT_PTS[1], mul(rootSwing, 0.6)),
    add(add(RVOT_PTS[2], rootDrop), rootSwing),
  ];
  const rvotR = [1.3 * (1 - kR * 0.18 * rvC) * rvpoScale, 1.1 * (1 - kR * 0.12 * rvC) * rvpoScale, PV_R * 1.02];

  // Atria: sit on the live annuli, fixed roofs, volume from the reservoir curve.
  const aFill = atrialFillOf(phase, mech && mech.laAmp, mech && mech.laTiming, mech && mech.atria);
  // the RA empties through the tricuspid, so its reservoir curve follows the
  // right heart's clock
  const aFillR = mech && mech.phaseRV != null ? atrialFillOf(mech.phaseRV, null, null, mech.atria) : aFill;
  // (the LA body bulges posteriorly, behind the aortic root, beyond its annulus)
  // a stiff (MS) or failing (DCM) atrium stretches less as the annulus descends —
  // its reservoir strain falls with its phasic function — so its roof follows
  // the annulus further and the chamber lengthens less
  const laAmp = mech && mech.laAmp ? (A_COND * mech.laAmp.c + A_BOOST * mech.laAmp.b) / A_RES : 1;
  const laRoofFollow = 1 - (1 - LA_ROOF_FOLLOW) * Math.min(1, laAmp);
  const la = atrium(add(LA_FLOOR0, [0, dM, 0]), add(LA_ROOF, [0, laRoofFollow * dM, 0]), LA_ES, aFill, -0.1, laScale, LA_POST, AO_LA_DIR, LA_SPLIT);
  const ra = atrium(add(RA_FLOOR0, [0, -tvDrop, 0]), add(RA_ROOF, [0, -ROOF_FOLLOW * tvDrop, 0]), RA_ES, aFillR, RA_LAT, raScale, RA_POST, RA_AWAY);
  // As the atria empty they shrink about the free walls, not the septum: pull
  // each centre (within the septal plane) toward the fossa so the swept septal
  // face still covers it.
  for (const [E, f] of [[la, aFill], [ra, aFillR]]) {
    const pull = Math.min(1, FOSSA_PULL * (1 - f / A_PEAK));
    let t = sub(FOSSA0, E.c); t = sub(t, mul(IAS_N, dot(t, IAS_N)));
    E.c = mad(E.c, t, pull);
  }
  la.f = Math.pow(aFill / A_PEAK, 3 * LA_FREE);
  la.g = Math.pow(aFill / A_PEAK, 3 * LA_LONG);
  anchorToSeptum(la, 1, IAS.pen.la);
  anchorToSeptum(ra, -1, IAS.pen.ra);
  ra.f = Math.sqrt(ra.f);   // the thin-walled RA empties less by free-wall collapse (keeps a chamber at ED)
  ra.g = 1;                 // ...and its roof (the caval junctions) stays put
  const iasT = IAS.tFossa;

  const papY0 = -5.3, papY1 = -2.3;                         // papillary base/tip heights (ED)
  // Papillary muscles: ANTEROLATERAL (~4 o'clock in PSAX) and POSTEROMEDIAL
  // (~8 o'clock) — both in the posterior half of the LV, where the mitral
  // leaflets they tether sit. Each is a cone whose broad, trabeculated base is
  // embedded in the wall at the junction of the apical and mid thirds; only the
  // tip stands free, ~2 cm below the annulus under its commissure. The bases move
  // with the apex-anchored wall; the muscles CONTRACT in systole, so each tip
  // follows its commissural annulus down and the annulus-to-tip distance (the
  // chordal length) stays constant, and they thicken with the wall.
  // Systolic thickening (with the wall, capped at 1.3x) is carried by the free
  // head; the embedded, trabeculated base barely fattens and grows into the wall
  // (its axis moves out by the added radius), so the muscles stand out more in
  // systolic short axis without pinching the mid cavity into an hourglass.
  const papThick = Math.min(1.3, Math.max(1, lvWall / (LVP.wall * lvWallMul)));
  const papBase = 1 + (papThick - 1) * 0.15;
  const out = (papBase - 1) * 0.62;                        // added base radius
  const sT = 1 - (1 - sS) * PAP.tipK;                    // (heads move in less than the wall)
  const papSys = PAP.filSys * Math.min(1, Math.max(0, (1 - sS) / 0.28));   // systolic fillet rise
  const papAt = (ang, rb, rt, angT = ang) => {
    const c = Math.cos(ang), s = Math.sin(ang), ct = Math.cos(angT), st = Math.sin(angT);
    // the tip descends with the annular sector above it (mvWeight at its angle)
    const tx = ct * rt + M0[0] * 0.3 - M0[0], tz = st * rt + M0[2] * 0.3 - M0[2];
    const w = mvWeight((tx * MV_AP[0] + tz * MV_AP[2]) / Math.hypot(tx, tz));
    // Radial positions in a remodelled cavity. An under-filled LV scales them with
    // the cavity. A DILATED one carries the muscles out with its wall (review 13
    // repair, TTE-2): the wall moves out by its own radius times the remodelling
    // scale there, and each muscle with it, PAP_FOLLOW of the way from 'axis radius
    // scaled' (0) through 'distance from the endocardium as in the normal heart'
    // (1); at 1.4 the cleft is 0.4 of the dilatation narrower than normal (DCM 12 %).
    // Scaling the axis radius alone left a cleft 0.2-0.35 cm wider than the fillet
    // and the web bridge, and the muscle is 25 % longer in DCM, so the short-axis
    // planes cut it at 0.84-0.88 of its height (0.7 in the normal heart): both
    // muscles were free balls in the PSAX and TG mid SAX of DCM, the anterolateral
    // one in MR and VSD. PSAX wall contact at ED (share of the section's perimeter,
    // anterolateral / posteromedial): DCM 23 / 31 % (0 / 0), MR 25 / 35 (0 / 15),
    // VSD 23 / 35 (0 / 30); at PAP_FOLLOW 1.0: 0 / 15, 0 / 23, 0 / 33; at 1.2:
    // 22 / 22, 19 / 28, 19 / 34.
    let ra = rb * sS * lvScale, rtip = rt * sT * lvScale;
    if (lvScale > 1) {
      const Rn = (sp) => LVP.b * Math.sqrt(Math.max(0, 1 - ((sp - LVP.sEq) / LVP.sEq) ** 2));
      const sA = papY0 - (lvLong - 1) * 1.5 - LVP.apexY, sB = papY1 - LVP.apexY, G = { lvScale };
      ra += PAP_FOLLOW * (Rn(sA) * (lvGrow(G, sA) - 1) * sS - rb * sS * (lvScale - 1));
      rtip += PAP_FOLLOW * (Rn(sB) * (lvGrow(G, sB) - 1) * sS - rt * sT * (lvScale - 1));
    }
    return {
      a: [c * (ra + out), axialMap(papY0 - (lvLong - 1) * 1.5), s * (ra + out)],
      b: [ct * rtip + M0[0] * 0.3, apexY + (papY1 - LVP.apexY) * lvLong + w * dM, st * rtip + M0[2] * 0.3],
      drop: w * dM,                                         // the head's systolic descent (<= 0)
    };
  };
  // (placement and size: PAP above; the free heads stand clear of the A4C plane
  // and of the septal-lateral PSAX diameter, which the eccentricity index uses)
  const papOf = (m) => papAt(m.ang[0], m.r[0], m.r[1], m.ang[1]);
  const alpm = papOf(PAP.alpm), pmpm = papOf(PAP.pmpm);
  // web sector of each muscle (see PAP): centre direction in the short-axis plane
  const webOf = (m, q) => {
    const th = Math.atan2(q.a[2] + q.b[2], q.a[0] + q.b[0]) + m.web.off * Math.PI / 180;
    return { top: m.web.top + papSys, half: m.web.half.map((h) => h * Math.PI / 180), u: [Math.cos(th), Math.sin(th)] };
  };
  // The posteromedial base is broad (often several roots): a second, septal root
  // (PM_ROOT: angle, share of the muscle's height, radii) runs into the inferoseptal
  // wall, filling the trabeculated recess there that the RV inflow plane, passing
  // through the inferior septum, would otherwise cut as a sliver of LV cavity.
  const pmr = papAt(PM_ROOT.ang, 2.2, 1.75);
  const pmRoot = { a: pmr.a, b: lerp3(pmr.a, pmr.b, PM_ROOT.up), rb: PM_ROOT.rb * papBase, rt: PM_ROOT.rt };

  const lvLive = {
      c: [0, apexY + LVP.len * lvLong * lsy * 0.5, 0],
      ax: 0, az: 0, apexY,
      sR: sS * lvScale, sL: sL * lvLong, sS, lvScale, septHold,
      radBoost: RAD_BOOST * Math.max(0, 1 - sS),          // regional (inferolateral) radial emphasis
      sRDia: lvScale, sLDia: lvLong,
      wall: lvWall,
      wallDia: LVP.wall * lvWallMul,
      rwma: buildRwma(path),
      septFlat,
      M: Mlive, A: Alive, lvot: LVOTlive,
      mvK: dM, base: Mbase[1],             // annular excursion (see mitralLift) and posterolateral base level
      // systolic thickening goes inward at the apex: the endocardial apex creeps
      // basally by the apical thickening, so the epicardial apex stays put
      apexLift: Math.max(0, lvWall - LVP.wall * lvWallMul) * LVP.apexWallFrac,
      apexShift: apexY - LVP.apexY,        // remodelling: the apex (and the apical window) moves out
      mvR,                                 // the mitral annulus narrows ~25 % in area in systole
      lvotR: LVOT_R * sS,                  // lower LVOT contracts with the body; the top stays at the annulus
      // coarse live semi-axes (for the RWMA angular frame + legacy callers)
      r: [LVP.b * sS * lvScale, LVP.len * 0.5 * sL * lvLong, LVP.b * sS * lvScale],
  };
  const aoLive = buildAorta(Alive, path, rootSwing);
  const cav = (() => {
    // The caval junctions are fixed to the mediastinum (the IVC to the diaphragm),
    // so they are placed on a reference RA (the normal-sized end-diastolic
    // chamber) rather than the beating one, against the resting aortic root; a
    // dilated RA grows around them rather than lifting the SVC orifice away.
    const rr = atrium(RA_FLOOR0, RA_ROOF, RA_ES, atrialFill(0), RA_LAT, 1, RA_POST, RA_AWAY);
    const hS = Math.hypot(rr.r1 * dot(rr.e1, BS), rr.rl * dot(rr.a, BS), rr.r2 * dot(rr.e2, BS));
    // Both caval orifices sit ~1 cm on the RA side of the interatrial septum,
    // the IVC in line below the fossa ovalis (its Eustachian valve points at
    // it) and the SVC above and behind it, against the right-posterior wall of
    // the ascending aorta: the SVC -> fossa -> IVC axis of the ME bicaval view.
    // Heights come from the RA roof and floor.
    const seat = (q, sd, v) => mad(mad(q, IAS_N, sd - dot(sub(q, IAS_P), IAS_N)), SEPT_V, v - dot(sub(q, IAS.fossaC), SEPT_V));
    let sa = seat(mad(rr.c, BS, hS + CAVA.svcUp), CAVA.svcSd, CAVA.svcV);
    let away = sub(rr.c, T0); away = unit(sub(away, mul(BS, dot(away, BS))));  // from the TV, level
    // d 1.8 cm; plethoric (~2.5 cm) with raised RA pressure (pulmonary hypertension,
    // severe TR, biventricular failure, tamponade), when its wider wall keeps it a
    // little further off the septum. Calibre and sniff collapse follow the mean RA
    // pressure of the solved circulation (ivcOfRap).
    const ivcS = ivcOfRap(hemoSummary(path).RAP);
    const ivcR = ivcS.r;
    const ia = seat(mad(mad(mad(rr.c, BS, -(hS + 0.4)), away, 1.0), BP, 1.0), Math.max(CAVA.ivcSd, ivcR + 0.05), CAVA.ivcV);
    // The SVC lies to the patient's RIGHT of the ascending aorta (and a little
    // behind it): it forms the right upper mediastinal border, centres ~2.5-3 cm
    // apart side to side. Its orifice stays ~1 cm on the RA side of the septum,
    // and its lower SVC_LOW cm run straight up the caval line (the SVC -> fossa
    // -> IVC axis of the ME bicaval view; in this heart body-right is close to
    // the septal normal, so neither the orifice nor that segment can move right
    // without leaving the bicaval plane). Above it the SVC runs up to its top
    // (the confluence of the brachiocephalic veins), SVC_H above the orifice and
    // SVC_SIDE to the right of the ascending-aorta top, so the vein follows the
    // aorta's own course in the mediastinum. (Straight up it ran 3.4 cm directly
    // behind the ascending aorta: hidden behind it in every anterior view, and cut
    // beyond the root by a basally tipped PLAX plane.) svc.a -> svc.b is the lower
    // segment, svc.b -> svc.c the upper one. It abuts the aorta without indenting
    // it: slide the orifice back along the septum until its first 3 cm clear the
    // aortic wall.
    const aoA = { ao: buildAorta(A0, path) };
    const sDir = unit(add(mul(BS, 4.5), mul(BP, 0.3)));
    const course = (q) => {
      const b = mad(q, sDir, SVC_LOW), up = SVC_H - dot(sub(b, q), BS);
      const c = mad(mad(b, BS, up), BP, up * 0.3 / 4.5);         // (the lower segment's slight backward run)
      return { b, c: mad(c, BODY_AX.R, dot(sub(AO_ASC_TOP, c), BODY_AX.R) + SVC_SIDE) };
    };
    const gap = (q) => {
      const { b, c } = course(q), u = unit(sub(c, b));
      let g = 1e9;
      for (let t = 0; t <= 3.0; t += 0.25) {
        const p = t <= SVC_LOW ? mad(q, sDir, t) : mad(b, u, t - SVC_LOW);
        g = Math.min(g, dAOroot(p[0], p[1], p[2], aoA) - aoA.ao.wall - CAVA.svcR - CAVA.aoGap);
      }
      return g;
    };
    for (let it = 0; it < 40 && gap(sa) < 0; it++) sa = mad(sa, SEPT_V, 0.05);
    // the junctions follow only the roof's share of the tricuspid excursion, and
    // only along the caval axis (they slide, they do not swing out of line)
    const su = unit(sub(BS, mul(IAS_N, dot(BS, IAS_N))));
    const tether = mul(su, -ROOF_FOLLOW * tvDrop * su[1]);
    sa = add(sa, tether);
    return {
      svc: { a: sa, ...course(sa), r: CAVA.svcR },     // d 1.6
      // sniff: the IVC halves in calibre with normal RA pressure; plethoric with
      // raised RA pressure it barely collapses (< 50 %)
      ivc: { a: add(ia, tether), b: mad(add(ia, tether), unit(mad(BODY_AX.I, SEPT_V, CAVA.ivcTilt)), 11.0),
        // r is the calibre now (it breathes); rMax the expiratory one that is reported
        r: ivcR * (1 - ivcS.collapse * ivcBreath(path)), rMax: ivcR,
        collapse: ivcS.collapse },
    };
  })();
  // The band's free-wall end rides on the shortening free wall: it moves in with
  // the short-axis shortening (rvS) and toward the apex with the free wall's
  // longitudinal shortening, by MOD_FW_K of TAPSE (less than the annulus, which
  // descends by the full TAPSE), so it stays at about half the annulus-to-apex
  // height and the band keeps crossing the apical third from the septum to the
  // free wall at every phase. (Moving it toward the BASE in systole laid the band
  // along the free wall at end-systole and split the RV into two channels.)
  // Both ends are seated on the four-chamber IMAGE plane at their live x/y, where
  // the A4C view holds it at this instant (its apical end in front of the apex, and
  // its tracking of the apical window and the root): on the anatomical plane the
  // band lay 0.2-0.3 cm behind the image at end-diastole, a thin trace that broke
  // up - leaving the anterior papillary muscle's section free - in the cases whose
  // window or root sits elsewhere (pulmonary hypertension, tamponade).
  const modDz = a4cViewDz(apexY - LVP.apexY, Alive[1] - A0[1]);
  const modX = rvB.c[0] + (MOD_FW[0] - rvB.c[0]) * rvS, modY = MOD_FW[1] - tapse * MOD_FW_K;
  const modFW = [modX, modY, onA4Cview(modX, modY) + modDz];
  const modSep = [MOD_SEPT[0], axialMap(MOD_SEPT[1]), onA4Cview(MOD_SEPT[0], axialMap(MOD_SEPT[1])) + modDz];
  // anterior papillary muscle: through the band APM_BAND cm from its septal end,
  // toward the point under the anterior leaflet (its root is seated on the wall below)
  const apmJ = lerp3(modSep, modFW, APM_BAND / Math.hypot(modFW[0] - modSep[0], modFW[1] - modSep[1], modFW[2] - modSep[2]));
  const apmTip = lerp3(apmJ, [APM_AIM[0], APM_AIM[1] - tapse * 0.6, APM_AIM[2]], APM_TIP);
  const params = {
    k, kick, contract, phase,
    lv: lvLive,
    rv, inflow, rvot, rvotR, rvWall: CFG.rvWall * mix(1, 1.8, rvw) * (1 + kR * 0.45), rvCarve: 0.28,
    la: { ...la, aa: laaSegs(la) }, laScale,
    pv: buildPV(la),
    // sinus venarum: the smooth venous back of the RA between the caval orifices,
    // reaching forward to the septum below the SVC (CAVA.sv*)
    ra: { ...ra, aa: raaSegs(ra, cav.svc), sv: { a: mad(mad(lerp3(cav.svc.a, cav.ivc.a, CAVA.svT[0]), IAS_N, CAVA.svBulge), SEPT_V, -CAVA.svFwd), b: mad(lerp3(cav.svc.a, cav.ivc.a, CAVA.svT[1]), IAS_N, CAVA.svBulge), r: CAVA.svR },
      svcFlare: { a: mad(cav.svc.a, unit(sub(cav.svc.b, cav.svc.a)), CAVA.flareUp), b: mad(cav.svc.a, unit(sub(Tlive, cav.svc.a)), CAVA.flareLen) } },
    crista: null,                          // (seated on the live RA wall below)
    eustachianRim: null,                   // (seated on the live RA wall below)
    // SVC: enters the POSTERO-superior RA roof, beside (not in line with) the
    // RA long axis, and runs cranially behind the ascending aorta
    // the venae cavae enter the RA's superior and posterior-inferior poles, in
    // line with each other (the ME bicaval axis); the IVC orifice lies ~3 cm
    // from the tricuspid annulus, across the cavotricuspid isthmus
    svc: cav.svc, ivc: cav.ivc, bcv: buildBCV(cav.svc),
    ias: { p: IAS_P, n: IAS_N, tLimbus: IAS.tLimbus, tFossa: iasT, rFossa: IAS.rFossa, fc: IAS.fossaC, hc: path.asd ? IAS.asdC : null, hr: IAS.asdR, hrb: IAS.asdRb, hu: IAS.asdU, hb: IAS.asdB,
      lf: laSeptFrame(cav) },
    cs: buildCS(Mbase, add(RA_FLOOR0, [0, -tvDrop, 0])),
    // aortic root: three sinuses of Valsalva around the valve, sino-tubular
    // junction, ascending aorta, arch and descending thoracic aorta (one vessel).
    ao: aoLive,
    // epicardial coronary arteries in their grooves (LM, LAD, LCx, RCA, PDA)
    cor: null,                             // (built below, against the assembled chambers)
    pa: {
      pv: PVlive,
      main: { a: mad(PVlive, U_PA, -0.1), b: PA_BIF, r1: 1.1 * (1 + mix(0, 0.35, rvw)), r2: 1.05 * (1 + mix(0, 0.35, rvw)) },
      branch: [[RPA_O, RPA_M, 0.8], [RPA_M, RPA_E, 0.78], [PA_BIF, LPA_K, 0.68], [LPA_K, LPA_E, 0.66]],
      wall: 0.16,
    },
    valves: {
      mitral: { c: Mlive }, aortic: { c: Alive }, tricuspid: { c: Tlive, n: tvN, lat: tvLat }, pulmonic: { c: PVlive },
    },
    pap: [
      { a: alpm.a, b: alpm.b, r: 0.5, rb: (PAP.alpm.rb ?? PAP.rb) * papBase, rt: PAP.alpm.rt * papThick, drop: alpm.drop, filTop: PAP.alpm.filTop + papSys, web: webOf(PAP.alpm, alpm) },
      { a: pmpm.a, b: pmpm.b, r: 0.5, rb: PAP.rb * papBase, rt: PAP.pmpm.rt * papThick, root: pmRoot, drop: pmpm.drop, filTop: PAP.pmpm.filTop + papSys, web: webOf(PAP.pmpm, pmpm) },
    ],
    // moderator band: crosses the lower third of the RV from the septum to the
    // base of the anterior papillary muscle on the free wall.
    // It lies in the four-chamber plane (the A4C / subcostal landmark for the
    // morphological RV and a classic pseudo-mass), so z is taken on that plane.
    mod: { a: modSep, b: modFW, r: 0.3 },
    // RV anterior papillary muscle: from the anterior wall (a, set by
    // seatRvPapillary) through the moderator band (j) toward the tricuspid, whose
    // anterior-leaflet chordae it anchors (b). r / rt: radius at the root and tip.
    rvPap: { a: apmJ, j: apmJ, b: apmTip, r: APM_R[0], rt: APM_R[1] },
    axial: { apexY, lsy: lsy * lvLong },
    trab: !path.noTrab,
  };
  // (the middle band of the Eustachian flap: the valve's landmark for the plane checks)
  params.eustachianRim = buildEustachianRim(params);
  params.eustachian = params.eustachianRim[EUST_RIM.n >> 1];
  params.crista = buildCrista(params);
  seatRidge(params);
  seatRvPapillary(params);
  params.cor = buildCoronaries(lvLive, aoLive, Tlive, tvN, params);
  return params;
}
// Seats the moderator band and the RV papillary muscles on the live walls, so
// that no standard plane cuts one of them as a section floating in the cavity
// (review 13 repair: with a shifted septum or a dilated RV the band's ends stood
// 0.3-0.9 cm clear of the walls, and the anterior muscle's root was a free column).
// The band: each end runs on along the band's own line, in the four-chamber image
// plane, until it is MOD_BURY cm inside the wall. The anterior muscle's root runs
// back from the band along the muscle's own axis to the anterior wall, 0.15 cm
// into it (1.9 cm at end-diastole, 0.8 cm at end-systole, when the apical cavity
// below the band is nearly obliterated); a muscular web (rvWeb, drawn by dMod)
// fills the angle between that root and the band's septal part out to the wall:
// the body of the septomarginal trabeculation, from which the band and the muscle
// arise. The posterior muscle lies on the diaphragmatic wall and leans toward the
// posteroseptal commissure; its tip's axis stays within PPM_PROUD cm of the wall.
const MOD_BURY = 0.1, PPM_PROUD = 0.2, PPM_FILLET = 0.25;
function seatRvPapillary(A) {
  const m = A.mod;
  const seat = (e, o) => {
    if (dRVlumen(e[0], e[1], e[2], A) >= MOD_BURY) return e;
    const u = unit(sub(e, o)), at = (t) => dRVlumen(e[0] + u[0] * t, e[1] + u[1] * t, e[2] + u[2] * t, A);
    let t0 = 0, t1 = 0.1;
    for (; t1 < 3.5 && at(t1) < MOD_BURY; t1 += 0.1) t0 = t1;
    for (let k = 0; k < 6; k++) { const t = 0.5 * (t0 + t1); if (at(t) < MOD_BURY) t0 = t; else t1 = t; }
    return add(e, mul(u, t1));
  };
  const ma = seat(m.a, m.b), mb = seat(m.b, m.a);
  m.a = ma; m.b = mb;
  const p = A.rvPap, u = unit(sub(p.j, p.b));
  let s = 0.3;
  for (; s < 3.2; s += 0.08) if (dRVlumen(p.j[0] + u[0] * s, p.j[1] + u[1] * s, p.j[2] + u[2] * s, A) > 0.15) break;
  p.a = add(p.j, mul(u, s));
  {
    const ws = sub(m.a, p.j), wr = sub(p.a, p.j), ls = Math.hypot(ws[0], ws[1], ws[2]), lr = Math.hypot(wr[0], wr[1], wr[2]);
    const es = mul(ws, 1 / ls), er = mul(wr, 1 / lr), c = dot(es, er);
    A.rvWeb = { j: p.j, s: es, r: er, n: unit(cross(es, er)), c, k: 1 / (1 - c * c), sin: Math.sqrt(1 - c * c), lim: Math.max(ls, lr) + 0.25 };
  }
  const rv = A.rv, T = A.valves.tricuspid;
  const nIn = unit([-PPM_E[0] / rv.r[0], -PPM_E[1] / rv.r[1], -PPM_E[2] / rv.r[2]]);          // inward wall normal
  let b0 = [rv.c[0] + 0.75 * rv.r[0] * PPM_E[0], rv.c[1] + 0.75 * rv.r[1] * PPM_E[1], rv.c[2] + 0.75 * rv.r[2] * PPM_E[2]];
  for (let k = 0; k < 40 && dRVlumen(b0[0], b0[1], b0[2], A) < 0.15; k++) b0 = add(b0, mul(nIn, -0.06));
  // posteroseptal commissure: the annular point on the diaphragmatic (-z) side
  const com = add(T.c, mul(unit([T.n[0] * T.n[2], T.n[1] * T.n[2], T.n[2] * T.n[2] - 1]), TV_R));
  const ax = unit(add(mul(nIn, 1 - PPM_LEAN), mul(unit(sub(com, b0)), PPM_LEAN)));
  // (in a dilated RV the commissure lies further in: the tip is brought back to the
  // wall, so the muscle stays a ridge on it rather than a post in the cavity)
  let tip = add(b0, mul(ax, PPM_LEN + 0.15));
  for (let k = 0; k < 4; k++) {
    const d = dRVlumen(tip[0], tip[1], tip[2], A);
    if (d >= -PPM_PROUD) break;
    const e = 0.03, g = [dRVlumen(tip[0] + e, tip[1], tip[2], A) - dRVlumen(tip[0] - e, tip[1], tip[2], A),
      dRVlumen(tip[0], tip[1] + e, tip[2], A) - dRVlumen(tip[0], tip[1] - e, tip[2], A),
      dRVlumen(tip[0], tip[1], tip[2] + e, A) - dRVlumen(tip[0], tip[1], tip[2] - e, A)];
    const gl = Math.hypot(g[0], g[1], g[2]);
    if (gl < 1e-6) break;
    tip = add(tip, mul(g, (-PPM_PROUD - d) / gl));
  }
  A.rvPapP = { a: b0, b: tip, r: PPM_R[0], rt: PPM_R[1] };
}

// Left atrial appendage: an oval ostium on the anterolateral LA opening into a
// neck, then a tubular, finger-like body (one dominant lobe, its wall ridged by
// pectinate muscles) in the left AV groove over the circumflex. The neck is why
// it is THE site of thrombus in atrial fibrillation.
function laaSegs(la) {
  // ostium on the ANTEROLATERAL LA wall, ~1-1.5 cm in front of the LSPV across
  // the warfarin ridge. Ostium ~1.6 cm, depth ~3.8 cm (normal adult 1.5-2.5 cm,
  // 2.5-4.5 cm). (The ME LAA and ME two-chamber planes are aimed at this ostium
  // and at the lumen beyond it, so it stays where those views were tuned: its
  // centre lies 0.1 cm from the apical two-chamber plane at end-diastole and is
  // carried 0.4 cm across it by the filling LA wall at end-systole.)
  const u = unit(add(add(mul(la.e1, 0.55), mul(la.e2, 0.75)), mul(la.a, -0.45)));
  const w = laWall(la, laIn(la), u);
  // The neck leaves the LA body square to its anterior wall, so the appendage
  // stands off the body (its own wall between them); the body and the hooked,
  // tapering tip then turn forward and down along the left AV groove, under the LV
  // base and 0.3 cm or more clear of the pulmonary trunk: a trabeculated pouch
  // ~4 cm long at the screen-right of the LA, beside the anterior mitral annulus,
  // in the TTE A2C and the ME2C.
  const o = mad(w, u, -0.1);
  // Review 13 (ANA-4): a narrow junction (r 0.62 at 0.75 cm from the ostium,
  // which itself keeps its 1.6 cm mouth), a broader trabeculated body (r ~0.9 over
  // 1.4 cm) and a hooked tip bending LAA_HOOK deg down (toward the apex) and
  // forward along the AV groove, tapering to r LAA_TIP over its last ~0.7 cm.
  const d0 = [0.3445, 0, 0.9388], d1 = [0.3424, -0.6971, 0.63];
  const q1 = mad(o, d0, 0.75), q2 = mad(o, d0, 1.3), q3 = mad(q2, d1, 1.4);
  const hv = add([0, -1, 0], BODY_AX.A), hp = unit(mad(hv, d1, -dot(hv, d1)));
  const bend = (a) => unit(add(mul(d1, Math.cos(a * Math.PI / 180)), mul(hp, Math.sin(a * Math.PI / 180))));
  const q4 = mad(q3, bend(LAA_HOOK * 0.5), 0.6), q5 = mad(q4, bend(LAA_HOOK), 0.7);
  return [
    { a: o, b: q1, r1: 0.8, r2: 0.55, w },
    { a: q1, b: q2, r1: 0.55, r2: 0.85 },
    { a: q2, b: q3, r1: 0.85, r2: 0.7 },
    { a: q3, b: q4, r1: 0.7, r2: 0.42 },
    { a: q4, b: q5, r1: 0.42, r2: LAA_TIP },
  ];
}
const LAA_HOOK = 50, LAA_TIP = 0.08;                // deg, cm
// Right atrial appendage: BROAD-BASED and triangular, wide-mouthed — the key
// discriminator from the narrow-necked LAA — lying anterior over the aortic root.
// (RAA2: the second lobe's base `down` cm below the SVC orifice along the SVC
// axis, aimed forward with `right` share to the patient's right, `len` long,
// radii r1 -> r2)
const RAA2 = { down: 0.0, right: 0.9, len: 2.2, r1: 0.9, r2: 0.4 };
function raaSegs(ra, svc) {
  const o = add(ra.c, add(mul(ra.e2, ra.r2 * 0.6), mul(ra.a, ra.rl * 0.35)));
  // (it lies to the RIGHT of the aortic root, its tip over the right AV groove)
  const segs = [{ a: o, b: add(o, [-0.95, -0.3, 1.3]), r1: 0.95, r2: 0.36 }];
  // a second, broad-based lobe leaves the anterolateral RA wall at the SVC
  // junction, in front of the crista, and runs forward and to the right, lateral
  // to the ascending aorta: the triangular pouch anterior to the SVC orifice in
  // the ME bicaval view
  if (svc) {
    const up = unit(sub(svc.b, svc.a));
    const base = mad(svc.a, up, -RAA2.down);
    segs.push({ a: base, b: mad(base, unit(add(BODY_AX.A, mul(BODY_AX.R, RAA2.right))), RAA2.len), r1: RAA2.r1, r2: RAA2.r2 });
  }
  return segs;
}

// Pulmonary veins draining into the posterior LA, left and right, superior and
// inferior, one at each of the four corners of its posterior wall: the left and
// right ostia ~3.5-4.5 cm apart with smooth wall between them, the superior and
// inferior ostia on each side ~1.5-2 cm apart across a carina. Each ostium is
// found on the live (drawn) atrial wall along a body direction `u` from the
// chamber's middle, so it stays seated on the wall at every phase; the vein then
// runs out toward its lung hilum (`d`). The right veins enter just behind the
// interatrial groove — the right superior vein is the one an A4C shows for
// pulmonary-vein Doppler. Ostial calibre ~1.0-1.2 cm.
const pvDir = (l, p, s) => unit(add(add(mul(BL, l), mul(BP, p)), mul(BS, s)));
const PV_DEF = [
  { name: 'LSPV', u: pvDir(0.85, 0.55, 0.55), d: pvDir(0.85, 0.25, 0.7), r: 0.58, len: 2.2 },
  { name: 'LIPV', u: pvDir(0.85, 0.6, -0.45), d: pvDir(0.9, 0.4, 0.15), r: 0.52, len: 2.1 },
  { name: 'RSPV', u: pvDir(-0.9, 0.6, 0.55), d: pvDir(-1, 0.1, 0.45), r: 0.6, len: 2.2 },
  { name: 'RIPV', u: pvDir(-0.85, 0.7, -0.45), d: pvDir(-0.9, 0.3, -0.45), r: 0.55, len: 2.1 },
];
// the drawn atrial wall along a ray: bisection on the atrium SDF (with its
// septal stretch, free-wall and roof compression), from an interior point
function laWall(la, o, u) {
  let lo = 0, hi = 6;
  for (let i = 0; i < 22; i++) {
    const m = 0.5 * (lo + hi), q = mad(o, u, m);
    if (sdAtrium(q[0], q[1], q[2], la, 0) < 0) lo = m; else hi = m;
  }
  return mad(o, u, lo);
}
// the ellipsoid centre carried through the septal stretch, the free-wall
// compression about the septal plane and the roof descent: a point inside the
// DRAWN chamber at every phase (la.c itself lies above a descended roof)
function laIn(la) {
  let o = la.sw > 0 ? mad(la.c, la.sn, la.sw / 2) : la.c;
  if (la.sn && la.f < 0.999) {
    const sOwn = -dot(sub(o, IAS_P), la.sn);
    if (sOwn > 0) o = mad(o, la.sn, sOwn * (1 - la.f));
  }
  if (la.g < 0.999) {
    const h = dot(sub(o, la.fl), la.a);
    if (h > 0) o = mad(o, la.a, -h * (1 - la.g));
  }
  return o;
}
// middle of the drawn chamber: midpoint of its extent along the three body axes
function laMid(la) {
  let o = laIn(la);
  for (const ax of [BL, BP, BS]) {
    const p = laWall(la, o, ax), q = laWall(la, o, mul(ax, -1));
    o = lerp3(p, q, 0.5);
  }
  return o;
}
function buildPV(la) {
  const o = laMid(la);
  const veins = PV_DEF.map((v) => {
    const w = laWall(la, o, v.u);
    const a = mad(w, v.u, -0.3);                               // mouth opens into the lumen
    const b = mad(mad(w, v.u, 0.3), v.d, v.len);
    const ax = unit(sub(a, b));                               // inflow axis (vein -> atrium)
    return { name: v.name, r: v.r, a, b, ax, w };
  });
  // the muscular ridge between the LSPV ostium and the LAA ostium — the
  // "warfarin" (coumadin) ridge, a normal structure regularly mistaken for a mass
  // It runs ALONG the lateral wall between the two ostia, so its ends are taken
  // on the atrial surface (directions interpolated between the ostia) rather
  // than on the straight chord, which would cross the cavity.
  const aa = laaSegs(la);
  const uL = unit(sub(veins[0].w, o)), uA = unit(sub(aa[0].w, o));
  const ridge = { a: laWall(la, o, unit(lerp3(uL, uA, 0.45))), b: laWall(la, o, unit(lerp3(uL, uA, 0.6))), r: 0.18 };
  // The ridge is an infolding of the lateral wall, so it is carved out of the
  // lumen (dRidge) rather than drawn as a free body: a thin blade rising from the
  // crotch where the LAA and LSPV lumens part, RIDGE.len long, to a bulbous tip
  // ("Q-tip", RIDGE.rb) at about the level of the atrial wall, running RIDGE.run
  // along the wall between the ostia (seatRidge). In any plane that holds both
  // ostia (ME LAA, ME2C) it is a stalk with a knob, continuous with the wall.
  const root = laWall(la, o, unit(lerp3(uL, uA, 0.5)));
  const n = unit(sub(o, root));
  const e = unit(sub(sub(aa[0].w, veins[0].w), mul(n, dot(sub(aa[0].w, veins[0].w), n))));
  ridge.root = root; ridge.n = n; ridge.e = e; ridge.t = unit(cross(n, e));
  return { veins, ridge, mid: o };
}

// Crista terminalis: the C-shaped muscular ridge from the SVC orifice around the
// lateral RA wall to the IVC, dividing the smooth sinus venarum from the
// trabeculated pectinate atrium — a classic pseudo-mass on echo. Waypoints are
// unit directions in the RA frame (a = long axis, e1 lateral, e2 anterior). Each
// is seated on the live lumen surface (cavae, sinus venarum and septal stretch
// included), so the ridge is attached to the wall at every phase and stands
// CRISTA.proud into the cavity; never a free intracavitary bar.
const CRISTA_U = [[0.15, 0.95, 0.1], [-0.55, 0.6, 0.15], [-0.85, 0.0, 0.1], [-0.6, -0.6, 0.05], [0.0, -0.95, -0.1]];
const CRISTA = { r: 0.25, proud: 0.4, sub: 3, shell: 0.45, svc: 5, svcUp: 0.2, rSvc: 0.35, from: 1 };   // capsule radius, ridge height above the wall (cm), points per span, deepest paint; points from the SVC rim, rim height above the orifice (cm), radius there (the thick upper crista)
function raFramePoint(ra, u, f) {
  const d = add(add(mul(ra.e1, u[0] * ra.r1), mul(ra.a, u[1] * ra.rl)), mul(ra.e2, u[2] * ra.r2));
  return mad(ra.c, d, f);
}
// (how far from the RA centre the wall search runs: a dilated, full atrium —
// severe TR at its end-systolic reservoir peak — reaches beyond 4 cm)
const CRISTA_REACH = 6.0;
function buildCrista(A) {
  const ra = A.ra, c = ra.c;
  // (seated on the RA wall itself: dRAlumen without the folds, so the march never
  // stops on the Eustachian flap at the IVC mouth)
  // the wall point along the ray from the RA centre through u (bisection on the lumen)
  const wall = (u) => {
    const dir = unit(sub(raFramePoint(ra, u, 1), c));
    let lo = 0, hi = 0.1;                   // march out to the first exit, then bisect
    for (; hi < CRISTA_REACH; lo = hi, hi += 0.1) {
      const q = mad(c, dir, hi);
      if (dRAlumen(q[0], q[1], q[2], A, false) >= 0) break;
    }
    for (let i = 0; i < 12; i++) {
      const m = 0.5 * (lo + hi), q = mad(c, dir, m);
      if (dRAlumen(q[0], q[1], q[2], A, false) < 0) lo = m; else hi = m;
    }
    return mad(c, dir, lo - (CRISTA.proud - CRISTA.r));   // the capsule's inner face stands `proud` off the wall
  };
  // it begins on the lateral side of the SVC orifice, at the crest of the SVC-RA
  // junction between the SVC and the mouth of the appendage (thickest there,
  // CRISTA.rSvc), and runs down the wall to the first waypoint: CRISTA.svc points
  // seated on the wall outward from the SVC axis (extended into the RA), so the
  // ridge rides the junction, not a chord across it
  const pts = [];
  const sv = A.svc, sax = unit(sub(sv.b, sv.a));
  const seatFrom = (q) => {
    const o = mad(sv.a, sax, dot(sub(q, sv.a), sax)), dir = unit(sub(q, o));
    let lo = 0, hi = 0.1;
    for (; hi < CRISTA_REACH; lo = hi, hi += 0.1) { const r = mad(o, dir, hi); if (dRAlumen(r[0], r[1], r[2], A, false) >= 0) break; }
    for (let i = 0; i < 12; i++) { const m = 0.5 * (lo + hi), r = mad(o, dir, m); if (dRAlumen(r[0], r[1], r[2], A, false) < 0) lo = m; else hi = m; }
    return mad(o, dir, lo - (CRISTA.proud - CRISTA.r));
  };
  // (the crest lies between the SVC and the mouth of the appendage lobe at its
  // orifice: outward from the orifice along the bisector of the two axes)
  const ra2 = ra.aa[1];
  const bis = ra2 ? unit(add(sax, unit(sub(ra2.b, ra2.a)))) : unit(sub(IAS_N, mul(sax, dot(IAS_N, sax))));
  const o0 = mad(sv.a, sax, CRISTA.svcUp);
  let lo = 0, hi = 0.1;
  for (; hi < CRISTA_REACH; lo = hi, hi += 0.1) { const r = mad(o0, bis, hi); if (dRAlumen(r[0], r[1], r[2], A, false) >= 0) break; }
  for (let i = 0; i < 12; i++) { const m = 0.5 * (lo + hi), r = mad(o0, bis, m); if (dRAlumen(r[0], r[1], r[2], A, false) < 0) lo = m; else hi = m; }
  const rim = mad(o0, bis, lo - (CRISTA.proud - CRISTA.rSvc)), first = wall(CRISTA_U[CRISTA.from]);
  pts.push(rim);
  const seatC = (q) => {                    // (as wall(): on the ray from the RA centre through q)
    const dir = unit(sub(q, c));
    let lo = 0, hi = 0.1;
    for (; hi < CRISTA_REACH; lo = hi, hi += 0.1) { const r = mad(c, dir, hi); if (dRAlumen(r[0], r[1], r[2], A, false) >= 0) break; }
    for (let i = 0; i < 12; i++) { const m = 0.5 * (lo + hi), r = mad(c, dir, m); if (dRAlumen(r[0], r[1], r[2], A, false) < 0) lo = m; else hi = m; }
    return mad(c, dir, lo - (CRISTA.proud - CRISTA.r));
  };
  for (let k = 1; k < CRISTA.svc; k++) pts.push((k < CRISTA.svc / 2 ? seatFrom : seatC)(lerp3(rim, first, k / CRISTA.svc)));
  for (let i = CRISTA.from; i < CRISTA_U.length - 2; i++) {
    for (let k = 0; k < CRISTA.sub; k++) pts.push(wall(lerp3(CRISTA_U[i], CRISTA_U[i + 1], k / CRISTA.sub)));
  }
  // ...and ends on the lateral rim of the IVC orifice (not at the tricuspid
  // annulus): the last span runs down the posterolateral wall to the IVC
  const iv = A.ivc, ivAx = unit(sub(iv.b, iv.a));
  const away = unit(sub(IAS_N, mul(ivAx, dot(IAS_N, ivAx))));
  const ivRim = mad(iv.a, away, iv.r);
  const pPrev = raFramePoint(ra, CRISTA_U[CRISTA_U.length - 2], 1);
  for (let k = 0; k < CRISTA.sub; k++) pts.push(seatC(lerp3(pPrev, ivRim, k / CRISTA.sub)));
  pts.push(seatC(ivRim));
  const segs = [];
  for (let i = 0; i + 1 < pts.length; i++) segs.push({ a: pts[i], b: pts[i + 1], r: i < CRISTA.svc ? CRISTA.rSvc + (CRISTA.r - CRISTA.rSvc) * i / CRISTA.svc : CRISTA.r });
  return segs;
}
// Eustachian valve: the crescentic flap at the IVC-RA junction directed toward
// the fossa ovalis (in fetal life it streams IVC blood across the foramen ovale).
// It arises from the anterior rim of the IVC orifice (the side away from the
// septum) and stands into the RA toward the fossa ovalis: a dense fan of thin
// bands from the rim, ~0.8 cm long, merged into one ~1.5 mm flap and carved from
// the RA lumen (dRAlumen), so it is never a free bar in the cavity. (The flap
// is the one seen at the IVC-RA junction in the ME bicaval, RV inflow and subcostal
// IVC views.)
// Medially the valve does not stop at the IVC rim: its horn runs on as the
// Eustachian ridge (the sinus septum between the IVC and the coronary sinus,
// carrying the tendon of Todaro) past the CS ostium on its fossa side — the
// posterior border of the triangle of Koch — as a low fold (EUST_RIM.horn: n
// bands along the RA floor from the medial end of the crescent to a point `off`
// beyond the CS ostium centre toward the fossa, `len` tall at the crescent
// tapering to `len1`). That is the part the parasternal RV inflow view, which
// passes between the IVC and the CS ostium, cuts.
const EUST_RIM = { span: 70, n: 11, len: 0.5, r: 0.075, rBase: 0.15, into: 0.1, horn: { n: 10, off: 0.6, reach: 0.65, len: 0.3, len1: 0.15 } };
// (built on the live RA lumen once the chamber exists: each band's base is the
// RA wall found outward from the IVC axis at the orifice, so the flap is rooted
// on the wall at the IVC's anterior rim; the bands shorten toward the ends of
// the crescent, where the flap merges with the wall)
function buildEustachianRim(A) {
  const ivc = A.ivc;
  const ax = unit(sub(ivc.b, ivc.a));                       // away from the RA
  const c = mad(ivc.a, ax, -EUST_RIM.into);
  const u0 = unit(sub(IAS_N, mul(ax, dot(IAS_N, ax))));     // away from the septum
  const v0 = cross(ax, u0);
  const segs = [];
  for (let k = 0; k < EUST_RIM.n; k++) {
    const f = -1 + 2 * k / (EUST_RIM.n - 1), th = f * EUST_RIM.span * Math.PI / 180;
    const dir = add(mul(u0, Math.cos(th)), mul(v0, Math.sin(th)));
    let lo = 0, hi = 0.1;                                   // march out to the wall, then bisect
    for (; hi < 3.0; lo = hi, hi += 0.1) { const q = mad(c, dir, hi); if (dRAlumen(q[0], q[1], q[2], A) >= 0) break; }
    for (let i = 0; i < 12; i++) { const m = 0.5 * (lo + hi), q = mad(c, dir, m); if (dRAlumen(q[0], q[1], q[2], A) < 0) lo = m; else hi = m; }
    const p = mad(c, dir, hi + 0.05);                       // (its root just inside the wall)
    const len = EUST_RIM.len * Math.sqrt(Math.max(0, 1 - f * f * 0.85)) + 0.05;
    segs.push({ a: p, b: mad(p, unit(sub(IAS.fossaC, p)), len), r: EUST_RIM.r, ra: EUST_RIM.rBase });
  }
  // the medial horn along the Eustachian ridge, past the CS ostium: each band's
  // root is the fold-free RA wall on the ray from the RA centre through a point
  // on the line from the crescent's medial end to the end of the ridge
  const H = EUST_RIM.horn, p0 = segs[0].a, cs = A.cs[A.cs.length - 1].b, rc = A.ra.c;
  const end = mad(cs, unit(sub(IAS.fossaC, cs)), H.off);
  for (let k = 1; k <= H.n; k++) {
    const f = k / H.n, q = lerp3(p0, end, f * H.reach), dir = unit(sub(q, rc));
    let lo = 0, hi = 0.1;
    for (; hi < 5.0; lo = hi, hi += 0.1) { const r = mad(rc, dir, hi); if (dRAlumen(r[0], r[1], r[2], A, false) >= 0) break; }
    for (let i = 0; i < 12; i++) { const m = 0.5 * (lo + hi), r = mad(rc, dir, m); if (dRAlumen(r[0], r[1], r[2], A, false) < 0) lo = m; else hi = m; }
    const p = mad(rc, dir, hi + 0.05);
    segs.push({ a: p, b: mad(p, unit(sub(IAS.fossaC, p)), H.len + (H.len1 - H.len) * f), r: EUST_RIM.r, ra: EUST_RIM.rBase });
  }
  segs.c = c; segs.R2 = 0;
  for (const g of segs) segs.R2 = Math.max(segs.R2, (Math.hypot(...sub(g.a, c)) + EUST_RIM.len + 0.3) ** 2);
  return segs;
}

// Coronary sinus: the main cardiac vein, running in the POSTERIOR atrioventricular
// groove (between the LA and the LV posterior wall) and opening into the RA just
// above the septal tricuspid leaflet, beside the IVC. d ~0.8 cm; on PLAX it is the
// small circle at the posterior AV groove, and it DILATES with a persistent left
// SVC or raised right-sided pressure.
function buildCS(M, raFloor) {
  const pts = [];
  const R = 2.9, y0 = M[1] + 0.15;
  const angs = [-0.15, -0.75, -1.35, -1.95, -2.45];
  for (const t of angs) pts.push([M[0] + Math.cos(t) * R, y0 + 0.08 * t, M[2] + Math.sin(t) * (R - 0.2)]);
  pts.push(add(raFloor, [0.55, 0.25, -1.05]));             // ostium, low on the posterior septal RA
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) segs.push({ a: pts[i], b: pts[i + 1], r: i < 2 ? 0.34 : 0.42 });
  return segs;
}

// The aorta as one vessel: root (three sinuses of Valsalva — so the root is
// trilobed, not a tube), sino-tubular junction, ascending aorta, arch and the
// descending thoracic aorta.
const AS_POST_DIL = 0.36;                      // AS: ascending-aorta calibre gain above the STJ (~4 cm)
// The sino-tubular ridge: a ring of wall round the root axis at the STJ (a torus
// carved out of the lumen) narrows it to d ~2.5 over ~0.7 cm. That is the root's
// 'tulip' — sinuses ~15-25 % wider than the waist in the long-axis cuts (ME AV
// LAX 2.95 / 2.48 cm, PLAX 2.91 / 2.51 cm) — with the tubular aorta widening again
// just above it. A ridge rather than a narrower junction calibre (stjR 1.4 ->
// 1.25): that also narrowed the top of the sinuses, which the systolic descent of
// the root brings into the PLAX M-mode line (the root walls then lost their
// parallel motion), and the start of the tubular aorta (the AS post-stenotic
// dilatation, the SVC's slide past the aorta). inR: the lumen radius at the
// ridge; r: the ring's half-thickness; k: its blend into the wall (cm).
const STJ_RIDGE = { inR: 1.25, r: 0.4, k: 0.1 };
function buildAorta(A, path, swing = null) {
  const cuspDirs = [0, 1, 2].map((i) => {
    // RCC anterior, LCC left-posterior, NCC right-posterior. The NCC sinus bulges
    // ~20 deg toward the RCC/NCC commissure: centred on its cusp (8 o'clock in
    // PSAX-AV) it pressed into the RA over the fossa ovalis, which in this heart
    // lies at ~7.7 o'clock only ~2.1 cm from the root axis at sinus height.
    const a = (90 + i * 120 + (i === 1 ? -20 : 0)) * Math.PI / 180;
    return add(mul(E_SCR, Math.cos(a)), mul(E_ANT, Math.sin(a)));
  });
  // sinus spheres (centre sinusH above the hinge line, sinusOff out from the axis
  // toward each cusp centre) -> root d 3.3 at the cusp centres. (Larger, the
  // non-coronary sinus presses into the RA over the fossa ovalis, and the right
  // coronary sinus takes the PLAX root walls out of parallel motion.)
  const sinusH = 0.85, sinusOff = 0.62, sinusR = AO.sinusR - sinusOff;
  const dil = path.dilatedAorta ? 1.25 : 1;
  // (swing: the systolic anterior displacement of the sinuses and the STJ; the
  // annulus stays on the fibrous skeleton, so the root shears just above it)
  const stj = swing ? add(mad(A, U_AO, 2.1), swing) : mad(A, U_AO, 2.1);
  // (the sinuses are held in the root's own unswung frame: dAOroot shears the
  // point back, between SINUS_SHEAR0 and SINUS_SHEAR above the hinge plane, so the
  // hinge ring stays put and the sinuses above move with the STJ; the root cone
  // leans from the fixed annulus to the swung STJ)
  const swLen = swing ? Math.hypot(swing[0], swing[1], swing[2]) : 0;
  return {
    valve: A,
    swing: swLen > 1e-6 ? swing : null, swingLen: swLen,
    sinus: cuspDirs.map((d) => mad(mad(A, U_AO, sinusH), d, sinusOff)),
    sinusR: sinusR * dil, sinusOff, sinusH,
    root: { a: A, b: stj, r1: AO.annR, r2: AO.stjR * dil },
    // the sino-tubular ridge: a ring round the root axis at the STJ (moving with it)
    ridge: { c: stj, R: (STJ_RIDGE.inR + STJ_RIDGE.r) * dil, r: STJ_RIDGE.r * dil },
    asc: { a: stj, b: AO_ASC_TOP, r1: AO.stjR * dil, r2: AO.ascR * dil },
    // the curved ascending tube (STJ -> top), tapering from the STJ to the ascending calibre
    // (the STJ moves with the root while the top is fixed in the mediastinum: the
    // curve's points share the STJ's displacement, fading to nothing at the top)
    ascSegs: (() => {
      const n = ASC_PTS.length - 1, dS = sub(stj, AO_STJ);
      const P = ASC_PTS.map((q, k) => mad(q, dS, 1 - k / n));
      // aortic stenosis: POST-STENOTIC dilatation of the tubular ascending aorta
      // (the high-velocity jet strikes its wall) — widest just above the STJ,
      // easing back to the normal calibre where it meets the arch
      const post = (k) => {
        if (!path.aorticStenosis) return 1;
        const t = k / n;
        return 1 + AS_POST_DIL * smoothstep(0, 0.3, t) * (1 - 0.85 * smoothstep(0.55, 1, t));
      };
      const r = (k) => (AO.stjR + (AO.ascR - AO.stjR) * k / n) * dil * post(k);
      return P.slice(1).map((b, i) => ({ a: P[i], b, r1: r(i), r2: r(i + 1) }));
    })(),
    arch: ARCH_SEGS, archBranch: ARCH_BRANCH_SEGS.flat(),
    dta: { a: DTA_P, b: DTA_BOT, r: DTA_R, top: DTA_TOP, mid: DTA_MID },
    wall: 0.2,
  };
}

// ---- coronary arteries ------------------------------------------------------
// Live endocardial radius of the (axisymmetric) LV body at height y, and the
// epicardial radius including the wall — used to lay vessels on the surface.
function lvRadiusAt(y, L) {
  const s = (y - L.apexY) / L.sL;
  if (s <= 0) return 0;
  let r;
  if (s <= LVP.sEq) { const q = (s - LVP.sEq) / LVP.sEq; r = LVP.b * Math.sqrt(Math.max(0, 1 - q * q)); }
  else { const u = Math.min(1, (s - LVP.sEq) / (LVP.sTop - LVP.sEq)); r = LVP.b - (LVP.b - LVP.rTop) * Math.pow(u, 2.5); }
  return r * L.sS * lvGrow(L, s);
}
function lvEpiRadiusAt(y, L) {
  const s = (y - L.apexY) / L.sL;
  return lvRadiusAt(y, L) + L.wall * (LVP.apexWallFrac + (1 - LVP.apexWallFrac) * smoothstep(0, 3.5, s));
}
// The coronary arteries run on the epicardial surface in fat-filled grooves: the
// LEFT MAIN leaves the left-coronary sinus and passes behind the PA trunk to
// divide into the LAD (anterior interventricular groove, to the apex) and the
// CIRCUMFLEX (left AV groove, under the LAA); the RCA leaves the right-coronary
// sinus (the anterior cusp) and runs round the right AV groove to the crux, where
// the PDA descends the inferior interventricular groove. On echo the ostia are
// the landmark of the PSAX-AV view (LM at ~4 o'clock off the left cusp, RCA at
// ~10-11 o'clock off the right cusp). Calibres: LM ~4.5 mm, LAD / RCA ~3.5 mm.
export const LM_OSTIUM_DEG = 300;
const CONUS_LIFT = 2.3;                 // conus branch: distance off the RVOT axis (cm)
// Fat round an epicardial coronary, from its lumen surface (cm): the groove
// vessels (LM, LAD, LCx, RCA, PDA, conus) lie in a 4.5 mm sheath of groove fat;
// the free-wall branches (diagonals, obtuse marginals) are subepicardial, under
// the visceral layer, in a thin one (review 13, TTE-10: with the groove sheath
// and a 2.4 mm lift each made an 11-12 mm round pad that the parietal line ringed).
const COR_SHEATH = 0.45, COR_SHEATH_FREE = 0.12;
const COR_ENV_K = 0.3;                  // smooth union of the epicardium and the sheaths under the parietal layer (cm)
// Deepest a centre may lie under the whole-heart myocardial surface (myoDist)
// after the chamber-clearance push: groove vessels / free-wall branches (cm)
const COR_CLR_GROOVE = -0.02, COR_CLR_FREE = -0.09, COR_HI_FREE = -0.05;   // (free-wall: centre held in [-0.09, -0.05])
const COR_LIFT_FREE = -0.03;           // free-wall branch centre off the LV epicardium (cm)
// groove vessels (LCx, PDA) off the LV epicardium: low, so the 4.5 mm groove-fat
// sheath does not stand proud of the heart (they were lifted 2.4-2.8 mm)
const COR_LIFT_GROOVE = 0.08;
// proximal RCA: forward (E_ANT) share of its first leg, and the length kept on
// that course from the ostium (cm). (Steered more anterior, it ran into the RVOT
// lumen: the infundibulum lies directly in front of the right sinus here.)
const COR_RCA_ANT = 0.15, COR_PROX = 1.0;
function buildCoronaries(L, ao, T, tvN, A = null) {
  const segs = [];
  // Each vessel is a Catmull-Rom curve through its control points, subdivided so
  // it follows the curved grooves smoothly instead of cutting chords across them.
  const SUB = 3;
  const cr = (p0, p1, p2, p3, t) => {
    const t2 = t * t, t3 = t2 * t;
    return [0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t +
      (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3));
  };
  // Chamber clearance (review 13, ANA-5): the control points are placed off the
  // LV or the tricuspid annulus, which knows nothing of the RV, the atria or the
  // appendage, and the classifier lets chamber blood win, so a vessel that dipped
  // into a lumen vanished from the 2D image. Every curve point is therefore pushed
  // out along the gradient of the whole-heart myocardial field (myoDist: the four
  // chambers' walls, the appendages, veins and CS) until its centre is no deeper
  // than `clr` under that surface. Groove vessels ride in their groove fat
  // (clr -0.02); the free-wall branches lie just under the visceral layer.
  const COR_STEP = 0.25, COR_ITER = 12, H = 0.02, COR_MAXSEG = 0.5, COR_ROUNDS = 2;
  // (the aortic root and the pulmonary trunk are in the field too: without them a
  // point pushed out of the infundibular wall went into the root's lumen)
  const av = A.ao.valve, pv = A.pa.pv;
  const field = (x, y, z) => {
    let f = myoDist(x, y, z, A);
    // (bounded: both are costly and matter only near the root and the trunk)
    if ((x - av[0]) ** 2 + (y - av[1]) ** 2 + (z - av[2]) ** 2 < 9) f = Math.min(f, dAOroot(x, y, z, A) - A.ao.wall);
    if ((x - pv[0]) ** 2 + (y - pv[1]) ** 2 + (z - pv[2]) ** 2 < 9) f = Math.min(f, dPAlumen(x, y, z, A) - A.pa.wall);
    return f;
  };
  const lift = (q, clr, bias, hi = Infinity) => {
    for (let it = 0; it < COR_ITER; it++) {
      const m0 = field(q[0], q[1], q[2]);
      if (m0 >= clr && m0 <= hi) break;
      const sg = m0 < clr ? 1 : -1;
      const g = [field(q[0] + H, q[1], q[2]) - m0, field(q[0], q[1] + H, q[2]) - m0, field(q[0], q[1], q[2] + H) - m0];
      if (bias) { const gn = Math.hypot(g[0], g[1], g[2]) || 1; for (let k = 0; k < 3; k++) g[k] += bias[k] * gn; }
      const gl = Math.hypot(g[0], g[1], g[2]) || 1;
      const st = sg * Math.min(COR_STEP, sg > 0 ? clr - m0 + 0.01 : m0 - hi + 0.01);
      q = [q[0] + g[0] / gl * st, q[1] + g[1] / gl * st, q[2] + g[2] / gl * st];
    }
    return q;
  };
  const chain = (ctl, r0, r1, name, o = {}) => {
    let pts = [ctl[0]];
    for (let i = 0; i < ctl.length - 1; i++) {
      const p0 = ctl[Math.max(0, i - 1)], p3 = ctl[Math.min(ctl.length - 1, i + 2)];
      for (let j = 1; j <= SUB; j++) pts.push(cr(p0, ctl[i], ctl[i + 1], p3, j / SUB));
    }
    if (A) {
      // (long chords are split so that no segment can cut a corner through a
      // chamber between two cleared points; split, push and smooth twice, since
      // neighbouring points pushed across a ridge can part)
      const split = (P) => {
        const out = [P[0]];
        for (let i = 1; i < P.length; i++) {
          const a = P[i - 1], b = P[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / COR_MAXSEG);
          for (let j = 1; j <= n; j++) out.push(j === n ? b : [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * j / n));
        }
        return out;
      };
      const k0 = o.fixed ?? 0, clr = o.clr ?? COR_CLR_GROOVE;
      for (let round = 0; round < COR_ROUNDS; round++) {
        pts = split(pts);
        const near = (p) => o.keep && Math.hypot(p[0] - o.keep[0], p[1] - o.keep[1], p[2] - o.keep[2]) < o.keepR;
        for (let i = k0; i < pts.length; i++) if (!near(pts[i])) pts[i] = lift(pts[i], clr, o.bias, o.hi);
        const P = pts;
        pts = P.map((p, i) => (i < Math.max(1, k0) || i === P.length - 1 || near(p)) ? p : lift(p.map((v, k) => 0.25 * P[i - 1][k] + 0.5 * v + 0.25 * P[i + 1][k]), clr, o.bias, o.hi));
      }
      // a chord between two cleared points can still dip under a crease of the
      // surface (the LV base under the AV groove): the deepest of its quarter points,
      // if deeper than 0.1 cm (or 0.02 under clr), is lifted and inserted (twice at
      // most per chord)
      for (let pass = 0; pass < 2; pass++) {
        const out = [pts[0]];
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i];
          let mp = null, mf = Math.min(clr - 0.02, -0.1);
          for (const t of [0.25, 0.5, 0.75]) {
            const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
            if (i <= k0 || (o.keep && Math.hypot(q[0] - o.keep[0], q[1] - o.keep[1], q[2] - o.keep[2]) < o.keepR)) continue;
            const f = field(q[0], q[1], q[2]);
            if (f < mf) { mf = f; mp = q; }
          }
          if (mp) out.push(lift(mp, clr, o.bias, o.hi));
          out.push(b);
        }
        pts = out;
      }
    }
    const sh = o.sheath ?? COR_SHEATH;
    for (let i = 0; i < pts.length - 1; i++) {
      const f0 = i / (pts.length - 1), f1 = (i + 1) / (pts.length - 1);
      const a = pts[i], b = pts[i + 1], ra = r0 + (r1 - r0) * f0, rb = r0 + (r1 - r0) * f1;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      const sa = Array.isArray(sh) ? sh[0] + (sh[1] - sh[0]) * (f0 + f1) / 2 : sh;
      const prox = !!o.keep && Math.hypot(a[0] - o.keep[0], a[1] - o.keep[1], a[2] - o.keep[2]) < o.keepR;
      segs.push({ a, b, r1: ra, r2: rb, m, R: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2 + Math.max(ra, rb), name, sh: sa, prox });
    }
  };
  const onLV = (angDeg, y, lift) => {
    const a = angDeg * Math.PI / 180, r = lvEpiRadiusAt(y, L) + lift;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };
  const axis = mad(ao.valve, U_AO, ao.sinusH);
  const dirAt = (deg) => { const a = deg * Math.PI / 180; return add(mul(E_SCR, Math.cos(a)), mul(E_ANT, Math.sin(a))); };
  // left main from the left-coronary sinus (centred on 330 deg in the PSAX-AV
  // frame). The ostium lies in the posterior half of the sinus, 300 deg, so the
  // left main is cut at ~4 o'clock off the root in the PSAX-AV plane (review 12:
  // at 330 deg it read 3.2 o'clock, and 0.15 cm clear of the sinus wall)
  const lmO = mad(axis, dirAt(LM_OSTIUM_DEG), ao.sinusOff + ao.sinusR - 0.12);
  const bif = mad(lmO, unit(add(add(mul(E_SCR, 0.75), mul(E_ANT, 0.45)), mul(U_AO, -0.25))), 1.1);
  chain([lmO, bif], 0.23, 0.22, 'LM', { fixed: 1 });
  const yb = L.base;
  // LAD: anterior interventricular groove (RV anterior insertion, ~75 deg) to the apex
  const lad = [bif, onLV(72, yb - 0.9, 0.25)];
  for (const f of [0.22, 0.45, 0.68, 0.86]) lad.push(onLV(74 + 8 * f, yb + (L.apexY - yb) * f, 0.24));
  lad.push(onLV(88, L.apexY + 0.5, 0.2));
  chain(lad, 0.2, 0.11, 'LAD', { sheath: [COR_SHEATH, COR_SHEATH_FREE] });
  // first-order branches a commercial trainer shows: two diagonals off the LAD over
  // the anterolateral wall, two obtuse marginals off the circumflex down the lateral
  // wall, and the conus branch off the proximal RCA over the RVOT
  const lf = (f) => yb + (L.apexY - yb) * f;
  const FW = { sheath: COR_SHEATH_FREE, clr: COR_CLR_FREE, hi: COR_HI_FREE }, fl = COR_LIFT_FREE;
  chain([lad[2], onLV(58, lf(0.36), fl), onLV(38, lf(0.52), fl), onLV(28, lf(0.66), fl)], 0.13, 0.09, 'D1', FW);
  chain([lad[3], onLV(62, lf(0.6), fl), onLV(46, lf(0.76), fl)], 0.12, 0.08, 'D2', FW);
  // circumflex: left AV groove, lateral then posterolateral
  const cx = [bif];
  for (const ang of [50, 25, 0, -25, -50]) cx.push(onLV(ang, yb - 0.25, COR_LIFT_GROOVE));
  // (it passes BENEATH the appendage, toward the AV groove: the push out of the
  // LAA wall is biased caudally, whatever the appendage's shape)
  chain(cx, 0.18, 0.12, 'LCx', { bias: [0, -0.8, 0], sheath: [COR_SHEATH, 0.3] });
  chain([cx[2], onLV(18, lf(0.22), fl), onLV(12, lf(0.42), fl), onLV(8, lf(0.6), fl)], 0.13, 0.09, 'OM1', FW);
  chain([cx[4], onLV(-32, lf(0.22), fl), onLV(-38, lf(0.42), fl), onLV(-42, lf(0.56), fl)], 0.12, 0.08, 'OM2', FW);
  // RCA from the right-coronary sinus (anterior, 90 deg: ~12 o'clock in PSAX-AV
  // with the root frame on the body axes), round the right AV groove
  const rcaO = mad(axis, dirAt(90), ao.sinusOff + ao.sinusR - 0.12);
  const ea = unit(sub([0, 0, 1], mul(tvN, dot([0, 0, 1], tvN))));          // anterior, in the TV plane
  const el = unit(sub([-1, 0, 0], mul(tvN, dot([-1, 0, 0], tvN))));        // lateral (right)
  const rg = TV_R + 0.75;
  const groove = (deg) => { const a = deg * Math.PI / 180; return mad(mad(mad(T, ea, Math.cos(a) * rg), el, Math.sin(a) * rg), tvN, 0.2); };
  // (review 13: the first centimetre leaves the right sinus forward, in the
  // PSAX-AV plane, through the fat between the root and the infundibulum: it is
  // kept on that course, not pushed, and the classifier gives it its fat corridor
  // through the infundibular wall field that abuts the sinus, COR_PROX)
  const rca = [rcaO, mad(rcaO, unit(add(mul(E_ANT, COR_RCA_ANT), mul(E_SCR, -Math.sqrt(1 - COR_RCA_ANT * COR_RCA_ANT)))), 1.0), groove(15), groove(60), groove(105), groove(150)];
  const crux = onLV(-128, yb - 0.9, 0.3);
  rca.push(crux);
  chain(rca, 0.19, 0.15, 'RCA', { fixed: 1, keep: rcaO, keepR: COR_PROX });
  // conus: up and leftward over the RV infundibulum, toward the pulmonary valve
  const cn0 = mad(rcaO, unit(sub(rca[1], rcaO)), 0.35);
  // (each point lifted off the RVOT axis onto its epicardial surface)
  const toPV = unit(sub(PV0, cn0));
  const ra = RVOT_PTS[1], rb = RVOT_PTS[2], rab = sub(rb, ra), rl2 = dot(rab, rab);
  const onRvot = (q) => {
    const t = Math.max(0, Math.min(1, dot(sub(q, ra), rab) / rl2)), c = mad(ra, rab, t);
    return mad(c, unit(sub(q, c)), CONUS_LIFT);
  };
  chain([cn0, onRvot(mad(cn0, toPV, 0.8)), onRvot(mad(cn0, toPV, 1.6))], 0.11, 0.08, 'conus');
  // PDA down the inferior interventricular groove
  const pda = [crux];
  for (const f of [0.25, 0.5, 0.7]) pda.push(onLV(-126, yb + (L.apexY - yb) * f, COR_LIFT_GROOVE));
  chain(pda, 0.13, 0.09, 'PDA');
  return segs;
}
// Distance to the nearest coronary lumen (dc) and to the nearest coronary's fat
// sheath surface (dsh, each segment's own sheath: groove vessels thick, free-wall
// branches thin), in one pass; exact only below `reach`.
const _corD = { dc: 1e9, dsh: 1e9, prox: false };
function dCorSheath(x, y, z, A, reach) {
  let d = 1e9, dsh = 1e9, prox = false;
  const c = A.cor, from = _B === null ? 0 : _B[_o + AT.COR_FROM], n = _B === null ? c.length : _B[_o + AT.COR_N];
  for (let i = 0; i < n; i++) {
    const s = c[_B === null ? i : _near[from + i]];
    const mx = x - s.m[0], my = y - s.m[1], mz = z - s.m[2], rr = s.R + reach;
    if (mx * mx + my * my + mz * mz > rr * rr) continue;
    const e = sdCapsule(x, y, z, s.a[0], s.a[1], s.a[2], s.b[0], s.b[1], s.b[2], s.r1, s.r2);
    if (e < d) d = e;
    if (e - s.sh < dsh) dsh = e - s.sh;
    if (e < d + 1e-9 && e === d) prox = s.prox;
  }
  _corD.dc = d; _corD.dsh = dsh; _corD.prox = prox;
  return _corD;
}
// Distance to the nearest coronary; segments farther than `reach` are skipped
// (bounding sphere), so the result is exact only below `reach`.
function dCoronary(x, y, z, A, inflate, reach) {
  let d = 1e9;
  const c = A.cor;
  for (let i = 0; i < c.length; i++) {
    const s = c[i];
    const mx = x - s.m[0], my = y - s.m[1], mz = z - s.m[2], rr = s.R + reach;
    if (mx * mx + my * my + mz * mz > rr * rr) continue;
    const e = sdCapsule(x, y, z, s.a[0], s.a[1], s.a[2], s.b[0], s.b[1], s.b[2], s.r1 + inflate, s.r2 + inflate);
    if (e < d) d = e;
  }
  return d;
}

// ---- regional wall-motion abnormality (RWMA) -----------------------------
// A per-segment contractility defect (ischemia / infarct). Each named segment
// maps to an angular sector about the LV long axis (short-axis x–z plane), or to
// the apical cap. `severity` 0..1: 0 = normal, 1 = akinetic (the wall keeps its
// end-diastolic position and does not thicken). path.rwma may be `true`, a region
// name string, or { region, severity }.
//
// Territories follow the ASE 17-segment coronary map. The LAD regions (septal,
// anteroseptal, anterior) are longitudinal: at the base they cover only the
// anteroseptal wall (the basal inferoseptum is RCA/PDA and keeps thickening),
// and they widen toward the apex, where the LAD wraps the tip (apical cap).
// 'posterior' is the circumflex (inferolateral, ~4-5 o'clock) territory.
const RWMA_REGIONS = {
  septal:        { ang: Math.PI,        half: 1.15, lad: { ang: Math.PI * 0.8,  half: 0.75 } },
  anteroseptal:  { ang: Math.PI * 0.75, half: 1.20, lad: { ang: Math.PI * 0.75, half: 0.8 } },
  anterior:      { ang: Math.PI / 2,    half: 1.15, lad: { ang: Math.PI * 0.55, half: 0.8 } },
  lateral:       { ang: 0,              half: 1.15 },
  inferior:      { ang: -Math.PI / 2,   half: 1.15 },
  inferolateral: { ang: -Math.PI / 4,   half: 0.9 },
  apical:        { apical: true },
};
RWMA_REGIONS.posterior = RWMA_REGIONS.inferolateral;
export function buildRwma(path) {
  if (path.dials) {
    // (several territories, each with its own severity and its own share of scar)
    const list = path.dials.regional.map((r) => ({ sev: r.sev, scar: r.scar, ...RWMA_REGIONS[r.region] }));
    return list.length ? { list, scarNow: 0 } : null;
  }
  if (!path.rwma) return null;
  const spec = typeof path.rwma === 'object' ? path.rwma : {};
  const name = spec.region || (typeof path.rwma === 'string' ? path.rwma : 'septal');
  const base = RWMA_REGIONS[name] || RWMA_REGIONS.septal;
  const sev = spec.severity != null ? Math.max(0, Math.min(1, spec.severity)) : 0.85;
  // chronic (default): a healed transmural infarct — the akinetic segment is a
  // THINNED (diastolic wall <= 0.7 cm), echo-bright fibrous scar
  const chronic = spec.chronic !== false;
  return Object.assign({ sev, region: name, chronic }, base);
}
// Affected fraction (0..1, before severity) of the wall at short-axis angle `ang`.
// `f` is the longitudinal position (0 base .. 1 apex) and `cap` the apical-cap
// weight (0..1); both only matter for the LAD regions.
export function rwmaWeight(rw, ang, f, cap) {
  let cAng = rw.ang, half = rw.half;
  if (rw.lad) { cAng = rw.lad.ang + (rw.ang - rw.lad.ang) * f; half = rw.lad.half + (rw.half - rw.lad.half) * f; }
  let d = ang - cAng;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  const t = d / half;
  const w = Math.exp(-t * t);
  return rw.lad ? Math.max(w, 0.9 * cap) : w;
}
// Blend weight g in [0,1]: how "diastolic" (non-contracting) this point's wall is.
export function rwmaBlend(x, y, z, A) {
  const rw = A.lv.rwma;
  if (!rw) return 0;
  if (rw.list) {
    // each territory spares a share of the motion; the scar (thinning) at the point is
    // left in rw.scarNow for lvWallAt and the renderer
    let spared = 1, scar = 0;
    for (const r of rw.list) {
      const w = rwmaShare(r, x, y, z, A);
      spared *= 1 - r.sev * w;
      scar = Math.max(scar, r.scar * w);
    }
    rw.scarNow = scar;
    return 1 - spared;
  }
  return rw.sev * rwmaShare(rw, x, y, z, A);
}
// Share (0..1) of a point's wall that belongs to a territory.
function rwmaShare(rw, x, y, z, A) {
  if (rw.apical) return Math.max(0, Math.min(1, (A.lv.apexY + 4.5 - y) / 3.0));
  const f = 1 - smoothstep(A.lv.apexY + 2.0, A.lv.apexY + 6.0, y);
  const cap = Math.max(0, Math.min(1, (A.lv.apexY + 3.6 - y) / 1.8));   // the LAD-wrapped tip only
  return rwmaWeight(rw, Math.atan2(z, x), f, cap);
}

// ---- LV ------------------------------------------------------------------
// Axisymmetric ED profile in (rho, s): rho = radius from the long axis, s =
// height above the apex. Lower part is a half prolate ellipsoid (semi-axes b,
// sEq); above the equator the radius holds then closes in to rTop with a rounded
// shoulder. Returns an (approximate) signed distance in ED units.
function lvProfile(rho, s) {
  const P = LVP;
  if (s <= P.sEq) return sdEllipsoid(rho, s, 0, 0, P.sEq, 0, P.b, P.sEq, P.b);
  const span = P.sTop - P.sEq;
  const u = Math.min(1, (s - P.sEq) / span);
  const r = P.b - (P.b - P.rTop) * Math.pow(u, 2.5);
  const dr = u < 1 ? (P.b - P.rTop) * 2.5 * Math.pow(u, 1.5) / span : 0;
  const side = (rho - r) / Math.sqrt(1 + dr * dr);
  return smax(side, s - P.sTop, 0.7);
}
// Trabeculation: the apical third of the LV carries fine trabeculae and the RV
// coarse ones; on echo they break up the endocardial border near the apex (and
// are why apical thrombus / non-compaction are judged there). A cheap bounded
// ridge pattern perturbs the cavity surface only close to it.
// RV: muscle columns of even height (trabeculae carneae) winding obliquely up
// the wall, laid out in wall coordinates - the angle about the LV long axis (no
// RV wall comes near it, so the columns never crowd) and the height along the RV,
// riding with the wall - so that every long-axis and every short-axis cut crosses
// full-height crests, ~1.3 cm apart across the columns (a pattern in x/y/z left
// whole walls bare in some planes). 0 between columns, 1 on a crest.
// TRAB_RV: column height (cm) on the septal surface and on the free wall; turns
// about the axis (an integer: the pattern closes on itself) and along it.
const TRAB_RV = [0.1, 0.38, 18, 14];
const TRAB_INLET = [2.3, 3.1];                        // columns fade in over this depth below the tricuspid annular plane (cm)
function trabecularRV(x, y, z, A) {
  const a = Math.sin(TRAB_RV[2] * Math.atan2(z, x) + TRAB_RV[3] * (y - A.rv.c[1]) / A.rv.r[1]);
  return a > 0.35 ? (a - 0.35) / 0.65 : 0;
}
function trabecular(x, y, z, amp) {
  const a = Math.sin(x * 5.3 + y * 1.7) * Math.sin(z * 4.9 - y * 2.3) + 0.5 * Math.sin(y * 6.1 + x * 2.9 + z * 3.3);
  return amp * (a > 0.35 ? (a - 0.35) : 0);
}
// Regional radial motion. The inferolateral / lateral walls move in further
// than the septum (PLAX M-mode: posterior-wall excursion ~1 cm, septal ~0.6 cm),
// so above the apical third the cavity shortens radially a little more on that
// side than the volume-exact scaling gives: normal PLAX FS ~31 %, and the M-mode
// (Teichholz) EF agrees with the circulation's. The extra shortening is a share
// of the short-axis shortening, so a poorly contracting (DCM) LV gets almost
// none. The lateral wall also THICKENS more than the septum (~50 % vs ~40 %);
// only the systolic increment is modulated, so the diastolic wall stays uniform.
const RAD_BOOST = 0.45, RAD_S0 = 3.0, RAD_S1 = 5.5;     // share of (1 - sS); apical-third fade (cm)
const LAT_ANG = -0.7, THICK_MOD = 0.15;                   // inferolateral-lateral direction (rad); thickening spread
const lateralWeight = (x, z) => (x || z ? 0.5 + 0.5 * Math.cos(Math.atan2(z, x) - LAT_ANG) : 0.5);
// radial scale of the LV cavity + wall about the long axis at a point: applied as
// a stretch of the query point, so the body and the inflow/outflow funnels move
// in together; it fades out just below the annulus, which keeps its own motion
function radStretch(x, y, z, L, g) {
  if (!L.radBoost || g >= 1) return 1;
  const s = y - L.apexY;
  const fade = smoothstep(RAD_S0, RAD_S1, s) * (1 - smoothstep(L.M[1] - 1.0, L.M[1] - 0.1, y));
  return fade > 0 ? 1 - L.radBoost * (1 - g) * lateralWeight(x, z) * fade : 1;
}
// LV body cavity only (no funnels), world space.
function lvBody(x, y, z, A, g, flat = true) {
  const L = A.lv;
  let sL = L.sL;
  // inward apical thickening: the endocardial apex rises by apexLift while the
  // base stays put (an akinetic segment does not thicken)
  const dA = L.apexLift * (1 - g);
  const s = (y - L.apexY - dA) / (sL - dA / LVP.len);
  // remodelling scale: full up to the leaflet tips; only the fibrous annulus
  // holds back (lvGrow)
  const grow = lvGrow(L, s, x, z);
  let sR = L.sS * grow;
  if (g > 0) { sR += (grow - sR) * g; sL += (L.sLDia - sL) * g; }
  const rho = Math.sqrt(x * x + z * z) / sR;
  let d = lvProfile(rho, s) * (sR < sL ? sR : sL);
  if (L.septFlat && flat) {                                // D-shaped LV (RV overload)
    const xp = -LVP.b * sR * (1 - L.septFlat);
    d = Math.max(d, xp - x);
  }
  return d;
}
// Full LV lumen: body + mitral inflow funnel + LV outflow tract.
function dLVlumen(x, y, z, A) {
  const g = A.lv.rwma ? rwmaBlend(x, y, z, A) : 0;
  const f = radStretch(x, y, z, A.lv, g);
  if (f !== 1) return dLVlumenS(x / f, y, z / f, A, g) * f;
  return dLVlumenS(x, y, z, A, g);
}
const MV_INFLOW_HOLD = 0.6;                  // share of the mitral inflow's axis that keeps its lower radius
function dLVlumenS(x, y, z, A, g) {
  let d = lvBody(x, y, z, A, g);
  const L = A.lv, M = L.M, Av = L.A, lo = L.lvot;
  // quick reject: the funnels live in the top 3 cm of the LV
  if (y > L.apexY + LVP.len * L.sL - 3.4) {
    const ym = y - mitralLift(x, y, z, A);                  // angle-dependent annular level
    // (the funnel reaches 0.1 cm past the annulus, so it abuts the LA's clip at the
    // annular plane across the open orifice: no sliver of wall between the labels)
    // The inflow keeps its lower radius over the lower MV_INFLOW_HOLD of its axis and
    // widens to the annulus only above (review 13 repair, MOT-5): a single frustum
    // widening from its lower end stood 0.2 cm proud of the contracted body in
    // systole on a fixed cursor 2.4 cm below the end-diastolic mitral centre, which
    // thinned the posterior wall there (30 % thickening); the end-diastolic shape
    // is unchanged, the body being wider than the funnel at that level.
    const ax = M[0] * L.sR, ay = M[1] - 1.3, az = (M[2] + 0.2) * L.sR, ra = 1.8 * L.sR, H = MV_INFLOW_HOLD;
    const px = ax + (M[0] - ax) * H, py = ay + (M[1] + 0.1 - ay) * H, pz = az + (M[2] - az) * H;
    if (!far(AT.LV_IN, d + 0.4)) d = smin(d, smin(sdFrustum(x, ym, z, ax, ay, az, px, py, pz, ra, ra), sdFrustum(x, ym, z, px, py, pz, M[0], M[1] + 0.1, M[2], ra, L.mvR), 0.1), 0.4);
    if (!far(AT.LV_OUT, d + 0.35)) d = smin(d, sdFrustum(x, y, z, lo[0], lo[1], lo[2], Av[0] + U_AO[0] * 0.03, Av[1] + U_AO[1] * 0.03, Av[2] + U_AO[2] * 0.03, L.lvotR, AO.annR * 0.97), 0.35);
  }
  // apical trabeculation roughens the endocardium in the apical third
  if (A.trab && d > -0.3 && d < 0.3) {
    if (y < L.apexY + 3.2) d += trabecular(x, y, z, 0.16);
    else if (y < L.apexY + 5.6) {
      // finer, lower trabeculation up the mid lateral and inferolateral walls
      // (the free wall stays trabeculated; the septum is smooth)
      const ang = Math.atan2(z, x);
      const w = smoothstep(-1.9, -1.4, ang) * (1 - smoothstep(0.6, 1.1, ang)) * (1 - smoothstep(L.apexY + 4.6, L.apexY + 5.6, y));
      if (w > 0) d += trabecular(x * 1.3, y * 1.3, z * 1.3, 0.08 * w);
    }
  }
  return d;
}
const RWMA_SCAR_THIN = 0.38;                  // chronic infarct: share of the diastolic wall lost at the scar core
function lvWallAt(y, A, g, x = 0, z = 0) {
  const L = A.lv;
  const inc = (L.wall - L.wallDia) * (1 + THICK_MOD * (2 * lateralWeight(x, z) - 1));
  const scar = L.rwma && L.rwma.list ? RWMA_SCAR_THIN * L.rwma.scarNow : L.rwma && L.rwma.chronic ? RWMA_SCAR_THIN * g / Math.max(0.01, L.rwma.sev) : 0;
  const w = L.wallDia * (1 - scar) + inc * (1 - g);
  const dA = L.apexLift * (1 - g);                          // same apical frame as lvBody
  const s = (y - L.apexY - dA) / (L.sL - dA / LVP.len);
  return w * (LVP.apexWallFrac + (1 - LVP.apexWallFrac) * smoothstep(0.0, 3.5, s));
}
function lvEpi(x, y, z, A, flat = true) {
  if (_B === null || !flat) return lvEpiAt(x, y, z, A, flat);
  if (_epi.x !== x || _epi.y !== y || _epi.z !== z || _epi.A !== A) { _epi.d = lvEpiAt(x, y, z, A, flat); _epi.x = x; _epi.y = y; _epi.z = z; _epi.A = A; }
  return _epi.d;
}
function lvEpiAt(x, y, z, A, flat) {
  const g = A.lv.rwma ? rwmaBlend(x, y, z, A) : 0;
  const f = radStretch(x, y, z, A.lv, g);
  // (the wall is laid on after the stretch: it keeps its thickness)
  if (f !== 1) return lvEpiS(x / f, y, z / f, A, g, 1 / f, flat) * f;
  return lvEpiS(x, y, z, A, g, 1, flat);
}
function lvEpiS(x, y, z, A, g, ws, flat = true) {
  const L = A.lv, M = L.M, Av = L.A, lo = L.lvot;
  const w = lvWallAt(y, A, g, x, z) * ws;
  let d = lvBody(x, y, z, A, g, flat) - w;
  if (y > L.apexY + LVP.len * L.sL - 3.6) {
    // Basal septum round the outflow tract (review 13, MOT-5): LVOT_WALL of the
    // diastolic wall plus the WHOLE systolic increment of the wall beside it
    // (regional, and none where a segment is akinetic), so it thickens with the
    // body. The muscular septum keeps that thickness over the lower LVOT_MUSC of
    // the tract and thins to the root wall (the membranous septum) only below
    // the aortic annulus: a fixed cursor 2.4-2.8 cm below the end-diastolic
    // mitral centre, which the descending base carries into the outflow tract in
    // systole, then still reads a thickening septum (it read 0 % and 20 % when
    // the wall thinned linearly from the tract's lower end).
    // (the wall round the mitral inflow: 0.8 of the live wall at the funnel's lower
    // end, thinning linearly to the annulus. A fixed cursor 2.4 cm below the
    // end-diastolic mitral centre lies 0.57 of the way up the funnel's leaning axis
    // at end-systole, where the funnel lumen stands 0.2 cm proud of the contracted
    // body with only the body's wall behind it: the posterior wall thickens 30 %
    // there. Review 13 repair trial: a full-thickness wall over the lower 0.75 of the
    // funnel gives 44 % but leaves a 0.9 cm shelf at the AV groove, which the
    // effusion's parietal line follows as a step (PLAX, end-systole) and which moves
    // the report's effusion depth from 2.3 to 2.5 cm; not adopted)
    const wb = L.wall * 0.8 * ws, wo = w - (1 - LVOT_WALL) * L.wallDia * ws;
    const ym = y - mitralLift(x, y, z, A);
    if (!far(AT.EPI_IN, d + 0.5)) d = smin(d, sdFrustum(x, ym, z, M[0] * L.sR, M[1] - 1.3, (M[2] + 0.2) * L.sR, M[0], M[1] + 0.12, M[2], 1.8 * L.sR + wb, L.mvR + 0.3), 0.5);
    const T = LVOT_MUSC, mx = lo[0] + (Av[0] - lo[0]) * T, my = lo[1] + (Av[1] - lo[1]) * T, mz = lo[2] + (Av[2] - lo[2]) * T;
    const rm = L.lvotR + (AO.annR * 0.97 - L.lvotR) * T + wo;
    if (!far(AT.EPI_LOW, d + 0.5)) d = smin(d, sdFrustum(x, y, z, lo[0], lo[1], lo[2], mx, my, mz, L.lvotR + wo, rm), 0.5);
    if (!far(AT.EPI_OUT, d + 0.5)) d = smin(d, sdFrustum(x, y, z, mx, my, mz, Av[0], Av[1], Av[2], rm, AO.annR + 0.3), 0.5);
  }
  return d;
}

// ---- RV ------------------------------------------------------------------
// A crescent: a body ellipsoid offset toward the right-anterior (10 o'clock in
// PSAX) CARVED by the LV epicardium, so the septum is the LV's own wall and the
// RV wraps it from the anterior to the inferior interventricular groove. An
// inflow lobe sits under the tricuspid annulus; the infundibulum (RVOT) arcs
// over the front of the aortic root to the pulmonary valve. The apex tapers
// and stops short of the LV apex (the LV forms the cardiac apex).
function rvBodyD(x, y, z, A, inflate) {
  const c = A.rv.c, r = A.rv.r;
  const u = (y - c[1]) / r[1];
  const s = u < 0 ? Math.min(1, -u / 0.9) : 0;
  const t = 1 - 0.3 * s * s;
  let d = sdEllipsoid(x, y, z, c[0], c[1], c[2], r[0] * t + inflate, r[1] + inflate, r[2] * t + inflate);
  const f = A.inflow;
  if (!(inflate === 0 ? far(AT.RV_LOBE, d + 0.9) : inflate === A.rvWall && far(AT.RV_WALL_LOBE, d + 0.9))) d = smin(d, sdEllipsoid(x, y, z, f.c[0], f.c[1], f.c[2], f.r[0] + inflate, f.r[1] + inflate, f.r[2] + inflate), 0.9);
  const T = A.valves.tricuspid.c, n = A.valves.tricuspid.n;
  const yt = y - tricuspidLift(x, y, z, A);                          // (septal dip of the annulus)
  if (!far(AT.RV_IN, d + 0.4 + inflate)) d = smin(d, sdFrustum(x, yt, z, T[0] - n[0] * 1.1, T[1] - n[1] * 1.1, T[2] - n[2] * 1.1,
    T[0] + n[0] * 0.03, T[1] + n[1] * 0.03, T[2] + n[2] * 0.03, 2.05 + inflate, TV_R + inflate), 0.4);
  // the RV sinus ends at the tricuspid annular plane (the AV junction); only the
  // infundibulum below rises above it, to the pulmonary valve
  d = smax(d, (x - T[0]) * n[0] + (yt - T[1]) * n[1] + (z - T[2]) * n[2] - inflate, 0.35);
  const o = A.rvot, oR = A.rvotR;
  if (!far(AT.RV_CONE, d + 0.8 + inflate)) d = smin(d, sdCapsule(x, y, z, o[0][0], o[0][1], o[0][2], o[1][0], o[1][1], o[1][2], oR[0] + inflate, oR[1] + inflate), 0.8);
  if (!far(AT.RV_OUT, d + 0.5 + inflate)) d = smin(d, sdCapsule(x, y, z, o[1][0], o[1][1], o[1][2], o[2][0], o[2][1], o[2][2], oR[1] + inflate, oR[2] + inflate), 0.5);
  return d;
}
function dRVlumen(x, y, z, A) {
  let d = rvBodyD(x, y, z, A, 0);
  if (d > 1.2) return d;
  const dBody = d;                                  // (the RV body before the septum is carved out: ~0 at the free wall)
  // the RV ends at the tricuspid annular plane: above it (within the annulus
  // footprint) is right atrium
  const T = A.valves.tricuspid.c, n = A.valves.tricuspid.n;
  const tx = x - T[0], ty = y - tricuspidLift(x, y, z, A) - T[1], tz = z - T[2];
  const h = tx * n[0] + ty * n[1] + tz * n[2];
  if (h > -0.3) {
    const rr = Math.sqrt(Math.max(0, tx * tx + ty * ty + tz * tz - h * h));
    // (the RV lumen reaches 0.1 cm past the plane, so it abuts the RA's clip at the
    // plane across the open orifice: no sliver of wall between the two labels)
    if (rr < TV_R + 0.5) {
      // the orifice itself is RV inflow right up to the plane (the inflow funnel of
      // the RV body is narrower than the annulus at its rim)
      if (rr < TV_R) d = smin(d, Math.max(rr - TV_R * 0.88, Math.abs(h + 0.25) - 0.35), 0.15);
      d = smax(d, h - 0.1, 0.1);
    }
  }
  const epi = !A.lv.septFlat && far(AT.LV_EPI, A.rvCarve - d) ? 1e9 : lvEpi(x, y, z, A);
  if (A.lv.septFlat && rvBodyD(x, y, z, A, 1.2) < 0) {
    // the flattened septum is displaced, not thickened: the RV cavity follows it
    // into the space the LV gave up (inside the unflattened epicardium, outside
    // the flattened one), next to the RV body
    d = smin(d, smax(lvEpi(x, y, z, A, false), -epi, 0.1), 0.3);
  }
  d = ssub(d, epi, A.rvCarve);
  // the infundibulum is separated from the aortic root by the aortic wall and
  // the muscular outlet (infundibular) septum, ~0.5 cm in all
  if (!far(AT.ROOT, A.ao.wall + 0.35 + 0.2 - d)) d = ssub(d, dAOroot(x, y, z, A) - A.ao.wall - 0.35, 0.2);
  // coarse RV trabeculation toward the apex
  // (review 13, ANA-9: coarse on the free wall of the apical third and of the
  // inflow below the annulus - muscle columns TRAB_RV[1] cm proud of the wall,
  // ~1.3 cm apart - and a faint relief on the septal surface; none in the
  // outflow, which is smooth-walled. One-sided bumps, so always wall-attached.)
  if (A.trab && d > -0.55 && d < 0.3) {
    const cy = A.rv.c[1], cz = A.rv.c[2];
    const wAp = 1 - smoothstep(cy - 1.6, cy - 0.6, y);
    // (inflow: the diaphragmatic wall; the lateral wall at mid level, where the
    // four-chamber free-wall caliper sits, stays compact, and the columns die out
    // toward the tip of the apex, which the RV length is measured to)
    const wIn = (1 - smoothstep(cy - 0.6, cy + 1.0, y)) * (1 - smoothstep(cz - 1.6, cz - 0.4, z));
    // (... and none on the free-wall side within the reach of the open anterior
    // leaflet, TRAB_INLET cm below the annular plane: the inlet under it is smooth,
    // and the leaflet lying open on the wall would otherwise be drawn across the
    // root of a column. The septal half, where the posterior papillary muscle
    // stands among the columns of the diaphragmatic wall, keeps them.)
    const tl = A.valves.tricuspid.lat, sLat = (tx * (tl[0] - T[0]) + ty * (tl[1] - T[1]) + tz * (tl[2] - T[2])) / TV_R;
    const inlet = smoothstep(-0.5, 0.5, sLat) * (1 - smoothstep(TRAB_INLET[0], TRAB_INLET[1], -h));
    const w = Math.max(wAp, wIn) * smoothstep(cy - A.rv.r[1] + 0.3, cy - A.rv.r[1] + 1.6, y) * (1 - inlet);
    if (w > 0) d += w * (TRAB_RV[0] + (TRAB_RV[1] - TRAB_RV[0]) * smoothstep(-0.9, -0.3, dBody)) * trabecularRV(x, y, z, A);
  }
  return d;
}

// ---- atria -----------------------------------------------------------------
function sdAtrium(x, y, z, E, inflate) {
  if (E.g && E.g < 0.999) {
    // roof descent: points above the annulus map back to (height / g) along the
    // long axis, so the annulus stays fixed while the roof comes down
    const a = E.a, h = (x - E.fl[0]) * a[0] + (y - E.fl[1]) * a[1] + (z - E.fl[2]) * a[2];
    if (h > 0) {
      const k = h * (1 / E.g - 1);
      const d = sdAtriumFree(x + a[0] * k, y + a[1] * k, z + a[2] * k, E, 0);
      return inflate > 0 ? d * E.g - inflate : d;
    }
  }
  return sdAtriumFree(x, y, z, E, inflate);
}
function sdAtriumFree(x, y, z, E, inflate) {
  if (E.f && E.f < 0.999 && E.sn) {
    // free-wall emptying: points on the chamber's own side of the septal plane map
    // back to (distance / f) from the plane, so the septal face stays fixed. The
    // compression applies to the lumen shape only; wall thickness (inflate) is
    // added afterwards so the walls keep their true thickness.
    const u = E.sn, sOwn = -((x - IAS_P[0]) * u[0] + (y - IAS_P[1]) * u[1] + (z - IAS_P[2]) * u[2]);
    if (sOwn > 0) {
      const k = sOwn * (1 / E.f - 1);
      const d = sdAtriumRaw(x - u[0] * k, y - u[1] * k, z - u[2] * k, E, 0);
      return inflate > 0 ? d * E.f - inflate : d;
    }
  }
  return sdAtriumRaw(x, y, z, E, inflate);
}
function sdAtriumRaw(x, y, z, E, inflate) {
  let dx = x - E.c[0], dy = y - E.c[1], dz = z - E.c[2];
  if (E.sw > 0) {                          // stretched toward the septum (anchorToSeptum)
    const n = E.sn;
    let t = dx * n[0] + dy * n[1] + dz * n[2];
    t = t < 0 ? 0 : t > E.sw ? E.sw : t;
    dx -= n[0] * t; dy -= n[1] * t; dz -= n[2] * t;
  }
  const u = dx * E.e1[0] + dy * E.e1[1] + dz * E.e1[2];
  const v = dx * E.a[0] + dy * E.a[1] + dz * E.a[2];
  const w = dx * E.e2[0] + dy * E.e2[1] + dz * E.e2[2];
  return sdEllipsoid(u, v, w, 0, 0, 0, E.r1 + inflate, E.rl + inflate, E.r2 + inflate);
}
// signed distance to the interatrial septal plane (+ toward the RA) and the
// local half-thickness (thin fossa ovalis, thicker limbus; negative = ASD hole).
const _ias = { s: 0, t: 0 };
function iasAt(x, y, z, A) {
  const s = A.ias;
  const dx = x - s.p[0], dy = y - s.p[1], dz = z - s.p[2];
  const sd = dx * s.n[0] + dy * s.n[1] + dz * s.n[2];
  const fx = x - s.fc[0], fy = y - s.fc[1], fz = z - s.fc[2];
  const fn = fx * s.n[0] + fy * s.n[1] + fz * s.n[2];
  const rad = Math.sqrt(Math.max(0, fx * fx + fy * fy + fz * fz - fn * fn));
  const f = rad <= s.rFossa ? 0 : Math.min(1, (rad - s.rFossa) / 0.8);
  _ias.s = sd; _ias.f = f;
  _ias.t = s.tFossa + (s.tLimbus - s.tFossa) * f * f * (3 - 2 * f);
  if (s.hc) {                                   // secundum ASD: the hole, with thin fossa rims round it
    const hx = x - s.hc[0], hy = y - s.hc[1], hz = z - s.hc[2];
    const hu = (hx * s.hu[0] + hy * s.hu[1] + hz * s.hu[2]) / s.hr;
    const hb = (hx * s.hb[0] + hy * s.hb[1] + hz * s.hb[2]) / s.hrb;
    const g = Math.min(1, Math.max(0, (Math.sqrt(hu * hu + hb * hb) - 1) * s.hr / 0.12));
    _ias.t = -0.12 + (_ias.t + 0.12) * g * g * (3 - 2 * g);
  }
  return _ias;
}
// Secundum ASD: the LA's septal face round the defect. The posteroinferior
// (IVC) rim lies where the LA's septal face would otherwise end, so a shallow
// lens of LA blood under the septum carries the LA across the whole fossa and
// its rims (cut flat by the septal plane like the rest of the LA).
// The LA's septal face along the caval axis: the LA lies against the septum
// from the right upper pulmonary vein (beside the SVC) down to the posterior
// septum above the coronary sinus, so in the ME bicaval view the septum runs
// 3-4 cm across the image with LA blood along its whole length. A flat lens of LA
// blood under the septum, centred LA_SEPT.up cm above the fossa along the
// SVC -> IVC axis (taken within the septal plane), carries the LA's septal face
// that far; the septal cut and the annulus clip still bound it.
const LA_SEPT = { up: 0.8, ru: 2.0, rb: 0.7, rn: 0.6, dn: 0.3 };
function laSeptFrame(cav) {
  const ax = sub(cav.svc.a, cav.ivc.a);
  const u = unit(sub(ax, mul(IAS_N, dot(ax, IAS_N))));          // toward the SVC, in the septal plane
  return { u, b: cross(IAS_N, u), c: mad(mad(IAS.fossaC, u, LA_SEPT.up), IAS_N, -LA_SEPT.dn) };
}
function laSeptFace(x, y, z, s) {
  const f = s.lf, dx = x - f.c[0], dy = y - f.c[1], dz = z - f.c[2];
  return sdEllipsoid(dx * f.u[0] + dy * f.u[1] + dz * f.u[2], dx * f.b[0] + dy * f.b[1] + dz * f.b[2],
    dx * s.n[0] + dy * s.n[1] + dz * s.n[2], 0, 0, 0, LA_SEPT.ru, LA_SEPT.rb, LA_SEPT.rn);
}
const ASD_FACE = { up: -0.3, bk: 0.4, dn: 0.5, ru: 1.2, rb: 1.0, rn: 0.55 };
function asdFace(x, y, z, s) {
  const c = s.hc, dx = x - c[0], dy = y - c[1], dz = z - c[2];
  const u = dx * s.hu[0] + dy * s.hu[1] + dz * s.hu[2] - ASD_FACE.up;
  const b = dx * s.hb[0] + dy * s.hb[1] + dz * s.hb[2] - ASD_FACE.bk;
  const n = dx * s.n[0] + dy * s.n[1] + dz * s.n[2] + ASD_FACE.dn;
  return sdEllipsoid(u, b, n, 0, 0, 0, ASD_FACE.ru, ASD_FACE.rb, ASD_FACE.rn);
}
function dAppendage(x, y, z, segs, k) {
  let d = 1e9;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    d = smin(d, sdRoundCone(x, y, z, s.a[0], s.a[1], s.a[2], s.b[0], s.b[1], s.b[2], s.r1, s.r2), k);
  }
  return d;
}
// pectinate muscles: beyond the neck the appendage wall carries parallel muscular
// ridges ~LAA_PECT.period apart, standing up to LAA_PECT.h into the lumen (the
// trabeculated appendage, against the smooth-walled LA body), ramping in over the
// first lobe
const LAA_LIP = 0.8;
const LAA_PECT = { period: 0.65, h: 0.22, from: 0.585, clear: 0.25, blend: 0.1 };   // from: cm along the axis
// (The position along the appendage is a distance-weighted mean over the lobes'
// axes, not the arc length at the single nearest axis point: on the inside of a
// bend the nearest point jumps from one lobe to the next, the arc length with it,
// and a ridge was sliced off along the bend's bisector — on one side of it a
// full-height ridge, on the other none — leaving a slab of muscle that touches no
// wall and is cut as free dots in the appendage ostium by the ME two-chamber
// plane. LAA_PECT.blend, cm, is the distance over which one lobe's count hands
// over to the next.)
function laaPectinate(x, y, z, segs) {
  let best = 1e9, acc = 0;
  const rs = [], ss = [];
  for (const g of segs) {
    const ax = sub(g.b, g.a), L = Math.hypot(ax[0], ax[1], ax[2]);
    const t = Math.max(0, Math.min(1, ((x - g.a[0]) * ax[0] + (y - g.a[1]) * ax[1] + (z - g.a[2]) * ax[2]) / (L * L)));
    const q = [g.a[0] + ax[0] * t - x, g.a[1] + ax[1] * t - y, g.a[2] + ax[2] * t - z];
    const r = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]);
    if (r < best) best = r;
    rs.push(r); ss.push(acc + t * L);
    acc += L;
  }
  let sw = 0, sArc = 0;
  for (let i = 0; i < rs.length; i++) { const w = Math.exp(-(rs[i] - best) / LAA_PECT.blend); sw += w; sArc += w * ss[i]; }
  sArc /= sw;
  const s0 = LAA_PECT.from;
  if (sArc <= s0) return 0;
  const ramp = Math.min(1, (sArc - s0) / 0.6);
  return LAA_PECT.h * ramp * Math.max(0, Math.sin(2 * Math.PI * (sArc - s0) / LAA_PECT.period));
}
function dPV(x, y, z, A) {
  let d = 1e9;
  const v = A.pv.veins;
  for (let i = 0; i < v.length; i++) {
    const s = v[i];
    d = smin(d, sdCapsule(x, y, z, s.a[0], s.a[1], s.a[2], s.b[0], s.b[1], s.b[2], s.r), 0.3);
  }
  return d;
}
const LA_INFLOW = 0.35;
// the LA opens widely onto the mitral orifice: a short inflow funnel from the
// annulus into the LA body, so no partition separates them at any phase (it
// reaches LA_INFLOW of the way to the chamber centre: a full-length rigid
// cylinder would add a fixed ~15 mL core that never empties). `y` is already
// corrected for the saddle lift.
function laInflow(x, y, z, A) {
  const M = A.lv.M, c = A.la.c, a = A.la.a;
  const inl = Math.max(0.8, LA_INFLOW * Math.hypot(c[0] - M[0], c[1] - M[1], c[2] - M[2]));
  return sdCylinder(x, y, z, M[0], M[1] - 0.03, M[2], M[0] + a[0] * inl, M[1] + a[1] * inl, M[2] + a[2] * inl, A.lv.mvR * 0.98);
}
// body = true: the chamber body alone, without the appendage and the vein
// tubes — what the ASE LA volume measures (biplane / 3D LAV excludes the LAA and
// the pulmonary veins)
function dLAlumen(x, y, z, A, body = false, folds = true) {
  const e0 = sdAtrium(x, y, z, A.la, 0);
  const e = A.ias.lf && e0 > 0.5 ? Math.min(e0, laSeptFace(x, y, z, A.ias) + 0.3) : e0;   // (far test only)
  if (body) {
    if (e > 3.2) return e;
  } else if (e > 3.2) {                                                     // far away: only the vein tubes matter
    // (and the appendage, whose tip lies beyond this bound: near it the full
    // lumen below is evaluated, so the tip is not cut off where e reaches 3.2)
    const dAp = dAppendage(x, y, z, A.la.aa, 0.22);
    if (dAp > 1.2) {
      const v = Math.min(e, dPV(x, y, z, A), dAp);
      return v > 1.5 ? v : clearRPA(ssub(v, dAOarchDTA(x, y, z, A) - A.ao.wall - 0.15, 0.2), x, y, z, A);
    }
  }
  const M = A.lv.M;                                                  // mitral orifice
  const ym = y - mitralLift(x, y, z, A);                             // (saddle deepens in systole)
  const fn = laInflow(x, ym, z, A);
  let d = e0;
  if (A.ias.lf) d = Math.min(d, laSeptFace(x, y, z, A.ias));         // (septal face along the caval axis)
  if (A.ias.hc) d = smin(d, asdFace(x, y, z, A.ias), 0.3);           // (secundum ASD: LA side of its rims)
  if (!body) {
    const dB = d;                                                    // (the body alone: the ridge's height datum)
    // (a pectinate ridge stands on appendage wall: where a lobe lies against the
    // body lumen or its inflow funnel the tissue between the two pools is thinner
    // than the ridge is high, and a ridge there would be cut as a free muscle dot
    // in the blood)
    let dAp = 1e9;
    if (!far(AT.LAA, Math.max(LAA_LIP, d + 0.14))) {
      const pw = Math.max(0, Math.min(1, (smin(dB, fn, 0.6) - LAA_PECT.clear) / LAA_PECT.clear));
      dAp = dAppendage(x, y, z, A.la.aa, 0.22);
      // (a ridge only takes the lumen away: where the smooth appendage does not reach, no ridge is felt)
      if (pw > 0 && (_B === null || dAp < Math.max(LAA_LIP, d + 0.14))) dAp += pw * laaPectinate(x, y, z, A.la.aa);
    }
    d = smin(d, dAp, 0.14);                                          // NARROW neck
    // the wall between the appendage ostium and the inflow funnel (the mitral
    // isthmus side of the ostium) ends in a rounded lip, not in a web thinner than
    // any atrial wall: a hair-thin edge is cut by a long-axis plane as a free dot
    // (before the ridge is carved, so the lip never opens the ridge)
    if (dAp < LAA_LIP) d = Math.min(d, smin(dAp, fn, LAA_LIP));
    if (!far(AT.PV, d + 0.4)) d = smin(d, dPV(x, y, z, A), 0.4);     // veins flare in
    // the coumadin ridge folds in from the wall (once seated; filleted into it)
    if (folds && A.pv.ridge.top0 !== undefined) d = smax(d, -dRidge(x, y, z, A, dB), RIDGE.k);
  }
  d = smin(d, fn, 0.6);
  d = clipAtAnnulus(d, x, ym, z, M, MV_N, MV_R + 0.6);               // LA ends at the mitral annulus
  const s = iasAt(x, y, z, A);
  d = smax(d, s.s + s.t, 0.12);                                      // cut by the septum
  // the aortic root sits in front of the LA across the transverse sinus: the
  // aortic wall and the LA wall lie between the two blood pools
  if (!far(AT.ROOT, A.ao.wall + 0.22 + 0.15 - d)) d = ssub(d, dAOroot(x, y, z, A) - A.ao.wall - 0.22, 0.15);
  // an enlarged LA abuts but never overruns the descending aorta behind it (or
  // the oesophagus, which lies in the aorta's former straight course behind the
  // atria where the aorta bows to its left: the posterior mediastinal bed)
  const bed = A.ao.wall + 0.15 + 0.2 - d, noArch = far(AT.ARCH, bed), noBed = far(AT.BED, bed);
  if (!noArch || !noBed) d = ssub(d, Math.min(noArch ? 1e9 : dAOarchDTA(x, y, z, A), noBed ? 1e9 : dPostBed(x, y, z, A)) - A.ao.wall - 0.15, 0.2);
  return clearRPA(d, x, y, z, A);
}
// the right pulmonary artery crosses the LA roof and the right pulmonary veins:
// the roof abuts it (a shallow groove), the blood pools separated by their walls
function clearRPA(d, x, y, z, A) {
  if (d > 1.2 || far(AT.PA, A.pa.wall + 0.1 + 0.1 - d)) return d;
  const [p, q] = A.pa.branch;
  const c = Math.min(sdCapsule(x, y, z, p[0][0], p[0][1], p[0][2], p[1][0], p[1][1], p[1][2], p[2]),
    sdCapsule(x, y, z, q[0][0], q[0][1], q[0][2], q[1][0], q[1][1], q[1][2], q[2]));
  return ssub(d, c - A.pa.wall - 0.1, 0.1);
}
// the SVC lumen: its lower (caval-line) and upper (rightward) segments
function dSVC(x, y, z, v, grow) {
  const lo = sdCapsule(x, y, z, v.a[0], v.a[1], v.a[2], v.b[0], v.b[1], v.b[2], v.r + grow);
  return v.c ? Math.min(lo, sdCapsule(x, y, z, v.b[0], v.b[1], v.b[2], v.c[0], v.c[1], v.c[2], v.r + grow)) : lo;
}
// RA wall over the aortic mound (torus aorticus), cm: the thin medial atrial wall
// lying on the non-coronary sinus. With the root on the body axes and the RA at
// its normal size the apical four-chamber plane passes ~0.4 cm behind the sinus
// at end-systole and grazes this wall: at 0.22 cm it joined the interatrial
// septum into a 1.4 cm block at the crux (mean septal thickness 0.62 cm); at
// 0.15 cm the RA gains 0.6 cm2 in that plane (RA / LA area 0.92). 0.18 cm: mean
// septal thickness 0.47 cm, RA 17.6 cm2, RA / LA 0.91.
const RA_AO_WALL = 0.18;
function dRAlumen(x, y, z, A, folds = true) {
  const e = sdAtrium(x, y, z, A.ra, 0);
  if (e > 4.0) {                                                     // far away: only the caval tubes matter
    const v = A.svc, w = A.ivc;
    const t = Math.min(e, dSVC(x, y, z, v, 0),
      sdCapsule(x, y, z, w.a[0], w.a[1], w.a[2], w.b[0], w.b[1], w.b[2], w.r));
    return t > 1.5 ? t : ssub(t, dAOroot(x, y, z, A) - A.ao.wall - RA_AO_WALL, 0.15);   // SVC abuts, never enters, the aorta
  }
  let d = far(AT.RAA, e + 0.7) ? e : smin(e, dAppendage(x, y, z, A.ra.aa, 0.3), 0.7);          // BROAD mouth
  const v = A.svc, w = A.ivc;
  // (RA_TUBES is of the walls round these, 0.1 cm out or more)
  if (!far(AT.RA_TUBES, d + 0.8)) {
    d = smin(d, dSVC(x, y, z, v, 0), 0.9);
    d = smin(d, sdCapsule(x, y, z, w.a[0], w.a[1], w.a[2], w.b[0], w.b[1], w.b[2], w.r), 0.6);
    // sinus venarum: the smooth-walled venous back of the RA between the two caval
    // orifices, so SVC -> RA -> IVC is one continuous channel (the ME bicaval view)
    // It bulges away from the septum between the orifices, so the RA reads as a
    // chamber there and not as a tube of caval calibre (the ME bicaval view).
    d = smin(d, sdRoundCone(x, y, z, w.a[0], w.a[1], w.a[2], v.a[0], v.a[1], v.a[2], w.r * 1.1, v.r * 0.9), 0.6);
    const sv = A.ra.sv;
    d = smin(d, sdCapsule(x, y, z, sv.a[0], sv.a[1], sv.a[2], sv.b[0], sv.b[1], sv.b[2], sv.r), 0.6);
    // the SVC widens over its last cm into a flared orifice, its stream directed
    // at the tricuspid valve, and opens straight into its body (a funnel toward the RA
    // centre), whatever the phase
    const c = A.ra.c, fl = A.ra.svcFlare;
    d = smin(d, sdRoundCone(x, y, z, v.a[0], v.a[1], v.a[2], c[0], c[1], c[2], v.r * 0.85, 1.0), 0.5);
    d = smin(d, sdRoundCone(x, y, z, fl.a[0], fl.a[1], fl.a[2], fl.b[0], fl.b[1], fl.b[2], v.r, CAVA.flareR), 0.4);
  }
  const T = A.valves.tricuspid.c, n = A.valves.tricuspid.n;          // tricuspid orifice
  const yt = y - tricuspidLift(x, y, z, A);                          // (septal dip of the annulus)
  if (!far(AT.RA_ORIFICE, d + 0.3)) d = smin(d, sdCylinder(x, yt, z, T[0] - n[0] * 0.03, T[1] - n[1] * 0.03, T[2] - n[2] * 0.03, T[0] + n[0] * 0.8, T[1] + n[1] * 0.8, T[2] + n[2] * 0.8, TV_R * 0.98), 0.3);
  d = clipAtAnnulus(d, x, yt, z, T, n, TV_R + 0.6);                  // RA ends at the tricuspid plane
  const s = iasAt(x, y, z, A);
  d = smax(d, -s.s + s.t, 0.12);
  // the aortic root (non-coronary sinus) bulges against the RA: its wall and the
  // RA wall lie between the two blood pools, never a shared lumen
  if (!far(AT.ROOT, A.ao.wall + RA_AO_WALL + 0.15 - d)) d = ssub(d, dAOroot(x, y, z, A) - A.ao.wall - RA_AO_WALL, 0.15);
  // the crista terminalis and the Eustachian valve are folds of the RA wall: carved
  // from the lumen, so they stay continuous with the wall in every plane
  if (folds && A.crista && d > -0.9 && !far(AT.CRISTA, 0.1 - d)) d = smax(d, -dCrista(x, y, z, A), 0.1);
  // (the valve is filleted into the wall at its base: thin as it is, a plane that
  // cuts it near its root then still shows it rising from the wall)
  if (folds && A.eustachianRim && d > -0.9 && !far(AT.EUST, 0.12 - d)) d = smax(d, -dEustachian(x, y, z, A), 0.12);
  return d;
}
// Vertical offset of the live mitral annulus (and everything hinged on it) from
// the level of its centre, at the point's angle round the annulus: each sector
// descends by its own share of the excursion (mvWeight), so in systole the
// aorto-mitral curtain rides high with the root and the posterolateral annulus
// low. Zero at the centre (growing linearly to the rim) and fading within ~2 cm
// above and below the annulus, so only the hinge-level primitives are bent.
export function mitralLift(x, y, z, A) {
  const L = A.lv, k = L.mvK;
  if (!k) return 0;
  const c = L.M, dx = x - c[0], dz = z - c[2];
  const r = Math.sqrt(dx * dx + dz * dz);
  if (r < 1e-6) return 0;
  const h = Math.abs(y - c[1]);
  if (h > 2.2) return 0;
  const w = mvWeight((dx * MV_AP[0] + dz * MV_AP[2]) / r);
  return k * (w - MV_W_MEAN) * Math.min(1, r / MV_R) * (1 - smoothstep(0.8, 2.2, h));
}
// The tricuspid annulus is not planar: its SEPTAL segment, at the crux, inserts on
// the septum further toward the apex than the annular plane through its centre,
// so on the A4C the septal tricuspid hinge sits 0.5-1 cm apical to the septal
// mitral hinge (the crux offset that identifies the morphological RV) even where
// the apical plane cuts the annuli obliquely. Vertical offset (<= 0) of the
// annulus and everything hinged on it (RV / RA clip planes, leaflets, chordal
// tips) at the point's angle round the annulus: TV_DIP.dip cm at the crux
// (TV_DIP.ang deg from +x, toward the inferior septum) falling off as
// exp(k (cos - 1)) round the rim, so the anteroseptal annulus, which the
// mitral-level PSAX passes beside, stays at the annular level; zero at the
// centre, and fading within ~2 cm above and below the annulus and beyond its rim.
const TV_DIP = { dip: 1.0, ang: -13, k: 80 };
const TV_SEPT_DIR = [Math.cos(TV_DIP.ang * Math.PI / 180), 0, Math.sin(TV_DIP.ang * Math.PI / 180)];
export function tricuspidLift(x, y, z, A) {
  const c = A.valves.tricuspid.c, dx = x - c[0], dz = z - c[2];
  const r = Math.sqrt(dx * dx + dz * dz);
  if (r < 1e-6 || r > TV_R + 0.6) return 0;
  const h = Math.abs(y - c[1]);
  if (h > 2.2) return 0;
  const g = Math.exp(TV_DIP.k * ((dx * TV_SEPT_DIR[0] + dz * TV_SEPT_DIR[2]) / r - 1));
  return -TV_DIP.dip * g * Math.min(1, r / TV_R) * (1 - smoothstep(TV_R, TV_R + 0.6, r)) * (1 - smoothstep(0.8, 2.2, h));
}
// An atrium ends at its AV-valve plane: below the plane (toward the ventricle),
// within the annulus footprint, is ventricle. n points from ventricle to atrium.
const MV_N = unit([0.02, 1, -0.08]);
function clipAtAnnulus(d, x, y, z, C, n, R) {
  const tx = x - C[0], ty = y - C[1], tz = z - C[2];
  const h = tx * n[0] + ty * n[1] + tz * n[2];
  if (h > 0.3) return d;
  const rr = Math.sqrt(Math.max(0, tx * tx + ty * ty + tz * tz - h * h));
  if (rr > R + 0.8) return d;
  // full cut inside the annulus footprint, fading out beyond it so the chamber
  // outline stays rounded rather than squared off at the plane
  const w = 1 - smoothstep(R - 0.4, R + 0.8, rr);
  return smax(d, -h * w - (1 - w) * 0.6, 0.15);
}
function dCrista(x, y, z, A) {
  let d = 1e9;
  const segs = A.crista;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    d = smin(d, sdCapsule(x, y, z, s.a[0], s.a[1], s.a[2], s.b[0], s.b[1], s.b[2], s.r), 0.25);
  }
  return d;
}
// Coumadin (warfarin) ridge, carved from the LA lumen. It is the wall between
// the LAA and LSPV mouths: it rises from the crotch where their lumens part and
// ends in a bulbous tip (the "Q-tip") at about the level of the atrial wall, so
// that its length from the crotch is RIDGE.len (~0.8-1 cm) while it stands only
// a little proud of the body wall (~1-5 mm, more as the LA fills and the crotch
// shallows). (Standing 0.6-0.7 cm into the cavity it was cut as a free bar, or a
// 2 cm shelf, by every plane that runs near the lateral LA wall: ME AV LAX, A5C.)
// Coordinates: s, the height above the LA body wall (the body lumen's own
// distance, so the blade follows the real wall, never a chord across the
// cavity); a, across the blade (LSPV -> LAA); t, along the ridge, which spans the
// posterior rim of the LAA ostium (RIDGE.run) and merges with the wall at its
// ends. In any section across it the ridge is a stalk RIDGE.r0 thick, rising
// from inside the wall (s = -RIDGE.back) to a bulb of radius RIDGE.rb; RIDGE.k
// fillets it into the wall. reach: how far along the inward normal it may lie.
export const RIDGE = { len: 0.83, r0: 0.13, rb: 0.28, run: [-1.0, 1.1], back: 0.8, reach: 0.9, k: 0.22 };
function dRidge(x, y, z, A, dB) {
  const g = A.pv.ridge, dx = x - g.root[0], dy = y - g.root[1], dz = z - g.root[2];
  const t = dx * g.t[0] + dy * g.t[1] + dz * g.t[2];
  const tm = 0.5 * (RIDGE.run[0] + RIDGE.run[1]), th = 0.5 * (RIDGE.run[1] - RIDGE.run[0]);
  const over = Math.abs(t - tm) - th;                              // (beyond the ends of the run)
  if (over > 0.6) return over;
  const sn = dx * g.n[0] + dy * g.n[1] + dz * g.n[2];
  if (sn > RIDGE.reach + 0.6) return sn - RIDGE.reach;             // (only at the lateral wall)
  const a = dx * g.e[0] + dy * g.e[1] + dz * g.e[2];
  if (Math.abs(a) > 1.2) return Math.abs(a) - RIDGE.rb;
  const s = -(dB === undefined ? dLAlumen(x, y, z, A, true) : dB);
  const u = Math.max(-1, Math.min(1, (t - tm) / th));
  const top = g.top0 * Math.sqrt(1 - u * u);
  const sb = top - RIDGE.rb;
  const sc = s < -RIDGE.back ? -RIDGE.back : s > sb ? sb : s;
  let d = Math.min(Math.hypot(s - sc, a) - RIDGE.r0, Math.hypot(s - sb, a) - RIDGE.rb);
  // (a true distance off the ends of the run and beyond the reach, so the fillet
  // blend only ever acts round the ridge itself)
  if (over > 0) d = d > 0 ? Math.hypot(d, over) : over;
  return Math.max(d, sn - RIDGE.reach);
}
// The ridge's height on the live atrium: the crotch is found from its root along
// the inward normal (the first point without LA blood on both sides of the blade,
// 0.4 cm out; as the audit measures it), and the tip set RIDGE.len above it.
function seatRidge(A) {
  const g = A.pv.ridge, inLA = (q) => dLAlumen(q[0], q[1], q[2], A) < 0;
  const both = (h) => { const c = mad(g.root, g.n, h); return inLA(mad(c, g.e, 0.4)) && inLA(mad(c, g.e, -0.4)); };
  let lo = 0, hi = 0;                                    // march down from the root, then bisect
  for (; hi > -2.5; lo = hi, hi -= 0.1) if (!both(hi)) break;
  for (let i = 0; i < 10; i++) { const m = 0.5 * (lo + hi); if (both(m)) lo = m; else hi = m; }
  g.crotch = lo;
  g.top0 = Math.max(0, RIDGE.len + lo);
}
function dEustachian(x, y, z, A) {
  const segs = A.eustachianRim, c = segs.c;
  const ox = x - c[0], oy = y - c[1], oz = z - c[2];
  if (ox * ox + oy * oy + oz * oz > segs.R2) return 1;           // (bound: far from the IVC orifice)
  let d = 1e9;
  for (const s of segs) d = smin(d, sdCapsule(x, y, z, s.a[0], s.a[1], s.a[2], s.b[0], s.b[1], s.b[2], s.ra, s.r), 0.08);
  return d;
}
function dCS(x, y, z, A, inflate) {
  let d = 1e9;
  const c = A.cs;
  for (let i = 0; i < c.length; i++) {
    const s = c[i];
    d = smin(d, sdCapsule(x, y, z, s.a[0], s.a[1], s.a[2], s.b[0], s.b[1], s.b[2], s.r + inflate), 0.2);
  }
  return d;
}

// ---- great vessels ---------------------------------------------------------
function dAOroot(x, y, z, A) {
  if (_B === null) return dAOrootAt(x, y, z, A);
  if (_root.x !== x || _root.y !== y || _root.z !== z || _root.A !== A) { _root.d = dAOrootAt(x, y, z, A); _root.x = x; _root.y = y; _root.z = z; _root.A = A; }
  return _root.d;
}
function dAOrootAt(x, y, z, A) {
  const ao = A.ao, v = ao.valve;
  // the root (cone and sinuses) in its own unswung frame: the systolic swing
  // shears it between SINUS_SHEAR0 and SINUS_SHEAR above the hinge plane
  let px = x, py = y, pz = z, sc = 1;
  if (ao.swing) {
    const h = (x - v[0]) * U_AO[0] + (y - v[1]) * U_AO[1] + (z - v[2]) * U_AO[2];
    const u = Math.max(0, Math.min(1, (h - SINUS_SHEAR0) / (SINUS_SHEAR - SINUS_SHEAR0))), t = u * u * (3 - 2 * u);
    px -= ao.swing[0] * t; py -= ao.swing[1] * t; pz -= ao.swing[2] * t;
    if (u > 0 && u < 1) {
      // (the shear steepens the sinuses' field on the walls that face the swing:
      // rescale it to a distance there, so the wall keeps its thickness through the band)
      const hq = (px - v[0]) * U_AO[0] + (py - v[1]) * U_AO[1] + (pz - v[2]) * U_AO[2];
      const rx = px - v[0] - hq * U_AO[0], ry = py - v[1] - hq * U_AO[1], rz = pz - v[2] - hq * U_AO[2];
      const rl = Math.hypot(rx, ry, rz);
      const c = rl > 1e-6 ? (rx * ao.swing[0] + ry * ao.swing[1] + rz * ao.swing[2]) / rl : 0;
      const g = 6 * u * (1 - u) / (SINUS_SHEAR - SINUS_SHEAR0) * c;
      sc = 1 / Math.sqrt(1 + g * g);
    }
  }
  let d = sdRoundCone(x, y, z, ao.root.a[0], ao.root.a[1], ao.root.a[2], ao.root.b[0], ao.root.b[1], ao.root.b[2], ao.root.r1, ao.root.r2);
  for (let i = 0; i < 3; i++) {
    const s = ao.sinus[i], e = sdSphere(px, py, pz, s[0], s[1], s[2], ao.sinusR);
    // (rescaled near the surface only: farther out the field is the plain distance again)
    d = smin(d, sc < 1 ? e * (sc + (1 - sc) * smoothstep(0, 0.6, Math.abs(e))) : e, 0.3);
  }
  {
    // the sinuses flare only above the cusp hinge line
    const hq = (px - v[0]) * U_AO[0] + (py - v[1]) * U_AO[1] + (pz - v[2]) * U_AO[2];
    if (hq < 0.6) {
      const rad = Math.hypot(px - v[0] - hq * U_AO[0], py - v[1] - hq * U_AO[1], pz - v[2] - hq * U_AO[2]);
      const lim = (rad - ao.root.r1 - SINUS_FLARE.tol - SINUS_FLARE.k * Math.max(0, hq - SINUS_FLARE.h0)) / Math.sqrt(1 + SINUS_FLARE.k * SINUS_FLARE.k);
      d = smax(d, lim, 0.04);
    }
  }
  let da = 1e9;
  for (const s of ao.ascSegs) da = Math.min(da, sdRoundCone(x, y, z, s.a[0], s.a[1], s.a[2], s.b[0], s.b[1], s.b[2], s.r1, s.r2));
  d = smin(d, da, 0.4);
  // the sino-tubular ridge (a torus round the root axis) carved out of the lumen
  const g = ao.ridge, qx = x - g.c[0], qy = y - g.c[1], qz = z - g.c[2], h = qx * U_AO[0] + qy * U_AO[1] + qz * U_AO[2];
  const rad = Math.hypot(qx - h * U_AO[0], qy - h * U_AO[1], qz - h * U_AO[2]);
  d = ssub(d, Math.hypot(rad - g.R, h) - g.r, STJ_RIDGE.k);
  return d;
}
function dAOarchDTA(x, y, z, A) {
  const ao = A.ao;
  // (the arch is one tube sampled finely along its curve: a plain union, so it keeps
  // its calibre; the head and neck branches flare into it with a small fillet)
  let d = 1e9;
  const nArch = ao.arch.length - ARCH_HEADS;
  for (let i = 0; i < nArch; i++) {
    const s = ao.arch[i];
    d = Math.min(d, sdCapsule(x, y, z, s[0][0], s[0][1], s[0][2], s[1][0], s[1][1], s[1][2], s[2]));
  }
  d = dArchBranches(x, y, z, ao, d);
  return smin(d, dDTA(x, y, z, A), 0.6);
}
// the head and neck branches (proximal and distal capsules, ao.archBranch)
// flaring into the arch tube with a small fillet
function dArchBranches(x, y, z, ao, d) {
  for (const s of ao.archBranch) d = smin(d, sdCapsule(x, y, z, s[0][0], s[0][1], s[0][2], s[1][0], s[1][1], s[1][2], s[2]), 0.3);
  return d;
}
function dAOlumen(x, y, z, A) { return Math.min(dAOroot(x, y, z, A), dAOarchDTA(x, y, z, A)); }
function dPAlumen(x, y, z, A) {
  const pa = A.pa;
  let d = sdRoundCone(x, y, z, pa.main.a[0], pa.main.a[1], pa.main.a[2], pa.main.b[0], pa.main.b[1], pa.main.b[2], pa.main.r1, pa.main.r2);
  for (const seg of pa.branch) d = smin(d, sdCapsule(x, y, z, seg[0][0], seg[0][1], seg[0][2], seg[1][0], seg[1][1], seg[1][2], seg[2]), 0.4);
  // the two great arteries touch but never share a lumen (walls between them)
  if (d < 1.0) {
    const t = A.ao.wall + pa.wall + 0.1 - d, noRoot = far(AT.ROOT, t), noArch = far(AT.ARCH, t);
    if (!noRoot || !noArch) d = ssub(d, Math.min(noRoot ? 1e9 : dAOroot(x, y, z, A), noArch ? 1e9 : dAOarchDTA(x, y, z, A)) - A.ao.wall - pa.wall, 0.1);
  }
  return d;
}
function dPap(x, y, z, A, dlv = null) {
  let d = 1e9;
  for (const p of A.pap) {
    let dm = sdRoundCone(x, y, z, p.a[0], p.a[1], p.a[2], p.b[0], p.b[1], p.b[2], p.rb, p.rt);
    // broad base: below PAP.filTop of its height the muscle is filleted into the
    // endocardium (a smooth union with the wall), so it rises from the wall with
    // no blood crevice beside or behind it; the upper body and head stay free
    if (dm < PAP.fillet && PAP.fillet > 0) {
      const ab = [p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]];
      const t = ((x - p.a[0]) * ab[0] + (y - p.a[1]) * ab[1] + (z - p.a[2]) * ab[2]) / (ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2]);
      let ft = p.filTop ?? PAP.filTop;
      const wb = p.web;
      if (wb) {                                                 // the web: a higher fillet on one wall-facing sector
        const ox = x - (p.a[0] + ab[0] * t), oz = z - (p.a[2] + ab[2] * t), on = Math.hypot(ox, oz);
        const hw = wb.half[0] + (wb.half[1] - wb.half[0]) * smoothstep(PAP.webT[0], PAP.webT[1], t);
        if (on > 1e-6) ft += (wb.top - ft) * smoothstep(Math.cos(hw + PAP.webEdge), Math.cos(hw), (ox * wb.u[0] + oz * wb.u[1]) / on);
      }
      const kf = PAP.fillet * (1 - smoothstep(ft, ft + PAP.filFade, t));
      if (kf > 0.02) {
        if (dlv == null) dlv = dLVlumen(x, y, z, A);
        if (dlv < 0) {                                          // (fills blood only: the wall stays wall)
          const h = Math.max(kf - Math.abs(dm + dlv), 0) / kf;  // quadratic blend: fills a cleft up to ~kf / 2 wide
          dm = Math.min(dm, -dlv) - h * h * kf * 0.25;
        }
      }
    }
    const r = p.root; if (r) dm = smin(dm, sdRoundCone(x, y, z, r.a[0], r.a[1], r.a[2], r.b[0], r.b[1], r.b[2], r.rb, r.rt), 0.35);
    d = Math.min(d, dm);
  }
  return d;
}
function dMod(x, y, z, A, drv) {
  const m = A.mod;
  let d = sdCapsule(x, y, z, m.a[0], m.a[1], m.a[2], m.b[0], m.b[1], m.b[2], m.r);
  const p = A.rvPap;
  if (p) d = smin(d, sdCapsule(x, y, z, p.a[0], p.a[1], p.a[2], p.b[0], p.b[1], p.b[2], p.r, p.rt ?? p.r * 0.6), 0.35);
  // the web between the band's septal part and the anterior muscle's root: a sheet
  // RV_WEB cm thick in their plane, inside the angle they make at the junction
  const w = A.rvWeb;
  if (w) {
    const px = x - w.j[0], py = y - w.j[1], pz = z - w.j[2];
    const h = Math.abs(px * w.n[0] + py * w.n[1] + pz * w.n[2]) - RV_WEB * 0.5;
    if (h < 0.4) {
      const ps = px * w.s[0] + py * w.s[1] + pz * w.s[2], pr = px * w.r[0] + py * w.r[1] + pz * w.r[2];
      const al = (ps - w.c * pr) * w.k, be = (pr - w.c * ps) * w.k;       // along the band / along the root
      d = smin(d, Math.max(h, -al * w.sin, -be * w.sin, Math.hypot(px, py, pz) - w.lim), 0.2);
    }
  }
  const q = A.rvPapP;
  if (q) {
    // (filleted to the wall it lies on, as the LV muscles are: the blend fills the
    // cleft under its flank up to ~PPM_FILLET / 2 wide, so a plane that skims the
    // muscle shows a hill on the wall and not a detached sliver)
    let dq = sdCapsule(x, y, z, q.a[0], q.a[1], q.a[2], q.b[0], q.b[1], q.b[2], q.r, q.rt);
    if (drv < 0 && dq < PPM_FILLET) {
      const h = Math.max(PPM_FILLET - Math.abs(dq + drv), 0) / PPM_FILLET;
      dq = Math.min(dq, -drv) - h * h * PPM_FILLET * 0.25;
    }
    d = Math.min(d, dq);
  }
  return d;
}

// ---- walls -------------------------------------------------------------------
// Myocardial + atrial shell only (no great vessels). Used as the 3D muscle
// surface so the aorta/PA render as distinct vessel meshes. Computed in two
// parts so the classifier can also use the CORE (chambers and appendages,
// without the venous tubes) as the surface the pericardial sac wraps.
const _myo = { core: 0, all: 0 };
function myoParts(x, y, z, A) {
  if (_B === null) { _myoAt.A = null; return myoPartsAt(x, y, z, A); }
  if (_myoAt.x !== x || _myoAt.y !== y || _myoAt.z !== z || _myoAt.A !== A) { myoPartsAt(x, y, z, A); _myoAt.x = x; _myoAt.y = y; _myoAt.z = z; _myoAt.A = A; }
  return _myo;
}
function myoPartsAt(x, y, z, A) {
  let d;
  // RV free wall = RV lumen inflated (the septum is the LV's own wall)
  if (_B !== null && _B[_o + AT.LV_EPI] > _B[_o + AT.RV_WALL]) {
    d = rvBodyD(x, y, z, A, A.rvWall);                               // (the nearer of the two first: the union is the same either way round)
    if (!far(AT.LV_EPI, d + 0.3)) d = smin(lvEpi(x, y, z, A), d, 0.3);
  } else {
    d = lvEpi(x, y, z, A);
    if (!far(AT.RV_WALL, d + 0.3)) d = smin(d, rvBodyD(x, y, z, A, A.rvWall), 0.3);
  }
  // atrial walls (thin), with their appendages, veins and the septum — each behind
  // a cheap bound on its ellipsoid since this runs for every sample.
  // Each atrial wall stops at the interatrial septal plane (the other atrium's
  // wall — or the septum itself — continues across it), so the part of an
  // atrial ellipsoid that the septum cuts away leaves no phantom muscle behind.
  let tubes = 1e9;
  // (an atrium whose walls and veins all lie clear of the wall found so far is left out)
  const noLA = far(AT.LA_WALL, d + 0.4) && far(AT.PV, d + 0.5), noRA = far(AT.RA_WALL, d + 0.4) && far(AT.RA_TUBES, d + 0.4);
  let la = noLA ? 1e9 : sdAtrium(x, y, z, A.la, 0.22);
  const ra = noRA ? 1e9 : sdAtrium(x, y, z, A.ra, 0.22);
  // (the LA wall also covers the mitral inflow funnel, which bulges beyond the
  // chamber ellipsoid at the annulus: no blood touches the pericardium there)
  if (la < 1.5) la = smin(la, laInflow(x, y - mitralLift(x, y, z, A), z, A) - 0.22, 0.6);
  // (the tip of the tubular appendage lies up to ~4 cm from the body's surface:
  // beyond the 3.2 cm bound its wall, and the pericardium over it, were cut off)
  // (a sphere round the appendage first: this runs for every sample)
  let dAp = 1e9;
  if (la >= 3.2 && !noLA) {
    const aa = A.la.aa, p0 = aa[0].a, p1 = aa[aa.length - 1].b;
    const cx = 0.5 * (p0[0] + p1[0]) - x, cy = 0.5 * (p0[1] + p1[1]) - y, cz = 0.5 * (p0[2] + p1[2]) - z;
    const R = 0.5 * Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) + 2.6;
    if (cx * cx + cy * cy + cz * cz < R * R) dAp = dAppendage(x, y, z, aa, 0.22) - 0.15;
  }
  const nearLA = la < 3.2 || dAp < 1.0;
  const sep = (nearLA || ra < 4.0) ? iasAt(x, y, z, A).s : 0;
  if (nearLA) {
    d = smin(d, smin(smax(la, sep - 0.02, 0.1), la < 3.2 ? dAppendage(x, y, z, A.la.aa, 0.22) - 0.15 : dAp, 0.35), 0.4);
    tubes = dPV(x, y, z, A) - 0.1;
  } else d = Math.min(d, la, dAp);
  if (ra < 4.0) {
    d = smin(d, smin(smax(ra, -sep - 0.02, 0.1), dAppendage(x, y, z, A.ra.aa, 0.3) - 0.15, 0.4), 0.4);
    const v = A.svc, iv = A.ivc;
    tubes = Math.min(tubes, dSVC(x, y, z, v, 0.1));
    tubes = Math.min(tubes, sdCapsule(x, y, z, iv.a[0], iv.a[1], iv.a[2], iv.b[0], iv.b[1], iv.b[2], iv.r + 0.1));
    // (the sinus venarum and the caval funnels carry the RA wall with them)
    const sv = A.ra.sv, c = A.ra.c;
    let sw = sdRoundCone(x, y, z, iv.a[0], iv.a[1], iv.a[2], v.a[0], v.a[1], v.a[2], iv.r * 1.1 + 0.18, v.r * 0.9 + 0.18);
    sw = Math.min(sw, sdCapsule(x, y, z, sv.a[0], sv.a[1], sv.a[2], sv.b[0], sv.b[1], sv.b[2], sv.r + 0.18));
    sw = Math.min(sw, sdRoundCone(x, y, z, v.a[0], v.a[1], v.a[2], c[0], c[1], c[2], v.r * 0.85 + 0.18, 1.18));
    const fl = A.ra.svcFlare;
    sw = Math.min(sw, sdRoundCone(x, y, z, fl.a[0], fl.a[1], fl.a[2], fl.b[0], fl.b[1], fl.b[2], v.r + 0.18, CAVA.flareR + 0.18));
    tubes = Math.min(tubes, smax(sw, -sep - 0.02, 0.1));
  } else d = Math.min(d, ra);
  // coronary sinus wall in the posterior AV groove
  if (!far(AT.CS, d + 0.5)) tubes = Math.min(tubes, dCS(x, y, z, A, 0.1));
  _myo.core = d;
  _myo.all = smin(d, tubes, 0.4);
  return _myo;
}
export function myoDist(x, y, z, A) { return myoParts(x, y, z, A).all; }

// Whole-heart epicardial surface including the great-vessel walls up to the
// pericardial reflection (used for the pericardium and effusion).
export function epiDist(x, y, z, A) {
  let d = myoParts(x, y, z, A).core;
  if (!far(AT.ROOT, d + 0.4 + A.ao.wall)) d = smin(d, dAOroot(x, y, z, A) - A.ao.wall, 0.4);
  if (!far(AT.PA, d + 0.4 + A.pa.wall)) d = smin(d, dPAlumen(x, y, z, A) - A.pa.wall, 0.4);
  return d;
}

// ---- pericardial reflections and sinuses (review 12) --------------------------
// The fibrous (parietal) sac does not follow the great vessels out of the chest:
// it reflects onto the ascending aorta ~1 cm below the innominate artery, onto
// the pulmonary trunk at its bifurcation (the right and left pulmonary arteries
// are extrapericardial beyond their first centimetre), onto ~2 cm of the SVC,
// and onto the pulmonary-vein ostia and the IVC at the atrial walls (the venous
// tubes pierce it, they are not wrapped).
export const PERI_REFLECT = { paBranch: 1.0, svc: 2.0, sac: 0.3 };   // (sac: the drawn 3D sac lies 3 mm outside this field's zero)
// Distance to the heart as the PARIETAL SAC wraps it: the epicardium of the four
// chambers, the aortic root and ascending aorta, the pulmonary trunk with the
// first centimetre of each branch, and the intrapericardial SVC. Kept apart from
// epiDist (the visceral surface every wall is drawn from) and from the effusion's
// visceralDist: this one only says where the sac is.
export function parietalSacDist(x, y, z, A) {
  let d = myoParts(x, y, z, A).core;
  d = smin(d, dAOroot(x, y, z, A) - A.ao.wall, 0.4);
  const pa = A.pa, bif = pa.main.b;
  let dp = sdRoundCone(x, y, z, pa.main.a[0], pa.main.a[1], pa.main.a[2], bif[0], bif[1], bif[2], pa.main.r1, pa.main.r2);
  // the branches as far as the reflection: each one clipped by a sphere about the bifurcation
  let db = 1e9;
  for (const seg of pa.branch) db = Math.min(db, sdCapsule(x, y, z, seg[0][0], seg[0][1], seg[0][2], seg[1][0], seg[1][1], seg[1][2], seg[2]));
  // (the drawn sac, PERI_REFLECT.sac outside, then closes 1 cm beyond the trunk)
  const reach = Math.hypot(x - bif[0], y - bif[1], z - bif[2]) - (pa.main.r2 + PERI_REFLECT.paBranch - PERI_REFLECT.sac - pa.wall);
  dp = smin(dp, Math.max(db, reach), 0.3);
  d = smin(d, dp - pa.wall, 0.4);
  // the SVC for its last ~2 cm above the cavo-atrial junction
  const sv = A.svc, ax = [sv.b[0] - sv.a[0], sv.b[1] - sv.a[1], sv.b[2] - sv.a[2]], al = Math.hypot(ax[0], ax[1], ax[2]) || 1;
  const k = Math.min(1, PERI_REFLECT.svc / al), e = [sv.a[0] + ax[0] * k, sv.a[1] + ax[1] * k, sv.a[2] + ax[2] * k];
  d = smin(d, sdCapsule(x, y, z, sv.a[0], sv.a[1], sv.a[2], e[0], e[1], e[2], sv.r + 0.15), 0.3);
  return d;
}
// The transverse sinus: the passage of the pericardial space behind the two
// great arteries and in front of the atria (the classic TEE site of fluid, and
// of a pseudo-abscess, beside the aortic root). Returns the two wall distances
// of a point: `art` to the outer wall of the aortic root / ascending aorta or
// pulmonary trunk, `atr` to the atrial epicardium; a point is IN the sinus when
// both are positive, the nearest chamber is an atrium and art + atr is less
// than the width the sinus is distended to.
const _ts = { art: 0, atr: 0, atrial: false };
// (width: what the caller compares art + atr with. Once the answer to "in the sinus?" is
// no, whatever the rest, the rest is not worked out: `atrial` false says so.)
export function transverseSinus(x, y, z, A, width = Infinity) {
  if (!seek(x, y, z, A)) return transverseSinusAt(x, y, z, A, Infinity);
  try { return transverseSinusAt(x, y, z, A, width); } finally { _B = null; }
}
function transverseSinusAt(x, y, z, A, width) {
  const pa = A.pa;
  _ts.atrial = false; _ts.atr = 1e9; _ts.art = 1e9;
  const some = _B !== null && width < Infinity;
  if (some && ((far(AT.ROOT, width + A.ao.wall) && far(AT.PA, width + pa.wall)) || far(AT.CORE, width))) return _ts;
  const dtr = sdRoundCone(x, y, z, pa.main.a[0], pa.main.a[1], pa.main.a[2], pa.main.b[0], pa.main.b[1], pa.main.b[2], pa.main.r1, pa.main.r2) - pa.wall;
  _ts.art = Math.min(dAOroot(x, y, z, A) - A.ao.wall, dtr);
  if (_ts.art > 2) return _ts;
  if (some) {
    if (!(_ts.art > 0) || _ts.art >= width) return _ts;
    const atr = myoParts(x, y, z, A).core;
    if (!(atr > 0) || _ts.art + atr >= width) return _ts;
  }
  const dat = Math.min(dLAlumen(x, y, z, A), dRAlumen(x, y, z, A));
  _ts.atrial = dat < Math.min(dLVlumen(x, y, z, A), dRVlumen(x, y, z, A));
  _ts.atr = myoParts(x, y, z, A).core;
  return _ts;
}

// The visceral envelope an effusion is measured from: the epicardium plus the
// coronary sinus with its wall and a sheath of AV-groove fat. The CS lies deep to
// the visceral pericardium against the LV and LA, so fluid starts outside it and
// never opens up between the CS and the heart.
// (reach: a caller who only asks whether the distance is below this gets 1e9 where it
// cannot be; below it the distance is exact.)
export function visceralDist(x, y, z, A, reach = Infinity) {
  if (!seek(x, y, z, A)) return visceralAt(x, y, z, A);
  try { return far(AT.ENVELOPE, reach) ? 1e9 : visceralAt(x, y, z, A); } finally { _B = null; }
}
function visceralAt(x, y, z, A) {
  const d = epiDist(x, y, z, A);
  return far(AT.CS, d + 0.3 + 0.35) ? d : smin(d, dCS(x, y, z, A, 0.35), 0.3);
}

// Distance to a named blood pool (for 3D chamber surfaces).
// the arch (with its head and neck branches) and the descending aorta apart
function dArchHeads(x, y, z, A) {
  const ao = A.ao, nArch = ao.arch.length - ARCH_HEADS;
  let d = 1e9;
  for (let i = 0; i < nArch; i++) {
    const s = ao.arch[i];
    d = Math.min(d, sdCapsule(x, y, z, s[0][0], s[0][1], s[0][2], s[1][0], s[1][1], s[1][2], s[2]));
  }
  return dArchBranches(x, y, z, ao, d);
}
// the posterior mediastinal bed behind the atria that the oesophagus occupies
// (POST_BED_TOP down to the aorta behind the LA), right of and in front of the
// descending aorta
function dPostBed(x, y, z, A) {
  const t = A.ao.dta, q = POST_BED_TOP;
  return sdCapsule(x, y, z, q[0], q[1], q[2], t.a[0], t.a[1], t.a[2], t.r);
}
function dDTA(x, y, z, A) {
  const t = A.ao.dta, m = t.mid || t.top;
  return Math.min(sdCapsule(x, y, z, t.a[0], t.a[1], t.a[2], t.b[0], t.b[1], t.b[2], t.r),
    sdCapsule(x, y, z, t.top[0], t.top[1], t.top[2], m[0], m[1], m[2], t.r),
    sdCapsule(x, y, z, m[0], m[1], m[2], t.a[0], t.a[1], t.a[2], t.r));
}
export function lumenDist(x, y, z, A, which) {
  switch (which) {
    case 'LV': return dLVlumen(x, y, z, A);
    case 'RV': return dRVlumen(x, y, z, A);
    case 'LA': return dLAlumen(x, y, z, A);
    case 'LA_BODY': return dLAlumen(x, y, z, A, true);
    case 'LA_NOFOLD': return dLAlumen(x, y, z, A, false, false);     // (without the coumadin ridge)
    case 'LAA': return dAppendage(x, y, z, A.la.aa, 0.22);            // the appendage tube alone
    case 'PV': return dPV(x, y, z, A);                                 // the four vein tubes alone
    case 'LV_EPI': return lvEpi(x, y, z, A);                           // LV epicardium (wall + cavity)
    case 'PAP': return dPap(x, y, z, A);                               // the LV papillary muscles
    case 'RA': return dRAlumen(x, y, z, A);
    case 'RA_NOFOLD': return dRAlumen(x, y, z, A, false);         // (without the crista / Eustachian folds)
    case 'AO': return dAOlumen(x, y, z, A);
    case 'AOROOT': return dAOroot(x, y, z, A);
    case 'PA': return dPAlumen(x, y, z, A);
    case 'CS': return dCS(x, y, z, A, 0);
    // (for the 3D panel: the arch with its head and neck branches, the descending
    // thoracic aorta, the cavae, the left brachiocephalic vein, the coronaries)
    case 'ARCH': return dArchHeads(x, y, z, A);
    case 'DESC': return dDTA(x, y, z, A);
    case 'SVC': return dSVC(x, y, z, A.svc, 0);
    case 'IVC': { const v = A.ivc; return sdCapsule(x, y, z, v.a[0], v.a[1], v.a[2], v.b[0], v.b[1], v.b[2], v.r); }
    case 'BCV': return dBCV(x, y, z, A);
    case 'CORONARY': return dCoronary(x, y, z, A, 0, 0.5);       // (exact within 0.5 cm of a vessel)
  }
  return 1e9;
}

// ---- extracardiac: diaphragm, liver, hepatic veins -------------------------
// Height along the body-inferior axis of the diaphragm below the heart, with
// its two cupolae. Positive = below the diaphragm. The central tendon is pressed
// down by the heart; the domes rise on either side of it, the right (over the
// liver) higher than the left.
function domeRise(l) { return (l < 0 ? 0.02 : 0.012) * l * l; }
// Behind the heart the diaphragm slopes down toward its crura (the posterior
// costophrenic recesses run far lower than the central tendon), so the lower lobes
// and the posterior mediastinum, not the liver and stomach, lie behind the LV
// inferolateral wall where the parasternal beams run on. The sheet falls
// DIAPH_POST[1] cm per cm of body-posterior distance beyond DIAPH_POST[0] (cm),
// easing in over DIAPH_POST[2] cm.
const DIAPH_POST = [0.0, 1.0, 1.5];
function postFall(p) {
  const u = p - DIAPH_POST[0], w = DIAPH_POST[2];
  return DIAPH_POST[1] * (u <= 0 ? 0 : u < w ? u * u / (2 * w) : u - w / 2);
}
function belowDiaphragm(x, y, z) {
  const h = x * DIAPH_N[0] + y * DIAPH_N[1] + z * DIAPH_N[2] - diaphH();
  const l = x * BL[0] + y * BL[1] + z * BL[2] - MIDLINE;
  const p = x * BP[0] + y * BP[1] + z * BP[2];
  return h + domeRise(l) - postFall(p);                         // a lateral point sits deeper under the dome
}
// Diaphragm lift. The diaphragm is one continuous sheet, so its local rise
// under the heart is a HEIGHT FIELD over the diaphragm plane: for each column,
// how far above the dome the (end-diastolic) pericardial sac bottoms out, when
// that is within DIAPH_WRAP. The field is smoothed so the sheet curves up to
// the heart and back down to its dome. Built once, on first use.
let _lift = null;
const LIFT = { n: 41, span: 12.0 };
const LIFT_POST = [0.5, 3.0];                       // body-posterior span over which the lift fades (cm)
function buildLift() {
  const A = anatomyParams(0, 0, {}, null, 0);
  const N = DIAPH_N, u1 = unit(cross(N, Math.abs(N[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), u2 = cross(N, u1);
  const n = LIFT.n, step = 2 * LIFT.span / (n - 1);
  const c0 = mad([-1.0, -3.0, 0], N, diaphH() - dot([-1.0, -3.0, 0], N)); // heart centre on the plane
  const raw = new Float32Array(n * n);
  const sacAt = (p) => epiDist(p[0], p[1], p[2], A) - (PERI.gap + PERI.thick + 0.02);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const base = mad(mad(c0, u1, -LIFT.span + i * step), u2, -LIFT.span + j * step);
      let lift = 0;
      for (let t = 0; t <= DIAPH_WRAP; t += 0.1) {     // up from the dome plane (-N is up)
        const p = mad(base, N, -t);
        const l = dot(p, BL) - MIDLINE;
        const dome = domeRise(l);                      // the dome's own rise here
        if (t < dome) continue;
        if (sacAt(p) < 0) { lift = t - dome + 0.1; break; }    // just meets the sac
      }
      // The sheet meets the heart's diaphragmatic surface, not its back: posterior
      // to the AV groove the diaphragm falls away to its crura and the lower lobes
      // fill the costophrenic recesses, so the lift fades out over LIFT_POST, and
      // the liver does not ride up behind the RA and the LV inferolateral wall
      // (where the parasternal beams run on into the posterior mediastinum)
      raw[i * n + j] = lift * (1 - smoothstep(LIFT_POST[0], LIFT_POST[1], dot(base, BP)));
    }
  }
  // bridge narrow clefts (the interatrial groove, the AV grooves): a column may not
  // rise far above its neighbours, so the sheet meets the heart's broad inferior
  // surface without climbing up into the grooves between the chambers
  {
    const rr = 2, cp = raw.slice();
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if (!(cp[i * n + j] > 0)) continue;
      let mn = cp[i * n + j];
      for (let a = -rr; a <= rr; a++) for (let b = -rr; b <= rr; b++) {
        const ii = i + a, jj = j + b;
        if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
        const v = cp[ii * n + jj];
        if (v > 0 && v < mn) mn = v;
      }
      raw[i * n + j] = Math.min(cp[i * n + j], mn + 3.0);
    }
  }
  // smooth: separable Gaussian (sigma ~1.2 cm), keeping full contact under the heart
  const sig = 1.2 / step, R = Math.ceil(2.5 * sig), k = [];
  for (let t = -R; t <= R; t++) k.push(Math.exp(-t * t / (2 * sig * sig)));
  const ks = k.reduce((a, b) => a + b, 0);
  const tmp = new Float32Array(n * n), sm = new Float32Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    let a = 0; for (let t = -R; t <= R; t++) { const jj = Math.min(n - 1, Math.max(0, j + t)); a += raw[i * n + jj] * k[t + R]; }
    tmp[i * n + j] = a / ks;
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    let a = 0; for (let t = -R; t <= R; t++) { const ii = Math.min(n - 1, Math.max(0, i + t)); a += tmp[ii * n + j] * k[t + R]; }
    sm[i * n + j] = Math.max(raw[i * n + j], a / ks > raw[i * n + j] ? Math.min(a / ks, DIAPH_WRAP) : raw[i * n + j]);
  }
  _lift = { u1, u2, c0, step, map: sm };
}
function diaphragmLift(x, y, z) {
  if (!_lift) buildLift();
  const L = _lift, n = LIFT.n;
  const dx = x - L.c0[0], dy = y - L.c0[1], dz = z - L.c0[2];
  const fi = (dx * L.u1[0] + dy * L.u1[1] + dz * L.u1[2] + LIFT.span) / L.step;
  const fj = (dx * L.u2[0] + dy * L.u2[1] + dz * L.u2[2] + LIFT.span) / L.step;
  if (fi < 0 || fj < 0 || fi >= n - 1 || fj >= n - 1) return 0;
  const i = fi | 0, j = fj | 0, a = fi - i, b = fj - j, m = L.map;
  return (m[i * n + j] * (1 - a) + m[(i + 1) * n + j] * a) * (1 - b) +
         (m[i * n + j + 1] * (1 - a) + m[(i + 1) * n + j + 1] * a) * b;
}
// Height below the (lifted) diaphragm sheet, + inferior: for audits and tools.
export function diaphragmBelow(x, y, z) { return belowDiaphragm(x, y, z) + diaphragmLift(x, y, z); }
// Stomach (fundus and upper body): signed distance from its lumen surface, in body
// left / posterior / below-diaphragm coordinates (the gastric wall is the shell
// 0 < d < GASTRIC.t). The same ellipsoid hollows the liver's gastric impression.
// h is measured below the dome sheet WITHOUT its local lift round the sac (that
// drape falls off steeply beside the heart and would bend the organ into a
// straight-sided wedge); the stomach is classified only below the lifted sheet.
// Review 13 (TEE-4): the fundus ellipsoid (which carries the TG mid contact under
// the inferior wall) is joined smoothly to the cardia, a short tube from the
// hiatus where the oesophagus ends (GASTRIC_BODY.hiatus, views.js TEE_GEJ), and to
// the gastric body (GASTRIC_BODY.tube), which runs down and forward along the
// greater curvature and rises into a rounded lumen beneath the LV apex on the
// continued LVOT axis (GASTRIC_BODY.deep): the deep transgastric station. The body
// lumen keeps GASTRIC_BODY.gap below the (lifted) diaphragm sheet, so the gastric
// wall and then the diaphragm lie between the probe and the heart.
// (x, y, z omitted: the fundus alone, for the liver's gastric impression of old.)
function dStomach(l, p, h, x, y, z) {
  const S = LIV_LOBE.stomach;
  let d = sdEllipsoid(l, p, h, S.c[0], S.c[1], S.c[2], S.r[0], S.r[1], S.r[2]);
  if (x === undefined) return d;
  const G = GASTRIC_BODY;
  let b = 1e9;
  for (const [a, c, ra, rc] of G.tube) b = Math.min(b, sdCapsule(x, y, z, a[0], a[1], a[2], c[0], c[1], c[2], ra, rc));
  b = smin(b, sdSphere(x, y, z, G.deep.c[0], G.deep.c[1], G.deep.c[2], G.deep.r), G.k);
  if (b < 3) b = Math.max(b, G.gap - (h + diaphragmLift(x, y, z)));
  d = smin(d, b, G.k);
  const [ca, cb, cr0, cr1] = G.cardia;
  return smin(d, sdCapsule(x, y, z, ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cr0, cr1), 0.5);
}
// the gas bubble: only the non-dependent cap of the fundus (the top GASTRIC_BODY.gas
// cm of the ellipsoid); the rest of the lumen holds fluid, which the beam crosses
function stomachGas(l, p, h) {
  const S = LIV_LOBE.stomach;
  return h < S.c[2] - S.r[2] + GASTRIC_BODY.gas && sdEllipsoid(l, p, h, S.c[0], S.c[1], S.c[2], S.r[0], S.r[1], S.r[2]) < 0;
}
export function stomachDist(x, y, z) {
  return dStomach(x * BL[0] + y * BL[1] + z * BL[2] - MIDLINE, x * BP[0] + y * BP[1] + z * BP[2], belowDiaphragm(x, y, z), x, y, z);
}

// Liver: right-upper-quadrant solid organ beneath the diaphragm whose left lobe
// crosses the midline under the heart — the subcostal acoustic window.
function dLiver(x, y, z, h, hRaw) {
  if (h < -1) return -h;
  const l = x * BL[0] + y * BL[1] + z * BL[2] - MIDLINE;        // + left
  const p = x * BP[0] + y * BP[1] + z * BP[2];                   // + posterior
  // A smooth organ: its dome is the diaphragm; the rest is bounded by a large
  // ellipsoid centred right of the midline — ~20 cm across (the left lobe
  // tapering as it crosses under the heart), ~16 cm AP, ~14 cm tall below the
  // dome. (Its anterior-superior shoulder reaches up to the diaphragm under the
  // RV and the apex, so on the subcostal four-chamber view the RV free wall lies
  // on the liver from the tricuspid hinge to the RV apex, with no echo-free band
  // between the capsule and the pericardium.)
  const ell = sdEllipsoid(l, p, h, -1.0, -1.0, 6.0, 11.5, 10.0, 10.0);
  // The left lobe is a thin anterior wedge (its posterior face ~1.5 cm in front
  // of the heart's diaphragmatic surface at the midline, so the parasternal
  // short-axis and RV inflow far fields, which run on below the RV inferior wall,
  // reach the posterior mediastinum and not a wedge of liver). Left of the midline its visceral
  // face is hollowed by the stomach (the gastric impression) and its lower edge
  // rises toward the dome, so it tapers to a rounded tip under the apex instead
  // of filling the space behind the heart (seen edge-on from the parasternal
  // windows as a straight wall of liver). All faces are curved, so no imaging
  // plane cuts them in a straight line.
  const Q = LIV_LOBE, lp = l > 0 ? l : 0;
  const stom = dStomach(l, p, hRaw, x, y, z) - GASTRIC.t - 0.25;   // outside the wall and a gap
  const pk = l < 0 ? Q.pkR : Q.pk;
  const back = (p + pk * l + Q.pc * lp * lp - Q.p0) / Math.hypot(1, pk + 2 * Q.pc * lp);
  const low = (h + Q.hk * l + Q.hc * lp * lp - Q.h0) / Math.hypot(1, Q.hk + 2 * Q.hc * lp);
  return smax(smax(smax(smax(0.1 - h, ell, 1.5), back, 1.2), low, 1.2), -stom, 0.8);
}
// left-lobe faces (body l / p / below, cm): posterior p < p0 - pk*l - pc*l^2 and
// inferior h < h0 - hk*l - hc*l^2 (l > 0 for the quadratic terms; right of the
// midline the posterior face falls back at pkR per cm, so the caudate lobe still
// wraps the IVC and the hepatic-vein confluence); the stomach
// (fundus and body under the left dome) as an ellipsoid the lobe wraps around
const LIV_LOBE = {
  p0: -1.5, pk: 0.6, pkR: 3.0, pc: 0.06, h0: 9.5, hk: 0.5, hc: 0.05,
  // lumen: fundus/upper body ~4 x 4 x 5 cm under the left dome, lateral to the
  // left lobe and entirely left of the midline (wall included), not spread behind
  // the LV; its upper surface carries the TG contact (GASTRIC.p, with the lumen
  // normal there close to GASTRIC.n). h: below the unlifted dome sheet. The left
  // lobe is a thin anterior wedge (back face p0) in front of it.
  stomach: { c: [4.0, 0.3, 2.68], r: [2.0, 2.0, 2.6] },
};
function dHepaticVeins(x, y, z, A) {
  const ivc = A.ivc;
  // three hepatic veins fanning into the IVC just below the diaphragm, their
  // confluence on the IVC axis 1 cm below the RA junction (so they open through
  // its wall ~1-2.5 cm below it). Each runs out through the liver obliquely:
  // the right vein laterally, the middle and left veins forward into the
  // anterior liver, so the middle vein lies in the subcostal IVC plane and is
  // seen joining the IVC's anterior wall there.
  const j = mad(mad(ivc.a, BODY_AX.I, HV_CONF), BL, HV_LEFT);   // (on the IVC's right-anterior wall)
  let d = 1e9;
  // the middle vein, the subcostal IVC landmark, is the widest (~1 cm at the
  // confluence) and runs forward and down (A/I ~ 0.6/0.8), slightly right, in
  // the subcostal IVC plane, ~4 cm in plane
  for (const [l, a, i, r1, r2, len] of HV_DEF) {
    const dir = unit(add(add(mul(BL, l), mul(BODY_AX.A, a)), mul(BODY_AX.I, i)));
    const e = mad(j, dir, len);
    d = Math.min(d, sdCapsule(x, y, z, j[0], j[1], j[2], e[0], e[1], e[2], r1, r2));
  }
  return d;
}
// The hepatic veins as segments (confluence a -> far end b, unit axis u, radii),
// for the flow field (hepatic-vein Doppler). Same construction as above.
export function hepaticVeinSegs(A) {
  const ivc = A.ivc;
  const j = mad(mad(ivc.a, BODY_AX.I, HV_CONF), BL, HV_LEFT);
  return HV_DEF.map(([l, a, i, r1, r2, len]) => {
    const u = unit(add(add(mul(BL, l), mul(BODY_AX.A, a)), mul(BODY_AX.I, i)));
    return { a: j, b: mad(j, u, len), u, r1, r2, len };
  });
}
const HV_CONF = 1.0, HV_LEFT = -0.25;
// right / middle / left hepatic veins: direction (L, A, I), radius at the
// confluence and at the far end, length (cm)
const HV_DEF = [[-0.7, 0.1, 0.5, 0.45, 0.22, 5.5], [-0.25, 0.6, 0.8, 0.5, 0.3, 5.5], [0.55, 0.4, 0.5, 0.45, 0.22, 5.5]];

// Tissue codes must match cardiac-model TISSUE (imported there). We return a
// small code + echogenicity; cardiac-model maps codes to its TISSUE enum.
export const BODY = {
  OUT: 0, MYO: 1, LV: 2, RV: 3, LA: 4, RA: 5, AO: 6, PAP: 10,
  PERI: 11, LIVER: 12, VESSELWALL: 13, FAT: 14, VEIN: 15, LUNG: 16,
};

// The pericardial sac: the parietal layer is a bright fibrous line hugging the
// heart and the proximal great vessels, ~2 mm thick, separated from the
// epicardium by a virtual space (which an effusion opens up). Epicardial fat sits
// in the AV and interventricular grooves.
export const PERI = { gap: 0.1, thick: 0.15 };
const PERI_SINUS = 1.4;                                  // widest gap between an atrium and a great artery with no parietal layer in it (cm)

// Classify a point as blood / myocardium / vessel / surrounding tissue (valves &
// effusion handled by the caller). Returns { code, echo }. `periOff` (>=0, cm)
// pushes the parietal pericardium outward — the effusion.
const _bc = { code: 0, echo: 0 };
const _farMyo = { core: 1e9, all: 1e9 };
function bc(code, echo) { _bc.code = code; _bc.echo = echo; return _bc; }

// ---- what cannot matter at a point is not worked out (cull/) ------------------
// _B, _o: the record of the cell the point lies in, while one of the functions below is
// answering for that point; null otherwise, and then every function here works everything
// out, as in EchoSim. far(i, d): structure i is nowhere in the cell nearer than d.
// A union smin(a, b, k) with b at least a + k is a, to the last bit, and a carving
// smax(a, -b, k) with b at least k - a is a: every test above and below is one of those
// two, or a comparison whose outcome is the same for any distance beyond the bound.
let _B = null, _o = 0, _near = null, _cells = null;
function far(i, d) { return _B !== null && _B[_o + i] >= d; }
function heartCells() {
  if (_cells) return _cells;
  // (these are worked out once, from a heart of their own, on first use: before any cell is)
  diaphragmLift(0, 0, 0); diaphH(); lungWindowLen();
  return (_cells = createHeartCells({ LVP, AO, U_AO, TV_R, TV_DIP, MV_W_MEAN, MV_W_CURTAIN, MV_INFLOW_HOLD, THICK_MOD, LVOT_MUSC, LA_INFLOW, LA_SEPT, ASD_FACE, LAA_LIP,
    CAVA, IAS_P, SINUS_SHEAR, SINUS_SHEAR0, ARCH_HEADS, POST_BED_TOP, SEPT_FADE, BASE_HOLD, BASE_SPH, PAP, PPM_FILLET, COR_SHEATH, COR_ENV_K, PERI }));
}
/** The store of cells, for tests and measurements. */
export { heartCells };
function seek(x, y, z, A) {
  if (!culling()) return false;
  const c = heartCells(), s = c.slotOf(A), at = c.cellAt(s, x, y, z);
  if (at === 0) return false;
  _B = s.rec; _o = at; _near = s.lists;
  return true;
}
// The last answers, each with the point and the heart it belongs to (several structures and,
// with an effusion, several passes ask for the same one at the same point).
const _epi = { x: NaN, y: 0, z: 0, A: null, d: 0 }, _root = { x: NaN, y: 0, z: 0, A: null, d: 0 }, _myoAt = { x: NaN, y: 0, z: 0, A: null };
const _bcAt = { x: NaN, y: 0, z: 0, A: null, periOff: 0, code: 0, echo: 0 };
export function bodyClassify(x, y, z, A, periOff = 0) {
  if (!seek(x, y, z, A)) return bodyClassifyAt(x, y, z, A, periOff);
  try {
    const m = _bcAt;
    if (m.x === x && m.y === y && m.z === z && m.A === A && m.periOff === periOff) return bc(m.code, m.echo);
    const b = bodyClassifyAt(x, y, z, A, periOff);
    m.x = x; m.y = y; m.z = z; m.A = A; m.periOff = periOff; m.code = b.code; m.echo = b.echo;
    return b;
  } finally { _B = null; }
}
function bodyClassifyAt(x, y, z, A, periOff) {
  // (1e9 stands for a structure that is too far away to matter)
  const noLV = far(AT.LV, 0.2), noRV = far(AT.RV, 0.2);
  const dlv = noLV ? 1e9 : dLVlumen(x, y, z, A);
  const drv = noRV ? 1e9 : dRVlumen(x, y, z, A);

  // papillary muscles & moderator band read as muscle inside the blood pool
  if (dlv < 0.2 && !far(AT.PAP, 0) && dPap(x, y, z, A, dlv) < 0) return bc(BODY.PAP, 0.7);
  if (drv < 0.2 && !far(AT.MOD, 0) && dMod(x, y, z, A, drv) < 0) return bc(BODY.PAP, 0.66);

  const noLA = far(AT.LA, 0.9), noRA = far(AT.RA, 0.9);
  const dla = noLA ? 1e9 : dLAlumen(x, y, z, A);
  const dra = noRA ? 1e9 : dRAlumen(x, y, z, A);
  // right-atrial ridges standing proud of the wall: the crista terminalis reads
  // as muscle (a classic pseudo-mass), the Eustachian valve as brighter fibrous
  // tissue. Gated on being in/near the RA so the tests cost nothing elsewhere.
  // (both are carved from the lumen by dRAlumen: painted only where they are wall)
  if (dra > 0 && dra < 0.3 && drv > 0) {
    if (dCrista(x, y, z, A) < 0) return bc(BODY.PAP, 0.68);
    if (dEustachian(x, y, z, A) < 0) return bc(BODY.PAP, 0.82);
  }
  // the LSPV/LAA ("warfarin") ridge, carved from the LA lumen (dLAlumen), so it is
  // wall continuous with the LA wall: its muscle reads bright (dense, folded wall)
  if (dla > 0 && dla < 0.3 && dlv > 0 && dRidge(x, y, z, A) < 0) return bc(BODY.PAP, 0.86);
  const wallMost = PERI.gap + periOff + FAT_PAD + PERI.thick + 0.3;       // (how near the epicardium the pericardium is looked for)
  const dao = Math.min(far(AT.ROOT, A.ao.wall) ? 1e9 : dAOroot(x, y, z, A), far(AT.ARCH, A.ao.wall) ? 1e9 : dAOarchDTA(x, y, z, A));
  const noPA = far(AT.PA, A.pa.wall), dpa = noPA ? 1e9 : dPAlumen(x, y, z, A);
  const dcs = far(AT.CS, Math.max(0.55, wallMost + 0.35)) ? 1e9 : dCS(x, y, z, A, 0);

  // nearest blood pool that we are inside
  let best = 0.0, code = BODY.OUT;
  if (dlv < best) { best = dlv; code = BODY.LV; }
  if (drv < best) { best = drv; code = BODY.RV; }
  if (dla < best) { best = dla; code = BODY.LA; }
  if (dra < best) { best = dra; code = BODY.RA; }
  if (dao < best) { best = dao; code = BODY.AO; }
  if (dpa < best) { best = dpa; code = BODY.AO; }
  if (dcs < best) { best = dcs; code = BODY.RA; }
  // (the innominate vein crosses above and in front of the head and neck
  // branches with tissue between: buildBCV keeps it clear, so no lumen is shared)
  if (code !== BODY.OUT) return bc(code, 0.03);
  // the innominate vein (outside every cardiac lumen; it ends in the SVC)
  const dbv = far(AT.BCV, 0.06) ? 1e9 : dBCV(x, y, z, A);
  if (dbv < 0) return bc(BODY.VEIN, 0.03);
  if (dbv < 0.06 && dra > 0.3) return bc(BODY.VESSELWALL, 0.35);

  // myocardium / vessel walls: inside the epicardial body but outside every lumen
  const noWall = far(AT.ALL, Math.max(1.5, wallMost));
  const m = noWall ? _farMyo : myoParts(x, y, z, A);
  // epicardial coronary arteries: arterial lumen, bright wall, a sheath of fat
  let dsh = 1e9;                                           // to the surface of a coronary's fat sheath
  // (deeper than -0.35 only round the root, where the proximal RCA's corridor is)
  if (m.all < 1.5 && (m.all > -0.35 || (m.all > -1.2 && (x - A.ao.valve[0]) ** 2 + (y - A.ao.valve[1]) ** 2 + (z - A.ao.valve[2]) ** 2 < 9))) {
    const cd = dCorSheath(x, y, z, A, COR_SHEATH + 0.3), dc = cd.dc;
    // (the proximal RCA's corridor, COR_PROX, runs through the infundibular wall
    // field where it abuts the right sinus: there lumen, wall and fat win)
    if (m.all > -0.35 || cd.prox) {
      dsh = cd.dsh;
      if (dsh < 0) {
        if (dc < 0) return bc(BODY.AO, 0.03);
        if (dc < 0.06) return bc(BODY.VESSELWALL, 0.5);
        if (m.all > -0.05 || cd.prox) return bc(BODY.FAT, 0.5);
      }
    }
  }
  // venous tubes (SVC, IVC, pulmonary veins, CS) have thin fibrous walls, not
  // muscle: a grazing cut through one must read as a faint line, not a solid mass
  if (m.all < 0) {
    if (m.core < 0.02) {
      // the fossa ovalis is a thin fibrous membrane (the valve of the foramen
      // ovale), not muscle like the limbus round it: fainter, so the thin fossa
      // stands out between the thick superior and inferior limbus
      if (dla < 0.4 && dra < 0.4) {
        const s = iasAt(x, y, z, A);
        // (echo 0.1: the renderer's own value for the fossa membrane, FOSSA_ECHO in
        // echo.js - a weak diffuse echo; its interface echo carries it, so it drops
        // out where the apical beam runs along it)
        if (s.f < 0.35 && Math.abs(s.s) < s.t + 0.15) return bc(BODY.VESSELWALL, 0.1);
      }
      return bc(BODY.MYO, 0.55);
    }
    // the hepatic veins open through the IVC wall (their confluence), not behind it
    if (dHepaticVeins(x, y, z, A) < 0) return bc(BODY.VEIN, 0.03);
    return bc(BODY.VESSELWALL, 0.35);
  }
  if (dao < A.ao.wall || dpa < A.pa.wall) return bc(BODY.VESSELWALL, 0.3);

  // pericardium: the parietal layer wraps the chambers, the aortic root and the
  // PA trunk (not the venous tubes, which pierce it); epicardial fat fills the
  // AV groove around the coronary sinus
  // The heart rests on the diaphragm: the fibrous pericardium is fused to its
  // central tendon, so the diaphragm (and the liver beneath it) rises to meet
  // the pericardial sac instead of leaving an echo-free wedge that would mimic
  // an effusion on subcostal views (see diaphragmLift).
  // the interatrial (Waterston's) groove between the two atria holds fat, never
  // diaphragm or liver, however deep it is at end-diastole
  if (m.core > 0 && dla + dra < 0.9) return bc(BODY.FAT, 0.45);
  const bRaw = belowDiaphragm(x, y, z), below = bRaw + diaphragmLift(x, y, z);
  // Anterior epicardial fat pad: a few mm of fat between the RV free wall and
  // the parietal pericardium, thickest anteriorly — the classic mimic of an
  // anterior effusion (it is granular, not echo-free, and does not track
  // posteriorly), so it lifts the pericardium off the heart only in front.
  let fp = 0;
  if (periOff === 0) {
    const ab = -((x - _HC[0]) * BP[0] + (y - _HC[1]) * BP[1] + (z - _HC[2]) * BP[2]);
    fp = FAT_PAD * smoothstep(1.2, 3.0, ab);
  }
  const off = PERI.gap + periOff + fp;
  if (fp > 0.02 && m.core > 0 && m.core < off - 0.02 && below < 0.1) return bc(BODY.FAT, 0.35);
  // With an effusion the coronary sinus stays tethered in its AV-groove fat: the
  // visceral envelope includes the CS + fat sheath, so the parietal layer (and the
  // fluid inside it) starts outside it and never runs between the CS and the heart
  if (periOff > 0 && dcs < 0.35) return bc(BODY.FAT, 0.62);
  const mCore = periOff > 0 ? Math.min(m.core, dcs - 0.35) : m.core;   // (m is shared scratch: keep it)
  if (below < 0.1 + periOff && (mCore < off + PERI.thick + 0.3 || (periOff === 0 && dsh < PERI.gap + PERI.thick))) {   // (an effusion sac bulges the tendon down)
    // (an artery beyond the epicardium found, and beyond PERI_SINUS, decides nothing here)
    const past = Math.max(mCore, PERI_SINUS);
    const dr = far(AT.ROOT, past + A.ao.wall) ? 1e9 : dAOroot(x, y, z, A) - A.ao.wall;
    const dp = noPA && !far(AT.PA, past + A.pa.wall) ? dPAlumen(x, y, z, A) - A.pa.wall : dpa - A.pa.wall;
    const epi = Math.min(mCore, dr, dp);
    // (not in the transverse sinus — the potential space squeezed between the
    // great arteries and the atria, where no parietal layer is seen)
    // nor in the interatrial groove between the two atria (only fat enters it)
    // (The sinus proper lies between the arteries and the ATRIA, and there the two
    // walls part further than between a ventricle and its own artery: the left
    // atrium and its appendage lie up to ~1.1 cm from the pulmonary trunk and its
    // bifurcation, and more in systole than in diastole. With one 0.7 cm limit a
    // 2 cm arc of 'pericardium' appeared in that pocket in systole and vanished
    // in diastole; PERI_SINUS is the limit where the nearest chamber is an atrium.)
    // The layer is a fixed ~1.5 mm in SPACE. The blended epicardial field is not
    // a true distance where two parts of the heart meet (its gradient drops on
    // the ridge between them), and a band of field values there is a thick slab
    // that swells and shrinks as the chambers beat — so the offset is measured
    // along the gradient (value / |grad|) before it is tested. (An effusion's
    // sac, pushed well off the heart, is left as it is: there the field is
    // smooth and the ridges would only break the parietal line.)
    // The coronaries and their fat lie under the visceral layer: the parietal
    // layer passes OUTSIDE a coronary's fat sheath, at the same offset from it as
    // from the bare epicardium. (Measured from the epicardium alone the line fell
    // inside the 4.5 mm sheath and was not drawn at all: wherever a coronary ran
    // in the imaging plane the pericardium had a gap, which opened and closed as
    // the vessel moved through the plane with the beat.)
    const sp = periOff === 0 ? dsh - PERI.gap : 1e9;       // (to the parietal surface over a sheath)
    // (asked only where the layer could be drawn at all; the nearest chamber only between
    // the two limits, and the distances left out above are worked out for it then)
    const la2 = () => (noLA ? dLAlumen(x, y, z, A) : dla), ra2 = () => (noRA ? dRAlumen(x, y, z, A) : dra), both = Math.max(mCore, Math.min(dr, dp));
    const squeezed = periOff === 0 && (sp < PERI.thick + COR_ENV_K || (epi > 0 && epi < off + PERI.thick)) && (both < 0.7 ||
      (both < PERI_SINUS && Math.min(la2(), ra2()) < Math.min(noLV ? dLVlumen(x, y, z, A) : dlv, noRV ? dRVlumen(x, y, z, A) : drv)) ||
      (!far(AT.LA, 2.0) && !far(AT.RA, 2.0) && la2() < 2.0 && ra2() < 2.0));
    // (review 13, TTE-10) The sac does not ring each sheath: near a coronary the
    // layer follows a smooth envelope of the bare epicardium and the sheaths (a
    // smooth union, COR_ENV_K), so it passes over a vessel as one gentle swell
    // instead of a bead with its own ring.
    if (sp < PERI.thick + COR_ENV_K && !squeezed && epi > 0) {
      const env = smin(epi / epiGrad(x, y, z, A, epi) - off, sp, COR_ENV_K);
      if (env > -0.02 && env < PERI.thick) return bc(BODY.PERI, 0.3);
      if (env <= -0.02 && sp < COR_ENV_K * 0.5) return bc(BODY.FAT, 0.5);   // (the swell is filled with fat)
    } else if (sp < PERI.thick && !squeezed) {
      if (sp > -0.02 && (epi >= off + PERI.thick || epi / epiGrad(x, y, z, A, epi) > off - 0.02)) return bc(BODY.PERI, 0.3);
    } else if (epi > 0 && epi < off + PERI.thick && !squeezed) {
      const en = periOff > 0 ? epi : epi / epiGrad(x, y, z, A, epi);
      if (en < off + PERI.thick && en > off - 0.02) return bc(BODY.PERI, 0.3);
    }
  }
  if (periOff === 0 && mCore < off && dcs < 0.55) return bc(BODY.FAT, 0.62);

  // below the diaphragm: the gastric fundus wall against the transgastric probe
  // (mucosa, dark muscularis, bright serosa), then liver parenchyma with its
  // hepatic veins and the IVC
  if (below > -0.4) {
    const liv = dLiver(x, y, z, below, bRaw);
    if (liv >= 0) {
      // the stomach, outside the liver and left of the midline only
      const lb = x * BL[0] + y * BL[1] + z * BL[2] - MIDLINE;
      if (lb > 0) {
        const pb = x * BP[0] + y * BP[1] + z * BP[2], gi = dStomach(lb, pb, bRaw, x, y, z);
        if (gi < 0) return stomachGas(lb, pb, bRaw) ? bc(BODY.LUNG, 0.9)   // swallowed gas in the fundal cap
          : bc(BODY.FAT, 0.06);                                     // gastric fluid elsewhere
        // the gut signature: echogenic mucosa, hypoechoic muscularis, echogenic serosa
        if (gi < GASTRIC.t) return gi < 0.12 || gi > 0.33 ? bc(BODY.VESSELWALL, gi < 0.12 ? 0.55 : 0.65) : bc(BODY.FAT, 0.3);
      }
    } else {
      const iv = A.ivc;
      if (sdCapsule(x, y, z, iv.a[0], iv.a[1], iv.a[2], iv.b[0], iv.b[1], iv.b[2], iv.r) < 0) return bc(BODY.VEIN, 0.03);
      if (dHepaticVeins(x, y, z, A) < 0) return bc(BODY.VEIN, 0.03);
      // Glisson capsule + diaphragm: one bright line at the liver surface,
      // fused with the parietal pericardium where the liver meets the heart.
      // Under the dome the line is the diaphragm itself (~2.5 mm); on the
      // visceral faces (gastric impression, lower edge) only the thin capsule.
      const cap = below < 0.4 ? 0.25 : below > 1.2 ? 0.1 : 0.25 - 0.15 * (below - 0.4) / 0.8;
      if (liv > -cap) return bc(BODY.PERI, 0.8);
      const fuse = PERI.gap + PERI.thick + 0.05;
      if (mCore < fuse && mCore / epiGrad(x, y, z, A, nearestOf(x, y, z, A, mCore)) < fuse) return bc(BODY.PERI, 0.8);
      return bc(BODY.LIVER, 0.42);
    }
  }
  // aerated lung: everywhere above the diaphragm beyond the mediastinal soft
  // tissue that invests the heart, except the posterior mediastinum (aorta,
  // oesophagus) and the two acoustic windows (the cardiac notch under the
  // parasternal window and the intercostal window over the apex)
  if (below < -0.5 && periOff === 0) {
    // (the lingula and left lung lie closer against the sac laterally, behind the
    // apex and the LV free wall, than in front of the heart)
    const gl = (x - _HC[0]) * BL[0] + (y - _HC[1]) * BL[1] + (z - _HC[2]) * BL[2];
    let gap = gl < 0 ? LUNG_GAP : gl > 2.5 ? LUNG_GAP_LAT : LUNG_GAP - (LUNG_GAP - LUNG_GAP_LAT) * gl / 2.5;
    // right of the RA the middle lobe lies beyond the anterior mediastinal fat and
    // the pericardial reflections over the RA and the caval junctions, not against
    // the RA wall (the ME bicaval far field is RA wall, pericardium and fat)
    // (only in front of the oesophagus: behind it the right lower lobe wraps the
    // hilum and fills the paravertebral gutter, out of every TEE and TTE sector)
    const lbR = x * BL[0] + y * BL[1] + z * BL[2] - MIDLINE, abP = -(x * BP[0] + y * BP[1] + z * BP[2]);
    if (lbR < RIGHT_LUNG_L + 1.0) gap = Math.max(gap, LUNG_GAP_RA * smoothstep(RIGHT_LUNG_L + 1.0, RIGHT_LUNG_L - 0.5, lbR) * smoothstep(-6.5, -4.5, abP));
    // (the mediastinal pleura follows the sac at a distance that varies with the
    // pericardial fat: the same lobulation as the rest of the lung margin)
    if (sacBeyond(x, y, z, A, gap, lbR, mCore, noWall) && isLung(x, y, z)) return bc(BODY.LUNG, 0.9);
  }
  return bc(BODY.OUT, 0);
}
// Is the sac (epicardium and great arteries) farther than the lobulated margin `gap`?
// left: the epicardium was left out as too far for everything before this.
function sacBeyond(x, y, z, A, gap, lb, mCore, left) {
  const swell = LUNG_LOBE.sac * LOBE_REACH, w = A.ao.wall, v = A.pa.wall;
  const lobed = () => Math.max(0.15, gap + LUNG_LOBE.sac * lungLobulation(lb, -(x * BP[0] + y * BP[1] + z * BP[2]), x * BS[0] + y * BS[1] + z * BS[2]));
  if (_B !== null) {
    // (the lobulation moves the margin by less than `swell`: only a sac within it needs the field)
    const most = Math.max(0.15, gap + swell), least = Math.max(0.15, gap - swell), core = left ? !far(AT.CORE, most) : mCore <= most;
    if (!left && mCore <= least) return false;
    if (!core && far(AT.ROOT, most + w) && far(AT.PA, most + v)) return true;
  }
  const g = lobed(), m = left && !far(AT.CORE, g) ? myoParts(x, y, z, A).core : mCore;
  return m > g && (far(AT.ROOT, g + w) || dAOroot(x, y, z, A) - w > g) && (far(AT.PA, g + v) || dPAlumen(x, y, z, A) - v > g);
}
// |grad| of the whole-heart epicardial field (chambers, aortic root, PA trunk)
// by forward differences, given its value e at the point; floored so a flat
// ridge reads as far from the surface rather than dividing by ~0.
// (The three points beside this one are asked with this point's cell: its bounds hold for
// them too, STEP_OUT in cull/cells.js.)
function epiGrad(x, y, z, A, e) {
  const h = 0.03;
  const f = (px, py, pz) => nearestOf(px, py, pz, A, myoParts(px, py, pz, A).core);
  const gx = f(x + h, y, z) - e, gy = f(x, y + h, z) - e, gz = f(x, y, z + h) - e;
  return Math.max(0.2, Math.sqrt(gx * gx + gy * gy + gz * gz) / h);
}
// the nearest of the epicardium (at distance m) and the walls of the two great arteries
function nearestOf(x, y, z, A, m) {
  return Math.min(m, far(AT.ROOT, m + A.ao.wall) ? 1e9 : dAOroot(x, y, z, A) - A.ao.wall, far(AT.PA, m + A.pa.wall) ? 1e9 : dPAlumen(x, y, z, A) - A.pa.wall);
}
const FAT_PAD = 0.35;                                    // anterior epicardial fat pad (cm)
const AORTA_PLEURA = 0.5;                                // pleura this far behind the aortic wall (cm)
const LUNG_GAP = 1.0;                                    // mediastinal tissue around the sac (cm)
const RIGHT_LUNG_L = -3.5, RIGHT_LUNG_A = 0.0;           // right pleura: this far right of the midline, in front of this (cm)
const LUNG_GAP_LAT = 0.3;                                // ... lateral to the LV
const LUNG_GAP_RA = 3.5;                                 // ... to the right of the RA
const _HC = [-1.0, -1.5, 0];                             // mid-heart
const LUNG_WINDOWS = (() => {
  const apex = [0, LVP.apexY - LVP.wall * LVP.apexWallFrac, 0];
  const crux = lerp3(M0, T0, 0.5);
  const wa = mad(apex, unit(sub(apex, crux)), 2.5);                   // apical window (skin)
  const wp = mad([-0.35, 0.3, 0.35], BODY_AX.A, 7.0);                 // left parasternal window
  return [wa, wp].map((w) => ({ w, u: unit(sub(_HC, w)), tan: Math.tan(32 * Math.PI / 180), len: null }));
})();
// The window cones are acoustic windows onto the heart, not holes through the
// chest (review 13, ANA-8): each ends LUNG_SHAPE.capBehind cm behind the posterior
// epicardium along its own axis (W.len, from the end-diastolic heart), and
// neither reaches behind the body-coronal plane at LUNG_SHAPE.postA (cm anterior of
// the heart origin), so the lower lobes fill both paravertebral gutters behind
// the heart. Unbounded, the apical cone's axis (right, posterior and superior
// through the heart) removed the whole right posterior hemithorax and the
// parasternal one most of the left lower lobe. Both caps are rounded
// (capK), the two cones join smoothly (coneK) and the right lung's anterior
// region joins the rest smoothly (joinK): a hard max of two ruled surfaces is a
// crease, which a plane cuts as a cusp in the pleural line. (A coneK much above
// 0.6 pulls the lateral lung off the posterolateral LV, where the PSAX at the
// mitral level ends its pleural line inside the sector.)
export const LUNG_SHAPE = { capBehind: 4.0, capK: 1.5, postA: -6.0, joinK: 2.0, coneK: 0.6 };
// the share of b in smin(a, b, k) (for blending what goes with each value)
const smixW = (a, b, k) => Math.max(0, Math.min(1, 0.5 + 0.5 * (a - b) / k));
function lungWindowLen() {
  if (LUNG_WINDOWS[0].len !== null) return;
  const A = anatomyParams(0, 0, {}, null, 0);
  for (const W of LUNG_WINDOWS) {
    let last = 0;
    for (let al = 0; al < 30; al += 0.05) { const p = mad(W.w, W.u, al); if (epiDist(p[0], p[1], p[2], A) < 0) last = al; }
    W.len = last + LUNG_SHAPE.capBehind;
  }
}
// The posterior mediastinum (oesophagus, descending aorta, azygos and the front
// of the vertebral bodies) holds no lung: a rounded slab (body l from MED_KO.r to
// MED_KO.l, anterior coordinate from MED_KO.back, in front of the vertebral
// bodies, forward to behind the heart; corner radius rc), which keeps the TEE
// probe's near field lung-free (>= 1.5 cm from the oesophageal path), and the
// vertebral column itself (thorax3d SKEL: midline l0, radius 1.6, a ~ -8.3) with
// a margin. Behind the slab the lungs wrap the sides of the vertebral bodies:
// the paravertebral gutters. Value > 0 inside (cm).
const MED_KO = { r: -3.1, l: 2.5, front: -1.0, back: -7.3, rc: 1.0, k: 0.8 };
const SPINE_LUNG = { l0: -1.0, a: -8.3, r: 1.6 + 0.14 + 0.3 };
// (the vertebral column: bodies of radius up to 1.74 cm, and a margin)
function spineKeepOut(lb, ab, sb) {
  // (the column tapers back with the chest wall above s 4, as thorax3d spineDist)
  const k = sb > 4 ? Math.sqrt(Math.max(0.02, 1 - ((sb - 4) / 12) ** 2)) : 1;
  const va = -1.5 - 8 * (0.55 + 0.45 * k) + 1.2;
  return SPINE_LUNG.r - Math.hypot(lb - SPINE_LUNG.l0, ab - va);
}
function medKeepOut(lb, ab, sb) {
  const hw = 0.5 * (MED_KO.l - MED_KO.r), ha = 0.5 * (MED_KO.front - MED_KO.back);
  const qx = Math.abs(lb - 0.5 * (MED_KO.l + MED_KO.r)) - (hw - MED_KO.rc), qy = Math.abs(ab - 0.5 * (MED_KO.front + MED_KO.back)) - (ha - MED_KO.rc);
  const slab = MED_KO.rc - (Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0));
  return Math.max(slab, spineKeepOut(lb, ab, sb));
}
// Lobulation of the visceral pleura where it borders the acoustic windows and the
// posterior mediastinum: a smooth field (cm; body left / anterior / superior
// coordinates) added to the lung boundary, so that no plane cuts it in a straight
// line. Six waves along the six icosahedral axes (so every plane sees several of
// them at close to their true wavelength), about LUNG_LOBE.wl cm long and
// LUNG_LOBE.amp cm each, with a finer octave (x LUNG_LOBE.fine); the mediastinal
// pleura's distance from the sac varies by LUNG_LOBE.sac of the same field.
// (sac 0.45: at 0.8 the mediastinal pleura undulated through +-70 deg of incidence
// within 4 cm, which no pleural reflection shows, and its line was dim throughout.)
// Over the front of the heart (the anterior margins of both lungs and the cardiac
// notch, which the transgastric beams reach through the heart) the margin is
// smoother: the field falls by antCut (finer octave by antFine) in front of body
// anterior antA (+-1 cm) and right of body left antL (+-1 cm). Lateral to the
// upper heart (behind body anterior tgA, left of body left tgL and above body
// superior tgS, each +-1 cm: the lingula and upper lobe beside the LA, LAA and PA,
// which the transgastric two-chamber and long-axis beams meet almost along their
// own direction) the field falls by tgCut and has no finer octave. (At full
// amplitude the transgastric far fields cut it as a zig-zag of lung fingers, a
// garland of cusps in the pleural line, and a staircase where the margin runs
// along the beams; review 13, TEE-10 and PHY-7.)
export const LUNG_LOBE = { wl: 2.8, amp: 0.3, sac: 0.45, fine: 0.5, antCut: 0.5, antFine: 1.0, antA: 5.5, antL: 5.0, tgCut: 0.4, tgA: 3.5, tgL: 3.5, tgS: 5.0 };
const _LOBE_W = (() => {
  const f = (1 + Math.sqrt(5)) / 2, n = Math.hypot(1, f);
  return [[0, 1, f], [0, 1, -f], [1, f, 0], [1, -f, 0], [f, 0, 1], [-f, 0, 1]].map((d, i) =>
    [d[0] / n, d[1] / n, d[2] / n, 1 + 0.07 * (i - 2.5), 1.3 + 2.4 * i]);   // direction, wavelength factor, phase
})();
// (the field never exceeds this, cm: beyond it the smooth boundary decides)
const LOBE_REACH = 6 * LUNG_LOBE.amp * (1 + LUNG_LOBE.fine) * 1.01;
function lungLobulation(l, a, s) {
  const k = 2 * Math.PI / LUNG_LOBE.wl;
  const ant = smoothstep(LUNG_LOBE.antA - 1, LUNG_LOBE.antA + 1, a) * smoothstep(LUNG_LOBE.antL + 1, LUNG_LOBE.antL - 1, l);
  const tg = smoothstep(LUNG_LOBE.tgA + 1, LUNG_LOBE.tgA - 1, a) * smoothstep(LUNG_LOBE.tgL - 1, LUNG_LOBE.tgL + 1, l) * smoothstep(LUNG_LOBE.tgS - 1, LUNG_LOBE.tgS + 1, s);
  const fine = LUNG_LOBE.fine * (1 - LUNG_LOBE.antFine * ant) * (1 - tg);
  let v = 0;
  for (const w of _LOBE_W) {
    const ph = k / w[3] * (l * w[0] + a * w[1] + s * w[2]);
    // (with a finer octave: an irregular margin has no long inflections)
    v += Math.sin(ph + w[4]) + fine * Math.sin(2.13 * ph + 1.7 * w[4]);
  }
  return LUNG_LOBE.amp * (1 - LUNG_LOBE.antCut * ant) * (1 - LUNG_LOBE.tgCut * tg) * v;
}
function isLung(x, y, z) {
  const lb = x * BL[0] + y * BL[1] + z * BL[2] - MIDLINE;
  const ab = -(x * BP[0] + y * BP[1] + z * BP[2]);                     // + anterior
  // the right lung covers the anterolateral wall of the RA (there is no acoustic
  // window there: the cardiac notch is on the left)
  // (The lobulation is a displacement of the pleural surface along its own
  // normal: the field is read at the foot of the perpendicular from this point
  // to the smooth surface, not at the point itself. A field added point by point
  // would also vary across the surface and, where it is steep, pinch detached
  // islands of lung off the margin; a normal displacement cannot.)
  const sb = x * BS[0] + y * BS[1] + z * BS[2];
  // (the right lung's anterior region, below, joins the rest of the lung
  // smoothly: gR < 0 is lung)
  let gR = 1e9;
  {
    const m1 = RIGHT_LUNG_L - lb, m2 = ab - RIGHT_LUNG_A;
    const m = Math.min(m1, m2);
    if (m >= LOBE_REACH) return true;
    if (m > -LOBE_REACH - LUNG_SHAPE.joinK) gR = -(m + (m1 < m2 ? lungLobulation(lb + m, ab, sb) : lungLobulation(lb, ab - m, sb)));
    if (gR < 0) return true;
  }
  // (no lung in the posterior mediastinum, whatever the windows say)
  const ko = medKeepOut(lb, ab, sb);
  if (ko > MED_KO.k) return false;
  // the pleura keeps AORTA_PLEURA of mediastinal fat off the wall of the upper
  // descending aorta along its real (bowed) course from the isthmus to the level
  // behind the LA, not only round the straight axis used below: otherwise the left
  // lung lies on the aortic wall where the aorta leaves that axis (suprasternal
  // long axis: air directly on the lateral wall of the descending limb).
  if (ab < 0) {
    const rr = DTA_R + AORTA_PLEURA;
    if (sdCapsule(x, y, z, DTA_TOP[0], DTA_TOP[1], DTA_TOP[2], DTA_MID[0], DTA_MID[1], DTA_MID[2], rr) < 0 ||
        sdCapsule(x, y, z, DTA_MID[0], DTA_MID[1], DTA_MID[2], DTA_P[0], DTA_P[1], DTA_P[2], rr) < 0) return false;
  }
  // general lung boundary (negative = aerated): everywhere outside the two
  // acoustic-window cones (each capped behind the heart) and the posterior
  // mediastinum; the cones join smoothly, and the lobulation is read at the
  // foot of the perpendicular on the joined surface (feet blended as the values)
  lungWindowLen();
  let g = -1e9, fl = lb, fa = ab, fs = sb;                              // boundary value; foot of the perpendicular (body coordinates)
  for (const W of LUNG_WINDOWS) {
    const vx = x - W.w[0], vy = y - W.w[1], vz = z - W.w[2];
    const al = vx * W.u[0] + vy * W.u[1] + vz * W.u[2];
    if (al <= 0) continue;
    const px = vx - W.u[0] * al, py = vy - W.u[1] * al, pz = vz - W.u[2] * al;
    const pr = Math.sqrt(px * px + py * py + pz * pz);
    const c0 = al * W.tan + 1.2 - pr;
    // gradient of the cone's boundary value: tan along the axis, -1 radially
    const ir = pr > 1e-6 ? 1 / pr : 0, kc = c0 / (1 + W.tan * W.tan);
    const gx = W.tan * W.u[0] - px * ir, gy = W.tan * W.u[1] - py * ir, gz = W.tan * W.u[2] - pz * ir;
    let cl = lb - kc * (gx * BL[0] + gy * BL[1] + gz * BL[2]), ca = ab + kc * (gx * BP[0] + gy * BP[1] + gz * BP[2]), cs = sb - kc * (gx * BS[0] + gy * BS[1] + gz * BS[2]);
    // the caps: behind the heart along the axis, and the coronal plane postA
    const e1 = W.len - al, e2 = ab - LUNG_SHAPE.postA;
    const e = smin(e1, e2, LUNG_SHAPE.capK), we = smixW(e1, e2, LUNG_SHAPE.capK);         // weight of e2
    const el = lb + e1 * (W.u[0] * BL[0] + W.u[1] * BL[1] + W.u[2] * BL[2]) * (1 - we);
    const ea = ab - e1 * (W.u[0] * BP[0] + W.u[1] * BP[1] + W.u[2] * BP[2]) * (1 - we) - e2 * we;
    const es = sb + e1 * (W.u[0] * BS[0] + W.u[1] * BS[1] + W.u[2] * BS[2]) * (1 - we);
    const c = smin(c0, e, LUNG_SHAPE.capK), wc = smixW(c0, e, LUNG_SHAPE.capK);         // weight of the cap
    cl += (el - cl) * wc; ca += (ea - ca) * wc; cs += (es - cs) * wc;
    if (g < -1e8) { g = c; fl = cl; fa = ca; fs = cs; continue; }
    const wj = 1 - smixW(g, c, LUNG_SHAPE.coneK);                                  // (smooth max: weight of c)
    g = smax(g, c, LUNG_SHAPE.coneK);
    fl += (cl - fl) * wj; fa += (ca - fa) * wj; fs += (cs - fs) * wj;
  }
  // the lung's edge is a lobulated margin (the lingula, the cardiac notch, the
  // fissures), not the ruled surface of a cone: the boundary undulates
  if (g > -LOBE_REACH && g < LOBE_REACH) g += lungLobulation(fl, fa, fs);
  // the posterior mediastinum (no lobulation: the oesophagus stays clear), and
  // the right lung's anterior region, both joined smoothly
  g = smax(g, ko, MED_KO.k);
  if (gR < 1e8) g = smin(g, gR, LUNG_SHAPE.joinK);
  if (ab < 0) {
    // the left pleura/lung wraps the descending aorta posterolaterally: aerated lung
    // from AORTA_PLEURA behind the aortic wall (the bright pleural line behind it
    // on the descending-aorta short axis), whatever the acoustic windows say.
    // The shell and the general boundary are one pleural surface: a smooth union,
    // so it curves round the aorta without cusps where the two meet.
    const dx = x - DTA_P[0], dy = y - DTA_P[1], dz = z - DTA_P[2], s = dx * BS[0] + dy * BS[1] + dz * BS[2];
    const ox = dx - BS[0] * s, oy = dy - BS[1] * s, oz = dz - BS[2] * s;
    const od = Math.hypot(ox, oy, oz);
    const pl = ox * (BL[0] * 0.5 + BP[0] * 0.85) + oy * (BL[1] * 0.5 + BP[1] * 0.85) + oz * (BL[2] * 0.5 + BP[2] * 0.85);
    const s1 = Math.max(DTA_R + AORTA_PLEURA - od, 0.45 * od - pl, od - 6);
    // (and nowhere nearer the aortic wall than AORTA_PLEURA: since the window cones
    // end behind the heart, the general boundary also reaches the aorta below the
    // level of the LA, and the mediastinal fat round it keeps the pleura off it)
    // (nor inside the vertebral column, which the shell behind the aorta reaches)
    return smax(smin(s1, g, 2.5), Math.max(-sdCapsule(x, y, z, DTA_P[0], DTA_P[1], DTA_P[2], DTA_BOT[0], DTA_BOT[1], DTA_BOT[2], DTA_R + AORTA_PLEURA), spineKeepOut(lb, ab, sb)), 0.3) < 0;
  }
  return g < 0;
}
