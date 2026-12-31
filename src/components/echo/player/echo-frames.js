// The one place where the player's side meets Echoyon's driver (src/index.js), and nothing
// of the engine.
import {
  caseClock, createEcho, dopplerSites, measureSolved, pictureVariant, readCase, readDoppler, readMechanics, readPicture, readProbe, readView, SAMPLING, solveCase, stepsFor, transition,
} from '../index.js';
import { PlayerError, PlayerInputError } from './errors.js';
import { partAt, QUIVER_S, STILL } from './echo-rhythm.js';

/** The driver's sampling, coarsest first: what the player calls qualities. */
export const QUALITIES = Object.freeze([...SAMPLING].reverse());
/** Pictures in a beat the player chooses from, by the heart rate (createCyclePlayer: phases). */
export const PHASES = Object.freeze([16, 32, 64]);
const msOf = (rate) => (rate === null ? {} : { rrMs: 60000 / rate });

// readCase writes "not stated" as null, which the format itself does not allow: leave those out again.
function stated(v) {
  if (Array.isArray(v)) return v.map(stated);
  if (v === null || typeof v !== 'object') return v;
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => [k, stated(x)]));
}

/** The case part of a key: { case, rate }. Throws CaseFormatError, or InputError for a bad rrMs. */
export function caseKey(input, { rrMs = null } = {}) {
  const drawn = stated(readCase(input));
  delete drawn.case_id;                           // (the case's name does not change the picture)
  return { case: drawn, rate: caseClock(input, { rrMs }).rate };
}

/**
 * What the player needs for what is to be seen: { key, options, clock }.
 * key, options: for setKey(); clock: the case's caseClock(), whose phaseAt() is for tick().
 * rrMs: the length of the beat, needed only when the case's circulation follows the heart
 *   rate; then the key changes with the rate, in the driver's steps of 5 a minute.
 * heart, breathing: what the heart does with its beats (as for setBeats()); picture, doppler:
 *   as for setPicture() and setDoppler() (null: no Doppler).
 * A beating heart's key has parts (echo-rhythm.js): setKey() also needs `now`, from partsOf().
 * Everything is checked here, before it is part of a key: throws CaseFormatError, ViewError or InputError.
 */
export function echoKey({ case: input, view, probe = {}, rrMs = null, heart = {}, breathing = false, picture = {}, doppler = null }) {
  const state = readMechanics(heart), beating = state.mechanics === 'beating', clock = caseClock(input, { rrMs, breathing: beating && breathing }), look = readPicture(picture);
  // (nothing in the key that does not change the picture: it would only make the same picture
  // twice. The response is in the volumes of the beat, and the scales of the trace are not on the picture)
  const own = beating ? { mechanics: state.mechanics } : state.mechanics === 'fibrillating' ? { mechanics: state.mechanics, seed: state.seed } : { mechanics: state.mechanics };
  const key = { ...caseKey(input, { rrMs }), view: readView(view), probe: readProbe(probe), heart: own, breathing: beating && breathing, picture: look, doppler: doppler === null ? null : { ...readDoppler(doppler), pwNyquist: null, cwScale: readDoppler().cwScale }, variant: pictureVariant(look) };
  const options = beating ? { beats: clock.beats, twin: clock.twin, parts: { at: partAt } }
    : state.mechanics === 'fibrillating' ? { phases: [32, 64, 128], open: true } : { phases: look.realism > 0 ? STILL.pictures : 1, open: true };
  return { key, options, clock };
}
/** A text that is the same for every picture of one worked-out case. */
export const caseText = (key) => JSON.stringify([key.case, key.rate]);

/** The picture cannot be made for this case, view or probe, at any phase. confidential: its
 *  message says something about the patient. */
export class SetupError extends PlayerError {
  constructor(cause, confidential = false) { super(cause.message, cause.code ?? 'setup', { cause }); this.fatal = true; if (confidential) this.confidential = true; }
}

/** The size (px) in which pictures for a canvas of width x height are made: the canvas less
 *  the empty bands above and below the picture, or beside it. */
export function pictureSize(width, height) {
  // (as many pixels off each side, so that the picture lies as it would on the whole canvas;
  // beside a picture there has to be room for the depth ruler)
  const SHAPE = 496 / 420, RULER = 56, trimmed = (n, of) => Math.min(of, 2 * Math.ceil(n / 2) + of % 2);
  return { width: trimmed(height * SHAPE + RULER, width), height: trimmed(width / SHAPE + 1, height) };
}

/**
 * What does the work in one place (a worker, or the page): do(job) for a job { kind, data, solved }.
 * createCanvas(width, height): what to draw on (an OffscreenCanvas, or the page's canvas element).
 *
 * kind, data and what comes back:
 *  'draw'    { key, part, phase, beat, quality } -> { frame }: an ImageBitmap, a promise of one, or an ImageData
 *  'trace'   { key, volumes, rrMs, width, height } -> { frame, mode }: the Doppler trace of a steady rhythm
 *  'read'    { case, rate } -> { reading }: what the driver's measure() gives
 *  'solve'   { case, rate } -> {}
 *  'course'  { points } -> { steps: [{ at, case }] }: the cases on the way (prepareCourse)
 *  'sites'   { view } -> { sites }: the driver's dopplerSites()
 *
 * All but the last two carry solved: { id, data, forget }: the short name of a worked-out case;
 * the case itself the first time (null: it is here already, or is to be worked out now); and
 * the names that will not be used again. They answer with solved: the case, if it had to be
 * worked out here; else null.
 */
