// What a learner does with an echo study, in the words of a host's learning log (Rohy's
// plugin standard RPS-1, vocabulary version 2), and the one way to log it.
//
// Rohy reads this file as text to see that every verb is emitted: a helper stands four spaces
// in, as `name: (`, and names its verb.
import { SITE_KEYS, VIEW_KEYS } from './texts.js';

export const ECHO_ROOM = 'echo';
export const ECHO_VOCABULARY_VERSION = 2;
/** Every component name starts with this. */
export const ECHO_COMPONENT_PREFIX = 'Echo';

export const ECHO_VERBS = Object.freeze({
  OPENED_ECHO_STUDY: 'OPENED_ECHO_STUDY',
  CHOSE_ECHO_VIEW: 'CHOSE_ECHO_VIEW',
  MOVED_ECHO_PROBE: 'MOVED_ECHO_PROBE',
  CHANGED_ECHO_DEPTH: 'CHANGED_ECHO_DEPTH',
  CHANGED_ECHO_REALISM: 'CHANGED_ECHO_REALISM',
  SWITCHED_ECHO_DOPPLER: 'SWITCHED_ECHO_DOPPLER',
  MOVED_ECHO_SAMPLE: 'MOVED_ECHO_SAMPLE',
  WAITED_FOR_ECHO_PICTURE: 'WAITED_FOR_ECHO_PICTURE',
});
// (the keys too are the package's own: a host puts those of all its rooms into one table)
export const ECHO_OBJECT_TYPES = Object.freeze({
  ECHO_STUDY: 'echo_study', ECHO_VIEW: 'echo_view', ECHO_PROBE: 'echo_probe', ECHO_PICTURE: 'echo_picture', ECHO_DOPPLER: 'echo_doppler',
});
export const ECHO_COMPONENTS = Object.freeze({
  ECHO_SCREEN: 'EchoScreen', ECHO_VIEW_PANEL: 'EchoViewPanel', ECHO_PROBE_PANEL: 'EchoProbePanel', ECHO_PICTURE_PANEL: 'EchoPicturePanel', ECHO_DOPPLER_PANEL: 'EchoDopplerPanel',
});

const EXAMINE = Object.freeze({ clinicalState: 'examining', action: 'Examining' });
/** What each verb means to the host's analyses. Waiting is no clinical act: its state keeps it out of the sequences. */
export const ECHO_VERB_METADATA = Object.freeze({
  OPENED_ECHO_STUDY: Object.freeze({ severity: 'IMPORTANT', category: 'CLINICAL', clinicalState: 'assessing', action: 'Reading results', label: 'Opened echo study' }),
  CHOSE_ECHO_VIEW: Object.freeze({ severity: 'ACTION', category: 'CLINICAL', ...EXAMINE, label: 'Chose echo view' }),
  MOVED_ECHO_PROBE: Object.freeze({ severity: 'INFO', category: 'CLINICAL', ...EXAMINE, label: 'Moved echo probe' }),
  CHANGED_ECHO_DEPTH: Object.freeze({ severity: 'INFO', category: 'CLINICAL', ...EXAMINE, label: 'Changed echo depth' }),
  CHANGED_ECHO_REALISM: Object.freeze({ severity: 'INFO', category: 'CONFIGURATION', ...EXAMINE, label: 'Changed echo picture quality' }),
  SWITCHED_ECHO_DOPPLER: Object.freeze({ severity: 'ACTION', category: 'CLINICAL', ...EXAMINE, label: 'Switched echo Doppler' }),
  MOVED_ECHO_SAMPLE: Object.freeze({ severity: 'INFO', category: 'CLINICAL', ...EXAMINE, label: 'Moved Doppler sample' }),
  WAITED_FOR_ECHO_PICTURE: Object.freeze({ severity: 'DEBUG', category: 'SESSION', clinicalState: 'regulating', action: 'Session', label: 'Waited for echo picture' }),
});
/** The text key of each verb, for a host that shows the verbs in the user's language. */
export const ECHO_VERB_LABEL_KEYS = Object.freeze({
  OPENED_ECHO_STUDY: 'event_opened_echo_study',
  CHOSE_ECHO_VIEW: 'event_chose_echo_view',
  MOVED_ECHO_PROBE: 'event_moved_echo_probe',
  CHANGED_ECHO_DEPTH: 'event_changed_echo_depth',
  CHANGED_ECHO_REALISM: 'event_changed_echo_realism',
  SWITCHED_ECHO_DOPPLER: 'event_switched_echo_doppler',
  MOVED_ECHO_SAMPLE: 'event_moved_echo_sample',
  WAITED_FOR_ECHO_PICTURE: 'event_waited_for_echo_picture',
});

