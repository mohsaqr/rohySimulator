// Phase-4 unit tests for useDiscussionEngine.
//
// The hook drives the post-case debrief. It owns:
//   - LLM streaming (LLMService.streamMessage)
//   - per-sentence TTS via VoiceService.beginSpeechSession / session.enqueue
//   - voice resolution via voiceResolver.resolveVoice
//   - lifecycle cleanup (unmount aborts the LLM stream + cancels TTS)
//   - persisted message history
//
// All collaborators are mocked via vi.mock so this is a pure orchestration
// test of the hook itself — no real fetch, no real audio, no real LLM.
//
// CONTRACT comments below mark places where the brief asked for surface that
// the hook does NOT actually expose — the comments are the regression anchor
// so a future change either keeps the lacuna or, if it adds the surface,
// updates the test.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

// --- Mocks -------------------------------------------------------------

vi.mock('../services/llmService', () => ({
    LLMService: {
        streamMessage: vi.fn(),
    },
}));

vi.mock('../services/voiceService', () => {
    // beginSpeechSession returns a session handle. We construct it per test
    // call so each test can introspect the exact handle the hook wired to.
    const sessions = [];
    const beginSpeechSession = vi.fn((opts) => {
        const handle = {
            opts,
            enqueue: vi.fn(),
            flush: vi.fn(),
            cancel: vi.fn(),
        };
        sessions.push(handle);
        return handle;
    });
    return {
        VoiceService: {
            beginSpeechSession,
            cancelSpeech: vi.fn(),
            // Expose the handle log so tests can introspect.
            __sessions: sessions,
        },
    };
});

vi.mock('../services/discussionService', () => ({
    // CONTRACT: useDiscussionEngine does NOT call fetchDiscussantForCase
    // itself — the discussant is passed in as a prop by the caller (the
    // discussion screen). The case context is built server-side now.
    fetchDiscussantForCase: vi.fn(),
}));

vi.mock('../utils/voiceResolver', () => ({
    resolveVoice: vi.fn(() => ({
        file: 'en-US-Female-A',
        provider: 'google',
        rate: 1.0,
        pitch: 0,
        tier: 'override',
    })),
}));

vi.mock('../utils/personaBlocks', () => ({
    buildPersonaBlocks: vi.fn(() => '\n[PERSONA]'),
}));

vi.mock('../services/eventLogger', async (importOriginal) => ({ ...(await importOriginal()),
    default: {
        // The debrief engine logs turns via the debrief-specific verbs
        // (object_type=DEBRIEF → reflecting), not the bedside chat ones.
        debriefMessageSent: vi.fn(),
        debriefMessageReceived: vi.fn(),
    },
    COMPONENTS: { DISCUSSION_SCREEN: 'discussion_screen' },
}));

vi.mock('../config/api', () => ({
    apiUrl: (p) => `/api${p}`,
}));

// --- Imports under test (after mocks) ----------------------------------

import { useDiscussionEngine } from './useDiscussionEngine';
import { LLMService } from '../services/llmService';
import { VoiceService } from '../services/voiceService';
import { resolveVoice } from '../utils/voiceResolver';
import EventLogger from '../services/eventLogger';

// --- Fixtures ----------------------------------------------------------

function makeProps(overrides = {}) {
    return {
        sessionId: 'session-1',
        activeCase: { id: 'case-1', title: 'Chest pain' },
        discussant: {
            systemPrompt: 'You are a clinical educator.',
            voice: { gender: 'male' },
            rawConfig: { dos: ['Be kind'], donts: ['No insults'] },
            contextFilter: null,
            // Stamp matches activeCase.id — the canonical happy-path shape
            // that fetchDiscussantForCase → normalizeAgent produces. The
            // cross-case-guard test below overrides this to demonstrate
            // the refusal path.
            _caseId: 'case-1',
        },
        voiceMode: true,
        voiceSettings: { provider: 'google' },
        platformAvatars: { default_voice_google_male: 'en-US-Male-Default' },
        ...overrides,
    };
}

