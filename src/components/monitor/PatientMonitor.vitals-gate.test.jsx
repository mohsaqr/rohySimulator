// PatientMonitor — phantom-vitals regression locks (UI test review 2.9.108).
//
// Kept separate from PatientMonitor.test.jsx (which owns the Stage-1/5 audit
// contract) because these lock a single defect with its own fixtures:
//
//   #8  Phantom "healthy patient" rows. The monitor mounts holding
//       FACTORY_DEFAULTS (HR 80 / SpO2 98 / 120/80 / 37.0 / EtCO2 38) and
//       only learns the patient's real vitals when the case-load effect
//       runs. The persist effect used to fire on mount, before that — and
//       because the component remounts on every room switch, a 24 s STEMI
//       session ended up with 4 fabricated rows out of 9. The restore path
//       could then adopt a phantom as the session baseline, and nothing
//       downstream ever repaired temp/EtCO2 (the scenario engine
//       interpolates only hr/spo2/rr/bpSys/bpDia).
//
//   #24 The NIBP box printed a hardcoded "14:02" as if it were a clock.
//
// Source under test: ./PatientMonitor.jsx (do NOT modify from here).

import React from 'react';
import { describe, it, expect, beforeAll, afterEach, afterAll, beforeEach, vi } from 'vitest';
import { fireEvent, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

vi.setConfig({ testTimeout: 10000, hookTimeout: 10000 });

// --- Stubs that MUST run before importing PatientMonitor ------------------
if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
}
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};
if (typeof window !== 'undefined') {
    window.requestAnimationFrame = () => 0;
    window.cancelAnimationFrame = () => {};
}

vi.mock('../investigations/LabValueEditor', () => ({ default: () => null }));

vi.mock('../../services/eventLogger', () => {
    const stub = () => {};
    return {
        default: new Proxy({}, { get: () => stub }),
        COMPONENTS: new Proxy({}, { get: (_t, p) => String(p) }),
    };
});

// Stable references — a fresh `{}` per call re-fires PatientMonitor's
// `[params, treatmentEffects.aggregate]` effect forever (see finding #19).
const STABLE_TREATMENT_EFFECTS = Object.freeze({
    effects: Object.freeze([]),
    aggregate: Object.freeze({}),
    count: 0,
    loading: false,
    error: null,
    refresh: () => {},
});
const STABLE_ALARMS = Object.freeze({
    activeAlarms: Object.freeze([]),
    thresholds: Object.freeze({}),
    setThresholds: () => {},
    acknowledgeAlarm: () => {},
    acknowledgeAll: () => {},
    snoozeAlarm: () => {},
    muted: false,
    toggleMute: () => {},
});
// Swappable per test (read lazily at hook-call time). Keep the object
// identity stable within a test, for the reason above.
let treatmentEffectsState = STABLE_TREATMENT_EFFECTS;
vi.mock('../../hooks/useTreatmentEffects', () => ({
    useTreatmentEffects: () => treatmentEffectsState,
}));
vi.mock('../../hooks/useAlarms', () => ({
    useAlarms: () => STABLE_ALARMS,
}));

import PatientMonitor from './PatientMonitor.jsx';

// RTL's waitFor polls with setInterval, which these suites fake; it then
// re-checks only on DOM mutations. A network write that lands after the last
// render (the vitals persist waits for the session's restore to settle) is
// never re-checked. Poll on the real setTimeout instead.
async function waitForReal(assertion, { timeout = 3000, interval = 20 } = {}) {
    const deadline = Date.now() + timeout;
    for (;;) { // poll loop: bounded by `deadline`
        try { return assertion(); } catch (err) {
            if (Date.now() > deadline) throw err;
            await new Promise((r) => setTimeout(r, interval));
        }
    }
}

import { renderWithProviders } from '../../../tests/utils/renderWithProviders.jsx';

// The factory baseline the monitor mounts with — the exact shape of a
// phantom row.
const FACTORY_ROW = {
    hr: 80, spo2: 98, rr: 16, bp_sys: 120, bp_dia: 80, temp: 37.0, etco2: 38,
    rhythm: 'NSR',
};

