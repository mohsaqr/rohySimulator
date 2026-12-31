// The cycle player: renders the pictures of one heartbeat once, keeps them, and plays
// them back by a clock the caller owns. It knows nothing of hearts or of how a picture is
// made: it is given `render(request) => Promise<frame>`.
//
// What it promises
//  - A picture is only ever returned for the patient set last (setKey: patient). For
//    another patient, or a key that cannot be drawn, tick() returns no picture and
//    `clear: true` at once: the host has to clear or cover what is on the screen.
//  - For the same patient (a probe being moved, a finding being changed) the picture before
//    stays until the first of the new key is there, and tick() says `behind: true`. While a
//    key moves, the pictures follow the hand in order, never backwards.
//  - Coarse and fine pictures are never mixed in a cycle: the coarse cycle plays until the
//    whole fine one is there. (`mixQualities: true` shows each fine picture as it comes.)
//  - A beat may be put together from parts (setKey: parts), each kept by its own name: beats
//    that begin alike share how they begin. A part that is needed for the first time while
//    the others are fine already plays coarse until it is fine itself.
//  - Of the pictures of that quality, tick() returns the one nearest in phase. Once a cycle
//    is filled that is at most half a step away: phaseError <= 1 / (2 * phases) of a beat.
//    While the first cycle fills, phaseError says how far off the picture is.
//  - Once a cycle is filled, playing it calls `render` zero times.
//  - What is held stays within `maxBytes`, also while the fine cycle is made: coarse pictures
//    make room for it, every second one at a time, and a beat gets fewer pictures if it must.
import { PlayerDisposedError, PlayerInputError, RenderError } from './errors.js';

const MB = 1024 * 1024, REST_RR_MS = 60000 / 72;

/** Bytes of a drawable: four a pixel, for an ImageBitmap as for an ImageData. */
export const frameBytes = (frame) => frame.width * frame.height * 4;

/** A text for a key that does not depend on the order its fields were written in. */
export function stableId(v) {
  if (Array.isArray(v)) return `[${v.map(stableId).join(',')}]`;
  if (v !== null && typeof v === 'object') return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stableId(v[k])}`).join(',')}}`;
  return JSON.stringify(v) ?? 'null';
}

/** The fewest of `steps` (pictures in a beat, ascending) that show `perSecond` different
 *  pictures a second when a beat lasts rrMs; the most there is when none does. */
export const phasesFor = (rrMs, perSecond, steps) => steps.find((n) => 1000 * n / rrMs >= perSecond) ?? steps[steps.length - 1];

const whole = (v, name, least) => {
  if (!Number.isInteger(v) || v < least) throw new PlayerInputError(`${name} must be a whole number of at least ${least}, got ${String(v)}`);
};
const positive = (v, name) => {
  if (typeof v !== 'number' || !(v >= 0)) throw new PlayerInputError(`${name} must be a number of at least 0, got ${String(v)}`);
};
const callable = (v, name) => { if (typeof v !== 'function') throw new PlayerInputError(`${name} must be a function`); };
const sameBeat = (beat) => beat;

// Pictures in a beat, sparsest first: each is twice the one before, so that they share places.
function readSteps(phases) {
  const steps = Array.isArray(phases) ? [...phases] : [phases];
  steps.forEach((n) => whole(n, 'phases', 1));
  if (!steps.length || steps.some((n, i) => i > 0 && n !== 2 * steps[i - 1])) throw new PlayerInputError('phases must be a number, or a list in which each is twice the one before');
  return steps;
}
const ONLY = '0:0';                              // (the name of the part of a beat that has no parts)

/** The places 0..n-1 of a beat in the order that always halves the widest gap (0, 1/2, 1/4,
 *  3/4, 1/8 ...), as a list of steps: every step doubles how finely the beat is covered. */
export function fillingOrder(n) {
  const groups = [[0]];
  for (let gaps = [[0, n]]; gaps.some(([a, b]) => b - a > 1);) {
    const halves = gaps.flatMap(([a, b]) => (b - a > 1 ? [[a, (a + b) >> 1], [(a + b) >> 1, b]] : []));
    groups.push(halves.filter((_, i) => i % 2).map(([a]) => a));
    gaps = halves;
  }
  return groups;
}

