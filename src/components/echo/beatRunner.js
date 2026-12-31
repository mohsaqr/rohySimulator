// When the heart of a study beats: from what its document says, or from a live monitor.
import { RR_MS } from './beats.js';
import { BEAT_LIMITS, readBeat } from './caseDocument.js';

// An irregular rhythm: the length of each beat as a share of the usual one, from a fixed
// list, so that it is the same every time. Their mean is 1: the rate stays what was set.
const SHARES = Object.freeze([1.24, 0.72, 0.95, 1.31, 0.66, 1.08, 0.81, 1.4, 0.7, 1.02, 0.88, 1.17, 0.76, 1.3]);
const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));

/**
 * The beat to show: { rateBpm, rhythm, mechanics, response }. study: a document or a learner's
 * copy of one; beats: what a live monitor says, in the same names, each usable field instead
 * of the document's. A live rate outside BEAT_LIMITS is taken to its nearest end; 0 is no
 * rate and is not used (a heart without beats is said with `mechanics`).
 */
export function beatOf(study, beats = null) {
  const live = beats !== null && typeof beats === 'object' ? beats : {}, { rateBpm } = live;
  const rate_bpm = typeof rateBpm === 'number' && rateBpm > 0 ? clamp(rateBpm, BEAT_LIMITS.rate_bpm) : undefined;
  const beat = readBeat({ rate_bpm, rhythm: live.rhythm, mechanics: live.mechanics, response: live.response }, readBeat(study?.beat));
  return { rateBpm: beat.rate_bpm, rhythm: beat.rhythm, mechanics: beat.mechanics, response: beat.response };
}

/**
 * Tell an echo player (or an echo) its beats, one call of setBeats() for each.
 *  set(beat): what beatOf() gave. Rate, rhythm and strength count from the next beat; a heart
 *    that stops or fibrillates does so when the beat it is in is over, and one that starts
 *    again starts at once.
 *  tick(nowMs): call it in every animation frame, before echo.tick(nowMs).
 */
export function createBeatRunner(echo) {
  let beat = null, from = null, rrMs = 0, count = 0, told = null;
  const beatFrom = (t) => {
    from = t;
    rrMs = clamp(60000 / beat.rateBpm * (beat.rhythm === 'irregular' ? SHARES[count % SHARES.length] : 1), RR_MS);
    count++;
    echo.setBeats({ lastBeatMs: from, rrMs, response: beat.response });
  };
  return {
    set(next) { beat = { ...next }; },
    tick(nowMs) {
      if (!beat) return;
      if (beat.mechanics !== 'beating') {
        if (told !== beat.mechanics) echo.setBeats({ lastBeatMs: nowMs, mechanics: beat.mechanics });
        told = beat.mechanics;
        return;
      }
      if (told !== 'beating') { told = 'beating'; beatFrom(nowMs); return; }
      const over = from + rrMs;
      // (a page that was hidden for a while goes on with a beat now, not with all those it missed)
      if (nowMs >= over) beatFrom(nowMs - over < RR_MS[0] ? over : nowMs);
    },
  };
}
