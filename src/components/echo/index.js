// Echoyon's public surface. See README.md and CASE_FORMAT.md.
import { breathPath, swingOffset } from './engine/cardiac-model.js';
import { mechPhase } from './engine/electrophysiology.js';
import { caseTiming, loadSolvedState, solvedState, timeOfPhase } from './engine/hemodynamics.js';
import { dialsPath } from './engine/dials.js';
import { DOPPLER_SITES, dopplerSites, EchoView, sectorPxPerCm } from './engine/echo.js';
import { PICTURE_PROFILES, pictureKey, pictureProfile, readRealism } from './engine/picture/profile.js';
import { ALL_VIEWS } from './engine/views.js';
import { createBeatClock, number, readBeats, RR_MS } from './beats.js';
import { casePath, readCase, SCHEMA_VERSION } from './case.js';
import { measureHeart } from './measure.js';
import { bodyWallCm, movedProbe } from './probe.js';
import { FULL_BEAT, heartAt, inspiration, readMechanics, steadyBeat } from './rhythm.js';
import { DisposedError, InputError, ViewError } from './errors.js';

export { SCHEMA_VERSION, LIMITS, TERRITORIES, VALVE_GRADES, VALVE_LESIONS, caseIssues, readCase } from './case.js';
export { EchoyonError, CaseFormatError, CaseUnreachableError, DisposedError, InputError, TransitionError, ViewError } from './errors.js';
export { caseAlong, stepsFor, transition, transitionIssues } from './transition.js';
export { FULL_BEAT, MECHANICS, nextBeat, readMechanics, steadyBeat } from './rhythm.js';
export { createBeatClock, readBeats } from './beats.js';
export { dopplerSites, PICTURE_PROFILES };

/** The views, in the order of a usual study: [{ name, label, depthCm }]. */
export const VIEWS = Object.freeze([
  ['PLAX', 'Parasternal long axis'], ['PSAX_AV', 'Parasternal short axis, aortic valve'], ['PSAX_MV', 'Parasternal short axis, mitral valve'],
  ['PSAX', 'Parasternal short axis, papillary muscles'], ['RVIT', 'Right-ventricular inflow'], ['A4C', 'Apical four-chamber'], ['A5C', 'Apical five-chamber'],
  ['A2C', 'Apical two-chamber'], ['A3C', 'Apical three-chamber'], ['SUBCOSTAL', 'Subcostal four-chamber'], ['SC_IVC', 'Subcostal, inferior vena cava'], ['SSN', 'Suprasternal'],
].map(([name, label]) => Object.freeze({ name, label, depthCm: ALL_VIEWS[name].depth })));

const MOVE = Object.freeze({ rotateDeg: 0, tiltDeg: 0, slideCm: 0, depthCm: null });
const MOVE_LIMITS = { rotateDeg: [-180, 180], tiltDeg: [-60, 60], slideCm: [-6, 6], depthCm: [6, 24] };
const RATE_STEP = 5, RATE = [40, 150];           // bpm: how finely, and how far, a circulation follows the rate
const NORMAL = { schema_version: SCHEMA_VERSION };
/** How coarsely a picture may be drawn: every point, every 2nd, 3rd or 4th each way. The
 *  coarsest works on a picture of half the size, so that everything it does costs less. */
export const SAMPLING = Object.freeze([1, 2, 3, 4]);
const HALF = 4;
/** Which way of drawing a picture this is: a picture kept from another one is not the same
 *  picture. (Raise the first number when a change to the engine changes the pictures.) */
export const PICTURE_VARIANT = `4|${SAMPLING.map((n) => `${n}:${n === HALF ? '1/2' : '1'}`).join(',')}`;
const BEATING = readMechanics(), REST_RR_MS = 60000 / 72;
const domCanvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height });
const SOLVED = 'echoyon-solved-1';               // (the mark of what solveCase() gives)
const REPEAT_MAX = 6;                            // (the longest cycle there is: a swing of 2 beats in a breath of 3)

