// Writes the shared header and footer into the hand-written pages
// (rooms.html, whats-new.html, about.html), so their navigation matches the
// generated pages, and points their canonical links at the current BASE_URL.
//
//   node website/sync-chrome.mjs            (run from anywhere)

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_URL, footerHtml, navHtml } from './build-docs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGES = [['rooms.html', 'rooms'], ['whats-new.html', 'whats-new'], ['about.html', 'about']];

for (const [file, key] of PAGES) {
    const path = join(HERE, file);
    let html = readFileSync(path, 'utf8');
    const header = html.match(/<header class="nav">[\s\S]*?<\/header>/);
    const footer = html.match(/<footer>[\s\S]*?<\/footer>/);
    if (!header || !footer) throw new Error(`${file}: header or footer block not found`);
    html = html.replace(header[0], navHtml('', key)).replace(footer[0], footerHtml(''));
    const canonical = html.match(/<link rel="canonical" href="([^"]+)">/);
    if (!canonical) throw new Error(`${file}: no canonical link`);
    const oldBase = canonical[1].slice(0, canonical[1].length - file.length);
    if (oldBase !== BASE_URL) html = html.split(oldBase).join(BASE_URL);
    writeFileSync(path, html, 'utf8');
    console.log(`${file}: header and footer synced`);
}
