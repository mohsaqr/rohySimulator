// Beats that differ from each other, put together from kept parts. A beat contracts from how
// full it began and fills up to how full it ends; so what is kept is not whole beats but how
// one contracts from one filling, and how one fills to another. Fillings are taken in steps
// (STEP of the case's stroke volume), so that similar beats share their pictures.
import { FULL_BEAT } from '../index.js';

/** The phase at which the ventricles are smallest: a beat's first part ends, its second begins. */
export const TURN = 28 / 64;
/** The step in which a filling is kept: a drawn beat's stroke volume, and its filling, are at
 *  most half of it (5 % of the case's stroke volume) from the real ones. */
export const STEP = 0.1;

// How many steps below full: the less a heart answers its beats, the nearer all of its
// fillings are to full, and the smaller the step.
const stepAt = (response) => STEP * (response > 0 ? Math.max(0.02, response) : 1);
const nearestStep = (share, response) => { const step = stepAt(response); return Math.max(0, 1 - Math.round((1 - share) / step) * step); };
// a part goes by how full it is at its open end, then by how empty: near fillings have near names
const nameOf = (full, emptied) => Math.round(full * 1e4) + Math.round(emptied * 1e4) / 1e5;

/** The part of a beat a phase belongs to: 0 contraction, 1 filling. */
export const partAt = (phase) => (phase < TURN ? 0 : 1);

/**
 * The parts that show a beat: { now: [contraction, filling], next, joined }, for setParts().
 * volumes: the beat's own (nextBeat); response: how much of it contracts. next: how the beat
 * after it contracts, if it answers as this one does.
 * The volumes in a part say all there is to say about the response: a beat that hardly
 * contracts is a beat that hardly empties.
 */
export function partsOf(volumes, response) {
  const start = nearestStep(volumes.start, response), end = nearestStep(volumes.end, response), emptied = start * (1 - response);
  const contraction = (from) => ({ part: 0, name: nameOf(from, from * (1 - response)), data: steadyAt(from, response) });
  return {
    now: [contraction(start), { part: 1, name: nameOf(end, emptied), data: end === 1 && emptied === 0 ? FULL_BEAT : { start: end, emptied, end, before: end - emptied } }],
    next: contraction(end), joined: start === end, start, end,
  };
}
/** The volumes of a rhythm that keeps to one filling, for a Doppler trace. */
export const steadyAt = (start, response) => (start === 1 && response === 1 ? FULL_BEAT : { start, emptied: start * (1 - response), end: start, before: start * response });

/** What a fibrillating heart shows is kept for this long, and then played back and forth. */
export const QUIVER_S = 4;
const SETTLED_S = 0.5;                           // (after this it has reached its full size)
/** Which second of the kept stretch plays, `seconds` after the fibrillation began. */
export function quiverAt(seconds) {
  if (seconds < QUIVER_S) return seconds;
  const span = QUIVER_S - SETTLED_S, t = (seconds - QUIVER_S) % (2 * span);
  return t < span ? QUIVER_S - t : SETTLED_S + t - span;
}
/** Pictures of a standstill in a picture that has noise, and how many of them are shown a second. */
export const STILL = Object.freeze({ pictures: 8, perSecond: 12 });
