// The clock of the beats: what the caller says about them (setBeats), and from it where in
// which beat the heart is at a time, how full it is, and what state it is in. Plain values
// in and out; it draws nothing and reads no clock of its own.
import { InputError } from './errors.js';
import { AT_REST, FULL_BEAT, nextBeat, readMechanics, steadyBeat } from './rhythm.js';

export const RR_MS = Object.freeze([200, 4000]);
const TIME = [-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER];
const SETTLE_MS = 800;                           // a heart that stops half filled, or in a swing, fills and comes to rest in this time
const MANY = 200;                                // beats after which a regular rhythm has long settled

/** A number inside a range, or InputError. */
export function number(v, name, [lo, hi]) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new InputError(`${name} must be a number from ${lo} to ${hi}, got ${String(v)}`);
  return v;
}

/**
 * What a caller says about the beats, checked and written out. See setBeats() in index.js.
 * Throws InputError.
 */
export function readBeats({ lastBeatMs, rrMs, repeat = false, beat = null, breathing = false, ...state } = {}) {
  const heart = readMechanics(state), beating = heart.mechanics === 'beating';
  number(lastBeatMs, 'lastBeatMs', TIME);
  if (beating || rrMs !== undefined) number(rrMs, 'rrMs', RR_MS);
  for (const [name, v] of Object.entries({ repeat, breathing })) if (typeof v !== 'boolean') throw new InputError(`${name} must be true or false`);
  if (beat !== null && !Number.isInteger(beat)) throw new InputError('beat must be a whole number');
  return { lastBeatMs, rrMs: rrMs ?? null, repeat, beat, breathing, heart };
}

/**
 * Create a beat clock. phaseAt(sinceMs, rrMs) in at(): where in a beat of rrMs the heart is.
 * Each run of beats is { from, rrMs, repeat, beat, heart, previous }: previous are the volumes
 * of the beat before it. A state without beats begins when the beat it falls in is over.
 */
export function createBeatClock() {
  let run = null, breathing = false, rr = null;

  // the volumes of the nth beat of a run
  function volumesOf(r, n) {
    const step = { rrMs: r.rrMs, response: r.heart.response, solvedAtMs: r.solvedAtMs };
    if (n > MANY) return steadyBeat(step);
    let v = r.previous;
    for (let i = 0; i <= n; i++) v = nextBeat(v, step);
    return v;
  }
  const goneAt = (r, t) => (r.repeat ? Math.max(0, Math.floor((t - r.from) / r.rrMs)) : 0);

  function beatAt(r, t, phaseAt) {
    const n = goneAt(r, t);
    if (r.at?.n !== n) r.at = { n, volumes: volumesOf(r, n) };
    return { phase: phaseAt(Math.max(0, t - r.from - n * r.rrMs), r.rrMs), beat: r.beat + n, volumes: r.at.volumes, state: r.heart, seconds: 0 };
  }
  return {
    get rrMs() { return rr; },
    get breathing() { return breathing; },

    /** Take what readBeats() gave. solvedAtMs: see nextBeat. swings: the heart swings (tamponade). */
    set({ lastBeatMs: t, rrMs, repeat, beat, heart, breathing: breathes }, { solvedAtMs, swings = false } = {}) {
      breathing = breathes; rr = rrMs ?? rr;
      if (heart.mechanics !== 'beating') {
        if (run?.heart.mechanics === heart.mechanics && run.heart.seed === heart.seed) return;      // (it goes on)
        const next = { from: t, heart, beat: beat ?? (run ? run.beat : 0), before: null, settle: null };
        if (run?.heart.mechanics === 'beating') {
          const n = goneAt(run, t), last = volumesOf(run, n), over = run.from + (n + 1) * run.rrMs;
          next.before = { ...run, repeat: false, from: run.from + n * run.rrMs, beat: run.beat + n, previous: n ? volumesOf(run, n - 1) : run.previous, at: null };
          next.from = Math.max(t, over); next.beat = beat ?? run.beat + n + 1;
          if (last.end < 0.999 || swings) {
            const response = readMechanics({ response: 0 });
            next.settle = { from: next.from, rrMs: SETTLE_MS, repeat: false, beat: next.beat, heart: response, previous: last, at: null };
            next.from += SETTLE_MS;
          }
        }
        run = next;
        return;
      }
      const beats = run?.heart.mechanics === 'beating', same = beats && run.from === t;
      const gone = !run || same ? 0 : beats && run.repeat ? Math.max(1, Math.round((t - run.from) / run.rrMs)) : 1;
      const previous = !run ? FULL_BEAT : !beats ? AT_REST : same ? run.previous : volumesOf(run, gone - 1);
      run = { from: t, rrMs, repeat, beat: beat ?? (run ? run.beat + gone : 0), heart, solvedAtMs, previous, at: null };
    },

    /** The moment at a time: { phase, beat, volumes, state, seconds, breathing }, or null before the first set(). */
    at(t, phaseAt) {
      if (!run) return null;
      const { heart } = run;
      if (heart.mechanics === 'beating') return { ...beatAt(run, t, phaseAt), breathing };
      if (t < run.from && run.before) return { ...beatAt(run.settle && t >= run.settle.from ? run.settle : run.before, t, phaseAt), breathing };
      return { phase: 0, beat: run.beat, volumes: AT_REST, state: heart, seconds: Math.max(0, t - run.from) / 1000, breathing };
    },
  };
}
