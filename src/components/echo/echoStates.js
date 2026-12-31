// Which part of clinical work each act and object belongs to, for the host's sequence
// analyses. The verbs' states come from echoEvents.js, so that the two cannot disagree.
import { ECHO_VERB_METADATA } from './echoEvents.js';

export const ECHO_VERB_FALLBACKS = Object.freeze(Object.fromEntries(Object.entries(ECHO_VERB_METADATA).map(([verb, meta]) => [verb, meta.clinicalState])));

export const ECHO_OBJECT_OVERRIDES = Object.freeze({
  echo_study: 'assessing', echo_view: 'examining', echo_probe: 'examining', echo_picture: 'examining', echo_doppler: 'examining',
});

// (waiting is about a picture, but it is no examining: a pair outranks its object)
export const ECHO_INTERPRETATIONS = Object.freeze({ 'WAITED_FOR_ECHO_PICTURE:echo_picture': 'regulating' });