/**
 * Create a player.
 * render(request): makes one picture; request = { key, part, phase, beat, quality }. The picture
 *   is an ImageBitmap or an ImageData. The player owns it and closes it when it lets go.
 *   An error with `fatal: true` means no picture of this key can be made: the rest of the
 *   cycle is not asked for.
 * onError(error): gets a RenderError for every picture that failed. Required.
 * lanes: how many pictures the renderer can work on at once; a number, or a function that
 *   says how many it is now.
 * phases: pictures in one beat. A number, or a list in which each is twice the one before:
 *   then setRate() (72 a minute until it is called) picks the fewest that show
 *   `picturesPerSecond` different pictures a second, as far as one cycle of them stays
 *   within maxBytes. When a slower heart needs more, only those in between are made; a
 *   faster one keeps what there is.
 * qualities: what to ask the renderer for, coarsest first; opaque to the player.
 * mixQualities: show each finer picture as soon as it is there, among coarser ones.
 * reserve: lanes kept free of the finer qualities, so that the first picture of a new key
 *   never waits for a slow one to end (default 1; none with one or two lanes, where it would
 *   cost too much). reserveMs: how long after the last change they are kept (Infinity: always).
 * firstLanes: lanes used for a new key until its first picture is there, and movingLanes:
 *   lanes used while a key moves. Fewer than all, because one picture is ready sooner when
 *   not every processor is busy with the others.
 * settleMs: how long a key must stand still before the finer qualities are rendered.
 * maxCycles, maxBytes: how much is kept; least recently used goes first. Only a cycle whose
 *   sparsest form is larger than maxBytes by itself goes beyond it.
 */
