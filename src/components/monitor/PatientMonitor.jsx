import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Heart, Activity, Bell, Settings, Play, Pause, AlertCircle, X, Monitor, FileJson, Save, Download, Upload, Volume2, VolumeX, Pencil, Pill } from 'lucide-react';
import defaultSettings from '../../settings.json';
import { useAlarms } from '../../hooks/useAlarms';
import { useNotifications } from '../../notifications/useNotifications';
import { SOURCES } from '../../notifications/types';
import { useTreatmentEffects } from '../../hooks/useTreatmentEffects';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
// Audio for alarms is owned by the central NotificationCenter's AudioSurface
// (mounted in App.jsx); the legacy alarmAudio helpers are no longer needed
// here. Imports and audio init click-handler removed below.
import LabValueEditor from '../investigations/LabValueEditor';
import VersionBadge from '../VersionBadge';
import EventLogger, { COMPONENTS, OBJECT_TYPES } from '../../services/eventLogger';
import { apiFetch, apiPost } from '../../services/apiClient';
import { usePatientRecord } from '../../services/PatientRecord';
import { recordVitals } from './recordVitals';
import AoiRegion from '../oyon/AoiRegion';
import { requestAvatarGlance } from '../oyon/studentPresence';
import { formatDate, formatTime, formatDateTime, formatNumber } from '../../utils/formatters';

// Wall-clock anchoring for the session clock + scenario timeline — see
// src/utils/sessionAnchors.js for why ticks recompute instead of increment.
import {
   parseUtcTimestamp,
   readScenarioAnchor,
   writeScenarioAnchor,
   anchorSeconds,
   readPauseAnchor,
   writePauseAnchor,
   isAnchorPaused,
   pausedMs,
   togglePauseAnchor,
} from '../../utils/sessionAnchors';
import { mergeIfChanged, withTreatmentEffects } from './treatmentVitals.js';
import { RHYTHM_IDS, RHYTHM_LABEL_KEYS, resolveRhythm } from '../../services/rhythms';
// Waveform physiology lives in one module, shared with the 3D room.
import { GenerateECGRaw } from '../../services/ecgWaveform';

// Temperatures show one decimal in the UI language's own form (38,6 in fi/sv/de/…).
const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };

/**
 * ECG GENERATION
 *
 * Sum-of-Gaussians model in the spirit of McSharry/ECGSYN (PhysioNet, 2003),
 * but with wave centers expressed in absolute milliseconds so intervals scale
 * physiologically with HR rather than as fixed fractions of the cardiac cycle.
 *
 * Interval scaling:
 *   - PR  : Atterhög & Loogna 1977 linear regression PR(ms) = 176.7 − 0.351·HR
 *   - QRS : ~90 ms, HR-independent
 *   - QT  : Fridericia QT = 400·RR^(1/3) (preferred over Bazett above ~90 BPM),
 *           capped so a diastolic baseline always remains.
 *
 * Sampling: caller is expected to feed `phase` (0..1 within the current beat)
 * at a fixed sample rate (we drive at 250 Hz from a fixed-timestep accumulator
 * decoupled from rAF), so the QRS is captured with ~22 samples regardless of HR.
 */

const SAMPLE_RATE_HZ = 250;
const SAMPLE_INTERVAL_MS = 1000 / SAMPLE_RATE_HZ; // 4 ms
const ECG_BUFFER_LEN = 1500; // 6 seconds visible at 250 Hz



// Default Monitor Settings (Factory Defaults)
const FACTORY_DEFAULTS = {
   rhythm: 'NSR',
   conditions: {
      pvc: false,
      stElev: 0,
      tInv: false,
      wideQRS: false,
      noise: 0
   },
   params: {
      hr: 80,
      spo2: 98,
      rr: 16,
      bpSys: 120,
      bpDia: 80,
      temp: 37.0,
      etco2: 38
   }
};

// A persisted vitals row that matches FACTORY_DEFAULTS on EVERY channel is
// a phantom, not a measurement (UI test review 2.9.108 #8): before the
// persist gate below existed, every mount of this component — and it
// remounts on every room switch — wrote one "healthy patient" row
// (HR 80 / SpO2 98 / 120/80 / 37.0 °C / EtCO2 38) before the case's real
// vitals had been applied. Restoring such a row on the next mount would
// then adopt the phantom as the session's baseline and carry the wrong
// temp/EtCO2 for the rest of the case, so the restore path skips them.
//
// Refusing the row is safe even in the vanishingly rare case where a case
// genuinely sits on all seven factory numbers: the case baseline that
// loads instead carries exactly the same values. Note `temp` is a float
// the jitter loop moves in ±0.1 °C steps, so a *lived-in* session can
// essentially never land back on all seven simultaneously.
const isFactoryDefaultVitalsRow = (row) => {
   if (!row) return false;
   const f = FACTORY_DEFAULTS.params;
   const same = (value, target) =>
      Number.isFinite(value) && Math.abs(value - target) < 1e-6;
   return same(row.hr, f.hr)
      && same(row.spo2, f.spo2)
      && same(row.rr, f.rr)
      && same(row.bp_sys, f.bpSys)
      && same(row.bp_dia, f.bpDia)
      && same(row.temp, f.temp)
      && same(row.etco2, f.etco2);
};

// Load settings from localStorage
const loadSavedSettings = () => {
   try {
      const saved = localStorage.getItem('rohy_monitor_settings');
      if (saved) {
         return JSON.parse(saved);
      }
   } catch (err) {
      console.error('Failed to load saved settings:', err);
   }
   return null;
};

// Save settings to localStorage
const saveSettings = (rhythm, conditions, params) => {
   try {
      const settings = { rhythm, conditions, params, savedAt: new Date().toISOString() };
      localStorage.setItem('rohy_monitor_settings', JSON.stringify(settings));
      return true;
   } catch (err) {
      console.error('Failed to save settings:', err);
      return false;
   }
};

// Clear saved settings
const clearSavedSettings = () => {
   try {
      localStorage.removeItem('rohy_monitor_settings');
      return true;
   } catch (err) {
      console.error('Failed to clear settings:', err);
      return false;
   }
};

// Export settings to JSON file
const exportSettingsToJSON = (rhythm, conditions, params) => {
   const settings = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      rhythm,
      conditions,
      params
   };
   
   const json = JSON.stringify(settings, null, 2);
   const blob = new Blob([json], { type: 'application/json' });
   const url = window.URL.createObjectURL(blob);
   const a = document.createElement('a');
   a.href = url;
   a.download = `rohy-settings-${new Date().toISOString().split('T')[0]}.json`;
   document.body.appendChild(a);
   a.click();
   document.body.removeChild(a);
   window.URL.revokeObjectURL(url);
};

// Import settings from JSON file
const importSettingsFromJSON = (file, setRhythm, setConditions, setParams) => {
   return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
         try {
            const settings = JSON.parse(e.target.result);
            
            // Validate structure
            if (!settings.rhythm || !settings.conditions || !settings.params) {
               throw new Error('Invalid settings file format');
            }
            
            // Apply settings
            setRhythm(canonicalRhythm(settings.rhythm));
            setConditions(settings.conditions);
            setParams(settings.params);
            
            resolve(settings);
         } catch (err) {
            reject(err);
         }
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsText(file);
   });
};

// Static key maps for enum-ish labels (controls-drawer tabs and rhythm
// buttons). Every key exists in src/locales/en/monitor.json — never call
// t() with a bare variable.
const TAB_KEYS = {
   rhythm: 'tab_rhythm',
   vitals: 'tab_vitals',
   scenarios: 'tab_scenarios',
   alarms: 'tab_alarms',
   labs: 'tab_labs'
};
// The rhythm vocabulary + its label keys are shared with the authoring
// screens and the server (server/shared/rhythms.js) so the case editor, the
// scenario repository and this engine can never disagree again.
const RHYTHM_KEYS = RHYTHM_LABEL_KEYS;

// Every rhythm that ENTERS the monitor from outside — case config, scenario
// frame, persisted vitals row — goes through the shared resolver so aliases
// ('Atrial Fibrillation' from a legacy case, 'Fibrillazione atriale' from an
// imported scenario) reach the AFib/VTach/VFib/Asystole waveform branches
// instead of silently rendering as sinus. An unrecognised string is kept
// verbatim (it renders sinus at the given HR, as it always did) so nothing
// crashes on legacy data. Rhythms without a dedicated morphology (Sinus
// Tach/Brady, Atrial Flutter, SVT, PEA) render the sinus trace at the
// configured HR — the HR, not the waveform, is what distinguishes them here.
const canonicalRhythm = (value) => {
   const resolved = resolveRhythm(value);
   return resolved.ok && resolved.value ? resolved.value : value;
};

