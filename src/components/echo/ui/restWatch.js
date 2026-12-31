// When a movement is over, and when a picture is late: the two things the screen has to
// notice by time. The time is the animation frame's, given to tick(); nothing here reads a clock.

/**
 * Movements that end when nothing changed for restMs, or when the hand lets go.
 * touch(kind, settle): it moved (again); settle() is called once, when it has come to rest.
 */
export function createRestWatch({ restMs }) {
  const moving = new Map();                      // kind -> { at, settle } (at: null until the next tick)
  const end = (kind) => { const it = moving.get(kind); if (moving.delete(kind)) it.settle(); };
  return {
    touch(kind, settle) { moving.set(kind, { at: null, settle }); },
    /** The control of this kind was released. */
    release: end,
    tick(now) {
      for (const [kind, it] of [...moving]) {
        it.at ??= now;
        if (now - it.at >= restMs) end(kind);
      }
    },
    /** Everything that still moves ends here: another view is chosen, or the screen is left. */
    flush() { for (const kind of [...moving.keys()]) end(kind); },
    get size() { return moving.size; },
  };
}

/**
 * One wait for each setting. asked(view): a new setting; tick(now, { there, failed }): whether
 * its picture is there, or cannot be made. report({ view, waitedMs, reason }) is called at
 * most once for a setting: 'failed' as soon as that is known, 'slow' after waitMs.
 */
export function createWaitWatch({ waitMs, report }) {
  let now = null;                                // { view, at, over }
  return {
    asked(view) { now = { view, at: null, over: false }; },
    tick(time, { there = false, failed = false } = {}) {
      if (!now || now.over) return;
      now.at ??= time;
      const waitedMs = time - now.at, slow = !there && waitedMs >= waitMs;
      if (!there && !failed && !slow) return;
      now.over = true;
      if (failed || slow) report({ view: now.view, waitedMs, reason: failed ? 'failed' : 'slow' });
    },
  };
}
