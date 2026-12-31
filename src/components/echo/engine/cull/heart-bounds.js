// For every structure of the heart, a number its signed distance is never below anywhere in
// a cell (cells.js). Each bound follows the structure's own function in anatomy.js, with
// every part replaced by a lower bound of that part, in the same order and with the same
// blend radii; what is only ever carved out of a structure or added to its distance
// (trabeculae, septal and annular clips, walls kept clear of the great arteries, the ridge,
// the crista) raises the distance and is left out. Not from EchoSim.
import { smin } from '../sdf.js';
import { smoothstep } from '../mathutils.js';
import { createCells, HALF_DIAGONAL, STEP_OUT } from './cells.js';
import { EPS, packSegments, segmentBelow, groupSegments, groupBelow, ellipsoidBelow, frustumBelow } from './minorants.js';

/** Where each structure's number stands in a cell's record. */
export const AT = {
  LV: 0, LV_EPI: 1, RV: 2, RV_WALL: 3, LA: 4, LA_WALL: 5, LAA: 6, PV: 7, RA: 8, RA_WALL: 9, RA_TUBES: 10,
  ROOT: 11, ARCH: 12, BED: 13, PA: 14, CS: 15, BCV: 16, CORE: 17, ALL: 18, ENVELOPE: 19, CRISTA: 20, EUST: 21, PAP: 22, MOD: 23,
  COR_FROM: 24, COR_N: 25,
  // parts of a structure, against the rest of it: the funnels of the left ventricle and of
  // its wall (before the regional stretch), the lobe and the three tubes of the right
  // ventricle (the lobe for the lumen and for the wall), the right atrium's appendage and orifice
  LV_IN: 26, LV_OUT: 27, EPI_IN: 28, EPI_LOW: 29, EPI_OUT: 30, RV_LOBE: 31, RV_WALL_LOBE: 32, RV_IN: 33, RV_CONE: 34, RV_OUT: 35, RAA: 36, RA_ORIFICE: 37,
};
const STRIDE = 38, COR_GROUP = 12, RHO = HALF_DIAGONAL + STEP_OUT;
/** Coronary segments whose lumen stays this far away (cm) change nothing: the widest fat
 *  sheath, and the reach of the parietal layer's envelope round it (anatomy.js). */
export const corReach = (K) => K.COR_SHEATH + K.PERI.gap + K.PERI.thick + K.COR_ENV_K + 0.01;