// `caseEnded` / `caseEndedAt` (ISSUE-0015): once the learner has ended the
// case, every live loop below (session clock, scenario engine, vitals
// jitter, waveform animation) holds its last frame. `sessionId` is kept by
// the host so the debrief can still query the session — ending the CASE and
// ending the SESSION are different lifecycles, and the monitor follows the
// former.
export default function PatientMonitor({ _caseParams, caseData, sessionId, isAdmin: isAdminProp = false, caseEnded = false, caseEndedAt = null }) {
   const { t } = useTranslation('monitor');
   const toast = useToast();
   const { isAdmin: isAdminAuth } = useAuth();
   const isAdmin = isAdminProp || isAdminAuth();
   const { noted, changed, updateVitals } = usePatientRecord();
   // --- Refs for Canvas & Buffers ---
   const ecgCanvasRef = useRef(null);
   const plethCanvasRef = useRef(null);
   const respCanvasRef = useRef(null);

   // Data Buffers (Circular or simple push/shift)
   // We use simple arrays and shift for this demo as performance is fine for < 2000 points
   const ecgBuffer = useRef(new Array(ECG_BUFFER_LEN).fill(0));
   const plethBuffer = useRef(new Array(ECG_BUFFER_LEN).fill(0));
   const respBuffer = useRef(new Array(ECG_BUFFER_LEN).fill(0));
   
   // --- Simulation State ---
   // ISSUE-0021: pause is SESSION state. As component state it died on every
   // room switch (App.jsx renders this component only in the chat room), so a
   // paused case came back running. The anchor is persisted per session, the
   // same way the scenario timeline is — see src/utils/sessionAnchors.js.
   const pauseAnchorRef = useRef(readPauseAnchor(sessionId));
   const [isPlaying, setIsPlaying] = useState(() => !isAnchorPaused(pauseAnchorRef.current));

   // Load saved settings on mount
   const savedSettings = loadSavedSettings();
   const initialRhythm = canonicalRhythm(savedSettings?.rhythm || FACTORY_DEFAULTS.rhythm);
   const initialConditions = savedSettings?.conditions || FACTORY_DEFAULTS.conditions;
   const initialParams = savedSettings?.params || FACTORY_DEFAULTS.params;

   // Rhythm & Conditions (Declared early due to dependency usage) // Moved UP
   const [rhythm, setRhythm] = useState(initialRhythm); // NSR, AFib, VTach, VFib, Asystole
   const [conditions, setConditions] = useState(initialConditions);

   // Patient Parameters (Target/Set values)
   const [params, setParams] = useState(initialParams);

   // Case baseline vitals (loaded from case config)
   const [caseBaseline, setCaseBaseline] = useState(null);
   const [caseBaselineRhythm, setCaseBaselineRhythm] = useState(null);
   const [caseBaselineConditions, setCaseBaselineConditions] = useState(null);

   // Track which vitals have been manually overridden from case defaults
   const [overriddenVitals, setOverriddenVitals] = useState(new Set());
   // Toggle to disable override tracking entirely
   const [trackOverrides, setTrackOverrides] = useState(true);

   // Session timer state. The displayed value is DERIVED from a wall-clock
   // anchor (server start_time once fetched, mount time until then / when
   // there is no session) — never incremented — so it survives the remounts
   // room switching causes and keeps counting across page refreshes.
   const [elapsedTime, setElapsedTime] = useState(0);
   const sessionStartMsRef = useRef(null);
   const mountStartMsRef = useRef(Date.now());
   // Bumped when the server's start_time lands, so the clock effect
   // recomputes. An ended case has no ticking interval to pick it up, and a
   // remount after the end computed the clock from the MOUNT time — later
   // than the end, so it clamped to 0:00 (QA 2026-10-04, PRV-28).
   const [sessionStartLoadedAt, setSessionStartLoadedAt] = useState(null);

   // Elapsed case time = wall clock since the session's start, minus every
   // millisecond the learner has held the case paused (ISSUE-0021). Both the
   // one-second tick and the pause button compute it here so the display can
   // never disagree with the anchor.
   // Stable across renders (it reads refs plus the two case-end props), so
   // effects can depend on it — the vitals persist reads the anchored elapsed
   // time from here rather than from `elapsedTime` state, which lags one
   // commit behind the anchor.
   const computeElapsedSec = useCallback(() => {
      const nowMs = caseEnded && caseEndedAt != null ? caseEndedAt : Date.now();
      const startMs = sessionStartMsRef.current ?? mountStartMsRef.current;
      return Math.max(0, Math.floor((nowMs - startMs - pausedMs(pauseAnchorRef.current, nowMs)) / 1000));
   }, [caseEnded, caseEndedAt]);

   // Platform settings for monitor visibility
   const [monitorSettings, setMonitorSettings] = useState({
      showTimer: true,
      showECG: true,
      showSpO2: true,
      showBP: true,
      showRR: true,
      showTemp: true,
      showCO2: true
   });

   // Display Vitals (Fluctuating values)
   const [displayVitals, setDisplayVitals] = useState(params);

   // Physics params ref to avoid dependency loops in animation
   const simulationParams = useRef(params);
   // Conditions ref read by the scenario engine — keeps that effect's deps
   // stable so its setInterval doesn't get destroyed/recreated on every
   // keyframe update (which would cause the 1s tick clock to drift).
   const conditionsRef = useRef(conditions);

   // Treatment Effects Hook - Real-time pharmacokinetic effects
   const treatmentEffects = useTreatmentEffects(sessionId, {
      pollInterval: 5000,
      updateInterval: 1000,
      enabled: !!sessionId
   });

   // Alarm System Hook — audio context, persistence, mute, ack/snooze all
   // live in the central NotificationCenter now; this hook just produces.
   // A case that has ended raises no alarms (PRV-28): the monitor is frozen.
   const alarmSystem = useAlarms(displayVitals, sessionId, { enabled: !caseEnded });

   // Alarm → the patient glances at his own monitor. The monitor is the
   // right column of the screen, i.e. the avatar's LEFT (positive yaw for a
   // +Z-facing head = toward screen right), slightly up toward the
   // waveforms. Re-fires whenever the active-alarm set changes size, and
   // expires on its own so he returns to the student.
   const activeAlarmCount = alarmSystem.activeAlarms.length;
   useEffect(() => {
      if (activeAlarmCount > 0) requestAvatarGlance(0.5, -0.06, 6000);
   }, [activeAlarmCount]);

   // Previous vitals for change detection
   const prevVitalsRef = useRef(displayVitals);

   // Mirror conditions into the ref so the scenario engine reads current
   // values without taking a closure-dependency on `conditions`.
   useEffect(() => { conditionsRef.current = conditions; }, [conditions]);

   // Mirror overriddenVitals into a ref so the scenario engine can check it
   // without taking a dependency (the engine's interval is stable by design).
   const overriddenVitalsRef = useRef(new Set());
   useEffect(() => { overriddenVitalsRef.current = overriddenVitals; }, [overriddenVitals]);

   // UI test review 2.9.108 #8 — the vitals-persist gate. The monitor
   // mounts holding FACTORY_DEFAULTS (or a previous case's localStorage
   // leftovers) and only learns the patient's real vitals when the
   // case-load effect near the bottom of this component runs. Until then
   // nothing may be written to /sessions/:id/vitals. `caseVitalsAppliedRef`
   // is armed by that effect; the params-sync effect just below flips the
   // state flag one commit later, when `displayVitals` — the thing we
   // actually persist — has caught up.
   const caseVitalsAppliedRef = useRef(false);
   const [vitalsBaselineReady, setVitalsBaselineReady] = useState(false);
   // …and on the session's own last reading having been fetched (or found
   // absent). The case-load effect applies the baseline as soon as the case
   // is known, which on a remount is usually BEFORE the restore lands — so
   // every room switch wrote one row of ADMISSION vitals (BP 160 after the
   // patient had dropped to 99) into the session's record (found in the
   // PRV-28 live check, 2026-10-04).
   // Keyed on the session it settled for, so a new session starts unsettled
   // without an effect having to reset it.
   const [restoreSettledFor, setRestoreSettledFor] = useState(null);
   const vitalsRestoreSettled = sessionId != null && restoreSettledFor === sessionId;
   // The session whose restored reading was just applied: the params-sync
   // effect settles it in the SAME commit that puts that reading on the
   // display. Settling straight from the restore let the persist effect run
   // once more against the not-yet-updated display — the baseline.
   const restoreAppliedRef = useRef(null);

   // The live treatment aggregate, for the jitter loop (which must not take
   // it as a dependency — its interval is stable by design).
   const treatmentAggRef = useRef(treatmentEffects.aggregate || {});
   useEffect(() => { treatmentAggRef.current = treatmentEffects.aggregate || {}; }, [treatmentEffects.aggregate]);

   // Sync params changes to simulation ref immediately (including treatment effects)
   useEffect(() => {
      simulationParams.current = params;

      // Always sync displayVitals when params change (scenario will override via its own loop)
      setDisplayVitals(withTreatmentEffects(params, treatmentEffects.aggregate));
      if (restoreAppliedRef.current != null) {
         setRestoreSettledFor(restoreAppliedRef.current);
         restoreAppliedRef.current = null;
      }

      // #8: displayVitals now carries the case's own vitals, so the next
      // commit may start persisting. Doing it here rather than in the
      // case-load effect is what keeps the very first persisted row from
      // being the factory-default phantom.
      if (caseVitalsAppliedRef.current) setVitalsBaselineReady(true);
   }, [params, treatmentEffects.aggregate]);

   // Update displayVitals when treatment effects change (separate from params sync)
   useEffect(() => {
      if (!treatmentEffects.count) return; // No active treatments

      setDisplayVitals(withTreatmentEffects(simulationParams.current, treatmentEffects.aggregate));
   }, [treatmentEffects.aggregate, treatmentEffects.count]);
   
   // Push current vitals into the EventLogger singleton so every emitted
   // event row carries the patient's physiology at that moment (wide
   // schema — see migration 0018). No more ADJUSTED_VITAL spam from
   // scenario ticks; the vitals just travel along with real actions.
   useEffect(() => {
      EventLogger.setCurrentVitals?.(displayVitals);
      prevVitalsRef.current = displayVitals;
   }, [displayVitals]);

   // Session timer — recomputes from the anchor each second (never
   // increments), so a remount or refresh resumes at the true elapsed time.
   useEffect(() => {
      setElapsedTime(computeElapsedSec());
      // Case over → the clock shows the elapsed time at the moment of ending
      // and stops. No interval, nothing to tick.
      if (caseEnded) return undefined;
      const timer = setInterval(() => setElapsedTime(computeElapsedSec()), 1000);
      return () => clearInterval(timer);
   }, [sessionId, caseEnded, caseEndedAt, sessionStartLoadedAt, computeElapsedSec]);

   // Pause follows the SESSION, not this component's lifetime (ISSUE-0021).
   // Re-read on every session change so a remount restores the learner's
   // pause and a brand-new session starts running.
   useEffect(() => {
      const saved = readPauseAnchor(sessionId);
      pauseAnchorRef.current = saved;
      setIsPlaying(!isAnchorPaused(saved));
   }, [sessionId]);

   // Load platform settings for monitor visibility
   useEffect(() => {
      const loadPlatformSettings = async () => {
         try {
            // /platform-settings/monitor is intentionally public.
            const data = await apiFetch('/platform-settings/monitor', { auth: false });
            setMonitorSettings(prev => ({ ...prev, ...data }));
         } catch (err) {
            console.error('[Monitor] Failed to load platform settings:', err);
         }
      };
      loadPlatformSettings();
   }, []);

   // Format elapsed time as MM:SS or HH:MM:SS
   const formatElapsedTime = (seconds) => {
      const hrs = Math.floor(seconds / 3600);
      const mins = Math.floor((seconds % 3600) / 60);
      const secs = seconds % 60;
      if (hrs > 0) {
         return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
      }
      return `${mins}:${secs.toString().padStart(2, '0')}`;
   };

   // --- Scenario Engine ---
   const [activeScenario, setActiveScenario] = useState(null); // 'mi_progression', etc.
   const [scenarioTime, setScenarioTime] = useState(0); // seconds
   const [scenarioPlaying, setScenarioPlaying] = useState(false);

   // Wall-clock anchor behind the three states above. Every start/pause/
   // resume/stop flows through applyScenarioAnchor so the persisted anchor
   // and the React state can never disagree; the engine derives the current
   // scenario time from the anchor, so a remount or refresh resumes the
   // trajectory where it really is instead of replaying from t=0.
   const scenarioAnchorRef = useRef(null);
   const applyScenarioAnchor = (anchor) => {
      scenarioAnchorRef.current = anchor;
      writeScenarioAnchor(anchor);
      if (anchor) {
         setActiveScenario(anchor.scenarioId);
         setScenarioTime(Math.floor(anchorSeconds(anchor)));
         setScenarioPlaying(anchor.playing);
      } else {
         setActiveScenario(null);
         setScenarioTime(0);
         setScenarioPlaying(false);
      }
   };
   const startScenarioAnchored = (scenarioId, startMs = Date.now()) => {
      EventLogger.scenarioStarted(String(scenarioId), COMPONENTS.PATIENT_MONITOR);
      applyScenarioAnchor({ sessionId: sessionId ?? null, scenarioId, startMs, offsetSec: 0, playing: true });
   };
   const toggleScenarioPlayingAnchored = () => {
      const anchor = scenarioAnchorRef.current;
      if (!anchor) { setScenarioPlaying(prev => !prev); return; }
      if (anchor.playing) EventLogger.scenarioPaused(String(anchor.scenarioId), COMPONENTS.PATIENT_MONITOR);
      else EventLogger.scenarioResumed(String(anchor.scenarioId), COMPONENTS.PATIENT_MONITOR);
      applyScenarioAnchor(anchor.playing
         ? { ...anchor, playing: false, offsetSec: anchorSeconds(anchor) }
         : { ...anchor, playing: true, startMs: Date.now(), offsetSec: anchor.offsetSec });
   };

   // The header pause/resume button (ISSUE-0021). "Paused" has to mean the
   // case is frozen, so one press does three things: banks the paused time so
   // the case clock stops advancing, holds the waveform and the vitals
   // jitter, and freezes a running scenario trajectory at its current
   // position. Resuming puts back only the scenario that this pause stopped,
   // so a trajectory the educator paused deliberately stays paused.
   const togglePlaying = () => {
      const scenarioAnchor = scenarioAnchorRef.current;
      const freezingScenario = !isPlaying ? false : !!scenarioAnchor?.playing;
      const next = togglePauseAnchor(pauseAnchorRef.current, sessionId, Date.now(), freezingScenario);
      const resumeScenario = isAnchorPaused(next) ? false : !!pauseAnchorRef.current?.resumeScenario;
      pauseAnchorRef.current = next;
      writePauseAnchor(next);
      setIsPlaying(!isAnchorPaused(next));
      setElapsedTime(computeElapsedSec());
      if (freezingScenario) {
         applyScenarioAnchor({ ...scenarioAnchor, playing: false, offsetSec: anchorSeconds(scenarioAnchor) });
      } else if (resumeScenario && scenarioAnchor && !scenarioAnchor.playing) {
         applyScenarioAnchor({ ...scenarioAnchor, playing: true, startMs: Date.now(), offsetSec: scenarioAnchor.offsetSec });
      }
   };

   // Load Scenarios into State (to allow custom additions)
   const [scenarioList, setScenarioList] = useState(defaultSettings.scenarios);

   // Stage-1 audit: persist a vitals snapshot to /sessions/:id/vitals when any
   // vital crosses its deadband. Lives here (after `activeScenario` state) so
   // the source-tag can distinguish scenario-driven from learner-driven changes
   // without hitting a temporal-dead-zone error on the deps array.
   //
   // UI test review 2.9.108 #8: this effect used to fire on MOUNT, and
   // `lastPersistedVitalsRef.current === null` forces `crossed = true` on
   // the first run — so every mount posted whatever `params` happened to
   // hold at that instant. At mount that is FACTORY_DEFAULTS (or the
   // localStorage leftovers of a previous case), because the case's own
   // vitals only land when the case-load effect further down runs. The
   // monitor remounts on every room switch, so a 24 s STEMI session
   // produced 9 rows of which 4 were fabricated "healthy patient"
   // readings. `vitalsBaselineReady` gates the persist on the case's
   // vitals having actually been applied — a state flag (declared up with
   // the params-sync effect), deliberately not a ref, so flipping it
   // re-runs this effect and the first REAL baseline row is still written.
   //
   // A manual change is persisted once its gesture settles, whatever its size
   // (`settledManualChange`, bumped by logVitalAdjusted): the deadband exists
   // to keep scenario drift from writing a row a second, and it also swallowed
   // an instructor's deliberate SpO2 96 -> 93. The server builds the patient's
   // "how I feel now" from the newest row, so a swallowed change never reached
   // the patient.
   const lastPersistedVitalsRef = useRef(null);
   const persistedManualChangeRef = useRef(0);
   const [settledManualChange, setSettledManualChange] = useState(0);
   useEffect(() => {
      if (!sessionId) return;
      if (!vitalsBaselineReady || !vitalsRestoreSettled) return;
      // …and on the session clock being anchored to the server's start_time.
      // Before it is, elapsedTime counts from this MOUNT, so every remount
      // wrote its first row at elapsed_ms 0 — minute zero of the session's
      // timeline (found in the PRV-28 live check, 2026-10-04).
      if (sessionStartLoadedAt == null) return;
      const prev = lastPersistedVitalsRef.current ?? displayVitals;
      const current = displayVitals;
      const DEADBAND = { hr: 10, spo2: 5, bpSys: 10, bpDia: 10, rr: 3, temp: 0.5 };
      const manual = persistedManualChangeRef.current !== settledManualChange;
      persistedManualChangeRef.current = settledManualChange;
      let crossed = lastPersistedVitalsRef.current === null;
      if (!crossed) {
         for (const vital of Object.keys(current)) {
            const oldV = parseFloat(prev[vital]);
            const newV = parseFloat(current[vital]);
            if (!Number.isFinite(oldV) || !Number.isFinite(newV)) continue;
            // A settled manual change counts at any size; anything else has
            // to cross the deadband.
            const threshold = manual ? Number.EPSILON : (DEADBAND[vital] ?? 5);
            if (Math.abs(newV - oldV) >= threshold) { crossed = true; break; }
         }
      }
      if (!crossed) return;
      lastPersistedVitalsRef.current = current;
      apiPost(`/sessions/${sessionId}/vitals`, {
         elapsed_ms: computeElapsedSec() * 1000,
         hr: current.hr,
         rhythm,
         spo2: current.spo2,
         bp_sys: current.bpSys,
         bp_dia: current.bpDia,
         rr: current.rr,
         temp: current.temp,
         etco2: current.etco2,
         source: activeScenario ? 'scenario' : 'monitor',
      }).catch(err => console.warn('[Vitals] persist failed:', err.message));
   }, [displayVitals, sessionId, rhythm, activeScenario, vitalsBaselineReady, vitalsRestoreSettled, sessionStartLoadedAt, computeElapsedSec, settledManualChange]);

   // On session restore, fetch the most recent persisted vitals snapshot
   // and seed `params` with it so the monitor resumes from where the
   // learner left off rather than snapping back to the case baseline.
   //
   // UI test review 2.9.108 #8 (second half): sessions recorded before the
   // persist gate above landed still carry phantom factory-default rows,
   // and adopting one here re-infected the whole session — the phantom's
   // temp/EtCO2 were never repaired afterwards because the scenario engine
   // interpolates only hr/spo2/rr/bpSys/bpDia. Walk back to the newest row
   // that is an actual reading; if every row is a phantom we restore
   // nothing and the case baseline stands.
   //
   // QA 2026-10-04 (PRV-28): the restored reading is also parked in
   // `restoredVitalsRef`, because the case-load effect below re-runs when the
   // session's case snapshot arrives and used to reset `params` to the case
   // baseline. Whenever that re-run landed after this restore, a remounted
   // (and especially a paused) monitor showed the patient's ADMISSION vitals —
   // a falsely recovered patient. The case-load effect now overlays the parked
   // reading on its baseline, so the outcome no longer depends on which fetch
   // returns first.
   const restoredVitalsRef = useRef(null);
   useEffect(() => {
      restoredVitalsRef.current = null;
      restoreAppliedRef.current = null;
      if (!sessionId) return;
      let cancelled = false;
      (async () => {
         try {
            const data = await apiFetch(`/sessions/${sessionId}/vitals`);
            const rows = Array.isArray(data?.vitals) ? data.vitals : [];
            let last = null;
            for (let i = rows.length - 1; i >= 0; i -= 1) {
               if (!isFactoryDefaultVitalsRow(rows[i])) { last = rows[i]; break; }
            }
            if (!last || cancelled) return;
            const restored = {};
            if (Number.isFinite(last.hr)) restored.hr = last.hr;
            if (Number.isFinite(last.spo2)) restored.spo2 = last.spo2;
            if (Number.isFinite(last.bp_sys)) restored.bpSys = last.bp_sys;
            if (Number.isFinite(last.bp_dia)) restored.bpDia = last.bp_dia;
            if (Number.isFinite(last.rr)) restored.rr = last.rr;
            if (Number.isFinite(last.temp)) restored.temp = last.temp;
            if (Number.isFinite(last.etco2)) restored.etco2 = last.etco2;
            if (Object.keys(restored).length > 0) {
               restoredVitalsRef.current = {
                  params: restored,
                  rhythm: last.rhythm ? canonicalRhythm(last.rhythm) : null,
               };
               restoreAppliedRef.current = sessionId;
               setParams(prev => ({ ...prev, ...restored }));
               if (last.rhythm) setRhythm(canonicalRhythm(last.rhythm));
            }
         } catch (e) {
            console.warn('[Monitor] vitals restore failed:', e.message);
         } finally {
            // Nothing applied (absent, all phantom, failed): the display is
            // already right, so persisting may begin now. A reading that WAS
            // applied settles in the params-sync effect instead (see
            // restoreAppliedRef).
            if (!cancelled && restoreAppliedRef.current == null) setRestoreSettledFor(sessionId);
         }
      })();
      return () => { cancelled = true; };
   }, [sessionId]);

   // Stage-5 audit: fetch case_snapshot at session start and freeze it for
   // scenario engine consumption. Pre-fix the engine read `caseData.scenario`
   // (live React state, re-fetched on case-list refresh), so admin scenario
   // edits mid-session bled into the running session — same shape as the
   // Stage-4 ChatInterface fix. Snapshot is immutable for the session.
   const [caseSnapshot, setCaseSnapshot] = useState(null);
   useEffect(() => {
      sessionStartMsRef.current = null;
      mountStartMsRef.current = Date.now();
      if (!sessionId) { setCaseSnapshot(null); return; }
      let cancelled = false;
      (async () => {
         try {
            const data = await apiFetch(`/sessions/${sessionId}`);
            if (cancelled) return;
            // Anchor the session clock to the server's start_time so the
            // elapsed display survives remounts and page refreshes.
            const startMs = parseUtcTimestamp(data?.session?.start_time);
            if (startMs) {
               sessionStartMsRef.current = startMs;
               setSessionStartLoadedAt(startMs);
            }
            const raw = data?.session?.case_snapshot;
            if (!raw) return;
            const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (!cancelled) setCaseSnapshot(parsed);
         } catch (e) {
            console.warn('[PatientMonitor] case snapshot fetch failed:', e.message);
         }
      })();
      return () => { cancelled = true; };
   }, [sessionId]);

   // Load initial vitals and scenario from case data when case loads
   useEffect(() => {
      // No case yet → nothing to persist against. The vitals-persist gate
      // stays closed: a session always has a case, so an empty `caseData`
      // here means the host hasn't resolved it yet, not that the factory
      // defaults are the patient.
      if (caseData) {
         // Load initial vitals from case config
         // Priority: initialVitals > scenario first frame > legacy config > factory defaults
         const initialVitals = caseData.config?.initialVitals;
         const legacyConfig = caseData.config;

         // Get scenario's first frame params if available
         const scenarioTimeline = caseData.scenario?.timeline;
         const scenarioFirstFrame = scenarioTimeline && scenarioTimeline.length > 0
            ? scenarioTimeline.sort((a, b) => a.time - b.time)[0]
            : null;
         const scenarioParams = scenarioFirstFrame?.params;

         // Determine if we have any vitals to load
         const hasNewVitals = initialVitals && Object.keys(initialVitals).length > 0;
         const hasScenarioVitals = scenarioParams && Object.keys(scenarioParams).length > 0;
         const hasLegacyVitals = legacyConfig && (legacyConfig.hr || legacyConfig.spo2 || legacyConfig.rr);

         if (hasNewVitals || hasScenarioVitals || hasLegacyVitals) {
            // Set baseline from case (for reset functionality)
            // Priority: initialVitals > scenario first frame > legacy config > factory defaults
            const baselineParams = {
               hr: initialVitals?.hr ?? scenarioParams?.hr ?? legacyConfig?.hr ?? FACTORY_DEFAULTS.params.hr,
               spo2: initialVitals?.spo2 ?? scenarioParams?.spo2 ?? legacyConfig?.spo2 ?? FACTORY_DEFAULTS.params.spo2,
               rr: initialVitals?.rr ?? scenarioParams?.rr ?? legacyConfig?.rr ?? FACTORY_DEFAULTS.params.rr,
               bpSys: initialVitals?.bpSys ?? scenarioParams?.bpSys ?? legacyConfig?.sbp ?? legacyConfig?.bpSys ?? FACTORY_DEFAULTS.params.bpSys,
               bpDia: initialVitals?.bpDia ?? scenarioParams?.bpDia ?? legacyConfig?.dbp ?? legacyConfig?.bpDia ?? FACTORY_DEFAULTS.params.bpDia,
               temp: initialVitals?.temp ?? scenarioParams?.temp ?? legacyConfig?.temp ?? FACTORY_DEFAULTS.params.temp,
               etco2: initialVitals?.etco2 ?? scenarioParams?.etco2 ?? legacyConfig?.etco2 ?? FACTORY_DEFAULTS.params.etco2
            };
            setCaseBaseline(baselineParams);
            // The baseline is what "reset" returns to; what the monitor
            // SHOWS is the session's own latest reading when it has one
            // (PRV-28, see restoredVitalsRef above).
            const restoredSession = restoredVitalsRef.current;
            setParams({ ...baselineParams, ...(restoredSession?.params ?? {}) });
            // #8: `params` is about to become the case's vitals, but
            // `displayVitals` (what we persist) only catches up in the
            // params-sync effect one commit later. Arm the ref here and let
            // that effect open the persist gate, so the first row we write
            // is the patient's real baseline and never the factory one.
            caseVitalsAppliedRef.current = true;

            // Set rhythm from case (priority: initialVitals > scenario > legacy)
            const scenarioRhythm = scenarioFirstFrame?.rhythm;
            const caseRhythm = canonicalRhythm(initialVitals?.rhythm || scenarioRhythm || legacyConfig?.rhythm);
            if (caseRhythm) {
               setCaseBaselineRhythm(caseRhythm);
               setRhythm(restoredSession?.rhythm ?? caseRhythm);
            }

            // Set ECG conditions from case
            const scenarioConditions = scenarioFirstFrame?.conditions;
            const caseConditions = initialVitals?.conditions || scenarioConditions || legacyConfig?.conditions;
            if (caseConditions) {
               const conditionsToApply = {
                  pvc: caseConditions.pvc ?? false,
                  stElev: caseConditions.stElev ?? 0,
                  tInv: caseConditions.tInv ?? false,
                  wideQRS: caseConditions.wideQRS ?? false,
                  noise: caseConditions.noise ?? 0
               };
               setCaseBaselineConditions(conditionsToApply);
               setConditions(conditionsToApply);
            }

            // Clear overrides when new case loads
            setOverriddenVitals(new Set());
         }

         // Load alarm thresholds from case config
         const caseAlarms = caseData.config?.alarms;
         if (caseAlarms && alarmSystem.setThresholds) {
            const newThresholds = {};
            Object.keys(caseAlarms).forEach(vital => {
               if (caseAlarms[vital]) {
                  newThresholds[vital] = {
                     low: caseAlarms[vital].low,
                     high: caseAlarms[vital].high,
                     enabled: caseAlarms[vital].enabled ?? true
                  };
               }
            });
            if (Object.keys(newThresholds).length > 0) {
               alarmSystem.setThresholds(prev => ({ ...prev, ...newThresholds }));
            }
         }

         // Load scenario if present.
         //
         // Stage-5 audit: prefer caseSnapshot.scenario (frozen at session
         // start) over caseData.scenario (live React state). Falls back to
         // the live case if the snapshot fetch hasn't completed or this
         // case-load happened before any session existed.
         const scenarioSource = caseSnapshot?.scenario ?? caseData.scenario;
         if (scenarioSource) {
            const caseScenario = {
               id: `case_${caseData.id}`,
               name: t('case_scenario_name', { name: caseData.name ?? caseData.case_code ?? caseData.id }),
               description: scenarioSource.description || t('case_scenario_description_fallback'),
               timeline: scenarioSource.timeline || []
            };

            // QA ISSUE-0012: alternative evolutions the case author attached.
            // They sit in the Scenarios tab next to the case's own scenario;
            // the instructor starts one by hand (never auto-start).
            const alternatives = (Array.isArray(scenarioSource.alternatives) ? scenarioSource.alternatives : [])
               .filter(alt => alt && Array.isArray(alt.timeline) && alt.timeline.length > 0)
               .map(alt => ({
                  id: `case_${caseData.id}_alt_${alt.id}`,
                  name: alt.name,
                  description: alt.description || t('case_alternative_description_fallback'),
                  timeline: alt.timeline
               }));
            const caseEntries = [...(caseScenario.timeline.length > 0 ? [caseScenario] : []), ...alternatives];

            // Add the case's scenarios to the list if any has a timeline
            if (caseEntries.length > 0) {
               setScenarioList(prev => {
                  // Remove any existing case scenarios and add the new ones
                  const filtered = prev.filter(s => !s.id.startsWith('case_'));
                  return [...filtered, ...caseEntries];
               });

               // A saved anchor for THIS session + one of the case's
               // scenarios means the trajectory is already running (room
               // switch, page refresh, or this effect's snapshot-arrival
               // re-run) — resume it at its true position instead of
               // restarting from t=0.
               const saved = readScenarioAnchor(sessionId);
               if (saved && caseEntries.some(s => s.id === saved.scenarioId)) {
                  applyScenarioAnchor(saved);
               } else if (scenarioSource.autoStart && caseScenario.timeline.length > 0) {
                  // Fresh auto-start: anchor to the session's server start
                  // time when we have it, so the scenario timeline and the
                  // session clock share one time base.
                  startScenarioAnchored(caseScenario.id, sessionStartMsRef.current ?? Date.now());
               }
            }
         }

         // case-load is already logged by App.jsx (EventLogger.caseLoaded)
         // when the case is selected, so we don't double-log here.

         // #8: a case that carries no vitals at all leaves `params` exactly
         // as mounted — there is no later commit to wait for, so open the
         // persist gate directly.
         if (!caseVitalsAppliedRef.current) setVitalsBaselineReady(true);
      }
   }, [caseData, caseSnapshot]);

   // Custom Trend Builder State
   const [trendTarget, setTrendTarget] = useState({ hr: 100, spo2: 95, bpSys: 120, bpDia: 80, duration: 300 });
   const [showBuilder, setShowBuilder] = useState(false);

   // Create & Run Custom Trend
   const runCustomTrend = () => {
      const id = `custom_${Date.now()}`;
      const newScenario = {
         id,
         name: t('custom_trend_name', { duration: (trendTarget.duration / 60).toFixed(1) }),
         description: t('custom_trend_description', { hr: trendTarget.hr, spo2: trendTarget.spo2 }),
         timeline: [
            { time: 0, params: { ...params }, conditions: { ...conditions } }, // Start at current
            {
               time: trendTarget.duration,
               params: {
                  hr: trendTarget.hr,
                  spo2: trendTarget.spo2,
                  bpSys: trendTarget.bpSys,
                  bpDia: trendTarget.bpDia,
                  rr: params.rr
               }
            }
         ]
      };

      setScenarioList(prev => [...prev, newScenario]);
      startScenarioAnchored(id);
      setShowBuilder(false);
   };

   // Helper to update a vital and mark as overridden
   // One ADJUSTED_VITAL row per slider gesture (500 ms quiet), carrying the
   // value before the gesture and the value it settled on — not one per tick.
   const vitalAdjustRef = useRef({});
   const logVitalAdjusted = (vitalKey, prevValue, value) => {
      const pending = vitalAdjustRef.current[vitalKey];
      if (pending) clearTimeout(pending.timer);
      const from = pending ? pending.from : prevValue;
      const samples = pending ? pending.samples + 1 : 1;
      vitalAdjustRef.current[vitalKey] = {
         from, samples,
         timer: setTimeout(() => {
            delete vitalAdjustRef.current[vitalKey];
            EventLogger.vitalAdjusted(vitalKey, from, value, COMPONENTS.PATIENT_MONITOR, { samples });
            setSettledManualChange((n) => n + 1);
         }, 500),
      };
   };

   const updateVitalWithOverride = (vitalKey, value) => {
      const prevValue = params[vitalKey];
      if (prevValue !== value) logVitalAdjusted(vitalKey, prevValue, value);
      setParams(prev => ({ ...prev, [vitalKey]: value }));
      if (caseBaseline && trackOverrides) {
         setOverriddenVitals(prev => new Set([...prev, vitalKey]));
      }
      // Record vital change to PatientRecord if value actually changed
      if (prevValue !== value) {
         const units = { hr: 'bpm', spo2: '%', rr: '/min', bpSys: 'mmHg', bpDia: 'mmHg', temp: '°C', etco2: 'mmHg' };
         const labels = { hr: 'Heart Rate', spo2: 'SpO2', rr: 'Respiratory Rate', bpSys: 'Systolic BP', bpDia: 'Diastolic BP', temp: 'Temperature', etco2: 'ETCO2' };
         changed('vitals', labels[vitalKey] || vitalKey, prevValue, value, 'manual', units[vitalKey] || '');
         // The event above is the human-readable log line ("Heart Rate 80 ->
         // 112"); the record's CURRENT vitals are keyed differently (hr,
         // bp_sys) and were never updated by it, so they stayed null for the
         // whole session.
         updateVitals(recordVitals({ [vitalKey]: value }));
      }
   };

   // Helper to update rhythm with override tracking
   const updateRhythmWithOverride = (newRhythm) => {
      const prevRhythm = rhythm;
      // One verb; the vital's id (rhythm) carries which parameter changed.
      if (prevRhythm !== newRhythm) EventLogger.vitalAdjusted('rhythm', prevRhythm, newRhythm, COMPONENTS.PATIENT_MONITOR);
      setRhythm(newRhythm);
      // Always mark manual rhythm changes as overridden so the scenario engine
      // doesn't revert them on its next tick. The scenario engine reads this
      // via overriddenVitalsRef before applying its own rhythm setter.
      setOverriddenVitals(prev => new Set([...prev, 'rhythm']));
      if (prevRhythm !== newRhythm) {
         changed('vitals', 'Cardiac Rhythm', prevRhythm, newRhythm, 'manual');
      }
   };

   // Manual ECG condition edits must participate in the same override guard
   // as vital/rhythm edits; otherwise the next timeline tick erases them.
   const updateConditionsWithOverride = (updates) => {
      setConditions(prev => ({ ...prev, ...updates }));
      if (caseBaseline && trackOverrides) {
         setOverriddenVitals(prev => new Set([...prev, ...Object.keys(updates)]));
      }
   };
   const updateConditionWithOverride = (key, value) => {
      updateConditionsWithOverride({ [key]: value });
   };

   // Reset all vitals to case baseline
   const resetToCaseDefaults = () => {
      if (caseBaseline) {
         setParams(caseBaseline);
      }
      if (caseBaselineRhythm) {
         setRhythm(caseBaselineRhythm);
      }
      if (caseBaselineConditions) {
         setConditions(caseBaselineConditions);
      }
      setOverriddenVitals(new Set());
   };

   // Check if any vitals are overridden
   const hasOverrides = overriddenVitals.size > 0;

   // Engine Loop
   useEffect(() => {
      if (!activeScenario || !scenarioPlaying || caseEnded) return;

      const interval = setInterval(() => {
         setScenarioTime(t => {
            // Derive the position from the wall-clock anchor rather than
            // incrementing: a throttled background tab or a remount then
            // lands on the true time instead of lagging or restarting.
            const anchor = scenarioAnchorRef.current;
            const nextTime = anchor && anchor.playing && anchor.scenarioId === activeScenario
               ? Math.max(t, Math.floor(anchorSeconds(anchor)))
               : t + 1;
            const scenario = scenarioList.find(s => s.id === activeScenario);
            if (!scenario) return nextTime;

            // Find current segment
            const timeline = scenario.timeline.sort((a, b) => a.time - b.time);

            // 1. Find keyframes surrounding current time
            // keyframe A <= time < keyframe B
            let idx = timeline.findIndex(k => k.time > nextTime);
            if (idx === -1) idx = timeline.length; // Past last frame

            const toFrame = timeline[idx < timeline.length ? idx : timeline.length - 1];
            const fromFrame = timeline[idx > 0 ? idx - 1 : 0];

            // Stage-5 audit: extend the override guard from rhythm-only to
            // every field the scenario can mutate (params + conditions). A
            // learner who manually pushes HR to 60 or toggles a condition
            // expects their edit to survive subsequent beats. Pre-fix only
            // rhythm checked overriddenVitalsRef; everything else got
            // unconditionally clobbered each tick.
            const overridden = overriddenVitalsRef.current;
            const filterOverrides = (obj) => {
               if (!obj) return obj;
               const out = {};
               for (const k of Object.keys(obj)) {
                  if (!overridden.has(k)) out[k] = obj[k];
               }
               return out;
            };

            if (toFrame && fromFrame && toFrame !== fromFrame) {
               // Interpolate
               const totalDur = toFrame.time - fromFrame.time;
               const progress = (nextTime - fromFrame.time) / totalDur; // 0 to 1

               const lerp = (start, end, p) => start + (end - start) * p;

               // Read live params/conditions via refs so this effect doesn't
               // depend on those state values — that prevents the 1s setInterval
               // from being destroyed/recreated each time setParams fires.
               const livePrev = simulationParams.current;
               const liveConds = conditionsRef.current;

               const getVal = (obj, key, def) => (obj && obj[key] !== undefined) ? obj[key] : def;

               const pKeys = ['hr', 'spo2', 'rr', 'bpSys', 'bpDia'];
               const interpolatedParams = {};

               pKeys.forEach(key => {
                  if (overridden.has(key)) return; // learner override wins
                  const startVal = getVal(fromFrame.params, key, livePrev[key]);
                  const endVal = getVal(toFrame.params, key, startVal);
                  interpolatedParams[key] = Math.round(lerp(startVal, endVal, progress));
               });

               if (Object.keys(interpolatedParams).length > 0) {
                  setParams(prev => mergeIfChanged(prev, interpolatedParams));
               }

               // Interpolate Conditions (Float values like stElev)
               // Boolean/Enum conditions (rhythm, pvc, wideQRS) usually switch at the Keyframe time
               const cKeys = ['stElev', 'noise'];
               const interpolatedConds = {};
               cKeys.forEach(key => {
                  if (overridden.has(key)) return;
                  const startVal = getVal(fromFrame.conditions, key, liveConds[key]);
                  const endVal = getVal(toFrame.conditions, key, startVal);
                  interpolatedConds[key] = parseFloat(lerp(startVal, endVal, progress).toFixed(2));
               });

               // Discrete switches happening EXACTLY at frame time:
               // copy the leaving-frame's discrete values verbatim.
               const discKeys = ['pvc', 'wideQRS', 'tInv'];
               discKeys.forEach(key => {
                  if (overridden.has(key)) return;
                  if (fromFrame.conditions && fromFrame.conditions[key] !== undefined) {
                     interpolatedConds[key] = fromFrame.conditions[key];
                  }
               });

               if (fromFrame.rhythm && !overridden.has('rhythm')) {
                  setRhythm(canonicalRhythm(fromFrame.rhythm));
               }

               if (Object.keys(interpolatedConds).length > 0) {
                  setConditions(prev => mergeIfChanged(prev, interpolatedConds));
               }
            } else if (toFrame && nextTime >= toFrame.time) {
               // We are sitting at or past the last frame — ensure final state
               // (still respect overrides) and stop the engine. Pre-fix the
               // engine held the last frame indefinitely with no completion
               // signal, so scenarioTime ticked toward infinity, the UI showed
               // "Playing" forever, and any analytics keyed on completion
               // never fired.
               if (toFrame.params) {
                  const filtered = filterOverrides(toFrame.params);
                  if (Object.keys(filtered).length > 0) setParams(prev => ({ ...prev, ...filtered }));
               }
               if (toFrame.rhythm && !overridden.has('rhythm')) setRhythm(canonicalRhythm(toFrame.rhythm));
               if (toFrame.conditions) {
                  const filtered = filterOverrides(toFrame.conditions);
                  if (Object.keys(filtered).length > 0) setConditions(prev => ({ ...prev, ...filtered }));
               }
               // Auto-stop ~2s past the last frame to give the final-state
               // application above a chance to land before the interval
               // tears down. Schedule the stop outside the setScenarioTime
               // updater because mutating other state inside it is forbidden.
               if (nextTime >= toFrame.time + 2) {
                  setTimeout(() => {
                     const a = scenarioAnchorRef.current;
                     if (a && a.playing) {
                        // Freeze the anchor too, or a remount would resume
                        // a scenario that already completed.
                        applyScenarioAnchor({ ...a, playing: false, offsetSec: anchorSeconds(a) });
                     } else {
                        setScenarioPlaying(false);
                     }
                  }, 0);
               }
            }

            return nextTime;
         });
      }, 1000); // Update scenario logic every second (interpolation granularity)

      return () => clearInterval(interval);
   }, [activeScenario, scenarioPlaying, scenarioList, caseEnded]);
   // Deliberately omits params/conditions/rhythm: the engine reads them via
   // refs (simulationParams, conditionsRef) so the interval stays stable.

   // Vital Signs Fluctuation Loop (Jitter)
   useEffect(() => {
      // Jitter only if NOT in a critical arrested state (though noise might exist)
      // If scenario is driving, we still want jitter ON TOP of the scenario path?
      // Yes, scenario sets the "Target" params, this loop adds noise to "Display".

      // Case over, or the learner paused → hold the last displayed values;
      // no jitter, no drift. A "paused" monitor whose numbers keep wandering
      // is not paused (ISSUE-0021).
      if (caseEnded || !isPlaying) return undefined;

      const interval = setInterval(() => {
         // Jitter around the TREATED values. It used to jitter the raw
         // params, so with any treatment running the display alternated each
         // second between treated and untreated readings (BP 99 ↔ 118), every
         // flip re-fired alarms and wrote a vitals row (found in the PRV-37
         // live check, 2026-10-04).
         const p = { ...simulationParams.current, ...withTreatmentEffects(simulationParams.current, treatmentAggRef.current) };
         const rhythmType = rhythm; // Closure capture or ref? Rhythm needs to be in ref too if used here

         if (rhythmType === 'Asystole' || rhythmType === 'VFib') {
            // Cardiac arrest state - no perfusion
            setDisplayVitals(prev => ({ 
               ...prev, 
               hr: 0, 
               spo2: "?", 
               bpSys: "?", 
               bpDia: "?",
               etco2: Math.max(0, (prev.etco2 || 38) - 5) // EtCO2 drops without perfusion
               // temp stays at current value (doesn't change immediately)
            }));
            return;
         }

         // Calculate Noise
         const noiseHR = Math.floor(Math.random() * 5) - 2; // -2 to +2
         const noiseSpO2 = Math.random() > 0.8 ? -1 : 0;
         const noiseRR = Math.floor(Math.random() * 3) - 1;
         const noiseSys = Math.floor(Math.random() * 5) - 2;
         const noiseDia = Math.floor(Math.random() * 4) - 2;
         const noiseTemp = (Math.random() - 0.5) * 0.2; // ±0.1°C
         const noiseEtCO2 = Math.floor(Math.random() * 3) - 1; // -1 to +1

         const newVitals = {
            ...p,
            hr: Math.max(0, p.hr + noiseHR),
            spo2: Math.min(100, Math.max(0, p.spo2 + noiseSpO2)),
            rr: Math.max(0, p.rr + noiseRR),
            bpSys: p.bpSys + noiseSys,
            bpDia: p.bpDia + noiseDia,
            temp: Math.max(30, Math.min(42, p.temp + noiseTemp)), // Keep in realistic range
            etco2: Math.max(0, Math.min(100, p.etco2 + noiseEtCO2)),
         };

         setDisplayVitals(newVitals);

         // Update physics ref so wave speed matches display? 
         // Actually, wave speed should probably stay closer to target to avoid jerky waves,
         // but slight match is good. Let's update simulationParams to match display for a second?
         // No, keep simulationParams as SETTINGS, but maybe add a 'current' field.
         // For simplicity, let's just let the physics read the jittered value from a separate ref if we wanted perfect sync.
         // But here we will stick to physics reading 'simulationParams' (target) to keep regular rhythm,
         // and just show jittered numbers. 

      }, 2000);
      return () => clearInterval(interval);
   }, [rhythm, caseEnded, isPlaying]); // Restart if Rhythm changes



   const [controlsOpen, setControlsOpen] = useState(false);
   const [activeTab, setActiveTab] = useState('rhythm'); // rhythm, vitals, display

   // Event logging handlers for controls panel
   const handleControlsOpen = (tab = null) => {
      if (tab) {
         setActiveTab(tab);
         EventLogger.tabSwitched(tab, COMPONENTS.PATIENT_MONITOR);
      }
      setControlsOpen(true);
      EventLogger.componentOpened(COMPONENTS.PATIENT_MONITOR, 'Monitor Controls');
   };

   const handleControlsClose = () => {
      setControlsOpen(false);
      EventLogger.componentClosed(COMPONENTS.PATIENT_MONITOR, 'Monitor Controls');
   };

   const handleTabChange = (tab) => {
      setActiveTab(tab);
      EventLogger.tabSwitched(tab, COMPONENTS.PATIENT_MONITOR);
   };

   // Log alarm acknowledgement
   const handleAcknowledgeAlarm = (alarmKey) => {
      alarmSystem.acknowledgeAlarm(alarmKey);
      EventLogger.alarmAcknowledged(alarmKey, COMPONENTS.PATIENT_MONITOR);
      // Record to PatientRecord
      noted('alarm', alarmKey.replace('_', ' ').toUpperCase(), 'alarm_fired', 'acknowledged');
   };

   const handleAcknowledgeAll = () => {
      // Acknowledging alarms is `monitoring` activity, not a UI click — log it
      // as ACKNOWLEDGED_ALARM so it lands in the right activity state.
      alarmSystem.acknowledgeAll();
      EventLogger.alarmAcknowledged('all-alarms', COMPONENTS.PATIENT_MONITOR);
      // Record to PatientRecord
      alarmSystem.activeAlarms.forEach(alarmKey => {
         noted('alarm', alarmKey.replace('_', ' ').toUpperCase(), 'alarm_fired', 'acknowledged');
      });
   };

   const handleSnoozeAlarm = (alarmKey) => {
      alarmSystem.snoozeAlarm(alarmKey);
      EventLogger.alarmSilenced(alarmKey, COMPONENTS.PATIENT_MONITOR);
   };

   // Internal Physics State
   const physics = useRef({
      phase: 0.0,      // 0.0 to 1.0 (cardiac cycle position)
      respPhase: 0.0,  // 0.0 to 1.0 (respiratory cycle)
      lastBeatTime: 0,
      nextBeatDuration: 750, // ms
      pvcChance: 0.0,  // Dynamic probability
   });

   // --- Animation Loop ---
   useEffect(() => {
      let animationId;
      let lastTime = performance.now();

      const loop = (time) => {
         const dt = time - lastTime;
         lastTime = time;

         // Case over → the traces hold their last frame (a frozen monitor
         // reads as "ended"; a scrolling flat line reads as "dead").
         if (isPlaying && !caseEnded) {
            updateSimulation(dt);
            drawWaveforms();
         }

         animationId = requestAnimationFrame(loop);
      };

      animationId = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(animationId);
   }, [isPlaying, params, rhythm, conditions, caseEnded]);

   // --- Physics Update ---
   // Drives the simulation with a fixed-timestep accumulator at SAMPLE_RATE_HZ
   // (250 Hz), decoupled from rAF (~60 Hz). This is what stops the QRS from
   // aliasing into a stubby triangle at high heart rates.
   const updateSimulation = (dt) => {
      const p = physics.current;
      p.sampleAccum = (p.sampleAccum || 0) + dt;
      // Cap accumulator to avoid pathological catch-up after a stalled tab
      if (p.sampleAccum > 200) p.sampleAccum = 200;
      while (p.sampleAccum >= SAMPLE_INTERVAL_MS) {
         p.sampleAccum -= SAMPLE_INTERVAL_MS;
         stepSample(SAMPLE_INTERVAL_MS);
      }
   };

   const stepSample = (dt) => {
      const p = physics.current;

      // 1. Cardiac phase
      let currentHR = params.hr;
      if (rhythm === 'VFib') currentHR = 0;
      if (rhythm === 'Asystole') currentHR = 0;

      let targetDuration = currentHR > 0 ? (60000 / currentHR) : 1000;
      if (rhythm === 'AFib') {
         // ±400ms RR jitter — clearly irregular at any base HR. Real AFib
         // RR variability often exceeds this.
         targetDuration = (60000 / params.hr) + (Math.random() * 800 - 400);
      }

      if (rhythm === 'Asystole') {
         p.phase = 0;
      } else if (rhythm === 'VFib') {
         p.phase += dt / 200;
         if (p.phase >= 1.0) p.phase -= 1.0;
      } else {
         p.phase += dt / p.nextBeatDuration;
         if (p.phase >= 1.0) {
            p.phase -= 1.0;
            p.nextBeatDuration = targetDuration;
            if (conditions.pvc && Math.random() < 0.15) {
               p.nextBeatDuration *= 0.6;
               p.isNextPVC = true;
            } else {
               p.isNextPVC = false;
            }
         }
      }

      // 2. Respiratory phase
      const respDuration = params.rr > 0 ? (60000 / params.rr) : 10000;
      p.respPhase += dt / respDuration;
      if (p.respPhase >= 1.0) p.respPhase -= 1.0;

      // 3. Generate samples
      const isPVC = p.isNextPVC;

      const ecgVal = GenerateECGRaw(p.phase, {
         stElev: conditions.stElev,
         tInv: conditions.tInv,
         wideQRS: conditions.wideQRS ? 1 : 0,
         noise: conditions.noise,
         hideP: rhythm === 'AFib' || rhythm === 'VTach',
         afibNoise: rhythm === 'AFib',
         isPVC,
         isVfib: rhythm === 'VFib',
         isAsystole: rhythm === 'Asystole',
         isVtach: rhythm === 'VTach',
         hr: currentHR
      });
      ecgBuffer.current.shift();
      ecgBuffer.current.push(ecgVal);

      let plethVal = 0;
      if (currentHR > 0) {
         const plethPhase = (p.phase - 0.1 + 1.0) % 1.0;
         const amp = currentHR > 140 ? 0.7 : 1.0;
         if (plethPhase < 0.2) {
            plethVal = Math.sin(plethPhase * 5 * Math.PI / 2) * amp;
         } else {
            const decay = 1 - ((plethPhase - 0.2) / 0.8);
            const notch = Math.exp(-Math.pow(plethPhase - 0.5, 2) / 0.005) * 0.15 * amp;
            plethVal = (decay * 0.8 + notch);
         }
      }
      plethVal *= (1 + 0.1 * Math.sin(p.respPhase * 2 * Math.PI));
      plethBuffer.current.shift();
      plethBuffer.current.push(plethVal);

      const respVal = Math.sin(p.respPhase * 2 * Math.PI);
      respBuffer.current.shift();
      respBuffer.current.push(respVal);
   };

   // Helper to switch rhythm and set appropriate defaults
   const handleRhythmChange = (r) => {
      updateRhythmWithOverride(r);
      const updates = {};

      switch (r) {
         case 'NSR':
            updates.hr = 80;
            updates.spo2 = 98;
            break;
         case 'AFib':
            updates.hr = 110; // Rapid ventricular response
            updates.spo2 = 95;
            break;
         // Sinus-morphology rhythms: only the rate distinguishes them on this
         // monitor, so seed a rate that matches the label.
         case 'Sinus Tachycardia':
            updates.hr = 120;
            break;
         case 'Sinus Bradycardia':
            updates.hr = 45;
            break;
         case 'Atrial Flutter':
            updates.hr = 150; // 2:1 conduction
            break;
         case 'SVT':
            updates.hr = 170;
            break;
         case 'VTach':
            updates.hr = 160;
            updates.spo2 = 88;
            updates.bpSys = 90; // Hypotension
            break;
         case 'VFib':
         case 'Asystole':
            // HR is 0 effectively
            break;
      }

      if (Object.keys(updates).length > 0) {
         setParams(p => ({ ...p, ...updates }));
         // Mark affected vitals as overridden (if tracking is enabled)
         if (caseBaseline && trackOverrides) {
            setOverriddenVitals(prev => new Set([...prev, ...Object.keys(updates)]));
         }
      }
   };

   // --- Drawing ---
   const drawWaveforms = () => {
      drawCanvas(ecgCanvasRef.current, ecgBuffer.current, '#00ff00', 2, 1);
      drawCanvas(plethCanvasRef.current, plethBuffer.current, '#0ea5e9', 1.5, 0.5); // Cyan
      drawCanvas(respCanvasRef.current, respBuffer.current, '#f59e0b', 1.5, 0); // Amber/Yellow
   };

   const drawCanvas = (canvas, data, color, lineWidth, gain) => {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;

      ctx.clearRect(0, 0, w, h);

      // Grid (faint)
      ctx.strokeStyle = '#333';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      // Vertical lines every 50px
      for (let x = 0; x < w; x += 50) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
      ctx.stroke();

      // Signal
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = 'round';
      ctx.beginPath();

      const step = w / data.length;
      // Auto-center baseline
      const baseline = h / 2;
      const scale = -(h * 0.4); // Negative to flip Y (up is positive voltage)

      for (let i = 0; i < data.length; i++) {
         const x = i * step;
         const y = baseline + (data[i] * scale * (gain || 1));
         if (i === 0) ctx.moveTo(x, y);
         else ctx.lineTo(x, y);
      }
      ctx.stroke();
   };

   // --- Resize Handler ---
   const containerRef = useRef(null);

   useEffect(() => {
      if (!containerRef.current) return;

      const handleResize = () => {
         [ecgCanvasRef, plethCanvasRef, respCanvasRef].forEach(ref => {
            if (ref.current) {
               const rect = ref.current.getBoundingClientRect();
               // Only update if dimensions differ significantly to avoid loops
               if (ref.current.width !== rect.width * 2 || ref.current.height !== rect.height * 2) {
                  ref.current.width = rect.width * 2;
                  ref.current.height = rect.height * 2;
               }
            }
         });
      };

      const observer = new ResizeObserver(() => {
         window.requestAnimationFrame(handleResize);
      });

      observer.observe(containerRef.current);
      handleResize(); // Initial

      return () => observer.disconnect();
   }, []);

   return (
      <div ref={containerRef} className="flex flex-col h-full bg-black text-gray-100 font-sans overflow-hidden select-none">

         {/* HEADER — three-zone grid. The middle column is a reserved dock
             for the Oyon capture pill: the pill itself stays mounted ONCE at
             App level (fixed overlay, centered over this monitor column) so
             room navigation never restarts the camera, and App.jsx publishes
             its live width as --oyon-pill-w. Reserving that width here means
             the pill always wins the space contest — the patient identity on
             the left truncates instead of sliding underneath it. */}
         <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4 py-3 bg-neutral-900 border-b border-neutral-800 shrink-0 z-20">
            {/* Patient identity moved onto the avatar panel (PatientVisual)
                where it labels the face it belongs to; the brand wordmark
                takes its old spot so the header leads with the app, not a
                name that duplicated the avatar caption. */}
            <div className="flex items-center gap-4 min-w-0">
               <div className="bg-neutral-800 p-2 rounded-md shrink-0">
                  <Monitor className="w-5 h-5 text-blue-400" />
               </div>
               <VersionBadge />
            </div>

            {/* Dock slot for the App-level Oyon pill — width tracks the pill
                via --oyon-pill-w (0 when the pill isn't rendered). */}
            <div aria-hidden="true" style={{ width: 'var(--oyon-pill-w, 0px)' }} />

            <div className="flex items-center gap-3 justify-self-end">
               {caseEnded && (
                  <span
                     data-testid="monitor-case-ended"
                     className="inline-flex items-center px-2 py-1 rounded-md bg-neutral-800 border border-neutral-600 text-[11px] font-semibold uppercase tracking-wide text-amber-300"
                  >
                     {t('case_ended_frozen')}
                  </span>
               )}
               {/* Session Timer */}
               {monitorSettings.showTimer && (
                  <div className="text-center mr-2 px-3 py-1 bg-neutral-800 rounded-lg">
                     {/* Test hook. The rendered value is formatted for humans
                         (m:ss) and the label is translated, so a spec reading
                         either is parsing presentation. `data-elapsed-seconds`
                         is the number the clock is actually derived from. */}
                     <div
                         data-testid="session-clock"
                         data-elapsed-seconds={elapsedTime}
                         className="text-lg font-mono font-bold text-green-400"
                     >{formatElapsedTime(elapsedTime)}</div>
                     <div className="text-[10px] text-neutral-500 uppercase tracking-wide">{t('session_time')}</div>
                  </div>
               )}
               <div className="text-right mr-4 hidden md:block">
                  <div className="text-sm font-bold text-neutral-300">{formatTime(new Date())}</div>
                  <div className="text-xs text-neutral-500">{formatDate(new Date())}</div>
               </div>

               {/* The control at the centre of ISSUE-0021. It had no accessible
                   name at all — an icon-only button the screen reader announced
                   as "button", and nothing a test could address by role. */}
               <button
                  onClick={togglePlaying}
                  aria-label={isPlaying ? t('pause_simulation') : t('resume_simulation')}
                  title={isPlaying ? t('pause_simulation') : t('resume_simulation')}
                  className={`p-2 rounded-full transition-colors ${isPlaying ? 'bg-neutral-800 text-neutral-400 hover:bg-neutral-700' : 'bg-green-900/40 text-green-400 animate-pulse'}`}
               >
                  {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
               </button>

               <button
                  onClick={() => handleControlsOpen('alarms')}
                  data-testid="monitor-alarm-bell"
                  data-active-count={alarmSystem.activeAlarms.length}
                  className={`p-2 rounded-full transition-colors relative ${alarmSystem.activeAlarms.length > 0 ? 'bg-red-900/40 text-red-500 animate-pulse' : 'bg-neutral-800 text-neutral-400'}`}
                  title={t('alarms')}
               >
                  <Bell className="w-5 h-5" />
                  {alarmSystem.activeAlarms.length > 0 && (
                     <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center font-bold">
                        {alarmSystem.activeAlarms.length}
                     </span>
                  )}
               </button>

               {/* The gear is admin-only. Non-admins have exactly one drawer
                   tab ('alarms'), already reachable via the bell — rendering
                   the gear too gave students two buttons opening a
                   byte-identical panel (bug report 2.9.15 #17; the earlier
                   explicit-tab fix for bug 04.06.2026 #3 only helped admins).
                   For admins the gear opens on the first real tab, 'rhythm',
                   so it never inherits a stale activeTab. */}
               {isAdmin && (
                  <button
                     onClick={() => handleControlsOpen('rhythm')}
                     className={`p-2 rounded-md transition-colors shadow-lg relative ${
                        savedSettings
                           ? 'bg-purple-600 hover:bg-purple-500 text-white shadow-purple-900/20'
                           : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-900/20'
                     }`}
                     title={savedSettings ? t('monitor_settings_custom') : t('monitor_settings')}
                  >
                     <Settings className="w-5 h-5" />
                     {savedSettings && (
                        <span className="absolute -top-1 -right-1 w-3 h-3 bg-green-500 rounded-full border-2 border-neutral-900"></span>
                     )}
                  </button>
               )}
            </div>
         </div>

         {/* MAIN LAYOUT */}
         <div className="flex flex-1 relative overflow-hidden">

            {/* WAVEFORMS (LEFT) — min-w-0 so nothing inside (an alarm row,
                say) can widen it at the vital-sign column's expense (PRV-36). */}
            <div className="flex-1 min-w-0 flex flex-col bg-black relative">

               {/* Channel 1: ECG — a gaze attention target (AoiRegion), so
                   analytics can answer "was the trainee watching the trace?"
                   via aoi_dwell_ms.ecg_trace. Same div, same layout. */}
               {/* Below `lg` the monitor shares the screen's height with the
                   chat column instead of owning the full viewport, so the
                   three traces have to fit in roughly half of it. 96px still
                   resolves a QRS complex; the 160px floor would push the
                   third channel off the bottom. */}
               <AoiRegion id="ecg_trace" className="h-32 min-h-[160px] max-lg:h-24 max-lg:min-h-[96px] border-b border-neutral-800/50 relative group">
                  <div className="absolute top-2 left-3 z-10 font-mono text-sm font-bold text-green-500 select-none">
                     II <span className="text-xs font-normal opacity-70 ml-1">1mV</span>
                  </div>
                  <canvas ref={ecgCanvasRef} data-testid="monitor-trace-ecg" className="w-full h-full block" />
                  <div className="absolute right-0 top-0 bottom-0 w-32 bg-gradient-to-l from-black via-transparent to-transparent pointer-events-none" />
               </AoiRegion>

               {/* Channel 2: PLETH */}
               <div className="h-32 max-lg:h-24 border-b border-neutral-800/50 relative">
                  <div className="absolute top-2 left-3 z-10 font-mono text-sm font-bold text-sky-500 select-none">
                     PLETH
                  </div>
                  <canvas ref={plethCanvasRef} data-testid="monitor-trace-pleth" className="w-full h-full block" />
               </div>

               {/* Channel 3: RESP */}
               <div className="h-32 max-lg:h-24 border-b border-neutral-800/50 relative">
                  <div className="absolute top-2 left-3 z-10 font-mono text-sm font-bold text-amber-500 select-none">
                     RESP <span className="text-xs font-normal opacity-70 ml-1">Imp</span>
                  </div>
                  <canvas ref={respCanvasRef} data-testid="monitor-trace-resp" className="w-full h-full block" />
               </div>

               {/* Active clinical alarms — render directly below RESP. Each
                   row shows the alarm message with an Acknowledge button. */}
               {/* At lg+: alarms and the treatment summary scroll together
                   in the free space under the traces. The bottom MARGIN (not
                   padding) makes the scroll viewport itself stop above the
                   band the App-level order buttons float in — five alarm rows
                   pushed the summary under them (PRV-36 live check). Below lg
                   the column is already full; there the rows keep their
                   natural height. */}
               <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:mb-20">
                  <InlineClinicalAlarms />

                  {/* At the foot of the 256px vitals column the treatment
                      summary had ~33px left at 1440x900 and its effect lines sat
                      below the fold behind the Diag pill (QA 2026-10-04,
                      PRV-36). The waveform column has the room. */}
                  <div className="max-lg:hidden px-3 pt-3">
                     <TreatmentEffectsSummary effects={treatmentEffects} />
                  </div>
               </div>

            </div>

            {/* VITALS (RIGHT SIDEBAR) — a gaze attention target (AoiRegion):
                dwell on the numeric HR/SpO2/NIBP/RESP/TEMP column lands in
                aoi_dwell_ms.vitals_values. Same div, same layout. */}
            {/* Every box below carries `shrink-0`. Without it they are flex
                children that shrink when the column is shorter than their
                combined height — and because each box clips its own content,
                the reading inside silently loses its top half rather than the
                column scrolling. Measured at 25px instead of 96px on an iPad
                in portrait; the same squeeze happens on any short window. */}
            <AoiRegion id="vitals_values" className="w-64 bg-neutral-900/50 backdrop-blur-sm border-l border-neutral-800 flex flex-col shrink-0 overflow-y-auto">

               {/* HR Box */}
               <div data-testid="vital-hr" data-value={displayVitals.hr} className="h-24 shrink-0 border-b border-neutral-800 p-3 flex flex-col justify-center relative overflow-hidden">
                  <div className="absolute top-1.5 left-3 text-green-500 font-bold text-xs flex items-center gap-1">
                     <Heart className="w-3 h-3" /> HR
                  </div>
                  <div className="text-right relative z-10">
                     <div className={`text-5xl font-mono font-bold tracking-tighter leading-none ${rhythm === 'Asystole' ? 'text-red-500' : 'text-green-500'}`}>
                        {rhythm === 'Asystole' || rhythm === 'VFib' ? '---' : displayVitals.hr}
                     </div>
                     <div className="text-neutral-500 text-[10px] mt-0.5">bpm</div>
                  </div>
               </div>

               {/* SpO2 Box */}
               <div data-testid="vital-spo2" data-value={displayVitals.spo2} className="h-32 max-lg:h-24 max-lg:p-3 shrink-0 border-b border-neutral-800 p-4 flex flex-col justify-center relative">
                  <div className="absolute top-2 left-3 text-sky-500 font-bold text-sm">SpO2</div>
                  <div className="text-right">
                     <div className="text-5xl font-mono font-bold tracking-tighter text-sky-500">
                        {displayVitals.spo2}<span className="text-2xl opacity-50">%</span>
                     </div>
                  </div>
                  {/* Signal Quality Bar */}
                  <div className="absolute bottom-3 left-4 right-4 h-1 bg-neutral-800 rounded overflow-hidden">
                     <div className="h-full bg-sky-600 w-[90%]" />
                  </div>
               </div>

               {/* NIBP Box */}
               <div data-testid="vital-nibp" data-value={`${displayVitals.bpSys}/${displayVitals.bpDia}`} className="h-32 max-lg:h-24 max-lg:p-3 shrink-0 border-b border-neutral-800 p-4 flex flex-col justify-center relative">
                  <div className="absolute top-2 left-3 text-red-500 font-bold text-sm">NIBP</div>
                  <div className="text-right mt-2">
                     <div className="text-4xl font-mono font-bold tracking-tighter text-red-100 leading-none">
                        {displayVitals.bpSys}/{displayVitals.bpDia}
                     </div>
                     <div className="text-red-400 text-sm mt-1 font-mono">
                        ({Math.round((displayVitals.bpSys + 2 * displayVitals.bpDia) / 3)}) <span className="text-neutral-500 text-[10px] font-sans">mmHg</span>
                     </div>
                  </div>
                  <div className="absolute bottom-2 left-3 text-[10px] text-neutral-500">
                     {/* UI test review 2.9.108 #24: this line used to end
                         in a hardcoded clock time — a fake wall clock that
                         never moved and contradicted every other readout on
                         the panel. There is no
                         per-cuff measurement timestamp in the model to put
                         here (the NIBP numbers come from the same
                         continuous simulation as the rest), and echoing the
                         session clock would just print the timer that
                         already sits in the header. So the cycle mode
                         stands alone and nothing is invented. */}
                     {t('nibp_cycle_auto', { minutes: 15 })}
                  </div>
               </div>

               {/* RESP Box */}
               <div data-testid="vital-rr" data-value={displayVitals.rr} className="h-32 max-lg:h-24 max-lg:p-3 shrink-0 border-b border-neutral-800 p-4 flex flex-col justify-center relative">
                  <div className="absolute top-2 left-3 text-amber-500 font-bold text-sm">RESP</div>
                  <div className="text-right">
                     <div className="text-5xl font-mono font-bold tracking-tighter text-amber-500">
                        {displayVitals.rr}
                     </div>
                     <div className="text-neutral-500 text-xs">rpm</div>
                  </div>
               </div>

               {/* Temperature Box */}
               <div data-testid="vital-temp" data-value={displayVitals.temp} className="h-32 max-lg:h-24 max-lg:p-3 shrink-0 border-b border-neutral-800 p-4 flex flex-col justify-center relative">
                  <div className="absolute top-2 left-3 text-orange-500 font-bold text-sm">TEMP</div>
                  <div className="text-right">
                     <div className="text-4xl font-mono font-bold tracking-tighter text-orange-100">
                        {formatNumber(displayVitals.temp, ONE_DECIMAL) || formatNumber(37, ONE_DECIMAL)}
                     </div>
                     <div className="text-neutral-500 text-xs">°C</div>
                  </div>
                  <div className="absolute bottom-2 left-3 text-[10px] text-neutral-500">
                     {t('temp_site_core')} • <span className="text-neutral-300">{t('temp_site_esophageal')}</span>
                  </div>
               </div>

               {/* EtCO2 Box */}
               <div data-testid="vital-etco2" data-value={displayVitals.etco2 || 38} className="h-24 shrink-0 border-b border-neutral-800 p-3 flex flex-col justify-center relative">
                  <div className="absolute top-1.5 left-3 text-yellow-500 font-bold text-xs">EtCO<sub className="text-[9px]">2</sub></div>
                  <div className="text-right">
                     <div className="text-4xl font-mono font-bold tracking-tighter leading-none text-yellow-500">
                        {displayVitals.etco2 || 38}
                     </div>
                     <div className="text-neutral-500 text-[10px] mt-0.5">mmHg</div>
                  </div>
               </div>

               {/* Treatment effects — here only below `lg`; wider, it sits
                   under the alarm rows in the waveform column (PRV-36). */}
               <div className="lg:hidden">
                  <TreatmentEffectsSummary effects={treatmentEffects} />
               </div>

            </AoiRegion>
         </div>

         {/* CONTROLS OVERLAY (DRAWER) — `inert` while closed: slid off
             screen it still held two Tab stops, and keyboard focus vanished
             into it (QA 2026-10-04, PRV-31). */}
         <div
            role="dialog"
            aria-modal="false"
            aria-labelledby="monitor-controls-title"
            inert={!controlsOpen}
            aria-hidden={!controlsOpen}
            className={`fixed inset-y-0 right-0 w-96 bg-neutral-900 border-l border-neutral-700 shadow-2xl transform transition-transform duration-300 ease-out z-50 flex flex-col ${controlsOpen ? 'translate-x-0' : 'translate-x-full'}`}
         >
            <div className="flex items-center justify-between p-4 border-b border-neutral-800 bg-neutral-800">
               <h2 id="monitor-controls-title" className="text-white font-bold text-lg flex items-center gap-2">
                  <Settings className="w-5 h-5 text-blue-500" aria-hidden="true" />
                  {t('simulator_controls')}
               </h2>
               <button type="button" onClick={handleControlsClose} aria-label={t('close_controls')} className="text-neutral-400 hover:text-white">
                  <X className="w-6 h-6" aria-hidden="true" />
               </button>
            </div>

            {/* Tabs - Students only see alarms tab */}
            {/* Wraps instead of scrolling: five uppercase tabs did not fit the
                384px drawer, and the last one (LABS) sat half off the edge
                behind a scrollbar nobody saw (QA 2026-10-04, PRV-36). */}
            <div role="tablist" aria-label={t('simulator_controls')} className="flex flex-wrap gap-1 p-1 bg-neutral-900 border-b border-neutral-800">
               {(isAdmin ? ['rhythm', 'vitals', 'scenarios', 'alarms', 'labs'] : ['alarms']).map(tab => (
                  <button
                     key={tab}
                     type="button"
                     role="tab"
                     aria-selected={activeTab === tab}
                     onClick={() => handleTabChange(tab)}
                     className={`flex-auto py-2 px-2 text-xs font-bold uppercase tracking-wide rounded-md transition-colors whitespace-nowrap ${activeTab === tab ? 'bg-neutral-800 text-white' : 'text-neutral-500 hover:text-neutral-300'}`}
                  >
                     {t(TAB_KEYS[tab])}
                  </button>
               ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-6">

               {activeTab === 'scenarios' && (
                  <div className="space-y-6">
                     <div className="bg-neutral-800/50 p-4 rounded-lg border border-neutral-800">
                        <div className="flex justify-between items-center mb-4">
                           <h3 className="text-white font-bold flex items-center gap-2">
                              <FileJson className="w-5 h-5 text-purple-500" />
                              {t('scenarios')}
                           </h3>
                           <div className="text-xs font-mono text-neutral-400">
                              {scenarioTime}s
                           </div>
                        </div>

                        {activeScenario && (
                           <div className="mb-4 space-y-3">
                              <div className="flex items-center gap-2 bg-black/40 p-2 rounded">
                                 <button
                                    onClick={toggleScenarioPlayingAnchored}
                                    className={`p-2 rounded-full ${scenarioPlaying ? 'bg-red-500/20 text-red-500' : 'bg-green-500/20 text-green-500'}`}
                                    aria-label={scenarioPlaying ? t('pause_scenario') : t('resume_scenario')}
                                    title={scenarioPlaying ? t('pause_scenario') : t('resume_scenario')}
                                 >
                                    {scenarioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                                 </button>
                                 <div className="flex-1">
                                    <div className="text-xs text-neutral-400 uppercase">{t('current')}</div>
                                    <div className="text-sm font-bold text-white max-w-[150px] truncate">
                                       {scenarioList.find(s => s.id === activeScenario)?.name}
                                    </div>
                                 </div>
                                 <button
                                    onClick={() => applyScenarioAnchor(null)}
                                    className="text-xs text-neutral-500 hover:text-white underline"
                                 >
                                    {t('stop_reset')}
                                 </button>
                              </div>

                              {/* Manual Step Triggers */}
                              <div className="bg-neutral-900/50 p-3 rounded border border-neutral-700">
                                 <div className="text-xs font-bold text-neutral-400 uppercase mb-2">{t('manual_controls')}</div>
                                 <div className="space-y-2">
                                    {(() => {
                                       const scenario = scenarioList.find(s => s.id === activeScenario);
                                       if (!scenario || !scenario.timeline) return null;
                                       
                                       return scenario.timeline.map((step, index) => {
                                          const isCurrentStep = scenarioTime >= step.time && 
                                             (index === scenario.timeline.length - 1 || scenarioTime < scenario.timeline[index + 1]?.time);
                                          
                                          return (
                                             <button
                                                key={index}
                                                onClick={() => {
                                                   setScenarioTime(step.time);
                                                   // Apply step immediately
                                                   if (step.rhythm) setRhythm(canonicalRhythm(step.rhythm));
                                                   if (step.params) {
                                                      setParams(p => ({ ...p, ...step.params }));
                                                   }
                                                   if (step.conditions) {
                                                      setConditions(c => ({ ...c, ...step.conditions }));
                                                   }
                                                   // The dedicated verb the old comment said this lacked.
                                                   EventLogger.scenarioStepJumped(
                                                      scenario.id ?? scenario.name, index, step.label || `Step ${index + 1}`,
                                                      { scenarioName: scenario.name, time: step.time, rhythm: step.rhythm ?? null },
                                                      COMPONENTS.PATIENT_MONITOR,
                                                   );
                                                }}
                                                className={`w-full text-left p-2 rounded text-xs transition-colors ${
                                                   isCurrentStep 
                                                      ? 'bg-blue-900/40 border border-blue-500/50 text-blue-300' 
                                                      : 'bg-neutral-800/50 hover:bg-neutral-700 text-neutral-300'
                                                }`}
                                             >
                                                <div className="flex items-center justify-between">
                                                   <span className="font-mono">{Math.floor(step.time / 60)}:{(step.time % 60).toString().padStart(2, '0')}</span>
                                                   {isCurrentStep && <span className="text-[10px] px-2 py-0.5 bg-blue-600 rounded">{t('active_badge')}</span>}
                                                </div>
                                                <div className="text-neutral-400 mt-1">{step.label || t('step_n', { n: index + 1 })}</div>
                                             </button>
                                          );
                                       });
                                    })()}
                                 </div>
                              </div>
                           </div>
                        )}

                        {/* Custom Trend Button */}
                        {!showBuilder ? (
                           <button
                              onClick={() => setShowBuilder(true)}
                              className="w-full py-3 mb-4 rounded border-2 border-dashed border-neutral-700 text-neutral-400 font-bold text-sm uppercase hover:bg-neutral-800 hover:border-neutral-500 transition-all flex items-center justify-center gap-2"
                           >
                              <Settings className="w-4 h-4" /> {t('build_custom_trend')}
                           </button>
                        ) : (
                           <div className="mb-4 bg-neutral-900 border border-neutral-700 p-3 rounded-md space-y-3 animate-in fade-in slide-in-from-top-2">
                              <div className="flex justify-between items-center text-xs font-bold text-neutral-400 uppercase">
                                 <span>{t('target_values')}</span>
                                 <button onClick={() => setShowBuilder(false)}><X className="w-4 h-4" /></button>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                 <div className="space-y-1">
                                    <label className="text-[10px] text-neutral-500">HR (bpm)</label>
                                    <input type="number"
                                       value={trendTarget.hr}
                                       onChange={e => setTrendTarget({ ...trendTarget, hr: parseInt(e.target.value) })}
                                       className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-sm text-green-500 font-mono"
                                    />
                                 </div>
                                 <div className="space-y-1">
                                    <label className="text-[10px] text-neutral-500">SpO2 (%)</label>
                                    <input type="number"
                                       value={trendTarget.spo2}
                                       onChange={e => setTrendTarget({ ...trendTarget, spo2: parseInt(e.target.value) })}
                                       className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-sm text-sky-500 font-mono"
                                    />
                                 </div>
                                 <div className="space-y-1">
                                    <label className="text-[10px] text-neutral-500">{t('bp_sys_label')}</label>
                                    <input type="number"
                                       value={trendTarget.bpSys}
                                       onChange={e => setTrendTarget({ ...trendTarget, bpSys: parseInt(e.target.value) })}
                                       className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-sm text-red-400 font-mono"
                                    />
                                 </div>
                                 <div className="space-y-1">
                                    <label className="text-[10px] text-neutral-500">{t('bp_dia_label')}</label>
                                    <input type="number"
                                       value={trendTarget.bpDia}
                                       onChange={e => setTrendTarget({ ...trendTarget, bpDia: parseInt(e.target.value) })}
                                       className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-sm text-red-500 font-mono"
                                    />
                                 </div>
                              </div>
                              <div className="space-y-1 pt-2 border-t border-neutral-800">
                                 <div className="flex justify-between">
                                    <label className="text-[10px] text-neutral-500">{t('trend_duration')}</label>
                                    <span className="text-[10px] text-blue-400 font-mono font-bold">
                                       {(trendTarget.duration / 60).toFixed(1)} min
                                    </span>
                                 </div>
                                 <div className="flex items-center gap-2">
                                    <span className="text-[10px] text-neutral-600">1m</span>
                                    <input type="range" min="1" max="60" step="1"
                                       value={trendTarget.duration / 60}
                                       onChange={e => setTrendTarget({ ...trendTarget, duration: parseFloat(e.target.value) * 60 })}
                                       className="flex-1 h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                                    />
                                    <span className="text-[10px] text-neutral-600">60m</span>
                                 </div>
                              </div>
                              <button
                                 onClick={runCustomTrend}
                                 className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold uppercase rounded shadow-lg shadow-blue-900/20"
                              >
                                 {t('start_trend')}
                              </button>
                           </div>
                        )}

                        <div className="space-y-2">
                           {scenarioList.map(s => (
                              <button
                                 key={s.id}
                                 onClick={() => {
                                    if (activeScenario === s.id) return;
                                    startScenarioAnchored(s.id);
                                 }}
                                 className={`w-full text-left p-3 rounded-md border text-sm transition-all ${activeScenario === s.id ? 'bg-purple-900/30 border-purple-500 text-white' : 'bg-neutral-800 border-neutral-700 text-neutral-400 hover:border-neutral-500'}`}
                              >
                                 <div className="font-bold">{s.name}</div>
                                 <div className="text-xs opacity-70 mt-1">{s.description}</div>
                              </button>
                           ))}
                        </div>
                     </div>
                  </div>
               )}

               {activeTab === 'rhythm' && (
                  <div className="space-y-6">
                     {/* Override indicator */}
                     {trackOverrides && caseBaselineRhythm && overriddenVitals.has('rhythm') && (
                        <div className="flex items-center justify-between p-2 rounded-lg bg-orange-900/30 border border-orange-700/50">
                           <div className="flex items-center gap-2">
                              <Pencil className="w-4 h-4 text-orange-400" />
                              <span className="text-xs text-orange-300">{t('rhythm_overridden')}</span>
                           </div>
                           <button
                              onClick={() => {
                                 setRhythm(caseBaselineRhythm);
                                 setOverriddenVitals(prev => {
                                    const next = new Set(prev);
                                    next.delete('rhythm');
                                    return next;
                                 });
                              }}
                              className="text-xs px-2 py-1 bg-orange-600 hover:bg-orange-500 text-white rounded font-bold"
                           >
                              {t('reset_rhythm')}
                           </button>
                        </div>
                     )}

                     {/* Rhythm Select - Admin Only */}
                     {isAdmin && (
                        <div className="space-y-2">
                           <label className="text-xs font-bold text-neutral-500 uppercase">{t('primary_rhythm')}</label>
                           {/* Unknown rhythm strings are kept verbatim by the server (non-breaking
                               policy: canonicalise-or-keep + warning). The engine renders them as
                               sinus at the given HR — make that visible instead of silent. */}
                           {rhythm && !RHYTHM_IDS.includes(rhythm) && (
                              <div className="text-xs text-amber-300 bg-amber-900/20 border border-amber-700/40 rounded px-2 py-1" role="status">
                                 {t('rhythm_unrecognised', { value: rhythm })}
                              </div>
                           )}
                           <div className="grid grid-cols-2 gap-2">
                              {RHYTHM_IDS.map(r => (
                                 <button
                                    key={r}
                                    onClick={() => handleRhythmChange(r)}
                                    className={`px-4 py-3 rounded-md text-left text-sm font-bold border transition-all ${rhythm === r ? 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-900/50' : 'bg-neutral-800 border-neutral-700 text-neutral-400 hover:border-neutral-600'}`}
                                 >
                                    {t(RHYTHM_KEYS[r])}
                                 </button>
                              ))}
                           </div>
                        </div>
                     )}

                     {/* ECG Pattern Presets - Admin Only */}
                     {isAdmin && (
                     <div className="space-y-2">
                        <label className="text-xs font-bold text-neutral-500 uppercase">{t('ecg_pattern_presets')}</label>
                        <select
                           aria-label={t('ecg_pattern_presets')}
                           onChange={(e) => {
                              const pattern = e.target.value;
                              switch(pattern) {
                                 case 'normal':
                                    updateConditionsWithOverride({ pvc: false, stElev: 0, tInv: false, wideQRS: false, noise: 0 });
                                    updateVitalWithOverride('hr', 75);
                                    updateRhythmWithOverride('NSR');
                                    break;
                                 case 'stemi':
                                    updateConditionsWithOverride({ pvc: false, stElev: 2, tInv: false, wideQRS: false, noise: 0 });
                                    updateVitalWithOverride('hr', 95);
                                    updateRhythmWithOverride('NSR');
                                    break;
                                 case 'nstemi':
                                    updateConditionsWithOverride({ pvc: false, stElev: -1, tInv: true, wideQRS: false, noise: 0 });
                                    updateVitalWithOverride('hr', 88);
                                    updateRhythmWithOverride('NSR');
                                    break;
                                 case 'angina':
                                    updateConditionsWithOverride({ pvc: false, stElev: -0.5, tInv: false, wideQRS: false, noise: 0 });
                                    updateVitalWithOverride('hr', 92);
                                    updateRhythmWithOverride('NSR');
                                    break;
                                 case 'hyperkalemia':
                                    updateConditionsWithOverride({ pvc: false, stElev: 0, tInv: false, wideQRS: true, noise: 0 });
                                    updateVitalWithOverride('hr', 70);
                                    updateRhythmWithOverride('NSR');
                                    break;
                                 case 'hypokalemia':
                                    updateConditionsWithOverride({ pvc: false, stElev: -0.5, tInv: true, wideQRS: false, noise: 0 });
                                    updateVitalWithOverride('hr', 82);
                                    updateRhythmWithOverride('NSR');
                                    break;
                                 case 'pericarditis':
                                    updateConditionsWithOverride({ pvc: false, stElev: 1, tInv: false, wideQRS: false, noise: 0 });
                                    updateVitalWithOverride('hr', 88);
                                    updateRhythmWithOverride('NSR');
                                    break;
                                 case 'lbbb':
                                    updateConditionsWithOverride({ pvc: false, stElev: 0, tInv: false, wideQRS: true, noise: 0 });
                                    updateVitalWithOverride('hr', 78);
                                    updateRhythmWithOverride('NSR');
                                    break;
                                 case 'pvcs':
                                    updateConditionsWithOverride({ pvc: true, stElev: 0, tInv: false, wideQRS: false, noise: 0 });
                                    updateVitalWithOverride('hr', 85);
                                    updateRhythmWithOverride('NSR');
                                    break;
                                 case 'vtach':
                                    updateConditionsWithOverride({ pvc: false, stElev: 0, tInv: false, wideQRS: true, noise: 0 });
                                    updateVitalWithOverride('hr', 160);
                                    updateRhythmWithOverride('VTach');
                                    break;
                                 case 'afib':
                                    updateConditionsWithOverride({ pvc: false, stElev: 0, tInv: false, wideQRS: false, noise: 0 });
                                    updateVitalWithOverride('hr', 110);
                                    updateRhythmWithOverride('AFib');
                                    break;
                              }
                              // Reset select
                              e.target.value = '';
                           }}
                           className="w-full bg-neutral-800 border border-neutral-700 rounded-md px-3 py-2.5 text-sm text-white"
                           defaultValue=""
                        >
                           <option value="" disabled>{t('pattern_select_placeholder')}</option>
                           <optgroup label={t('pattern_group_ischemia')}>
                              <option value="stemi">{t('pattern_stemi')}</option>
                              <option value="nstemi">{t('pattern_nstemi')}</option>
                              <option value="angina">{t('pattern_angina')}</option>
                           </optgroup>
                           <optgroup label={t('pattern_group_electrolyte')}>
                              <option value="hyperkalemia">{t('pattern_hyperkalemia')}</option>
                              <option value="hypokalemia">{t('pattern_hypokalemia')}</option>
                           </optgroup>
                           <optgroup label={t('pattern_group_structural')}>
                              <option value="pericarditis">{t('pattern_pericarditis')}</option>
                              <option value="lbbb">{t('pattern_lbbb')}</option>
                           </optgroup>
                           <optgroup label={t('pattern_group_arrhythmias')}>
                              <option value="pvcs">{t('pattern_pvcs')}</option>
                              <option value="afib">{t('pattern_afib')}</option>
                              <option value="vtach">{t('pattern_vtach')}</option>
                           </optgroup>
                           <optgroup label={t('pattern_group_normal')}>
                              <option value="normal">{t('pattern_normal')}</option>
                           </optgroup>
                        </select>
                     </div>
                     )}

                     {/* Ectopics & Noise - Admin Only */}
                     {isAdmin && (
                     <div className="space-y-2">
                        <label className="text-xs font-bold text-neutral-500 uppercase">{t('modifiers')}</label>
                        <div className="space-y-3 bg-neutral-800/50 p-3 rounded-lg border border-neutral-800">

                           <div className="flex items-center justify-between">
                              <span className="text-sm text-neutral-300">{t('pvcs_ectopics')}</span>
                              <button
                                 aria-label={t('pvcs_ectopics')}
                                 aria-pressed={conditions.pvc}
                                 onClick={() => updateConditionWithOverride('pvc', !conditions.pvc)}
                                 className={`w-12 h-6 rounded-full relative transition-colors ${conditions.pvc ? 'bg-green-600' : 'bg-neutral-700'}`}
                              >
                                 <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${conditions.pvc ? 'left-7' : 'left-1'}`} />
                              </button>
                           </div>

                           <div className="flex items-center justify-between">
                              <span className="text-sm text-neutral-300">{t('wide_qrs')}</span>
                              <button
                                 aria-label={t('wide_qrs')}
                                 aria-pressed={conditions.wideQRS}
                                 onClick={() => updateConditionWithOverride('wideQRS', !conditions.wideQRS)}
                                 className={`w-12 h-6 rounded-full relative transition-colors ${conditions.wideQRS ? 'bg-green-600' : 'bg-neutral-700'}`}
                              >
                                 <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${conditions.wideQRS ? 'left-7' : 'left-1'}`} />
                              </button>
                           </div>

                           <div className="space-y-1">
                              <div className="flex justify-between text-xs">
                                 <span className="text-neutral-400">{t('st_deviation')}</span>
                                 <span className={`font-mono ${Math.abs(conditions.stElev) >= 1 ? 'text-red-400' : 'text-blue-400'}`}>
                                    {conditions.stElev > 0 ? '+' : ''}{conditions.stElev} mm
                                    {Math.abs(conditions.stElev) >= 1 && <span className="ml-1">⚠️</span>}
                                 </span>
                              </div>
                              <input
                                 type="range" min="-3" max="3" step="0.25"
                                 value={conditions.stElev}
                                 aria-label={t('st_deviation')}
                                 onChange={(e) => updateConditionWithOverride('stElev', parseFloat(e.target.value))}
                                 className="w-full h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer"
                              />
                              <div className="text-[10px] text-neutral-600">
                                 {t('st_deviation_hint')}
                              </div>
                           </div>

                           <div className="space-y-1">
                              <div className="flex justify-between text-xs">
                                 <span className="text-neutral-400">{t('signal_noise')}</span>
                                 <span className="text-blue-400 font-mono">{conditions.noise}/10</span>
                              </div>
                              <input
                                 type="range" min="0" max="10" step="1"
                                 value={conditions.noise}
                                 aria-label={t('signal_noise')}
                                 onChange={(e) => updateConditionWithOverride('noise', parseInt(e.target.value))}
                                 className="w-full h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer"
                              />
                           </div>

                        </div>
                     </div>
                     )}

                  </div>
               )}

               {activeTab === 'vitals' && (
                  <div className="space-y-6">
                     {/* Override tracking toggle */}
                     <div className="flex items-center justify-between p-2 rounded-lg bg-neutral-800/50 border border-neutral-700">
                        <div className="flex items-center gap-2">
                           <span className="text-xs text-neutral-400">{t('track_overrides')}</span>
                        </div>
                        <button
                           onClick={() => {
                              setTrackOverrides(!trackOverrides);
                              if (trackOverrides) {
                                 // Turning off - clear existing overrides
                                 setOverriddenVitals(new Set());
                              }
                           }}
                           className={`relative w-10 h-5 rounded-full transition-colors ${trackOverrides ? 'bg-orange-600' : 'bg-neutral-600'}`}
                        >
                           <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${trackOverrides ? 'translate-x-5' : 'translate-x-0.5'}`} />
                        </button>
                     </div>

                     {/* Override indicator and reset buttons - only show when tracking */}
                     {trackOverrides && (
                        <div className={`flex items-center justify-between p-2 rounded-lg ${hasOverrides ? 'bg-orange-900/30 border border-orange-700/50' : 'bg-green-900/20 border border-green-700/30'}`}>
                           <div className="flex items-center gap-2">
                              {hasOverrides ? (
                                 <>
                                    <Pencil className="w-4 h-4 text-orange-400" />
                                    <span className="text-xs text-orange-300">{t('override_mode', { count: overriddenVitals.size })}</span>
                                 </>
                              ) : (
                                 <>
                                    <Activity className="w-4 h-4 text-green-400" />
                                    <span className="text-xs text-green-300">{caseBaseline ? t('using_case_vitals') : t('default_vitals')}</span>
                                 </>
                              )}
                           </div>
                           <div className="flex gap-2">
                              {hasOverrides && (
                                 <button
                                    onClick={() => setOverriddenVitals(new Set())}
                                    className="text-xs px-2 py-1 bg-neutral-600 hover:bg-neutral-500 text-white rounded"
                                    title={t('clear_flags_title')}
                                 >
                                    {t('clear_flags')}
                                 </button>
                              )}
                              {caseBaseline && (
                                 <button
                                    onClick={resetToCaseDefaults}
                                    className="text-xs px-2 py-1 bg-orange-600 hover:bg-orange-500 text-white rounded font-bold"
                                 >
                                    {t('reset_to_case')}
                                 </button>
                              )}
                           </div>
                        </div>
                     )}

                     {/* HR */}
                     <div className="space-y-2">
                        <div className="flex justify-between items-end">
                           <label className="text-xs font-bold text-neutral-500 uppercase flex items-center gap-1">
                              {t('heart_rate')}
                              {trackOverrides && overriddenVitals.has('hr') && <Pencil className="w-3 h-3 text-orange-400" />}
                           </label>
                           <span className="text-xl font-mono text-green-500 font-bold">{params.hr}</span>
                        </div>
                        <input
                           type="range" min="20" max="250"
                           value={params.hr}
                           onChange={(e) => updateVitalWithOverride('hr', parseInt(e.target.value))}
                           className="w-full h-2 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-green-500"
                        />
                     </div>

                     {/* SpO2 */}
                     <div className="space-y-2">
                        <div className="flex justify-between items-end">
                           <label className="text-xs font-bold text-neutral-500 uppercase flex items-center gap-1">
                              SpO2
                              {trackOverrides && overriddenVitals.has('spo2') && <Pencil className="w-3 h-3 text-orange-400" />}
                           </label>
                           <span className="text-xl font-mono text-sky-500 font-bold">{params.spo2}%</span>
                        </div>
                        <input
                           type="range" min="50" max="100"
                           value={params.spo2}
                           onChange={(e) => updateVitalWithOverride('spo2', parseInt(e.target.value))}
                           className="w-full h-2 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-sky-500"
                        />
                     </div>

                     {/* RR */}
                     <div className="space-y-2">
                        <div className="flex justify-between items-end">
                           <label className="text-xs font-bold text-neutral-500 uppercase flex items-center gap-1">
                              {t('resp_rate')}
                              {trackOverrides && overriddenVitals.has('rr') && <Pencil className="w-3 h-3 text-orange-400" />}
                           </label>
                           <span className="text-xl font-mono text-amber-500 font-bold">{params.rr}</span>
                        </div>
                        <input
                           type="range" min="0" max="60"
                           value={params.rr}
                           onChange={(e) => updateVitalWithOverride('rr', parseInt(e.target.value))}
                           className="w-full h-2 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
                        />
                     </div>

                     {/* BP */}
                     <div className="space-y-4 pt-4 border-t border-neutral-800">
                        <div className="space-y-2">
                           <div className="flex justify-between items-end">
                              <label className="text-xs font-bold text-neutral-500 uppercase flex items-center gap-1">
                                 {t('systolic_bp')}
                                 {trackOverrides && overriddenVitals.has('bpSys') && <Pencil className="w-3 h-3 text-orange-400" />}
                              </label>
                              <span className="text-lg font-mono text-red-400 font-bold">{params.bpSys}</span>
                           </div>
                           <input
                              type="range" min="50" max="250"
                              value={params.bpSys}
                              onChange={(e) => updateVitalWithOverride('bpSys', parseInt(e.target.value))}
                              className="w-full h-2 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-red-500"
                           />
                        </div>
                        <div className="space-y-2">
                           <div className="flex justify-between items-end">
                              <label className="text-xs font-bold text-neutral-500 uppercase flex items-center gap-1">
                                 {t('diastolic_bp')}
                                 {trackOverrides && overriddenVitals.has('bpDia') && <Pencil className="w-3 h-3 text-orange-400" />}
                              </label>
                              <span className="text-lg font-mono text-red-500 font-bold">{params.bpDia}</span>
                           </div>
                           <input
                              type="range" min="30" max="150"
                              value={params.bpDia}
                              onChange={(e) => updateVitalWithOverride('bpDia', parseInt(e.target.value))}
                              className="w-full h-2 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-red-500"
                           />
                        </div>
                     </div>

                     {/* Temp & EtCO2 */}
                     <div className="space-y-4 pt-4 border-t border-neutral-800">
                        <div className="space-y-2">
                           <div className="flex justify-between items-end">
                              <label className="text-xs font-bold text-neutral-500 uppercase flex items-center gap-1">
                                 {t('temperature')}
                                 {trackOverrides && overriddenVitals.has('temp') && <Pencil className="w-3 h-3 text-orange-400" />}
                              </label>
                              <span className="text-lg font-mono text-purple-400 font-bold">{formatNumber(params.temp, ONE_DECIMAL)} °C</span>
                           </div>
                           <input
                              type="range" min="32" max="42" step="0.1"
                              value={params.temp || 37}
                              onChange={(e) => updateVitalWithOverride('temp', parseFloat(e.target.value))}
                              className="w-full h-2 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-purple-500"
                           />
                        </div>
                        <div className="space-y-2">
                           <div className="flex justify-between items-end">
                              <label className="text-xs font-bold text-neutral-500 uppercase flex items-center gap-1">
                                 EtCO2
                                 {trackOverrides && overriddenVitals.has('etco2') && <Pencil className="w-3 h-3 text-orange-400" />}
                              </label>
                              <span className="text-lg font-mono text-yellow-400 font-bold">{params.etco2} mmHg</span>
                           </div>
                           <input
                              type="range" min="0" max="100"
                              value={params.etco2 || 38}
                              onChange={(e) => updateVitalWithOverride('etco2', parseInt(e.target.value))}
                              className="w-full h-2 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-yellow-500"
                           />
                        </div>
                     </div>

                  </div>
               )}

               {/* ALARMS TAB */}
               {activeTab === 'alarms' && (
                  <div className="space-y-6">
                     <div className="flex items-center justify-between mb-4">
                        <h3 className="text-white font-bold flex items-center gap-2">
                           <Bell className="w-5 h-5 text-red-500" />
                           {t('alarm_system')}
                        </h3>
                        <button
                           onClick={() => alarmSystem.setIsMuted(!alarmSystem.isMuted)}
                           className={`p-2 rounded-full ${alarmSystem.isMuted ? 'bg-red-900/40 text-red-500' : 'bg-green-900/40 text-green-500'}`}
                           title={alarmSystem.isMuted ? t('unmute_alarms') : t('mute_alarms')}
                        >
                           {alarmSystem.isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                        </button>
                     </div>

                     {/* Active Alarms */}
                     {alarmSystem.activeAlarms.length > 0 && (
                        <div className="space-y-2 mb-6">
                           <h4 className="text-sm font-semibold text-red-400">{t('active_alarms_count', { count: alarmSystem.activeAlarms.length })}</h4>
                           {alarmSystem.activeAlarms.map(alarmKey => (
                              <div key={alarmKey} className="bg-red-900/20 border border-red-700/50 rounded p-3 animate-pulse">
                                 <div className="text-sm text-white font-semibold mb-2">{alarmKey.replace('_', ' ').toUpperCase()}</div>
                                 <div className="flex gap-2">
                                    <button
                                       onClick={() => handleAcknowledgeAlarm(alarmKey)}
                                       className="flex-1 text-xs px-3 py-1.5 bg-green-700 hover:bg-green-600 text-white rounded"
                                    >
                                       {t('acknowledge')}
                                    </button>
                                    <button
                                       onClick={() => handleSnoozeAlarm(alarmKey)}
                                       className="flex-1 text-xs px-3 py-1.5 bg-yellow-700 hover:bg-yellow-600 text-white rounded"
                                    >
                                       {t('snooze_minutes', { minutes: alarmSystem.snoozeDuration })}
                                    </button>
                                 </div>
                              </div>
                           ))}
                           <div className="flex gap-2">
                              <button
                                 onClick={handleAcknowledgeAll}
                                 className="flex-1 py-2 bg-green-600 hover:bg-green-700 text-white rounded text-sm font-bold"
                              >
                                 {t('acknowledge_all')}
                              </button>
                              <button
                                 onClick={() => {
                                    // Snoozing alarms is `monitoring`, not navigation.
                                    alarmSystem.snoozeAll();
                                    EventLogger.alarmSilenced('all-alarms', COMPONENTS.PATIENT_MONITOR);
                                 }}
                                 className="flex-1 py-2 bg-yellow-600 hover:bg-yellow-700 text-white rounded text-sm font-bold"
                              >
                                 {t('snooze_all')}
                              </button>
                           </div>
                        </div>
                     )}

                     {/* Snooze Configuration */}
                     <div className="space-y-3 mb-6 bg-neutral-800/30 p-4 rounded-lg border border-neutral-700">
                        <h4 className="text-sm font-semibold text-yellow-400">{t('snooze_settings')}</h4>
                        <div className="flex items-center gap-3">
                           <label className="text-xs text-neutral-400">{t('duration_label')}</label>
                           <select
                              value={alarmSystem.snoozeDuration}
                              onChange={(e) => alarmSystem.setSnoozeDuration(parseInt(e.target.value))}
                              className="flex-1 bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-sm"
                           >
                              <option value="1">{t('n_minutes', { count: 1 })}</option>
                              <option value="2">{t('n_minutes', { count: 2 })}</option>
                              <option value="3">{t('n_minutes', { count: 3 })}</option>
                              <option value="5">{t('n_minutes', { count: 5 })}</option>
                              <option value="10">{t('n_minutes', { count: 10 })}</option>
                              <option value="15">{t('n_minutes', { count: 15 })}</option>
                           </select>
                        </div>
                     </div>

                     {/* Snoozed Alarms */}
                     {alarmSystem.snoozedAlarms && alarmSystem.snoozedAlarms.length > 0 && (
                        <div className="space-y-2 mb-6">
                           <h4 className="text-sm font-semibold text-yellow-400">{t('snoozed_alarms_count', { count: alarmSystem.snoozedAlarms.length })}</h4>
                           {alarmSystem.snoozedAlarms.map(({ key, _until, remaining }) => (
                              <div key={key} className="bg-yellow-900/20 border border-yellow-700/50 rounded p-3">
                                 <div className="flex items-center justify-between">
                                    <div>
                                       <div className="text-sm text-white font-semibold">{key.replace('_', ' ').toUpperCase()}</div>
                                       <div className="text-xs text-yellow-300 mt-1">
                                          {t('returns_in_mins', { count: remaining })}
                                       </div>
                                    </div>
                                    <div className="text-xs text-yellow-400">💤</div>
                                 </div>
                              </div>
                           ))}
                        </div>
                     )}

                     {/* Silenced (still abnormal) — clinician acked the alarm
                         but the vital is still out of range. Without this,
                         acked alarms vanish silently. Click to un-silence. */}
                     {alarmSystem.silencedAlarms && alarmSystem.silencedAlarms.length > 0 && (
                        <div className="space-y-2 mb-6">
                           <h4 className="text-sm font-semibold text-orange-400">
                              {t('silenced_still_abnormal_count', { count: alarmSystem.silencedAlarms.length })}
                           </h4>
                           <div className="flex flex-wrap gap-1.5">
                              {alarmSystem.silencedAlarms.map(({ key, vital, value, threshold, kind }) => (
                                 <button
                                    key={key}
                                    onClick={() => alarmSystem.unsilenceAlarm(key)}
                                    title={t('unsilence_title')}
                                    className="px-2 py-1 bg-orange-900/30 border border-orange-700/50 hover:bg-orange-900/50 rounded text-xs text-orange-200 transition-colors"
                                 >
                                    {vital.toUpperCase()} = {value} ({kind === 'low' ? '<' : '>'} {threshold})
                                 </button>
                              ))}
                           </div>
                        </div>
                     )}

                     {/* Alarm Thresholds - Admin Only */}
                     {isAdmin && (
                        <div className="space-y-4">
                           <h4 className="text-sm font-semibold text-neutral-300">{t('thresholds')}</h4>
                           {Object.entries(alarmSystem.thresholds).map(([vital, config]) => (
                              <div key={vital} className="bg-neutral-800/50 p-3 rounded-lg border border-neutral-800">
                                 <div className="flex items-center justify-between mb-2">
                                    <span className="text-sm font-bold text-white uppercase">{vital}</span>
                                    <button
                                       onClick={() => alarmSystem.updateThreshold(vital, config.low, config.high, !config.enabled)}
                                       className={`w-10 h-5 rounded-full relative transition-colors ${config.enabled ? 'bg-green-600' : 'bg-neutral-700'}`}
                                    >
                                       <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${config.enabled ? 'left-5' : 'left-0.5'}`} />
                                    </button>
                                 </div>
                                 {config.enabled && (
                                    <div className="space-y-2 text-xs">
                                       {config.low !== null && (
                                          <div>
                                             <label className="text-neutral-400">{t('low_label')} </label>
                                             <input
                                                type="number"
                                                value={config.low}
                                                onChange={(e) => alarmSystem.updateThreshold(vital, parseFloat(e.target.value), config.high, config.enabled)}
                                                className="ml-2 w-20 bg-neutral-700 border border-neutral-600 rounded px-2 py-1 text-white"
                                             />
                                          </div>
                                       )}
                                       {config.high !== null && (
                                          <div>
                                             <label className="text-neutral-400">{t('high_label')} </label>
                                             <input
                                                type="number"
                                                value={config.high}
                                                onChange={(e) => alarmSystem.updateThreshold(vital, config.low, parseFloat(e.target.value), config.enabled)}
                                                className="ml-2 w-20 bg-neutral-700 border border-neutral-600 rounded px-2 py-1 text-white"
                                             />
                                          </div>
                                       )}
                                    </div>
                                 )}
                              </div>
                           ))}
                        </div>
                     )}

                     {/* Save/Reset - Admin Only */}
                     {isAdmin && (
                        <div className="space-y-2 pt-4 border-t border-neutral-800">
                           <button
                              onClick={() => alarmSystem.saveConfig()}
                              className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-sm"
                           >
                              {t('save_alarm_config')}
                           </button>
                           <button
                              onClick={alarmSystem.resetToDefaults}
                              className="w-full py-2 bg-neutral-700 hover:bg-neutral-600 text-white rounded text-sm"
                           >
                              {t('reset_to_defaults')}
                           </button>
                        </div>
                     )}
                  </div>
               )}

               {/* LABS TAB */}
               {activeTab === 'labs' && sessionId && (
                  <div>
                     <LabValueEditor 
                        sessionId={sessionId}
                        caseId={caseData?.id}
                        onUpdate={(labId, newValue) => {
                           console.log(`Lab ${labId} updated to ${newValue}`);
                        }}
                     />
                  </div>
               )}

               {activeTab === 'labs' && !sessionId && (
                  <div className="text-center py-8 text-neutral-500">
                     <p>{t('start_session_to_edit_labs')}</p>
                  </div>
               )}

            </div>

            {/* Footer actions - Admin Only */}
            {isAdmin && (
               <div className="p-4 border-t border-neutral-800 bg-black/50 space-y-3">
                  {/* Settings Persistence Info */}
                  {savedSettings && (
                     <div className="text-xs text-neutral-500 bg-blue-900/20 border border-blue-700/30 rounded p-2">
                        <div className="flex items-center gap-2">
                           <Settings className="w-3 h-3" />
                           <span>{t('saved_settings_loaded')}</span>
                        </div>
                        <div className="text-[10px] mt-1 opacity-70">
                           {formatDateTime(savedSettings.savedAt)}
                        </div>
                     </div>
                  )}

                  {/* Save to Browser (localStorage) */}
                  <button
                     onClick={() => {
                        EventLogger.contentSaved(OBJECT_TYPES.MONITOR_PRESET, 'monitor_settings', 'Monitor settings', COMPONENTS.PATIENT_MONITOR);
                        if (saveSettings(rhythm, conditions, params)) {
                           toast.success(t('settings_saved_toast'));
                           window.location.reload();
                        } else {
                           toast.error(t('settings_save_failed_toast'));
                        }
                     }}
                     className="w-full py-3 rounded border border-green-700/50 bg-green-900/20 text-green-400 font-bold text-xs uppercase hover:bg-green-900/30 transition-colors flex items-center justify-center gap-2"
                  >
                     <Save className="w-4 h-4" />
                     {t('save_to_browser')}
                  </button>

                  {/* Export/Import Settings as JSON Files */}
                  <div className="grid grid-cols-2 gap-2">
                     <button
                        onClick={() => {
                           EventLogger.contentExported(OBJECT_TYPES.MONITOR_PRESET, 'monitor_settings', 'Monitor settings', COMPONENTS.PATIENT_MONITOR);
                           exportSettingsToJSON(rhythm, conditions, params);
                           toast.success(t('settings_exported_toast'));
                        }}
                        className="py-3 rounded border border-blue-700/50 bg-blue-900/20 text-blue-400 font-bold text-xs uppercase hover:bg-blue-900/30 transition-colors flex items-center justify-center gap-2"
                     >
                        <Download className="w-4 h-4" />
                        {t('export_json')}
                     </button>

                     <button
                        onClick={() => {
                           const input = document.createElement('input');
                           input.type = 'file';
                           input.accept = '.json';
                           input.onchange = async (e) => {
                              const file = e.target.files[0];
                              if (file) {
                                 try {
                                    await importSettingsFromJSON(file, setRhythm, setConditions, setParams);
                                    toast.success(t('settings_imported_toast'));
                                 } catch (err) {
                                    toast.error(t('settings_import_failed_toast', { error: err.message }));
                                 }
                              }
                           };
                           input.click();
                        }}
                        className="py-3 rounded border border-purple-700/50 bg-purple-900/20 text-purple-400 font-bold text-xs uppercase hover:bg-purple-900/30 transition-colors flex items-center justify-center gap-2"
                     >
                        <Upload className="w-4 h-4" />
                        {t('import_json')}
                     </button>
                  </div>

                  {/* Reset to Factory Defaults */}
                  <button
                     onClick={async () => {
                        const confirmed = await toast.confirm(t('reset_factory_confirm'), { title: t('reset_settings_title'), type: 'warning' });
                        if (confirmed) {
                           clearSavedSettings();
                           setRhythm(FACTORY_DEFAULTS.rhythm);
                           setParams(FACTORY_DEFAULTS.params);
                           setConditions(FACTORY_DEFAULTS.conditions);
                           toast.success(t('reset_factory_toast'));
                           window.location.reload();
                        }
                     }}
                     className="w-full py-3 rounded border border-neutral-700 text-neutral-400 font-bold text-xs uppercase hover:bg-neutral-800 transition-colors"
                  >
                     {t('reset_to_defaults')}
                  </button>

                  {/* Clear Saved Settings (only show if saved) */}
                  {savedSettings && (
                     <button
                        onClick={async () => {
                           const confirmed = await toast.confirm(t('clear_settings_confirm'), { title: t('clear_settings_title'), type: 'warning' });
                           if (confirmed) {
                              clearSavedSettings();
                              toast.success(t('settings_cleared_toast'));
                           }
                        }}
                        className="w-full py-2 rounded border border-red-700/50 bg-red-900/20 text-red-400 font-bold text-xs uppercase hover:bg-red-900/30 transition-colors"
                     >
                        {t('clear_saved_settings')}
                     </button>
                  )}
               </div>
            )}

         </div>

      </div>
   );
}