const samplingOf = (n) => { if (!SAMPLING.includes(n)) throw new InputError(`sampling must be one of ${SAMPLING.join(', ')}, got ${String(n)}`); return n; };
const phaseOf = (v) => number(v, 'phase', [0, 1]);
const beatOf = (v) => { if (!Number.isInteger(v)) throw new InputError(`beat must be a whole number, got ${String(v)}`); return v; };
// The rate (beats a minute) a case's circulation runs at when a beat lasts rrMs; null: its reference rate.
const rateAt = (c, rrMs) => (c.circulation.follows_heart_rate && rrMs != null
  ? Math.min(RATE[1], Math.max(RATE[0], Math.round(60000 / rrMs / RATE_STEP) * RATE_STEP)) : null);

/** A probe movement with everything written out: `change` on top of `from` (default: the
 *  view's own position). Throws InputError for what is no movement, or out of range. */
export function readProbe(change = {}, from = MOVE) {
  if (change === null || typeof change !== 'object') throw new InputError('A probe movement must be an object');
  const next = { ...from };
  for (const [k, v] of Object.entries(change)) {
    if (!Object.hasOwn(MOVE_LIMITS, k)) throw new InputError(`Unknown probe movement ${JSON.stringify(k)}; known: ${Object.keys(MOVE_LIMITS).join(', ')}`);
    next[k] = k === 'depthCm' && v === null ? null : number(v, k, MOVE_LIMITS[k]) + 0;       // (+ 0: minus zero is zero)
  }
  return next;
}
/** The name of a view, if it is one (VIEWS). Throws ViewError. */
export function readView(name) {
  if (!Object.hasOwn(ALL_VIEWS, name)) throw new ViewError(`Unknown view ${JSON.stringify(name)}; known: ${VIEWS.map((v) => v.name).join(', ')}`);
  return name;
}

/** How the picture is formed: { realism, profile }, with their defaults. realism: 0 the clear
 *  picture, 1 one as a machine shows it; profile: which machine (PICTURE_PROFILES). `change`
 *  on top of `from`. Throws InputError. */
export function readPicture(change = {}, from = { realism: 0, profile: PICTURE_PROFILES[0] }) {
  const next = known('a picture', change, from);
  readRealism(next.realism);
  if (!PICTURE_PROFILES.includes(next.profile)) throw new InputError(`Unknown picture profile ${JSON.stringify(next.profile)}; known: ${PICTURE_PROFILES.join(', ')}`);
  return next;
}
/** What a kept picture has to be labelled with: PICTURE_VARIANT and how the picture is formed. */
export const pictureVariant = ({ realism, profile }) => `${PICTURE_VARIANT}|${pictureKey(realism, pictureProfile(profile))}`;

// a change to a set of values, all of them known by name
function known(what, change, from) {
  if (change === null || typeof change !== 'object' || Array.isArray(change)) throw new InputError(`The settings of ${what} must be an object`);
  for (const k of Object.keys(change)) if (!Object.hasOwn(from, k)) throw new InputError(`Unknown setting of ${what}: ${JSON.stringify(k)}; known: ${Object.keys(from).join(', ')}`);
  return { ...from, ...change };
}
const DOPPLER = Object.freeze({
  colour: true, cursor: true, dopplerSite: null, dopplerPlace: null, dopplerMode: 'auto', colourPlace: null, cboxSize: 0.45, nyquist: 0.62, pwNyquist: null, cwScale: 5,
});
/** How far each Doppler setting that is a number goes. */
export const DOPPLER_LIMITS = Object.freeze({ cboxSize: [0.15, 1], nyquist: [0.1, 1.5], pwNyquist: [0.2, 3], cwScale: [0.5, 8], theta: [-1, 1], depth: [0.8, 24] });
/**
 * What a learner chooses about Doppler, with the defaults, `change` on top of `from`:
 *  colour, cursor: whether the colour, and the line of the beam, are shown on the picture;
 *  dopplerSite: a key from dopplerSites(view), null for the view's own;
 *  dopplerPlace, colourPlace: { theta, depth }, the sample and the middle of the colour box put
 *    by hand: the angle from the middle of the sector (rad) and the depth (cm); null: the view's own;
 *  dopplerMode: 'PW', 'CW' or 'auto' (the site's own); cboxSize: the width of the colour box as a
 *    share of the sector; nyquist, pwNyquist, cwScale: the scales of colour, PW (null: the view's
 *    own) and CW, m/s.
 * None of the defaults depends on a case. Throws InputError.
 */
