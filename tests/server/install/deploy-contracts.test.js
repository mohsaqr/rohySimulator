// Text-level contracts on the deployment files: each one locks a defect that
// only showed on a real host (a stock nginx, a fresh clone, an air-gapped
// target), where no test in this suite can run.

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (rel) => fs.readFileSync(path.join(repoRoot, rel), 'utf8');
const directives = (text) => text.split('\n').filter((line) => !line.trim().startsWith('#'));

describe('deployment files', () => {
    // Regression lock: `http2 on;` needs nginx 1.25.1; Ubuntu 24.04 (1.24) and
    // Debian 12 (1.22) refuse to start with it.
    it('the nginx template enables HTTP/2 in the form every nginx accepts', () => {
        const lines = directives(read('deploy/nginx/rohy.conf.example'));
        expect(lines.some((line) => /^\s*http2\s+on;/.test(line))).toBe(false);
        expect(lines.some((line) => /^\s*listen 443 ssl http2;/.test(line))).toBe(true);
    });

    // Regression lock: the unit names public/uploads in ReadWritePaths, the
    // folder is gitignored, and nothing created it: the service did not start.
    it('both installers create public/uploads before the unit is installed', () => {
        const bootstrap = read('deploy/bootstrap.sh');
        const mkdir = bootstrap.indexOf('install -d -o "$ROHY_USER" -g "$ROHY_USER" "$ROHY_REPO_DIR/public/uploads"');
        expect(mkdir).toBeGreaterThan(-1);
        expect(mkdir).toBeLessThan(bootstrap.indexOf('UNIT_DST=/etc/systemd/system/rohy.service'));

        const airgap = read('deploy/bundle-airgap.sh');
        const made = airgap.indexOf('mkdir -p "$REPO_DIR/public/uploads"');
        expect(made).toBeGreaterThan(-1);
        expect(made).toBeLessThan(airgap.indexOf('chown -R "$ROHY_USER:$ROHY_USER" "$REPO_DIR"'));
    });

    // Regression lock: `rsync --delete` from a bundle that carries no uploads
    // erased the uploaded images of an existing install.
    it('the air-gap installer never deletes uploaded images', () => {
        const sync = read('deploy/bundle-airgap.sh').split('\n').find((line) => line.startsWith('rsync -a --delete'));
        expect(sync).toContain("--exclude='/public/uploads/'");
    });

    // Regression lock: the v3.1.3 source tarball had no built web application.
    it('a source bundle cannot be made without the built web application', () => {
        expect(read('deploy/bundle-airgap.sh')).toContain('if [[ ! -f "$REPO_SRC/frontend/index.html" ]]; then');
        const release = read('.github/workflows/release.yml');
        const build = release.indexOf('run: npm run build\n');
        expect(build).toBeGreaterThan(-1);
        expect(build).toBeLessThan(release.indexOf('bash deploy/bundle-airgap.sh --mode=source'));
        // The build imports dynajs: cloned at the commit the image is built from.
        expect(release).toContain("DYNAJS_GIT_REF=$(sed -n 's/^ARG DYNAJS_GIT_REF=//p' deploy/docker/Dockerfile)");
        expect(release).not.toMatch(/git clone --depth 1 https:\/\/github\.com\/mohsaqr\/dynajs\.git/);
    });

    // Regression lock: the seeder wrote to server/database.sqlite on an install
    // whose database is elsewhere (every packaged install sets ROHY_DB).
    it('the acute-case seeder opens the database the server opens', () => {
        expect(read('server/scripts/seed-acute-cases.cjs')).toContain('process.env.ROHY_DB ||');
    });
});
