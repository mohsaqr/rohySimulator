// Which structures can matter near a point: a grid of cells over the heart, filled only
// where a point falls. Not from EchoSim.
//
// Every cell keeps, for each structure, a number the structure's signed distance is never
// below anywhere in that cell (heart-bounds.js, valve-bounds.js), and short lists of the
// coronary and chordal segments that reach into it. The engine compares those numbers with
// what the structure would have to be to change the answer, and leaves it out when it cannot.
//
// The cells belong to one geometry. A geometry is a new object every time the heart is
// worked out (geometryAt and its variants), and is not changed afterwards, so the object
// itself is the key: another phase, beat, beat state or breath is another object and starts
// with no cells. A swing or a quiver moves the point, not the geometry: they are applied
// before a cell is looked up.

/** Side of a cell (cm), and how far the grid reaches each way from the heart's origin. */
export const CELL = 0.75, REACH = 24;
const N = Math.round(2 * REACH / CELL), PER = 1 / CELL, MAX_CELLS = 16383, SLOTS = 2;
/** The furthest a point of a cell lies from its middle (cm), and a little more: the slope of
 *  a field is taken by stepping 0.03 cm away (anatomy.js epiGrad). */
export const HALF_DIAGONAL = CELL * Math.sqrt(3) / 2;
export const STEP_OUT = 0.031;

let _on = true;
/** Leave structures out where they cannot matter (true, the default), or ask every one about
 *  every point, as EchoSim does. The answers are the same; only the time differs. */
export function setCulling(on) { _on = !!on; }
export const culling = () => _on;

/** A store of cells for a few geometries at a time (the least recently used one gives way).
 *  stride: numbers per cell; prepare(A, extra): what filling needs, once per geometry;
 *  fill(slot, x, y, z, at): writes the cell whose middle is x, y, z into slot.rec from `at`. */
export function createCells({ stride, prepare, fill }) {
  const slots = [];
  let last = null, tick = 0, geometries = 0, cells = 0;
  const makeSlot = () => ({ A: null, extra: null, used: 0, n: 1, room: 1024, grid: new Uint16Array(N * N * N), touched: new Int32Array(1024), rec: new Float64Array(1024 * stride).fill(-Infinity, 0, stride), lists: [], P: null });
  /** The slot of a geometry; `extra` (its chordae) must be the same too, when it is given. */
  function slotOf(A, extra) {
    if (last !== null && last.A === A && last.extra === extra) return last;
    let s = slots.find((o) => o.A === A && o.extra === extra);
    if (!s) {
      if (slots.length < SLOTS) slots.push(s = makeSlot());
      else s = slots.reduce((a, b) => (b.used < a.used ? b : a));
      for (let i = 1; i < s.n; i++) s.grid[s.touched[i]] = 0;
      s.A = A; s.extra = extra; s.n = 1; s.lists.length = 0; s.P = prepare(A, extra);
      geometries++;
    }
    s.used = ++tick;
    return (last = s);
  }
  /** Where the record of a point's cell starts in slot.rec; 0, a record that leaves nothing
   *  out, for a point outside the grid. */
  function cellAt(s, x, y, z) {
    const fx = (x + REACH) * PER, fy = (y + REACH) * PER, fz = (z + REACH) * PER;
    if (!(fx >= 0 && fy >= 0 && fz >= 0 && fx < N && fy < N && fz < N)) return 0;
    const ix = fx | 0, iy = fy | 0, iz = fz | 0, k = (ix * N + iy) * N + iz, n = s.grid[k];
    if (n !== 0) return n * stride;
    if (s.n > MAX_CELLS) return 0;
    if (s.n === s.room) {
      s.room *= 2;
      const rec = new Float64Array(s.room * stride); rec.set(s.rec); s.rec = rec;
      const touched = new Int32Array(s.room); touched.set(s.touched); s.touched = touched;
    }
    const at = s.n * stride;
    fill(s, (ix + 0.5) * CELL - REACH, (iy + 0.5) * CELL - REACH, (iz + 0.5) * CELL - REACH, at);
    s.grid[k] = s.n; s.touched[s.n] = k; s.n++; cells++;
    return at;
  }
  /** For measuring: geometries prepared and cells filled so far, and the memory held (bytes). */
  const stats = () => ({ geometries, cells, bytes: slots.reduce((b, s) => b + s.grid.byteLength + s.rec.byteLength + s.touched.byteLength + 8 * s.lists.length, 0), perGeometry: slots.map((s) => s.n - 1) });
  /** Forget everything and give the memory back (the next point starts anew). */
  const clear = () => { last = null; slots.length = 0; };
  return { slotOf, cellAt, stats, clear };
}
