// Rendering on the page's own thread, for browsers without what the workers need: one
// picture at a time, with a rest after each, so that the page can draw and answer in
// between. One picture is the smallest slice there is: a picture that takes 60 ms still
// holds the page for 60 ms.
import { PlayerDisposedError } from './errors.js';

/**
 * makeFrame(request): does one job, such as a picture, and returns its result, or a promise of it.
 * restShare: the rest after a picture, as a share of the time it took; minRestMs: at least this long.
 */
export function createPageRenderer({ makeFrame, restShare = 0.5, minRestMs = 8, now = () => performance.now(), wait = (ms) => new Promise((done) => { setTimeout(done, ms); }) }) {
  let disposed = false, line = Promise.resolve();
  return {
    size: 1,
    render(request) {
      const turn = line.then(async () => {
        if (disposed) throw new PlayerDisposedError();
        const t0 = now(), frame = await makeFrame(request);
        return { frame, rest: Math.max(minRestMs, (now() - t0) * restShare) };
      });
      // (the next picture waits for the rest; a failed one is its caller's to handle)
      line = turn.then(({ rest }) => wait(rest), () => wait(minRestMs));
      return turn.then(({ frame }) => frame);
    },
    dispose() { disposed = true; },
  };
}
