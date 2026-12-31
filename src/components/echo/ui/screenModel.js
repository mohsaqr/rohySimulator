// The learner's screen without the screen: what a document offers, what each control shows
// and changes, and how one act changes the work (section 4 of the contract). Pure functions.
import { DOPPLER_LIMITS, readDoppler, readProbe, readView, VIEWS } from '../index.js';
import { WINDOW_OF } from '../texts.js';

const DEG = 180 / Math.PI;
const viewDepth = (view) => VIEWS.find((v) => v.name === view).depthCm;
/** The depth (cm) that is seen: the learner's own, or the view's. */
export const depthOf = ({ view, probe }) => probe.depthCm ?? viewDepth(view);

/** The views by the window on the chest they are seen from: [{ windowKey, views: [name] }]. */
export const VIEW_GROUPS = Object.freeze([...new Set(VIEWS.map((v) => WINDOW_OF[v.name]))]
  .map((windowKey) => Object.freeze({ windowKey, views: Object.freeze(VIEWS.filter((v) => WINDOW_OF[v.name] === windowKey).map((v) => v.name)) })));

/** What the author lets the learner change. */
export const offersOf = (study) => ({ doppler: study?.learner?.doppler === true, realismLocked: study?.learner?.realism?.locked === true });

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const STANDARD = Object.freeze({ rotateDeg: 0, tiltDeg: 0, slideCm: 0, depthCm: null });
/** Whether the probe is where the view puts it. */
export const atStandard = (work) => same(readProbe(work.probe), STANDARD);

/**
 * The work after an act; the same object when nothing changed or the act is not offered.
 *  { type: 'view', view }, { type: 'probe', change }, { type: 'reset' }, { type: 'realism', value },
 *  { type: 'doppler', change } (null: off; {}: on).
 * Throws the engine's ViewError or InputError for a value it does not take.
 */
export function reduceWork(work, action, offers) {
  const changed = (() => {
    switch (action.type) {
      // (the player puts the probe, the sample and the colour box back to the view's own places too)
      case 'view': return action.view === work.view ? work
        : { ...work, view: readView(action.view), probe: { ...STANDARD }, doppler: work.doppler && { ...work.doppler, dopplerSite: null, dopplerPlace: null, colourPlace: null } };
      case 'probe': return { ...work, probe: readProbe(action.change, work.probe) };
      case 'reset': return { ...work, probe: { ...STANDARD } };
      case 'realism': return offers.realismLocked ? work : { ...work, realism: action.value };
      case 'doppler': return !offers.doppler ? work : { ...work, doppler: action.change === null ? null : readDoppler(action.change, work.doppler ?? undefined) };
      default: throw new RangeError(`There is no act ${JSON.stringify(action.type)}`);
    }
  })();
  return same(changed, work) ? work : changed;
}

const shown = (v, digits, unit) => `${(v + 0).toFixed(digits)}${unit}`;
// a place put by hand, one of its two numbers changed; from the middle of the picture when there is none
const place = (work, field, change, more = {}) => ({
  type: 'doppler', change: { [field]: { theta: 0, depth: Number((depthOf(work) / 2).toFixed(1)), ...work.doppler[field], ...change }, ...more },
});
const byHand = (angleKey, depthKey, field, more) => ({
  Angle: { key: angleKey, kind: field, range: () => [-36, 36], step: 1, value: (w) => (w.doppler[field]?.theta ?? 0) * DEG, text: (w) => w.doppler[field] && shown(w.doppler[field].theta * DEG, 0, '\u00b0'), act: (w, v) => place(w, field, { theta: v / DEG }, more) },
  Depth: { key: depthKey, kind: field, range: (w) => [1, Math.min(DOPPLER_LIMITS.depth[1], Math.floor(depthOf(w)))], step: 0.1, value: (w) => w.doppler[field]?.depth ?? depthOf(w) / 2, text: (w) => w.doppler[field] && shown(w.doppler[field].depth, 1, ' cm'), act: (w, v) => place(w, field, { depth: v }, more) },
});
const sample = byHand('doppler_sample_angle', 'doppler_sample_depth', 'dopplerPlace', { dopplerSite: null }), box = byHand('doppler_box_angle', 'doppler_box_depth', 'colourPlace');
const probeSlider = (key, field, range, step, digits, unit) => ({
  key, kind: field === 'depthCm' ? 'depth' : 'probe', range: () => range, step,
  value: (w) => (field === 'depthCm' ? depthOf(w) : w.probe[field]), text: (w) => shown(field === 'depthCm' ? depthOf(w) : w.probe[field], digits, unit), act: (_, v) => ({ type: 'probe', change: { [field]: v } }),
});
const scale = (key, field, step, digits, start) => ({
  key, kind: 'scale', range: () => DOPPLER_LIMITS[field], step, value: (w) => w.doppler[field] ?? start, text: (w) => (w.doppler[field] === null ? null : shown(w.doppler[field], digits, ' m/s')), act: (_, v) => ({ type: 'doppler', change: { [field]: v } }),
});
/**
 * Every slider of the screen. key: its text; range(work), step; value(work): where it stands;
 * text(work): what it says, null when the view's own place or scale counts; act(work, v): the act of
 * moving it; kind: which movement it belongs to.
 */