// fetch is called by logTurn — stub it so we don't get unhandled rejections.
// Vitest's project-level clearMocks/restoreMocks wipes implementations between
// tests, so we re-install the factory shape here in beforeEach.
beforeEach(() => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    VoiceService.__sessions.length = 0;
    VoiceService.beginSpeechSession.mockImplementation((opts) => {
        const handle = {
            opts,
            enqueue: vi.fn(),
            flush: vi.fn(),
            cancel: vi.fn(),
        };
        VoiceService.__sessions.push(handle);
        return handle;
    });
    resolveVoice.mockImplementation(() => ({
        file: 'en-US-Female-A',
        provider: 'google',
        rate: 1.0,
        pitch: 0,
        tier: 'override',
    }));
});

afterEach(() => {
    vi.useRealTimers();
});

// --- Tests -------------------------------------------------------------

describe('useDiscussionEngine — initial state', () => {
    it('returns the documented public surface', () => {
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));

        // CONTRACT: the hook exposes { messages, busy, speaking, visemes,
        // error, sendMessage, startConversation }. There is NO `isRunning`
        // or `currentSpeaker` on the public API — `busy` and `speaking`
        // together cover the running-state semantics. `error` was added
        // 2026-08-30 so a failed tutor turn has somewhere to be seen
        // instead of being written into the transcript as speech.
        expect(Object.keys(result.current).sort()).toEqual(
            ['busy', 'error', 'messages', 'sendMessage', 'speaking', 'startConversation', 'visemes'].sort()
        );
        expect(typeof result.current.sendMessage).toBe('function');
        expect(typeof result.current.startConversation).toBe('function');
    });

    it('starts with empty messages, busy=false, speaking=false, silent visemes', () => {
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        expect(result.current.messages).toEqual([]);
        expect(result.current.busy).toBe(false);
        expect(result.current.speaking).toBe(false);
        expect(result.current.visemes).toEqual({ viseme_sil: 1 });
    });

    it('hydrates messages from localStorage for the given sessionId', async () => {
        // CONTRACT (post-2026-05-14 enterprise-fix): hydration moved from a
        // lazy useState initializer (fires once at mount) to an effect that
        // re-runs on sessionId change. The lazy init was unreliable when
        // sessionId arrived in a later render than mount, and the save
        // effect would then clobber the new sessionId's localStorage key
        // with the initial-empty messages.
        const stored = [{ role: 'user', content: 'hi' }];
        window.localStorage.setItem('rohy_discussion_history_session-1', JSON.stringify(stored));
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await waitFor(() => expect(result.current.messages).toEqual(stored));
    });

    it('rehydrates from localStorage when sessionId changes (no cross-session bleed)', async () => {
        window.localStorage.setItem('rohy_discussion_history_session-A', JSON.stringify([{ role: 'user', content: 'A-msg' }]));
        window.localStorage.setItem('rohy_discussion_history_session-B', JSON.stringify([{ role: 'user', content: 'B-msg' }]));
        const { result, rerender } = renderHook(
            (props) => useDiscussionEngine(props),
            { initialProps: makeProps({ sessionId: 'session-A' }) }
        );
        await waitFor(() => expect(result.current.messages).toEqual([{ role: 'user', content: 'A-msg' }]));

        rerender(makeProps({ sessionId: 'session-B' }));
        await waitFor(() => expect(result.current.messages).toEqual([{ role: 'user', content: 'B-msg' }]));
    });
});

