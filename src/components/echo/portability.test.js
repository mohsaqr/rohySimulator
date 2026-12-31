// The gate on rohy's vendored copy of Echoyon: it stays a package. Everything of rohy's
// arrives as props; nothing in this folder imports anything but its own files and react, and
// the notice of the work it is based on is in it. Copied from Echoyon's `rohy/`.
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const PACKAGE_DIR = __dirname;
const PEER_DEPENDENCIES = new Set(['react']);
const IMPORT_RE = /(?:^|\n)\s*(?:import|export)\b[^'"]*?\bfrom\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

const code = (source) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const sourceFiles = readdirSync(PACKAGE_DIR, { recursive: true })
    .filter((f) => /\.jsx?$/.test(f) && !/\.test\.jsx?$/.test(f)).sort();
const importsOf = (file) => [...code(readFileSync(join(PACKAGE_DIR, file), 'utf8')).matchAll(IMPORT_RE)].map((m) => m[1] ?? m[2] ?? m[3]);

describe('echo package portability', () => {
    it('has the files the plugin adapter imports', () => {
        for (const f of ['index.js', 'caseDocument.js', 'echoEvents.js', 'echoStates.js', 'ui/EchoScreen.jsx', 'ui/EchoCaseEditor.jsx']) {
            expect(sourceFiles.map((x) => x.split(sep).join('/')), f).toContain(f);
        }
    });

    it('imports only its own files and react', () => {
        const offenders = [];
        for (const file of sourceFiles) {
            for (const spec of importsOf(file)) {
                if (!spec.startsWith('.')) {
                    if (!PEER_DEPENDENCIES.has(spec)) offenders.push(`${file}: ${spec}`);
                } else if (relative(PACKAGE_DIR, resolve(PACKAGE_DIR, dirname(file), spec)).startsWith('..')) {
                    offenders.push(`${file}: ${spec}`);
                }
            }
        }
        expect(offenders, 'an import only rohy can satisfy makes this folder a rohy component').toEqual([]);
    });

    it('starts its worker in the form Vite bundles', () => {
        const workers = sourceFiles.flatMap((f) => [...code(readFileSync(join(PACKAGE_DIR, f), 'utf8')).matchAll(/\bnew\s+Worker\s*\([^;]*/g)].map((m) => m[0]));
        expect(workers.length).toBeGreaterThan(0);
        for (const w of workers) expect(w).toMatch(/^new Worker\(new URL\('\.\/[\w-]+\.js', import\.meta\.url\), \{ type: 'module' \}/);
    });

    it('carries the notice of EchoSim', () => {
        expect(existsSync(join(PACKAGE_DIR, 'NOTICE.md'))).toBe(true);
        expect(readFileSync(join(PACKAGE_DIR, 'LICENSE-EchoSim'), 'utf8')).toMatch(/MIT License\s+Copyright \(c\) 2026 Lasker Daemon/);
    });
});