const state = {
    vitalsStore: { vitals: [] },
    posted: [],
};

function defaultHandlers() {
    return [
        http.get('*/api/platform-settings/monitor', () =>
            HttpResponse.json({
                showTimer: true, showECG: true, showSpO2: true, showBP: true,
                showRR: true, showTemp: true, showCO2: true,
            })
        ),
        http.get('*/api/sessions/:sessionId', () =>
            // start_time: real sessions always carry one, and the vitals
            // persist waits for the clock to anchor to it.
            HttpResponse.json({ session: { start_time: new Date(Date.now() - 60_000).toISOString(), case_snapshot: null } })
        ),
        http.get('*/api/sessions/:sessionId/vitals', () =>
            HttpResponse.json(state.vitalsStore)
        ),
        http.post('*/api/sessions/:sessionId/vitals', async ({ request }) => {
            state.posted.push(await request.json());
            return HttpResponse.json({ ok: true });
        }),
        http.get('*/api/*', () => HttpResponse.json({})),
        http.post('*/api/*', () => HttpResponse.json({})),
    ];
}

const server = setupServer(...defaultHandlers());
beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => {
    treatmentEffectsState = STABLE_TREATMENT_EFFECTS;
    server.resetHandlers(...defaultHandlers());
    state.vitalsStore = { vitals: [] };
    state.posted = [];
    vi.clearAllTimers();
    vi.useRealTimers();
});
afterAll(() => server.close());

beforeEach(() => {
    // A leftover monitor snapshot in localStorage is the OTHER thing the
    // component mounts with; clear it so `params` starts at FACTORY_DEFAULTS
    // and the phantom under test is unambiguous.
    window.localStorage.removeItem('rohy_monitor_settings');
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    if (typeof HTMLCanvasElement !== 'undefined') {
        HTMLCanvasElement.prototype.getContext = function getContext() {
            return {
                clearRect: () => {}, beginPath: () => {}, moveTo: () => {},
                lineTo: () => {}, stroke: () => {}, fillRect: () => {},
                fillText: () => {}, setLineDash: () => {},
                strokeStyle: '', fillStyle: '', lineWidth: 0,
                font: '', textAlign: '', lineJoin: '',
            };
        };
    }
});

// A case whose vitals differ from FACTORY_DEFAULTS on every channel, so a
// persisted row can be attributed to exactly one of the two sources.
const sickCase = {
    id: 501,
    name: 'Inferior STEMI',
    config: {
        initialVitals: {
            hr: 118, spo2: 91, rr: 26, bpSys: 88, bpDia: 54, temp: 36.2, etco2: 31,
            rhythm: 'NSR',
            conditions: { pvc: false, stElev: 3, tInv: false, wideQRS: false, noise: 0 },
        },
    },
};

function mount(props = {}) {
    return renderWithProviders(
        <PatientMonitor
            caseParams={null}
            caseData={sickCase}
            sessionId={null}
            isAdmin={true}
            {...props}
        />,
        { withPatientRecord: false }
    );
}

const isFactoryRow = (body) =>
    body.hr === FACTORY_ROW.hr
    && body.spo2 === FACTORY_ROW.spo2
    && body.rr === FACTORY_ROW.rr
    && body.bp_sys === FACTORY_ROW.bp_sys
    && body.bp_dia === FACTORY_ROW.bp_dia;

