// The whole of the speed layer behind one object: createEcho()'s settings, played from kept
// pictures that workers make. Nothing here draws a heart or works a case out on the page.
import { createBeatClock, readBeats } from '../beats.js';
import { caseClock, placeAt, readCase, readDoppler, readPicture, readProbe, readView, transitionIssues, TransitionError } from '../index.js';
import { createCyclePlayer } from './cycle-player.js';
import { caseKey, caseText, echoKey, PHASES } from './echo-frames.js';
import { backgroundOf, clearPicture, createEchoRenderer, drawFrame } from './echo-renderer.js';
import { partsOf, quiverAt, QUIVER_S, steadyAt, STILL, TURN } from './echo-rhythm.js';
import { PlayerDisposedError, PlayerInputError, RenderError } from './errors.js';

const LATELY = 12;                               // beats a filling is remembered for: seen twice in that time, it is worth its own fine pictures
const REST_MS = 400;                             // how long the beam must rest before its trace is made
const TRACES = 12;                               // how many traces are kept
const FINE_MS = 4000;                            // how long a fine cycle takes, until this machine has shown it

/**
 * Create a player for a canvas. Resolves when the workers are ready.
 * canvas: where to draw; trace: a second canvas for the Doppler trace.
 * onError(error): a RenderError for each picture, and each trace, that failed. It does not say what is wrong with the patient.
 * workers: see createEchoRenderer; maxBytes, reserveMs, firstLanes: see createCyclePlayer.
 * The calls it has in common with createEcho() take the same values and throw the same
 * errors; `moving: true` says that a hand is still at it: coarse pictures now, fine ones at rest.
 */
