// What the heart does with the beats it is given: the states of cardiac arrest, a beat
// that contracts weakly, and a beat that had too little time to fill. The CASE says what
// the patient's heart is; this is the state of the BEAT, which comes from outside at run
// time with the beat times. Pure functions: nothing here keeps a state of its own.
//
// Volumes are shares of the case's own stroke volume, counted from its end-systolic volume:
// 1 is the ventricle filled as the case fills it, 0 emptied as the case empties it.
import { setIvcBreath } from './engine/anatomy.js';
import { breathOf, breathPath, geometryAt, geometryOfBeat, respPath, setQuiver, swingOffset } from './engine/cardiac-model.js';
import { smoothstep } from './engine/mathutils.js';
import { InputError } from './errors.js';

/** beating: every beat contracts (as far as its `response` says); standstill: nothing
 *  moves; fibrillating: a fine irregular quiver, nothing is ejected. */
export const MECHANICS = Object.freeze(['beating', 'standstill', 'fibrillating']);

const isNumber = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/**
 * The state of the heart's beat, with its defaults. { mechanics, response, seed }:
 * response 0..1: how much of the case's contraction an electrical beat brings about
 * (1 the case's own, small values the flicker of pulseless activity, 0 none);
 * seed: a whole number, which quiver a fibrillation shows. Throws InputError.
 */
export function readMechanics(state = {}) {
  if (state === null || typeof state !== 'object' || Array.isArray(state)) throw new InputError('The state of the beat must be an object');
  for (const k of Object.keys(state)) if (!['mechanics', 'response', 'seed'].includes(k)) throw new InputError(`Unknown field ${JSON.stringify(k)} in the state of the beat; known: mechanics, response, seed`);
  const { mechanics = 'beating', response = 1, seed = 0 } = state;
  if (!MECHANICS.includes(mechanics)) throw new InputError(`mechanics must be one of ${MECHANICS.join(', ')}, got ${JSON.stringify(mechanics)}`);
  if (!isNumber(response, 0, 1)) throw new InputError(`response must be a number from 0 to 1, got ${String(response)}`);
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647) throw new InputError(`seed must be a whole number from 0 to 2147483647, got ${String(seed)}`);
  return Object.freeze({ mechanics, response, seed });
}

// Filling. Contraction and relaxation take SYSTOLE.ms of a beat of SYSTOLE.rr and shorten
// with the square root of the R-R interval, as in the engine; the rest is filling time. A
// ventricle fills like a chamber through a resistance: quickly at first, then ever more
// slowly, 1 - exp(-t / TAU). TAU was chosen so that the rule follows the stroke volume the
// circulation itself reaches when it is solved at 100 to 160 beats a minute.
const SYSTOLE = { ms: 427, rr: 833 }, TAU = 55, FULL_RR = 600;
const filled = (rrMs) => 1 - Math.exp(-Math.max(0, rrMs - SYSTOLE.ms * Math.sqrt(rrMs / SYSTOLE.rr)) / TAU);
/**
 * Share (0..1) of the missing volume that flows in when the next beat comes after rrMs.
 * 1 from 600 ms upwards: up to 100 beats a minute a case shows exactly what it states.
 * solvedAtMs: the R-R interval the case's circulation was solved at, when it follows the
 * heart rate (its volumes then already hold the shorter filling).
 */
export function fillingShare(rrMs, solvedAtMs = FULL_RR) {
  if (!isNumber(rrMs, Number.MIN_VALUE, Number.MAX_VALUE)) throw new InputError(`rrMs must be a number above 0, got ${String(rrMs)}`);
  if (!isNumber(solvedAtMs, Number.MIN_VALUE, Number.MAX_VALUE)) throw new InputError(`solvedAtMs must be a number above 0, got ${String(solvedAtMs)}`);
  return Math.min(1, filled(rrMs) / Math.max(1e-9, filled(Math.min(solvedAtMs, FULL_RR))));
}

/** The case's own steady beat, and the heart at rest: filled, and still. */
export const FULL_BEAT = Object.freeze({ start: 1, emptied: 0, end: 1, before: 1 });
export const AT_REST = Object.freeze({ start: 1, emptied: 1, end: 1, before: 0 });

