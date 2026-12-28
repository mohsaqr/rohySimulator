// Rendered by both the static page shell and the VitePress website theme.
// Root-relative links work at every depth under /rohy/docs/.
//
// The menu uses the classes of saqr.me's own header menu (.menu, .has-sub,
// .sub-toggle, .submenu, .menu-link), so the host's stylesheet and /assets/site.js
// give it the same dropdown behaviour without a second script.
import { CARM_LICENSE_VERSION } from '../scripts/licenses.manifest.mjs';

export const LICENSE_NAME = `Carm Research License v${CARM_LICENSE_VERSION}`;

const REPO = 'https://github.com/mohsaqr/rohySimulator';

// A link is [key, title, address]. An address that starts with https: leaves the site;
// any other is a path under /rohy/. The key is what a page passes as `current`.
const product = ['Product', [
    ['features', 'Features', 'features.html'],
    ['modules', 'Clinical modules', 'modules.html'],
    ['scenarios', 'Evolving scenarios', 'scenarios.html'],
    ['components', 'Components', 'components.html'],
    ['architecture', 'Architecture', 'architecture.html'],
    ['rooms', 'Rooms', 'rooms.html'],
    ['screenshots', 'Screenshots', 'screenshots.html'],
    ['whats-new', 'What is new', 'whats-new.html'],
]];
const getRohy = ['Get Rohy', [
    ['install', 'Installation', 'docs/INSTALL.html'],
    ['first-run', 'First sign-in as administrator', 'docs/ADMIN_FIRST_RUN.html'],
    ['update', 'Updating', 'docs/UPDATING.html'],
    ['deploy', 'Deployment', 'docs/DEPLOY.html'],
    ['help', 'Quick start', 'help.html'],
    ['source', 'Source code on GitHub', REPO],
    ['releases', 'Releases', `${REPO}/releases`],
    ['licence', 'Licence', 'docs/licence.html'],
]];
const documentation = ['Documentation', [
    ['docs', 'All documentation', 'docs/'],
    ['docs-trainee', 'For learners', 'docs/trainee/'],
    ['docs-educator', 'For educators', 'docs/educator/'],
    ['docs-admin', 'For administrators', 'docs/admin/'],
    ['docs-operator', 'For operators', 'docs/operator/'],
    ['docs-integrator', 'For integrators', 'docs/integrator/'],
    ['docs-tutorials', 'Tutorials', 'docs/tutorials/'],
    ['docs-reference', 'Reference', 'docs/reference/'],
]];
const project = ['Project', [
    ['collaboration', 'Collaboration', 'collaboration.html'],
    ['about', 'About', 'about.html'],
    ['issues', 'Report a problem', `${REPO}/issues`],
    ['privacy', 'Privacy and cookies', 'privacy.html'],
]];

// The bar: three menus, then the links a visitor looks for by name.
const bar = [
    product,
    getRohy,
    documentation,
    ['collaboration', 'Collaboration', 'collaboration.html'],
    ['about', 'About', 'about.html'],
    ['source', 'GitHub', REPO],
];

const CARET = '<svg class="caret" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const address = (path) => (path.startsWith('https:') ? path : `/rohy/${path}`);

function anchor([key, title, path], current, cls) {
    const active = key === current ? ' aria-current="page"' : '';
    const outside = path.startsWith('https:') ? ' rel="noopener"' : '';
    return `<a class="${cls}" href="${address(path)}"${active}${outside}>${title}</a>`;
}

function barItem(item, current) {
    if (typeof item[1] === 'string') return `<li>${anchor(item, current, 'menu-top')}</li>`;
    const [title, links] = item;
    const active = links.some(([key]) => key === current) ? ' data-active="true"' : '';
    return `<li class="has-sub">
<button class="menu-top sub-toggle" type="button" aria-expanded="false" aria-haspopup="true"${active}>${title} ${CARET}</button>
<div class="submenu"><div class="col">${links.map((link) => anchor(link, current, 'menu-link')).join('')}</div></div>
</li>`;
}

export function projectNav(current) {
    const home = current === 'overview' ? ' aria-current="page"' : '';
    return `<nav class="rohy-nav" aria-label="Rohy"><div class="rohy-wrap">
<a class="rohy-brand" href="/rohy/"${home}>Rohy</a>
<ul class="menu">
${bar.map((item) => barItem(item, current)).join('\n')}
</ul>
</div></nav>`;
}

const footerColumn = ([title, links]) => `<div class="col"><p class="menu-header">${title}</p>${links.map((link) => anchor(link, null, 'footer-link')).join('')}</div>`;

export const projectFooter = `<nav class="rohy-footer-links" aria-label="Rohy pages">
${[product, getRohy, documentation, project].map(footerColumn).join('\n')}
</nav>
<div class="footer-bottom">
    <p>Rohy is intended for clinical education and research. It must not be used for patient care.</p>
    <p>All algorithms used in Rohy and its components have known limitations and must not be taken as medical-grade or research-grade accurate instruments: <a href="/rohy/docs/licence.html">read the licence</a>.</p>
    <a href="/rohy/docs/licence.html">${LICENSE_NAME} with the Rohy Additional Permission</a>
    <a href="/rohy/privacy.html">Privacy and cookies</a>
</div>`;
