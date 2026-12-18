// Renders every Markdown document in the repository into website/docs/ as
// HTML that wears the site's own shell.
//
//   node website/build-docs.mjs            (run from anywhere)
//
// Sources: docs/**/*.md (the whole tree apart from .vitepress/), CHANGELOG.md
// and LICENSE. README.md is handled by build-help.mjs, which imports the shell
// and the Markdown pipeline from this file so both generators emit identical
// chrome.
//
// The output is deterministic: two runs over an unchanged source tree produce
// byte-identical files. File lists are sorted and nothing carries a timestamp.
//
// Everything under website/docs/ is generated. Edit the Markdown and re-run.

import {
    copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync,
    rmSync, statSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { marked } from 'marked';
import { CARM_LICENSE_VERSION } from '../scripts/licenses.manifest.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');
const DOCS_SRC = join(REPO_ROOT, 'docs');
const DOCS_OUT = join(HERE, 'docs');
const ASSETS = join(HERE, 'assets');
const REPO = 'https://github.com/mohsaqr/rohySimulator';
const BLOB = `${REPO}/blob/main/`;
const TREE = `${REPO}/tree/main/`;

// ── Site identity, shared by every page and by build-sitemap.mjs ─────

// The one place the public address of the site is written. Canonical links,
// Open Graph URLs, JSON-LD and the sitemap all derive from it; the hand-written
// pages carry the same absolute URLs, and build-sitemap.mjs fails the build
// when one of them disagrees with canonicalUrl().
// ROHY_SITE_URL overrides it for a build served elsewhere (a test host, a
// final address); it must end with a slash.
// The site is served inside saqr.me (it loads saqr.me's /assets/ tokens and script), at /rohy/.
export const BASE_URL = process.env.ROHY_SITE_URL || 'https://saqr.me/rohy/';
if (!BASE_URL.endsWith('/')) throw new Error(`ROHY_SITE_URL must end with "/": ${BASE_URL}`);
export const SITE_NAME = 'Rohy';
export const DEFAULT_OG_IMAGE = 'assets/patient-room.jpg';
export const DEFAULT_OG_IMAGE_ALT = 'The Patient room in Rohy: a 3D patient avatar, the conversation and a live physiological monitor on one screen.';
export { CARM_LICENSE_VERSION };
export const LICENSE_NAME = `Carm Research License v${CARM_LICENSE_VERSION}`;
export const LICENSE_SUMMARY = 'Free for non-commercial use, including hosting, cases, content and modules. '
    + 'Commercial use, use inside another product and rebranding need written permission.';

// A page path relative to website/ ("docs/trainee/rooms.html") to its public
// address. An index.html is addressed by its directory.
export const canonicalUrl = (path) => BASE_URL + path.replace(/(^|\/)index\.html$/, '$1');
export const absoluteUrl = (path) => new URL(path, BASE_URL).href;

// JSON inside <script type="application/ld+json">: a "<" is escaped so no
// string in the data can close the element.
export const jsonLdScript = (data) => `    <script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

// A BreadcrumbList from [{ name, path }] pairs, the site root first.
export function breadcrumbLd(trail) {
    return {
        '@type': 'BreadcrumbList',
        itemListElement: trail.map((t, i) => ({
            '@type': 'ListItem', position: i + 1, name: t.name, item: canonicalUrl(t.path),
        })),
    };
}

// Every SEO tag in <head> except <title> and the stylesheet links: description,
// canonical, Open Graph, Twitter card, favicon and the JSON-LD graph.
export function seoHead({
    path, title, description, ogImage = DEFAULT_OG_IMAGE, ogImageAlt = DEFAULT_OG_IMAGE_ALT,
    ogType = 'website', rel = '', ld = [],
}) {
    const url = canonicalUrl(path);
    const image = absoluteUrl(ogImage);
    const graph = { '@context': 'https://schema.org', '@graph': ld };
    return [
        `    <meta name="description" content="${escapeHtml(description)}">`,
        '    <meta name="theme-color" content="#09090b">',
        `    <link rel="canonical" href="${url}">`,
        `    <link rel="icon" href="${rel}favicon.svg" type="image/svg+xml">`,
        '',
        `    <meta property="og:site_name" content="${SITE_NAME}">`,
        `    <meta property="og:title" content="${escapeHtml(title)}">`,
        `    <meta property="og:description" content="${escapeHtml(description)}">`,
        `    <meta property="og:url" content="${url}">`,
        `    <meta property="og:type" content="${ogType}">`,
        '    <meta property="og:locale" content="en_US">',
        `    <meta property="og:image" content="${image}">`,
        `    <meta property="og:image:alt" content="${escapeHtml(ogImageAlt)}">`,
        '    <meta name="twitter:card" content="summary_large_image">',
        `    <meta name="twitter:title" content="${escapeHtml(title)}">`,
        `    <meta name="twitter:description" content="${escapeHtml(description)}">`,
        `    <meta name="twitter:image" content="${image}">`,
        ...(ld.length ? [jsonLdScript(graph)] : []),
    ].join('\n');
}

// The WebPage node every page carries, tied to the WebSite node by @id.
export function webPageLd({ path, title, description, type = 'WebPage' }) {
    return {
        '@type': type,
        '@id': `${canonicalUrl(path)}#webpage`,
        url: canonicalUrl(path),
        name: title,
        description,
        inLanguage: 'en',
        isPartOf: { '@type': 'WebSite', '@id': `${BASE_URL}#website`, name: SITE_NAME, url: BASE_URL },
    };
}

