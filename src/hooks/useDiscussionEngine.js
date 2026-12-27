import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { LLMService } from '../services/llmService';
import { VoiceService } from '../services/voiceService';
import { apiPost } from '../services/apiClient';
import { resolveVoice } from '../utils/voiceResolver';
import { createSpeechChunker } from '../utils/sentenceSplit';
import EventLogger, { COMPONENTS } from '../services/eventLogger';

// Discussant voice — same shared resolver as the patient chat (Voice 2.0:
// identical tiers, identical visibility). The discussant's own voice plays
// on its own engine; when it can't, the language-matched platform default
// substitutes with truth metadata the caller must surface.
function resolveDiscussantVoice(discussant, voiceSettings, language) {
    if (!voiceSettings) return null;
    const r = resolveVoice({
        voice: discussant?.voice,
        voiceSettings,
        language
    });
    if (!r.file) return { voice: null, tier: r.tier, requestedFile: r.requestedFile, provider: r.provider };
    return {
        voice: r.file,
        provider: r.provider,
        rate: r.rate ?? 1.0,
        pitch: r.pitch,
        substituted: r.substituted,
        requestedFile: r.requestedFile,
        substitutionReason: r.substitutionReason
    };
}

const STORAGE_KEY = (sid) => `rohy_discussion_history_${sid}`;

async function logTurn(sessionId, role, content) {
    try {
        await apiPost(`/sessions/${sessionId}/agents/discussant/conversation`, { role, content });
    } catch (err) {
        console.warn('[useDiscussionEngine] failed to log turn:', err.message);
    }
}