describe('PatientMonitor — #8 vitals persist gate', () => {
    // Regression lock: nothing may be written to /sessions/:id/vitals until
    // the case snapshot has actually been applied. Against the un-fixed
    // component the very first POST carries HR 80 / SpO2 98 — the factory
    // defaults — because `lastPersistedVitalsRef.current === null` forces
    // the mount render to persist whatever `params` happens to hold.
    it('never persists the factory-default row, and the first row is the case baseline', async () => {
        mount({ sessionId: 3131 });

        await waitForReal(() => expect(state.posted.length).toBeGreaterThanOrEqual(1));

        expect(state.posted.some(isFactoryRow)).toBe(false);
        expect(state.posted[0].hr).toBe(118);
        expect(state.posted[0].spo2).toBe(91);
        // temp / EtCO2 are the two channels the scenario engine never
        // repairs, so a phantom there would follow the whole session.
        expect(state.posted[0].temp).toBeCloseTo(36.2, 5);
        expect(state.posted[0].etco2).toBe(31);
    });

    // Regression lock: the gate must not become a mute button — the real
    // baseline row still has to be written.
    it('still writes exactly one baseline row for a fresh session', async () => {
        mount({ sessionId: 3132 });
        await waitForReal(() => expect(state.posted.length).toBe(1));
    });
});

describe('PatientMonitor — #8 restore refuses phantom rows', () => {
    // Regression lock: sessions recorded before the gate landed still carry
    // phantom rows. Adopting the newest one re-infects the session. Against
    // the un-fixed component the monitor renders the phantom's HR 80.
    it('restores the newest REAL row when a phantom row is the most recent', async () => {
        state.vitalsStore = {
            vitals: [
                { hr: 111, spo2: 93, bp_sys: 145, bp_dia: 95, rr: 28, temp: 38.4, etco2: 44, rhythm: 'NSR' },
                { ...FACTORY_ROW },
            ],
        };
        const { container } = mount({ sessionId: 3133 });

        await waitFor(() => {
            expect(container.textContent).toContain('111');
            expect(container.textContent).toContain('93');
        }, { timeout: 3000 });
    });

    // Companion invariant (NOT a regression lock — it also passes against
    // the un-fixed component, where the case-load effect happens to land
    // after the restore): when EVERY persisted row is a phantom there is
    // nothing to restore, so the case baseline must stand.
    it('restores nothing when every persisted row is a phantom', async () => {
        state.vitalsStore = { vitals: [{ ...FACTORY_ROW }, { ...FACTORY_ROW }] };
        const { container } = mount({ sessionId: 3134 });

        await waitFor(() => expect(container.textContent).toContain('118'));
        // 91 is the case's SpO2; 98 would be the phantom's.
        expect(container.textContent).toContain('91');
    });
});

describe('PatientMonitor — #24 no fake NIBP clock', () => {
    // Regression lock: the NIBP box printed a literal "14:02" that never
    // moved and belonged to no clock in the system.
    it('source carries no hardcoded 14:02 timestamp', async () => {
        const fs = await import('node:fs');
        const path = await import('node:path');
        const src = fs.readFileSync(path.resolve(__dirname, 'PatientMonitor.jsx'), 'utf8');
        expect(src).not.toContain('14:02');
    });

    it('does not render 14:02 anywhere on the panel', async () => {
        const { container } = mount({ sessionId: null });
        await waitFor(() => expect(container.textContent).toContain('118'));
        expect(container.textContent).not.toContain('14:02');
    });
});

describe('PatientMonitor — PRV-28 restored vitals survive the snapshot arriving late', () => {
    // Regression lock: a remounted monitor showed the patient's ADMISSION vitals instead of the session's latest reading when the case snapshot arrived after the vitals restore (QA 2026-10-04, PRV-28)
    //
    // The case-load effect re-runs when `caseSnapshot` lands and used to
    // reset `params` to the case baseline, clobbering the restored reading.
    // Delaying /sessions/:id makes that order deterministic.
    it('keeps the restored reading after the case-load effect re-runs', async () => {
        state.vitalsStore = {
            vitals: [{ hr: 133, spo2: 87, bp_sys: 101, bp_dia: 63, rr: 30, temp: 38.9, etco2: 29, rhythm: 'NSR' }],
        };
        let snapshotServed = false;
        server.use(
            http.get('*/api/sessions/:sessionId', async ({ params }) => {
                if (params.sessionId.endsWith('vitals')) return undefined;
                await new Promise((resolve) => setTimeout(resolve, 150));
                snapshotServed = true;
                return HttpResponse.json({
                    session: { start_time: new Date(Date.now() - 60_000).toISOString(), case_snapshot: { scenario: { timeline: [] } } },
                });
            }),
        );
        const { container } = mount({ sessionId: 3135 });

        await waitFor(() => expect(container.textContent).toContain('133'), { timeout: 3000 });
        await waitFor(() => expect(snapshotServed).toBe(true), { timeout: 3000 });
        // Let the case-load re-run triggered by the snapshot commit.
        await new Promise((resolve) => setTimeout(resolve, 50));

        expect(container.textContent).toContain('133');
        expect(container.textContent).toContain('87');
        expect(container.textContent).not.toContain('118');
    });
});