// ── Text helpers ─────────────────────────────────────────────────────

export const escapeHtml = (s) => s
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Strip inline markup and entities from a heading, then slugify. The same
// slug is written onto the heading id and into the subnav href, so the two can
// never disagree.
export const slugify = (html) => html
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');

// GitHub's slug keeps the gap a removed character leaves behind, so
// "Deploy verification & live monitoring" becomes "…verification--live…".
// Both spellings occur in the documentation, so a heading whose two slugs
// differ also gets the GitHub one as an alias anchor.
export const githubSlug = (html) => html
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s/g, '-');

export const relPrefix = (depth) => (depth === 0 ? '' : '../'.repeat(depth));

const textOf = (html) => html.replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');

// ── The page shell, shared by every generator ────────────────────────

const NAV = [
    { href: 'index.html', label: 'Overview', key: 'overview' },
    { href: 'features.html', label: 'Features', key: 'features' },
    { href: 'modules.html', label: 'Modules', key: 'modules' },
    { href: 'components.html', label: 'Components', key: 'components' },
    { href: 'rooms.html', label: 'Rooms', key: 'rooms', cls: 'optional' },
    { href: 'screenshots.html', label: 'Screenshots', key: 'screenshots' },
    { href: 'docs/index.html', label: 'Docs', key: 'docs' },
    { href: 'docs/INSTALL.html', label: 'Install', key: 'install', cls: 'optional' },
    { href: 'about.html', label: 'About', key: 'about' },
];

const FOOTER_DOCS = [
    { href: 'docs/index.html', label: 'Docs home' },
    { href: 'docs/INSTALL.html', label: 'Install' },
    { href: 'docs/DEPLOY.html', label: 'Deploy' },
    { href: 'docs/UPDATING.html', label: 'Updating' },
    { href: 'docs/trainee/index.html', label: 'Trainee guides' },
    { href: 'docs/reference/index.html', label: 'Reference' },
];

// The frame of saqr.me (theme/sync-saqrme.mjs copies it): the site is served inside saqr.me,
// so every page opens with saqr.me's own header, menu and search, and closes with its footer.
const THEME = join(HERE, 'theme');
const saqrme = (name) => readFileSync(join(THEME, name), 'utf8').replace(/^<!--[\s\S]*?-->\n/, '').trimEnd();
const SAQRME_HEADER = saqrme('saqrme-header.html');
const SAQRME_SEARCH = saqrme('saqrme-search.html');
const SAQRME_FOOTER = saqrme('saqrme-footer.html');

// Stylesheets: saqr.me's tokens (colours, type, the Geist font) from its own /assets/, the
// header and footer rules copied from saqr.me, then Rohy's page styles.
export function headLinks(rel) {
    return `    <!-- chrome:head -->
    <link rel="stylesheet" href="/assets/tokens.css">
    <link rel="stylesheet" href="${rel}theme/saqrme-chrome.css">
    <link rel="stylesheet" href="${rel}site.css">
    <!-- /chrome:head -->`;
}

// The end of every page: saqr.me's search dialog and menu script, then Rohy's script.
export function pageEndHtml(rel) {
    return `<!-- chrome:end -->
<div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="Screenshot viewer" hidden>
    <button class="lightbox-close" id="lightbox-close" type="button" aria-label="Close screenshot viewer">×</button>
    <img id="lightbox-img" alt="">
    <div class="lightbox-hint">Click outside or press Esc to close</div>
</div>
${SAQRME_SEARCH}
<script src="/assets/site.js" defer></script>
<script src="${rel}site.js"></script>
<!-- /chrome:end -->`;
}

export function navHtml(rel, current) {
    const items = NAV.map((n) => {
        const cls = n.cls ? ` class="${n.cls}"` : '';
        const cur = n.key === current ? ' aria-current="page"' : '';
        return `            <a href="${rel}${n.href}"${cls}${cur}>${n.label}</a>`;
    }).join('\n');
    return `<!-- chrome:header -->
${SAQRME_HEADER}
<div class="rohy-bar">
    <div class="wrap rohy-bar-inner">
        <a class="rohy-bar-brand" href="${rel}index.html">Rohy</a>
        <nav class="rohy-bar-links" aria-label="Rohy">
${items}
            <a class="rohy-bar-out" href="${REPO}" target="_blank" rel="noopener">GitHub ↗</a>
        </nav>
    </div>
</div>
<!-- /chrome:header -->`;
}