describe('useDiscussionEngine — voice resolution at session start', () => {
    it('passes resolved voice (file, provider, rate, pitch, gender) to beginSpeechSession', async () => {
        resolveVoice.mockReturnValue({
            file: 'en-GB-Wavenet-D',
            provider: 'google',
            rate: 1.1,
            pitch: 2,
            tier: 'platform-default',
        });
        LLMService.streamMessage.mockImplementation(async () => 'hello there.');

        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('hi'); });

        // CONTRACT (post-2026-05-12): voice resolution is done inline via
        // resolveVoice with the discussant.voice + voiceSettings. No slot/
        // gender/platformAvatars args — the resolver dropped all of those.
        expect(resolveVoice).toHaveBeenCalledWith(expect.objectContaining({
            voice: { gender: 'male' },
            voiceSettings: { provider: 'google' },
        }));

        expect(VoiceService.beginSpeechSession).toHaveBeenCalledTimes(1);
        const opts = VoiceService.beginSpeechSession.mock.calls[0][0];
        expect(opts).toMatchObject({
            voice: 'en-GB-Wavenet-D',
            provider: 'google',
            rate: 1.1,
            pitch: 2,
        });
        // gender used to be passed for piper's slot lookup. It's gone now.
        expect(opts.gender).toBeUndefined();
    });

    it('skips TTS when voiceMode is false', async () => {
        LLMService.streamMessage.mockImplementation(async () => 'hello.');
        const { result } = renderHook(() => useDiscussionEngine(makeProps({ voiceMode: false })));
        await act(async () => { await result.current.sendMessage('hi'); });
        expect(VoiceService.beginSpeechSession).not.toHaveBeenCalled();
    });

    it('skips TTS when resolveVoice returns no file (text-only fallback)', async () => {
        resolveVoice.mockReturnValue({ file: null, provider: 'google', rate: 1, pitch: 0 });
        LLMService.streamMessage.mockImplementation(async () => 'hello.');
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('hi'); });
        expect(VoiceService.beginSpeechSession).not.toHaveBeenCalled();
        // Stream still completes and updates messages.
        expect(result.current.messages.at(-1).content).toBe('hello.');
    });
});

describe('useDiscussionEngine — sentence streaming → enqueue', () => {
    it('enqueues each completed sentence to the speech session as deltas arrive', async () => {
        // The hook uses the shared splitter (src/utils/sentenceSplit.js,
        // createSpeechChunker) — the inline one-sentence-per-delta regex it
        // had before is gone.
        let capturedOnDelta;
        LLMService.streamMessage.mockImplementation(async (_sid, _msgs, _sys, _mode, { onDelta }) => {
            capturedOnDelta = onDelta;
            onDelta('Hello there. ');
            onDelta('How are you? ');
            onDelta('I am well!');
            return 'Hello there. How are you? I am well!';
        });

        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('hi'); });

        const session = VoiceService.__sessions[0];
        // First two sentences are full ("X.\s") and get enqueued during the
        // stream. The third has no trailing whitespace so it's drained on
        // flush via the buffer remainder enqueue.
        const enqueued = session.enqueue.mock.calls.map((c) => c[0]);
        expect(enqueued).toEqual(['Hello there.', 'How are you?', 'I am well!']);
        expect(capturedOnDelta).toBeTypeOf('function');
    });

    it('enqueues every sentence a single delta completes, not just the first', async () => {
        // Regression lock: the old inline regex took one sentence per delta,
        // so a delta carrying two finished sentences left the second unspoken
        // until the next token arrived.
        LLMService.streamMessage.mockImplementation(async (_s, _m, _sp, _mo, { onDelta }) => {
            onDelta('Yes. Right. Maybe');
            return 'Yes. Right. Maybe';
        });
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('hi'); });
        const enqueued = VoiceService.__sessions[0].enqueue.mock.calls.map((c) => c[0]);
        expect(enqueued).toEqual(['Yes.', 'Right.', 'Maybe']);
    });

    it('ends the first spoken chunk at a clause break once it has enough words', async () => {
        LLMService.streamMessage.mockImplementation(async (_s, _m, _sp, _mo, { onDelta }) => {
            onDelta('Well, let us think about the ECG first, ');
            onDelta('and then, briefly, the troponin. ');
            return 'Well, let us think about the ECG first, and then, briefly, the troponin.';
        });
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('hi'); });
        const enqueued = VoiceService.__sessions[0].enqueue.mock.calls.map((c) => c[0]);
        expect(enqueued).toEqual(['Well, let us think about the ECG first,', 'and then, briefly, the troponin.']);
    });

    it('flushes the speech session at end-of-stream', async () => {
        LLMService.streamMessage.mockImplementation(async (_s, _m, _sp, _mo, { onDelta }) => {
            onDelta('Done. ');
            return 'Done.';
        });
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('hi'); });
        const session = VoiceService.__sessions[0];
        expect(session.flush).toHaveBeenCalledTimes(1);
    });
});

