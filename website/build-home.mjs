// Generates website/index.html from home/overview.md and the questions below.
//
//   node website/build-home.mjs            (run from anywhere)
//
// The page goes through the same shell as every other page (site-shell.mjs), so it has
// the same layout, header and footer; only its structured data is its own. The FAQ is
// written once here and rendered both as the visible questions and as the
// FAQPage structured data, so the two cannot disagree.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    BASE_URL, DEFAULT_OG_IMAGE, LICENSE_NAME, SITE_NAME, absoluteUrl, canonicalUrl, escapeHtml,
    renderBody, shell, subnavHtml, webPageLd,
} from './site-shell.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const TITLE = 'Rohy: virtual patient simulator for clinical reasoning education and research';
const DESCRIPTION = 'Rohy is a virtual patient simulator for the learning and study of clinical reasoning: '
    + 'history taking, examination, investigation, management under deterioration and reflection, '
    + 'with learning analytics for research.';

const FAQ = [
    ['What is Rohy?',
        'Rohy is a virtual patient simulator for clinical education and research. A virtual patient, simulated by a '
        + 'language model, is interviewed by text or speech, examined, investigated and managed while the patient\'s '
        + 'condition follows a scenario that is altered by the management given. The case is followed by structured '
        + 'reflection, and every action is recorded for learning analytics.'],
    ['For whom is Rohy intended?',
        'Rohy is intended for medical, nursing and other health-professions students and trainees who practise '
        + 'clinical reasoning; for educators who author cases and organise courses; and for researchers who study '
        + 'how clinical reasoning unfolds, using the session record and transition network analysis.'],
    ['Under which terms is Rohy available?',
        `Rohy is provided free of charge for research, teaching, personal learning and non-profit use under the `
        + `${LICENSE_NAME} and the Rohy Additional Permission. Non-commercial hosting and the addition of cases, `
        + 'scenarios, content and modules require no notice; modification of the core code requires prior '
        + 'notification by email to saqr@saqr.me. A written licence is required for commercial use, integration '
        + 'into another product and rebranding. All use requires the consent of the persons concerned, the required '
        + 'permissions, respect for ethics and privacy, and compliance with applicable law.'],
    ['How is Rohy installed?',
        'The quickest installation uses the published Docker image, ghcr.io/mohsaqr/rohy:latest, with Docker '
        + 'Compose. Installation on a single computer, on a Linux server and at sites without internet access is '
        + 'described in the installation guide.'],
    ['Which language models and voices are supported?',
        'Language models are run locally through LM Studio and Ollama or drawn from OpenAI, Anthropic, OpenRouter, '
        + 'Groq, Together AI, Azure OpenAI and other OpenAI-compatible services, and a different model can be set for '
        + 'the platform, the session or an individual role. Speech is synthesised by local voices (Kokoro and Piper) '
        + 'or by Google and OpenAI.'],
    ['Which languages are supported?',
        'The interface is provided in English, German, Spanish, Italian, Finnish, Swedish, French and Kazakh. Each '
        + 'case is conducted in its own language, which determines the language of the patient, of the other roles '
        + 'and of speech recognition.'],
    ['Are camera data collected automatically?',
        'No. Camera-based measures of attention and affect are optional and are enabled only after the learner has '
        + 'given explicit consent; capture begins only when the learner starts it, and the learner can stop it, '
        + 'withdraw consent and delete the recorded data at any time. Camera images are processed in the browser and '
        + 'are neither stored nor transmitted. Use in research requires ethical approval and the permission of the '
        + 'participants.'],
];

const faqHtml = `<h2 id="questions">Questions</h2>
${FAQ.map(([q, a]) => `<details class="faq-item">
    <summary>${escapeHtml(q)}</summary>
    <p>${escapeHtml(a)}</p>
</details>`).join('\n')}`;

