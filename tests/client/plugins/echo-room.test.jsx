/**
 * The integration gate on the echo room (echoyon), like ecg-room.test.jsx: the package's own
 * tests stay green whether or not the room mounts in rohy, so this one drives rohy's
 * descriptor and renders the room and the editor inside the host's chrome.
 *
 * The picture itself is not drawn here: jsdom has no workers, so the animation frame that
 * would start it is stubbed.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import descriptor from '../../../src/plugins/echo/index.jsx';
import { blankEchoDocument, heartMark } from '../../../src/components/echo/caseDocument.js';
import { projectPluginDocumentsForRole } from '../../../server/shared/pluginDocument.js';
import { PLUGIN_MANIFESTS } from '../../../server/shared/plugins/manifests.generated.js';

const EXPECTED = 'Reduced systolic function';
const NOTES = 'Ask for the apical views.';
const unconfirmed = {
    ...blankEchoDocument(),
    has_study: true,
    heart: { schema_version: '1.0.0', findings: { left_ventricle: { ejection_fraction_pct: 25 } } },
    rubric: { expected: [EXPECTED], notes: NOTES },
};
const STUDY = { ...unconfirmed, heart_confirmed: heartMark(unconfirmed) };

const ctx = {
    pluginId: 'echo',
    data: STUDY,
    log: vi.fn(),
    t: (key, fallback) => fallback ?? key,
    session: { examMode: false },
};
const persist = { state: {}, save: vi.fn() };
const chrome = {
    caseTitle: 'A breathless patient',
    topBarControls: <button type="button">host-control</button>,
    roomNav: <nav data-testid="host-room-nav" />,
};

beforeAll(() => {
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterAll(() => vi.unstubAllGlobals());

describe('echo room — the descriptor', () => {
    it('is offered for a confirmed study only, never for a key that exists', () => {
        expect(descriptor.available(ctx)).toBe(true);
        for (const data of [null, {}, 'nonsense', blankEchoDocument(), unconfirmed]) {
            expect(descriptor.available({ data }), JSON.stringify(data)).toBe(false);
        }
    });

    it('judges and sums up the document for the case editor', () => {
        const errors = (document) => descriptor.validate(document).filter((i) => i.level === 'error');
        expect(errors(STUDY)).toEqual([]);
        expect(errors(unconfirmed)).toHaveLength(1);
        expect(errors(blankEchoDocument())).toEqual([]);
        expect(descriptor.summarize(STUDY)).toEqual({ count: 1, labelKey: 'echo_summary_study' });
        expect(descriptor.summarize(null)).toEqual({ count: 0, labelKey: 'echo_summary_empty' });
    });

    it('the server takes the teacher\'s part out for a learner, and the room still opens', () => {
        const sent = projectPluginDocumentsForRole({ echo: STUDY }, PLUGIN_MANIFESTS, 'student').echo;
        expect(sent).not.toHaveProperty('rubric');
        expect(sent.heart).toEqual(STUDY.heart);
        expect(descriptor.available({ data: sent })).toBe(true);
        expect(projectPluginDocumentsForRole({ echo: STUDY }, PLUGIN_MANIFESTS, 'educator').echo.rubric).toEqual(STUDY.rubric);
    });

    it('nothing of the teacher\'s part reaches the screen\'s props', () => {
        const given = JSON.stringify(descriptor.props(ctx, persist));
        expect(given).not.toContain('rubric');
        expect(given).not.toContain(EXPECTED);
        expect(given).not.toContain(NOTES);
    });

    it('gives the same study object on every render, and hands work to the host\'s store', () => {
        const work = { view: 'PLAX' };
        const props = descriptor.props(ctx, { state: work, save: persist.save });
        expect(descriptor.props({ ...ctx }, persist).study).toBe(props.study);
        expect(props.initialWork).toBe(work);
        props.onWorkChange({ view: 'A4C' });
        expect(persist.save).toHaveBeenCalledWith({ view: 'A4C' });
    });
});

describe('echo room — inside the host', () => {
    it('shows the host\'s chrome and names no finding', async () => {
        const Room = descriptor.component;
        const { container } = render(<Room {...chrome} {...descriptor.props(ctx, persist)} />);

        expect(await screen.findByRole('navigation', { name: 'Views' }, { timeout: 15000 })).toBeInTheDocument();
        expect(screen.getByText('A breathless patient')).toBeInTheDocument();
        expect(screen.getByText('host-control')).toBeInTheDocument();
        expect(container.innerHTML).not.toMatch(/ejection|reduced|systolic|heart failure/i);

        // The screen is as high as its pane, scrolls inside itself, and the way out stays.
        const shell = container.firstChild;
        const pane = container.querySelector('.echo-screen').parentElement;
        expect(pane.style.getPropertyValue('--echo-shell-height')).toBe('100%');
        expect(pane.className).toContain('overflow-hidden');
        const navSlot = screen.getByTestId('host-room-nav').parentElement;
        expect(navSlot.parentElement).toBe(shell);
        expect(navSlot.className).toContain('shrink-0');
    });

    it('the vendored stylesheet takes the height from the host', () => {
        const css = readFileSync(join(process.cwd(), 'src/components/echo-styles/package.css'), 'utf8');
        expect(css).toContain('height: var(--echo-shell-height, 100vh)');
        expect(css).not.toContain('min-height: 100vh');
    });

    it('the editor carries the host\'s Done and Discard', async () => {
        const Author = descriptor.authorComponent;
        const save = vi.fn();
        render(<Author {...chrome} {...descriptor.authorProps(ctx, { value: STUDY, save })} />);
        expect(await screen.findByRole('switch', { name: /This case has an echo study/ }, { timeout: 15000 })).toBeChecked();
        expect(screen.getByText('host-control')).toBeInTheDocument();
        // Opening is not a change: the host asks before it discards one.
        expect(save).not.toHaveBeenCalled();
    });
});