describe('useDiscussionEngine — message state & silentUser', () => {
    it('appends both user and assistant messages on a normal send', async () => {
        LLMService.streamMessage.mockImplementation(async (_s, _m, _sp, _mo, { onDelta }) => {
            onDelta('hi back.');
            return 'hi back.';
        });
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('hello'); });

        expect(result.current.messages).toHaveLength(2);
        expect(result.current.messages[0]).toEqual({ role: 'user', content: 'hello' });
        expect(result.current.messages[1].role).toBe('assistant');
        expect(result.current.messages[1].content).toBe('hi back.');
    });

    it('silentUser=true hides the user turn but still triggers an assistant response', async () => {
        // CONTRACT: silentUser is a per-send flag on sendMessage's options
        // bag — it is NOT a hook-level prop. The discussant still speaks
        // (TTS still fires, beginSpeechSession is still called when
        // voiceMode is on). There is no separate STT wire-up in this hook
        // at all — STT belongs to the chat screen, not the engine — so
        // "no user-side STT is wired" is trivially true.
        LLMService.streamMessage.mockImplementation(async (_s, _m, _sp, _mo, { onDelta }) => {
            onDelta('Welcome! ');
            return 'Welcome!';
        });
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => {
            await result.current.sendMessage('kick off', { silentUser: true });
        });

        // Only the assistant turn is in the visible transcript.
        expect(result.current.messages).toHaveLength(1);
        expect(result.current.messages[0].role).toBe('assistant');
        // acc accumulates the raw deltas verbatim, so trailing whitespace
        // from the delta is preserved on the final message.
        expect(result.current.messages[0].content).toBe('Welcome! ');
        // TTS still fired — discussant speaks.
        expect(VoiceService.beginSpeechSession).toHaveBeenCalledTimes(1);
    });

    it('startConversation puts the opening directive in the system prompt with a bracketed system-style user sentinel', async () => {
        // CONTRACT (post-2026-05-14 enterprise-fix): the kickoff directive
        // lives in the SYSTEM prompt (so smaller models don't paraphrase
        // it back). The user-role content is a BRACKETED system-style
        // sentinel ("[System: ...]"), NOT a bare greeting. The previous
        // sentinel "Hello." was misread by small voice-mode models as a
        // learner greeting, prompting them to greet back as if they were
        // the learner — that's the cross-case role-bleed bug.
        let capturedMessages;
        let capturedSystemPrompt;
        let capturedOpts;
        LLMService.streamMessage.mockImplementation(async (_s, msgs, sp, _mo, opts) => {
            capturedMessages = msgs;
            capturedSystemPrompt = sp;
            capturedOpts = opts;
            opts.onDelta('Hi, welcome to the debrief.');
            return 'Hi, welcome to the debrief.';
        });
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.startConversation(); });

        // No client-built prompt: the server builds the discussant prompt and
        // appends its opening directive in the SYSTEM role when told this is
        // the opening turn (Phase 2, 2026-10-04).
        expect(capturedSystemPrompt).toBe(null);
        expect(capturedOpts.persona).toBe('discussant');
        expect(capturedOpts.discussionOpening).toBe(true);
        // The user turn is a bracketed system-style sentinel — unambiguous
        // for small models: parsed as instruction, not as a greeting.
        expect(capturedMessages.at(-1).role).toBe('user');
        expect(capturedMessages.at(-1).content).toBe('[System: open the case debrief now.]');
        expect(capturedMessages.at(-1).content).not.toMatch(/^Hello\.?$/i);
        // `silent: true` is passed through so the sentinel is not written to
        // /interactions as a learner utterance.
        expect(capturedOpts.silent).toBe(true);
        // The visible transcript only shows the assistant reply.
        expect(result.current.messages).toHaveLength(1);
        expect(result.current.messages[0].role).toBe('assistant');
    });

    it('refuses to send when discussant._caseId does not match activeCase.id (cross-case guard)', async () => {
        // CONTRACT (post-2026-05-14 enterprise-fix): the discussant carries
        // a `_caseId` stamp set by discussionService when it was resolved.
        // If activeCase has moved on but the discussant hasn't been refetched
        // yet, sending would mix case B's context with case A's discussant
        // prompt. The hook refuses the send instead.
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        try {
            const props = makeProps({
                activeCase: { id: 'case-NEW' },
                discussant: {
                    systemPrompt: 'You are a clinical educator.',
                    voice: { gender: 'male' },
                    rawConfig: {},
                    contextFilter: null,
                    _caseId: 'case-OLD',
                },
            });
            const { result } = renderHook(() => useDiscussionEngine(props));
            await act(async () => { await result.current.sendMessage('anything'); });

            // Positive assertions: no LLM call, no TTS session, no messages
            // landed, and the guard warned.
            expect(LLMService.streamMessage).not.toHaveBeenCalled();
            expect(VoiceService.beginSpeechSession).not.toHaveBeenCalled();
            expect(result.current.messages).toEqual([]);
            expect(result.current.busy).toBe(false);
            expect(warnSpy).toHaveBeenCalledWith(
                expect.stringContaining('cross-case role bleed'),
                expect.objectContaining({ discussantCaseId: 'case-OLD', activeCaseId: 'case-NEW' }),
            );
        } finally {
            warnSpy.mockRestore();
        }
    });

    // Regression lock: the discussant's prompt — case context included — was assembled in the browser from its copy of the whole case. The hook now names the persona; the server resolves the discussant and builds its prompt (Phase 2, 2026-10-04)
    it('names the discussant persona and sends no prompt or template id of its own', async () => {
        let captured;
        LLMService.streamMessage.mockImplementation(async (_s, _m, sp, _mo, opts) => {
            captured = { sp, opts };
            opts.onDelta('ok.');
            return 'ok.';
        });
        const props = makeProps({
            discussant: {
                systemPrompt: 'You are a clinical educator.', voice: { gender: 'male' }, rawConfig: {},
                contextFilter: null, _caseId: 'case-1', templateId: 'tpl-discussant-7',
            },
        });
        const { result } = renderHook(() => useDiscussionEngine(props));
        await act(async () => { await result.current.sendMessage('hi'); });
        expect(captured.sp).toBe(null);
        expect(captured.opts.persona).toBe('discussant');
        expect(captured.opts.discussionOpening).toBe(false);
        expect(captured.opts).not.toHaveProperty('agentTemplateId');
    });

    it('refuses to send when discussant has no _caseId stamp (strict guard, no implicit pass)', async () => {
        // CONTRACT: the guard is strict-equal. A stampless discussant means
        // an unknown producer constructed it (not the canonical
        // fetchDiscussantForCase → normalizeAgent path), so the send is
        // refused. Without strict equality a future code path that forgets
        // to stamp would silently bypass the cross-case protection.
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        try {
            const props = makeProps({
                activeCase: { id: 'case-NEW' },
                discussant: {
                    systemPrompt: 'You are a clinical educator.',
                    voice: { gender: 'male' },
                    rawConfig: {},
                    contextFilter: null,
                    // no _caseId stamp
                },
            });
            const { result } = renderHook(() => useDiscussionEngine(props));
            await act(async () => { await result.current.sendMessage('anything'); });
            expect(LLMService.streamMessage).not.toHaveBeenCalled();
            expect(result.current.messages).toEqual([]);
        } finally {
            warnSpy.mockRestore();
        }
    });
});