const seg = (s, r = Math.max(s.r1 ?? s.r, s.r2 ?? s.r1 ?? s.r)) => [s.a, s.b, r];
const slopeOf = (a, b, ra, rb) => Math.abs(rb - ra) / (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1e-6);
const along = (a, n, t) => [a[0] + n[0] * t, a[1] + n[1] * t, a[2] + n[2] * t];
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Constants of one geometry. K: the constants of anatomy.js the shapes are built from. */
function prepare(A, K) {
  const L = A.lv, M = L.M, Av = L.A, lo = L.lvot, sc = 1 - (L.radBoost || 0), ws = 1 / sc, P = {};
  // left ventricle: the inflow funnel (two cones), the outflow tract
  const ma = [M[0] * L.sR, M[1] - 1.3, (M[2] + 0.2) * L.sR], mb = [M[0], M[1] + 0.1, M[2]], mp = lerp(ma, mb, K.MV_INFLOW_HOLD), ra = 1.8 * L.sR;
  const ab = along(Av, K.U_AO, 0.03), rv = K.AO.annR * 0.97;
  P.lv = packSegments([[ma, mp, ra], [mp, mb, Math.max(ra, L.mvR)], [lo, ab, Math.max(L.lvotR, rv)]]);
  P.lvSlope = [0, slopeOf(mp, mb, ra, L.mvR), slopeOf(lo, ab, L.lvotR, rv)];
  // ... and the wall round them, at the thickest the wall ever is
  const inc = L.wall - L.wallDia;
  P.wall = (L.wallDia + Math.max(0, inc) * (1 + K.THICK_MOD)) * ws;
  const e1 = [M[0], M[1] + 0.12, M[2]], wb = L.wall * 0.8, mid = lerp(lo, Av, K.LVOT_MUSC), rm = L.lvotR + (rv - L.lvotR) * K.LVOT_MUSC, rt = K.AO.annR + 0.3;
  P.epi = packSegments([[ma, e1, Math.max(ra + wb * ws, L.mvR + 0.3)], [lo, mid, Math.max(L.lvotR, rm) + P.wall], [mid, Av, Math.max(rm + P.wall, rt)]]);
  P.epiSlope = [Math.max(slopeOf(ma, e1, ra + wb, L.mvR + 0.3), slopeOf(ma, e1, ra + wb * ws, L.mvR + 0.3)), slopeOf(lo, mid, L.lvotR, rm),
    Math.max(slopeOf(mid, Av, rm + P.wall, rt), slopeOf(mid, Av, rm - L.wallDia * ws, rt))];
  P.sc = sc; P.stretch = ws - 1;
  P.mvLift = Math.abs(L.mvK || 0) * Math.max(1 - K.MV_W_MEAN, K.MV_W_MEAN - K.MV_W_CURTAIN);
  // right ventricle
  const T = A.valves.tricuspid.c, n = A.valves.tricuspid.n, o = A.rvot, oR = A.rvotR;
  const ta = along(T, n, -1.1), tb = along(T, n, 0.03);
  P.rv = packSegments([[ta, tb, Math.max(2.05, K.TV_R)], [o[0], o[1], Math.max(oR[0], oR[1])], [o[1], o[2], Math.max(oR[1], oR[2])]]);
  P.rvSlope = slopeOf(ta, tb, 2.05, K.TV_R);
  P.disc = packSegments([[along(T, n, -0.6), along(T, n, 0.1), K.TV_R]]);
  // atria
  const inl = Math.max(0.8, K.LA_INFLOW * Math.hypot(A.la.c[0] - M[0], A.la.c[1] - M[1], A.la.c[2] - M[2]));
  const fa = [M[0], M[1] - 0.03, M[2]];
  P.la = packSegments([[fa, along(M, A.la.a, inl), L.mvR * 0.98]]);
  P.laa = groupSegments(A.la.aa.map((s) => seg(s)), 0.22);
  P.pv = groupSegments(A.pv.veins.map((s) => seg(s, s.r)), 0.3);
  const v = A.svc, w = A.ivc, sv = A.ra.sv, fl = A.ra.svcFlare, c = A.ra.c;
  P.raa = groupSegments(A.ra.aa.map((s) => seg(s)), 0.3);
  P.ra = packSegments([[v.a, v.b, v.r], [v.b, v.c || v.b, v.r], [w.a, w.b, w.r], [w.a, v.a, Math.max(w.r * 1.1, v.r * 0.9)], [sv.a, sv.b, sv.r],
    [v.a, c, Math.max(v.r * 0.85, 1.0)], [fl.a, fl.b, Math.max(v.r, K.CAVA.flareR)], [along(T, n, -0.03), along(T, n, 0.8), K.TV_R * 0.98]]);
  // great arteries: a sinus is a ball swept along the root's swing
  const ao = A.ao, sw = ao.swing || [0, 0, 0], swl = Math.hypot(sw[0], sw[1], sw[2]);
  P.root = packSegments([[ao.root.a, ao.root.b, Math.max(ao.root.r1, ao.root.r2)], ...ao.sinus.map((s) => [s, [s[0] + sw[0], s[1] + sw[1], s[2] + sw[2]], ao.sinusR])]);
  P.asc = groupSegments(ao.ascSegs.map((s) => seg(s)), 0);
  P.shear = 1 / Math.sqrt(1 + (1.5 * swl / (K.SINUS_SHEAR - K.SINUS_SHEAR0)) ** 2);
  const t = ao.dta, m = t.mid || t.top;
  P.arch = groupSegments(ao.arch.slice(0, ao.arch.length - K.ARCH_HEADS), 0); P.heads = groupSegments(ao.archBranch, 0.3);
  P.dta = packSegments([[t.a, t.b, t.r], [t.top, m, t.r], [m, t.a, t.r], [K.POST_BED_TOP, t.a, t.r]]);
  const pm = A.pa.main;
  P.pa = groupSegments([[pm.a, pm.b, Math.max(pm.r1, pm.r2)], ...A.pa.branch], 0.4);
  P.cs = groupSegments(A.cs.map((s) => seg(s, s.r)), 0.2);
  P.bcv = groupSegments(A.bcv.map((s) => seg(s, s.r)), 0);
  P.crista = groupSegments((A.crista || []).map((s) => seg(s, s.r)), 0.25);
  P.eust = groupSegments((A.eustachianRim || []).map((s) => seg(s, Math.max(s.ra, s.r))), 0.08);
  // muscles in the cavities
  P.pap = A.pap.map((p) => packSegments([[p.a, p.b, Math.max(p.rb, p.rt)], ...(p.root ? [[p.root.a, p.root.b, Math.max(p.root.rb, p.root.rt)]] : [])]));
  const rp = A.rvPap, web = A.rvWeb, q = A.rvPapP;
  P.mod = packSegments([[A.mod.a, A.mod.b, A.mod.r], ...(rp ? [[rp.a, rp.b, Math.max(rp.r, rp.rt ?? rp.r * 0.6)]] : []), ...(web ? [[web.j, web.j, web.lim]] : [])]);
  P.modK = [0, ...(rp ? [0.35] : []), ...(web ? [0.2] : [])];
  P.modP = q ? packSegments([[q.a, q.b, Math.max(q.r, q.rt)]]) : null;
  P.cor = [];
  for (let i = 0; i < (A.cor || []).length; i += COR_GROUP) P.cor.push(groupSegments(A.cor.slice(i, i + COR_GROUP).map((s) => seg(s)), 0));
  return P;
}

