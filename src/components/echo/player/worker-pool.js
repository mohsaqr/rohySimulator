// A pool of workers that each do one job at a time. It knows nothing of what a job is.
//
// The worker's side of the talk (echo-worker.js): it is first told { setup }, says
// { ready: true } or { ready: false, reason }, then answers every { id, request } with { id, result } or
// { id, error: { name, message, code, fatal, confidential } }.
import { PlayerDisposedError, PlayerError, PlayerInputError, WorkersUnavailableError } from './errors.js';

/** What a worker threw, as an error of this side. `name` and `code` are the original's. */
export class WorkerJobError extends PlayerError {
  constructor({ name, message, code, fatal, confidential }) {
    super(message, code ?? 'worker_job');
    this.remoteName = name;
    this.fatal = fatal === true;
    if (confidential) this.confidential = true;
  }
}

/**
 * Start `size` workers. createWorker(): makes one (a module Worker). setup: the first message each
 * worker gets. respawns: how many lost workers are replaced before the pool gives up.
 * readyMs: how long to wait for the first. jobMs: how long one job may take; a worker that
 * takes longer, or answers for a job it was not given, is stopped and replaced.
 * prepare(request, memory): what is posted for a request; memory: a Map the pool keeps for
 * the worker that gets it, for as long as that worker lives.
 * release(result): called for a result nobody waits for any more.
 * Resolves to { size, run(request), dispose() } (size: how many workers there are now) once a worker is ready; throws WorkersUnavailableError when none can be.
 */
export async function createWorkerPool({ size, createWorker, setup = null, respawns = 3, readyMs = 10000, jobMs = 20000, prepare = (request) => request, release = () => {} }) {
  if (!Number.isInteger(size) || size < 1) throw new PlayerInputError(`size must be a whole number of at least 1, got ${String(size)}`);
  const crew = new Set(), idle = [], queue = [];
  let nextId = 1, left = respawns, disposed = false, reason = null, late = null, firstReady, noneReady;

  const none = () => new WorkersUnavailableError(`No worker can render: ${reason ?? 'none started'}`);

  function assign() {
    while (idle.length && queue.length) {
      const member = idle.pop(), job = queue.shift();        // (the one that worked last is the warmest)
      member.job = job;
      // (a request that cannot be copied is that job's failure, not the worker's)
      try { member.worker.postMessage({ id: job.id, request: prepare(job.request, member.memory) }); } catch (e) { member.job = null; idle.push(member); job.reject(e); continue; }
      member.late = setTimeout(() => lose(member, `a job took more than ${jobMs} ms`), jobMs);
    }
  }
  function lose(member, why) {
    if (!crew.delete(member)) return;
    reason = why;
    clearTimeout(member.late);
    member.worker.terminate();
    if (idle.includes(member)) idle.splice(idle.indexOf(member), 1);
    member.job?.reject(new PlayerError(`A worker stopped: ${why}`, 'worker_stopped'));
    // (a worker that never came up would not come up the next time either)
    if (!disposed && member.ready && left > 0) { left--; hire(); }
    if (!crew.size) { noneReady(none()); for (const job of queue.splice(0)) job.reject(none()); }
  }
  function hire() {
    let worker;
    try { worker = createWorker(); } catch (e) { reason = e.message; return; }
    const member = { worker, job: null, ready: false, late: null, memory: new Map() };
    crew.add(member);
    worker.onmessage = ({ data }) => {
      if (!crew.has(member)) { if (data.result !== undefined) release(data.result); return; }      // (it was stopped meanwhile)
      if (!member.ready) {
        if (!data.ready) { lose(member, data.reason ?? 'it is not able to render'); return; }
        member.ready = true; firstReady();
        if ([...crew].every((m) => m.ready)) clearTimeout(late);
      } else {
        const { job } = member;
        if (!job || data.id !== job.id) { if (data.result !== undefined) release(data.result); lose(member, 'it answered for a job it was not given'); return; }
        clearTimeout(member.late); member.job = null;
        if (data.error) job.reject(new WorkerJobError(data.error)); else job.resolve(data.result);
      }
      idle.push(member);
      assign();
    };
    worker.onerror = (e) => { e.preventDefault?.(); lose(member, e.message || 'it could not be loaded'); };
    worker.onmessageerror = () => lose(member, 'its answer could not be read');
    worker.postMessage({ setup });
  }

  const ready = new Promise((resolve, reject) => { firstReady = resolve; noneReady = reject; });
  late = setTimeout(() => { reason ??= `none answered within ${readyMs} ms`; [...crew].filter((m) => !m.ready).forEach((m) => lose(m, reason)); }, readyMs);
  for (let i = 0; i < size; i++) hire();
  if (!crew.size) noneReady(none());
  try { await ready; } finally { if (!crew.size) clearTimeout(late); }

  return {
    get size() { return crew.size; },
    /** Do one job: resolves to the worker's result. */
    run(request) {
      if (disposed) return Promise.reject(new PlayerDisposedError());
      if (!crew.size) return Promise.reject(none());
      return new Promise((resolve, reject) => { queue.push({ id: nextId++, request, resolve, reject }); assign(); });
    },
    /** Stop every worker at once. Jobs not finished are refused with PlayerDisposedError. */
    dispose() {
      if (disposed) return;
      disposed = true;
      clearTimeout(late);
      for (const { worker, job, late: jobLate } of crew) { clearTimeout(jobLate); worker.terminate(); job?.reject(new PlayerDisposedError()); }
      crew.clear(); idle.length = 0;
      for (const job of queue.splice(0)) job.reject(new PlayerDisposedError());
    },
  };
}
