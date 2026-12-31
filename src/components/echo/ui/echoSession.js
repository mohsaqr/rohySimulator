// One echo player from the moment a screen opens until it is left, and everything that has to
// happen in an order: making the player, putting saved work back, telling it what the hand does,
// the learning log, and letting go. The screen gives it the animation frame's time and shows
// what it is told. It knows nothing of React.
import { createBeatRunner } from '../beatRunner.js';
import { REST_LOGGED_MS, WAIT_LOGGED_MS } from '../echoEvents.js';
import { CaseFormatError, CaseUnreachableError } from '../errors.js';
import { createEchoPlayer, PlayerDisposedError, PlayerError } from '../player/index.js';
import { createRestWatch, createWaitWatch } from './restWatch.js';
import { atStandard, depthOf, isSwitch, movesSample, reduceWork } from './screenModel.js';

/** How long a picture may be that of the setting before without a word about it. */
export const BEHIND_SHOWN_MS = 250;
/** How long the author's hand must rest before the drawn heart is measured. */
const MEASURE_AFTER_MS = 250;
const WHO = 'the patient of this screen';        // (one patient all along: the picture stays while a setting changes)
/** The size of the picture, px: the engine's own working picture, so that nothing is drawn larger than it is worked out. */
export const PICTURE_PX = Object.freeze({ width: 500, height: 424 });
export const TRACE_PX = Object.freeze({ width: 620, height: 150 });

export const FIRST_STATUS = Object.freeze({ picture: 'loading', coarse: false, trace: 'off', traceMode: null });

/**
 * heart, beat (beatOf()), work (readEchoWork()): what to begin with; offers: offersOf().
 * logger: createEchoLogger(), or null for a preview, which logs nothing. opened: what
 *   studyOpened() is told.
 * onWork(work): after every act, for the screen. onSave(work): when a movement is over, for the host.
 * onStatus({ picture, coarse, trace, traceMode }): only when one of them changes.
 *   picture: 'loading' | 'ready' | 'behind' | 'failed';
 *   trace: 'off' | 'making' | 'ready' | 'no_site' | 'none' (this browser cannot) | 'failed'.
 * onSites({ view, sites }): the places the view offers for the sample.
 * onReading(r): only for the author: { heart, reading }, { heart, unreachable: why } or
 *   { heart, failed: true }, heart being the one that was worked out; null as soon as it changes.
 * onFault(error): the player could not be made at all; the status says so too. Thrown when left out.
 * Nothing is made before the first frame(): a screen that is taken away at once, as React
 * does in development, starts no worker.
 */