describe('useDiscussionEngine — busy / speaking lifecycle', () => {
    it('toggles busy=true during the LLM call and false after', async () => {
        let resolveStream;
        LLMService.streamMessage.mockImplementation(() => new Promise((res) => { resolveStream = () => res('done.'); }));
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));

        let pending;
        act(() => { pending = result.current.sendMessage('hi'); });
        await waitFor(() => expect(result.current.busy).toBe(true));

        await act(async () => { resolveStream(); await pending; });
        expect(result.current.busy).toBe(false);
    });

    it('drives speaking + visemes via VoiceService callbacks', async () => {
        LLMService.streamMessage.mockImplementation(async (_s, _m, _sp, _mo, { onDelta }) => {
            onDelta('hi.');
            return 'hi.';
        });
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('hi'); });

        const session = VoiceService.__sessions[0];
        // Fire the wired callbacks — these are the contract between the
        // hook and the voice service.
        act(() => { session.opts.onStart(); });
        expect(result.current.speaking).toBe(true);

        act(() => { session.opts.onVisemes({ viseme_PP: 0.8 }); });
        expect(result.current.visemes).toEqual({ viseme_PP: 0.8 });

        act(() => { session.opts.onEnd(); });
        expect(result.current.speaking).toBe(false);
        expect(result.current.visemes).toEqual({ viseme_sil: 1 });
    });
});

