// Based on EchoSim (js/views.js, commit e237e10), MIT, Copyright (c) 2026 Lasker Daemon; changed for Echoyon.
// See LICENSE-EchoSim and NOTICE.md.
//
// views.js — the standard echocardiographic windows, derived from the anatomy.
//
// Every view is built from anatomical landmarks (anatomy.js LM) rather than
// tuned by hand, and each one fixes the SCREEN-RIGHT direction explicitly so the
// image is displayed in the ASE/EACVI orientation a sonographer expects:
//   PLAX    aorta / LA on the right, LV apex to the left, RV(OT) in the near field
//   PSAX    viewed from the apex: RV on the left and anterior, LV lateral wall right
//   PSAX-AV aortic valve central, RVOT arching over it to the pulmonary valve (right)
//   A4C     apex at the top, LV + LA on the right, RV + RA on the left
//   A2C     anterior wall on the right, inferior wall on the left
//   SUBCOSTAL liver in the near field, RV nearest, apex pointing to the right
//
// A probe is { pos, dir, lat, normal, target }: dir = beam centre, lat = screen
// right, normal = dir x lat (right-handed). Depths are real clinical settings.

import { LM, BODY_AX, anatomyParams, epiDist, lumenDist, PERI } from './anatomy.js';
import { norm, vadd, vsub, vscale, vdot, vcross, vrot } from './mathutils.js';
import { VALVE_DEFS, geometryAt } from './cardiac-model.js';

// Build a probe that looks along `dir` at `target`, with screen-right as close
// to `right` as the imaging plane allows, `standoff` cm back from the target.
export function probeFrom(target, dir, right, standoff) {
  const d = norm(dir);
  const lat = norm(vsub(right, vscale(d, vdot(right, d))));
  const normal = vcross(d, lat);
  return { pos: vsub(target, vscale(d, standoff)), dir: d, lat, normal, target: target.slice() };
}
// Views that follow a moving landmark give its offset o = view.track(A) from where
// it lies at end-diastole. By default the transducer slides with it (the apical
// windows). With trackMode 'pivot' the transducer
// stays on its window and the plane is turned about it, by the smallest rotation
// that takes the landmark (probe.target) onto target + o: a parasternal view
// follows the root by tilting, as a sonographer does, and does not slide its
// near field under the lung (review 13, TTE-7).
function pivotTo(probe, target) {
  const a = norm(vsub(probe.target, probe.pos)), b = norm(vsub(target, probe.pos));
  const ax = vcross(a, b), s = Math.hypot(ax[0], ax[1], ax[2]), c = vdot(a, b);
  if (s < 1e-9) return { ...probe, target };
  const k = vscale(ax, 1 / s);
  const rot = (v) => vadd(vadd(vscale(v, c), vscale(vcross(k, v), s)), vscale(k, vdot(k, v) * (1 - c)));
  return { ...probe, dir: rot(probe.dir), lat: rot(probe.lat), normal: rot(probe.normal), target };
}
export function applyTrack(probe, view, A) {
  if (!view || !view.track || !A) return probe;
  const o = view.track(A), target = probe.target && vadd(probe.target, o);
  return view.trackMode === 'pivot' && target ? pivotTo(probe, target) : { ...probe, pos: vadd(probe.pos, o), target };
}
// the probe such a view has at another instant of the cycle (Aref), from its live one (at A)
export function retrack(probe, view, A, Aref) {
  if (!view || !view.track || !A || !Aref) return probe;
  const d = vsub(view.track(Aref), view.track(A)), target = probe.target && vadd(probe.target, d);
  return view.trackMode === 'pivot' && target ? pivotTo(probe, target) : { ...probe, pos: vadd(probe.pos, d), target };
}
// Parasternal windows look through ~2 cm of chest wall (skin, fat, pectoralis,
// intercostal muscle) before the first cardiac structure. Rather than a fixed
// standoff, back the probe off along the beam until the shallowest point of the
// heart or pericardium ANYWHERE in the sector lies at least `wall` cm deep.
const _A0 = anatomyParams(0, 0, {}, null, 0);
function firstHeartDepth(pos, dir, lat, halfAngle, maxDepth) {
  let best = 1e9;
  for (let a = -halfAngle; a <= halfAngle + 1e-9; a += halfAngle / 8) {
    const c = Math.cos(a), s = Math.sin(a);
    const d = [dir[0] * c + lat[0] * s, dir[1] * c + lat[1] * s, dir[2] * c + lat[2] * s];
    for (let t = 0; t < Math.min(best, maxDepth); t += 0.05) {
      const p = [pos[0] + d[0] * t, pos[1] + d[1] * t, pos[2] + d[2] * t];
      if (epiDist(p[0], p[1], p[2], _A0) < PERI.gap + PERI.thick) { best = t; break; }
    }
  }
  return best;
}
export function chestWallProbe(target, dir, right, standoff, wall) {
  let pr = probeFrom(target, dir, right, standoff);
  for (let i = 0; i < 3; i++) {
    const d0 = firstHeartDepth(pr.pos, pr.dir, pr.lat, 0.66, standoff + 4);
    if (Math.abs(d0 - wall) < 0.05) break;
    standoff += wall - d0;
    pr = probeFrom(target, dir, right, standoff);
  }
  return pr;
}
// Legacy constructor kept for the debugging hook: plane normal given explicitly
// (screen-right = normal x dir).
export function makeProbe(target, dirGuess, normal, standoff) {
  const n = norm(normal);
  const dir = norm(vsub(dirGuess, vscale(n, vdot(dirGuess, n))));
  const lat = norm(vcross(n, dir));
  return { pos: vsub(target, vscale(dir, standoff)), dir, lat, normal: n, target: target.slice() };
}

