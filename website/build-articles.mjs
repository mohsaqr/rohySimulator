// Generates the article pages (features.html, modules.html, components.html)
// from the Markdown files in website/articles/.
//
//   node website/build-articles.mjs            (run from anywhere)
//
// Each article starts with a frontmatter block that sets the page: its output
// file, title, description, navigation key, eyebrow, headline and lead. The
// body is Markdown with raw <figure> blocks for screenshots; pictures are
// referenced relative to website/ and must exist. The page shell and the
// Markdown pipeline come from site-shell.mjs, so the header, the footer and
// the search metadata match every other page.

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderBody, shell, splitFrontmatter, subnavHtml } from './site-shell.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, 'articles');
const REQUIRED = ['out', 'key', 'title', 'description', 'eyebrow', 'headline', 'lead'];

// Flat `key: value` frontmatter; values may be quoted.
function readFront(front) {
    const out = {};
    for (const line of front.split(/\r?\n/)) {
        const m = line.match(/^([a-z]+):\s*(.*)$/);
        if (m) out[m[1]] = m[2].trim().replace(/^"(.*)"$/, '$1');
    }
    return out;
}

const rewriteHref = (href) => href;
function rewriteImgSrc(src) {
    if (!/^(https?:|data:)/.test(src) && !existsSync(join(HERE, src))) {
        throw new Error(`article image is missing from website/: ${src}`);
    }
    return src;
}

const files = readdirSync(SRC).filter((f) => f.endsWith('.md')).sort();
for (const file of files) {
    const { front, body: md } = splitFrontmatter(readFileSync(join(SRC, file), 'utf8'));
    const meta = readFront(front);
    const absent = REQUIRED.filter((k) => !meta[k]);
    if (absent.length) throw new Error(`${file}: frontmatter lacks ${absent.join(', ')}`);

    // Raw <figure> blocks bypass the image rewriter, so check their pictures here.
    for (const [, src] of md.matchAll(/<img[^>]+src="([^"]+)"/g)) rewriteImgSrc(src);

    const { body, sections } = renderBody(md, { rewriteHref, rewriteImgSrc, dropFirstH1: true });
    const html = shell({
        depth: 0,
        path: meta.out,
        title: meta.title,
        description: meta.description,
        ogImage: meta.image || undefined,
        current: meta.key,
        eyebrow: meta.eyebrow,
        headline: meta.headline,
        lead: meta.lead,
        subnav: subnavHtml(sections),
        body,
        bodyClass: 'md-body article-body',
    });
    writeFileSync(join(HERE, meta.out), html, 'utf8');
    console.log(`${meta.out} written from articles/${file}: ${sections.length} sections`);
}