describe('useDiscussionEngine — cancel / cleanup', () => {
    it('unmount cancels the speech session and aborts the LLM stream', async () => {
        let receivedSignal;
        let resolveStream;
        LLMService.streamMessage.mockImplementation((_s, _m, _sp, _mo, { signal }) => {
            receivedSignal = signal;
            return new Promise((res) => { resolveStream = res; });
        });

        const { result, unmount } = renderHook(() => useDiscussionEngine(makeProps()));
        act(() => { result.current.sendMessage('hi'); });
        await waitFor(() => expect(VoiceService.beginSpeechSession).toHaveBeenCalled());

        const session = VoiceService.__sessions[0];

        unmount();

        // The hook's unmount effect aborts the in-flight LLM controller and
        // calls VoiceService.cancelSpeech (the global teardown). It also
        // calls the active session's .cancel().
        expect(receivedSignal.aborted).toBe(true);
        expect(VoiceService.cancelSpeech).toHaveBeenCalled();
        expect(session.cancel).toHaveBeenCalled();

        // Resolve the dangling promise so we don't leak.
        await act(async () => { resolveStream(''); });
    });

    it('CONTRACT: the hook does NOT expose a cancel() action — cancellation is via unmount only', () => {
        // CONTRACT: the brief asks for a cancel() API. The current hook
        // does NOT expose one. Cancellation happens implicitly when the
        // host component unmounts (see the cleanup useEffect). If a
        // future refactor adds an explicit cancel handle, replace this
        // test with one that calls it.
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        expect(result.current).not.toHaveProperty('cancel');
        expect(result.current).not.toHaveProperty('stop');
        expect(result.current).not.toHaveProperty('abort');
    });
});

describe('useDiscussionEngine — error handling', () => {
    it('surfaces non-abort LLM errors as an assistant message marked error=true', async () => {
        // CONTRACT: there is NO top-level `error` state. Errors are rendered
        // as a special assistant message with `error: true` on the object.
        // Callers introspect the messages array to detect failure. If a
        // future refactor adds `result.current.error`, this test should
        // grow an assertion for it; for now we lock the actual surface.
        LLMService.streamMessage.mockImplementation(async () => {
            const e = new Error('boom');
            e.name = 'TypeError';
            throw e;
        });
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('hi'); });

        const last = result.current.messages.at(-1);
        expect(last.role).toBe('assistant');
        expect(last.error).toBe(true);
        expect(last.content).toMatch(/Error: boom/);
        // Speaking is reset to false even on failure so the mic isn't stuck.
        expect(result.current.speaking).toBe(false);
        expect(result.current.busy).toBe(false);
    });

    it('AbortError does not produce an error message bubble', async () => {
        LLMService.streamMessage.mockImplementation(async () => {
            const e = new Error('aborted');
            e.name = 'AbortError';
            throw e;
        });
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('hi'); });

        const last = result.current.messages.at(-1);
        expect(last?.error).toBeUndefined();
        // The placeholder content stays empty because no delta arrived.
        expect(last?.content).toBe('');
    });

    it('cancels the speech session if the LLM stream throws mid-stream', async () => {
        LLMService.streamMessage.mockImplementation(async () => { throw new Error('mid-stream'); });
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('hi'); });

        const session = VoiceService.__sessions[0];
        expect(session.cancel).toHaveBeenCalled();
    });
});

