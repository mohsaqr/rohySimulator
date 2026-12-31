// Based on EchoSim (js/main.js, commit e237e10), MIT, Copyright (c) 2026 Lasker Daemon; changed for Echoyon.
// See LICENSE-EchoSim and NOTICE.md.
//
// The probe of a view, moved by hand (main.js effectiveProbe), and the scanner settings
// that go with a transthoracic window (main.js setView).
import { applyTrack } from './engine/views.js';
import { norm, vadd, vrot, vscale, vsub } from './engine/mathutils.js';

/** The probe of `view` on this frame's heart, turned, tilted and slid by `move`. */
export function movedProbe(view, A, move) {
  let { pos, dir, lat, normal, target } = applyTrack(view.probe(), view, A);
  const turn = (axis, deg) => {
    const a = deg * Math.PI / 180;
    pos = vadd(target, vrot(vsub(pos, target), axis, a));
    dir = vrot(dir, axis, a); lat = vrot(lat, axis, a); normal = vrot(normal, axis, a);
  };
  if (move.rotateDeg) turn([0, 1, 0], move.rotateDeg);
  if (move.tiltDeg) turn(lat, move.tiltDeg);
  if (move.slideCm) pos = vadd(pos, vscale(lat, move.slideCm));
  return { pos, dir: norm(dir), lat: norm(lat), normal: norm(normal), target };
}

/** Thickness (cm) of the body wall under the probe. */
export const bodyWallCm = (name) => (name === 'SUBCOSTAL' ? 1.6 : /^A\dC$/.test(name) ? 1.4 : 2.0);
