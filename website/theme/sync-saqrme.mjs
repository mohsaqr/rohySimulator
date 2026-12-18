// Copies the frame of saqr.me into website/theme/, so every Rohy page carries the same
// header, menu, search box and footer as the rest of saqr.me:
//
//   saqrme-header.html  the <header class="site-header"> of a saqr.me page under Works
//   saqrme-search.html  the search dialog that the header's search button opens
//   saqrme-footer.html  the <footer class="site-footer">
//   saqrme-chrome.css   the rules of saqr.me's site.css that style those three, and nothing else
//
// The colours, type and font come from saqr.me's own /assets/tokens.css and the menus and
// search from /assets/site.js, which every page links root-relative: the site is served
// inside saqr.me. Run this when saqr.me's menu or header changes, then rebuild:
//
//   node website/theme/sync-saqrme.mjs && npm run website:build

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ORIGIN = process.env.SAQRME_ORIGIN || 'https://saqr.me';
// A page under Works, so the copied header marks Works as the current section.
const PAGE = `${ORIGIN}/software/`;

async function get(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return res.text();
}

function block(html, re, what) {
    const m = html.match(re);
    if (!m) throw new Error(`saqr.me page: no ${what} found; the copy was not changed`);
    return m[0];
}

// Selectors that belong to the header, menus, search dialog and footer.
const CHROME = /site-header|header-tools|tool-btn|site-footer|footer-links|\.menu\b|\.menu-|submenu|sub-toggle|has-sub|nav-toggle|\.caret|#search|\.search-|#site-nav|\.brand\b|\.copy\b|\.kind\b/;

// Split a stylesheet into top-level blocks: [{ prelude, body }] (body without braces), plus
// bare statements such as @import, which are dropped.
function blocks(css) {
    const out = [];
    let i = 0;
    while (i < css.length) {
        const open = css.indexOf('{', i);
        if (open < 0) break;
        let depth = 1;
        let j = open + 1;
        while (j < css.length && depth > 0) {
            if (css[j] === '{') depth++;
            else if (css[j] === '}') depth--;
            j++;
        }
        const prelude = css.slice(i, open).replace(/\/\*[\s\S]*?\*\//g, '').trim();
        out.push({ prelude, body: css.slice(open + 1, j - 1) });
        i = j;
    }
    return out;
}

// Keep only chrome selectors of a rule; null when none is left.
function keepRule(prelude, body) {
    const kept = prelude.split(',').map((s) => s.trim()).filter((s) => CHROME.test(s));
    return kept.length ? `${kept.join(', ')} {${body}}` : null;
}

function filterCss(css) {
    const rules = [];
    for (const { prelude, body } of blocks(css)) {
        if (prelude.startsWith('@media') || prelude.startsWith('@supports')) {
            const inner = blocks(body).map((b) => keepRule(b.prelude, b.body)).filter(Boolean);
            if (inner.length) rules.push(`${prelude} {\n  ${inner.join('\n  ')}\n}`);
        } else if (prelude === ':root') {
            rules.push(`:root {${body}}`);
        } else if (!prelude.startsWith('@')) {
            const rule = keepRule(prelude, body);
            if (rule) rules.push(rule);
        }
    }
    return rules;
}

const html = await get(PAGE);
const header0 = block(html, /<header class="site-header">[\s\S]*?<\/header>/, 'site header');
// The copied page's own menu entry is not the current page on Rohy's pages; Works stays marked.
const header = header0.replace(/ aria-current="page"/g, '');
const search = block(html, /<dialog id="search"[\s\S]*?<\/dialog>/, 'search dialog');
const footer = block(html, /<footer class="site-footer">[\s\S]*?<\/footer>/, 'site footer');
if (!/data-active|aria-current/.test(header)) throw new Error('saqr.me header marks no current section');

// site.css, then design.css, in the order saqr.me loads them (design.css refines the header
// and footer). :root blocks are kept whole: they only define variables, such as --gutter.
const rules = [];
for (const sheet of ['site.css', 'design.css']) rules.push(...filterCss(await get(`${ORIGIN}/assets/${sheet}`)));
if (rules.length < 20) throw new Error(`only ${rules.length} header and footer rules found in saqr.me's site.css; the copy was not changed`);

const stamp = `copied from ${PAGE} by theme/sync-saqrme.mjs; do not edit, run the script again`;
writeFileSync(join(HERE, 'saqrme-header.html'), `<!-- ${stamp} -->\n${header}\n`);
writeFileSync(join(HERE, 'saqrme-search.html'), `<!-- ${stamp} -->\n${search}\n`);
writeFileSync(join(HERE, 'saqrme-footer.html'), `<!-- ${stamp} -->\n${footer}\n`);
writeFileSync(join(HERE, 'saqrme-chrome.css'), `/* The header, menus, search and footer rules of ${ORIGIN}/assets/site.css, ${stamp}. */\n${rules.join('\n')}\n`);
console.log(`saqr.me frame copied: header ${header.length} B, footer ${footer.length} B, ${rules.length} style rules`);