const M = LM.M, T = LM.T, A = LM.A;
const Y = [0, 1, 0];
// the true (epicardial) apex, where the apical probe sits
const APEX = [0, LM.LV.apexY - LM.LV.wall * LM.LV.apexWallFrac, 0];
const CRUX = vscale(vadd(M, T), 0.5);
const CRUX0 = CRUX;
// PLAX / APLAX plane: contains the LV long axis and the aortic root.
const D_AO = norm([A[0], 0, A[2]]);                 // horizontal direction LV axis -> aortic valve
// chest-wall thickness between the skin and the first cardiac structure
const WALL = 2.0;

// The A4C is aimed just posterior (inferior, heart -z) of the crux: tilted off the
// LVOT and the aortic root, so the upper atrial septum is not cut tangentially
// against the non-coronary sinus (which would read as a solid crux 'mass').
const A4C_TILT = LM.A4C_TILT;
// ... while its apical end is aimed A4C_APEX_FWD in front of the true apex: the
// mitral annulus lies posterior to the LV long axis, so a plane from the true apex
// to the crux runs behind the mid-cavity and through the posterior papillary
// heads (a slit-like end-systolic cavity crossed by a muscle bar); this one cuts
// the mid and apical LV through its long axis, as the A2C and A3C do.
const A4C_APEX_FWD = LM.A4C_APEX_FWD;            // cm, heart +z (anterior)
const A4C_APEX_LAT = 1.2;                        // cm, toward screen-right
function a4cProbe() {
  const CRUX = vadd(CRUX0, [0, 0, -A4C_TILT]);
  const AP = vadd(APEX, [0, 0, A4C_APEX_FWD]);
  const dir = norm(vsub(CRUX, AP));
  // screen right = LV side (from the tricuspid toward the mitral)
  const pr = probeFrom(CRUX, dir, vsub(M, T), vdot(vsub(CRUX, AP), dir) + 1.4);
  // the transducer sits A4C_APEX_LAT toward the LV lateral wall within that plane
  // (on the apical impulse, which lies lateral to the true apex), still aimed at
  // the crux: the mitral CW line then meets an eccentric MR jet at the same angle
  // as from the true apex
  const pos = vadd(pr.pos, vscale(pr.lat, A4C_APEX_LAT));
  return probeFrom(CRUX, norm(vsub(CRUX, pos)), vsub(M, T), Math.hypot(...vsub(CRUX, pos)));
}
function a2cProbe() {
  // plane through the long axis and the anterior / inferior walls, rotated ~15
  // deg toward lateral from 12 o'clock — as a sonographer rotates from the A4C
  // until the RV and RVOT drop out of the image (anterior wall on the right)
  const tgt = [0, M[1] - 0.2, 0];
  const dir = norm(vsub(tgt, APEX));
  return probeFrom(tgt, dir, [0.26, 0, 0.97], vdot(vsub(tgt, APEX), dir) + 1.4);
}
// A5C: from the A4C the transducer is tilted anteriorly until the LVOT opens up
// with the aortic valve and root: the beam runs from the apex to the aortic
// annulus (LVOT PW / AV CW aligned with it) and the plane, from the A4C's
// tricuspid -> mitral direction, is turned A5C_TURN about the beam toward the
// root, so the root axis lies (within ~3 deg) in plane: the LVOT channel between
// the septum and the anterior mitral leaflet, the cusps and 3.5+ cm of root and
// ascending aorta, with the RV still on the left and the atria in the far field.
// (14 cm deep: the root and the LA behind it, with at most one small section of
// the descending aorta, not the arch and the PA branches beyond them.)
const A5C_TURN = 15;                                 // deg
function a5cProbe() {
  const dir = norm(vsub(A, APEX));
  const right = vrot(inPlane(vsub(M, T), dir), dir, A5C_TURN * Math.PI / 180);
  return probeFrom(A, dir, right, vdot(vsub(A, APEX), dir) + 1.4);
}
// the plane follows the root as it descends in systole (the small tilt that keeps
// the LVOT and the cusps open on screen), on top of the apical window's own track
let _a5cN = null;
function a5cTrack(A) {
  if (!_a5cN) _a5cN = a5cProbe().normal;
  return vadd(APICAL_TRACK(A), vscale(_a5cN, vdot(vsub(A.lv.A, A0.lv.A), _a5cN)));
}
// The beam is angled A3C_STEER within the plane, away from the anteroseptal
// side, from the same apical transducer position: the band of RV in front of the
// anteroseptal wall leaves the right edge (<= 5 % of the sector) while the LVOT
// and the root stay in the sector. (15 cm deep: the LA and the root, with the
// descending aorta behind the LA; the SVC and the right PA, which cross this
// plane beyond the LA roof at 15-17 cm, are not in it.)
const A3C_STEER = -6;                                // deg, in plane
function a3cProbe() {
  // APLAX: the same plane as PLAX (apex + mitral centre + aortic valve centre),
  // imaged from the apex — so the RV drops out; aortic outflow on the right
  const tgt = vscale(vadd(A, M), 0.5);
  const dir = inPlane(vsub(tgt, APEX), PLAX_N);
  const right = inPlane(D_AO, PLAX_N), sd = vdot(vsub(tgt, APEX), dir) + 1.4;
  const pos = vsub(tgt, vscale(dir, sd)), d2 = vrot(dir, PLAX_N, A3C_STEER * Math.PI / 180);
  return probeFrom(vadd(pos, vscale(d2, sd)), d2, right, sd);
}
// The parasternal window is on the anterior chest wall, so the parasternal
// beams run POSTERIORLY: body-anterior projected into each imaging plane.
// The textbook PLAX plane contains the LV apex and the centres of BOTH the mitral
// (through A2/P2) and the aortic valve (through the RCC / NCC).
const PLAX_N = (() => {
  const n = norm(vcross(vsub(M, APEX), vsub(A, APEX)));
  return vdot(n, vcross(Y, D_AO)) < 0 ? vscale(n, -1) : n;
})();
const inPlane = (v, n) => norm(vsub(v, vscale(n, vdot(v, n))));
const PLAX_TIP = 0.35;                                // rad (~20 deg)
const PLAX_SLIDE = 2.0;                              // cm, probe slid toward the apex along the chest wall
function plaxProbe() {
  // aorto-mitral curtain, image centre (projected into the plane)
  const t0 = [-0.35, 0.3, 0.35];
  const tgt = vsub(t0, vscale(PLAX_N, vdot(vsub(t0, M), PLAX_N)));
  // Beam runs posteriorly from the chest wall, tipped PLAX_TIP toward the base —
  // the sonographer's adjustment (one interspace up / probe angulation) that lays
  // the LV long axis near-horizontal on screen with the Ao/LA stacked at right.
  // (~20 deg: the root lies ~47 deg from the LV axis in this plane, so without
  // the tip the root climbs steeply to the near field and the beam through the
  // aortic valve crosses no RVOT. The probe also sits PLAX_SLIDE cm toward the
  // apex (the 3rd-4th interspace rather than over the base), so the beam to the
  // aortic valve comes up through the infundibulum: 2-3 cm of RVOT in front of
  // the root at ED and ~2 cm at ES, the root ~27 deg off the chest wall, and the
  // right edge of the sector stays short of the SVC, which crosses this plane
  // beyond the ascending aorta.)
  const post = vscale(inPlane(BODY_AX.A, PLAX_N), -1);
  const yIn = inPlane(Y, PLAX_N);                   // long axis within the plane
  const perp = inPlane(vsub(post, vscale(yIn, vdot(post, yIn))), PLAX_N); // posterior, perpendicular to it
  const dir = norm(vadd(vscale(perp, Math.cos(PLAX_TIP)), vscale(yIn, Math.sin(PLAX_TIP))));
  // base / aorta to the right of the screen (ASE)
  return chestWallProbe(vsub(tgt, vscale(yIn, PLAX_SLIDE)), dir, yIn, 5.0 + WALL, WALL);
}
// The parasternal beams run posteriorly from the chest wall (as the PLAX's does):
// each short-axis beam is body-posterior taken within its imaging plane. The heart
// is rotated about its long axis in the chest (RV anterior, the inferior wall on
// the diaphragm), so this lays the RV crescent over the front of the LV (~8 to ~1
// o'clock) with the posterior pericardium and lung beyond the inferolateral wall;
// a beam down the heart's own anterior axis would instead run out through the
// diaphragmatic surface into the liver and the gastric fundus (a subcostal
// short axis, not a parasternal one).
const postIn = (n) => inPlane(BODY_AX.P, n);
// psaxProbe(y, sx, rot, tilt, roll): the short-axis plane at level y, its beam
// turned `rot` deg from the heart's anterior axis toward body-posterior (at most
// the full ~45 deg, where it is body-posterior within the plane), tipped `tilt`
// deg cephalad about screen-right (the probe angled up from the same interspace,
// so the lower sector clears the diaphragm), rolled `roll` deg about the beam,
// and the probe slid `sx` cm along the chest wall toward screen-right (the LV
// lateral wall) so the left edge of the sector runs through the RV, not on past
// its diaphragmatic wall into the liver.
function psaxProbe(y, sx, rot, tilt, roll) {
  const a0 = vscale(inPlane(LM.ANT_HEART, Y), -1), p0 = postIn(Y);
  const full = Math.acos(Math.max(-1, Math.min(1, vdot(a0, p0))));
  const ax = norm(vcross(a0, p0));
  let dir = vrot(a0, ax, Math.min(full, rot * Math.PI / 180));
  // viewed from the apex: patient-left (LV lateral wall, +x) on the right
  let right = vcross(Y, dir);
  if (vdot(right, [1, 0, 0]) < 0) right = vscale(right, -1);
  const tl = tilt * Math.PI / 180;
  if (tl) { const d1 = vrot(dir, right, tl), d2 = vrot(dir, right, -tl); dir = vdot(d1, BODY_AX.S) > vdot(d2, BODY_AX.S) ? d1 : d2; }
  if (roll) right = vrot(right, dir, roll * Math.PI / 180);
  return chestWallProbe(vadd([0, y, 0], vscale(right, sx)), dir, right, 4.8 + WALL, WALL);
}
// mid-papillary: 40 deg toward body-posterior, 13 deg cephalad, slid 0.7 cm laterally
const PSAX_MID = [-3.4, 0.7, 40, 13, 0];             // y, sx (cm), rot, tilt, roll (deg)
const PSAX_AV_H = 0.45, PSAX_AV_TILT = [-7.5, 0];    // cm along the root axis; deg, deg
function psaxAvProbe() {
  const tgt = vadd(A, vscale(LM.U_AO, PSAX_AV_H));   // just below the cusp coaptation level
  // the plane is the root's short axis (cusps en face); the beam, body-posterior
  // within it, runs on behind the LA into the posterior mediastinum, not down past
  // the RA into the liver
  let dir = postIn(LM.U_AO);
  let right = vcross(LM.U_AO, dir);
  if (vdot(right, LM.E_SCR) < 0) right = vscale(right, -1);
  // Tipped PSAX_AV_TILT[0] caudally about screen-right: the PA trunk runs back and
  // ~13 deg toward the apex from the root's short-axis plane (U_PA . U_AO = -0.22),
  // so the tipped plane lies along the trunk (PV, trunk and bifurcation in view at
  // every phase, the RVOT PW beam within ~19 deg of the valve axis) and its far
  // field cuts the LA body behind the root (~4 cm wide) rather than its roof. It is
  // not rolled about the beam: the first ~2.5 cm of the LPA (laid in the root's
  // short-axis plane) stays in the plane, so the trunk divides with both branch
  // origins in view ('trousers'). (The review-11 roll of 8 deg, the left edge
  // toward the base, carried the trunk and the infundibulum out of the plane
  // through systole; tipped further than ~8.5 deg the LPA leaves the plane.)
  dir = vrot(dir, right, PSAX_AV_TILT[0] * Math.PI / 180);
  right = vrot(right, dir, PSAX_AV_TILT[1] * Math.PI / 180);
  return chestWallProbe(tgt, dir, right, 4.3 + WALL, WALL);
}
const SC_W = [0.7, 0.5, 0.4];
const SC_TURN = -8;                                  // deg about the beam
const SC_WALL = 6.5;                                 // subcostal skin -> first cardiac structure (cm)
function subcostalProbe() {
  // Subcostal four-chamber: the four-chamber plane that cuts the interatrial
  // septum at right angles through the fossa and runs to the apex (so the IAS lies
  // perpendicular to the beam — the ASD view), imaged from BELOW through the liver:
  // the sub-xiphoid beam aimed up toward the left shoulder, taken within that
  // plane. Index marker to the patient's left, so the apex points right.
  const S = BODY_AX.S, P = BODY_AX.P, L = BODY_AX.L;
  const fossa = LM.IAS.fossaC;
  // the beam runs from under the xiphoid up, back and to the left — close to the
  // septal normal (RA -> LA), so the septum crosses it near-perpendicular — and
  // the plane is the one through that beam and the apex (all four chambers)
  const raw = vadd(vadd(vscale(S, SC_W[0]), vscale(P, SC_W[1])), vscale(L, SC_W[2]));
  const tgt0 = vadd(fossa, vscale(vsub(APEX, fossa), 0.35));
  const n = norm(vcross(raw, vsub(APEX, tgt0)));
  const dir = norm(raw);
  let right = vcross(n, dir);
  if (vdot(right, L) < 0) right = vscale(right, -1);
  const tgt = vadd(fossa, vscale(vsub(APEX, fossa), 0.35));
  // turned SC_TURN about the beam, about the line through the fossa (which stays
  // in plane, so the septum and any ASD are still cut through the fossa): the
  // plane runs from the tricuspid hinge along the RV free wall to the RV apex, so
  // the RV is a full chamber under the liver (~13 cm2, ~half of it at ES)
  right = vrot(right, dir, SC_TURN * Math.PI / 180);
  const nn = vcross(dir, right);
  const tgt2 = vsub(tgt, vscale(nn, vdot(vsub(tgt, fossa), nn)));
  // skin-to-heart depth: ~2 cm of abdominal wall and 3-5 cm of left lobe put
  // the first cardiac structure ~6 cm deep, the whole heart in the mid field
  return chestWallProbe(tgt2, dir, right, 14.0, SC_WALL);
}