export function createCyclePlayer({
  render, onError, lanes = 1, phases = 32, picturesPerSecond = 30, qualities = ['full'], mixQualities = false, reserve = null, reserveMs = 1000,
  firstLanes = 1, movingLanes = 4, settleMs = 150,
  maxCycles = 6, maxBytes = 256 * MB, keyId = stableId, bytesOf = frameBytes,
  timers = { set: (f, ms) => setTimeout(f, ms), clear: (id) => clearTimeout(id) },
} = {}) {
  callable(render, 'render'); callable(onError, 'onError'); callable(keyId, 'keyId'); callable(bytesOf, 'bytesOf');
  if (typeof lanes !== 'function') whole(lanes, 'lanes', 1);
  if (reserve !== null) whole(reserve, 'reserve', 0);
  whole(firstLanes, 'firstLanes', 1); whole(movingLanes, 'movingLanes', 1); whole(maxCycles, 'maxCycles', 1);
  positive(settleMs, 'settleMs'); positive(reserveMs, 'reserveMs'); positive(maxBytes, 'maxBytes'); positive(picturesPerSecond, 'picturesPerSecond');
  const byRate = readSteps(phases);
  if (!Array.isArray(qualities) || !qualities.length) throw new PlayerInputError('qualities must be a list with at least one entry');
  if (typeof mixQualities !== 'boolean') throw new PlayerInputError('mixQualities must be true or false');
  if (typeof lanes === 'number' && reserve !== null && reserve >= lanes) throw new PlayerInputError('reserve must be smaller than lanes');

  const TOP = qualities.length - 1;
  const cycles = new Map();             // id -> cycle, least recently used first
  let trail = [];                       // the cycles that may be shown, the wanted one last
  let ahead = null;                     // the cycle prepare() asked for
  let moving = false, settled = false, rested = false, timer = null, frameSize = 0;
  let rate = phasesFor(REST_RR_MS, picturesPerSecond, byRate);       // (pictures in a beat the heart rate asks for)
  let clock = { phase: 0, beat: 0 }, last = null, disposed = false;
  let inFlight = 0, fineInFlight = 0, bytes = 0, rendered = 0, discarded = 0, refs = 0;
  let patientNow, generation = 0;       // (generation: goes up with every other patient)

  const alive = () => { if (disposed) throw new PlayerDisposedError(); };
  const wanted = () => trail[trail.length - 1] ?? null;
  const close = (frame) => { frame?.close?.(); };
  const lanesNow = () => Math.max(1, typeof lanes === 'function' ? lanes() : lanes);
  const reserveNow = () => (rested ? 0 : Math.min(reserve ?? 1, lanesNow() > 2 ? Infinity : reserve ?? 0, lanesNow() - 1));
  const at = (c) => { const { beats, grid } = c.shape; return (((clock.beat % beats) + beats) % beats + clock.phase) * grid; };   // the clock, in places

  // A cycle's places are beats * grid. Each place belongs to one part of the beat, and for
  // each name a part goes by there is a strip: the slots of its places, which hold the
  // pictures. Moments that look the same share a slot.
  function newCycle(id, key, shape, transient) {
    return { id, ref: `picture-${++refs}`, key, shape, transient, strips: new Map(), needed: [], now: [], joined: true, orders: {}, anchor: null, coarse: shape.steps.length - 1, bytes: 0, flying: 0, held: 0, fatal: false, gone: false };
  }
  function stripOf(c, name) {
    let strip = c.strips.get(name);
    if (strip) return strip;
    const { beats, grid, twin, steps, partAt } = c.shape, slotAt = [], sets = {}, part = c.shape.partOf(name);
    strip = { name, part, near: Number(name.split(':')[1]), data: c.shape.parts?.get(name) ?? null, slotAt, sets, plays: null };
    for (let i = 0; i < beats * grid; i++) {
      const beat = Math.floor(i / grid), phase = (i % grid) / grid;
      if (partAt(phase) !== part) { slotAt.push(null); continue; }
      const first = twin(beat, phase);
      if (!Number.isInteger(first) || first < 0 || first > beat) throw new PlayerInputError(`twin(${beat}, ${phase}) must be a beat from 0 to ${beat}, got ${String(first)}`);
      slotAt.push(first < beat ? slotAt[first * grid + i % grid] : { index: i, strip, frames: [], sizes: [], flying: new Set(), failed: new Set() });
    }
    // the slots of a cycle with n pictures a beat
    for (const n of steps) sets[n] = [...new Set(slotAt.filter((s, i) => s && i % (grid / n) === 0))];
    c.strips.set(name, strip);
    return strip;
  }
  const slotsOf = (c, n) => c.needed.flatMap((strip) => strip.sets[n]);
  const best = (s) => s.frames.findLastIndex((f) => f);

  // How many pictures a beat a cycle should have now: what the rate asks for, as far as there
  // is room for it and those on their way and, until it plays fine, for the sparsest coarse one beside it.
  function goal(c) {
    const { steps, fixed } = c.shape, coarseToo = !mixQualities && TOP > 0 && !c.needed.every((strip) => strip.plays?.level === TOP), beside = coarseToo ? slotsOf(c, steps[0]).length : 0;
    let k = fixed ? steps.length - 1 : steps.findIndex((n) => n >= rate);
    if (k < 0) k = steps.length - 1;
    while (k > 0 && (slotsOf(c, steps[k]).length + beside + lanesNow()) * frameSize > maxBytes) k--;
    return steps[k];
  }

  function letGo(c, s, level) {
    if (!s.frames[level]) return;
    close(s.frames[level]); s.frames[level] = undefined;
    bytes -= s.sizes[level]; c.bytes -= s.sizes[level]; s.sizes[level] = 0; c.held--;
  }
  const letGoAll = (c, s) => { for (let level = 0; level <= TOP; level++) letGo(c, s, level); };
  const emptyStrip = (c, strip) => { strip.slotAt.forEach((s) => s && letGoAll(c, s)); strip.plays = null; };
  function drop(c) {
    c.gone = true;
    cycles.delete(c.id);
    if (ahead === c) ahead = null;
    for (const strip of c.strips.values()) emptyStrip(c, strip);
  }

  // Take `c` out of what may be shown. A key the hand only passed through is not kept.
  const leave = (c) => { if (c.transient) drop(c); };

  // Keep to the bounds, with `more` bytes to come: first go the cycles that are not shown,
  // then the parts no beat needs now, then every second coarse picture while finer ones are made.
  function evict(more = 0) {
    const kept = () => { let n = 0; for (const c of cycles.values()) if (!c.transient) n++; return n; }, full = () => bytes + more > maxBytes;
    for (const c of [...cycles.values()]) {
      if (kept() <= maxCycles && !full()) return;
      if (!trail.includes(c) && c !== ahead) drop(c);
    }
    const c = wanted();
    if (full() && ahead && ahead !== c) drop(ahead);
    if (!c || !full()) return;
    for (const strip of [...c.strips.values()]) if (full() && !c.needed.includes(strip)) { emptyStrip(c, strip); c.strips.delete(strip.name); }
    while (full() && !mixQualities && TOP > 0 && c.coarse > 0 && c.needed.some((strip) => strip.sets[c.shape.steps[c.shape.steps.length - 1]].some((s) => s.frames[TOP]))) {
      c.coarse--;
      const left = new Set(slotsOf(c, c.shape.steps[c.coarse]));
      for (const s of slotsOf(c, c.shape.grid)) if (!left.has(s)) for (let level = 0; level < TOP; level++) letGo(c, s, level);
      c.needed.forEach((strip) => choosePlaying(c, strip));
    }
  }

  // Nothing can be drawn for `c`: it was refused as a whole, or every picture of it failed.
  const isLost = (c) => c.fatal || (!c.held && !c.flying && c.needed.length > 0 && slotsOf(c, goal(c)).every((s) => s.failed.size > 0));

  // The newest cycle of the trail that has a picture; everything older is let go. None when the
  // wanted one cannot be drawn: what was there before is not it.
  function shown() {
    if (trail.length && isLost(wanted())) { trail.splice(0, trail.length - 1).forEach(leave); return null; }
    let i = trail.length - 1;
    while (i > 0 && !trail[i].held) i--;
    if (i > 0) trail.splice(0, i).forEach(leave);
    return trail[0]?.held ? trail[0] : null;
  }

  // Which pictures of a strip play: the finest quality of which all of it is there, with as
  // many pictures a beat as it is to have; null while not even a sparse coarse one is whole.
  // (A picture that failed does not hold the others up.) It only ever gets better. Coarse
  // pictures are let go when every strip that is needed plays fine.
  function choosePlaying(c, strip) {
    const { steps } = c.shape, there = (level, n) => strip.sets[n].every((s) => s.frames[level] || s.failed.has(level)) && strip.sets[n].some((s) => s.frames[level]);
    for (let level = TOP; level >= 0; level--) {
      const n = steps.findLast((m) => there(level, m));
      // (a sparse cycle does for the coarsest quality, and for the one that plays already)
      if (n && (n >= goal(c) || level === 0 || level === strip.plays?.level)) { strip.plays = { level, n }; break; }
    }
    if (!strip.plays) return;
    const least = Math.min(...c.needed.map((x) => x.plays?.level ?? 0));
    if (least > 0) { c.coarse = steps.length - 1; for (const x of c.needed) for (const s of x.slotAt) if (s) for (let level = 0; level < least; level++) letGo(c, s, level); }
  }

  function wants(slot, level) {
    if (!slot || slot.failed.has(level) || [...slot.flying].some((l) => l >= level)) return false;
    return mixQualities ? best(slot) < level : !slot.frames[level] && !(slot.strip.plays?.level > level);
  }

  // The places of a cycle with n pictures a beat, in the order they are filled: all beats at
  // first sparsely, then twice as finely, and so on, starting from c.anchor: where the clock was first.
  function orderOf(c, n) {
    const { grid, beats } = c.shape, step = grid / n, total = grid * beats;
    return (c.orders[n] ??= fillingOrder(n).map((group) => Array.from({ length: beats }, (_, b) => group.map((k) => (c.anchor + b * grid + k * step) % total)).flat()));
  }

  // The next picture of one quality for a cycle: of the parts that play now, then the others;
  // the one that covers the beat best, and of several such the one the clock comes to first.
  function jobIn(c, level) {
    const { grid, beats, steps } = c.shape, total = grid * beats;
    let n = goal(c);
    if (level < TOP && !mixQualities) n = Math.min(n, steps[c.coarse]);
    const step = grid / n, from = Math.round(at(c) / step) * step % total, others = c.needed.filter((x) => !c.now.includes(x));
    for (const strips of [c.now, others]) {
      if (!strips.length) continue;
      for (const group of orderOf(c, n)) {
        let slot = null, soonest = Infinity;
        for (const i of group) {
          const away = (i - from + total) % total;
          if (away < soonest) for (const strip of strips) if (wants(strip.slotAt[i], level)) { slot = strip.slotAt[i]; soonest = away; }
        }
        if (slot) return { c, slot, level };
      }
    }
    return null;
  }

  function nextJob() {
    const c = wanted();
    if (!c || c.fatal || (!c.held && c.flying >= firstLanes) || (moving && inFlight >= movingLanes)) return null;
    const { grid, beats, steps } = c.shape, total = grid * beats, nowAt = (i) => c.now.map((x) => x.slotAt[i]).find((s) => s);
    if (moving) { const step = grid / goal(c), slot = nowAt(Math.round(at(c) / step) * step % total); return wants(slot, 0) ? { c, slot, level: 0 } : null; }
    // (a new key first of all where the clock is, at a place that belongs to the sparsest cycle)
    const sparse = grid / steps[0];
    c.anchor ??= Math.round(at(c) / sparse) * sparse % total;
    if (!c.held && wants(nowAt(c.anchor), 0)) return { c, slot: nowAt(c.anchor), level: 0 };
    if (ahead?.fatal || ahead?.gone) ahead = null;
    if (ahead) ahead.anchor ??= 0;
    const fineToo = settled && fineInFlight < lanesNow() - reserveNow();
    for (let level = 0; level <= TOP; level++) {
      if (level > 0 && !fineToo) return null;
      const job = (level === 0 || c.shape.fine) && jobIn(c, level) || (ahead && ahead !== c && (level === 0 || ahead.shape.fine) && jobIn(ahead, level));
      if (job) return job;
    }
    return null;
  }

  function pump() {
    while (!disposed && inFlight < lanesNow()) {
      const job = nextJob();
      if (!job) return;
      start(job);
    }
  }

  const place = (c, index) => ({ phase: (index % c.shape.grid) / c.shape.grid, beat: Math.floor(index / c.shape.grid) });
  function start({ c, slot, level }) {
    const { strip } = slot, request = { key: c.key, part: strip.data, ...place(c, slot.index), quality: qualities[level] };
    slot.flying.add(level); c.flying++; inFlight++; if (level > 0) fineInFlight++;
    if (frameSize) evict(inFlight * frameSize);          // (what is on its way needs room too)
    let promise;
    try { promise = Promise.resolve(render(request)); } catch (e) { promise = Promise.reject(e); }
    const landed = () => { slot.flying.delete(level); c.flying--; inFlight--; if (level > 0) fineInFlight--; };
    promise.then((frame) => {
      const size = bytesOf(frame);
      if (!(size > 0)) { close(frame); throw new PlayerInputError('the renderer returned something that is not a picture'); }
      landed(); rendered++;
      const unwanted = disposed || c.gone || c.strips.get(strip.name) !== strip || !(trail.includes(c) || c === ahead);
      if (unwanted || slot.frames[level] || (mixQualities ? best(slot) > level : strip.plays?.level > level)) { close(frame); discarded++; return; }
      if (mixQualities) letGoAll(c, slot);
      slot.frames[level] = frame; slot.sizes[level] = size; frameSize = size;
      c.held++; c.bytes += size; bytes += size;
      if (!mixQualities) choosePlaying(c, strip);
      evict();
    }).catch((cause) => {
      landed();
      if (disposed) return;
      // (not the key: it says what is wrong with the patient, and errors end up in logs)
      const error = new RenderError(cause, { ref: c.ref, phase: request.phase, beat: request.beat, quality: request.quality }, c.gone || c !== wanted());
      if (!c.gone) { slot.failed.add(level); if (error.fatal) c.fatal = true; if (!mixQualities) choosePlaying(c, strip); }
      onError(error);
    }).finally(pump);
  }

  // Of the pictures of `c` that may play, the nearest in phase; of two as near, the finer.
  function nearest(c) {
    const { grid, beats, open } = c.shape, total = grid * beats, here = at(c);
    // the parts of this beat; for one without a picture yet, the kept part whose name comes nearest
    const strips = c.now.map((strip) => (strip.slotAt.some((s) => s && best(s) >= 0) ? strip : [...c.strips.values()].filter((x) => x.part === strip.part && x.slotAt.some((s) => s && best(s) >= 0))
      .reduce((a, b) => (a && Math.abs(a.near - strip.near) <= Math.abs(b.near - strip.near) ? a : b), null))).filter((x) => x);
    if (!strips.length) strips.push(...[...c.strips.values()].filter((x) => x.slotAt.some((s) => s && best(s) >= 0)));
    const level = strips.every((x) => x.plays) ? Math.min(...strips.map((x) => x.plays.level)) : 0;
    let found = null, least = Infinity;
    for (const strip of strips) {
      // (what plays; before anything is whole: the coarsest there are, which are the ones filling)
      const own = !strip.plays ? null : strip.sets[strip.plays.n].some((s) => s.frames[level]) ? level : strip.plays.level;
      const filling = own ?? Math.min(...strip.slotAt.map((s) => { const l = s ? s.frames.findIndex((f) => f) : -1; return l < 0 ? Infinity : l; }));
      const step = strip.plays ? grid / strip.plays.n : 1;
      for (let i = 0; i < total; i += step) {
        const s = strip.slotAt[i];
        if (!s) continue;
        const l = mixQualities ? best(s) : s.frames[filling] ? filling : -1;
        if (l < 0) continue;
        const gap = Math.abs(i - here), d = open || !c.joined ? gap : Math.min(gap, total - gap);
        if (d < least || (d === least && l > found.level)) { found = { index: i, level: l, frame: s.frames[l], standIn: !c.now.includes(strip) }; least = d; }
      }
    }
    return { ...found, phaseError: least / grid };
  }

  function wait(f, ms) { timer = ms < Infinity ? timers.set(f, ms) : null; }
  function settle() {
    settled = true; moving = false;
    const c = wanted(); if (c) c.transient = false;
    wait(() => { timer = null; rested = true; pump(); }, reserveMs);
    evict(); pump();
  }
  function disturb() { settled = false; rested = false; if (timer !== null) timers.clear(timer); wait(settle, settleMs); }

  // The options of a key that say how its cycle is made up.
  function readShape({ beats = 1, twin = sameBeat, phases: own = null, open = false, parts = null, fine = true }) {
    whole(beats, 'beats', 1); callable(twin, 'twin');
    for (const [name, v] of Object.entries({ open, fine })) if (typeof v !== 'boolean') throw new PlayerInputError(`${name} must be true or false`);
    if (parts !== null) callable(parts?.at, 'parts.at');
    const steps = own === null ? byRate : readSteps(own);
    // (a part's name is `part:name`; which part it is comes first)
    return { beats, twin, open, fine, steps, fixed: own !== null, grid: steps[steps.length - 1], partAt: parts?.at ?? (() => 0), parts: parts ? new Map() : null, partOf: (name) => (parts ? Number(name.split(':')[0]) : 0) };
  }
  const adopt = (key, options, transient) => {
    const shape = readShape(options), id = `${shape.beats}|${shape.steps}|${keyId(key)}`;
    let c = cycles.get(id);
    if (!c) { c = newCycle(id, key, shape, transient); if (!shape.parts) play(c, [ONLY]); } else c.shape.fine = shape.fine;
    if (!transient) c.transient = false;
    return c;
  };
  // The parts of the beat that plays, and those beats may need soon.
  function play(c, names, soon = names) {
    c.now = names.map((name) => stripOf(c, name));
    c.needed = [...new Set([...names, ...soon])].map((name) => stripOf(c, name));
  }
  function readParts(c, now, soon) {
    const list = (v, name) => { if (!Array.isArray(v) || !v.every((x) => x && Number.isInteger(x.part) && Number.isFinite(x.name))) throw new PlayerInputError(`${name} must be a list of { part, name, data }`); return v.map(({ part, name, data = null }) => { const id = `${part}:${name}`; if (!c.shape.parts.has(id)) c.shape.parts.set(id, data); return id; }); };
    return [list(now, 'now'), list(soon, 'soon')];
  }

  return {
    /**
     * Say what is to be seen. key: any plain value the renderer understands.
     * beats: after how many beats the pictures repeat (1 for a steady heart).
     * twin(beat, phase): the first beat whose picture at this phase is the same as that of
     *   `beat`, so that it is made only once (left out: every beat has its own).
     * phases: pictures of this key, whatever the rate: a number, or a list like the player's
     *   own, of which the most are made that there is room for (1: a picture that stands still).
     * open: the end does not lead back to the beginning (a stretch of time, not a beat).
     * parts: { at(phase) } for beats put together from parts: which part (0, 1 ...) a phase
     *   belongs to. Then setParts() has to say which ones play, before the first picture.
     * fine: false when only the coarsest quality is wanted.
     * patient: whose picture it is, as any text or number. The same as before: the picture
     *   before may stay (`behind: true`) until the new one is there. Another one, or left out:
     *   nothing of the key before is shown again.
     * moving: true while a hand changes the key continuously. Then one coarse picture is
     *   made for each key that gets its turn, and the pictures follow in order.
     * Setting the same key again asks once more for the pictures that failed.
     * Returns a text that stands for the key without telling it: RenderError.request.ref and tick().ref.
     */
    setKey(key, { patient, moving: moves = false, now = null, soon = now, ...options } = {}) {
      alive();
      if (patient !== undefined && typeof patient !== 'string' && !Number.isFinite(patient)) throw new PlayerInputError('patient must be a text or a number');
      const c = adopt(key, options, moves);
      if (c.shape.parts) play(c, ...readParts(c, now, soon));
      if (ahead === c) ahead = null;
      cycles.delete(c.id); cycles.set(c.id, c);          // (now the most recently used)
      c.fatal = false;
      for (const strip of c.strips.values()) for (const s of strip.slotAt) s?.failed.clear();
      const same = patient !== undefined && patient === patientNow;
      if (!same) generation++;
      patientNow = patient;
      const older = trail.filter((x) => x !== c), stays = (x) => same && !isLost(x) && (x.held > 0 || (moves && x.flying > 0));
      trail = [...older.filter(stays), c];
      older.filter((x) => !stays(x)).forEach(leave);
      moving = moves;
      disturb();
      evict();
      pump();
      return c.ref;
    },

    /**
     * For a key with parts: which ones the beat now playing is made of, and which ones beats
     * may need soon (made too; the rest is let go when there is no room). Each is
     * { part, name, data }: which part of the beat, a number that tells it from others of the
     * same part (near numbers look alike: one stands in for the other until it is there), and
     * what the renderer gets as `part`. joined: whether the end of this beat leads to its own beginning.
     */
    setParts(now, soon = now, { joined = true } = {}) {
      alive();
      const c = wanted();
      if (!c?.shape.parts) throw new PlayerInputError('the key set last has no parts');
      const [a, b] = readParts(c, now, soon), before = c.needed.length;
      play(c, a, b); c.joined = joined;
      if (c.needed.length !== before) evict();
      pump();
    },

    /** Make the pictures of the next key while this one plays, for a change that is known
     *  before it happens. Options as for setKey(). One key at a time; null: none. */
    prepare(key, { now = null, soon = now, ...options } = {}) {
      alive();
      if (key === null) { ahead = null; return null; }
      const c = adopt(key, options, false);
      if (c.shape.parts) play(c, ...readParts(c, now, soon));
      if (!cycles.has(c.id)) cycles.set(c.id, c);
      ahead = c === wanted() ? null : c;
      evict(); pump();
      return c.ref;
    },

    /** Say how long a beat lasts (ms), whenever it changes: it decides how many pictures a beat
     *  gets, when `phases` is a list. Nothing that was made is thrown away. */
    setRate(rrMs) {
      alive();
      if (typeof rrMs !== 'number' || !(rrMs > 0) || !Number.isFinite(rrMs)) throw new PlayerInputError(`rrMs must be a number above 0, got ${String(rrMs)}`);
      rate = phasesFor(rrMs, picturesPerSecond, byRate);
      const c = wanted();
      if (!mixQualities && c) c.needed.forEach((strip) => choosePlaying(c, strip));     // (what is there may be enough now)
      pump();
    },

    /** Nothing is to be seen until the next setKey(): for a case that could not even be made a key of. */
    clear() {
      alive();
      if (timer !== null) timers.clear(timer);
      timer = null; moving = false; patientNow = undefined; generation++; ahead = null;
      trail.splice(0).forEach(leave);
      evict();
    },

    /**
     * Move the clock and get the picture for it. phase: 0..1 through the beat; beat: its number.
     * Returns { frame, clear, failed, changed, ref, key, generation, quality, phase, beat, phaseError, behind, standIn }:
     *   frame: draw it before the next call to the player, which may close it; null when there
     *     is none for this patient; clear: true then: clear or cover the canvas now;
     *   failed: nothing can be drawn for the key set last;
     *   ref, key: which key the picture is of; generation: how many patients there have been,
     *     the picture's own;
     *   changed: false when it is the picture of the last call; phase, beat: its own;
     *   phaseError: how far it is from the clock, in beats; behind: it is not (yet) of the key set last;
     *   standIn: it is of another part than the beat needs, whose own pictures are not there yet.
     */
    tick({ phase, beat = 0 } = {}) {
      alive();
      if (typeof phase !== 'number' || !(phase >= 0 && phase <= 1)) throw new PlayerInputError(`phase must be a number from 0 to 1, got ${String(phase)}`);
      if (!Number.isInteger(beat)) throw new PlayerInputError(`beat must be a whole number, got ${String(beat)}`);
      clock = phase === 1 ? { phase: 0, beat: beat + 1 } : { phase, beat };
      pump();
      const c = shown(), behind = !c || c !== wanted();
      const failed = trail.length > 0 && isLost(wanted());
      if (!c) { last = null; return { frame: null, clear: true, failed, changed: false, ref: null, key: null, generation, quality: null, phase: null, beat: null, phaseError: null, behind, standIn: false }; }
      const { index, level, frame, phaseError, standIn } = nearest(c), changed = frame !== last;
      last = frame;
      return { frame, clear: false, failed, changed, ref: c.ref, key: c.key, generation, quality: qualities[level], ...place(c, index), phaseError, behind, standIn };
    },

    /** Where the work stands. Of the wanted cycle: how many different pictures it needs (`total`), how many there are
     *  (`filled`), how many at the best quality (`refined`), how many failed; `phases`: pictures a beat it is to have,
     *  `phasesWanted`: what the rate asks for (more when maxBytes forbids it); `playing`: { quality, phases } of the
     *  whole cycle that plays, or null. `ready`: how many of `aheadTotal` pictures of the key given to prepare() are there.
     *  And what the whole player holds and has done. */
    status() {
      const c = wanted(), n = c ? goal(c) : null, slots = c ? slotsOf(c, n) : [], count = (f, of = slots) => of.filter(f).length;
      const plays = c?.needed.length && c.needed.every((x) => x.plays) ? c.needed.map((x) => x.plays).reduce((a, b) => (b.level < a.level || (b.level === a.level && b.n < a.n) ? b : a)) : null;
      const next = ahead ? slotsOf(ahead, goal(ahead)) : [];
      return {
        total: slots.length, filled: count((s) => best(s) >= 0), refined: count((s) => s.frames[TOP]), failed: count((s) => s.failed.size > 0),
        phases: n, phasesWanted: c?.shape.fixed ? c.shape.grid : rate, playing: plays ? { quality: qualities[plays.level], phases: plays.n } : null,
        aheadTotal: next.length, ready: count((s) => best(s) >= (ahead?.shape.fine ? TOP : 0), next),
        settled, inFlight, cycles: cycles.size, bytes, cycleBytes: c?.bytes ?? 0, rendered, discarded,
      };
    },

    /** Let go of every picture and stop. Pictures still on their way are closed when they arrive. */
    dispose() {
      if (disposed) return;
      disposed = true;
      if (timer !== null) timers.clear(timer);
      timer = null;
      [...cycles.values()].forEach(drop);
      trail = []; last = null;
    },
  };
}
