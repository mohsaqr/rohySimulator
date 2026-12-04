// What an in-character agent's reply may carry besides its answer.
//
// PRV-91 (2026-12-04): gpt-oss served behind an OpenAI-compatible gateway, at
// reasoning_effort 'low', sometimes sends more than one message in a single
// reply. The gateway joins them with nothing between, so the seam is a
// sentence end followed directly by a capital ("…I'm also a smoker.We have
// ready to find out…"). The messages after the first carry the model's own
// planning ("The patient is asked for consent… As per role, answer
// briefly.") or a turn it imagined the learner said ("…a practical approach
// perhaps.What do you mean by a practical approach?"). Measured on vprohy:
// 7 of 312 patient replies between 2026-11-04 and 2026-12-04, all of them
// from gpt-oss-120b-low; none from gpt-6.1-sol or qwen3.8-27b-fast.
//
// The guard keeps the first message that has something to say and drops
// the rest. For a speaker in character as the patient (or a relative), it
// also drops sentences that narrate the conversation from outside it ("The
// patient is asked…", "As per role…"), from that sentence to the next line
// break. Both run sentence by sentence on a stream, so nothing is written
// before it has been checked; the cost is that text arrives a sentence at a
// time, as it already does for a specialist (createStreamReplyGuard).

// A sentence ends at terminal punctuation (plus closing quotes/brackets)
// followed by whitespace, at a line break, or, with no space at all, where
// a capital starts the next message. "3.5 cm" is no boundary, and neither
// is "U.S.A.": a seam needs a lower-case letter before the punctuation.
const BOUNDARY = /[.!?…]+["'”’»)\]]*(?:\s+|(?=[¿¡]?\p{Lu}))|\n+/gu;
const LOWER = /\p{Ll}/u;

// Sentences that talk ABOUT the conversation rather than in it. A patient
// never calls themselves "the patient", nor speaks of their role or of how
// to answer. Each pattern was taken from, or written against, a leaked
// reply; "the doctor said…" is deliberately absent (a patient recounts it).
const NARRATION = [
    /^(?:the|this) (?:patient|user|learner|student|clinician) (?:is|was|asks|asked|wants|needs|seems|has|says)\b/i,
    /\bas per (?:the |my )?(?:role|instructions|persona|system prompt|guidelines)\b/i,
    /\b(?:answer|respond|reply) (?:briefly|concisely|in character|as the patient)\b/i,
    /^we (?:need to|should|must|have to) (?:answer|respond|reply|stay|keep|say)\b/i,
    /\b(?:system prompt|stay in character|in character)\b/i,
    /^(?:he|she) (?:can|could|should|might|must|would) (?:say|answer|respond|reply)\b/i,
    /^let(?:'s| me) (?:answer|respond|reply|craft|produce)\b/i,
];

/** Sent when nothing of a reply survives: a patient asking to hear the question again. */
export const LEAK_FALLBACK_REPLIES = Object.freeze({
    en: 'Sorry, could you say that again?',
    fi: 'Anteeksi, voisitteko sanoa sen uudelleen?',
    sv: 'Förlåt, kan du säga det igen?',
    de: 'Entschuldigung, können Sie das noch einmal sagen?',
    es: 'Perdón, ¿puede repetirlo?',
    it: 'Scusi, può ripetere?',
    fr: 'Pardon, vous pouvez répéter ?',
    kk: 'Кешіріңіз, қайталап айта аласыз ба?',
});

/** Agents that speak in character as the patient's side: narration is dropped for these. */
const NARRATION_AGENTS = new Set(['patient', 'relative']);

/**
 * Which guard, if any, an agent's reply gets. The debrief discussant is a
 * tutor writing about "the patient" in markdown: it is left alone, as is a
 * request that is no agent at all (localization and other utility calls).
 * @param {string|null} agentType  the server-resolved agent type
 * @returns {{narration: boolean}|null}
 */
export function leakGuardFor(agentType) {
    if (typeof agentType !== 'string' || agentType === '' || agentType === 'discussant') return null;
    return { narration: NARRATION_AGENTS.has(agentType) };
}

/** Is this sentence narration about the conversation? */
export function isNarration(sentence) {
    const s = String(sentence ?? '').trim();
    return s !== '' && NARRATION.some((re) => re.test(s));
}

// Complete sentences of `text`, each with what ends it, and the unfinished
// rest. A seam is only taken where a lower-case letter precedes it.
function cutParts(text) {
    const parts = [];
    let start = 0;
    for (const match of text.matchAll(BOUNDARY)) {
        const sep = match[0];
        const isLine = /^\n+$/.test(sep);
        const hasSpace = /\s/.test(sep);
        const seam = !isLine && !hasSpace;
        if (seam && !LOWER.test(text[match.index - 1] ?? '')) continue;
        const end = match.index + sep.length;
        parts.push({ text: text.slice(start, end), seam, line: sep.includes('\n') });
        start = end;
    }
    return { parts, rest: text.slice(start) };
}

/**
 * The guard for a streamed reply.
 *
 *   const g = createReplyLeakGuard({ narration: true, language: 'en' });
 *   write(g.push(delta));   // for every delta ('' while a sentence is open)
 *   write(g.end());         // the last sentence, or the fallback when nothing survived
 *   g.cut                   // sentences dropped after the first message
 *   g.narrated              // narration sentences dropped
 *
 * @param {object} [options]
 * @param {boolean} [options.narration=false]  also drop narration sentences
 * @param {string} [options.language]  case language, for the fallback
 * @returns {{push: (delta: string) => string, end: () => string, readonly cut: number, readonly narrated: number}}
 */
export function createReplyLeakGuard({ narration = false, language } = {}) {
    let pending = '';
    let wrote = false;      // has any sentence been written
    let heldSpace = '';     // whitespace between the last written sentence and the next
    let dropping = false;   // inside a narration run, until the next line break
    let stopped = false;    // the first message is over: nothing more is written
    let ended = false;
    let cut = 0;
    let narrated = 0;

    const take = ({ text, seam, line }) => {
        if (stopped) {
            if (text.trim()) cut += 1;
            return '';
        }
        let out = '';
        const body = text.trimEnd();
        if (body.trim() === '') {
            heldSpace += text;
            if (line) dropping = false;
            return '';
        }
        if (narration && (dropping || isNarration(body))) {
            dropping = true;
            narrated += 1;
        } else {
            // A reply nothing was taken from comes back exactly, whitespace
            // and all; after a dropped sentence, the answer starts clean.
            out = heldSpace + body;
            if (!wrote && cut + narrated > 0) out = out.trimStart();
            wrote = true;
        }
        heldSpace = text.slice(body.length);
        if (line) dropping = false;
        if (seam) {
            // A message boundary. Once something has been said, the reply
            // is over; when everything so far was narration, the next
            // message may still hold the answer.
            dropping = false;
            if (wrote) stopped = true;
        }
        return out;
    };

    return {
        push(delta) {
            if (ended || typeof delta !== 'string' || delta === '') return '';
            pending += delta;
            const { parts, rest } = cutParts(pending);
            pending = rest;
            return parts.map(take).join('');
        },
        end() {
            if (ended) return '';
            ended = true;
            const last = pending ? take({ text: pending, seam: false, line: false }) : '';
            pending = '';
            const dropped = cut + narrated > 0;
            if (!wrote && dropped) {
                return LEAK_FALLBACK_REPLIES[language] || LEAK_FALLBACK_REPLIES.en;
            }
            return dropped ? last : last + heldSpace;
        },
        get cut() { return cut; },
        get narrated() { return narrated; },
    };
}

/**
 * The same, for a whole reply.
 * @param {string} text
 * @param {object} [options]  as createReplyLeakGuard
 * @returns {{text: string, cut: number, narrated: number}}
 */
export function guardReplyLeak(text, options = {}) {
    if (typeof text !== 'string' || text.trim() === '') return { text: typeof text === 'string' ? text : '', cut: 0, narrated: 0 };
    const guard = createReplyLeakGuard(options);
    const out = guard.push(text) + guard.end();
    if (guard.cut === 0 && guard.narrated === 0) return { text, cut: 0, narrated: 0 };
    return { text: out, cut: guard.cut, narrated: guard.narrated };
}