describe('PatientMonitor — PRV-28 ended case keeps its frozen clock across a remount', () => {
    // Regression lock: returning to the patient room after End & Debrief showed the case clock at 0:00 — it was computed from the mount time before the server's start_time arrived, and an ended case has no interval to correct it (QA 2026-10-04, PRV-28)
    it('shows the elapsed time at the end, not 0:00', async () => {
        const startMs = Date.UTC(2026, 9, 4, 9, 0, 0);
        const endedAt = startMs + 125_000; // 2:05 into the case
        server.use(
            http.get('*/api/sessions/:sessionId', async ({ params }) => {
                if (params.sessionId.endsWith('vitals')) return undefined;
                // Arrives after the mount-time computation, as in the browser.
                await new Promise((resolve) => setTimeout(resolve, 50));
                return HttpResponse.json({
                    session: { start_time: '2026-10-04 09:00:00', case_snapshot: null },
                });
            }),
        );
        const { container } = mount({ sessionId: 3136, caseEnded: true, caseEndedAt: endedAt });

        await waitFor(() => {
            const clock = container.querySelector('[data-elapsed-seconds]');
            expect(clock?.getAttribute('data-elapsed-seconds')).toBe('125');
        }, { timeout: 3000 });
    });
});

describe('PatientMonitor — PRV-31 off-canvas controls drawer', () => {
    // Regression lock: the closed simulator-controls drawer sat off screen but kept two Tab stops, so keyboard focus vanished into it; its close button had no name (QA 2026-10-04, PRV-31)
    it('is inert and hidden while closed, and its close button is named', async () => {
        const { container } = mount({ sessionId: null });
        await waitFor(() => expect(container.textContent).toContain('118'));
        const drawer = document.querySelector('[aria-labelledby="monitor-controls-title"]');
        expect(drawer).not.toBeNull();
        expect(drawer.hasAttribute('inert')).toBe(true);
        expect(drawer.getAttribute('aria-hidden')).toBe('true');
        expect(drawer.querySelector('button[aria-label="Close simulator controls"]')).not.toBeNull();
    });
});

