// Checks every link and picture address in the built website, the VitePress
// documentation included, and fails the build when one points nowhere.
//
//   node website/check-links.mjs            (run from anywhere, after the build)
//
// The site is served at /rohy/ inside saqr.me. An address under /rohy/ is
// checked against website/; any other root-relative address belongs to saqr.me
// (its header, footer, tokens and script) and is not checked here. Fragments
// are checked against the ids of the target page.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SKIP_DIRS = new Set(['assets', 'home', 'articles', 'theme', 'node_modules']);

function walk(dir, out = []) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.name.startsWith('.') || SKIP_DIRS.has(e.name)) continue;
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p, out);
        else if (e.name.endsWith('.html')) out.push(p);
    }
    return out;
}

// Source files can exist locally while being excluded from the preview.
const unpublished = /(^|\/)(?:home\/|articles\/|README\.md$|[^/]*\.mjs$|\.DS_Store$)/;
const idCache = new Map();
function idsOf(file) {
    if (!idCache.has(file)) {
        const html = readFileSync(file, 'utf8');
        idCache.set(file, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
    }
    return idCache.get(file);
}

const decode = (s) => s.replace(/&amp;/g, '&');
const pages = walk(HERE);
const broken = [];
let checked = 0;
for (const page of pages) {
    const html = readFileSync(page, 'utf8')
        // Code samples and inline scripts may contain address-like text.
        .replace(/<(pre|script|code)\b[\s\S]*?<\/\1>/g, '');
    for (const [, raw] of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
        const url = decode(raw);
        if (/^([a-z][a-z0-9+.-]*:|\/\/|#$)/i.test(url)) continue;
        if (url.startsWith('/') && !url.startsWith('/rohy/')) continue;
        const [address, fragment] = url.split('#');
        const path = address.split('?')[0];
        let target = page;
        if (path) {
            target = path.startsWith('/rohy/')
                ? join(HERE, decodeURIComponent(path.slice('/rohy/'.length)))
                : resolve(dirname(page), decodeURIComponent(path));
            if (existsSync(target) && statSync(target).isDirectory()) target = join(target, 'index.html');
        }
        checked += 1;
        const where = relative(HERE, page);
        const local = relative(HERE, target).replaceAll('\\', '/');
        if (local.startsWith('../') || unpublished.test(local)) {
            broken.push(`${where} -> ${url} (outside the published site)`);
            continue;
        }
        if (!existsSync(target)) { broken.push(`${where} -> ${url}`); continue; }
        if (fragment && target.endsWith('.html') && !idsOf(target).has(decodeURIComponent(fragment))) {
            broken.push(`${where} -> ${url} (no id "${fragment}")`);
        }
    }
}

console.log(`pages checked: ${pages.length}, addresses checked: ${checked}`);
console.log(`broken addresses: ${broken.length}`);
for (const b of broken.slice(0, 40)) console.log(`  ${b}`);
if (broken.length) process.exit(1);