export function readDoppler(change = {}, from = DOPPLER) {
  const next = known('Doppler', change, from);
  for (const k of ['colour', 'cursor']) if (typeof next[k] !== 'boolean') throw new InputError(`${k} must be true or false`);
  if (next.dopplerSite !== null && !Object.hasOwn(DOPPLER_SITES, next.dopplerSite)) throw new InputError(`Unknown Doppler site ${JSON.stringify(next.dopplerSite)}`);
  if (!['auto', 'PW', 'CW'].includes(next.dopplerMode)) throw new InputError(`dopplerMode must be auto, PW or CW, got ${JSON.stringify(next.dopplerMode)}`);
  for (const k of ['cboxSize', 'nyquist', 'cwScale']) number(next[k], k, DOPPLER_LIMITS[k]);
  if (next.pwNyquist !== null) number(next.pwNyquist, 'pwNyquist', DOPPLER_LIMITS.pwNyquist);
  for (const k of ['dopplerPlace', 'colourPlace']) if (next[k] !== null) {
    const { theta, depth } = known(k, next[k], { theta: 0, depth: 8 });
    next[k] = { theta: number(theta, `${k}.theta`, DOPPLER_LIMITS.theta) + 0, depth: number(depth, `${k}.depth`, DOPPLER_LIMITS.depth) };
  }
  return next;
}

const BUFFER = Object.freeze({ width: 496, height: 420 }), HALF_ANGLE = 0.66;                // (the picture's working size, and the sector's half angle, rad)
/**
 * What a point on the canvas shows: { theta, depth }, as dopplerPlace takes it, or null
 * outside the sector. x, y: from the canvas's upper left corner, in its own pixels
 * (width, height); depthCm: the depth now set (null: the view's own).
 */
export function placeAt(x, y, { width, height, view, depthCm = null }) {
  for (const [name, v] of Object.entries({ x, y })) number(v, name, [-1e6, 1e6]);
  for (const [name, v] of Object.entries({ width, height })) number(v, name, [1, 1e5]);
  const depth = depthCm ?? ALL_VIEWS[readView(view)].depth, scale = Math.min(width / BUFFER.width, height / BUFFER.height) * 0.98;
  const across = (x - width / 2) / scale, down = (y - height / 2) / scale + BUFFER.height * (0.5 - 0.04), pxPerCm = sectorPxPerCm(depth, HALF_ANGLE);
  const place = { theta: Math.atan2(across, down), depth: Math.hypot(across, down) / pxPerCm };
  return Math.abs(place.theta) <= HALF_ANGLE && place.depth <= depth && place.depth >= DOPPLER_LIMITS.depth[0] ? place : null;
}

/**
 * Work a case out, once, for as many echoes as there are: plain data that can be posted to
 * a worker and given to loadCase() there, or measured with measureSolved().
 * rrMs: the length of a beat; it counts only for a case whose circulation follows the heart
 * rate (left out: the reference rate). It is teacher material, like the case itself.
 * Throws CaseFormatError or CaseUnreachableError.
 */
export function solveCase(input, { rrMs = null } = {}) {
  if (rrMs !== null) number(rrMs, 'rrMs', RR_MS);
  const theCase = readCase(input), rate = rateAt(theCase, rrMs), path = casePath(theCase, rate);
  return { solved: SOLVED, case: theCase, rate, path, circulation: solvedState(path) };
}
function takeSolved(data) {
  if (data === null || typeof data !== 'object' || data.solved !== SOLVED || !data.case?.findings || !data.path?.dials) throw new InputError('This is not a case that solveCase() worked out');
  loadSolvedState(data.circulation, data.path);
  return data;
}
/** What echo.measure() gives, for a case from solveCase(), without an echo. */
export function measureSolved(data) {
  const { case: theCase, path } = takeSolved(data);
  return structuredClone({ set: theCase.findings, measured: measureHeart(path) });
}

