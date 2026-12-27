// scripts/ensure-sqlite3.mjs: the install step that compiles sqlite3 when its
// prebuilt binary cannot be loaded on the machine.

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureSqlite3 } from '../../../scripts/ensure-sqlite3.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (rel) => fs.readFileSync(path.join(repoRoot, rel), 'utf8');

const GLIBC = "Error: /lib/x86_64-linux-gnu/libm.so.6: version `GLIBC_2.38' not found (required by node_sqlite3.node)";

function harness({ loads, rebuildOk = true, installed = true, force = false }) {
    const calls = { load: 0, rebuild: 0 };
    const lines = [];
    const result = ensureSqlite3({
        installed: () => installed,
        load: () => {
            const ok = loads[Math.min(calls.load, loads.length - 1)];
            calls.load += 1;
            return { ok, detail: ok ? '' : `node:internal/modules/cjs/loader:1\n${GLIBC}\n    at bindings` };
        },
        rebuild: () => {
            calls.rebuild += 1;
            return { ok: rebuildOk, detail: rebuildOk ? '' : 'node-gyp rebuild exited with 1' };
        },
        log: (line) => lines.push(line),
        force,
    });
    return { result, calls, text: lines.join('\n') };
}

describe('ensure-sqlite3', () => {
    it('compiles nothing when the prebuilt binary loads', () => {
        const { result, calls, text } = harness({ loads: [true] });
        expect(result).toBe('loaded');
        expect(calls).toEqual({ load: 1, rebuild: 0 });
        expect(text).toBe('');
    });

    // Regression lock: sqlite3 6.0.1's prebuilt binary needs glibc 2.38; on Debian 12 (the Docker image) the install succeeded and the server died at boot (v3.1.56)
    it('compiles from source when the binary does not load, and checks it again', () => {
        const { result, calls, text } = harness({ loads: [false, true] });
        expect(result).toBe('rebuilt');
        expect(calls).toEqual({ load: 2, rebuild: 1 });
        expect(text).toContain("GLIBC_2.38' not found");
    });

    it('fails the install, naming the build tools, when the compile fails', () => {
        const { result, calls, text } = harness({ loads: [false], rebuildOk: false });
        expect(result).toBe('failed');
        expect(calls).toEqual({ load: 1, rebuild: 1 });
        expect(text).toContain('python3, make and a C++ compiler');
        expect(text).toContain('apt-get install -y python3 make g++');
    });

    it('fails when the compiled binding still does not load', () => {
        const { result, calls } = harness({ loads: [false, false] });
        expect(result).toBe('failed');
        expect(calls).toEqual({ load: 2, rebuild: 1 });
    });

    it('--force compiles although the binary loads', () => {
        const { result, calls } = harness({ loads: [true], force: true });
        expect(result).toBe('rebuilt');
        expect(calls).toEqual({ load: 1, rebuild: 1 });
    });

    it('does nothing where sqlite3 is not installed', () => {
        const { result, calls } = harness({ loads: [false], installed: false });
        expect(result).toBe('absent');
        expect(calls).toEqual({ load: 0, rebuild: 0 });
    });

    it('loads the binding that is installed in this repository', () => {
        expect(ensureSqlite3({ log: () => {} })).toBe('loaded');
    });
});

describe('ensure-sqlite3 is wired into every install path', () => {
    it('runs first in postinstall', () => {
        const pkg = JSON.parse(read('package.json'));
        expect(pkg.scripts.postinstall.startsWith('node scripts/ensure-sqlite3.mjs && ')).toBe(true);
    });

    // The Docker install layer holds package.json, OyonR/ and scripts/ only.
    it('imports node built-ins only, and scripts/ is in the image layer before npm ci', () => {
        const imports = [...read('scripts/ensure-sqlite3.mjs').matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
        expect(imports.length).toBeGreaterThan(0);
        expect(imports.every((name) => name.startsWith('node:'))).toBe(true);
        const dockerfile = read('deploy/docker/Dockerfile');
        expect(dockerfile.indexOf('COPY scripts ./scripts')).toBeGreaterThan(-1);
        expect(dockerfile.indexOf('COPY scripts ./scripts')).toBeLessThan(dockerfile.indexOf('RUN npm ci'));
        // The compile needs these in the builder stage.
        expect(dockerfile).toMatch(/apt-get install[^&]*python3 make g\+\+/s);
    });

    it('the host installer brings the compiler, and the air-gap installer checks the binding', () => {
        const bootstrap = read('deploy/bootstrap.sh');
        expect(bootstrap).toMatch(/APT_PKGS=\([^)]*\bpython3\b[^)]*\bmake\b[^)]*g\+\+/);
        expect(bootstrap).toMatch(/DNF_PKGS=\([^)]*\bmake\b[^)]*gcc-c\+\+/);
        const airgap = read('deploy/bundle-airgap.sh');
        const check = airgap.indexOf('node scripts/ensure-sqlite3.mjs');
        expect(check).toBeGreaterThan(airgap.indexOf('rsync -a --delete'));
        expect(check).toBeLessThan(airgap.indexOf('chown -R "$ROHY_USER:$ROHY_USER" "$REPO_DIR"'));
    });
});