describe('useDiscussionEngine — guards & resume', () => {
    it('does nothing when called with empty text, no sessionId, or no discussant', async () => {
        const { result: r1 } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await r1.current.sendMessage('   '); });
        expect(LLMService.streamMessage).not.toHaveBeenCalled();

        const { result: r2 } = renderHook(() => useDiscussionEngine(makeProps({ sessionId: null })));
        await act(async () => { await r2.current.sendMessage('hi'); });
        expect(LLMService.streamMessage).not.toHaveBeenCalled();

        const { result: r3 } = renderHook(() => useDiscussionEngine(makeProps({ discussant: null })));
        await act(async () => { await r3.current.sendMessage('hi'); });
        expect(LLMService.streamMessage).not.toHaveBeenCalled();
    });

    it('resume after error: a second send reuses the hook and produces a fresh session', async () => {
        // CONTRACT: there is no explicit cancel() to recover from, but a
        // failed send must not poison the hook — the next sendMessage call
        // should open a brand new TTS session and a brand new LLM stream.
        LLMService.streamMessage.mockImplementationOnce(async () => { throw new Error('first fail'); });
        LLMService.streamMessage.mockImplementationOnce(async (_s, _m, _sp, _mo, { onDelta }) => {
            onDelta('recovered.');
            return 'recovered.';
        });

        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('first'); });
        await act(async () => { await result.current.sendMessage('second'); });

        expect(VoiceService.beginSpeechSession).toHaveBeenCalledTimes(2);
        expect(LLMService.streamMessage).toHaveBeenCalledTimes(2);
        expect(result.current.messages.at(-1).content).toBe('recovered.');
        expect(result.current.busy).toBe(false);
    });

    it('persists messages back to localStorage on every change', async () => {
        LLMService.streamMessage.mockImplementation(async (_s, _m, _sp, _mo, { onDelta }) => {
            onDelta('persisted.');
            return 'persisted.';
        });
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('hello'); });

        const stored = JSON.parse(window.localStorage.getItem('rohy_discussion_history_session-1') || '[]');
        expect(stored).toHaveLength(2);
        expect(stored[0]).toEqual({ role: 'user', content: 'hello' });
        expect(stored[1].role).toBe('assistant');
    });
});

// --- Failed-turn contract (2026-08-30 UI review, #6) --------------------

describe('useDiscussionEngine — a failed turn is not tutor speech', () => {
    /** Every logTurn() POST body, decoded. */
    const loggedTurns = () =>
        globalThis.fetch.mock.calls
            .filter(([url]) => String(url).includes('/agents/discussant/conversation'))
            .map(([, init]) => JSON.parse(init?.body || '{}'));

    // Regression lock: a rejected LLM stream is NEVER written to
    // agent_conversations. Before the fix llmService RESOLVED with the string
    // "Error: <detail>", so this path ran the SUCCESS branch and persisted the
    // failure as a genuine tutor turn — replayed on restore, counted by the
    // analytics, and invisible to the learner as an error.
    it('does not persist a turn when the LLM call rejects', async () => {
        const err = new Error('upstream exploded');
        err.name = 'LLMError';
        err.status = 500;
        LLMService.streamMessage.mockImplementation(async () => { throw err; });

        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('what did I miss?'); });

        const assistantTurns = loggedTurns().filter(t => t.role === 'assistant');
        expect(assistantTurns).toEqual([]);
        // The learner's own turn is still logged — only the tutor's non-answer
        // is withheld.
        expect(loggedTurns().filter(t => t.role === 'user')).toHaveLength(1);
        expect(EventLogger.debriefMessageReceived).not.toHaveBeenCalled();
    });

    // Regression lock: the failure is visible — an `error` on the hook plus a
    // bubble flagged error:true, so the debrief surface can render "the tutor
    // did not answer" instead of silently showing nothing.
    it('exposes the failure as an error state the UI can render', async () => {
        const err = new Error('upstream exploded');
        err.name = 'LLMError';
        err.status = 503;
        LLMService.streamMessage.mockImplementation(async () => { throw err; });

        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('hi'); });

        expect(result.current.error).toMatchObject({ message: 'upstream exploded', status: 503 });
        expect(result.current.messages.at(-1)).toMatchObject({ role: 'assistant', error: true });
        expect(result.current.busy).toBe(false);
    });

    // Regression lock: a failed turn stays out of the persisted transcript, so
    // reopening the debrief does not replay "Error: …" as something the tutor
    // said. A later successful turn clears the error state.
    it('keeps failed turns out of the localStorage transcript and clears on retry', async () => {
        LLMService.streamMessage.mockImplementationOnce(async () => { throw new Error('nope'); });
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('first'); });

        const afterFailure = JSON.parse(
            window.localStorage.getItem('rohy_discussion_history_session-1') || '[]'
        );
        expect(afterFailure.some(m => m.error)).toBe(false);
        expect(afterFailure.some(m => String(m.content).startsWith('Error:'))).toBe(false);

        LLMService.streamMessage.mockImplementationOnce(async (_s, _m, _sp, _mo, { onDelta }) => {
            onDelta('recovered.');
            return 'recovered.';
        });
        await act(async () => { await result.current.sendMessage('second'); });
        expect(result.current.error).toBeNull();
    });
});