const author = {
    '@type': 'Person', '@id': `${canonicalUrl('about.html')}#author`, name: 'Mohammed Saqr',
    url: 'https://www.saqr.me', jobTitle: 'Professor of Computer Science',
    affiliation: { '@type': 'CollegeOrUniversity', name: 'University of Eastern Finland', url: 'https://www.uef.fi' },
    sameAs: ['https://orcid.org/0000-0001-5881-3109', 'https://scholar.google.com/citations?user=U-O6R7YAAAAJ',
        'https://github.com/mohsaqr', 'https://www.linkedin.com/in/esaqr'],
};
const ld = [
    { ...webPageLd({ path: 'index.html', title: TITLE, description: DESCRIPTION }), about: { '@id': `${BASE_URL}#software` } },
    { '@type': 'WebSite', '@id': `${BASE_URL}#website`, url: BASE_URL, name: SITE_NAME, description: DESCRIPTION,
        inLanguage: 'en', publisher: { '@id': author['@id'] } },
    { '@type': 'SoftwareApplication', '@id': `${BASE_URL}#software`, name: SITE_NAME,
        alternateName: 'Rohy virtual patient simulator',
        description: 'A virtual patient simulator for the learning and study of clinical reasoning, with conversational '
            + 'virtual patients, scenario-driven deterioration, laboratory, radiology, PACS, pathology and 12-lead ECG '
            + 'modules, structured reflection and learning analytics.',
        applicationCategory: 'EducationalApplication', applicationSubCategory: 'Clinical simulation',
        operatingSystem: 'Linux, macOS, Windows (server via Docker or Node.js); any modern web browser for learners',
        softwareVersion: '3.1', url: BASE_URL,
        downloadUrl: 'https://github.com/mohsaqr/rohySimulator/releases',
        installUrl: canonicalUrl('docs/INSTALL.html'),
        license: canonicalUrl('docs/licence.html'),
        image: absoluteUrl(DEFAULT_OG_IMAGE),
        screenshot: ['assets/patient-room.jpg', 'assets/screenshots/sim-scenarios.webp',
            'assets/screenshots/analytics-clusters.webp', 'assets/screenshots/ecg-room.webp',
            'assets/screenshots/pacs.webp'].map(absoluteUrl),
        inLanguage: ['en', 'de', 'es', 'it', 'fi', 'sv', 'fr', 'kk'],
        audience: { '@type': 'EducationalAudience', educationalRole: 'student, teacher, researcher' },
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR',
            description: `Free for non-commercial use under the ${LICENSE_NAME} with the Rohy Additional Permission.` },
        author, creator: author, isAccessibleForFree: true },
    { '@type': 'FAQPage', '@id': `${BASE_URL}#faq`,
        mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
];

const overview = renderBody(readFileSync(join(HERE, 'home', 'overview.md'), 'utf8'), {
    rewriteHref: (h) => h, rewriteImgSrc: (src) => src, dropFirstH1: true,
});
// "Further reading" stays last, after the questions.
const [main, further = ''] = overview.body.split(/(?=<h2 id="further-reading">)/);
const sections = [...overview.sections.filter((x) => x.id !== 'further-reading'), { id: 'questions', label: 'Questions' },
    ...overview.sections.filter((x) => x.id === 'further-reading')];
const html = shell({
    depth: 0,
    path: 'index.html',
    title: TITLE,
    description: DESCRIPTION,
    ogType: 'website',
    current: 'overview',
    eyebrow: 'Virtual patient simulator · CRETIC project · Version 3.1',
    headline: 'Rohy: a virtual patient simulator for the learning and study of clinical reasoning',
    lead: 'History taking, examination, investigation, management under deterioration and reflection, '
        + 'practised in simulated clinical encounters and recorded for formative feedback and research.',
    subnav: subnavHtml(sections),
    body: `${main}\n${faqHtml}\n${further}`,
    bodyClass: 'md-body article-body',
    ld,
});

writeFileSync(join(HERE, 'index.html'), html, 'utf8');
console.log(`index.html written: ${FAQ.length} questions, ${sections.length} sections`);
