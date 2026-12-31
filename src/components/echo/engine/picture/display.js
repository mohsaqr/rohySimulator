// From echo strength to grey: one fixed table, never adjusted to a frame.

export const LOW_DB = -120, STEP_DB = 0.05, LEVELS = 3072;       // the table runs from -120 dB in steps of 0.05 dB

/**
 * The table: grey (0 to 255) for each strength. display: the `display` section of settingsAt().
 * -rangeDb is black and 0 dB is white, after gainDb. toeDb and shoulderDb bend the two ends of
 * the straight line softly, over twice that many dB each; it never falls.
 */
export function greyTable({ gainDb, rangeDb, toeDb, shoulderDb }) {
  const out = new Uint8ClampedArray(LEVELS), top = Math.max(1, rangeDb - toeDb);
  for (let i = 0; i < LEVELS; i++) {
    let y = LOW_DB + i * STEP_DB + gainDb + rangeDb;
    y = y <= 0 ? 0 : y < 2 * toeDb ? y * y / (4 * toeDb) : y - toeDb;
    if (shoulderDb > 0 && y > top - shoulderDb) y = y >= top + shoulderDb ? top : top - (top + shoulderDb - y) ** 2 / (4 * shoulderDb);
    out[i] = Math.min(1, y / top) * 255;
  }
  return out;
}