export const SLIDERS = Object.freeze({
  rotate: probeSlider('probe_rotate', 'rotateDeg', [-90, 90], 1, 0, '\u00b0'),
  tilt: probeSlider('probe_tilt', 'tiltDeg', [-30, 30], 1, 0, '\u00b0'),
  slide: probeSlider('probe_slide', 'slideCm', [-4, 4], 0.1, 1, ' cm'),
  depth: probeSlider('probe_depth', 'depthCm', [6, 24], 0.5, 1, ' cm'),
  realism: { key: 'picture_realism', kind: 'realism', range: () => [0, 1], step: 0.05, value: (w) => w.realism, text: (w) => shown(w.realism * 100, 0, ' %'), act: (_, value) => ({ type: 'realism', value }) },
  sampleAngle: sample.Angle, sampleDepth: sample.Depth, boxAngle: box.Angle, boxDepth: box.Depth,
  boxSize: { key: 'doppler_box_size', kind: 'scale', range: () => DOPPLER_LIMITS.cboxSize, step: 0.05, value: (w) => w.doppler.cboxSize, text: (w) => shown(w.doppler.cboxSize * 100, 0, ' %'), act: (_, v) => ({ type: 'doppler', change: { cboxSize: v } }) },
  colourScale: scale('doppler_colour_scale', 'nyquist', 0.02, 2),
  pwScale: scale('doppler_pw_scale', 'pwNyquist', 0.1, 1, 1.2),
  cwScale: scale('doppler_cw_scale', 'cwScale', 0.5, 1),
});

/** The names of the controls there are for a document and the work as it stands. */
export function controlsOf(offers, work) {
  const { doppler } = work;
  return [
    'views', 'rotate', 'tilt', 'slide', 'depth', 'reset', offers.realismLocked ? 'realismFixed' : 'realism',
    ...(offers.doppler ? ['doppler'] : []),
    ...(offers.doppler && doppler ? [
      'colour', 'beam', 'kind', 'site', 'sampleAngle', 'sampleDepth',
      ...(doppler.colour ? ['boxAngle', 'boxDepth', 'boxSize', 'colourScale'] : []),
      ...(doppler.dopplerMode !== 'CW' ? ['pwScale'] : []), ...(doppler.dopplerMode !== 'PW' ? ['cwScale'] : []),
    ] : []),
  ];
}

/** Which of an act's changes are switches (logged at once), and which move the sample. */
export const isSwitch = (action) => action.type === 'doppler' && (action.change === null || !Object.keys(action.change).length || 'colour' in action.change || 'dopplerMode' in action.change);
export const movesSample = (action) => action.type === 'doppler' && action.change !== null && ('dopplerPlace' in action.change || 'dopplerSite' in action.change);

/** The choice in the list of places: a site's key, 'usual', or 'hand' when the sample was put by hand. */
export const siteChoice = ({ doppler }) => (doppler.dopplerPlace ? 'hand' : doppler.dopplerSite ?? 'usual');
/** The act of choosing in that list; null for 'hand', which is no place to go to. */
export const chooseSite = (choice) => (choice === 'hand' ? null : { type: 'doppler', change: { dopplerSite: choice === 'usual' ? null : choice, dopplerPlace: null } });
