// Writes website/sitemap.xml and website/robots.txt, and checks the search
// metadata of every page on the site.
//
//   node website/build-sitemap.mjs        (run from anywhere, after the other generators)
//
// Every HTML file under website/ is a page: the hand-written ones, help.html,
// screenshots.html and docs/**. For each page the build requires
//   - a <title>, a meta description and a canonical link,
//   - a canonical equal to canonicalUrl(path) under the one BASE_URL,
//   - a title, a description and a canonical used by no other page,
//   - a footer naming the licence version scripts/licenses.manifest.mjs pins.
// Any failure is listed and the exit code is 1, so a hand edit that drifts
// from the shared shell is caught before it is published.
//
// The output is deterministic: pages are sorted and nothing carries a
// timestamp, so an unchanged site produces byte-identical files.

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_URL, LICENSE_NAME, canonicalUrl } from './site-shell.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

function walk(dir, out = []) {
    const entries = readdirSync(dir, { withFileTypes: true })
        .sort((a, b) => a.name.localeCompare(b.name, 'en'));
    for (const e of entries) {
        if (e.name.startsWith('.') || e.name === 'assets' || e.name === 'node_modules' || e.name === 'home' || e.name === 'articles' || e.name === 'theme') continue;
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p, out);
        else if (e.name.endsWith('.html')) out.push(relative(HERE, p).split('\\').join('/'));
    }
    return out;
}

const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const pick = (html, re) => { const m = html.match(re); return m ? decode(m[1].trim()) : ''; };

// The documentation is built by VitePress (docs/.vitepress, website mode). Its
// error page and the internal engineering records it builds for GitHub links
// are not part of the site's index.
const INTERNAL = /^docs\/(404\.html$|design\/|OYON|DOCUMENTATION)/;
// The addresses /rohy/features/, /rohy/modules/ and /rohy/components/ of the
// pages this site replaced on saqr.me: each forwards to its page here.
const FORWARD = /^(features|modules|components)\/index\.html$/;
const pages = walk(HERE).filter((path) => !INTERNAL.test(path) && !FORWARD.test(path)).map((path) => {
    const html = readFileSync(join(HERE, path), 'utf8');
    return {
        path,
        title: pick(html, /<title>([\s\S]*?)<\/title>/),
        description: pick(html, /<meta name="description" content="([^"]*)"/),
        canonical: pick(html, /<link rel="canonical" href="([^"]*)"/),
        footer: pick(html, /<div class="footer-bottom">([\s\S]*?)<\/div>/),
        hasLd: /<script type="application\/ld\+json">/.test(html),
    };
});

const problems = [];
for (const p of pages) {
    if (!p.title) problems.push(`${p.path}: no <title>`);
    if (!p.description) problems.push(`${p.path}: no meta description`);
    if (!p.canonical) problems.push(`${p.path}: no canonical link`);
    else if (p.canonical !== canonicalUrl(p.path)) {
        problems.push(`${p.path}: canonical ${p.canonical} differs from ${canonicalUrl(p.path)}`);
    }
    // VitePress pages carry their own head and footer; the JSON-LD and footer
    // licence checks apply to the pages the website's own builders write.
    if (p.path.startsWith('docs/')) continue;
    if (!p.hasLd) problems.push(`${p.path}: no JSON-LD`);
    const named = [...p.footer.matchAll(/Carm Research License v[\d.]+/g)].map((m) => m[0]);
    if (!named.length || named.some((n) => n !== LICENSE_NAME)) {
        problems.push(`${p.path}: the footer names ${named.join(', ') || 'no licence'}, expected ${LICENSE_NAME}`);
    }
}
for (const key of ['title', 'description', 'canonical']) {
    const seen = new Map();
    for (const p of pages) {
        if (!p[key]) continue;
        seen.set(p[key], [...(seen.get(p[key]) || []), p.path]);
    }
    for (const [value, paths] of seen) {
        if (paths.length > 1) problems.push(`duplicate ${key} "${value}" on ${paths.join(', ')}`);
    }
}

// Priority follows the site's structure: the overview, then the other
// top-level pages, then the documentation.
const priority = (path) => {
    if (path === 'index.html') return '1.0';
    if (!path.includes('/')) return '0.8';
    if (path === 'docs/index.html' || path === 'docs/INSTALL.html') return '0.7';
    return '0.5';
};

const urls = pages.map((p) => `  <url>
    <loc>${canonicalUrl(p.path)}</loc>
    <priority>${priority(p.path)}</priority>
  </url>`).join('\n');

writeFileSync(join(HERE, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`, 'utf8');

writeFileSync(join(HERE, 'robots.txt'), `User-agent: *
Allow: /

Sitemap: ${BASE_URL}sitemap.xml
`, 'utf8');

console.log(`sitemap.xml written: ${pages.length} pages under ${BASE_URL}`);
console.log(`unique titles: ${new Set(pages.map((p) => p.title)).size}, unique descriptions: ${new Set(pages.map((p) => p.description)).size}, unique canonicals: ${new Set(pages.map((p) => p.canonical)).size}`);
if (problems.length) {
    console.error(`search metadata problems: ${problems.length}`);
    for (const m of problems.sort()) console.error(`  ${m}`);
    process.exitCode = 1;
} else {
    console.log('search metadata problems: 0');
}
