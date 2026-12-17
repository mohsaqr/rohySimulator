// Contract tests for the documented install paths.
//
// Every path below was broken while the whole suite stayed green, because no
// test ever read the install files. These are static checks plus a few cheap
// executions of the helper scripts (no network, no Docker), so a regression
// shows up here before an operator types the command.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

const COMPOSE = 'deploy/docker/compose.yml';
const COMPOSE_IMAGE = 'deploy/docker/compose.image.yml';
const LOCAL_INSTALL = 'deploy/local-install.sh';
const BOOTSTRAP = 'deploy/bootstrap.sh';
const CLONE_ROOM3D = 'scripts/clone-room3d.sh';

/** Shell source with full-line comments removed, so prose about a command is not mistaken for the command. */
const shellCode = (src) => src.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n');

// Regression lock: docs/INSTALL.md's "Docker pull" path told operators to
// `sed 's|build:.*|image: ghcr.io/mohsaqr/rohy:latest|' compose.yml`, which
// left context/dockerfile/args indented under `image:` — invalid YAML that
// Compose rejects. The published image now has its own compose file.
describe('deploy/docker/compose.image.yml — the published-image path', () => {
    const doc = yaml.load(read(COMPOSE_IMAGE));
    const base = yaml.load(read(COMPOSE));

    it('parses and runs the published ghcr.io image, with no build block', () => {
        expect(doc.services.rohy.image).toMatch(/^ghcr\.io\/mohsaqr\/rohy:/);
        expect(doc.services.rohy.build).toBeUndefined();
        expect(doc.services.caddy).toBeTruthy();
    });

    it('fixes the project name so the volumes do not depend on the folder', () => {
        expect(doc.name).toBe('rohy');
    });

    it('matches compose.yml in everything but how the image is obtained', () => {
        const strip = (svc) => Object.fromEntries(Object.entries(svc).filter(([k]) => k !== 'build' && k !== 'image'));
        expect(strip(doc.services.rohy)).toEqual(strip(base.services.rohy));
        expect(doc.services.caddy).toEqual(base.services.caddy);
        expect(doc.volumes).toEqual(base.volumes);
        expect(doc.networks).toEqual(base.networks);
    });

    it('has no nested interpolation (Compose rejects the whole file)', () => {
        const code = read(COMPOSE_IMAGE).split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
        expect(code).not.toMatch(/\$\{[^}]*\$\{/);
    });

    it('mounts a Caddyfile that ships beside it', () => {
        expect(doc.services.caddy.volumes).toContain('./Caddyfile:/etc/caddy/Caddyfile:ro');
        expect(fs.existsSync(path.join(REPO, 'deploy', 'docker', 'Caddyfile'))).toBe(true);
    });
});

describe('docs do not rewrite compose.yml with sed', () => {
    it.each(['docs/INSTALL.md', 'README.md'])('%s', (file) => {
        const src = read(file);
        expect(src).not.toMatch(/\bsed\s[^\n]*compose[^\n]*\.yml/);
        expect(src).toMatch(/compose\.image\.yml/);
    });
});

// Regression lock: deploy/local-install.sh and deploy/bootstrap.sh cloned
// dynajs but never fetched the ../3D sibling (rohy-3d-patient-room,
// file:../3D), so `npm run build` died in prebuild → verify:room3d on every
// fresh machine.
describe('installers fetch the 3D patient-room sibling before npm install', () => {
    it.each([
        [LOCAL_INSTALL, /^\s*npm install --prefer-offline/m],
        [BOOTSTRAP, /cd '\$REPO_SRC' && npm install/],
    ])('%s', (file, rohyInstall) => {
        const code = shellCode(read(file));
        const clone = code.search(/scripts\/clone-room3d\.sh/);
        const install = code.search(rohyInstall);
        expect(clone, 'clone-room3d.sh is never called').toBeGreaterThan(-1);
        expect(install, 'the rohy npm install line moved; update this test').toBeGreaterThan(-1);
        expect(clone).toBeLessThan(install);
    });

    it.each([LOCAL_INSTALL, BOOTSTRAP, CLONE_ROOM3D])('%s is valid bash', (file) => {
        expect(() => execFileSync('bash', ['-n', path.join(REPO, file)])).not.toThrow();
    });
});

// Regression lock: local-install.sh wrote its JWT_SECRET to the repo-root
// .env, which nothing reads (the server loads server/.env), and built with the
// /rohy/ base path although nothing in front of Express strips that prefix —
// so the server refused to start, and would have served a blank page if it had.
describe('deploy/local-install.sh produces a runnable install', () => {
    const code = shellCode(read(LOCAL_INSTALL));

    it('writes the env file the server actually loads', () => {
        expect(code).toMatch(/^ENV_FILE="\$REPO_DIR\/server\/\.env"$/m);
        expect(read('server/bootstrap-env.js')).toMatch(/path\.join\(__dirname, '\.env'\)/);
    });

    it('builds for the site root, not the proxied /rohy/ base', () => {
        expect(code).toMatch(/npm run build:e2e/);
        expect(code).not.toMatch(/^\s*npm run build\s*$/m);
        expect(read('package.json')).toMatch(/"build:e2e": "vite build --base=\/ /);
        expect(code).not.toMatch(/FRONTEND_URL="[^"\n]*\/rohy"/);
    });
});

describe('scripts/clone-room3d.sh is idempotent', () => {
    const contract = JSON.parse(read('scripts/room3d-version.json'));
    const run = (dest) => spawnSync('bash', [path.join(REPO, CLONE_ROOM3D), dest], { encoding: 'utf8' });

    it('treats the pinned version already in place as success, without cloning', () => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rohy-3d-'));
        try {
            const dest = path.join(tmp, '3D');
            fs.mkdirSync(path.join(dest, 'src'), { recursive: true });
            fs.writeFileSync(path.join(dest, 'package.json'), JSON.stringify({ version: contract.version }));
            fs.writeFileSync(path.join(dest, 'src', 'main.js'), '');
            const r = run(dest);
            expect(r.status, r.stderr).toBe(0);
            expect(r.stdout).toMatch(/already installed/);
        } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    });

    it('refuses, and leaves alone, anything else at the destination', () => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rohy-3d-'));
        try {
            const dest = path.join(tmp, '3D');
            fs.mkdirSync(dest);
            fs.writeFileSync(path.join(dest, 'package.json'), JSON.stringify({ version: '0.0.0-other' }));
            const r = run(dest);
            expect(r.status).toBe(1);
            expect(r.stderr).toMatch(/0\.0\.0-other/);
            expect(fs.readFileSync(path.join(dest, 'package.json'), 'utf8')).toMatch(/0\.0\.0-other/);
        } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    });
});

