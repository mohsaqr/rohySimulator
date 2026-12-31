// Realism of the picture: every number the machine picture (machine.js) uses, and how they
// follow the one amount a user can set.
//
// realism 0  the sharp picture of echo.js, unchanged; none of the work in this folder is done
// realism 1  the numbers of the profile below
// between    each number lies as far between its SHARP value (what echo.js does in that place)
//            and the profile's, in its own unit; no two pictures are cross-faded
//
// Changing how the picture looks means changing a number here. The profile's values are
// starting points for a teaching picture, adjusted until measurements of the picture
// (realism/) fell among those of real recordings. They describe no particular machine.
import { InputError } from '../../errors.js';

const deepFreeze = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') deepFreeze(v); return Object.freeze(o); };

/**
 * 'machine-1'. dB are decibels of echo amplitude (0: the strongest diffuse reflector, DB in
 * echo.js), cm are distances in the body. "Patterns" are random, smooth and fixed by the seed;
 * the dB given for them are standard deviations. Every section with `on` is an effect that can
 * be switched off alone.
 */
export const MACHINE_1 = deepFreeze({
  name: 'machine-1',
  version: 1,

  // Each wall by itself (the heart's muscle, the walls of atria and vessels). How the middle of a
  // wall and the way along it are found is said at walls() in machine.js.
  // Across a wall: strongest in the middle, falling all the way to nothing on either side. Grey goes with
  // the logarithm of the echo, so a steady fall in dB is a steady fall of brightness: no border.
  across: {
    on: true,
    coreDb: 1,              // more in the middle than the sharp picture's even band
    edgeDb: 40,             // less where the wall ends
    shape: 1.2,             // how the strength falls between them: (way from the middle to the end)^shape
    reachCm: 0.16,          // how far outside the drawn surface it ends
    wander: 0.15, wanderCm: 0.7,   // how much nearer or farther that is from place to place, and over what length
    thinCm: 0.2,            // a wall with less than this from its middle to its surface gets less of all this
    overCm: 0.3,            // how far outside its surface a wall that runs obliquely through the slice still shows
    outlineDb: 18,          // taken from the mirror echo of the wall's own border, which draws an outline
  },
  // Along a wall: the same kind of rise and fall, weaker and irregular.
  along: { on: true, varyDb: 3, lengthCm: 2.4 },
  // A wall is not solid: small gaps and brighter points, attached to the tissue.
  broken: { on: true, gapDb: 20, pointDb: 9, sizeCm: 0.3 },

  // The half-width of a real sector (degrees). It does NOT follow the amount and is not applied
  // here: it is set on the picture itself (picture.sectorHalf, in radians), because it changes
  // which points of the heart are looked at. A wider sector is fitted into the same buffer:
  // its pixels are about a tenth larger and there are no more of them.
  sector: { halfDeg: 43.5 },

  // Borders by angle: what the beam meets square-on is bright; what it runs along is faint.
  walls: {
    on: true,
    alongLossDb: 7,        // scattered echo lost at an interface that lies along the beam (times 1 - cos^2)
    alongDepthCm: 0.28,     // how far that loss reaches into the tissue before it has tapered off
    alongFullStep: 0.006,   // mean impedance step (MRayl a pixel) near an interface from which the loss is full
    fibreLossDb: 3,         // the same loss inside the ventricles' walls, by the angle to the wall's own normal
    mirrorDb: 5,            // interface echo of an ordinary tissue border met square-on, against the sharp picture's
    mirrorPower: 6,         // its narrowness: cos^p of the angle of incidence
    strongDb: 2,            // the same two for the pericardium and the capsules
    strongPower: 14,
    coherent: 1,            // 1: an interface echo adds to the grain; 0: it is multiplied by it
  },

  // Strength in two directions: strongest in the middle of the sector and round one depth.
  strength: {
    on: true,
    peakShare: 0.6,         // the depth of the strongest signal, as a share of the depth shown
    nearDb: 12,             // lost at the probe's face
    farDb: 5,               // lost at the far edge
    sideDb: 13,             // lost at either side of the sector
    sideFrom: 0.3,          // from this share of the half-width on (0 the middle, 1 the side)
  },

  // Sharpness in two directions. Full widths at half height of the amplitude (cm), at 3 MHz.
  // Across the beam 1/w^2 = 1/send^2 + 1/receive^2: sending is focused once (at 55 % of the
  // depth unless focusCm is set), receiving everywhere until its aperture is used up.
  beam: {
    on: true,
    sendCm: 0.3, sendSpread: 0.16,          // at the focus, and how much wider per cm away from it
    receiveCm: 0.27, receiveFullCm: 7,       // up to this depth, beyond it in proportion to depth
    alongCm: 0.028, alongPerCm: 0.0012,       // along the beam: the pulse, and what depth adds
    steer: 1,               // 1: a beam sent out at an angle is wider by 1 / cos of it; 0: it is not
  },

  // Uneven contact. The pattern lies where the beams cross the chest wall and stays with the
  // chest when the probe moves.
  contact: {
    on: true,
    patchDb: 2.6, patchCm: 1.6, patchLongCm: 5,   // patches: size across, on the chest wall, and along the beam
    chestCm: 4,             // where the beams cross the chest wall, from the probe's face
    weakDb: 4, weakFrom: 1,                       // where the pattern is below -weakFrom, up to this much more
    beamDb: 3, beamCm: 0.25, beamFrom: 1.2,       // single weak beams: loss, width on the chest wall, how rare
    shadowSoftDeg: 2,       // soft edge of a shadow
    enhanceNearDb: 2, enhanceFarDb: 0.5,          // most enhancement right behind fluid, and from 5 cm behind it
  },

  // Noise of the receiver: independent of every echo and new in every picture.
  noise: {
    on: true,
    floorDb: -84,           // an even, faint floor
    speckDb: -79,           // sprinkled specks and small clumps, few of them bright
    perCmDb: 0.4,           // both rise with the machine's depth gain
    sideDb: 2,              //   and toward the sides
    patchDb: 5, patchCm: 1.6,                     // and are denser in some places
    clutterDb: -78, clutterCm: 2.5,               // the chest wall's late echoes just below it, and how fast they fade
  },

  // What lies round the heart returns little.
  around: {
    on: true,
    tissueDb: 13,           // connective tissue, against the sharp picture
    lungDb: 14, fatDb: 5, liverDb: 2,
    fluidDb: 18,            // pericardial fluid: clear, so that its depth can be read
    hazeDb: 10,             // what is seen beyond an air surface
  },

  // Tissue that is not the same everywhere; the pattern is attached to the tissue.
  structure: {
    on: true,
    fineDb: 2.2, fineCm: 0.5,
    broadDb: 3, broadCm: 1.8,
    chordDb: 9,             // chordae against leaflets
    leafletDb: 0,           // leaflets against the sharp picture's
  },

  // The grain itself.
  grain: {
    on: true,
    compound: 1.3,          // two looks from slightly different sides, averaged (0: the same look twice, 1 and more: hardly alike)
    average: 0.2,           // smoothing of the detected echo between neighbouring samples (0 to 1)
    renewal: 0.8,           // share of the scatterers that turn over in the course of a beat (0 to 1)
  },

  // From echo to grey. Fixed: never adjusted to a frame.
  display: {
    on: true,
    gainDb: 9,
    rangeDb: 70,
    toeDb: 7,               // soft transition to black
    shoulderDb: 7,          // soft transition to white
  },

  // Weak artefacts, each at its own source.
  artefacts: {
    on: true,
    lobeDb: -36,            // side lobes of a strong interface, against the interface
    lobeWidths: 3,          // how far they reach, in beam widths
    echoDb: -20,            // one delayed copy behind a strong interface
    echoCm: 0.7,            // that far behind it
    fromDb: -14,            // only of what is stronger than this
  },
});

