/**
 * The echo room's descriptor (RPS-1). Copied from Echoyon's `rohy/` to
 * `src/plugins/echo/index.jsx`; change it there and copy it again.
 *
 * Every user's browser loads this file at the start, so it imports the document functions
 * and no screen: EchoRoom and EchoCaseAuthor load theirs when they are opened.
 */
import { manifest } from './manifest.js';
import { EchoRoom } from './EchoRoom.jsx';
import { EchoCaseAuthor } from './EchoCaseAuthor.jsx';
import { eventLoggerFor } from '../eventLoggerFor.js';
import {
    echoDocumentIssues,
    echoDocumentServable,
    echoDocumentSummary,
    learnerEcho,
} from '../../components/echo/caseDocument.js';

// props() runs on every render of the room. The screen restarts its heart when it is given
// another study, so the same document has to give the same object.
const studies = new WeakMap();
function studyFor(document) {
    if (document === null || typeof document !== 'object') return null;
    if (!studies.has(document)) studies.set(document, learnerEcho(document));
    return studies.get(document);
}

export default {
    manifest,
    component: EchoRoom,
    available: (ctx) => echoDocumentServable(ctx.data),
    validate: (document) => echoDocumentIssues(document).map(({ level, message }) => ({ level, message })),
    summarize: (document) => echoDocumentSummary(document),
    props: (ctx, persist) => ({
        study: studyFor(ctx.data),
        eventLogger: eventLoggerFor(ctx.log),
        examMode: ctx.session.examMode === true,
        t: ctx.t,
        initialWork: persist.state,
        onWorkChange: (work) => persist.save(work),
        // beats: the monitor's live rate and state can come in here later ({ rateBpm, rhythm,
        // mechanics, response }); until then the case document says how the heart beats.
    }),
    authorComponent: EchoCaseAuthor,
    authorProps: (ctx, draft) => ({
        t: ctx.t,
        initialDocument: draft.value ?? null,
        onChange: draft.save,
    }),
};