// apical windows sit over the apex: a remodelled (longer) LV moves its apex, and
// the apical window with it, out toward the left axilla / caudally
const APICAL_TRACK = (A) => [0, A.lv.apexShift || 0, 0];
// Mid-papillary short axis (PSAX): the papillary heads descend with the annulus
// in systole (the chordae stay taut), so the plane follows `k` of their mean
// descent along its own normal and the muscles stay in plane through systole,
// larger and closer together at ES, at the mid-ventricle the sonographer holds the
// probe on. The probe also slides `lat` of the descent toward screen-right along
// the chest wall, so the far field of the sector does not dip below the heart into
// the liver as the plane moves apically. (Kept small: a larger slide puts the
// window over the lung edge, a larger track shows the liver.) Review 13 repair
// trial: at k 0.3 the plane lies 0.41 cm beyond the posteromedial head's tip
// centre at end-systole (that head sits on the inferior wall, where the tilted
// plane lies higher) and cuts its cap (ES / ED area 0.41); k 0.45 / 0.55 / 0.65
// give 0.74 / 0.87 / 0.97, but 0.65 puts 5.1 % liver and stomach in the ES
// sector (limit 2.5), shortens the PH straight septal edge to 1.35 cm (>= 1.5)
// and takes the VSD jet out of the plane; kept at 0.3.
function papTrack(probe, k, lat = 0) {
  let pr = null;
  return (A) => {
    if (!pr) pr = probe();
    const pap = A.pap || [], drop = pap.length ? pap.reduce((s, p) => s + (p.drop || 0), 0) / pap.length : 0;
    const n = pr.normal;
    return vadd(vscale(n, k * drop * n[1]), vscale(pr.lat, -lat * drop));
  };
}
// A4C: as the root descends in systole the sonographer's small posterior tilt
// keeps the plane off it (as at end-diastole), so the root-clearance shell of the
// atria is never brought into the upper septum as a false crux 'mass'
const A4C_ROOT_TRACK = LM.A4C_ROOT_TRACK;            // cm of posterior tilt per cm of root descent
let _a4cN = null;
function a4cTrack(A) {
  if (!_a4cN) _a4cN = a4cProbe().normal;
  const back = vscale([0, 0, 1], A4C_ROOT_TRACK * (A.lv.A[1] - A0.lv.A[1]));
  return vadd(APICAL_TRACK(A), vscale(_a4cN, vdot(back, _a4cN)));
}
export const TTE_VIEWS = {
  PLAX: { probe: plaxProbe, depth: 16 },
  PSAX: { probe: () => psaxProbe(...PSAX_MID), depth: 13, track: papTrack(() => psaxProbe(...PSAX_MID), 0.3, 0.25) },   // mid-papillary
  // (14.5 cm deep: the PA bifurcation and both branch origins and the LA body
  // behind the root; the sector's far-left corner, low on the patient's right,
  // stops short of the liver dome)
  // follows the root's descent by tilting the plane about the transducer (trackMode 'pivot', applyTrack)
  PSAX_AV: { probe: psaxAvProbe, depth: 14.5, track: (A) => [0, 0.8 * (A.lv.A[1] - A0.lv.A[1]), 0], trackMode: 'pivot' },
  A4C: { probe: a4cProbe, depth: 17, track: a4cTrack },
  // (15 cm deep: the LA and its roof; the PA bifurcation and the right PA lie
  // just beyond the LA roof in this plane and run along the beam to 17 cm)
  // (review 12: 15.5 cm so the LA roof, 14.6 cm from the apex, lies inside the
  // sector with a 0.9 cm margin for the biplane LA trace)
  A2C: { probe: a2cProbe, depth: 15.5, track: APICAL_TRACK },
  SUBCOSTAL: { probe: subcostalProbe, depth: 18 },
};
// RV inflow (parasternal, tilted from the PLAX toward the right hip): the RV
// inflow in the near field, the tricuspid (anterior and posterior leaflets)
// hinged at its annulus, and the RA in the far field with the coronary sinus and
// the IVC (Eustachian valve) entering it.
// The plane was chosen by search (as for the ME LAA) over rolls about the
// tricuspid inflow axis and tilts off it: rolled RVIT_ROLL deg from the CS
// ostium direction, tilted RVIT_TILT deg off the axis, and set RVIT_CS_W of the
// way from the IVC orifice to the CS ostium. It cuts no septum or LV (the old
// plane through the septal-hugging ostia cut 13-19 % septum) and stays >= 0.15 cm
// off the convex septum through the cycle (rolled 30 / tilted 12 / CS weight 0.7
// it lay tangent to it at end-diastole, and the grazed septum and the anterior
// papillary muscle read as a free 3 cm2 RV mass); it keeps the CS ostium within
// ~0.4 cm, cuts the Eustachian ridge between the CS and the IVC, and leaves no
// great artery in the far field (rolled 35 / tilted 15 it cuts ~9 cm2 of the
// aortic root). The IVC, near vertical, crosses this tilted long-axis plane at
// ~40 deg (as it crosses the PLAX): its mouth is cut, not a length of tube.
// (Review 13, TTE-4: the round echo that floated in the RV on this plane was the
// moderator band cut across its middle. A re-search over rolls 10-38, tilts 2-22
// and CS weights 0.4-0.8 (144 planes) found no plane that spares the septum and
// misses the band: the band section vanishes only where the plane passes on the
// septal side of the band's septal end, and then 6-15 % of the sector is septum
// and LV. The plane is therefore unchanged and the anatomy carries the fix: the
// anterior papillary muscle runs through the band where this plane crosses it
// (anatomy.js APM_BAND, 0.57-0.79 cm from the septal end over the cycle) and on
// to the anterior wall, so the plane cuts the muscle along its length with its
// chordae. The window also lies at the lung edge - first lung at 2.05 cm in five
// cases: no roll, tilt or CS weight clears it, and the 60 deg swing that does
// meets the tricuspid inflow at 23 deg; that is the parasternal lung window's.)
// Within it the beam runs posteriorly from the chest wall, swung RVIT_SWING
// toward the inflow axis (the probe angled inferomedially toward the right hip),
// so the beam crosses the valve from the RV into the RA, meeting the tricuspid
// inflow within ~14 deg (the default tricuspid-inflow PW trace).
// RV apex to the left of the screen, base (RA) to the right, as in the PLAX.
// (15.5 cm deep: the whole RA, up to its roof, inside the sector.)
const RVIT_ROLL = 26, RVIT_TILT = 14, RVIT_SWING = 40, RVIT_CS_W = 0.6;    // deg, deg, deg, fraction
const csOstium = (A) => A.cs[A.cs.length - 1].b;
let _rvit = null;
function rvInflowProbe() {
  if (!_rvit) {
    const tv = VALVE_DEFS.tricuspid, ax = tv.n, T = tv.c;
    const cs = csOstium(A0), iv = A0.ivc.a;
    const u0 = inPlane(vsub(cs, T), ax), w0 = vcross(ax, u0), ph = RVIT_ROLL * Math.PI / 180;
    const u = norm(vadd(vscale(u0, Math.cos(ph)), vscale(w0, Math.sin(ph))));
    const n = vrot(norm(vcross(ax, u)), u, RVIT_TILT * Math.PI / 180);
    const tgt = vadd(T, vscale(n, vdot(vsub(cs, T), n) * RVIT_CS_W + vdot(vsub(iv, T), n) * (1 - RVIT_CS_W)));
    const post = inPlane(BODY_AX.P, n), ax2 = inPlane(ax, n), toRA = inPlane(vsub(ax2, vscale(post, vdot(ax2, post))), n);
    const sw = RVIT_SWING * Math.PI / 180;
    const dir = norm(vadd(vscale(post, Math.cos(sw)), vscale(toRA, Math.sin(sw))));
    let right = vcross(n, dir);
    if (right[1] < 0) right = vscale(right, -1);                 // base / RA to the right
    _rvit = chestWallProbe(tgt, dir, right, 8.0, WALL);
  }
  return { ..._rvit, pos: _rvit.pos.slice(), target: _rvit.target.slice() };
}
// the RA floor rises and falls with the tricuspid annulus: the plane follows the
// CS ostium across the cycle (the small tilt a sonographer makes to hold it)
function rvInflowTrack(A) {
  const n = rvInflowProbe().normal;
  return vscale(n, vdot(vsub(csOstium(A), csOstium(A0)), n));
}
// Subcostal IVC long axis: the IVC running through the liver into the RA, the
// hepatic veins joining it; cranial (RA) to the right of the screen.
// In this heart the extension of the IVC axis runs within ~1.2 cm of the aortic
// valve (the IVC is aimed through the fossa at the upper septum, which the
// non-coronary sinus abuts), so a plane holding the whole IVC axis also cuts the
// root, the LA and the RVOT. The view is therefore framed on the hepatic IVC:
// aimed SC_IVC_AIM cm below the RA junction, tipped SC_IVC_CRANIAL and rolled
// SC_IVC_ROLL about the IVC axis, slid SC_IVC_SHIFT toward the patient's right
// and turned SC_IVC_YAW so that, while the hepatic IVC lies along the plane, the
// plane passes to the right of the axis at the junction: the IVC opens into the
// lateral RA body at the right of the sector and the root, the LA, the RVOT/PA
// and the abdominal aorta (all to the left) drop out. (Aimed 3.8 cm below the
// junction and 12.5 cm deep, so the IVC's widening into the RA and the RA
// chamber itself lie inside the sector, ~2.5 cm from its edge, not cut by it.)
const SC_IVC_CRANIAL = -5;                        // deg
const SC_IVC_ROLL = -5;                           // deg
const SC_IVC_AIM = 3.8, SC_IVC_SHIFT = 0.0;       // cm
const SC_IVC_YAW = 6;                             // deg
function subcostalIvcProbe() {
  // transducer at the subxiphoid window, aimed at the hepatic IVC; the plane
  // contains the IVC axis so the vessel runs across the image through the liver
  // into the RA (cranial right)
  const iv = A0.ivc;
  const ax = norm(vsub(iv.a, iv.b));                      // IVC axis, toward the RA
  // sagittal sub-xiphoid probe held back, so the IVC runs ACROSS the image —
  // caudal (liver) screen-left, entering the RA screen-right — rather than
  // diving into the far field, with the abdominal wall and then the liver in the
  // near field
  const tgt = vadd(iv.a, vscale(ax, -SC_IVC_AIM));
  const back = inPlane(vadd(BODY_AX.P, vscale(BODY_AX.S, 0.3)), vcross(ax, BODY_AX.P));
  let perp = norm(vsub(back, vscale(ax, vdot(back, ax))));
  // rolled about the IVC axis toward the patient's right
  const roll = SC_IVC_ROLL * Math.PI / 180;
  perp = norm(vadd(vscale(perp, Math.cos(roll)), vscale(vcross(ax, perp), Math.sin(roll))));
  const th = SC_IVC_CRANIAL * Math.PI / 180;
  const dir = norm(vadd(vscale(perp, Math.cos(th)), vscale(ax, Math.sin(th))));
  let right = norm(vcross(dir, ax));
  if (vdot(right, BODY_AX.L) > 0) right = vscale(right, -1);    // the patient's right
  const yw = SC_IVC_YAW * Math.PI / 180;
  const lat = norm(vadd(vscale(ax, Math.cos(yw)), vscale(right, Math.sin(yw))));
  return chestWallProbe(vadd(tgt, vscale(right, SC_IVC_SHIFT)), dir, lat, 9.0, 6.0);
}
// Suprasternal notch: the aortic arch in long axis, the ascending aorta on the
// left of the screen and the descending aorta on the right, with the right
// pulmonary artery in cross-section beneath the arch. The arch is planar (ARCH
// in anatomy.js), so the plane through the top of the ascending aorta, the arch
// and DTA_TOP is the arch's own plane: the candy cane opens below the summit,
// and beyond the descending limb lies the left lung, which wraps the descending
// aorta posterolaterally (edge-on to the beam, so it shows no pleural line).
function suprasternalProbe() {
  const asc = LM.AO_ASC_TOP, arch = LM.AO_ARCH_MID, desc = LM.DTA_TOP;
  const n = norm(vcross(vsub(asc, arch), vsub(desc, arch)));
  const tgt = vscale(vadd(vadd(asc, desc), vscale(arch, 2)), 0.25);
  const dir = inPlane(vscale(BODY_AX.S, -1), n);
  return probeFrom(tgt, dir, vsub(desc, asc), 7.0);
}
// PSAX-MV: the mitral leaflet level, 1 cm below the annulus at end-diastole.
// The tricuspid annulus lies apical to the mitral (0.85 cm at its centre at ED,
// 1.2 cm at ES as its free-wall side descends) and tilts down toward the RV
// free wall, so a plane exactly perpendicular to the LV long axis at this level
// passes above the tricuspid orifice on the left of the sector: from the
// mid-parasternal position (probe 0.7 cm lateral, no roll) it shows 2-4 cm2 of
// RA floor beside the inferoseptal wall. The plane is therefore rolled 8 deg
// about the beam (its right-heart edge toward the apex, its lateral edge still
// below the LA: the small angulation a sonographer makes to keep the RV, not
// the RA, beside the septum), with the beam turned 40 deg toward body-posterior
// as in the papillary-level short axis. It follows PSAX_MV_TRACK of the base's
// systolic descent, so at ES it sits ~0.55 cm below the annulus and still cuts
// the closed leaflets.
// At end-systole those two constraints leave a window of only ~3 mm (a plane
// high enough for the closed mitral leaflets crosses the posterior tricuspid
// annulus where it reaches 6 cm to the right of the LV centre; more roll brings
// the lateral LA in), so the probe is still slid 1.6 cm along the chest wall
// toward the LV lateral wall (it was 2.5 cm): the LV centre lies ~12 deg left
// of the beam axis (it was 19 deg), no RA or LA lumen is in the plane at any
// phase, and of the tricuspid valve only the leaflets hanging into the RV
// inflow show (<= 0.45 cm2).
const PSAX_MV = [-1.0, 1.6, 40, 0, -8];              // y, sx (cm), rot, tilt, roll (deg)
const PSAX_MV_TRACK = 0.7;
const psaxMvProbe = () => psaxProbe(...PSAX_MV);
function psaxMvTrack(A) {
  if (!A.msTip) return [0, PSAX_MV_TRACK * (A.lv.base - A0.lv.base), 0];
  // rheumatic MS: the plane slid along the long axis until it passes just above the
  // funnel tip (A.msTip), where the orifice is planimetered
  const p = psaxMvProbe(), q = vsub(vadd(A.msTip, [0, 0.04, 0]), p.pos);
  return [0, vdot(q, p.normal) / p.normal[1], 0];
}
// additional apical / parasternal / subcostal / suprasternal views
export const EXTRA_VIEWS = {
  A5C: { probe: a5cProbe, depth: 14, track: a5cTrack },
  A3C: { probe: a3cProbe, depth: 15, track: APICAL_TRACK },
  // mitral leaflet level, 1 cm below the annulus (closed coaptation line at ED,
  // fish-mouth in diastole): the probe follows the posterolateral annular
  // excursion (the small tilt a sonographer makes), so the plane stays at the
  // leaflets and never climbs into the posterior AV groove (CS / RA) in systole
  // In rheumatic MS the plane sits at the funnel tip (A.msTip, the open fish-mouth
  // orifice, ~6 deg off perpendicular to the inflow axis) — where the orifice is
  // planimetered — instead of at the leaflet bodies, which cut the dome obliquely.
  PSAX_MV: { probe: psaxMvProbe, depth: 13, track: psaxMvTrack },
  RVIT: { probe: rvInflowProbe, depth: 15.5, track: rvInflowTrack },
  SC_IVC: { probe: subcostalIvcProbe, depth: 12.5 },
  SSN: { probe: suprasternalProbe, depth: 16 },
};

