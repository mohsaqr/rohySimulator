// The clinical-record lines of the patient prompt (server/shared/patientPrompt.js).

import { describe, expect, it } from 'vitest';
import { buildPatientSystemPrompt } from '../../server/shared/patientPrompt.js';
import { buildDiscussionCaseContext } from '../../server/shared/casePromptContext.js';
import { formatHistoryAsMarkdown } from '../../server/shared/historyGroups.js';

const promptFor = (clinicalRecords) => buildPatientSystemPrompt({
    patientCase: { system_prompt: 'You are the patient.', config: { patient_name: 'P', clinicalRecords } },
});

describe('medication lines', () => {
    // Regression lock: a medicine authored without a frequency (the seeded Spanish and Italian cases) reached the model as "Apixaban 5 mg Orale undefined"
    it('prints only the fields the case filled in', () => {
        const prompt = promptFor({ medications: [
            { name: 'Apixaban', dose: '5 mg', route: 'Orale' },
            { name: 'Insulina' },
            { name: 'Metformin', dose: '500 mg', route: 'PO', frequency: 'BID', indication: 'diabetes' },
        ] });
        expect(prompt).not.toContain('undefined');
        expect(prompt).toContain('- Apixaban 5 mg Orale\n');
        expect(prompt).toContain('- Insulina\n');
        expect(prompt).toContain('- Metformin 500 mg PO BID (for diabetes)');
    });
});

describe('history', () => {
    const TEXT = 'Uomo di 72 anni con esordio improvviso di emiparesi sinistra.';

    // Regression lock: a history stored as plain text (the three seeded native-language cases) was dropped by the formatter, so the patient never received it
    it('a plain-text history reaches the patient', () => {
        expect(formatHistoryAsMarkdown(`  ${TEXT}\n`)).toBe(TEXT);
        const prompt = promptFor({ history: TEXT });
        expect(prompt).toContain(`### Medical History\n${TEXT}`);
    });

    it('a plain-text history reaches the team agents through the same formatter', () => {
        const context = buildDiscussionCaseContext({ name: 'c', config: { clinicalRecords: { history: TEXT } } }, 'chart');
        expect(context).toContain(TEXT);
    });

    it('the structured form is unchanged, and nothing is printed for no history', () => {
        expect(formatHistoryAsMarkdown({ chiefComplaint: 'Chest pain', allergies: 'Penicillin' }))
            .toBe('**Present History:**\n- Chief Complaint: Chest pain\n\n**Past Medical:**\n- Allergies: Penicillin');
        expect(formatHistoryAsMarkdown('   ')).toBe('');
        expect(formatHistoryAsMarkdown(null)).toBe('');
        expect(promptFor({ history: '' })).not.toContain('### Medical History');
    });
});