describe('useDiscussionEngine — the tutor\'s turn is stored by the server', () => {
    const loggedTurns = () =>
        globalThis.fetch.mock.calls
            .filter(([url]) => String(url).includes('/agents/discussant/conversation'))
            .map(([, init]) => JSON.parse(init?.body || '{}'));

    // Regression lock: since rc.89 the tutor's reply, posted back from here,
    // was refused 403 reply_not_attested (the persona path was never in the
    // server's reply ledger), so every tutor turn was missing from the
    // server transcript. The proxy now stores it; the hook logs only the
    // learner's turns, and the reply still shows and is reported as received.
    it('logs the learner turn only, and still shows and reports the reply', async () => {
        LLMService.streamMessage.mockImplementation(async (_s, _m, _sp, _mo, { onDelta }) => {
            onDelta('What did the ECG show?');
            return 'What did the ECG show?';
        });
        const { result } = renderHook(() => useDiscussionEngine(makeProps()));
        await act(async () => { await result.current.sendMessage('I think it was an MI'); });

        expect(loggedTurns()).toEqual([{ role: 'user', content: 'I think it was an MI' }]);
        expect(result.current.messages.at(-1)).toEqual({ role: 'assistant', content: 'What did the ECG show?' });
        expect(EventLogger.debriefMessageReceived).toHaveBeenCalledTimes(1);
    });
});

// Regression lock: a debrief tutor whose voice could not play was silent with
// nothing on screen, only a console line.
describe('useDiscussionEngine — a voice that will not be heard is reported', () => {
    const say = async (result, text) => {
        await act(async () => { await result.current.sendMessage(text); });
    };

    it('a synthesis failure is reported once, not on every turn', async () => {
        LLMService.streamMessage.mockResolvedValue('Go on.');
        const onVoiceProblem = vi.fn();
        const { result } = renderHook(() => useDiscussionEngine(makeProps({ onVoiceProblem })));
        await say(result, 'one');
        act(() => VoiceService.__sessions[0].opts.onError(new Error('TTS failed (502)')));
        await say(result, 'two');
        act(() => VoiceService.__sessions[1].opts.onError(new Error('TTS failed (502)')));
        expect(onVoiceProblem.mock.calls).toEqual([[{ reason: 'failed', message: 'TTS failed (502)' }]]);
    });

    it('a configured voice on an unusable engine is named', async () => {
        LLMService.streamMessage.mockResolvedValue('Go on.');
        resolveVoice.mockImplementation(() => ({ file: null, tier: 'invalid', requestedFile: 'alloy', provider: 'openai' }));
        const onVoiceProblem = vi.fn();
        const { result } = renderHook(() => useDiscussionEngine(makeProps({ onVoiceProblem })));
        await say(result, 'one');
        expect(onVoiceProblem).toHaveBeenCalledWith({ reason: 'unplayable', voice: 'alloy', provider: 'openai' });
    });
});
