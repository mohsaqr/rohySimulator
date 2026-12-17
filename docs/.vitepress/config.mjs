// VitePress configuration for the Rohy enterprise documentation site.
//
// IA contract: nav is organised by AUDIENCE journey (trainee → educator →
// admin → operator → integrator → security), not by feature. See
// docs/DOCUMENTATION-PLAN.md §2.2 for the authoritative tree.
//
// Constraints honoured here:
//  - Local search only (built-in MiniSearch) — no external service, so the
//    site builds and searches fully offline for air-gapped self-hosters.
//  - base is overridable via DOCS_BASE so the same build serves at
//    /rohy/docs/ behind the deploy hub or at / in local preview.
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitepress';

const base = process.env.DOCS_BASE || '/rohy/docs/';

// The public address of the docs, used for the sitemap, canonical links and
// Open Graph tags. The build's `base` (/rohy/docs/) is what the app's Help
// drawer links to; the deploy hub strips /rohy/ and the server also answers
// /docs, so search engines see one canonical address, not two copies.
const SITE_URL = 'https://rohy.lacarm.com/docs/';
const SITE_TITLE = 'Rohy: AI Virtual Patient Simulation for Medical Education';
const SITE_DESCRIPTION =
  'Documentation for Rohy, an AI virtual patient platform for clinical ' +
  'simulation and medical education: history taking, examination, labs, ' +
  'imaging, a live patient monitor, debrief and learning analytics of ' +
  'clinical reasoning.';
// A stable social-preview image. docs/images/ is not a public dir (VitePress
// hashes images that pages reference), so buildEnd copies this one file to a
// fixed path in the output.
const OG_IMAGE_SRC = 'images/screens/patient-room.jpg';
const OG_IMAGE_URL = `${SITE_URL}${OG_IMAGE_SRC}`;
const REPO_URL = 'https://github.com/mohsaqr/rohySimulator';

