#!/usr/bin/env node
// Makes sure the sqlite3 native binding can be loaded on THIS machine, and
// compiles it from source when it cannot.
//
// Why: sqlite3 6 installs a prebuilt binary that needs glibc 2.38. On Debian 12
// (the Docker image's base, glibc 2.36) and Ubuntu 22.04 that binary downloads
// fine and then fails at the first `require('sqlite3')`:
//   /lib/x86_64-linux-gnu/libm.so.6: version `GLIBC_2.38' not found
// so the server does not start. Nothing in `npm install` notices, because the
// download succeeded. This step loads the binding once, right after install,
// and rebuilds it with node-gyp against the local glibc when the load fails.
// A machine where the prebuilt binary works compiles nothing.
//
// `--force` compiles even when the installed binary loads.
//
// Runs from `postinstall`. Imports node built-ins only, because the Docker
// install layer holds package.json, OyonR/ and scripts/ and nothing else.

import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptPath = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(scriptPath), '..');

const BUILD_TOOLS_HINT = [
    'Compiling sqlite3 needs python3, make and a C++ compiler:',
    '  Debian / Ubuntu : sudo apt-get install -y python3 make g++',
    '  RHEL / Fedora   : sudo dnf install -y python3 make gcc-c++',
    '  macOS           : xcode-select --install',
    'Then run: node scripts/ensure-sqlite3.mjs',
].join('\n');

// Loads the binding in a child process: a failed dlopen cannot be retried in
// the same process, and the check must see the file as it is on disk now.
function loadInChild() {
    const r = spawnSync(process.execPath, ['-e', "require('sqlite3')"], { cwd: repoRoot, encoding: 'utf8' });
    return { ok: r.status === 0, detail: (r.stderr || '').trim() };
}

function sqlite3Dir() {
    const require = createRequire(path.join(repoRoot, 'package.json'));
    try {
        return path.dirname(require.resolve('sqlite3/package.json'));
    } catch {
        return null;
    }
}

// `node-gyp rebuild` in the package directory is what sqlite3's own install
// script falls back to when there is no prebuilt binary.
function rebuildFromSource() {
    const dir = sqlite3Dir();
    if (!dir) return { ok: false, detail: 'sqlite3 is not installed' };
    let nodeGyp;
    try {
        nodeGyp = createRequire(path.join(dir, 'package.json')).resolve('node-gyp/bin/node-gyp.js');
    } catch {
        return { ok: false, detail: 'node-gyp is not installed (it is an optional dependency of sqlite3); run `npm install` without --omit=optional' };
    }
    const r = spawnSync(process.execPath, [nodeGyp, 'rebuild'], { cwd: dir, stdio: 'inherit' });
    return { ok: r.status === 0, detail: r.status === 0 ? '' : `node-gyp rebuild exited with ${r.status ?? r.signal}` };
}

/**
 * @returns {'loaded' | 'rebuilt' | 'absent' | 'failed'}
 */
export function ensureSqlite3({
    installed = () => sqlite3Dir() !== null,
    load = loadInChild,
    rebuild = rebuildFromSource,
    log = (line) => process.stderr.write(`${line}\n`),
    force = false,
} = {}) {
    // `npm ci --omit=…` layouts and the lint job never open a database.
    if (!installed()) return 'absent';
    if (force) {
        log('[ensure-sqlite3] --force: compiling whether or not the installed binary loads.');
    } else {
        const first = load();
        if (first.ok) return 'loaded';
        const reason = first.detail.split('\n').find((l) => /Error|not found/.test(l)) || first.detail.split('\n')[0] || 'unknown error';
        log(`[ensure-sqlite3] the prebuilt sqlite3 binary does not load here: ${reason.trim()}`);
    }
    log('[ensure-sqlite3] compiling sqlite3 from source (about a minute)…');
    const built = rebuild();
    if (!built.ok) {
        log(`[ensure-sqlite3] compile failed: ${built.detail}`);
        log(BUILD_TOOLS_HINT);
        return 'failed';
    }
    const second = load();
    if (!second.ok) {
        log(`[ensure-sqlite3] compiled, but the binding still does not load:\n${second.detail}`);
        return 'failed';
    }
    log('[ensure-sqlite3] sqlite3 compiled from source and loads.');
    return 'rebuilt';
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
    process.exit(ensureSqlite3({ force: process.argv.includes('--force') }) === 'failed' ? 1 : 0);
}