export function footerHtml(rel) {
    const docs = FOOTER_DOCS
        .map((d) => `                <a href="${rel}${d.href}">${d.label}</a>`)
        .join('\n');
    return `<!-- chrome:footer -->
<footer class="rohy-footer">
    <div class="wrap">
        <div class="footer-grid">
            <div class="footer-brand">
                <a class="rohy-footer-brand" href="${rel}index.html">Rohy</a>
                <p>
                    A virtual patient simulator for the learning and study of clinical reasoning.
                    Conceptualized and developed by Mohammed Saqr and co-developed by Sonsoles
                    López-Pernas, University of Eastern Finland.
                </p>
            </div>
            <div class="footer-col">
                <h4>Pages</h4>
                <a href="${rel}index.html">Overview</a>
                <a href="${rel}features.html">Features</a>
                <a href="${rel}modules.html">Modules</a>
                <a href="${rel}components.html">Components</a>
                <a href="${rel}rooms.html">Rooms</a>
                <a href="${rel}screenshots.html">Screenshots</a>
                <a href="${rel}whats-new.html">What's new</a>
                <a href="${rel}help.html">Reference</a>
                <a href="${rel}about.html">About</a>
            </div>
            <div class="footer-col">
                <h4>Project</h4>
                <a href="${REPO}" target="_blank" rel="noopener">GitHub</a>
                <a href="${BLOB}README.md" target="_blank" rel="noopener">README</a>
                <a href="${REPO}/releases" target="_blank" rel="noopener">Releases</a>
                <a href="${rel}docs/license.html">License</a>
            </div>
            <div class="footer-col">
                <h4>Docs</h4>
${docs}
            </div>
        </div>
        <div class="footer-bottom">
            <span>© 2026 Mohammed Saqr · <a href="${rel}docs/license.html">${LICENSE_NAME} with the Rohy Additional Permission</a></span>
            <span>${LICENSE_SUMMARY}</span>
        </div>
    </div>
</footer>
${SAQRME_FOOTER}
<!-- /chrome:footer -->`;
}

// One template for every generated page. `depth` is how many directories the
// output file sits below website/, which fixes every relative path on the page.
//
// `path` is the output file relative to website/ and fixes the canonical URL.
// `trail` is the breadcrumb between the site root and this page, as
// [{ name, path }]; the page itself is appended.
export function shell({
    depth, path, title, description, ogImage = DEFAULT_OG_IMAGE, ogImageAlt, ogType = 'article',
    trail = [], current, eyebrow, headline, lead, subnav = '', sidebar = '', body, bodyClass = 'md-body', ld: pageLd,
}) {
    if (!path) throw new Error(`shell(): page "${title}" has no path, so it has no canonical URL`);
    const rel = relPrefix(depth);
    // `ld` replaces the page's structured data (the home page supplies its own graph).
    const ld = pageLd ?? [
        webPageLd({ path, title, description }),
        breadcrumbLd([{ name: SITE_NAME, path: 'index.html' }, ...trail, { name: textOf(headline), path }]),
    ];
    // One layout for every page, saqr.me's article page: a title block at the left, then one
    // reading column. The documentation's contents fold out at the top of that column.
    const subnavHtml = subnav
        ? `\n        <nav class="onpage" aria-label="On this page">
            <span class="onpage-label">On this page</span>
${subnav}
        </nav>`
        : '';
    const leadHtml = lead ? `\n        <p class="sub">${lead}</p>` : '';
    const toc = sidebar
        ? `            <details class="docs-toc">
                <summary>Contents of the documentation</summary>
${sidebar}
            </details>\n`
        : '';
    const main = `<section class="page-body">
    <div class="wrap">
${toc}        <article class="${bodyClass}">
${body.trimEnd()}
        </article>
    </div>
</section>`;

    return `<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title>
${seoHead({ path, title, description, ogImage, ogImageAlt, ogType, rel, ld })}

${headLinks(rel)}
</head>
<body>

${navHtml(rel, current)}

<main>

<header class="page-head" id="top">
    <div class="wrap">
        <span class="eyebrow accent">${escapeHtml(eyebrow)}</span>
        <h1>${headline}</h1>${leadHtml}${subnavHtml}
    </div>
</header>

${main}

</main>

${footerHtml(rel)}

${pageEndHtml(rel)}
</body>
</html>
`;
}

// ── Markdown pipeline ────────────────────────────────────────────────

// YAML frontmatter, read far enough to find a `title:` and nothing more.
export function splitFrontmatter(src) {
    if (!/^---\r?\n/.test(src)) return { front: '', body: src };
    const end = src.indexOf('\n---', 4);
    if (end === -1) return { front: '', body: src };
    const nl = src.indexOf('\n', end + 1);
    return { front: src.slice(4, end), body: nl === -1 ? '' : src.slice(nl + 1) };
}

const frontTitle = (front) => {
    const m = front.match(/^title:\s*(.+)$/m);
    return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
};

const KNOWN_TAGS = new Set(('a abbr address area article aside audio b base bdi bdo blockquote body br button canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup hr html i iframe img input ins kbd label legend li link main map mark menu meta meter nav noscript object ol optgroup option output p param picture pre progress q rp rt ruby s samp script section select slot small source span strong style sub summary sup table tbody td template textarea tfoot th thead time title tr track u ul var video wbr').split(' '));