export function createEchoMaker({ width, height, createCanvas }) {
  const canvas = createCanvas(width, height), held = new Map();      // held: name -> worked-out case
  if (!canvas.getContext('2d')) throw new PlayerError('This canvas cannot be drawn on', 'no_canvas');
  const echo = createEcho({ canvas, createCanvas, sampling: QUALITIES[0] });
  const set = {};                                                    // what the echo is set to, by what sets it
  let tracing = null;                                                // the echo and canvas of the traces, made when one is asked for

  // -> [the case, whether it was worked out just now]
  function caseOf(input, rrMs, { id, data, forget = [] }) {
    for (const old of forget) held.delete(old);
    if (data) held.set(id, data);
    if (held.has(id)) return [held.get(id), false];
    let own;
    try { own = solveCase(input, rrMs); } catch (cause) { throw new SetupError(cause, true); }
    held.set(id, own);
    return [own, true];
  }
  const nameless = (key) => { const id = caseText(key); return { id, data: null, forget: [...held.keys()].filter((k) => k !== id) }; };

  // Set an echo to what a key says, as far as it is not that already.
  function aim(it, on, key, theCase, id) {
    const change = (what, value, apply) => {
      const text = JSON.stringify(value);
      if (on[what] === text) return;
      on[what] = null; apply(); on[what] = text;      // (if it fails, it is tried again the next time)
    };
    try {
      change('case', id, () => it.loadCase(theCase));
      change('picture', key.picture, () => it.setPicture(key.picture));
      change('place', [key.view, key.probe], () => { it.setView(key.view); it.setProbe(key.probe); on.doppler = null; });
      change('doppler', key.doppler, () => { it.setDoppler(null); if (key.doppler) it.setDoppler(key.doppler); });
    } catch (cause) { throw new SetupError(cause); }
  }
  const pictureOf = (from, w, h) => (from.transferToImageBitmap ? from.transferToImageBitmap()
    : typeof createImageBitmap === 'function' ? createImageBitmap(from) : from.getContext('2d').getImageData(0, 0, w, h));

  const does = {
    draw({ key, part = null, phase, beat, quality }, solved = nameless(key)) {
      if (!QUALITIES.includes(quality)) throw new SetupError(new PlayerInputError(`quality must be one of ${QUALITIES.join(', ')}, got ${String(quality)}`));
      const [theCase, isNew] = caseOf(key.case, msOf(key.rate), solved);
      aim(echo, set, key, theCase, solved.id);
      echo.setSampling(quality);
      const { mechanics } = key.heart, state = { ...key.heart }, at = { state, breathing: key.breathing };
      if (mechanics === 'beating') echo.renderAt(phase, beat, { ...at, ...(part && { volumes: part }) });
      else echo.renderAt(0, 0, { ...at, seconds: mechanics === 'fibrillating' ? phase * QUIVER_S : phase * STILL.pictures / STILL.perSecond });
      return { frame: pictureOf(canvas, width, height), solved: isNew ? theCase : null };
    },
    trace({ key, volumes, rrMs, width: w, height: h }, solved = nameless(key)) {
      const [theCase, isNew] = caseOf(key.case, msOf(key.rate), solved);
      if (tracing?.canvas.width !== w || tracing.canvas.height !== h) { const on = createCanvas(w, h); tracing = { canvas: on, set: {}, echo: createEcho({ trace: on, createCanvas }) }; }
      aim(tracing.echo, tracing.set, key, theCase, solved.id);
      tracing.echo.renderAt(0, 0);
      const { mode } = tracing.echo.drawTrace({ volumes, rrMs });
      return { frame: pictureOf(tracing.canvas, w, h), mode, solved: isNew ? theCase : null };
    },
    read({ case: input, rate }, solved = nameless({ case: input, rate })) {
      const [theCase, isNew] = caseOf(input, msOf(rate), solved);
      return { reading: measureSolved(theCase), solved: isNew ? theCase : null };
    },
    solve({ case: input, rate }, solved = nameless({ case: input, rate })) {
      const [theCase, isNew] = caseOf(input, msOf(rate), solved);
      return { solved: isNew ? theCase : null };
    },
    course: ({ points, stepMm }) => { try { return { steps: courseSteps(points, stepMm) }; } catch (cause) { throw new SetupError(cause, true); } },
    sites: ({ view }) => ({ sites: dopplerSites(view) }),
  };
  return { do: ({ kind, data, solved }) => does[kind](data, solved) };
}

/** The cases on the way along a course of points [{ at, case }], each as far from the one
 *  before as stepsFor() says: [{ at, case }], the first point first. */
export function courseSteps(points, stepMm) {
  const steps = [{ at: points[0].at, case: transition(points[0].case, points[1].case, 0) }];
  points.slice(1).forEach((to, i) => {
    const from = points[i], n = stepsFor(from.case, to.case, stepMm);
    for (let k = 1; k <= n; k++) steps.push({ at: from.at + (to.at - from.at) * k / n, case: transition(from.case, to.case, k / n) });
  });
  return steps;
}