/** The left ventricle's cavity (lvBody of anatomy.js) in ED units and back: the widest and
 *  the narrowest the cavity's scale can be there bound the profile it is read from. */
function ventricleBelow(x, y, z, A, P, K) {
  const L = A.lv, V = K.LVP, r = Math.hypot(x, z), k = L.lvScale - 1;
  const sAt = (yy, dA) => (yy - L.apexY - dA) / (L.sL - dA / V.len);
  const s0 = Math.min(sAt(y - RHO, 0), sAt(y - RHO, L.apexLift)), s1 = Math.max(sAt(y + RHO, 0), sAt(y + RHO, L.apexLift));
  const held = s1 > V.sTop - K.SEPT_FADE ? 1 - K.BASE_HOLD : 1;
  const g0 = k > 0 ? 1 + k * held : 1 + k, g1 = k > 0 ? 1 + k * (1 + K.BASE_SPH) : 1 + k * held;
  const sS0 = L.rwma ? Math.min(L.sS, 1) : L.sS, sS1 = L.rwma ? Math.max(L.sS, 1) : L.sS;
  const R0 = sS0 * g0, R1 = sS1 * g1, l0 = L.rwma ? Math.min(L.sL, L.sLDia) : L.sL, l1 = L.rwma ? Math.max(L.sL, L.sLDia) : L.sL;
  const rho0 = Math.max(0, r - RHO) / R1, rho1 = (r + RHO) / (R0 * P.sc);
  let d = 1e9;
  if (s0 <= V.sEq) {
    const h0 = (V.sEq - Math.min(s1, V.sEq)) / V.sEq, h1 = (V.sEq - s0) / V.sEq;
    const k1 = Math.hypot(rho0 / V.b, h0);
    d = k1 < 1 ? V.sEq * (k1 - 1) : Math.max(V.b * (k1 - 1), k1 * (k1 - 1) / Math.hypot(rho1 / (V.b * V.b), h1 / V.sEq));
  }
  if (s1 > V.sEq) {
    const side = rho0 - V.b, dr = (V.b - V.rTop) * 2.5 / (V.sTop - V.sEq);
    d = Math.min(d, Math.max(side > 0 ? side / Math.sqrt(1 + dr * dr) : side, Math.max(s0, V.sEq) - V.sTop));
  }
  return d * (d > 0 ? Math.min(R0, l0) : Math.max(R1, l1));
}
/** An atrium (sdAtrium): the roof descent and the emptying of the free wall map the point
 *  outward by at most 1 / g and 1 / f, and scale the distance back by g or f only when a
 *  wall is laid on. inflate 0: the lumen. */
