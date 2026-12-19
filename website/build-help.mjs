// Generates website/help.html from the repository README.md.
//
//   node website/build-help.mjs            (run from anywhere)
//
// The output is deterministic: the same README produces a byte-identical
// help.html. Edit README.md and re-run; help.html itself is generated and is
// overwritten on every run.
//
// The page shell and the Markdown pipeline come from site-shell.mjs, so the
// header and the footer match the other pages. Run after the documentation
// build (VitePress, website mode): a README link into docs/ becomes a link to
// the rendered page when that page exists.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderBody, shell } from './site-shell.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');
const README = join(REPO_ROOT, 'README.md');
const OUT = join(HERE, 'help.html');
const ASSETS = join(HERE, 'assets');
const BLOB = 'https://github.com/mohsaqr/rohySimulator/blob/main/';

// A link to a rendered documentation page stays on this site. A website/ path
// becomes a sibling page. Anything else in the repository becomes a GitHub
// blob link, and an absolute URL is left alone.
function rewriteHref(href) {
    if (/^(https?:|mailto:|#|\/\/)/.test(href)) return href;
    if (href.startsWith('website/') && !href.endsWith('.md')) return href.slice('website/'.length);
    const clean = href.replace(/^\.\//, '');
    const [path, frag] = clean.split('#');
    const hash = frag === undefined ? '' : `#${frag}`;
    if (path.startsWith('docs/') && path.endsWith('/')) return path + hash;
    if (path.startsWith('docs/') && path.endsWith('.md')) {
        const rendered = `docs/${path.slice('docs/'.length).replace(/\.md$/, '.html')}`;
        if (existsSync(join(HERE, rendered))) return `${rendered}${hash}`;
    }
    return BLOB + clean;
}

// Screenshots live in website/assets/ under their basename.
function rewriteImgSrc(src) {
    if (/^(https?:|data:|\/\/)/.test(src)) return src;
    const base = src.split('/').pop();
    if (!existsSync(join(ASSETS, base))) {
        throw new Error(`image referenced by README.md is missing from website/assets/: ${base}`);
    }
    return `assets/${base}`;
}

const escapedTokens = [];
// Start at the installation instructions. The README preamble, project links
// and intended audiences are covered by the website overview.
const readme = readFileSync(README, 'utf8');
const start = readme.search(/^## Quick start$/m);
if (start < 0) throw new Error('README.md is missing the Quick start section');
const { body, sections } = renderBody(readme.slice(start), {
    rewriteHref, rewriteImgSrc, escapedTokens,
});

const description = 'Help for Rohy, the AI virtual patient simulator: requirements, installation, '
    + 'the clinical rooms, features, architecture, configuration, testing and licence.';

const html = shell({
    path: 'help.html',
    ogType: 'website',
    title: 'Help and reference · Rohy virtual patient simulator',
    description,
    current: 'help',
    headline: 'Rohy reference',
    lead: 'The project reference covers installation, teaching materials, clinical modules and testing. Instructions are drawn from the repository README.',
    body: body.replace(/<p>(<img [^>]+>)<\/p>\s*<p>([^<]+)<\/p>/g,
        '<figure class="shot">$1<figcaption>$2</figcaption></figure>'),
});

writeFileSync(OUT, html, 'utf8');
if (escapedTokens.length) {
    console.log(`escaped in README.md: ${[...new Set(escapedTokens)].sort().join(' ')}`);
}
console.log(`help.html written: ${sections} sections, ${html.length} bytes`);