describe('PatientMonitor — the jitter keeps treatment effects applied', () => {
    // Regression lock: the jitter loop rebuilt the display from the RAW params, so with a treatment running the numbers alternated every second between treated and untreated (BP 99 ↔ 118), re-firing alarms and writing a vitals row per flip (found in the PRV-37 live check, 2026-10-04)
    it('never shows the untreated systolic once a BP-lowering treatment is active', async () => {
        treatmentEffectsState = Object.freeze({
            effects: Object.freeze([]),
            aggregate: Object.freeze({ hr: 0, bp_sys: -40, bp_dia: -20, rr: 0, spo2: 0, temp: 0 }),
            count: 1, loading: false, error: null, refresh: () => {},
        });
        const { container } = mount({ sessionId: null });
        // Case baseline systolic 88 → treated 48. Untreated would read 86–90.
        await waitFor(() => expect(container.textContent).toMatch(/4[6-9]\//));
        const readings = [];
        for (let i = 0; i < 6; i += 1) {
            await vi.advanceTimersByTimeAsync(1000);
            const m = container.textContent.match(/(\d{2,3})\/(\d{2,3})/);
            if (m) readings.push(Number(m[1]));
        }
        expect(readings.length).toBeGreaterThan(0);
        readings.forEach((sys) => expect(sys).toBeLessThan(60));
    });
});

describe('PatientMonitor — a remount never records the admission vitals', () => {
    // Regression lock: on a remount the case-load effect applied the case baseline before the session's own last reading arrived, and the persist gate wrote that ADMISSION reading as a new row each room switch (found in the PRV-28 live check, 2026-10-04)
    it('writes nothing until the restore has landed, and never the baseline over a restored reading', async () => {
        state.vitalsStore = {
            vitals: [{ hr: 133, spo2: 87, bp_sys: 101, bp_dia: 63, rr: 30, temp: 38.9, etco2: 29, rhythm: 'NSR' }],
        };
        let releaseRestore;
        const restoreGate = new Promise((r) => { releaseRestore = r; });
        server.use(
            http.get('*/api/sessions/:sessionId/vitals', async () => {
                await restoreGate;
                return HttpResponse.json(state.vitalsStore);
            }),
        );
        const { container } = mount({ sessionId: 3137 });
        await waitFor(() => expect(container.textContent).toContain('118'));
        await new Promise((r) => setTimeout(r, 100));
        expect(state.posted).toEqual([]);

        releaseRestore();
        await waitFor(() => expect(container.textContent).toContain('133'));
        await new Promise((r) => setTimeout(r, 100));
        expect(state.posted.some((row) => row.hr === 118 && row.bp_sys === 88)).toBe(false);
    });
});

describe('PatientMonitor — no vitals row before the session clock is anchored', () => {
    // Regression lock: before the server start_time arrived, elapsedTime counted from the mount, so every remount wrote its first row at elapsed_ms 0 — minute zero of the session timeline (found in the PRV-28 live check, 2026-10-04)
    it('holds the first write until start_time is known, then stamps the true elapsed time', async () => {
        let releaseSession;
        const sessionGate = new Promise((r) => { releaseSession = r; });
        server.use(
            http.get('*/api/sessions/:sessionId', async ({ params }) => {
                if (params.sessionId.endsWith('vitals')) return undefined;
                await sessionGate;
                return HttpResponse.json({ session: { start_time: new Date(Date.now() - 600_000).toISOString(), case_snapshot: null } });
            }),
        );
        const { container } = mount({ sessionId: 3138 });
        await waitFor(() => expect(container.textContent).toContain('118'));
        await new Promise((r) => setTimeout(r, 150));
        expect(state.posted).toEqual([]);

        releaseSession();
        await waitForReal(() => expect(state.posted.length).toBeGreaterThanOrEqual(1));
        expect(state.posted[0].elapsed_ms).toBeGreaterThanOrEqual(590_000);
    });
});

describe('PatientMonitor — a manual vital change is persisted at any size', () => {
    // Regression lock: the persist deadband (HR 10, SpO2 5) swallowed an instructor's deliberate small change, so the server's newest reading — what the patient is told it feels — never moved
    it('writes a row for a manual HR change smaller than the deadband, once the gesture settles', async () => {
        mount({ sessionId: 3139 });
        await waitForReal(() => expect(state.posted.length).toBe(1));
        expect(state.posted[0].hr).toBe(118);

        fireEvent.click(document.querySelector('[title="Monitor Settings"]'));
        fireEvent.click(await waitForReal(() => {
            const tab = [...document.querySelectorAll('[role="tab"]')].find((el) => /^vitals$/i.test(el.textContent.trim()));
            expect(tab).toBeTruthy();
            return tab;
        }));
        const hrSlider = document.querySelector('input[type="range"][max="250"]');
        expect(hrSlider).toBeTruthy();
        fireEvent.change(hrSlider, { target: { value: '121' } });

        await waitForReal(() => expect(state.posted.some((row) => row.hr === 121)).toBe(true));
        // One row for the settled gesture, not one per tick.
        expect(state.posted.length).toBe(2);
    });
});