// Regression lock: in the container, `npm run setup:content` installed into
// /opt/rohy/server/plugin-content — the container's own layer — so replacing
// the container on an image upgrade silently discarded ~780 MB of imaging.
describe('Docker keeps the imaging content on a volume', () => {
    const dockerfile = read('deploy/docker/Dockerfile');

    it('the image points ROHY_STARTER_CONTENT_DIR at a declared, node-owned volume', () => {
        expect(dockerfile).toMatch(/ROHY_STARTER_CONTENT_DIR=\/var\/lib\/rohy-content/);
        expect(dockerfile).toMatch(/VOLUME \[[^\]]*"\/var\/lib\/rohy-content"/);
        expect(dockerfile).toMatch(/mkdir -p \/var\/lib\/rohy-content && chown node:node \/var\/lib\/rohy-content/);
    });

    it.each([COMPOSE, COMPOSE_IMAGE])('%s mounts a named volume there', (file) => {
        const doc = yaml.load(read(file));
        expect(doc.services.rohy.volumes).toContain('rohy-content:/var/lib/rohy-content');
        expect(Object.keys(doc.volumes)).toContain('rohy-content');
    });

    it('setup-content installs into ROHY_STARTER_CONTENT_DIR, the directory the server reads', () => {
        const sources = JSON.parse(read('scripts/content-sources.json'));
        const pathology = sources.archives.find((a) => a.plugin === 'pathology');
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rohy-content-'));
        try {
            fs.mkdirSync(path.join(tmp, 'pathology'));
            fs.writeFileSync(path.join(tmp, 'pathology', 'content.json'),
                JSON.stringify({ version: pathology.contentVersion }));
            // An installed stamp at the current version is a no-op, so this
            // proves which directory was consulted without any download.
            const r = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'setup-content.mjs'), '--only', 'pathology'], {
                encoding: 'utf8',
                env: { ...process.env, ROHY_STARTER_CONTENT_DIR: tmp },
            });
            expect(r.status, r.stderr).toBe(0);
            expect(r.stdout).toMatch(/pathology: already installed/);
        } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
        expect(read('server/routes/plugins-routes.js')).toMatch(/process\.env\.ROHY_STARTER_CONTENT_DIR/);
    });
});