// Voice-first discussion pipeline. Owns:
//   - message history (persisted to localStorage per session)
//   - LLM streaming with case-aware system prompt
//   - per-sentence TTS playback during the stream
//   - viseme + speaking state for the avatar
//   - lifecycle cleanup so leaving mid-stream cancels everything
//
// onVoiceProblem({ reason: 'unplayable' | 'not_configured' | 'failed', … }) is
// called when a reply will not be heard, so the screen can say so. At most once
// per discussant: the text is still there, and the cause does not change
// between turns.
export function useDiscussionEngine({ sessionId, activeCase, discussant, voiceMode, voiceSettings, onVoiceProblem }) {
    // Session dialogue language — threaded into every discussant LLM call so
    // the server appends the output-language directive (same contract as the
    // patient chat). Without it a non-English learner gets an English
    // discussant behind a localized UI.
    const { caseLanguage } = useLanguage();
    const [messages, setMessages] = useState([]);
    const [busy, setBusy] = useState(false);
    // Last failed turn, exposed so the debrief surface can show that the
    // tutor did NOT answer. Cleared at the start of every send.
    const [error, setError] = useState(null);
    const [speaking, setSpeaking] = useState(false);
    const [visemes, setVisemes] = useState({ viseme_sil: 1 });
    // `hydrated` gates the save effect so the empty initial render doesn't
    // overwrite a localStorage entry before the hydration effect has had a
    // chance to read it. Pre-fix the lazy-init pattern ran once at mount
    // with whatever sessionId was at that instant and never refreshed when
    // sessionId arrived later — so a fresh debrief that should have been
    // empty silently inherited messages from the previously-mounted session.
    const [hydrated, setHydrated] = useState(false);

    const abortRef = useRef(null);
    const speechRef = useRef(null);
    const voiceProblemForRef = useRef(null);
    const reportVoiceProblem = (problem) => {
        const who = discussant?.id ?? 'discussant';
        if (voiceProblemForRef.current === who) return;
        voiceProblemForRef.current = who;
        onVoiceProblem?.(problem);
    };

    useEffect(() => {
        setHydrated(false);
        if (!sessionId) {
            setMessages([]);
            setHydrated(true);
            return;
        }
        try {
            const saved = localStorage.getItem(STORAGE_KEY(sessionId));
            setMessages(saved ? JSON.parse(saved) : []);
        } catch {
            setMessages([]);
        }
        setHydrated(true);
    }, [sessionId]);

    useEffect(() => {
        if (!sessionId || !hydrated) return;
        // Failed turns are NOT transcript. Persisting them replayed
        // "Error: 500 …" as tutor speech on every restore of the debrief.
        const durable = messages.filter(m => !m.error);
        try { localStorage.setItem(STORAGE_KEY(sessionId), JSON.stringify(durable)); } catch { /* quota */ }
    }, [messages, sessionId, hydrated]);

    useEffect(() => () => {
        abortRef.current?.abort();
        speechRef.current?.cancel?.();
        VoiceService.cancelSpeech();
    }, []);

    // `silentUser`: when true, the user prompt is sent to the LLM (so it has
    // something to respond to) but is NOT added to the visible transcript.
    // Used by `startConversation` so the discussant *opens* the dialogue
    // instead of replying — the learner sees only the discussant's greeting.
    //
    // `opening`: this turn opens the debrief. The server then appends its
    // opening directive to the system prompt — in the system role, not the
    // user role, where smaller voice-mode models tend to paraphrase it back
    // instead of executing it.
    //
    // `onReplyDone` (the voice conversation's hands-free reopen) is called
    // exactly once when the reply is over: after its audio has finished, or
    // at once when nothing was sent or nothing is spoken.
    const sendMessage = useCallback(async (text, { silentUser = false, opening = false, onReplyDone } = {}) => {
        let replyDone = false;
        const settle = () => {
            if (replyDone) return;
            replyDone = true;
            try { onReplyDone?.(); } catch (err) { console.warn('[useDiscussionEngine] onReplyDone threw:', err); }
        };
        const trimmed = text?.trim();
        if (!trimmed || busy || !sessionId || !discussant) {
            settle();
            return;
        }

        // Cross-case guard: refuse to send unless the discussant was
        // resolved for exactly the case currently in focus. Strict equality
        // — a missing `_caseId` stamp also fails the check, because any
        // discussant reaching this hook from the canonical path
        // (fetchDiscussantForCase → normalizeAgent) carries a stamp. A
        // stampless discussant means an unknown producer constructed it,
        // and we'd rather refuse the send than emit a prompt we can't
        // attribute to a case.
        if (activeCase?.id && discussant._caseId !== activeCase.id) {
            console.warn('[useDiscussionEngine] discussant._caseId does not match activeCase.id — skipping send to avoid cross-case role bleed', {
                discussantCaseId: discussant._caseId,
                activeCaseId: activeCase.id,
            });
            settle();
            return;
        }

        // Tag the placeholder with a stable id and locate it that way during
        // streaming. Index-based addressing is unsafe under React 19 concurrent
        // rendering — the messages array can mutate between render passes.
        const pendingId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        setError(null);
        const userMsg = { role: 'user', content: trimmed };
        const placeholder = { role: 'assistant', content: '', _pendingId: pendingId };
        setMessages(prev => silentUser ? [...prev, placeholder] : [...prev, userMsg, placeholder]);
        setBusy(true);
        if (!silentUser) {
            logTurn(sessionId, 'user', trimmed);
            // Debrief turns log as `debrief` (→ reflecting), keeping post-case
            // discussion distinct from bedside patient chat (→ communicating).
            EventLogger.debriefMessageSent(trimmed, COMPONENTS.DISCUSSION_SCREEN, { objectId: String(discussant?.id ?? 'discussant'), objectName: discussant?.name ?? 'Discussant' });
        }

        const controller = new AbortController();
        abortRef.current = controller;

        // The discussant's prompt — persona, dos/donts, the case context for its
        // knowledge scope, the opening directive — is built by the SERVER from
        // the session's case (server/shared/discussantPrompt.js). This hook
        // names the persona and says whether this is the opening turn
        // (Phase 2, 2026-10-04).

        let speech = null;
        if (voiceMode) {
            const resolved = resolveDiscussantVoice(discussant, voiceSettings, caseLanguage);
            if (resolved?.substituted) {
                // Truth clause: a substituted discussant voice is announced,
                // same as patient chat (one console line here — the room has
                // no toast surface; the wire headers + DiagnosticBar carry
                // the visible half).
                console.warn('[useDiscussionEngine] voice substitution', {
                    requested: resolved.requestedFile,
                    playing: resolved.voice,
                    reason: resolved.substitutionReason
                });
            }
            if (resolved?.voice) {
                speech = VoiceService.beginSpeechSession({
                    voice: resolved.voice,
                    rate: resolved.rate,
                    pitch: resolved.pitch,
                    provider: resolved.provider,
                    language: caseLanguage,
                    onStart: () => setSpeaking(true),
                    onVisemes: setVisemes,
                    onEnd: () => {
                        setSpeaking(false);
                        setVisemes({ viseme_sil: 1 });
                        settle();
                    },
                    onError: (err) => {
                        console.error('[useDiscussionEngine] TTS error:', err);
                        reportVoiceProblem({ reason: 'failed', message: err?.message || null });
                    },
                });
                speechRef.current = speech;
            } else {
                console.warn('[useDiscussionEngine] no TTS voice could be resolved — discussant will be text-only');
                // resolved === null: voice settings have not loaded, which is
                // not a fault to announce.
                if (resolved) {
                    reportVoiceProblem(resolved.tier === 'invalid'
                        ? { reason: 'unplayable', voice: resolved.requestedFile, provider: resolved.provider }
                        : { reason: 'not_configured' });
                }
            }
        }

        let acc = '';
        // Same detector as patient chat: every finished sentence per delta,
        // and a first chunk that may end at a clause break.
        const speechChunker = createSpeechChunker();
        try {
            const responseText = await LLMService.streamMessage(
                sessionId,
                [...messages, userMsg],
                null,
                voiceMode ? 'voice' : 'discussion',
                {
                    signal: controller.signal,
                    silent: silentUser,
                    persona: 'discussant',
                    discussionOpening: opening,
                    caseLanguage,
                    // The discussant's transcript is agent_conversations (the
                    // learner's turns via logTurn(), the tutor's stored by the
                    // proxy). It must NOT also write to the
                    // patient `interactions` thread, or the debrief bleeds
                    // into the patient chat on restore (Bug 8).
                    persistInteractions: false,
                    onDelta: (delta) => {
                        acc += delta;
                        setMessages(prev => prev.map(m =>
                            m._pendingId === pendingId
                                ? { ...m, content: acc }
                                : m
                        ));
                        if (!speech) return;
                        for (const sentence of speechChunker.push(delta)) speech.enqueue?.(sentence);
                    },
                }
            );
            const finalText = acc || responseText || '(no response)';
            setMessages(prev => prev.map(m =>
                m._pendingId === pendingId
                    ? { role: 'assistant', content: finalText }
                    : m
            ));
            const speechTail = speechChunker.flush();
            if (speech && speechTail) speech.enqueue?.(speechTail);
            // Drain the audio queue and fire onEnd → setSpeaking(false). The
            // session handle exposes flush/cancel/enqueue (NOT end) — calling
            // .end?.() silently no-ops because of the optional chaining, which
            // left `speaking` stuck true forever and the mic suppressed, so
            // the learner could never reply.
            speech?.flush?.();
            // Reached ONLY on a resolved stream. LLMService rejects on any
            // failure (LLMError) — it used to RESOLVE with the string
            // "Error: <detail>", which sailed straight through this success
            // path and was written into `agent_conversations` as a genuine
            // tutor turn: invisible to the learner, replayed on restore, and
            // counted by the analytics (2026-08-30 UI review, #6).
            // The tutor's reply itself is stored by the proxy as it answers
            // (POST /proxy/llm records the discussant's turn): posting it from
            // here was refused 403 reply_not_attested since rc.89, so every
            // tutor turn was silently missing from the server's transcript
            // (2026-11-01). Only the learner's own turns are logged from here.
            EventLogger.debriefMessageReceived(finalText, COMPONENTS.DISCUSSION_SCREEN, { objectId: String(discussant?.id ?? 'discussant'), objectName: discussant?.name ?? 'Discussant' });
        } catch (err) {
            // LLM stream failed mid-utterance — cancel any in-flight TTS
            // so we don't leave speaking=true forever on an abort path.
            try { speech?.cancel?.(); } catch { /* noop */ }
            setSpeaking(false);
            setVisemes({ viseme_sil: 1 });
            if (err.name !== 'AbortError') {
                console.error('[useDiscussionEngine] discussant turn failed:', err);
                // Surface it, and persist NOTHING: no logTurn, no
                // debriefMessageReceived, no localStorage transcript entry
                // (the save effect drops `error` messages).
                setError({ message: err.message, status: err.status ?? null });
                setMessages(prev => prev.map(m =>
                    m._pendingId === pendingId
                        ? { role: 'assistant', content: `Error: ${err.message}`, error: true }
                        : m
                ));
            }
        } finally {
            setBusy(false);
            abortRef.current = null;
            speechRef.current = null;
            // No voice: the reply is over once its text is in. (A voiced one
            // settles from the speech session's onEnd, which flush() and
            // cancel() both guarantee.)
            if (!speech) settle();
        }
    }, [sessionId, activeCase, discussant, voiceMode, voiceSettings, busy, messages, caseLanguage]);

    const startConversation = useCallback(() => {
        // Opening turn: the instruction "your first reply opens the debrief"
        // goes in the system prompt (where the model reads it as direction)
        // and a bracketed system-style sentinel goes in the user role (so
        // the messages array is well-formed for every provider). Pre-fix
        // the user content was the bare literal "Hello." which smaller
        // voice-mode models read as a learner greeting and mirrored back
        // as if THEY were the learner. The bracketed "[System ...]" form
        // is unambiguous: the model parses it as instruction, not chat.
        // The opening directive itself is server-side (DISCUSSANT_OPENING_DIRECTIVE).
        return sendMessage('[System: open the case debrief now.]', { silentUser: true, opening: true });
    }, [sendMessage]);

    return { messages, busy, speaking, visemes, error, sendMessage, startConversation };
}