/** What echo.js does in the same places: the end of every scale at realism 0. (The beam's
 *  widths there follow another rule; beamWidths() goes from one to the other.) */
const SHARP = deepFreeze({
  across: { coreDb: 0, edgeDb: 0, reachCm: 0, wander: 0, outlineDb: 0 },
  along: { varyDb: 0 },
  broken: { gapDb: 0, pointDb: 0 },
  walls: { alongLossDb: 0, fibreLossDb: 2.2, mirrorDb: 0, mirrorPower: 8, strongDb: 0, strongPower: 16, coherent: 0 },
  strength: { nearDb: 0, farDb: 0, sideDb: 0 },
  beam: { steer: 0 },
  contact: { patchDb: 0, weakDb: 0, beamDb: 0, shadowSoftDeg: 0, enhanceNearDb: 2, enhanceFarDb: 2 },
  noise: { floorDb: -78, speckDb: -80, perCmDb: 0.3, sideDb: 0, patchDb: 0, clutterDb: -44.5 },
  around: { fluidDb: 0, tissueDb: 0, lungDb: 0, fatDb: 0, liverDb: 0, hazeDb: 0 },
  structure: { fineDb: 0, broadDb: 0, chordDb: 0, leafletDb: 0 },
  grain: { compound: 0, average: 0, renewal: 0 },
  display: { gainDb: 0, rangeDb: 55, toeDb: 0, shoulderDb: 0 },
  artefacts: { lobeDb: -80, echoDb: -80 },
});