// The operator manuals write shell placeholders such as <snapshot-name> in
// running prose. A browser drops them as unknown elements, so they are escaped
// and the list is reported per file.
//
// The pass runs over the converted HTML. By then `marked` has already escaped
// everything inside a code fence or a code span, so a literal `<token>` left
// in the string is prose and nothing else. Escaping the Markdown source
// instead misreads a code span that wraps across a line break.
// The generated reference tables write `&lt;token&gt;` inside code spans, so
// that VitePress' Vue compiler leaves the angle brackets alone. `marked`
// escapes the ampersand a second time and the reader sees `&lt;token&gt;`.
// Decoding the entity back inside code, and only inside code, prints the
// token the table means.
export function decodeEntitiesInCode(html) {
    return html.replace(/<code([^>]*)>([\s\S]*?)<\/code>/g, (_, attrs, inner) => {
        const fixed = inner
            .replace(/&amp;lt;/g, '&lt;')
            .replace(/&amp;gt;/g, '&gt;')
            .replace(/&amp;amp;/g, '&amp;');
        return `<code${attrs}>${fixed}</code>`;
    });
}

export function escapeUnknownTags(html, seen) {
    return html.replace(
        /<(\/?)([A-Za-z][\w.-]*)((?:\s[^<>]*)?)>/g,
        (whole, slash, tag, rest) => {
            if (KNOWN_TAGS.has(tag.toLowerCase())) return whole;
            seen.push(`<${slash}${tag}${rest}>`);
            return escapeHtml(whole);
        },
    );
}

const CALLOUT_KINDS = new Set(['tip', 'info', 'warning', 'danger', 'details']);
const DEFAULT_TITLE = { tip: 'Tip', info: 'Note', warning: 'Warning', danger: 'Important' };

// VitePress containers become callouts and disclosure blocks. The inner
// Markdown is converted on its own and parked behind a placeholder, so the
// outer conversion cannot fold the HTML back into a paragraph.
export function extractContainers(src, blocks) {
    const lines = src.split('\n');
    const out = [];
    for (let i = 0; i < lines.length; i += 1) {
        const open = lines[i].match(/^:::[ \t]*([A-Za-z]+)[ \t]*(.*)$/);
        if (!open || !CALLOUT_KINDS.has(open[1].toLowerCase())) { out.push(lines[i]); continue; }
        const kind = open[1].toLowerCase();
        const title = open[2].trim();
        const inner = [];
        let j = i + 1;
        for (; j < lines.length && lines[j].trim() !== ':::'; j += 1) inner.push(lines[j]);
        const id = `xcontainerplaceholder${blocks.length}x`;
        blocks.push({ kind, title, markdown: inner.join('\n') });
        out.push('', id, '');
        i = j;
    }
    return out.join('\n');
}

function renderContainer(block, convertInner) {
    const inner = convertInner(block.markdown).trim();
    if (block.kind === 'details') {
        const summary = escapeHtml(block.title || 'Details');
        return `<details class="callout callout-details"><summary>${summary}</summary>\n${inner}\n</details>`;
    }
    const title = block.title || DEFAULT_TITLE[block.kind];
    return `<aside class="callout callout-${block.kind}">\n<p class="callout-title">${escapeHtml(title)}</p>\n${inner}\n</aside>`;
}

// Converts one Markdown document into the body HTML plus the H2 list the
// "On this page" row is built from.
export function renderBody(markdown, { rewriteHref, rewriteImgSrc, dropFirstH1 = true, escapedTokens = [] }) {
    const blocks = [];
    const src = extractContainers(markdown, blocks);

    const convert = (md) => {
        let html = decodeEntitiesInCode(
            escapeUnknownTags(marked.parse(md, { async: false }), escapedTokens),
        );
        html = html
            .replace(/<img\s+src="([^"]*)"/g, (_, s) => `<img src="${escapeHtml(rewriteImgSrc(s))}"`)
            .replace(/<a\s+href="([^"]*)"/g, (_, h) => `<a href="${escapeHtml(rewriteHref(h))}"`);
        return html;
    };

    let body = convert(src);

    for (let i = 0; i < blocks.length; i += 1) {
        const id = `xcontainerplaceholder${i}x`;
        body = body.replace(new RegExp(`<p>${id}</p>`, 'g'), renderContainer(blocks[i], convert));
    }

    let h1 = '';
    body = body.replace(/^<h1[^>]*>([\s\S]*?)<\/h1>\s*/, (whole, inner) => {
        h1 = textOf(inner);
        return dropFirstH1 ? '' : whole;
    });

    // Ids on every heading level a link may target, deduplicated in document
    // order, with the GitHub spelling added as an alias when it differs.
    const used = new Map();
    const sections = [];
    body = body.replace(/<h([234])>([\s\S]*?)<\/h\1>/g, (_, level, inner) => {
        let id = slugify(inner) || 'section';
        const n = used.get(id) || 0;
        used.set(id, n + 1);
        if (n > 0) id = `${id}-${n}`;
        const alt = githubSlug(inner);
        const alias = alt && alt !== id && !used.has(alt)
            ? `<span class="anchor-alias" id="${alt}"></span>` : '';
        if (alias) used.set(alt, 1);
        if (level === '2') sections.push({ id, label: textOf(inner) });
        return `${alias}<h${level} id="${id}">${inner}</h${level}>`;
    });

    body = body.replace(/<table>/g, '<div class="table-wrap"><table>')
        .replace(/<\/table>/g, '</table></div>');

    return { body, sections, h1 };
}