export default defineConfig({
  base,
  lang: 'en-US',
  title: 'Rohy Docs',
  titleTemplate: ':title | Rohy virtual patient simulation',
  description: SITE_DESCRIPTION,
  cleanUrls: true,
  lastUpdated: true,
  sitemap: {
    hostname: SITE_URL,
    // Internal engineering records (design notes, the upper-case integration
    // notes at the docs root) are built so GitHub links resolve, but they are
    // not help pages and stay out of the sitemap.
    transformItems: (items) =>
      items.filter((item) => !/^(design\/|[A-Z][A-Z_-]+$)/.test(item.url)),
  },
  // The legacy operator manuals contain shell-style <placeholder> tokens
  // that the Vue SFC compiler reads as unclosed components. They remain the
  // authoritative source in-repo and on GitHub; Stage 3 (G4) reconciles them
  // into VitePress-safe runbook pages. Excluded from the build until then.
  srcExclude: [
    'INSTALL.md',
    'DEPLOY.md',
    'UPDATING.md',
    'UPDATE-STRATEGY.md',
    'ADMIN_FIRST_RUN.md',
    'DOCUMENTATION-PLAN.md',
    'DOCUMENTATION-AUDIT.md',
    'DOCUMENTATION-QA.md',
    'audits/**',
    // Historical design records moved here out of the repo root (v2.9.107).
    // They are read on GitHub, none is in the nav, and they contain prose like
    // `<lang>` and `<provider>` that VitePress compiles as Vue and rejects
    // ("Element is missing end tag"). Escaping ~34 of those would rewrite the
    // record to satisfy a build these files are not part of. Named one by one
    // rather than as `design/**`, because plugin-standard.md lives in the same
    // folder and IS linked from integrator/vendored-packages.md.
    'design/i18n-plan.md',
    'design/voice-2.0-plan.md',
    'design/voice-defaults-plan.md',
    'design/audio-improvements.md',
  ],
  // Dead-link enforcement ON (Stage 7). All sections are authored and the
  // link graph was swept clean in Stage 6; a broken intra-doc link now
  // fails the build (and the docs CI / `npm run docs:check`).
  ignoreDeadLinks: false,
  head: [
    ['meta', { name: 'color-scheme', content: 'light dark' }],
    ['meta', { name: 'keywords', content: 'virtual patient, clinical simulation, medical education, AI patient, simulated patient, clinical reasoning, debrief, learning analytics, OSCE practice, nursing education' }],
    ['meta', { property: 'og:site_name', content: 'Rohy' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:locale', content: 'en_US' }],
    ['meta', { property: 'og:image', content: OG_IMAGE_URL }],
    ['meta', { property: 'og:image:alt', content: 'The Rohy patient room: an AI virtual patient beside a live vital-signs monitor' }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    ['meta', { name: 'twitter:image', content: OG_IMAGE_URL }],
  ],
  // Per-page canonical URL and Open Graph title/description/url, built from
  // each page's own title and frontmatter `description`.
  transformHead({ pageData }) {
    const rel = pageData.relativePath
      .replace(/(^|\/)index\.md$/, '$1')
      .replace(/\.md$/, '');
    const url = `${SITE_URL}${rel}`;
    const isHome = pageData.frontmatter.layout === 'home';
    const title = isHome || !pageData.title
      ? SITE_TITLE
      : `${pageData.title} | Rohy virtual patient simulation`;
    const description = pageData.frontmatter.description || pageData.description || SITE_DESCRIPTION;
    return [
      ['link', { rel: 'canonical', href: url }],
      ['meta', { property: 'og:url', content: url }],
      ['meta', { property: 'og:title', content: title }],
      ['meta', { property: 'og:description', content: description }],
      ['meta', { name: 'twitter:title', content: title }],
      ['meta', { name: 'twitter:description', content: description }],
    ];
  },
  buildEnd({ outDir, srcDir }) {
    const target = path.join(outDir, OG_IMAGE_SRC);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(srcDir, OG_IMAGE_SRC), target);
  },
  themeConfig: {
    siteTitle: 'Rohy Docs',
    outline: { level: [2, 3], label: 'On this page' },
    search: {
      provider: 'local',
    },
    nav: [
      { text: 'Product', link: '/product/' },
      { text: 'Trainee', link: '/trainee/' },
      { text: 'Educator', link: '/educator/' },
      { text: 'Admin', link: '/admin/' },
      { text: 'Operator', link: '/operator/' },
      { text: 'Integrator', link: '/integrator/' },
      {
        text: 'Reference',
        items: [
          { text: 'API', link: '/reference/api/' },
          { text: 'Data model', link: '/reference/data/' },
          { text: 'Config & env', link: '/reference/config/' },
          { text: 'CLI & ops', link: '/reference/cli/' },
          { text: 'Glossary', link: '/reference/glossary' },
        ],
      },
      { text: 'Tutorials', link: '/tutorials/' },
      { text: 'Security', link: '/security/' },
      { text: 'Release notes', link: '/release-notes/' },
      { text: 'Licence', link: '/licence' },
    ],
    sidebar: {
      '/product/': [
        {
          text: 'Rohy product architecture',
          items: [
            { text: 'Overview', link: '/product/' },
            { text: 'Analytics, evidence & research traces', link: '/product/analytics' },
            { text: 'Clinical simulation infrastructure', link: '/product/clinical-infrastructure' },
            { text: 'Case building & scenario authoring', link: '/product/case-authoring' },
            { text: 'Users, courses & management', link: '/product/users-courses-management' },
            { text: 'Platform technologies & operations', link: '/product/platform-technologies-operations' },
          ],
        },
      ],
      '/trainee/': [
        {
          text: 'Using the Simulator',
          items: [
            { text: 'Overview', link: '/trainee/' },
            { text: 'Getting started', link: '/trainee/getting-started' },
            { text: 'The rooms', link: '/trainee/rooms' },
            { text: 'Taking a history', link: '/trainee/history' },
            { text: 'Bedside', link: '/trainee/room-3d' },
            { text: 'Physical examination', link: '/trainee/examination' },
            { text: 'Ordering labs & imaging', link: '/trainee/investigations' },
            { text: '12-lead ECG', link: '/trainee/ecg' },
            { text: 'Reading a pathology slide', link: '/trainee/pathology' },
            { text: 'The PACS reading room', link: '/trainee/imaging-reading-room' },
            { text: 'Treatments & medications', link: '/trainee/treatments' },
            { text: 'Vitals & alarms', link: '/trainee/vitals' },
            { text: 'Voice mode', link: '/trainee/voice' },
            { text: 'Debrief', link: '/trainee/debrief' },
            { text: 'Courses, lessons & surveys', link: '/trainee/courses' },
            { text: 'FAQ & troubleshooting', link: '/trainee/faq' },
          ],
        },
      ],
      '/educator/': [
        {
          text: 'Teaching with Rohy',
          items: [
            { text: 'Overview', link: '/educator/' },
            { text: 'Classes (cohorts) & join codes', link: '/educator/cohorts' },
            { text: 'Assigning cases', link: '/educator/assigning-cases' },
            { text: 'Authoring a case (wizard)', link: '/educator/case-wizard' },
            { text: 'Course materials & questionnaires', link: '/educator/course-and-questionnaires' },
            { text: 'Building a pathology case', link: '/educator/pathology-cases' },
            { text: 'Agent personas', link: '/educator/agents' },
            { text: 'Scenario timelines', link: '/educator/scenarios' },
            { text: 'Languages & multilingual cases', link: '/educator/languages' },
            { text: 'Reporting & analytics', link: '/educator/reporting' },
            { text: 'TNA analytics', link: '/educator/tna' },
            { text: 'Oyon emotion analytics', link: '/educator/oyon-analytics' },
            { text: 'Classroom policy', link: '/educator/classroom-policy' },
            { text: 'FAQ & troubleshooting', link: '/educator/faq' },
          ],
        },
      ],
      '/admin/': [
        {
          text: 'Administering Rohy',
          items: [
            { text: 'Overview', link: '/admin/' },
            { text: 'First-week checklist', link: '/admin/first-week' },
            { text: 'Users & roles (RBAC)', link: '/admin/users-roles' },
            { text: 'Platform settings', link: '/admin/platform-settings' },
            { text: 'Lab & medication editors', link: '/admin/catalogue-editors' },
            { text: 'Voice / TTS providers', link: '/admin/voice-providers' },
            { text: 'Pathology slides', link: '/admin/pathology-slides' },
            { text: 'Case packages', link: '/admin/case-packages' },
            { text: 'Multi-tenant operations', link: '/admin/multi-tenant' },
            { text: 'System logs', link: '/admin/system-logs' },
            { text: 'Licence & permitted use', link: '/licence' },
          ],
        },
      ],
      '/licence': [
        {
          text: 'About Rohy',
          items: [
            { text: 'Licence & permitted use', link: '/licence' },
            { text: 'Product overview', link: '/product/' },
            { text: 'Medical-training disclaimer', link: '/security/disclaimer' },
          ],
        },
      ],
      '/operator/': [
        {
          text: 'Running Rohy in Production',
          items: [
            { text: 'Overview', link: '/operator/' },
            { text: 'Install', link: '/operator/install' },
            { text: 'Deploy & harden', link: '/operator/deploy' },
            { text: 'Update', link: '/operator/updating' },
            { text: 'Update strategy', link: '/operator/update-strategy' },
            { text: 'Backup & restore', link: '/operator/backup-restore' },
            { text: 'Migrations runbook', link: '/operator/migrations' },
            { text: 'Retention & purges', link: '/operator/retention' },
            { text: 'Observability', link: '/operator/observability' },
            { text: 'Incident playbooks', link: '/operator/incidents' },
          ],
        },
      ],
      '/integrator/': [
        {
          text: 'Building on Rohy',
          items: [
            { text: 'Overview', link: '/integrator/' },
            { text: 'Architecture seams', link: '/integrator/architecture' },
            { text: 'API authentication', link: '/integrator/api-auth' },
            { text: 'Embedding the avatar kit', link: '/integrator/embedding' },
            { text: 'Adding a TTS/LLM provider', link: '/integrator/providers' },
            { text: 'Knowledge base', link: '/integrator/knowledge-base' },
            { text: 'Contributing & tests', link: '/integrator/contributing' },
            { text: 'Vendored packages', link: '/integrator/vendored-packages' },
            { text: 'Translation review (XLIFF)', link: '/integrator/i18n-review' },
          ],
        },
      ],
      '/reference/': [
        {
          text: 'Reference (generated)',
          items: [
            { text: 'API', link: '/reference/api/' },
            { text: 'Data model', link: '/reference/data/' },
            { text: 'Config & env', link: '/reference/config/' },
            { text: 'CLI & ops', link: '/reference/cli/' },
            { text: 'Glossary', link: '/reference/glossary' },
          ],
        },
      ],
      '/tutorials/': [
        {
          text: 'Tutorials & media',
          items: [
            { text: 'Overview', link: '/tutorials/' },
            { text: 'Trainee quickstart', link: '/tutorials/trainee-quickstart' },
            { text: 'Educator quickstart', link: '/tutorials/educator-quickstart' },
            { text: 'Operator quickstart', link: '/tutorials/operator-quickstart' },
            { text: 'Walkthrough: acute cases', link: '/tutorials/walkthrough-acute-cases' },
            { text: 'Media kit', link: '/tutorials/media-kit' },
          ],
        },
      ],
      '/security/': [
        {
          text: 'Security & Compliance',
          items: [
            { text: 'Overview', link: '/security/' },
            { text: 'RBAC & auth model', link: '/security/rbac' },
            { text: 'Audit chain', link: '/security/audit-chain' },
            { text: 'Redaction & PII', link: '/security/redaction' },
            { text: 'Data retention', link: '/security/retention' },
            { text: 'Oyon & EU AI Act', link: '/security/oyon-ai-act' },
            { text: 'Medical-training disclaimer', link: '/security/disclaimer' },
            { text: 'Hardening checklist', link: '/security/hardening' },
          ],
        },
      ],
    },
    socialLinks: [
      { icon: 'github', link: REPO_URL },
    ],
    footer: {
      message:
        'Rohy is a medical-education simulation tool. It does not provide ' +
        'medical advice and must not be used for real patient care.',
      copyright:
        'Free for non-commercial use under the Carm Research License v1.5 ' +
        'with the Rohy Additional Permission (<a href="' + base + 'licence">what this means</a>) · ' +
        '© Mohammed Saqr',
    },
    docFooter: { prev: true, next: true },
    editLink: {
      pattern:
        `${REPO_URL}/edit/main/docs/:path`,
      text: 'Edit this page',
    },
  },
});