/**
 * What a clock has to know about a case, without working its heart out:
 *  rate: the rate its circulation runs at (null: its reference rate);
 *  beats: after how many beats its picture repeats (1; with breathing 3; in tamponade 6: the
 *    heart swings over two beats and breathing goes over three);
 *  swings: whether the heart swings;
 *  phaseAt(sinceMs, rrMs): where in the beat (0..1) the heart is sinceMs after a beat that
 *    lasts rrMs; the same as tick() says;
 *  timeAt(phase): the share of the beat's time that has gone by then (the place on a Doppler trace);
 *  twin(beat, phase): the first beat whose picture at this phase is the same as that of `beat`,
 *    as long as both contract and fill alike.
 * rrMs: as for solveCase(); breathing: as for setBeats().
 */
export function caseClock(input, { rrMs = null, breathing = false } = {}) {
  if (rrMs !== null) number(rrMs, 'rrMs', RR_MS);
  const c = readCase(input), rate = rateAt(c, rrMs), { tamponade, effusion_cm: effusionCm } = c.findings.pericardium;
  // (the timing, the breath and the swing of a case depend on nothing else)
  const path = dialsPath({ tamponade, effusionCm }, {}, rate), timing = caseTiming(path);
  const near = (a, b) => (!a && !b) || (!!a && !!b && a.every((x, i) => Math.abs(x - b[i]) < 1e-9));
  const alike = (a, b, phase) => breathPath(path, a, phase) === breathPath(path, b, phase) && near(swingOffset(path, a, phase), swingOffset(path, b, phase))
    && (!breathing || inspiration(a, phase) === inspiration(b, phase));
  const beats = tamponade > 0 ? REPEAT_MAX : breathing ? 3 : 1;
  return Object.freeze({
    rate, beats, swings: tamponade > 0,
    phaseAt(sinceMs, beatMs) {
      number(sinceMs, 'sinceMs', [-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER]); number(beatMs, 'rrMs', RR_MS);
      return mechPhase(Math.max(0, sinceMs) / 1000, beatMs / 1000, timing);
    },
    timeAt: (phase) => { const t = timeOfPhase(phaseOf(phase), path); return t - Math.floor(t); },
    twin(beat, phase) {
      phaseOf(phase);
      const own = ((beatOf(beat) % beats) + beats) % beats;
      for (let b = 0; b < own; b++) if (alike(b, own, phase)) return b;   // (at most 6 beats)
      return own;
    },
  });
}

/**
 * Create an echo.
 * canvas: where to draw (leave it out to use the heart model alone, without a page).
 * trace: a second canvas for the Doppler trace (drawTrace()).
 * createCanvas(width, height): makes the hidden working canvas (default: document.createElement).
 * sampling: one of SAMPLING; 1 draws every point, higher is coarser and faster. It never
 *   changes by itself; setSampling() changes it.
 */
