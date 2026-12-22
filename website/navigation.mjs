// Rendered by both the static page shell and the VitePress website theme.
// Root-relative links work at every depth under /rohy/docs/.
import { CARM_LICENSE_VERSION } from '../scripts/licenses.manifest.mjs';

export const LICENSE_NAME = `Carm Research License v${CARM_LICENSE_VERSION}`;

const pages = [
    ['overview', 'Rohy', ''],
    ['features', 'Features', 'features.html'],
    ['modules', 'Modules', 'modules.html'],
    ['components', 'Components', 'components.html'],
    ['rooms', 'Rooms', 'rooms.html'],
    ['screenshots', 'Screenshots', 'screenshots.html'],
    ['docs', 'Docs', 'docs/'],
    ['install', 'Install', 'docs/INSTALL.html'],
    ['collaboration', 'Collaboration', 'collaboration.html'],
    ['about', 'About', 'about.html'],
];

export function projectNav(current) {
    const links = pages.map(([key, title, path]) => {
        const active = key === current ? ' aria-current="page"' : '';
        return `<a href="/rohy/${path}"${active}>${title}</a>`;
    });
    return `<nav class="rohy-nav" aria-label="Rohy"><div class="rohy-wrap">${links.join('\n')}</div></nav>`;
}

export const projectFooter = `<div class="footer-bottom">
    <p>Rohy is intended for clinical education and research. It must not be used for patient care.</p>
    <p>All algorithms used in Rohy and its components have known limitations and must not be taken as medical-grade or research-grade accurate instruments: <a href="/rohy/docs/licence.html">read the licence</a>.</p>
    <a href="/rohy/docs/licence.html">${LICENSE_NAME} with the Rohy Additional Permission</a>
    <a href="/rohy/privacy.html">Privacy and cookies</a>
</div>`;
