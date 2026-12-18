// Writes the shared header and footer into the hand-written pages
// (rooms.html, whats-new.html, about.html), with the stylesheets and scripts, so they match the
// generated pages, and points their canonical links at the current BASE_URL.
//
//   node website/sync-chrome.mjs            (run from anywhere)

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_URL, footerHtml, headLinks, navHtml, pageEndHtml } from './build-docs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGES = [['rooms.html', 'rooms'], ['whats-new.html', 'whats-new'], ['about.html', 'about']];

for (const [file, key] of PAGES) {
    const path = join(HERE, file);
    let html = readFileSync(path, 'utf8');
    // Each part of the frame is found by its markers, or, on a page not yet converted, by the
    // markup the frame had before saqr.me's (the dark site's fixed nav, footer, font links).
    const parts = [
        [/<!-- chrome:header -->[\s\S]*?<!-- \/chrome:header -->|<header class="nav">[\s\S]*?<\/header>/, navHtml('', key), 'header'],
        [/<!-- chrome:footer -->[\s\S]*?<!-- \/chrome:footer -->|<footer>[\s\S]*?<\/footer>/, footerHtml(''), 'footer'],
        [/ *<!-- chrome:head -->[\s\S]*?<!-- \/chrome:head -->| *<link rel="preconnect" href="https:\/\/fonts.googleapis.com">[\s\S]*?<link rel="stylesheet" href="site.css">/, headLinks(''), 'stylesheets'],
        [/<!-- chrome:end -->[\s\S]*?<!-- \/chrome:end -->|<script src="site.js"><\/script>/, pageEndHtml(''), 'scripts'],
    ];
    for (const [re, replacement, what] of parts) {
        const m = html.match(re);
        if (!m) throw new Error(`${file}: ${what} block not found`);
        html = html.replace(m[0], () => replacement);
    }
    const canonical = html.match(/<link rel="canonical" href="([^"]+)">/);
    if (!canonical) throw new Error(`${file}: no canonical link`);
    const oldBase = canonical[1].slice(0, canonical[1].length - file.length);
    if (oldBase !== BASE_URL) html = html.split(oldBase).join(BASE_URL);
    writeFileSync(path, html, 'utf8');
    console.log(`${file}: frame synced`);
}
