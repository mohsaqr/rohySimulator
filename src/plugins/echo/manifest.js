/**
 * The echo room, as data (RPS-1). Copied from Echoyon's `rohy/` to
 * `src/plugins/echo/manifest.js`; change it there and copy it again.
 */
import {
    ECHO_COMPONENTS,
    ECHO_COMPONENT_PREFIX,
    ECHO_OBJECT_TYPES,
    ECHO_ROOM,
    ECHO_VERB_METADATA,
    ECHO_VOCABULARY_VERSION,
} from '../../components/echo/echoEvents.js';
import {
    ECHO_INTERPRETATIONS,
    ECHO_OBJECT_OVERRIDES,
    ECHO_VERB_FALLBACKS,
} from '../../components/echo/echoStates.js';

export const manifest = {
    id: ECHO_ROOM,
    version: '0.1.0',
    room: {
        key: ECHO_ROOM,
        labelKey: 'room_echo',
        subKey: 'room_echo_sub',
        icon: 'HeartPulse',
        accent: 'indigo',      // the ECG room next to it has the same icon in teal
        order: 46,
    },
    vocabulary: {
        version: ECHO_VOCABULARY_VERSION,
        verbs: ECHO_VERB_METADATA,
        objectTypes: ECHO_OBJECT_TYPES,
        components: ECHO_COMPONENTS,
        componentPrefix: ECHO_COMPONENT_PREFIX,
    },
    states: {
        verbFallbacks: ECHO_VERB_FALLBACKS,
        objectOverrides: ECHO_OBJECT_OVERRIDES,
        interpretations: ECHO_INTERPRETATIONS,
    },
    capabilities: ['persist'],
    minRole: 'student',
    authoring: {
        labelKey: 'room_echo_author',
        minRole: 'educator',
    },
    document: {
        learnerOmit: ['rubric'],
    },
};

export default manifest;