export async function createEchoPlayer({ canvas, trace = null, onError, workers, maxBytes, reserveMs, firstLanes, picturesPerSecond, createRenderer = createEchoRenderer, timers } = {}) {
  if (typeof canvas?.getContext !== 'function') throw new PlayerInputError('canvas must be a canvas');
  if (typeof onError !== 'function') throw new PlayerInputError('onError must be a function');
  const renderer = await createRenderer({ width: canvas.width, height: canvas.height, ...(workers !== undefined && { workers }) });
  const some = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  const player = createCyclePlayer({ render: renderer.render, lanes: renderer.lanes, qualities: renderer.qualities, phases: [...PHASES], onError, ...some({ maxBytes, reserveMs, firstLanes, picturesPerSecond, timers }) });
  const ctx = canvas.getContext('2d'), traceCtx = trace?.getContext('2d') ?? null, clock = createBeatClock();
  let disposed = false, theCase = null, patient, view = 'PLAX', probe = {}, picture = readPicture(), doppler = null;
  let seen = null, heart = {}, pace = null, beatParts = null, lately = [], course = null;
  let fineMs = null, asked = null, time = 0;                       // (asked: since when the fine cycle of this key is wanted; null: since the next tick)
  const alive = () => { if (disposed) throw new PlayerDisposedError(); };

  const rrNow = () => clock.rrMs ?? null;
  const keyFor = (input, state) => echoKey({ case: input, view, probe, rrMs: rrNow(), heart: state, breathing: clock.breathing, picture, doppler });
  const partsFor = (key, parts) => (key.key.heart.mechanics === 'beating' ? { now: parts.now, soon: soonAfter(parts) } : {});
  // the parts that will be needed again: how the next beat contracts, and what lately came more than once
  function soonAfter(parts) {
    const often = lately.filter((p, i) => lately.findIndex((q) => q.name === p.name && q.part === p.part) !== i);
    return [parts.next, ...often];
  }
  const FULL = partsOf({ start: 1, emptied: 0, end: 1, before: 1 }, 1);

  function look(moving = false) {
    if (theCase === null) return;
    seen = keyFor(theCase, heart);
    beatParts ??= FULL;
    player.setKey(seen.key, { ...seen.options, ...partsFor(seen, beatParts), patient, moving, fine: !course?.passing });
    asked = moving || course?.passing || heart.mechanics !== undefined && heart.mechanics !== 'beating' ? null : { at: null };
    beam();
  }

  // ---- the Doppler trace: made in a worker when the beam rests, and shown beat by beat ----
  const traces = new Map();                      // text -> { frame, mode } | null while it is made
  let marks = 60000 / 72, steady = true, beamText = '', restsAt = Infinity, slots = [], traceBusy = false, traceStale = false, traceMode = null, shownFor = null;
  const traceOn = () => traceCtx !== null && doppler !== null && renderer.trace !== null && theCase !== null;
  function beam() {
    if (!traceOn()) { if (beamText) blank(); beamText = ''; return; }
    const { key } = seen, text = JSON.stringify([caseText(key), view, readProbe(probe), doppler, traceRr()]);
    if (text === beamText) return;
    beamText = text; restsAt = null; traceStale = true;
    if (shownFor !== `${patient}|${view}`) blank();                   // (another heart's trace, or another view's, is not this one's)
  }
  function blank() { slots = []; traceMode = null; shownFor = null; traceCtx.clearRect(0, 0, trace.width, trace.height); }
  // (the length of a beat only moves the marks of time: a new trace when it has changed for
  // good, not with every beat of an irregular rhythm)
  function traceRr() {
    if (pace !== null && Math.abs(pace / marks - 1) > (steady ? 0.05 : 0.25)) marks = pace;
    return marks;
  }
  const traceText = (volumes) => `${beamText}|${JSON.stringify(volumes)}`;
  function tickTrace(at) {
    if (!traceOn() || !at) return;
    const beating = at.state.mechanics === 'beating', { response } = at.state;
    const levels = beating ? [steadyAt(beatParts.start, response), steadyAt(beatParts.end, response)] : [steadyAt(1, 0), steadyAt(1, 0)];
    const two = levels.map((v) => traces.get(traceText(v)));
    if (two.every((t) => t)) {
      const slot = ((at.beat % 3) + 3) % 3, name = levels.map(traceText).join();
      // (the first one fills the panel; from then on each beat brings its own)
      if (traceStale) { [0, 1, 2].forEach((k) => paint(k, two, name)); traceStale = false; shownFor = `${patient}|${view}`; } else if (slots[slot] !== name) paint(slot, two, name);
      traceMode = two[0].mode;
    }
    if (traceBusy || restsAt === null || time < restsAt) return;
    const next = levels.find((v) => !traces.has(traceText(v)));
    if (next) makeTrace(next);
  }
  function paint(slot, [a, b], name) {
    // contraction from the trace of the filling it began with, filling from that of where it ends
    const w = trace.width / 3, h = trace.height, turn = Math.round(w * seen.clock.timeAt(TURN)), x = Math.round(slot * w);
    traceCtx.drawImage(a.frame, x, 0, turn, h, x, 0, turn, h);
    const rest = Math.round((slot + 1) * w) - x - turn;
    traceCtx.drawImage(b.frame, x + turn, 0, rest, h, x + turn, 0, rest, h);
    slots[slot] = name;
  }
  async function makeTrace(volumes) {
    const text = traceText(volumes), key = { ...seen.key, doppler, picture: readPicture(), heart: { mechanics: 'beating' } };
    traceBusy = true;
    try {
      const { frame, mode } = await renderer.trace({ key, volumes, rrMs: marks, width: trace.width, height: trace.height });
      if (disposed) { frame.close?.(); return; }
      traces.set(text, { frame, mode });
      while (traces.size > TRACES) { const [old, t] = traces.entries().next().value; traces.delete(old); t?.frame.close?.(); }
    } catch (e) {
      if (disposed) return;
      traces.set(text, null);                    // (not again and again)
      const stale = !text.startsWith(`${beamText}|`);
      if (!stale) blank();                       // (what is there is of a setting before, and there will be none of this one)
      onError(new RenderError(e, { ref: 'trace', phase: 0, beat: 0, quality: null }, stale));
    } finally { traceBusy = false; }
  }

  // ---- a course: the case changes by itself, in steps worked out before it plays ----
  function tickCourse() {
    if (!course) return;
    const { steps, from, onStep } = course, since = time - from;
    let i = steps.findLastIndex((s) => s.at <= since);
    i = Math.max(0, i);
    if (i !== course.i) {
      course.i = i; theCase = steps[i].case;
      const last = i === steps.length - 1;
      course.passing = !last && steps[i + 1].at - steps[i].at < 1.5 * (fineMs ?? FINE_MS);       // (no time for fine pictures of this step)
      look();
      if (!last) { const next = keyFor(steps[i + 1].case, heart); player.prepare(next.key, { ...next.options, ...partsFor(next, beatParts), fine: false }); }
      onStep?.({ step: i, of: steps.length - 1, case: structuredClone(theCase) });
      if (last) { const { onEnd } = course; course = null; onEnd?.(); }
    }
  }
  const stopCourse = () => { course = null; player.prepare(null); };

  function shownAt(at) {
    if (!at) return { phase: 0, beat: 0 };
    if (at.state.mechanics === 'beating') return { phase: at.phase, beat: at.beat };
    if (at.state.mechanics === 'fibrillating') return { phase: quiverAt(at.seconds) / QUIVER_S, beat: 0 };
    return { phase: at.seconds * STILL.perSecond / STILL.pictures % 1, beat: 0 };
  }

  return {
    /** How it renders: 'workers' or 'page', and why not in workers. */
    mode: renderer.mode, reason: renderer.reason,

    /** Set the patient's findings. patient: whose heart it is, as any text or number: with the
     *  same one the picture before stays until the new one is there; with another one, or none, it does not.
     *  Throws CaseFormatError and then keeps the case it had. That the model cannot show a case
     *  comes later, from read() (CaseUnreachableError) and as a RenderError. */
    setCase(input, { patient: whose, moving = false } = {}) {
      alive();
      const next = structuredClone(input);
      caseKey(next);
      if (course) stopCourse();
      if (whose === undefined || whose !== patient) { beatParts = null; lately = []; if (traceCtx) blank(); }
      theCase = next; patient = whose;
      look(moving);
    },
    /** Choose the view (VIEWS): the probe, the Doppler sample and the colour box go back to its own places. */
    setView(name) {
      alive();
      view = readView(name); probe = {};
      if (doppler) doppler = { ...doppler, dopplerSite: null, dopplerPlace: null, colourPlace: null };
      look();
    },
    /** Move the probe: as echo.setProbe(). */
    setProbe(change = {}, { moving = false } = {}) { alive(); probe = readProbe(change, readProbe(probe)); look(moving); },
    /** How clear or how real the picture is: as echo.setPicture(). */
    setPicture(change = {}, { moving = false } = {}) { alive(); picture = readPicture(change, picture); look(moving); },
    /** Doppler: as echo.setDoppler(); null turns it off. A site the view does not have is a RenderError: see sites(). */
    setDoppler(change, { moving = false } = {}) { alive(); doppler = change === null ? null : readDoppler(change, doppler ?? undefined); look(moving); },

    /** What a point on the canvas shows, for dopplerPlace or colourPlace: { theta, depth }, or null outside the picture. */
    placeAt(x, y) { alive(); return placeAt(x, y, { width: canvas.width, height: canvas.height, view, depthCm: readProbe(probe).depthCm }); },

    /** Tell when the heart beat, and what it does with its beats: as echo.setBeats(). */
    setBeats(input) {
      alive();
      const beats = readBeats(input), rate = theCase && caseClock(theCase, { rrMs: beats.rrMs ?? rrNow() });
      const changed = rate && (rate.rate !== seen.key.rate || beats.breathing !== clock.breathing);
      clock.set(beats, { solvedAtMs: rate?.rate ? 60000 / rate.rate : undefined, swings: rate?.swings });
      if (beats.rrMs !== null) {
        // (an irregular rhythm gets the pictures its longest beats of late ask for)
        steady = beats.repeat || pace === null || Math.abs(beats.rrMs / pace - 1) < 0.02;
        pace = steady ? beats.rrMs : Math.max(beats.rrMs, pace * 0.97);
        player.setRate(pace);
      }
      if (changed) look(); else if (theCase) beam();
      // what comes when this beat is over can be made now
      if (theCase && beats.heart.mechanics !== 'beating' && beats.heart.mechanics !== (heart.mechanics ?? 'beating')) { const next = keyFor(theCase, beats.heart); player.prepare(next.key, next.options); }
    },

    /**
     * Move to a time on the caller's clock and draw. Returns what the cycle player's tick()
     * does, and: heart: the beat's own { phase, beat }; place: where on the trace the time is
     * (0..1 of its width; null when there is none), for the caller to mark; traceBehind: the
     * trace is not (yet) of what is set. When `behind`, the picture is of a setting before this one.
     */
    tick(timeMs) {
      alive();
      if (typeof timeMs !== 'number' || !Number.isFinite(timeMs)) throw new PlayerInputError(`timeMs must be a number, got ${String(timeMs)}`);
      time = timeMs;
      tickCourse();
      const at = seen ? clock.at(timeMs, seen.clock.phaseAt) : null;
      if (at) {
        const beating = at.state.mechanics === 'beating';
        if (at.state.mechanics !== (heart.mechanics ?? 'beating') || (at.state.mechanics === 'fibrillating' && at.state.seed !== heart.seed)) { heart = { ...at.state, response: 1 }; look(); }
        if (beating && (at.volumes !== beatParts?.of || at.state.response !== beatParts?.response)) {
          beatParts = { ...partsOf(at.volumes, at.state.response), of: at.volumes, response: at.state.response };
          lately = [...lately, ...beatParts.now].slice(-2 * LATELY);
          player.setParts(beatParts.now, soonAfter(beatParts), { joined: beatParts.joined });
        }
      }
      // (counted from here: what was asked for since the last tick, or in this one, starts now)
      if (asked) asked.at ??= timeMs;
      restsAt ??= timeMs + REST_MS;
      const shown = player.tick(shownAt(at));
      if (shown.clear) clearPicture(ctx, backgroundOf(picture));
      if (shown.changed) drawFrame(ctx, shown.frame, backgroundOf(shown.key.picture));
      if (asked && shown.quality === renderer.qualities.at(-1) && !shown.behind) { if (renderer.qualities.length > 1) fineMs = 0.5 * (fineMs ?? timeMs - asked.at) + 0.5 * (timeMs - asked.at); asked = null; }
      tickTrace(at);
      const beating = at?.state.mechanics === 'beating';
      return {
        ...shown, heart: at ? { phase: at.phase, beat: at.beat } : null,
        place: traceOn() && shownFor !== null && beating ? (((at.beat % 3) + 3) % 3 + seen.clock.timeAt(at.phase)) / 3 : null,
        traceMode: traceOn() ? traceMode : null, traceBehind: traceOn() && (traceStale || shownFor === null),
      };
    },

    /** What echo.measure() gives for the case now set, worked out away from the page. */
    async read() {
      alive();
      if (theCase === null) throw new PlayerInputError('No case is set');
      return (await renderer.read(theCase, { rrMs: rrNow() })).reading;
    },
    /** The Doppler sites of a view (the present one): the driver's dopplerSites(). */
    async sites(of = view) { alive(); return renderer.sites(readView(of)); },

    /**
     * Get a course ready: the case set now turns into `target` over `overMs`, or it follows
     * way-points [{ at, case }] (ms from the start, each later than the one before). All the
     * cases on the way are worked out in workers while the picture plays on.
     * stepMm: how far a wall moves in a step (0.5); onProgress(done, of).
     * Resolves to { steps, durationMs } for play(). Rejects with TransitionError when two
     * points cannot turn into each other, CaseUnreachableError when a case on the way cannot
     * be shown, CaseFormatError for one that is not valid.
     */
    async prepare(target, { overMs = 60000, stepMm = 0.5, onProgress } = {}) {
      alive();
      if (!Array.isArray(target) && theCase === null) throw new PlayerInputError('No case is set');
      if (!Array.isArray(target) && !(Number.isFinite(overMs) && overMs > 0)) throw new PlayerInputError(`overMs must be a number above 0, got ${String(overMs)}`);
      if (!(Number.isFinite(stepMm) && stepMm > 0)) throw new PlayerInputError(`stepMm must be a number above 0, got ${String(stepMm)}`);
      const points = structuredClone(Array.isArray(target) ? target : [{ at: 0, case: theCase }, { at: overMs, case: target }]);
      if (points.length < 2 || points.some((p, i) => !p || !Number.isFinite(p.at) || (i === 0 ? p.at !== 0 : !(p.at > points[i - 1].at)))) throw new PlayerInputError('A course needs at least two points { at, case }, the first at 0 and each later than the one before');
      points.forEach((p) => readCase(p.case));
      points.slice(1).forEach((p, i) => { const issues = transitionIssues(points[i].case, p.case); if (issues.length) throw new TransitionError(issues); });
      // (one worker stays free for the picture)
      const steps = await renderer.course(points, { stepMm, rrMs: rrNow(), atOnce: Math.max(1, renderer.lanes() - 1), stopped: () => disposed, ...(onProgress && { onProgress }) });
      return { steps, durationMs: points.at(-1).at };
    },
    /** Play a course from prepare(), from startMs on the clock tick() is given. It stays with
     *  the same patient, and ends at its last case; setCase() stops it. onStep({ step, of, case }), onEnd(). */
    play(prepared, { startMs = time, onStep, onEnd } = {}) {
      alive();
      if (!Array.isArray(prepared?.steps) || !prepared.steps.length) throw new PlayerInputError('play() needs what prepare() gave');
      course = { steps: prepared.steps, from: startMs, i: -1, passing: true, onStep, onEnd };
    },
    /** Stop a course where it is. */
    stop() { alive(); if (course) { stopCourse(); look(); } },

    /** Where the work stands: the cycle player's status(), whether a course plays, and how long a fine cycle takes here. */
    status() { return { ...player.status(), course: course ? { step: course.i, of: course.steps.length - 1 } : null, fineMs, traces: traces.size }; },

    /** Let go of everything. Every later call throws PlayerDisposedError. */
    dispose() {
      if (disposed) return;
      disposed = true; course = null;
      player.dispose(); renderer.dispose();
      for (const t of traces.values()) t?.frame.close?.();
      traces.clear();
    },
  };
}
