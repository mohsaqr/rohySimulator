// The page shell and the Markdown pipeline shared by the website's own pages:
// the overview, the articles, the screenshots and the help page
// (build-home.mjs, build-articles.mjs, build-screenshots.mjs, build-help.mjs),
// and the site identity that build-sitemap.mjs checks every page against.
//
// The documentation under website/docs/ is not built here: VitePress builds it
// from docs/ in its website mode (ROHY_SITE_BUILD=1, docs/.vitepress/), with the
// same saqr.me header, footer, type and colours.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import { projectFooter, projectNav } from './navigation.mjs';
export { LICENSE_NAME } from './navigation.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

// The site's own stylesheets and script are addressed with a hash of their
// content, so a browser holding an earlier copy fetches the new one as soon as
// it changes, instead of applying old rules to new markup.
export const versioned = (file) => `${file}?v=${createHash('sha256')
    .update(readFileSync(join(HERE, file))).digest('hex').slice(0, 10)}`;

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
    ogType = 'website', ld = [],
}) {
    const url = canonicalUrl(path);
    const image = absoluteUrl(ogImage);
    const graph = { '@context': 'https://schema.org', '@graph': ld };
    return [
        `    <meta name="description" content="${escapeHtml(description)}">`,
        `    <link rel="canonical" href="${url}">`,
        `    <link rel="icon" href="favicon.svg" type="image/svg+xml">`,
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

// Stable heading ids for links into articles.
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

// The frame of saqr.me (theme/sync-saqrme.mjs copies it): the site is served inside saqr.me,
// so every page opens with saqr.me's own header, menu and search, and closes with its footer.
const THEME = join(HERE, 'theme');
const saqrme = (name) => readFileSync(join(THEME, name), 'utf8').replace(/^<!--[\s\S]*?-->\n/, '').trimEnd();
const SAQRME_HEADER = saqrme('saqrme-header.html');
const SAQRME_SEARCH = saqrme('saqrme-search.html');
const SAQRME_FOOTER = saqrme('saqrme-footer.html');

// All non-documentation pages live at the project root and share one article.
export function shell({
    path, title, description, ogImage = DEFAULT_OG_IMAGE, ogImageAlt, ogType = 'article',
    current, headline, lead, body, ld,
}) {
    if (!path) throw new Error(`shell(): page "${title}" has no path, so it has no canonical URL`);
    const graph = ld ?? [
        webPageLd({ path, title, description }),
        breadcrumbLd([{ name: SITE_NAME, path: 'index.html' }, { name: headline, path }]),
    ];
    return `<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title>
${seoHead({ path, title, description, ogImage, ogImageAlt, ogType, ld: graph })}
    <link rel="stylesheet" href="/assets/tokens.css">
    <script src="/assets/analytics.js" async></script>
    <link rel="stylesheet" href="${versioned('theme/saqrme-chrome.css')}">
    <link rel="stylesheet" href="${versioned('site.css')}">
</head>
<body class="rohy-article">
<a class="skip" href="#top">Skip to content</a>
${SAQRME_HEADER}
${projectNav(current)}
<main class="rohy-wrap" id="top">
    <article class="prose">
        <header>
            <h1>${escapeHtml(headline)}</h1>
${lead ? `            <p class="lede">${escapeHtml(lead)}</p>` : ''}
        </header>
${body.trim()}
    </article>
    ${projectFooter}
</main>
${SAQRME_FOOTER}
<dialog id="lightbox" aria-label="Enlarged figure">
    <button type="button" aria-label="Close figure">×</button>
    <img alt="">
</dialog>
${SAQRME_SEARCH}
<script src="/assets/site.js" defer></script>
<script src="${versioned('site.js')}" defer></script>
</body>
</html>
`;
}

// ── Markdown pipeline ────────────────────────────────────────────────

// Separate the page metadata from the article text.
export function splitFrontmatter(src) {
    if (!/^---\r?\n/.test(src)) return { front: '', body: src };
    const end = src.indexOf('\n---', 4);
    if (end === -1) return { front: '', body: src };
    const nl = src.indexOf('\n', end + 1);
    return { front: src.slice(4, end), body: nl === -1 ? '' : src.slice(nl + 1) };
}


const KNOWN_TAGS = new Set(('a abbr address area article aside audio b base bdi bdo blockquote body br button canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup hr html i iframe img input ins kbd label legend li link main map mark menu meta meter nav noscript object ol optgroup option output p param picture pre progress q rp rt ruby s samp script section select slot small source span strong style sub summary sup table tbody td template textarea tfoot th thead time title tr track u ul var video wbr').split(' '));

// Markdown may contain shell placeholders such as <snapshot-name> in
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

// VitePress handles its own containers and operator manuals.
export function renderBody(markdown, { rewriteHref, rewriteImgSrc, escapedTokens = [] }) {
    let body = decodeEntitiesInCode(
        escapeUnknownTags(marked.parse(markdown, { async: false }), escapedTokens),
    ).replace(/<img\s+src="([^"]*)"/g, (_, src) => `<img src="${escapeHtml(rewriteImgSrc(src))}"`)
        .replace(/<a\s+href="([^"]*)"/g, (_, href) => `<a href="${escapeHtml(rewriteHref(href))}"`)
        .replace(/^<h1[^>]*>[\s\S]*?<\/h1>\s*/, '');

    // Ids on every heading level a link may target, deduplicated in document
    // order, with the GitHub spelling added as an alias when it differs.
    const used = new Map();
    let sections = 0;
    body = body.replace(/<h([234])>([\s\S]*?)<\/h\1>/g, (_, level, inner) => {
        let id = slugify(inner) || 'section';
        const n = used.get(id) || 0;
        used.set(id, n + 1);
        if (n > 0) id = `${id}-${n}`;
        const alt = githubSlug(inner);
        const alias = alt && alt !== id && !used.has(alt)
            ? `<span class="anchor-alias" id="${alt}"></span>` : '';
        if (alias) used.set(alt, 1);
        if (level === '2') sections++;
        return `${alias}<h${level} id="${id}">${inner}</h${level}>`;
    });

    body = body.replace(/<table>/g, '<div class="table-wrap"><table>')
        .replace(/<\/table>/g, '</table></div>');

    return { body, sections };
}