export function createEcho({ canvas = null, trace = null, createCanvas, sampling = 1 } = {}) {
  samplingOf(sampling);
  // one drawing buffer for the picture at full size and one at half, each made when it is first needed
  const pictures = new Map(), clock = createBeatClock(), make = { ...(createCanvas && { createCanvas }) };
  let disposed = false, theCase, path, measured = null, view = 'PLAX', move = { ...MOVE }, look = readPicture(), doppler = null;
  let rate = null, now = { phase: 0, beat: 0 }, moment = {}, tracing = null;

  // what is chosen for all of the pictures, on one of them
  function dress(p) {
    // (Doppler as the learner chose it: nothing of it, or of the labels and measurements, follows the case)
    const { colour = false, cursor = false, dopplerSite = null, dopplerPlace = null, dopplerMode = 'auto', colourPlace = null, ...scales } = doppler ?? {};
    Object.assign(p, {
      showLabels: false, persistence: 0,                          // (persistence would make a picture depend on the one drawn before it)
      doppler: doppler !== null, neutralDoppler: true, colorOn: colour, showColorBox: colour, showDopplerCursor: cursor,
      dopplerSite, dopplerPlace, dopplerMode, colourPlace, ...scales,
    });
    p.profile = look.profile; p.realism = look.realism;
    return p;
  }
  function pictureAt(n) {
    const scale = n === HALF ? 0.5 : 1;
    let p = pictures.get(scale);
    if (!p) pictures.set(scale, p = dress(new EchoView(canvas, null, { ...make, bufferScale: scale })));
    return Object.assign(p, { _pinStride: n * scale, _stride: n * scale });
  }
  let picture = canvas ? pictureAt(sampling) : null;
  const dressAll = () => { pictures.forEach(dress); if (tracing) dress(tracing); };
  const alive = () => { if (disposed) throw new DisposedError(); };

  const rateFor = (c) => rateAt(c, clock.rrMs);
  const adopt = (c, itsPath, itsRate) => { path = itsPath; rate = itsRate; theCase = c; measured = null; };
  const load = (c) => {
    const nextRate = rateFor(c);
    adopt(c, casePath(c, nextRate), nextRate);   // (casePath solves it: a case the model cannot show throws here, and the old one stays)
  };
  const solvedAtMs = () => (rate ? 60000 / path.hr : undefined);

  // the heart at `at` (heartAt's moment), seen by `p` from where the probe is
  function render(p, at, frame) {
    const v = ALL_VIEWS[view], G = heartAt(path, at), beating = at.state.mechanics === 'beating';
    p.viewName = view;
    p.depthCm = move.depthCm ?? v.depth;          // (the view's own depth in every case: it must not hint)
    p.nearFieldCm = bodyWallCm(view);
    p.seed = theCase.speckle_seed | 0;
    p.beat = at.beat; p.beatVolumes = beating ? at.volumes : steadyBeat({ rrMs: 800, response: 0 });
    // blood speckle and noise are new in every frame; their seed is the moment in the beat (or
    // the time, when there is none), so that the same moment always gives the same picture
    p._frame = frame;
    p.render(G, path, movedProbe(v, G.A, move), 0);
  }
  function draw() {
    if (!picture) return;
    const at = { phase: now.phase, beat: now.beat, volumes: FULL_BEAT, state: BEATING, seconds: 0, breathing: false, ...moment };
    render(picture, at, at.state.mechanics === 'beating' ? Math.round(at.phase * 1e6) : Math.round(at.seconds % 1000 * 1000));
  }

  load(readCase(NORMAL));

  return {
    /** Set the patient's findings (CASE_FORMAT.md). Throws CaseFormatError or CaseUnreachableError and then keeps the case it had. */
    setCase(input) { alive(); load(readCase(input)); },

    /** Set a case that solveCase() worked out, here or on another thread, without working it out
     *  again. Throws InputError for anything else and then keeps the case it had. */
    loadCase(solved) {
      alive();
      const { case: c, path: itsPath, rate: itsRate } = takeSolved(solved);
      // (worked out for another rate than the clock's: that has to be done here)
      if (clock.rrMs !== null && rateFor(c) !== itsRate) load(c); else adopt(c, itsPath, itsRate);
    },

    /** Draw coarser or finer from now on (SAMPLING). */
    setSampling(n) { alive(); samplingOf(n); if (canvas) picture = pictureAt(n); },

    /** Choose how clear or how real the picture is: { realism, profile } (readPicture). */
    setPicture(change = {}) { alive(); look = readPicture(change, look); dressAll(); },

    /** Turn Doppler on, or change it ({ ... }, see readDoppler), or turn it off (null, as it is at the start). */
    setDoppler(change) {
      alive();
      const next = change === null ? null : readDoppler(change, doppler ?? DOPPLER);
      if (next?.dopplerSite && !dopplerSites(view).some((d) => d.key === next.dopplerSite)) throw new InputError(`The view ${view} has no Doppler site ${JSON.stringify(next.dopplerSite)}`);
      doppler = next; dressAll();
    },

    /** Choose the view by name (VIEWS). The probe goes back to the view's own position, and so
     *  do the Doppler sample and the colour box. */
    setView(name) {
      alive();
      view = readView(name); move = { ...MOVE };
      if (doppler) { doppler = { ...doppler, dopplerSite: null, dopplerPlace: null, colourPlace: null }; dressAll(); }
    },

    /** Move the probe from the view's own position: { rotateDeg, tiltDeg, slideCm, depthCm }; what is left out stays as it is. */
    setProbe(change = {}) {
      alive();
      move = readProbe(change, move);
    },

    /**
     * Tell when the heart beat. lastBeatMs: the time of the latest beat on the caller's
     * clock (the one tick() is given); rrMs: the time from it to the next.
     * repeat false (default): one beat; when it is over the heart waits, filled, for the next call.
     * repeat true: a regular rhythm that goes on by itself at rrMs.
     * beat: the beat's number, when the caller counts them (default: counted here).
     * mechanics, response, seed: what the heart does with its beats (readMechanics). In
     *   'standstill' and 'fibrillating' lastBeatMs is when that began and rrMs is not needed;
     *   the beat it falls in is finished first.
     * breathing: whether quiet breathing is seen (the inferior vena cava), over three beats.
     * A beat that came soon after the one before it ejects less, by itself.
     */
    setBeats(input) {
      alive();
      const beats = readBeats(input), nextRate = beats.rrMs === null ? rate : rateAt(theCase, beats.rrMs);
      if (nextRate !== rate) adopt(theCase, casePath(theCase, nextRate), nextRate);
      clock.set(beats, { solvedAtMs: solvedAtMs(), swings: theCase.findings.pericardium.tamponade > 0 });
    },

    /** Move to a time on the caller's clock and draw. Returns { phase, beat }: 0..1 through the beat, and its number. */
    tick(timeMs) {
      alive();
      number(timeMs, 'timeMs', [-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER]);
      const timing = caseTiming(path), at = clock.at(timeMs, (since, rrMs) => mechPhase(since / 1000, rrMs / 1000, timing));
      if (at) { moment = at; now = { phase: at.phase, beat: at.beat }; }
      draw();
      return { ...now };
    },

    /** Draw one moment without a clock: phase 0..1 through the beat, and the number of the
     *  beat (it matters only where caseClock() says beats > 1). Phase 1 is phase 0 of the next
     *  beat. volumes: how the beat fills and empties (nextBeat, steadyBeat; the case's own when
     *  left out); state: readMechanics; seconds: how long a state without beats has lasted;
     *  breathing: as for setBeats(). Returns { phase, beat }. */
    renderAt(phase, beat = 0, { volumes = FULL_BEAT, state = BEATING, seconds = 0, breathing = false } = {}) {
      alive();
      now = phaseOf(phase) === 1 ? { phase: 0, beat: beatOf(beat) + 1 } : { phase, beat: beatOf(beat) };
      moment = { ...now, volumes, state: readMechanics(state), seconds, breathing };
      draw();
      return { ...now };
    },

    /**
     * Draw the Doppler trace: three beats side by side (a breath), at the sample now chosen. It
     * looks at the heart all through a beat, which takes about a second when the beam, the case
     * or the volumes are new. volumes: as for renderAt() (default: those of the beat now
     * playing); rrMs: how long a beat of it is on the time scale.
     * Returns { mode }: 'PW', 'CW', or null in a view without a place for a sample.
     */
    drawTrace({ volumes = moment.volumes ?? FULL_BEAT, rrMs = clock.rrMs ?? REST_RR_MS } = {}) {
      alive();
      if (!trace) throw new InputError('This echo was made without a canvas for the trace');
      number(rrMs, 'rrMs', RR_MS);
      // (a picture of its own, as small as it gets and never shown: the trace needs a frame to hang on)
      tracing ??= dress(new EchoView((createCanvas ?? domCanvas)(16, 16), trace, { ...make, bufferScale: 0.25 }));
      Object.assign(tracing, { doppler: true, colorOn: false, realism: 0, rrSec: rrMs / 1000, _pinStride: 8, _stride: 8 });
      const still = moment.state && moment.state.mechanics !== 'beating';
      render(tracing, { phase: 0, beat: 0, volumes: still ? steadyBeat({ rrMs: 800, response: 0 }) : volumes, state: BEATING, seconds: 0 }, 0);
      return { mode: tracing.spectralData?.mode ?? null };
    },

    /** What a caliper reads from the drawn heart now set, next to what was set. */
    measure() {
      alive();
      if (!measured) measured = measureHeart(path);
      return structuredClone({ set: theCase.findings, measured });
    },

    /** Let go of the canvas and the case. Every later call throws DisposedError. */
    dispose() { disposed = true; picture = null; tracing = null; pictures.clear(); path = null; theCase = null; measured = null; },
  };
}