// The active-treatment effect summary (PRV-36: rendered in the waveform
// column at lg+, in the scrollable vitals column below it).
// One signed vital-sign change ("HR +25"), coloured by direction; nothing
// for a change of zero.
function EffectDelta({ label, value, unit = '' }) {
   if (!value) return null;
   return (
      <span
         data-testid="effect-delta"
         data-vital={label}
         data-value={value}
         className={value > 0 ? 'text-green-400' : 'text-red-400'}
      >
         {label} {value > 0 ? '+' : ''}{value}{unit}
      </span>
   );
}

function EffectDeltas({ effects }) {
   return (
      <>
         <EffectDelta label="HR" value={effects.hr} />
         <EffectDelta label="BP" value={effects.bp_sys} />
         <EffectDelta label="SpO2" value={effects.spo2} unit="%" />
         <EffectDelta label="RR" value={effects.rr} />
      </>
   );
}

// The active-treatments panel: each drug acting on the patient now, with
// what it is doing to the vital signs, and their sum. It used to show only
// the count and the sum, so a learner could not tell which drug moved the
// monitor (CASE.TREAT.01).
function TreatmentEffectsSummary({ effects }) {
   const { t } = useTranslation('monitor');
   if (!effects?.count) return null;
   return (
      <div data-testid="active-treatments" className="p-3 bg-pink-900/20 border-t border-pink-800/50">
         <div className="flex items-center gap-2 mb-2">
            <Pill className="w-4 h-4 text-pink-400" />
            <span className="text-xs font-bold text-pink-300">
               {t('active_treatments', { count: effects.count })}
            </span>
         </div>
         <ul className="space-y-1 text-xs">
            {/* useTreatmentEffects exposes the per-drug list as `effects`. */}
            {(effects.effects || []).map((tr) => (
               <li
                  key={tr.id ?? tr.treatment_order_id ?? tr.treatment_name}
                  data-testid="active-treatment"
                  data-name={tr.treatment_name}
                  className="flex flex-wrap items-baseline gap-x-2"
               >
                  <span className="font-semibold text-pink-100">{tr.treatment_name}</span>
                  <EffectDeltas effects={tr.effects || {}} />
               </li>
            ))}
         </ul>
         {effects.count > 1 && (
            <div data-testid="active-treatments-total" className="mt-2 pt-2 border-t border-pink-800/40 flex flex-wrap gap-x-2 text-xs">
               <EffectDeltas effects={effects.aggregate} />
            </div>
         )}
      </div>
   );
}

