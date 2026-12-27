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
    renderBody, shell, webPageLd,
} from './site-shell.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
// The landing page is the page that stood at saqr.me/rohy/ until 2026-12-22, word for word:
// its title, description and text are the ones search engines had indexed. The statements that
// Rohy was open source and MIT licensed are corrected.
const HEADLINE = 'Rohy: A Virtual Patient Simulator for Medical Education';
const TITLE = `${HEADLINE} | Mohammed Saqr`;
const DESCRIPTION = 'A medical simulation platform with realistic patient monitoring, AI-driven patient conversations, standardized laboratory tests, and scenario-based clinical deterioration.';

const FAQ = [
    ['What is Rohy?',
        'Rohy is a virtual patient simulator for the study of clinical reasoning. During an encounter, the history is taken, findings are elicited and treatment is given. Decisions are reviewed afterwards using the session record.'],
    ['For whom is Rohy intended?',
        'Rohy is intended for students and trainees in medicine, nursing and other health professions. Cases are designed by educators. Session records can be used by researchers to study the development of clinical reasoning.'],
    ['Under which terms is Rohy available?',
        `Rohy is provided free of charge for research, teaching, personal learning and non-profit use under the ${LICENSE_NAME} and the Rohy Additional Permission. `
        + 'Non-commercial hosting and the addition of cases, content and modules require no notice, nor do the changes necessary to run, secure or repair an installation. Any other modification of the core code requires prior written permission. '
        + 'Commercial use, integration into another product, repackaging and rebranding require a written licence. Consent, the required permissions, respect for privacy and ethical standards, and compliance with applicable law are required for all uses.'],
    ['How is Rohy installed?',
        'The published image ghcr.io/mohsaqr/rohy:latest can be installed with Docker Compose. Installation on a single computer, on a Linux server and at sites without internet access is described in the installation guide.'],
    ['Which language models and voices are supported?',
        'Local language models can be run through LM Studio or Ollama. Hosted options include OpenAI, Anthropic, OpenRouter, Groq, Together AI, Azure OpenAI and other OpenAI-compatible services. '
        + 'A model can be assigned to the platform, a session or an individual role. Speech is synthesised locally by Kokoro or Piper, or through Google or OpenAI.'],
    ['Which languages are supported?',
        'The interface is provided in English, German, Spanish, Italian, Finnish, Swedish, French and Kazakh. The language of conversation and speech recognition is specified separately for each case.'],
    ['Are camera data collected automatically?',
        'No. Explicit consent is required and capture must be started by the learner. Capture can be stopped, consent withdrawn and the recorded data deleted at any time. '
        + 'Camera images are processed in the browser and are neither stored nor transmitted. Research use requires ethical approval and the permission of participants.'],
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
    rewriteHref: (h) => h, rewriteImgSrc: (src) => src,
});
const html = shell({
    path: 'index.html',
    title: TITLE,
    description: DESCRIPTION,
    ogType: 'website',
    current: 'overview',
    headline: HEADLINE,
    lead: '',
    body: `${overview.body}\n${faqHtml}`,
    ld,
});

writeFileSync(join(HERE, 'index.html'), html, 'utf8');
console.log(`index.html written: ${FAQ.length} questions, ${overview.sections + 1} sections`);