function atriumBelow(x, y, z, E, inflate, K) {
  const g = E.g && E.g < 0.999 ? E.g : 1, f = E.f && E.f < 0.999 && E.sn ? E.f : 1, a = E.a, u = E.sn;
  if (g < 1) {
    const h = (x - E.fl[0]) * a[0] + (y - E.fl[1]) * a[1] + (z - E.fl[2]) * a[2];
    if (h > 0) { const k = h * (1 / g - 1); x += a[0] * k; y += a[1] * k; z += a[2] * k; }
  }
  if (f < 1) {
    const s = -((x - K.IAS_P[0]) * u[0] + (y - K.IAS_P[1]) * u[1] + (z - K.IAS_P[2]) * u[2]);
    if (s > 0) { const k = s * (1 / f - 1); x -= u[0] * k; y -= u[1] * k; z -= u[2] * k; }
  }
  let dx = x - E.c[0], dy = y - E.c[1], dz = z - E.c[2];
  if (E.sw > 0) {
    const t = Math.min(E.sw, Math.max(0, dx * u[0] + dy * u[1] + dz * u[2]));
    dx -= u[0] * t; dy -= u[1] * t; dz -= u[2] * t;
  }
  const p = dx * E.e1[0] + dy * E.e1[1] + dz * E.e1[2], v = dx * a[0] + dy * a[1] + dz * a[2], w = dx * E.e2[0] + dy * E.e2[1] + dz * E.e2[2];
  const rho = RHO / (g * f), d = ellipsoidBelow(p, v, w, E.r1, E.rl, E.r2, rho);
  if (!inflate) return d;
  return Math.min((d > 0 ? d * g * f : d) - inflate, ellipsoidBelow(p, v, w, E.r1 + inflate, E.rl + inflate, E.r2 + inflate, rho));
}