/** A movement is over, and logged, when nothing changed for this long. */
export const REST_LOGGED_MS = 600;
/** Waiting is logged when the picture for a setting is not there after this long. */
export const WAIT_LOGGED_MS = 1500;
/** A logger for a screen without a host. */
export const SILENT_LOGGER = Object.freeze({ log: () => null });

// Only what is known here goes into a row: numbers in range, yes or no, and known keys.
// Anything else becomes null, so that no text of a person or a case can pass.
const within = (v, lo, hi, digits) => (typeof v === 'number' && v >= lo && v <= hi ? Number(v.toFixed(digits)) + 0 : null);
const oneOf = (v, known) => (typeof v === 'string' && known.includes(v) ? v : null);
const yes = (v) => v === true;
const viewOf = (v) => oneOf(v, Object.keys(VIEW_KEYS));
const siteOf = (v) => oneOf(v, Object.keys(SITE_KEYS));
const DAY_MS = 86400000;

/**
 * Bind the acts to a host's logger, { log(verb, objectType, options) }. Every helper gives
 * back what the host's log() gave. Throws TypeError for anything that has no log().
 */
export function createEchoLogger(eventLogger) {
  if (typeof eventLogger?.log !== 'function') throw new TypeError('createEchoLogger() needs a logger with a log() function');
  const emit = (verb, objectType, component, { objectId = null, result = null, durationMs = null, context = null }) => {
    const { severity, category } = ECHO_VERB_METADATA[verb];
    return eventLogger.log(verb, objectType, { objectId, objectName: null, component, parentComponent: ECHO_COMPONENTS.ECHO_SCREEN, result, durationMs, context, severity, category });
  };
  return Object.freeze({
    studyOpened: ({ examMode, dopplerOffered, realismLocked } = {}) => emit(ECHO_VERBS.OPENED_ECHO_STUDY, ECHO_OBJECT_TYPES.ECHO_STUDY, ECHO_COMPONENTS.ECHO_SCREEN,
      { context: { examMode: yes(examMode), dopplerOffered: yes(dopplerOffered), realismLocked: yes(realismLocked) } }),
    viewChosen: (view) => emit(ECHO_VERBS.CHOSE_ECHO_VIEW, ECHO_OBJECT_TYPES.ECHO_VIEW, ECHO_COMPONENTS.ECHO_VIEW_PANEL,
      { objectId: viewOf(view) }),
    probeMoved: ({ view, rotateDeg, tiltDeg, slideCm } = {}) => emit(ECHO_VERBS.MOVED_ECHO_PROBE, ECHO_OBJECT_TYPES.ECHO_PROBE, ECHO_COMPONENTS.ECHO_PROBE_PANEL,
      { objectId: viewOf(view), context: { rotateDeg: within(rotateDeg, -180, 180, 1), tiltDeg: within(tiltDeg, -60, 60, 1), slideCm: within(slideCm, -6, 6, 2) } }),
    depthChanged: ({ view, depthCm } = {}) => emit(ECHO_VERBS.CHANGED_ECHO_DEPTH, ECHO_OBJECT_TYPES.ECHO_PROBE, ECHO_COMPONENTS.ECHO_PROBE_PANEL,
      { objectId: viewOf(view), context: { depthCm: within(depthCm, 6, 24, 1) } }),
    realismChanged: (value) => emit(ECHO_VERBS.CHANGED_ECHO_REALISM, ECHO_OBJECT_TYPES.ECHO_PICTURE, ECHO_COMPONENTS.ECHO_PICTURE_PANEL,
      { context: { realism: within(value, 0, 1, 2) } }),
    dopplerSwitched: ({ view, on, colour, kind } = {}) => emit(ECHO_VERBS.SWITCHED_ECHO_DOPPLER, ECHO_OBJECT_TYPES.ECHO_DOPPLER, ECHO_COMPONENTS.ECHO_DOPPLER_PANEL,
      { objectId: viewOf(view), result: yes(on) ? 'on' : 'off', context: { colour: yes(colour), kind: oneOf(kind, ['auto', 'PW', 'CW']) } }),
    sampleMoved: ({ view, site = null, theta, depthCm } = {}) => emit(ECHO_VERBS.MOVED_ECHO_SAMPLE, ECHO_OBJECT_TYPES.ECHO_DOPPLER, ECHO_COMPONENTS.ECHO_DOPPLER_PANEL,
      { objectId: viewOf(view), context: { site: siteOf(site), theta: within(theta, -1, 1, 3), depthCm: within(depthCm, 0.8, 24, 1) } }),
    pictureWaited: ({ view, waitedMs, reason } = {}) => emit(ECHO_VERBS.WAITED_FOR_ECHO_PICTURE, ECHO_OBJECT_TYPES.ECHO_PICTURE, ECHO_COMPONENTS.ECHO_SCREEN,
      { objectId: viewOf(view), result: oneOf(reason, ['slow', 'failed']), durationMs: within(waitedMs, 0, DAY_MS, 0) }),
  });
}
