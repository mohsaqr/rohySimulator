// lib/replyLeakGuard.js — what an in-character agent's reply may carry.
//
// Regression lock: PRV-91 (2026-12-04). gpt-oss-120b at reasoning_effort
// 'low', behind an OpenAI-compatible gateway, sent several messages in one
// reply, joined with no space; the later ones held its planning ("The patient
// is asked for consent… As per role, answer briefly.") or a turn it imagined
// the learner said. The first five fixtures below are replies stored on
// vprohy; without the guard each reaches the learner whole.

import { describe, it, expect } from 'vitest';
import {
    createReplyLeakGuard,
    guardReplyLeak,
    isNarration,
    leakGuardFor,
    LEAK_FALLBACK_REPLIES,
} from '../../server/lib/replyLeakGuard.js';

const PATIENT = { narration: true, language: 'en' };

const LEAKED = [
    {
        name: 'planning text between two answers (#2083)',
        reply: 'I’m really scared… I don’t know if I can agree… please…\n\nThe patient is asked for consent for emergent angiography. He is scared and wants reassurance. He can say yes or ask. As per role, answer briefly.I’m scared, but I want you to do what’s needed—yes, I consent.',
        kept: 'I’m really scared… I don’t know if I can agree… please…',
    },
    {
        name: 'an imagined learner turn and its answer (#2017, the reported reply)',
        reply: "I have high blood pressure, type 2 diabetes and high cholesterol. I'm also a smoker.We have ready to find out what we’ve got, but first we would have to have a practical approach perhaps.What do you mean by a practical approach?",
        kept: "I have high blood pressure, type 2 diabetes and high cholesterol. I'm also a smoker.",
    },
    {
        name: 'stacked drafts (#2061)',
        reply: 'What does ECG mean?What does that mean?I’m scared...My chest hurts a lot, and I’m scared something bad is happening.What?Will I need surgery?I\'m terrified, Doctor. What will happen next?',
        kept: 'What does ECG mean?',
    },
    {
        name: 'an answer then a second-guess (#1827)',
        reply: 'It started while I was lifting boxes at work.I’m not sure what you mean. Could you ask that another way?',
        kept: 'It started while I was lifting boxes at work.',
    },
    {
        name: 'an answer then a continuation (#1859)',
        reply: 'I have high blood pressure, diabetes, and high cholesterol.I’m also a smoker and I take metformin, lisinopril, and amlodipine.',
        kept: 'I have high blood pressure, diabetes, and high cholesterol.',
    },
];

const CLEAN = [
    'I have high blood pressure, type 2 diabetes and high cholesterol. I\'m also a smoker.',
    'The lump is 3.5 cm. Dr. Smith saw me in the U.S.A. last year, e.g. on Monday.\n\nI had an I.V. then.',
    'My dad said the patient in the next bed is fine. The doctor said I have diabetes.',
    'It hurts… a lot... I\'m scared!',
    '  leading space and a trailing line break\n',
    'Kipu alkoi tunti sitten. Äiti kuoli sydänkohtaukseen.',
];

// Feed `text` to a fresh guard cut at `at` (and, with `at2`, again there).
function streamed(text, options, cuts) {
    const guard = createReplyLeakGuard(options);
    let out = '';
    let from = 0;
    [...cuts, text.length].forEach((to) => {
        out += guard.push(text.slice(from, to));
        from = to;
    });
    return out + guard.end();
}

describe('guardReplyLeak on the replies stored on vprohy', () => {
    it.each(LEAKED)('$name', ({ reply, kept }) => {
        expect(guardReplyLeak(reply, PATIENT).text).toBe(kept);
    });

    it('counts what it cut and what it took for narration', () => {
        const [planning] = LEAKED;
        expect(guardReplyLeak(planning.reply, PATIENT)).toEqual({ text: planning.kept, cut: 1, narrated: 4 });
    });
});

describe('a clean reply is returned exactly as it came', () => {
    it.each(CLEAN)('%j', (reply) => {
        expect(guardReplyLeak(reply, PATIENT)).toEqual({ text: reply, cut: 0, narrated: 0 });
    });
});

describe('narration', () => {
    it('a first message that is all narration gives way to the answer after it', () => {
        const reply = 'The user asks about allergies. We should answer briefly.I’m allergic to penicillin.';
        expect(guardReplyLeak(reply, PATIENT).text).toBe('I’m allergic to penicillin.');
    });

    it('a reply that is only narration becomes the fallback, in the case language', () => {
        const reply = 'The patient is asked about the pain. Answer briefly.';
        expect(guardReplyLeak(reply, { narration: true, language: 'fi' }).text).toBe(LEAK_FALLBACK_REPLIES.fi);
        expect(guardReplyLeak(reply, { narration: true, language: 'xx' }).text).toBe(LEAK_FALLBACK_REPLIES.en);
    });

    it('is left alone when the speaker is not in character as the patient', () => {
        const reply = 'The patient is asking for you. He is in bed 4.';
        expect(guardReplyLeak(reply, { narration: false }).text).toBe(reply);
    });

    it('stops at the next line break', () => {
        const reply = 'The patient is asked to rate the pain. Keep it short.\nIt’s a nine.';
        expect(guardReplyLeak(reply, PATIENT).text).toBe('It’s a nine.');
    });

    it.each([
        ['The patient is asked for consent.', true],
        ['As per role, answer briefly.', true],
        ['We need to respond in character.', true],
        ['He can say yes or ask.', true],
        ['The doctor said I have diabetes.', false],
        ['My dad was a patient here too.', false],
        ['I want to answer your question.', false],
    ])('isNarration(%j) is %s', (sentence, expected) => {
        expect(isNarration(sentence)).toBe(expected);
    });
});

describe('a stream gives the same text as the whole reply', () => {
    // Invariant: whatever the upstream's chunking, the learner reads the
    // same text. Checked at every single cut, and at a spread of double cuts.
    it.each([...LEAKED.map((c) => c.reply), ...CLEAN])('at every cut of %j', (reply) => {
        const whole = guardReplyLeak(reply, PATIENT).text;
        Array.from({ length: reply.length - 1 }, (_, i) => i + 1).forEach((cut) => {
            expect(streamed(reply, PATIENT, [cut])).toBe(whole);
        });
        Array.from({ length: Math.floor(reply.length / 7) }, (_, i) => i * 7).forEach((a) => {
            expect(streamed(reply, PATIENT, [a, Math.min(reply.length, a + 3)])).toBe(whole);
        });
    });

    it('writes nothing of a sentence before it is complete', () => {
        const guard = createReplyLeakGuard(PATIENT);
        expect(guard.push('I have high blood')).toBe('');
        expect(guard.push(' pressure. I smoke')).toBe('I have high blood pressure.');
        expect(guard.push('.We have')).toBe(' I smoke.');
        expect(guard.push(' ready.')).toBe('');
        expect(guard.end()).toBe('');
        expect(guard.cut).toBe(1);
    });
});

describe('leakGuardFor', () => {
    it.each([
        ['patient', { narration: true }],
        ['relative', { narration: true }],
        ['nurse', { narration: false }],
        ['cardiologist', { narration: false }],
        ['discussant', null],
        [null, null],
        ['', null],
    ])('%j → %j', (agentType, expected) => {
        expect(leakGuardFor(agentType)).toEqual(expected);
    });
});