const PROFILES = { 'machine-1': MACHINE_1 };
export const PICTURE_PROFILES = Object.freeze(Object.keys(PROFILES));
/** The effects that can be switched on and off, in the order they are described above. */
export const EFFECTS = Object.freeze(Object.keys(SHARP));

/**
 * A profile's numbers, with changes: pictureProfile('machine-1', { noise: { on: false } }).
 * Throws InputError for an unknown profile, section or number, and for a value of the wrong kind.
 */
export function pictureProfile(name = 'machine-1', changes = {}) {
  if (!Object.hasOwn(PROFILES, name)) throw new InputError(`Unknown picture profile ${JSON.stringify(name)}; known: ${PICTURE_PROFILES.join(', ')}`);
  if (changes === null || typeof changes !== 'object') throw new InputError('Changes to a picture profile must be an object');
  const base = PROFILES[name], out = { ...base };
  for (const [section, values] of Object.entries(changes)) {
    if (!Object.hasOwn(base, section) || typeof base[section] !== 'object' || values === null || typeof values !== 'object') throw new InputError(`Unknown part of a picture profile: ${JSON.stringify(section)}`);
    const own = { ...base[section] };
    for (const [key, v] of Object.entries(values)) {
      if (!Object.hasOwn(own, key) || typeof v !== typeof own[key] || (typeof v === 'number' && !Number.isFinite(v))) throw new InputError(`No such value of a picture profile: ${section}.${key} = ${JSON.stringify(v)}`);
      own[key] = v;
    }
    out[section] = own;
  }
  return deepFreeze(out);
}

/** The amount of realism, if it is one: a number from 0 to 1. Throws InputError. */
export function readRealism(v) {
  if (typeof v !== 'number' || !(v >= 0 && v <= 1)) throw new InputError(`realism must be a number from 0 to 1, got ${String(v)}`);
  return v + 0;
}

/** The numbers in force at an amount: each section between SHARP and the profile (an effect
 *  that is switched off stays at SHARP); `amount` in each section says how far it is. */
export function settingsAt(profile, realism) {
  const t = readRealism(realism);
  return Object.fromEntries(EFFECTS.map((section) => {
    const full = profile[section], sharp = SHARP[section], amount = full.on ? t : 0;
    return [section, { ...full, ...Object.fromEntries(Object.entries(sharp).map(([k, v]) => [k, v + (full[k] - v) * amount])), amount }];
  }));
}

/** What a kept picture must be labelled with so that it is never taken for another one:
 *  the profile's name and version, the amount, and every changed number. */
export function pictureKey(realism, profile = MACHINE_1) {
  if (readRealism(realism) === 0) return 'sharp';
  const base = PROFILES[profile.name], changed = {};
  for (const section of EFFECTS) for (const [k, v] of Object.entries(base[section])) if (profile[section][k] !== v) (changed[section] ??= {})[k] = profile[section][k];
  const more = JSON.stringify(changed);
  return `${profile.name}.${profile.version}@${realism}${more === '{}' ? '' : more}`;
}
