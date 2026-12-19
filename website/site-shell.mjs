// The page shell and the Markdown pipeline shared by the website's own pages:
// the overview, the articles, the screenshots and the help page
// (build-home.mjs, build-articles.mjs, build-screenshots.mjs, build-help.mjs),
// and the site identity that build-sitemap.mjs checks every page against.
//
// The documentation under website/docs/ is not built here: VitePress builds it
// from docs/ in its website mode (ROHY_SITE_BUILD=1, docs/.vitepress/), with the
// same saqr.me header, footer, type and colours.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import { CARM_LICENSE_VERSION } from '../scripts/licenses.manifest.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = 'https://github.com/mohsaqr/rohySimulator';
const BLOB = `${REPO}/blob/main/`;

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
                <a href="${rel}docs/licence.html">License</a>
            </div>
            <div class="footer-col">
                <h4>Docs</h4>
${docs}
            </div>
        </div>
        <div class="footer-bottom">
            <span>© 2026 Mohammed Saqr · <a href="${rel}docs/licence.html">${LICENSE_NAME} with the Rohy Additional Permission</a></span>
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
    const article = `        <article class="${bodyClass}">
${body.trimEnd()}
        </article>`;
    const main = sidebar
        ? `<section class="page-body">
    <div class="wrap docs-grid">
${sidebar}
        <div class="docs-main">
${article}
        </div>
    </div>
</section>`
        : `<section class="page-body">
    <div class="wrap">
${article}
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
