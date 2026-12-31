// Echoyon's renderer for the player: in workers where the browser can, else on the page.
// Whoever works a case out first hands it back, and the others are each given it once.
import { createWorkerPool } from './worker-pool.js';
import { createPageRenderer } from './page-renderer.js';
import { caseKey, caseText, createEchoMaker, pictureSize } from './echo-frames.js';
import { CaseUnreachableError } from '../index.js';
import { PlayerInputError, WorkersUnavailableError } from './errors.js';

/**
 * How many workers to use: all but one of the machine's processors, at most 4, at least 1.
 * More than 4 fill a cycle at full quality sooner, but a dragged probe is no smoother for them.
 */
export const workerCount = () => Math.min(4, Math.max(1, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1));

/** What is known of the last `max` cases, by the text of their key: { id, solved, error, pending }. */
export function createCaseShelf(max = 12) {
  const shelf = new Map();
  let count = 0;
  return {
    /** The entry of a case, made when there is none. id: a short name that says nothing about the case. */
    at(text) {
      const entry = shelf.get(text) ?? { id: `case-${++count}`, solved: null, error: null, pending: null };
      shelf.delete(text); shelf.set(text, entry);
      if (shelf.size > max) shelf.delete([...shelf.keys()].find((k) => !shelf.get(k).pending && k !== text) ?? null);
      return entry;
    },
    /** Keep at least this many more: a course is worked out before it is played. */
    room(n) { max = Math.max(max, n + 12); },
    get size() { return shelf.size; },
  };
}

const HELD = 4;                                  // worked-out cases one worker keeps
/** What is posted for a job: its case by name, and the case itself only when the worker that
 *  gets the job does not have it. has: the names it has (a Map, least recently used first). */
export function packJob({ kind, data, entry }, has) {
  if (!entry) return { kind, data };
  const known = has.delete(entry.id), forget = [];
  has.set(entry.id, true);
  while (has.size > HELD) { const old = has.keys().next().value; has.delete(old); forget.push(old); }
  return { kind, data, solved: { id: entry.id, data: known ? null : entry.solved, forget } };
}

// What a worker threw, as the class it is thrown as here.
function asThrown(e) {
  if (e.code !== 'case_unreachable' || e instanceof CaseUnreachableError) return e;
  return Object.assign(new CaseUnreachableError(e.message), { fatal: true, confidential: true });
}

/** The calls of a renderer on top of `run`, which does one job ({ kind, data, entry }), with a
 *  shelf between them: however many ask for a case at once, it is worked out once. */
export function withShelf(run, shelf = createCaseShelf()) {
  let aside = 0;                                 // (jobs under way that are no pictures of the heart)
  async function ask(key, kind, data) {
    const entry = shelf.at(caseText(key));
    // (after a failure that was not the case's own, the next one in line works it out)
    while (!entry.solved && !entry.error && entry.pending) await entry.pending;
    if (entry.error) throw entry.error;
    if (entry.solved) return run({ kind, data, entry });
    let settled;
    entry.pending = new Promise((done) => { settled = done; });
    try {
      const result = await run({ kind, data, entry });
      entry.solved = result.solved ?? entry.solved;
      return result;
    } catch (thrown) {
      const e = asThrown(thrown);
      if (e.confidential) entry.error = e;       // (this case cannot be shown, whoever asks)
      throw e;
    } finally { entry.pending = null; settled(); }
  }
  async function beside(work) { aside++; try { return await work(); } finally { aside--; } }
  return {
    get aside() { return aside; },
    async render(request) { return (await ask(request.key, 'draw', request)).frame; },
    read(input, { rrMs = null } = {}) {
      return beside(async () => {
        const key = caseKey(input, { rrMs });    // (a case that is not valid stops here, as CaseFormatError)
        const { reading } = await ask(key, 'read', key);
        return { reading, solved: shelf.at(caseText(key)).solved };
      });
    },
    trace: (request) => beside(() => ask(request.key, 'trace', request)),
    sites: (view) => beside(async () => (await run({ kind: 'sites', data: { view } })).sites),
    /** Work out a course (see prepareCourse) with `atOnce` cases at a time; onProgress(done, total). */
    course(points, { stepMm, rrMs = null, atOnce = 1, onProgress = () => {}, stopped = () => false } = {}) {
      return beside(async () => {
        let steps;
        try { ({ steps } = await run({ kind: 'course', data: { points, stepMm } })); } catch (e) { throw asThrown(e); }
        const keys = steps.map((s) => caseKey(s.case, { rrMs })), line = keys.keys();
        shelf.room(keys.length);
        let done = 0;
        const work = async () => { for (const i of line) { if (stopped()) return; await ask(keys[i], 'solve', keys[i]); onProgress(++done, keys.length); } };
        await Promise.all(Array.from({ length: Math.max(1, Math.min(atOnce, keys.length)) }, work));
        return steps;
      });
    },
  };
}

