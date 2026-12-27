import { lazy, Suspense, useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Keyboard, GraduationCap, ListChecks, MessagesSquare, NotebookPen, Play, X } from 'lucide-react';
import { useVoice } from '../../contexts/VoiceContext';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { sttLocaleFor, DEFAULT_LANGUAGE } from '../../i18n/languages';
import { caseDisplayLabel } from '../../utils/caseDisplayLabel';
import { sanitizeResponseText } from '../../utils/plainText';
import { fetchDiscussantForCase } from '../../services/discussionService';
import { useDiscussionEngine } from '../../hooks/useDiscussionEngine';
import EventLogger, { COMPONENTS, VERBS, OBJECT_TYPES } from '../../services/eventLogger';
import VoiceControl from './VoiceControl';
import DiscussionTranscript from './DiscussionTranscript';
import { useToast } from '../../contexts/ToastContext';
import TextComposerModal from './TextComposerModal';
import NotesDrawer from './NotesDrawer';
import PatientSummaryCard from './PatientSummaryCard';
import CaseSummaryModal from './CaseSummaryModal';
import PatientRecordViewer from '../PatientRecordViewer';

const PatientAvatar = lazy(() => import('../chat/PatientAvatar.jsx'));

export default function DiscussionScreen({ sessionId, activeCase, onClose, roomNav = null, topBarControls = null }) {
    const { t } = useTranslation(['discussion', 'chat']);
    const toast = useToast();
    const { headManifest, platformAvatars, voiceSettings } = useVoice();
    const { user } = useAuth();
    const { caseLanguage } = useLanguage();
    // Debrief is fully student-facing — the authoring title is the diagnosis.
    // Gate it through the same role rule as every other room header (Bug 14,
    // 18.5.2026: this screen was the surface that bypassed caseDisplayLabel).
    const caseTitle = caseDisplayLabel(activeCase, user);
    const [discussant, setDiscussant] = useState(null);
    const [loading, setLoading] = useState(true);
    const [showText, setShowText] = useState(false);
    const [showSummary, setShowSummary] = useState(false);
    const [showTranscript, setShowTranscript] = useState(false);
    const [showNotes, setShowNotes] = useState(false);
    // The learner's own encounter record, at debrief only, and only when the
    // educator enabled it for this case. Admins see the same data mid-case via
    // OrdersDrawer; a learner meets it here or not at all.
    const [showRecord, setShowRecord] = useState(false);
    // Subtitle state — mirrors ChatInterface's pattern. `listening`/`interim`
    // are mirrored up from VoiceControl via onListeningChange. `subtitleReady`
    // gates the discussant's TTS caption by ~30% of the estimated audio
    // length so the trainee hears the start of the line before reading it.
    const [listening, setListening] = useState(false);
    const [interim, setInterim] = useState('');
    const [subtitleReady, setSubtitleReady] = useState(false);
    // Seeded from prior history so reloading mid-debrief skips the Start gate.
    const [started, setStarted] = useState(() => {
        if (!sessionId) return false;
        try {
            const saved = localStorage.getItem(`rohy_discussion_history_${sessionId}`);
            const parsed = saved ? JSON.parse(saved) : null;
            return Array.isArray(parsed) && parsed.length > 0;
        } catch { return false; }
    });

    useEffect(() => {
        let cancelled = false;
        fetchDiscussantForCase(activeCase?.id)
            .then(d => { if (!cancelled) { setDiscussant(d); setLoading(false); } })
            .catch(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [activeCase?.id]);

    // OPENED on the `debrief` object (→ reflecting), component unchanged so the
    // cohort completion predicate (OPENED + DiscussionScreen) keeps matching
    // historical rows. On the way out, a debrief with at least one turn is
    // SUBMITTED_DEBRIEF — the verb the cohort roster keys completion on, which
    // had no producer before.
    const turnsRef = useRef(0);
    useEffect(() => {
        EventLogger.log(VERBS.OPENED, OBJECT_TYPES.DEBRIEF, {
            objectId: String(sessionId ?? 'debrief'), objectName: 'Debrief', component: COMPONENTS.DISCUSSION_SCREEN,
        });
        return () => {
            EventLogger.log(VERBS.CLOSED, OBJECT_TYPES.DEBRIEF, {
                objectId: String(sessionId ?? 'debrief'), objectName: 'Debrief', component: COMPONENTS.DISCUSSION_SCREEN,
                context: { turns: turnsRef.current },
            });
            if (turnsRef.current > 0) {
                EventLogger.debriefSubmitted(sessionId, { turns: turnsRef.current }, COMPONENTS.DISCUSSION_SCREEN);
            }
        };
        // Once per mount: the session is the mount's identity.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Voice mode is the default + only mode for streaming TTS playback. The
    // text composer is a fallback affordance, not a separate mode — sending
    // from text still triggers voice playback if the discussant has a voice.
    const { messages, busy, speaking, visemes, error, sendMessage, startConversation } = useDiscussionEngine({
        sessionId, activeCase, discussant, voiceMode: true,
        voiceSettings,
        onVoiceProblem: (p) => {
            if (p.reason === 'unplayable') toast?.error?.(t('chat:voice_wrong_provider', { voice: p.voice, provider: p.provider || '?' }));
            else if (p.reason === 'not_configured') toast?.error?.(t('chat:no_voice_configured_agent'));
            else toast?.error?.(t('chat:voice_playback_failed', { msg: p.message || t('chat:tts_failed') }));
        },
    });
    turnsRef.current = messages.filter((m) => m.role === 'user').length;

    const handleStart = async () => {
        if (started || busy) return; // ignore double-taps
        setStarted(true);
        try {
            await startConversation();
        } catch (err) {
            console.warn('[DiscussionScreen] kick-off failed:', err);
            // If the kick-off blew up before any assistant message landed,
            // roll back the gate so the learner sees the Start button again
            // instead of a dead screen with a useless mic.
            if (messages.length === 0) setStarted(false);
        }
    };

    const lastAssistant = useMemo(() => {
        for (let i = messages.length - 1; i >= 0; i--) {
            if (messages[i]?.role === 'assistant' && messages[i].content) return messages[i].content;
        }
        return null;
    }, [messages]);

    // 30% reveal lag for the discussant's TTS. Same heuristic as
    // ChatInterface: estimated duration ≈ chars/15 ×1000ms, lag = 30% of
    // that, floored at 300ms and capped at 4s. The lastAssistant snapshot is
    // read synchronously inside the effect so a streaming-delta append
    // during TTS doesn't restart the timer.
    useEffect(() => {
        if (!speaking) {
            setSubtitleReady(false);
            return undefined;
        }
        const text = lastAssistant || '';
        const estimatedMs = Math.max(1000, (text.length / 15) * 1000);
        const lagMs = Math.min(estimatedMs * 0.30, 4000);
        const t = setTimeout(() => setSubtitleReady(true), lagMs);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [speaking]);

    // A spoken turn settles when the discussant has finished answering
    // (audio over, or at once when nothing is voiced), so hands-free reopens
    // the mic after the reply, not over it.
    const sendSpoken = useCallback((text) => new Promise((resolve) => {
        Promise.resolve(sendMessage(text, { onReplyDone: resolve }))
            .catch((err) => {
                console.warn('[DiscussionScreen] spoken turn failed:', err?.message || err);
                resolve();
            });
    }), [sendMessage]);

    // Stable callback for VoiceControl so its useEffect dep doesn't churn.
    const handleListeningChange = useCallback((isListening, currentInterim) => {
        setListening(isListening);
        setInterim(currentInterim || '');
    }, []);

    // Session language wins over the platform-wide STT locale, mirroring the
    // patient-chat rule in ChatInterface.resolveSttLang: an Italian debrief
    // listens in Italian; English sessions keep the platform setting.
    // The caption line. The learner's own words while they speak; the
    // discussant's line once the reveal lag has passed — and it STAYS after
    // the speech ends, so a learner answering by text can still read the
    // question (QA 2026-10-04, PRV-30: it vanished with the audio, leaving
    // the question only in the Transcript drawer). Markdown the model leaked
    // is stripped, as in the patient chat.
    let captionLine = null;
    if (listening && interim) {
        captionLine = interim;
    } else if (lastAssistant && (speaking ? subtitleReady : !busy)) {
        captionLine = sanitizeResponseText(lastAssistant);
    }

    const sttLang = caseLanguage !== DEFAULT_LANGUAGE
        ? sttLocaleFor(caseLanguage)
        : (voiceSettings?.stt_language || 'en-US');

    return (
        <div className="h-screen w-screen bg-gradient-to-br from-slate-700 to-slate-900 text-slate-100 flex flex-col overflow-hidden">
            {/* Topbar */}
            {/* Three columns, the middle one as wide as the App-level Oyon
                pill (published as --oyon-pill-w; 0 when there is no pill).
                Equal outer columns put that slot on 50vw, where the pill
                floats — so the header's own content can no longer slide
                under it (QA 2026-10-04, PRV-30). Same device as the
                PatientMonitor header. */}
            <header className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-6 py-3 bg-slate-900/80 backdrop-blur border-b border-slate-700">
                <div className="flex items-center gap-3 min-w-0">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm flex items-center gap-1.5 transition-colors border border-slate-700"
                    >
                        <ArrowLeft className="w-4 h-4" /> {t('back_to_patient')}
                    </button>
                    <div className="flex items-center gap-2 text-sm min-w-0">
                        <GraduationCap className="w-5 h-5 shrink-0 text-indigo-400" />
                        <span className="font-semibold text-slate-100 whitespace-nowrap">{t('case_debrief')}</span>
                        {/* Hidden below `lg`: the centred, `fixed` Oyon pill
                            occupies that space on a tablet-width header. */}
                        {caseTitle && (
                            <span className="text-slate-400 truncate max-lg:hidden">· {caseTitle}</span>
                        )}
                        {/* Discussant identity lives here so the centre column
                            stays free for the avatar + cinema subtitle band.
                            While the discussant is still being fetched the slot
                            shows an ellipsis placeholder (so the header doesn't
                            jump when the name arrives, and the loading state is
                            observable — DiscussionScreen.test CONTRACT 1). */}
                        {loading && !discussant ? (
                            <span className="text-slate-400">
                                · <span className="text-indigo-200">…</span>
                            </span>
                        ) : discussant?.name ? (
                            <span className="text-slate-400 truncate min-w-0">
                                · <span className="text-indigo-200">{discussant.name}</span>
                                {/* A real space, not a margin: the text read
                                    aloud and copied was "Name(Role)" (PRV-33). */}
                                {discussant.roleTitle && (
                                    <span className="text-slate-500">{' '}({discussant.roleTitle})</span>
                                )}
                            </span>
                        ) : null}
                    </div>
                </div>
                <div aria-hidden="true" style={{ width: 'var(--oyon-pill-w, 0px)' }} />
                <div className="flex items-center justify-end gap-2 min-w-0 flex-wrap">
                    {topBarControls}
                    <button
                        type="button"
                        onClick={() => setShowNotes(true)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm flex items-center gap-1.5 transition-colors border border-slate-700"
                    >
                        <NotebookPen className="w-4 h-4" />
                        {t('notes')}
                    </button>
                    {discussant?.showEncounterRecord && (
                        <button
                            type="button"
                            onClick={() => setShowRecord(true)}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm flex items-center gap-1.5 transition-colors border border-slate-700"
                        >
                            <ListChecks className="w-4 h-4" />
                            {t('your_actions')}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setShowTranscript(true)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm flex items-center gap-1.5 transition-colors border border-slate-700"
                    >
                        <MessagesSquare className="w-4 h-4" />
                        {t('transcript')} {messages.length > 0 && <span className="ml-0.5 px-1.5 py-0.5 rounded bg-slate-700 text-slate-200 text-xs">{messages.filter(m => m.role !== 'system').length}</span>}
                    </button>
                </div>
            </header>

            {/* A failed discussant turn used to vanish (and be persisted as
                tutor speech); the engine now rejects and exposes it — say so
                honestly instead of leaving a silent gap in the conversation. */}
            {error && (
                <div role="alert" data-testid="debrief-reply-failed" className="mx-6 mt-3 px-4 py-2 rounded-lg bg-red-900/40 border border-red-700 text-red-200 text-sm">
                    {t('tutor_reply_failed')}
                    {error.message ? <span className="opacity-75"> — {error.message}</span> : null}
                </div>
            )}

            {/* Body — two-column: patient (left) + discussant (right). Notes in drawer. */}
            <div className="flex-1 min-h-0 grid grid-cols-[minmax(280px,1fr)_minmax(0,2fr)] gap-6 p-6">
                {/* Left: patient with 3D avatar */}
                <aside className="min-h-0 overflow-y-auto">
                    <PatientSummaryCard
                        activeCase={activeCase}
                        headManifest={headManifest}
                        platformAvatars={platformAvatars}
                        onViewSummary={() => setShowSummary(true)}
                    />
                </aside>

                {/* Right: discussant + voice */}
                {/* Height budget of this column, top to bottom: avatar,
                    caption, controls. On a short screen something must give,
                    and it is the AVATAR (it shrinks to h-24): the caption
                    keeps a floor (min-h-20) because it is the discussant's
                    question. With the caption at min-h-0 it was the thing
                    that gave — when the voice control grew a row (the
                    Hands-free switch, v3.1.2) the caption collapsed to 0 px
                    at 1280x720 and the question vanished (CI e2e
                    gate-debrief.spec.js:138). */}
                <main className="min-h-0 flex flex-col items-center justify-between bg-slate-800/60 rounded-2xl border border-slate-700 shadow-xl p-8 backdrop-blur-sm">
                    <div data-testid="debrief-avatar-block" className="flex flex-col items-center gap-4 w-full min-h-0 shrink">
                        <div className="w-64 h-64 max-w-full min-h-24 shrink">
                            <Suspense fallback={<div className="w-full h-full rounded-full bg-slate-700" />}>
                                <PatientAvatar
                                    patient={{ id: discussant?.id, name: discussant?.name, gender: discussant?.voice?.gender }}
                                    avatarId={discussant?.avatarUrl}
                                    headManifest={headManifest}
                                    speaking={speaking}
                                    visemes={visemes}
                                />
                            </Suspense>
                        </div>
                        {/* Discussant name lives in the topbar. */}
                    </div>

                    {/* Caption — IN the discussant column, in flow, with its
                        own scroll. It used to be a `fixed` z-40 band pinned
                        at 23rem: a long reply grew over "Tap to talk", the
                        "Type instead" link and the room bar, and the whole
                        band was a button that swallowed clicks for as long
                        as the discussant spoke (QA 2026-10-04, PRV-30). */}
                    {started && captionLine && (
                        <div className="w-full max-w-2xl flex-1 min-h-20 mt-4 flex flex-col items-center gap-1" data-testid="debrief-caption">
                            <p className="w-full max-h-48 overflow-y-auto text-center text-base md:text-lg font-medium text-white leading-snug whitespace-pre-wrap break-words">
                                {captionLine}
                            </p>
                            <button
                                type="button"
                                onClick={() => setShowTranscript(true)}
                                className="text-xs text-slate-400 hover:text-indigo-300 underline-offset-2 hover:underline"
                            >
                                {t('show_full_transcript')}
                            </button>
                        </div>
                    )}

                    <div className="w-full flex flex-col items-center gap-3 mt-6">
                        {!discussant && !loading ? (
                            <div data-testid="debrief-no-discussant" className="text-sm text-slate-400 italic text-center max-w-md">
                                {t('no_discussant')}
                            </div>
                        ) : !started ? (
                            <button
                                type="button"
                                onClick={handleStart}
                                disabled={!discussant || busy}
                                className="px-8 py-4 rounded-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-semibold text-base flex items-center gap-2 shadow-lg ring-4 ring-indigo-500/20 hover:ring-indigo-500/40 transition-all"
                            >
                                <Play className="w-5 h-5" />
                                {t('start_debrief')}
                            </button>
                        ) : (
                            <VoiceControl
                                onSend={sendSpoken}
                                busy={busy}
                                speaking={speaking}
                                sttLang={sttLang}
                                onListeningChange={handleListeningChange}
                            />
                        )}
                        {started && (
                            <button
                                type="button"
                                onClick={() => setShowText(true)}
                                disabled={!discussant}
                                className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-indigo-300 disabled:opacity-40"
                            >
                                <Keyboard className="w-3.5 h-3.5" /> {t('type_instead')}
                            </button>
                        )}
                    </div>
                </main>

            </div>

            <NotesDrawer
                open={showNotes}
                onClose={() => setShowNotes(false)}
                sessionId={sessionId}
            />

            {showText && (
                <TextComposerModal
                    prompt={lastAssistant ? sanitizeResponseText(lastAssistant) : null}
                    onClose={() => setShowText(false)}
                    onSend={(text) => { sendMessage(text); setShowText(false); }}
                    busy={busy}
                />
            )}
            {showSummary && (
                <CaseSummaryModal
                    activeCase={activeCase}
                    sessionId={sessionId}
                    onClose={() => setShowSummary(false)}
                />
            )}
            {showRecord && discussant?.showEncounterRecord && (
                <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-6" role="dialog" aria-modal="true" aria-label={t('your_actions')}>
                    <div className="w-full max-w-3xl h-[80vh] bg-neutral-900 rounded-2xl border border-neutral-700 shadow-2xl flex flex-col overflow-hidden">
                        <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-800">
                            <h2 className="text-sm font-bold text-white flex items-center gap-2">
                                <ListChecks className="w-4 h-4 text-green-400" />
                                {t('your_actions')}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setShowRecord(false)}
                                className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded"
                                aria-label={t('close_record')}
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="flex-1 min-h-0">
                            <PatientRecordViewer readOnly />
                        </div>
                    </div>
                </div>
            )}
            {showTranscript && (
                <DiscussionTranscript
                    messages={messages}
                    onClose={() => setShowTranscript(false)}
                />
            )}

            {/* Bottom RoomNavigator — same nav as every other in-session
                surface. Lets the user leave the consultant room without
                ending the session. */}
            {roomNav}
        </div>
    );
}
