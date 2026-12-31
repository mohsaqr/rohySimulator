// A worker of the pool: does one job for each request (worker-pool.js has the talk). The jobs
// are those of createEchoMaker().
import { createEchoMaker } from './echo-frames.js';

let maker = null;

function begin({ width, height }) {
  // (some browsers have the canvas but not everything it needs in a worker: try it out)
  const trial = new OffscreenCanvas(2, 2), ctx = trial.getContext('2d');
  if (!ctx) throw new Error('no 2D drawing in a worker');
  ctx.fillRect(0, 0, 2, 2);
  trial.transferToImageBitmap().close();
  maker = createEchoMaker({ width, height, createCanvas: (w, h) => new OffscreenCanvas(w, h) });
}
async function doJob(job) {
  const result = maker.do(job), frame = await result.frame;
  if (!frame) return [result, []];
  return [{ ...result, frame }, [frame instanceof ImageBitmap ? frame : frame.data.buffer]];
}

self.onmessage = async ({ data: { setup, id, request } }) => {
  if (setup) {
    try { begin(setup); self.postMessage({ ready: true }); } catch (e) { self.postMessage({ ready: false, reason: e.message }); }
    return;
  }
  try {
    const [result, transfer] = await doJob(request);
    self.postMessage({ id, result }, transfer);
  } catch (e) {
    self.postMessage({ id, error: { name: e.name, message: e.message, code: e.code, fatal: e.fatal === true, confidential: e.confidential === true } });
  }
};