/**
 * Get a renderer for a canvas of width x height CSS-independent pixels: { render, lanes,
 *   qualities, read, trace, sites, course, mode, reason, dispose }.
 * render(request): one picture, for createCyclePlayer (which also wants `qualities`).
 * lanes(): how many pictures can be made at once now: a worker that is lost for good, or busy
 *   with something else, does not count.
 * read(case, { rrMs }): work the case out and measure it, away from the page: { solved, reading },
 *   `solved` for echo.loadCase(), `reading` as echo.measure() gives it. A case the heart cannot show
 *   is refused with CaseUnreachableError. Its message tells the findings: it is
 *   for the teacher, not for a log.
 * trace({ key, volumes, rrMs, width, height }): the Doppler trace: { frame, mode }. It takes a
 *   worker about a second; null on the page, which it would stop for as long.
 * sites(view): the driver's dopplerSites(). course(points, options): see createEchoPlayer's prepare().
 * mode: 'workers', or 'page' when the browser cannot render in workers (`reason` says why)
 *   or `workers` is 0. On the page only the coarsest quality is used, because every
 *   picture holds the page for as long as it takes.
 */
export async function createEchoRenderer({ width = 440, height = 500, workers = workerCount() } = {}) {
  if (!Number.isInteger(workers) || workers < 0) throw new PlayerInputError(`workers must be a whole number of at least 0, got ${String(workers)}`);
  const size = pictureSize(width, height);
  let reason = 'no workers were asked for';
  if (workers > 0) {
    try {
      if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function') throw new WorkersUnavailableError('this browser has no Worker or no OffscreenCanvas');
      // (written out in one piece: that is how a bundler finds the worker's file)
      const createWorker = () => new Worker(new URL('./echo-worker.js', import.meta.url), { type: 'module' });
      const pool = await createWorkerPool({ size: workers, createWorker, setup: size, prepare: packJob, release: (result) => { result.frame?.close?.(); } }), calls = withShelf(pool.run);
      return { ...calls, lanes: () => Math.max(1, pool.size - calls.aside), qualities: [4, 1], mode: 'workers', reason: null, dispose: pool.dispose };
    } catch (e) {
      if (!(e instanceof WorkersUnavailableError)) throw e;
      reason = e.message;
    }
  }
  const createCanvas = typeof OffscreenCanvas === 'function' ? (w, h) => new OffscreenCanvas(w, h)
    : (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const maker = createEchoMaker({ ...size, createCanvas }), has = new Map();
  const page = createPageRenderer({ makeFrame: async (job) => { const result = maker.do(packJob(job, has)); return { ...result, frame: await result.frame }; } });
  return { ...withShelf(page.render), trace: null, lanes: () => 1, qualities: [4], mode: 'page', reason, dispose: page.dispose };
}

/** The picture's own background: a clear picture lies on a dark blue, a real one on black. */
export const backgroundOf = ({ realism }) => `rgb(${[5, 7, 12].map((v) => Math.round(v * (1 - realism))).join(',')})`;
/** Draw a picture of the player in the middle of a canvas, with its background round it. */
export function drawFrame(ctx, frame, background = backgroundOf({ realism: 0 })) {
  const { width, height } = ctx.canvas, x = Math.round((width - frame.width) / 2), y = Math.round((height - frame.height) / 2);
  if (x > 0 || y > 0) clearPicture(ctx, background);
  if (typeof ImageData === 'function' && frame instanceof ImageData) ctx.putImageData(frame, x, y); else ctx.drawImage(frame, x, y);
}
/** Take the picture off a canvas: what tick() asks for with `clear`. */
export function clearPicture(ctx, background = backgroundOf({ realism: 0 })) { ctx.fillStyle = background; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); }
