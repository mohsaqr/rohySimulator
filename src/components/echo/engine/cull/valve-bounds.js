// Which valves and chordae can reach into a cell (cells.js). Not from EchoSim.
// A leaflet is looked for only inside a drum round its annulus: within 3 cm of the centre, a
// little wider than the ring, and between two levels along the valve's axis (valveTissue in
// cardiac-model.js). The drum's level follows the annular lift, which moves a point up or
// down; the cell is grown by the most that can be.
import { createCells, HALF_DIAGONAL } from './cells.js';
import { EPS, packSegments, segmentBelow } from './minorants.js';

/** Record: the valves to ask (bit i: the i-th of `drums`), and what no chorda is nearer than. */
export const VALVE_AT = { MASK: 0, CHORDAE: 1 };

/** drums(A): per valve { c, flow, r, from, to, lift }: centre, axis, largest radius asked
 *  about, the lowest and highest level, the furthest the lift moves a point. */
export const createValveCells = (drums) => createCells({
  stride: 2,
  prepare: (A, chordae) => ({ drums: drums(A), chordae: packSegments((chordae || []).map((c) => [c.a, c.b, c.r])), n: (chordae || []).length }),
  fill(s, x, y, z, at) {
    let mask = 0, d = 1e9;
    s.P.drums.forEach((v, i) => {
      const dx = x - v.c[0], dy = y - v.c[1], dz = z - v.c[2], a = dx * v.flow[0] + dy * v.flow[1] + dz * v.flow[2];
      const rad = Math.hypot(dx - a * v.flow[0], dy - a * v.flow[1], dz - a * v.flow[2]), room = HALF_DIAGONAL + v.lift + EPS;
      if (Math.hypot(dx, dy, dz) - room <= 3 && rad - room <= v.r && a + room >= v.from && a - room <= v.to) mask |= 1 << i;
    });
    for (let i = 0; i < s.P.n; i++) d = Math.min(d, segmentBelow(s.P.chordae, i, x, y, z));
    s.rec[at] = mask; s.rec[at + 1] = d - HALF_DIAGONAL - EPS;
  },
});