function fill(s, x, y, z, at, K, reach) {
  const A = s.A, P = s.P, R = s.rec, L = A.lv, seg0 = (S, i, more = 0) => segmentBelow(S, i, x, y, z) - RHO - more;
  const put = (i, v) => { R[at + i] = v - EPS; };
  const group = (S) => groupBelow(S, x, y, z, RHO);

  // how far the annular lifts can move a point of this cell up or down
  const lift = (c, most) => { const h = Math.abs(y - c[1]) - RHO; return h > 2.2 ? 0 : most * (1 - smoothstep(0.8, 2.2, h)); };
  const T = A.valves.tricuspid.c;
  const mv = lift(L.M, P.mvLift), tv = Math.hypot(x - T[0], z - T[2]) - RHO > K.TV_R + 0.6 ? 0 : lift(T, K.TV_DIP.dip);

  // left ventricle; its wall
  const back = (d) => (d > 0 ? d * P.sc : d), wide = P.stretch * (Math.hypot(x, z) + RHO);
  const body = ventricleBelow(x, y, z, A, P, K);
  const vIn = smin(frustumBelow(seg0(P.lv, 0, mv + wide), P.lvSlope[0]), frustumBelow(seg0(P.lv, 1, mv + wide), P.lvSlope[1]), 0.1), vOut = frustumBelow(seg0(P.lv, 2, wide), P.lvSlope[2]);
  const eIn = frustumBelow(seg0(P.epi, 0, mv + wide), P.epiSlope[0]), eLow = frustumBelow(seg0(P.epi, 1, wide), P.epiSlope[1]), eOut = frustumBelow(seg0(P.epi, 2, wide), P.epiSlope[2]);
  const lv = back(smin(smin(body, vIn, 0.4), vOut, 0.35)), epi = back(smin(smin(smin(body - P.wall, eIn, 0.5), eLow, 0.5), eOut, 0.5));
  put(AT.LV_IN, vIn); put(AT.LV_OUT, vOut); put(AT.EPI_IN, eIn); put(AT.EPI_LOW, eLow); put(AT.EPI_OUT, eOut);
  put(AT.LV, lv); put(AT.LV_EPI, epi);

  // right ventricle: the lumen, and the lumen grown by the wall. The body tapers to the apex:
  // its semi-axes lie between those at the lower and the upper end of the cell.
  const c = A.rv.c, r = A.rv.r, f = A.inflow, taper = (yy) => { const u = Math.min(1, Math.max(0, (c[1] - yy) / r[1] / 0.9)); return 1 - 0.3 * u * u; };
  const t0 = taper(y - RHO), t1 = taper(y + RHO), q0 = frustumBelow(seg0(P.rv, 0, tv), P.rvSlope), q1 = seg0(P.rv, 1), q2 = seg0(P.rv, 2);
  const right = (w, lobeAt) => {
    const a = r[0] * t1 + w, b = r[1] + w, e = r[2] * t1 + w, a0 = r[0] * t0 + w, e0 = r[2] * t0 + w, lo = Math.min(a0, b, e0), rho = RHO / lo;
    const u = x - c[0], v = y - c[1], q = z - c[2], k1 = Math.hypot(u / a, v / b, q / e) - rho;
    let d = k1 < 1 ? Math.max(a, b, e) * (k1 - 1) : Math.max(lo * (k1 - 1), k1 * (k1 - 1) / (Math.hypot(u / (a0 * a0), v / (b * b), q / (e0 * e0)) + rho / lo));
    const lobe = ellipsoidBelow(x - f.c[0], y - f.c[1], z - f.c[2], f.r[0] + w, f.r[1] + w, f.r[2] + w, RHO);
    put(lobeAt, lobe);
    d = smin(smin(d, lobe, 0.9), q0 - w, 0.4);
    return smin(smin(d, q1 - w, 0.8), q2 - w, 0.5);
  };
  let rv = smin(right(0, AT.RV_LOBE), seg0(P.disc, 0, tv), 0.15);
  if (L.septFlat) rv = smin(rv, epi, 0.3);
  const rvw = right(A.rvWall, AT.RV_WALL_LOBE);
  put(AT.RV, rv); put(AT.RV_WALL, rvw); put(AT.RV_IN, q0); put(AT.RV_CONE, q1); put(AT.RV_OUT, q2);

  // left atrium with its appendage and veins; the wall over it
  const S = A.ias, across = (o) => (x - o[0]) * S.n[0] + (y - o[1]) * S.n[1] + (z - o[2]) * S.n[2];
  const axis = (o, u) => (x - o[0]) * u[0] + (y - o[1]) * u[1] + (z - o[2]) * u[2];
  const laa = group(P.laa), pv = group(P.pv), inflow = seg0(P.la, 0, mv);
  let la = atriumBelow(x, y, z, A.la, 0, K);
  if (S.lf) la = Math.min(la, ellipsoidBelow(axis(S.lf.c, S.lf.u), axis(S.lf.c, S.lf.b), across(S.lf.c), K.LA_SEPT.ru, K.LA_SEPT.rb, K.LA_SEPT.rn, RHO));
  if (S.hc) la = smin(la, ellipsoidBelow(axis(S.hc, S.hu) - K.ASD_FACE.up, axis(S.hc, S.hb) - K.ASD_FACE.bk, across(S.hc) + K.ASD_FACE.dn, K.ASD_FACE.ru, K.ASD_FACE.rb, K.ASD_FACE.rn, RHO), 0.3);
  la = Math.min(smin(la, laa, 0.14), smin(laa, inflow, K.LAA_LIP));
  put(AT.LA, smin(smin(la, pv, 0.4), inflow, 0.6)); put(AT.LAA, laa); put(AT.PV, pv);
  const law = smin(smin(atriumBelow(x, y, z, A.la, 0.22, K), inflow - 0.22, 0.6), laa - 0.15, 0.35);
  put(AT.LA_WALL, law);

  // right atrium with its appendage and the cavae; the wall over it, and over the cavae
  const raa = group(P.raa), orifice = seg0(P.ra, 7, tv), G = P.ra, svc = Math.min(seg0(G, 0), seg0(G, 1)), ivc = seg0(G, 2), sinus = seg0(G, 3), sv = seg0(G, 4), fun = seg0(G, 5), fla = seg0(G, 6);
  let ra = smin(atriumBelow(x, y, z, A.ra, 0, K), raa, 0.7);
  ra = smin(smin(smin(smin(smin(smin(ra, svc, 0.9), ivc, 0.6), sinus, 0.6), sv, 0.6), fun, 0.5), fla, 0.4);
  put(AT.RA, smin(ra, orifice, 0.3)); put(AT.RAA, raa); put(AT.RA_ORIFICE, orifice);
  const raw = smin(atriumBelow(x, y, z, A.ra, 0.22, K), raa - 0.15, 0.4), rat = Math.min(svc - 0.1, ivc - 0.1, Math.min(sinus, sv, fun, fla) - 0.18);
  put(AT.RA_WALL, raw); put(AT.RA_TUBES, rat);

  // great arteries
  let root = seg0(P.root, 0);
  for (let i = 1; i < 4; i++) { const e = seg0(P.root, i); root = smin(root, e > 0 && e < 0.6 ? e * P.shear : e, 0.3); }
  root = smin(root, group(P.asc), 0.4);
  const pa = group(P.pa), cs = group(P.cs);
  const arch = smin(groupBelow(P.heads, x, y, z, RHO, group(P.arch)), Math.min(seg0(P.dta, 0), seg0(P.dta, 1), seg0(P.dta, 2)), 0.6);
  put(AT.ROOT, root); put(AT.ARCH, arch); put(AT.BED, seg0(P.dta, 3)); put(AT.PA, pa); put(AT.CS, cs); put(AT.BCV, group(P.bcv));

  // the heart as one body: its walls, with the veins' walls, and as the fluid sees it
  const core = smin(smin(smin(epi, rvw, 0.3), law, 0.4), raw, 0.4), all = smin(core, Math.min(pv - 0.1, rat, cs - 0.1), 0.4);
  put(AT.CORE, core); put(AT.ALL, all);
  put(AT.ENVELOPE, smin(smin(smin(core, root - A.ao.wall, 0.4), pa - A.pa.wall, 0.4), cs - 0.35, 0.3));

  // folds carved from the right atrium (asked for near it only), muscles in the cavities.
  // A papillary muscle is filleted to the wall only within K.PAP.fillet of itself, and the
  // posterior one of the right ventricle within K.PPM_FILLET: farther out neither is there.
  const nearRA = ra < 1.2;
  put(AT.CRISTA, nearRA ? group(P.crista) : -Infinity);
  put(AT.EUST, nearRA ? Math.min(1, group(P.eust)) : -Infinity);
  let pap = 1e9;
  for (const Q of P.pap) { const m = seg0(Q, 0) - K.PAP.fillet; pap = Math.min(pap, Q.length > 8 ? smin(m, seg0(Q, 1), 0.35) : m); }
  put(AT.PAP, pap);
  let mod = seg0(P.mod, 0);
  for (let i = 1; i < P.modK.length; i++) mod = smin(mod, seg0(P.mod, i), P.modK[i]);
  put(AT.MOD, P.modP ? Math.min(mod, seg0(P.modP, 0) - K.PPM_FILLET) : mod);

  // coronary segments that reach into the cell (they are asked for within 1.5 cm of a wall)
  R[at + AT.COR_FROM] = s.lists.length;
  if (all - EPS < 1.5) P.cor.forEach((Q, g) => {
    if (Math.hypot(x - Q.x, y - Q.y, z - Q.z) - Q.R - RHO >= reach) return;
    for (let i = 0; i < Q.n; i++) if (seg0(Q.S, i) - EPS < reach) s.lists.push(g * COR_GROUP + i);
  });
  R[at + AT.COR_N] = s.lists.length - R[at + AT.COR_FROM];
}

/** The cells of the heart's body, for the constants K of anatomy.js. */
export const createHeartCells = (K) => createCells({ stride: STRIDE, prepare: (A) => prepare(A, K), fill: (s, x, y, z, at) => fill(s, x, y, z, at, K, corReach(K)) });