// Transthoracic views only: upstream's transoesophageal probe model is not part of
// Echoyon, so every view has the +/-0.66 rad sector of the transthoracic arrays.
export const TTE_HALF = 0.66;
const A0 = anatomyParams(0, 0, {}, null, 0);         // the normal heart at end-diastole
export const sectorHalfOf = (view) => (view && view.half) || TTE_HALF;
export const ALL_VIEWS = { ...TTE_VIEWS, ...EXTRA_VIEWS };

// Apical depth that follows the case: the view's preset depth, deepened when an
// enlarged atrium would run off the bottom of the sector. For A4C / A2C / A3C the
// deepest LA body lumen (veins and appendage excluded; RA lumen in the A4C) in the tracked plane at end-diastole
// and late systole (atria largest): when it ends less than 0.5 cm above the preset
// arc, that depth + 1 cm, rounded up to 0.5 cm, at most 21 cm; otherwise the
// preset (the normal A3C stays 15 cm, its LA body ending 0.5 cm above the arc).
// Other views keep their preset. Shared by the UI (main.js) and the audit.
const CASE_DEPTH_VIEWS = { A4C: ['LA_BODY', 'RA'], A2C: ['LA_BODY'], A3C: ['LA_BODY'] };
const _caseDepth = new Map();
export function caseDepth(viewName, path = {}) {
  const view = TTE_VIEWS[viewName] || EXTRA_VIEWS[viewName];
  if (!view) return null;
  const base = view.depth || 16, chambers = CASE_DEPTH_VIEWS[viewName];
  if (!chambers) return base;
  const key = viewName + JSON.stringify(path);
  if (_caseDepth.has(key)) return _caseDepth.get(key);
  let deep = 0;
  for (const ph of [0, 0.4, 0.46]) {
    const G = geometryAt(ph, path), p = view.probe(), o = view.track ? view.track(G.A) : [0, 0, 0];
    const pos = vadd(p.pos, o), half = sectorHalfOf(view);
    for (let k = -24; k <= 24; k++) {
      const th = (k / 24) * half, d = vadd(vscale(p.dir, Math.cos(th)), vscale(p.lat, Math.sin(th)));
      for (let r = base - 4; r <= 22; r += 0.05) {
        const q = vadd(pos, vscale(d, r));
        if (chambers.some((c) => lumenDist(q[0], q[1], q[2], G.A, c) < 0)) deep = Math.max(deep, r);
      }
    }
  }
  // the preset holds an atrium that ends >= 0.5 cm above the arc; otherwise give
  // it a 1 cm margin
  const d = deep + 0.5 <= base + 0.01 ? base : Math.min(21, Math.max(base, Math.ceil((deep + 1) * 2) / 2));
  _caseDepth.set(key, d);
  return d;
}