export function createEchoSession({
  canvas, trace = null, heart, beat, work: firstWork, offers, logger = null, opened = null,
  onWork = () => {}, onSave = () => {}, onStatus = () => {}, onSites = () => {}, onReading = null, onFault = (e) => { throw e; },
  createPlayer = createEchoPlayer, createRunner = createBeatRunner,
}) {
  let work = firstWork, player = null, echo = null, runner = null, gone = false, started = false, broken = false, refused = false;
  let status = FIRST_STATUS, behindSince = null, traceFailed = false, sitesOf = null, attempt = 0;
  let measureAt = null, measuring = 0;           // (measureAt: since when the heart rests; null: from the next frame; Infinity: nothing to measure)
  const rest = createRestWatch({ restMs: REST_LOGGED_MS });
  const wait = createWaitWatch({ waitMs: WAIT_LOGGED_MS, report: (what) => { logger?.pictureWaited(what); } });
  if (!onReading) measureAt = Infinity;

  // ---- telling the player ----
  const tell = {
    view: () => echo?.setView(work.view),
    probe: (moving) => echo?.setProbe(work.probe, { moving }),
    realism: (moving) => echo?.setPicture({ realism: work.realism }, { moving }),
    doppler: (moving) => echo?.setDoppler(work.doppler, { moving }),
  };
  tell.reset = tell.probe;
  function tellHeart(moving) {
    if (!echo) return;
    try { echo.setCase(heart, { patient: WHO, moving }); refused = false; } catch (e) {
      // (the author's half-made heart: the picture of the one before is not it, so it is covered)
      if (!(e instanceof CaseFormatError)) throw e;
      refused = true;
    }
  }
  const settled = () => { traceFailed = false; wait.asked(work.view); };

  function begin(made) {
    echo = made;
    // (the view first: it puts the probe and the sample back; the heart last, so that nothing is drawn on the way)
    tell.view(); tell.probe(false); tell.realism(false); tell.doppler(false); tellHeart(false);
    runner = createRunner(echo); runner.set(beat);
    askSites();
  }
  async function start() {
    const mine = ++attempt;
    started = true; broken = false; traceFailed = false;
    if (mine === 1) wait.asked(work.view);       // (trying again is no other setting: its wait was logged)
    let made;
    try { made = await createPlayer({ canvas, trace, onError: failed }); } catch (e) {
      if (gone || mine !== attempt) return;
      broken = true;
      onFault(e);
      return;
    }
    if (gone || mine !== attempt) { made.dispose(); return; }
    player = made;
    begin(made);
  }
  // (a picture that failed shows in tick(); only the trace has no other word for it)
  function failed(error) { if (error.request?.ref === 'trace' && !error.stale) traceFailed = true; }

  // ---- the places for the sample ----
  async function askSites() {
    if (!echo || !work.doppler || sitesOf === work.view) return;
    const view = sitesOf = work.view, asked = echo;
    try {
      const sites = await asked.sites(view);
      if (!gone && asked === echo && view === work.view) onSites({ view, sites });
    } catch (e) {
      if (e instanceof PlayerDisposedError) return;
      if (!(e instanceof PlayerError)) throw e;
      if (sitesOf === view) sitesOf = null;      // (asked again with the next act; the usual place and the hand work without it)
    }
  }

  // ---- the log, and what the host keeps ----
  const save = () => onSave(work);
  const logProbe = () => logger?.probeMoved({ view: work.view, rotateDeg: work.probe.rotateDeg, tiltDeg: work.probe.tiltDeg, slideCm: work.probe.slideCm });
  const logDepth = () => logger?.depthChanged({ view: work.view, depthCm: depthOf(work) });
  const logSample = () => {
    const { dopplerSite: site, dopplerPlace: at } = work.doppler;
    logger?.sampleMoved({ view: work.view, site: at ? null : site, ...(at && { theta: at.theta, depthCm: at.depth }) });
  };
  const LOGS = { probe: logProbe, depth: logDepth, realism: () => logger?.realismChanged(work.realism), dopplerPlace: logSample };

  /**
   * One act of the hand (screenModel.js, reduceWork). moving: the hand is still at it. kind:
   * which movement it is part of; an act without one is over at once.
   */
  function act(action, { moving = false, kind = null } = {}) {
    if (gone) return;
    const before = work, next = reduceWork(work, action, offers);
    if (next === before) return;
    // (what was moved until now was moved in the view, or the place, of before)
    if (!kind) rest.flush();
    work = next;
    tell[action.type](moving);
    settled(); onWork(work); askSites();
    if (kind) {
      rest.touch(kind, () => { if (moving && !gone) tell[action.type](false); LOGS[kind]?.(); save(); });
      return;
    }
    if (action.type === 'view') logger?.viewChosen(work.view);
    if (action.type === 'reset') { if (!atStandard({ probe: { ...before.probe, depthCm: null } })) logProbe(); if (depthOf(before) !== depthOf(work)) logDepth(); }
    if (isSwitch(action)) logger?.dopplerSwitched({ view: work.view, on: work.doppler !== null, colour: (work.doppler ?? before.doppler).colour, kind: (work.doppler ?? before.doppler).dopplerMode });
    if (movesSample(action)) logSample();
    save();
  }

  // ---- the author's measurements ----
  function heartChanged() { if (onReading) { measuring++; measureAt = null; onReading(null); } }
  async function measure() {
    const mine = ++measuring, of = heart, say = (r) => { if (!gone && mine === measuring) onReading({ heart: of, ...r }); };
    try { say({ reading: await echo.read() }); } catch (e) {
      if (e instanceof CaseUnreachableError) say({ unreachable: e.message });
      else if (e instanceof PlayerDisposedError) return;
      else if (e instanceof PlayerError) say({ failed: true });
      else throw e;
    }
  }

  // ---- each frame ----
  function traceStatus(shown) {
    if (!trace || !work.doppler) return 'off';
    if (echo.mode === 'page') return 'none';
    if (traceFailed) return 'failed';
    if (shown.traceBehind) return 'making';
    return shown.traceMode === null ? 'no_site' : 'ready';
  }
  function statusOf(shown, now) {
    const last = status.traceMode;
    if (broken || refused || shown?.failed) return { picture: 'failed', coarse: false, trace: 'off', traceMode: last };
    if (!shown || shown.frame === null) return { picture: 'loading', coarse: false, trace: 'off', traceMode: last };
    behindSince = shown.behind ? behindSince ?? now : null;
    return {
      picture: behindSince !== null && now - behindSince >= BEHIND_SHOWN_MS ? 'behind' : 'ready',
      coarse: echo.mode === 'page', trace: traceStatus(shown), traceMode: shown.traceMode ?? last,
    };
  }
  /** Move to the frame's time and draw. Returns what the player's tick() gave, or null. */
  function frame(now) {
    if (gone) return null;
    if (!started) { start(); if (opened) logger?.studyOpened(opened); }
    let shown = null;
    if (echo) { runner.tick(now); shown = echo.tick(now); }
    rest.tick(now);
    wait.tick(now, { there: shown !== null && shown.frame !== null && !shown.behind, failed: broken || refused || shown?.failed === true });
    if (echo && !refused && measureAt !== Infinity) {
      measureAt ??= now;
      if (now - measureAt >= MEASURE_AFTER_MS) { measureAt = Infinity; measure(); }
    }
    const next = statusOf(shown, now);
    if (Object.keys(next).some((k) => next[k] !== status[k])) { status = next; onStatus(next); }
    return shown;
  }

  return {
    frame, act,
    /** The control of a movement was let go. */
    release: (kind) => { rest.release(kind); },
    /** The beat to show from now on (beatOf()): the heart goes on from the beat it is in. */
    setBeat(next) {
      // (a circulation that follows the rate gives other readings at another one)
      if (next.rateBpm !== beat.rateBpm && heart?.circulation?.follows_heart_rate) heartChanged();
      beat = next; runner?.set(next);
    },
    /** The author changed the heart. */
    setHeart(next, { moving = false } = {}) {
      if (gone) return;
      heart = next; heartChanged(); tellHeart(moving); settled();
      if (moving) rest.touch('heart', () => { if (!gone) tellHeart(false); });
    },
    setOffers(next) { offers = next; },
    setLogger(next) { logger = next; },
    /** Whose place on the canvas is this: { theta, depth }, or null outside the picture. */
    placeAt: (x, y) => echo?.placeAt(x, y) ?? null,
    /** After a failure: a new player, with the same work. */
    retry() {
      if (gone) return;
      player?.dispose();
      player = null; echo = null; runner = null; sitesOf = null; behindSince = null; refused = false;
      if (onReading) heartChanged();
      start();
    },
    get work() { return work; },
    get status() { return status; },
    /** Leave. A movement that was not over is logged and kept; the player goes, also one that is still being made. */
    dispose() {
      if (gone) return;
      gone = true;
      rest.flush();
      player?.dispose();
      player = null; echo = null; runner = null;
    },
  };
}