export function subnavHtml(sections) {
    return sections
        .map((s) => `            <a href="#${s.id}">${escapeHtml(s.label)}</a>`)
        .join('\n');
}

// ── Source discovery ─────────────────────────────────────────────────

// Working papers kept in the repository but not published on the site:
// documentation audits and plans, integration notes, design drafts and
// agreements. Links to them from published pages resolve to GitHub.
const INTERNAL_DOCS = /^(audits|design)(\/|$)|^DOCUMENTATION-[^/]*\.md$|^OYONR?_INTEGRATION_[^/]*\.md$/;

function walk(dir, out = []) {
    const entries = readdirSync(dir, { withFileTypes: true })
        .sort((a, b) => a.name.localeCompare(b.name, 'en'));
    for (const e of entries) {
        if (e.name === '.vitepress' || INTERNAL_DOCS.test(relative(DOCS_SRC, join(dir, e.name)))) continue;
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p, out);
        else if (e.name.endsWith('.md')) out.push(p);
    }
    return out;
}

// ── Build ────────────────────────────────────────────────────────────

async function main() {
// Page names and sidebar labels derive from each document's H1. Historical
// records under design/ and the DOCUMENTATION-* files title themselves with an
// em dash ("RPS-1 — the Rohy Plugin Standard"); the site's style rule has no
// em dashes in prose, so derived names carry a colon instead. The source
// Markdown is left as it is.
function siteName(text) {
    return String(text).replace(/\s*[—–]\s*/g, ': ').replace(/:\s*:/g, ':').trim();
}

    const sources = walk(DOCS_SRC).map((abs) => {
        const rel = relative(DOCS_SRC, abs).split('\\').join('/');
        const raw = readFileSync(abs, 'utf8');
        const { front, body } = splitFrontmatter(raw);
        const h1 = body.match(/^#[ \t]+(.+)$/m);
        const name = siteName(frontTitle(front)
            || (h1 ? h1[1].replace(/`/g, '').trim() : basename(rel, '.md')));
        return {
            abs, rel, name,
            key: rel.replace(/\.md$/, ''),
            out: rel.replace(/\.md$/, '.html'),
        };
    });

    // Directories with no index.md get a generated one, so a link written as
    // `audits/` has somewhere to land.
    const dirs = new Set(sources.map((s) => dirname(s.rel)).filter((d) => d !== '.'));
    const generatedIndexes = [...dirs]
        .filter((d) => !sources.some((s) => s.key === `${d}/index`))
        .sort();

    const pages = new Map(); // key (docs-relative, no extension) → output path relative to website/
    for (const s of sources) pages.set(s.key, `docs/${s.out}`);
    for (const d of generatedIndexes) pages.set(`${d}/index`, `docs/${d}/index.html`);
    pages.set('changelog', 'docs/changelog.html');
    pages.set('license', 'docs/license.html');

    const missing = [];
    const escapedByFile = new Map();

    // Resolve a link written inside `docs/<srcDir>/…` to a path relative to
    // the page being written, in the order the plan fixes.
    const makeRewriter = (srcDir, outDir) => (href) => {
        if (!href) return href;
        if (/^(https?:|mailto:|tel:|data:|#|\/\/)/.test(href)) return href;

        const [rawPath, frag] = href.split('#');
        const hash = frag === undefined ? '' : `#${frag}`;
        if (!rawPath) return href;

        // 1 & 3. Absolute VitePress paths are docs-root relative.
        // 2. Relative paths resolve against the directory of the source file.
        let target = rawPath.startsWith('/')
            ? rawPath.replace(/^\//, '')
            : join(srcDir, rawPath).split('\\').join('/');

        const escapedRoot = target.startsWith('..');
        if (!escapedRoot) {
            let key = target.replace(/\.md$/, '');
            if (key === '' || key.endsWith('/')) key = `${key}index`;
            if (!pages.has(key) && pages.has(`${key}/index`)) key = `${key}/index`;
            if (pages.has(key)) {
                const rel = relative(outDir, pages.get(key)).split('\\').join('/');
                return `${rel || basename(pages.get(key))}${hash}`;
            }
        }

        // 4. Anything else lives in the repository and not on this site.
        const repoPath = escapedRoot
            ? resolve('/docs', target).replace(/^\//, '')
            : `docs/${target}`;
        const abs = join(REPO_ROOT, repoPath);
        const isDir = rawPath.endsWith('/') || (existsSync(abs) && statSync(abs).isDirectory());
        return `${isDir ? TREE : BLOB}${repoPath.replace(/\/$/, '')}${hash}`;
    };

    // Screenshots already sit in website/assets/ byte-for-byte, so a docs page
    // points at that copy. Anything else under docs/images/ is copied across.
    const copiedImages = [];
    const makeImgRewriter = (srcDir, outDir, depth) => (src) => {
        if (/^(https?:|data:|\/\/)/.test(src)) return src;
        const repoPath = src.startsWith('/')
            ? `docs/${src.replace(/^\//, '')}`
            : `docs/${join(srcDir, src).split('\\').join('/')}`;
        const abs = join(REPO_ROOT, repoPath);
        const base = basename(repoPath);
        const inAssets = join(ASSETS, base);
        if (existsSync(abs) && existsSync(inAssets)
            && readFileSync(abs).equals(readFileSync(inAssets))) {
            return `${relPrefix(depth)}assets/${base}`;
        }
        if (existsSync(abs)) {
            const dest = join(HERE, 'docs', relative(DOCS_SRC, abs));
            copiedImages.push({ abs, dest });
            return relative(outDir, `docs/${relative(DOCS_SRC, abs)}`).split('\\').join('/');
        }
        missing.push(`image ${src} referenced from docs/${srcDir || '.'} has no file at ${repoPath}`);
        return src;
    };

    // ── Sidebar, from the VitePress configuration ────────────────────
    const config = (await import(pathToFileURL(join(DOCS_SRC, '.vitepress/config.mjs')).href)).default;
    const sidebarSpec = config.themeConfig.sidebar;
    const groups = [];
    const claimed = new Set();
    for (const prefix of Object.keys(sidebarSpec)) {
        for (const group of sidebarSpec[prefix]) {
            const items = group.items.map((it) => {
                const key = it.link.replace(/^\//, '').replace(/\/$/, '/index') || 'index';
                claimed.add(key);
                return { text: it.text, key };
            });
            groups.push({ text: group.text, items });
        }
    }
    const labels = new Map(sources.map((s) => [s.key, s.name]));
    labels.set('changelog', 'Changelog');
    labels.set('license', 'License');
    for (const d of generatedIndexes) {
        labels.set(`${d}/index`, `${d.charAt(0).toUpperCase()}${d.slice(1)}`);
    }
    const other = [...pages.keys()]
        .filter((k) => !claimed.has(k) && k !== 'index')
        .sort((a, b) => a.localeCompare(b, 'en'))
        .map((key) => ({ text: labels.get(key) || key, key }));
    groups.push({ text: 'Other documents', items: other });

    const sidebarFor = (currentKey, outDir) => {
        const parts = ['            <nav class="docs-sidebar" aria-label="Documentation">'];
        for (const g of groups) {
            const openHere = g.items.some((it) => it.key === currentKey);
            parts.push(`                <details class="docs-group"${openHere ? ' open' : ''}>`);
            parts.push(`                    <summary>${escapeHtml(g.text)}</summary>`);
            for (const it of g.items) {
                const href = pages.has(it.key)
                    ? relative(outDir, pages.get(it.key)).split('\\').join('/')
                    : null;
                if (!href) { missing.push(`sidebar entry ${it.key} has no rendered page`); continue; }
                const cur = it.key === currentKey ? ' aria-current="page"' : '';
                parts.push(`                    <a href="${href}"${cur}>${escapeHtml(it.text)}</a>`);
            }
            parts.push('                </details>');
        }
        parts.push('            </nav>');
        return parts.join('\n');
    };

    // ── Write the pages ─────────────────────────────────────────────
    if (existsSync(DOCS_OUT)) rmSync(DOCS_OUT, { recursive: true });
    const written = [];
    const write = (relPath, html) => {
        const abs = join(HERE, relPath);
        mkdirSync(dirname(abs), { recursive: true });
        writeFileSync(abs, html, 'utf8');
        written.push(relPath);
    };

    const firstParagraph = (body) => {
        const m = body.match(/<p>([\s\S]*?)<\/p>/);
        const t = m ? textOf(m[1]).replace(/\s+/g, ' ').trim() : '';
        return t.length > 180 ? `${t.slice(0, 177)}…` : t;
    };

    const titleFor = (name) => `${name} · Rohy docs`;

    // The breadcrumb above a docs page: Docs, then its first-level section
    // when that section has an index page of its own.
    const DOCS_CRUMB = { name: 'Docs', path: 'docs/index.html' };
    const trailFor = (relPath) => {
        const dir = dirname(relPath);
        if (dir === '.') return [DOCS_CRUMB];
        const head = dir.split('/')[0];
        const indexKey = `${head}/index`;
        const isOwnIndex = relPath === `${head}/index.md` || relPath === `${head}/index.html`;
        return pages.has(indexKey) && !isOwnIndex
            ? [DOCS_CRUMB, { name: sectionLabel(relPath), path: pages.get(indexKey) }]
            : [DOCS_CRUMB];
    };

    // Pages are queued first and written once every title and description is
    // known, so a duplicate can be told apart before anything reaches disk.
    const queued = [];
    const queue = (outPath, spec) => queued.push({ outPath, spec });

    for (const s of sources) {
        const outPath = `docs/${s.out}`;
        const outDir = dirname(outPath);
        const depth = outPath.split('/').length - 1;
        const { front, body: mdBody } = splitFrontmatter(readFileSync(s.abs, 'utf8'));
        const escapedTokens = [];
        const { body, sections, h1 } = renderBody(mdBody, {
            rewriteHref: makeRewriter(dirname(s.rel) === '.' ? '' : dirname(s.rel), outDir),
            rewriteImgSrc: makeImgRewriter(dirname(s.rel) === '.' ? '' : dirname(s.rel), outDir, depth),
            escapedTokens,
        });
        if (escapedTokens.length) escapedByFile.set(s.rel, escapedTokens);

        const isHome = s.key === 'index';
        const name = isHome ? 'Documentation' : siteName(frontTitle(front) || h1 || s.name);
        const cards = isHome ? cardGrid(groups, pages, outDir) : '';
        queue(outPath, {
            depth,
            path: outPath,
            trail: isHome ? [] : trailFor(s.rel),
            title: isHome ? 'Rohy documentation: install, teach, author and operate' : titleFor(name),
            description: isHome
                ? 'Documentation for Rohy, the AI virtual patient simulator: installation, '
                    + 'trainee and educator guides, case authoring, administration, operations and reference.'
                : firstParagraph(body),
            name,
            current: 'docs',
            eyebrow: isHome ? 'Documentation' : sectionLabel(s.rel),
            headline: escapeHtml(name),
            lead: '',
            subnav: subnavHtml(sections),
            sidebar: sidebarFor(s.key, outDir),
            body: body + cards,
        });
    }

    for (const d of generatedIndexes) {
        const outPath = `docs/${d}/index.html`;
        const outDir = dirname(outPath);
        const depth = outPath.split('/').length - 1;
        const items = sources.filter((s) => dirname(s.rel) === d)
            .map((s) => {
                const href = relative(outDir, `docs/${s.out}`).split('\\').join('/');
                return `<li><a href="${href}">${escapeHtml(basename(s.rel, '.md'))}</a></li>`;
            }).join('\n');
        const name = `${d.charAt(0).toUpperCase()}${d.slice(1)}`;
        queue(outPath, {
            depth,
            path: outPath,
            trail: [DOCS_CRUMB],
            title: titleFor(name),
            description: `Every document under docs/${d}/ in the Rohy virtual patient simulator documentation.`,
            name,
            current: 'docs',
            eyebrow: 'Documentation',
            headline: escapeHtml(name),
            lead: `Every document under <code>docs/${escapeHtml(d)}/</code>.`,
            sidebar: sidebarFor(`${d}/index`, outDir),
            body: `<ul>\n${items}\n</ul>`,
        });
    }

    // CHANGELOG, LICENSE and LICENSE-ROHY from the repository root.
    {
        const outPath = 'docs/changelog.html';
        const escapedTokens = [];
        const { body, sections } = renderBody(readFileSync(join(REPO_ROOT, 'CHANGELOG.md'), 'utf8'), {
            rewriteHref: (h) => (/^(https?:|mailto:|#)/.test(h) ? h : BLOB + h.replace(/^\.\//, '')),
            rewriteImgSrc: (s2) => s2,
            escapedTokens,
        });
        if (escapedTokens.length) escapedByFile.set('CHANGELOG.md', escapedTokens);
        queue(outPath, {
            depth: 1,
            path: outPath,
            trail: [DOCS_CRUMB],
            title: 'Changelog · Rohy release notes',
            description: 'Every released version of Rohy, the AI virtual patient simulator, with the changes it carried.',
            name: 'Changelog',
            current: 'docs',
            eyebrow: 'Documentation',
            headline: 'Changelog',
            lead: 'Every released version of Rohy with the changes it carried.',
            subnav: subnavHtml(sections.slice(0, 12)),
            sidebar: sidebarFor('changelog', 'docs'),
            body,
        });
    }
    {
        // The licence and its Rohy supplement are rendered as one document,
        // headings stepped down one level so the page keeps a single H1.
        const license = readFileSync(join(REPO_ROOT, 'LICENSE'), 'utf8');
        const addendum = readFileSync(join(REPO_ROOT, 'LICENSE-ROHY'), 'utf8');
        if (!license.split('\n', 1)[0].includes(LICENSE_NAME)) {
            missing.push(`LICENSE does not open with "${LICENSE_NAME}" (scripts/licenses.manifest.mjs CARM_LICENSE_VERSION)`);
        }
        const demote = (md) => md.replace(/^(#{1,5})[ \t]/gm, '#$1 ');
        const escapedTokens = [];
        const { body, sections } = renderBody(`${demote(license)}\n\n${demote(addendum)}`, {
            rewriteHref: (h) => (/^(https?:|mailto:|#)/.test(h) ? h : BLOB + h.replace(/^\.\//, '')),
            rewriteImgSrc: (s2) => s2,
            escapedTokens,
        });
        if (escapedTokens.length) escapedByFile.set('LICENSE', escapedTokens);
        const plain = `<aside class="callout callout-info">
<p class="callout-title">In plain terms</p>
<p>Rohy is released under the ${LICENSE_NAME} together with the Rohy Additional Permission, which prevails where the two differ. For non-commercial use:</p>
<ul>
<li>Hosting Rohy for anyone, including as a hosted service, is free and needs no notice.</li>
<li>Creating, adding and sharing cases, scenarios and other content is free and needs no notice.</li>
<li>Creating and sharing modules that work through the plugin interfaces is free and needs no notice; the module stays its author's.</li>
<li>Modifying the core code is free; before the modified version reaches others, email <a href="mailto:saqr@saqr.me">saqr@saqr.me</a> the name of the person or institution and a summary of the changes. No approval step follows.</li>
</ul>
<p>Commercial use, use of Rohy or its code inside another product, platform or service, distribution of modified copies and rebranding each need prior written permission from the licensor. Both full texts follow.</p>
</aside>
`;
        queue('docs/license.html', {
            depth: 1,
            path: 'docs/license.html',
            trail: [DOCS_CRUMB],
            title: `Rohy licence: ${LICENSE_NAME} and Rohy Additional Permission`,
            description: `Rohy is released under the ${LICENSE_NAME} with the Rohy Additional Permission. `
                + LICENSE_SUMMARY,
            name: 'License',
            current: 'docs',
            eyebrow: 'Documentation',
            headline: 'License',
            lead: `The ${LICENSE_NAME}, followed by the Rohy Additional Permission that applies to Rohy.`,
            subnav: subnavHtml(sections),
            sidebar: sidebarFor('license', 'docs'),
            body: plain + body,
        });
    }

    // Titles and descriptions must be unique across the site for search. A
    // repeated title gains its folder; an empty, short or repeated description
    // gains the page name and, if still shared, its source path.
    const countBy = (key) => queued.reduce((m, q) => m.set(q.spec[key], (m.get(q.spec[key]) || 0) + 1), new Map());
    const titleCounts = countBy('title');
    for (const q of queued) {
        if (titleCounts.get(q.spec.title) > 1) {
            q.spec.title = `${q.spec.name} (${dirname(q.outPath).replace(/^docs\/?/, '') || 'docs'}) · Rohy docs`;
        }
    }
    for (const q of queued) {
        if (q.spec.description.length < 50) {
            const lead = q.spec.description ? ` ${q.spec.description}` : '';
            q.spec.description = `${q.spec.name}: Rohy virtual patient simulator documentation.${lead}`;
        }
    }
    const descCounts = countBy('description');
    for (const q of queued) {
        if (descCounts.get(q.spec.description) > 1) {
            q.spec.description = `${q.spec.name}. ${q.spec.description}`;
        }
    }
    const descCounts2 = countBy('description');
    for (const q of queued) {
        if (descCounts2.get(q.spec.description) > 1) {
            q.spec.description = `${q.spec.description} (${q.outPath.replace(/\.html$/, '.md')})`;
        }
    }
    for (const q of [...queued].sort((a, b) => a.outPath.localeCompare(b.outPath, 'en'))) {
        const { name: _name, ...spec } = q.spec;
        write(q.outPath, shell(spec));
    }

    for (const img of copiedImages.sort((a, b) => a.dest.localeCompare(b.dest, 'en'))) {
        mkdirSync(dirname(img.dest), { recursive: true });
        copyFileSync(img.abs, img.dest);
        written.push(relative(HERE, img.dest));
    }

    // ── Every rewritten in-site target must exist ───────────────────
    const targets = [];
    for (const relPath of written.filter((p) => p.endsWith('.html'))) {
        const html = readFileSync(join(HERE, relPath), 'utf8');
        const dir = dirname(relPath);
        for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
            const h = m[1];
            if (/^(https?:|mailto:|tel:|data:|#|\/\/)/.test(h)) continue;
            // Root-relative links are saqr.me's own (its header, footer, tokens and script):
            // the site is served inside saqr.me, and its own links are all relative.
            if (h.startsWith('/')) continue;
            const [p] = h.split('#');
            if (!p) continue;
            targets.push({ page: relPath, target: join(HERE, dir, p) , raw: h });
        }
    }
    for (const t of targets) {
        if (!existsSync(t.target)) missing.push(`${t.page} → ${t.raw}`);
    }

    // ── Report ──────────────────────────────────────────────────────
    for (const [file, toks] of [...escapedByFile.entries()].sort()) {
        console.log(`escaped in ${file}: ${[...new Set(toks)].sort().join(' ')}`);
    }
    console.log(`pages written: ${written.filter((p) => p.endsWith('.html')).length}`);
    console.log(`images copied: ${copiedImages.length} (screenshots reuse website/assets/)`);
    console.log(`link targets checked: ${targets.length}`);
    console.log(`missing link targets: ${missing.length}`);
    if (missing.length) {
        for (const m of missing.sort()) console.error(`  MISSING ${m}`);
        process.exitCode = 1;
    }
}

function sectionLabel(relPath) {
    const dir = dirname(relPath);
    if (dir === '.') return 'Documentation';
    const head = dir.split('/')[0];
    return head.charAt(0).toUpperCase() + head.slice(1);
}

function cardGrid(groups, pages, outDir) {
    const cards = groups.map((g) => {
        const links = g.items
            .filter((it) => pages.has(it.key))
            .map((it) => {
                const href = relative(outDir, pages.get(it.key)).split('\\').join('/');
                return `<a href="${href}">${escapeHtml(it.text)}</a>`;
            }).join('\n                ');
        return `        <div class="docs-card">
            <h3>${escapeHtml(g.text)}</h3>
            <div class="docs-card-links">
                ${links}
            </div>
        </div>`;
    }).join('\n');
    return `\n<div class="docs-cards">\n${cards}\n</div>\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    await main();
}