/**
 * The volumes of the next beat. previous: those of the beat before it (FULL_BEAT for the
 * first); rrMs: the time from this beat to the next; response: see readMechanics.
 * The beat starts with what the one before left it, so after a short interval it ejects
 * less. Its stroke volume is (start - emptied) times the case's.
 */
export function nextBeat(previous, { rrMs, response = 1, solvedAtMs } = {}) {
  if (!isNumber(response, 0, 1)) throw new InputError(`response must be a number from 0 to 1, got ${String(response)}`);
  const start = previous.end, emptied = start * (1 - response);
  return Object.freeze({ start, emptied, end: emptied + (1 - emptied) * fillingShare(rrMs, solvedAtMs), before: previous.end - previous.emptied });
}

/** The volumes of a regular rhythm that has settled (what nextBeat repeats to). */
export function steadyBeat({ rrMs, response = 1, solvedAtMs } = {}) {
  if (!isNumber(response, 0, 1)) throw new InputError(`response must be a number from 0 to 1, got ${String(response)}`);
  const share = fillingShare(rrMs, solvedAtMs), left = (1 - response) * (1 - share);
  const start = response === 0 ? 1 : share / (1 - left), emptied = start * (1 - response);
  return Object.freeze({ start, emptied, end: start, before: start - emptied });
}

/**
 * The heart at one moment, ready to be drawn or measured: the geometry geometryAt gives,
 * in the state the beat is in.
 * phase, beat: where in which beat (as today); volumes: this beat's (nextBeat, steadyBeat;
 * left out: the case's own); state: readMechanics; seconds: how long the present state has
 * lasted, on the caller's clock (only fibrillation reads it).
 * In standstill and fibrillation phase and beat are not read: nothing follows a beat.
 */
export function heartAt(path, { breathing = false, ...moment } = {}) {
  if (typeof breathing !== 'boolean') throw new InputError('breathing must be true or false');
  if (!breathing) return heartOf(path, moment);
  setIvcBreath(QUIET_BREATH * inspiration(moment.beat ?? 0, moment.phase ?? 0));
  try { return heartOf(path, moment); } finally { setIvcBreath(0); }
}
function heartOf(path, { phase = 0, beat = null, volumes = FULL_BEAT, state = readMechanics(), seconds = 0 } = {}) {
  if (!Number.isFinite(phase)) throw new InputError(`phase must be a number, got ${String(phase)}`);
  if (!isNumber(seconds, 0, Number.MAX_VALUE)) throw new InputError(`seconds must be a number from 0, got ${String(seconds)}`);
  if (state.mechanics !== 'beating') {
    // (between breaths, in the middle of a swing)
    const G = geometryOfBeat(0, beat == null ? path : respFixed(path), AT_REST), rest = swingOffset(path, beat, 0, 0);
    if (rest) G.swing = rest;
    return state.mechanics === 'fibrillating' ? setQuiver(G, seconds, state.seed) : G;
  }
  const own = volumes.start === 1 && volumes.emptied === 0 && volumes.end === 1 && volumes.before === 1;
  // (the swing and the breath's effect on filling are as large as the beat is)
  const p = ((phase % 1) + 1) % 1, moved = own ? 1 : volumes.before + (volumes.end - volumes.emptied - volumes.before) * smoothstep(0.2, 0.9, p);
  const breath = breathPath(path, beat, phase);
  const G = own ? geometryAt(phase, breath) : geometryOfBeat(phase, breath === path ? path : respPath(path, inspired(breath) * Math.min(1, moved)), volumes);
  const swing = swingOffset(path, beat, phase, moved);
  if (swing) G.swing = swing;
  return G;
}
// Quiet breathing narrows the inferior vena cava by a quarter of what a sniff does.
const QUIET_BREATH = 0.25;
/** How far breathed in (0..1) the patient is at a moment of a beat: a breath goes over
 *  three beats, the middle one breathed in; the same breath as tamponade's. */
export function inspiration(beat, phase) {
  const at = (b) => (breathOf(b) === 'insp' ? 1 : 0);
  return at(beat) + (at(beat + 1) - at(beat)) * smoothstep(0.55, 1, ((phase % 1) + 1) % 1);
}
const inspired = (p) => (p.resp === 'insp' ? 1 : p.resp === 'mix' ? p.respW : 0);
const respFixed = (path) => { const b = breathPath(path, 0, 0); return b === path ? path : respPath(path, 'exp'); };
