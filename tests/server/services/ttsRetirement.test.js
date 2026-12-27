// OpenAI's speech models shut down on 2027-01-06 (services/openaiTts.js). The
// engine warns before the date and is retired from it on, whatever keys exist.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { OPENAI_TTS_END_DATE, openaiTtsEndDate, openaiTtsRetired } from '../../../server/services/openaiTts.js';
import { getProviderStatus } from '../../../server/services/ttsProviders.js';

const settings = (over = {}) => ({ getSetting: async (k) => ({ openai_tts_api_key: 'sk-x', ...over })[k] ?? null });

beforeEach(() => vi.stubEnv('ROHY_OPENAI_TTS_END_DATE', ''));
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

const at = (iso) => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(iso)); };

describe('openaiTtsRetired', () => {
    it.each([
        ['2027-01-05T23:59:59Z', false],
        ['2027-01-06T00:00:00Z', true],
        ['2028-03-01T00:00:00Z', true],
    ])('%s → %s', (iso, retired) => expect(openaiTtsRetired(new Date(iso))).toBe(retired));

    it('follows the override, and ignores one that is not a date', () => {
        vi.stubEnv('ROHY_OPENAI_TTS_END_DATE', '2027-03-01');
        expect(openaiTtsRetired(new Date('2027-02-01T00:00:00Z'))).toBe(false);
        vi.stubEnv('ROHY_OPENAI_TTS_END_DATE', 'never');
        expect(openaiTtsEndDate()).toBe(OPENAI_TTS_END_DATE);
    });
});

describe('getProviderStatus(openai)', () => {
    it('before the date: usable, with a notice', async () => {
        at('2026-12-27T12:00:00Z');
        expect(await getProviderStatus('openai', settings())).toMatchObject({
            usable: true, retired: false, reason: null, notice: 'OpenAI ends this service on 2027-01-06',
        });
    });

    it('from the date: unusable with a stored key, and the reason is the retirement', async () => {
        at('2027-01-06T00:00:00Z');
        const retired = { capable: false, usable: false, retired: true, notice: null, reason: 'retired by OpenAI on 2027-01-06' };
        expect(await getProviderStatus('openai', settings())).toMatchObject(retired);
        // Also when an admin had switched it off: "disabled in settings" would
        // suggest that switching it on again helps.
        expect(await getProviderStatus('openai', settings({ tts_provider_enabled_openai: '0' }))).toMatchObject(retired);
    });

    it('other engines carry no notice', async () => {
        at('2027-01-06T00:00:00Z');
        expect(await getProviderStatus('kokoro', settings())).toMatchObject({ usable: true, retired: false, notice: null });
    });
});