// Active-clinical-alarms strip rendered directly below the RESP wave inside
// the monitor pane. Filtering by source (rather than routedSurfaces) is
// intentional — clinical alarms always show here regardless of the routing
// matrix, and routing has BANNER stripped from clinical to avoid duplicate
// rendering at the top of the screen.
function InlineClinicalAlarms() {
   const { t } = useTranslation('monitor');
   const { active, ack, snooze } = useNotifications();
   const alarms = useMemo(
      () => active.filter(n => n.source === SOURCES.CLINICAL),
      [active]
   );
   if (alarms.length === 0) return null;
   return (
      <>
         {alarms.map(n => (
            <div
               key={n.id}
               data-testid="clinical-alarm-row"
               data-alarm-key={n.key}
               data-severity={n.severity}
               // max-lg:pl-40: stacked below `lg`, the App-level order buttons
               // (OrdersDrawer) float over this band's left edge; the row
               // starts after them so the message, Snooze and Acknowledge
               // stay reachable (QA 2026-10-04, PRV-36). flex-wrap + min-w-0:
               // the row must never set the waveform column's minimum width —
               // unwrapped, its shrink-0 pieces widened that column and pushed
               // the vital-sign numbers off the screen.
               className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0 px-4 max-lg:pl-40 py-2 border-b border-red-900/60 bg-red-900/40"
            >
               <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
               <span className="font-mono text-xs font-bold uppercase tracking-wider text-red-300 shrink-0">
                  {n.severity}
               </span>
               {n.title && (
                  <span className="font-semibold text-red-100 text-sm shrink-0">{n.title}</span>
               )}
               <span className="text-sm text-red-100 flex-1 min-w-0 truncate">{n.message}</span>
               {n.count > 1 && (
                  <span className="px-1.5 py-0.5 rounded bg-black/40 text-xs text-red-200 shrink-0">
                     ×{n.count}
                  </span>
               )}
               <button
                  onClick={() => snooze(n.key)}
                  className="text-xs px-2 py-1 rounded bg-red-800/50 hover:bg-red-700/60 text-white shrink-0"
               >
                  {t('snooze')}
               </button>
               <button
                  onClick={() => ack(n.key)}
                  className="text-xs px-3 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-semibold shrink-0"
               >
                  {t('acknowledge')}
               </button>
            </div>
         ))}
      </>
   );
}
