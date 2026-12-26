// bin/rohy-update, run for real against a throwaway git repo, with the
// commands that need root or a running install (systemctl, npm, sqlite3,
// flock) replaced by small stand-ins on PATH. The "database" is a text file,
// so what a restore brought back can be read directly.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const updater = path.join(repoRoot, 'bin', 'rohy-update');

// GNU stat / readlink -f / df -P, as on the hosts the script is written for.
const supported = process.platform === 'linux' && spawnSync('git', ['--version']).status === 0;

const STUBS = {
    // One file says whether the service is "active". Stopping it appends a
    // row to the database: writes that arrive after the snapshot was taken.
    systemctl: `#!/usr/bin/env bash
active="$STUB_DIR/active"
case "$1" in
  is-active) [[ -f "$active" ]] ;;
  stop) rm -f "$active"; echo "written-after-snapshot" >> "$ROHY_DB" ;;
  start)
    head=$(git -C "$ROHY_REPO_DIR" rev-parse --short=12 HEAD)
    if [[ -n "\${FAIL_START_SHA:-}" && "$head" == "$FAIL_START_SHA" ]]; then exit 1; fi
    touch "$active" ;;
esac
`,
    // \`npm run build\` records which commit the web application was built from.
    npm: `#!/usr/bin/env bash
head=$(git -C "$ROHY_REPO_DIR" rev-parse --short=12 HEAD)
echo "$* @ $head" >> "$STUB_DIR/npm.log"
if [[ "$1 $2" == "run build" ]]; then echo "$head" > "$STUB_DIR/frontend-built"; fi
`,
    flock: '#!/usr/bin/env bash\nexit 0\n',
    // What scripts/rohy-backup.sh asks of sqlite3, on a text file.
    sqlite3: `#!/usr/bin/env bash
db="$1"; sql="$2"
case "$sql" in
  "VACUUM INTO "*) target="\${sql#VACUUM INTO \\'}"; cp "$db" "\${target%\\'}" ;;
  "PRAGMA integrity_check"*) echo ok ;;
  *) : ;;
esac
`
};

// The target version's migration runner: fails on request, and records which
// database file it was asked to migrate for real.
const FAKE_MIGRATE = `
const fs = require('fs');
const dry = process.argv.includes('--dry-run');
const fail = process.env.FAKE_MIGRATE_FAIL || '';
if (dry) process.exit(fail === 'dry' ? 1 : 0);
fs.appendFileSync(process.env.STUB_DIR + '/migrated.log', process.env.ROHY_DB + '\\n');
if (fail === 'trial') process.exit(1);
fs.appendFileSync(process.env.ROHY_DB, 'migrated\\n');
`;

describe.skipIf(!supported)('bin/rohy-update', () => {
    let tmp, env, repo, db, oldSha, newSha;

    const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { cwd, encoding: 'utf8' }).trim();
    const run = (args, extraEnv = {}, input = '') => spawnSync('bash', [updater, ...args], { env: { ...env, ...extraEnv }, encoding: 'utf8', input });
    const head = () => git(repo, 'rev-parse', '--short=12', 'HEAD');
    const readDb = () => fs.readFileSync(db, 'utf8');

    beforeEach(() => {
        tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rohy-update-'));
        const stubDir = path.join(tmp, 'stubs');
        fs.mkdirSync(stubDir);
        for (const [name, body] of Object.entries(STUBS)) fs.writeFileSync(path.join(stubDir, name), body, { mode: 0o755 });

        const origin = path.join(tmp, 'origin');
        fs.mkdirSync(path.join(origin, 'scripts'), { recursive: true });
        git(origin, 'init', '-q', '-b', 'main');
        fs.writeFileSync(path.join(origin, 'version.txt'), 'old\n');
        git(origin, 'add', '.');
        git(origin, 'commit', '-q', '-m', 'old');
        repo = path.join(tmp, 'repo');
        git(tmp, 'clone', '-q', origin, repo);
        oldSha = head();
        fs.writeFileSync(path.join(origin, 'version.txt'), 'new\n');
        fs.writeFileSync(path.join(origin, 'scripts', 'migrate.js'), FAKE_MIGRATE);
        git(origin, 'add', '.');
        git(origin, 'commit', '-q', '-m', 'new');
        newSha = git(origin, 'rev-parse', '--short=12', 'HEAD');

        db = path.join(tmp, 'data', 'database.sqlite');
        fs.mkdirSync(path.dirname(db));
        fs.writeFileSync(db, 'rows-before-update\n');
        fs.writeFileSync(path.join(stubDir, 'active'), '');
        fs.writeFileSync(path.join(stubDir, 'frontend-built'), `${oldSha}\n`);

        env = {
            ...process.env,
            PATH: `${stubDir}:${process.env.PATH}`,
            STUB_DIR: stubDir,
            ROHY_REPO_DIR: repo,
            ROHY_DB: db,
            ROHY_ENV_FILE: path.join(tmp, 'no-env-file'),
            // Deliberately not created: a first apply must make it.
            ROHY_BACKUP_DIR: path.join(tmp, 'backups'),
            ROHY_LOCK: path.join(tmp, 'update.lock'),
            ROHY_LOG: path.join(tmp, 'update.log'),
            ROHY_STATE_DIR: path.join(tmp, 'state'),
            ROHY_VERIFY_URL: '',
            ROHY_START_TIMEOUT: '1'
        };
    });

    afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

    const expectRolledBack = (result, message) => {
        expect(result.status).toBe(1);
        expect(result.stderr).toContain(message);
        expect(head()).toBe(oldSha);
        expect(fs.existsSync(path.join(env.STUB_DIR, 'active'))).toBe(true);
        // The web application is the old version's again, not the one the failed apply built.
        expect(fs.readFileSync(path.join(env.STUB_DIR, 'frontend-built'), 'utf8').trim()).toBe(oldSha);
        expect(readDb()).toBe('rows-before-update\n');
        expect(fs.existsSync(`${db}-wal`)).toBe(false);
        expect(fs.existsSync(`${db}-shm`)).toBe(false);
    };

    // Regression lock: `exec 9>lock 2>/dev/null` made the stderr redirection
    // permanent, so no error after the lock was taken reached the operator.
    it('shows its error messages after taking the lock', () => {
        const result = run(['apply', '--bogus']);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('unknown apply arg: --bogus');
    });

    it('applies an update, creating the backup directory and trying the migrations on a copy', () => {
        const result = run(['apply', '--yes']);
        expect(result.stderr).not.toContain('✗');
        expect(result.status).toBe(0);
        expect(head()).toBe(newSha);
        expect(fs.existsSync(path.join(env.STUB_DIR, 'active'))).toBe(true);

        const snapshots = fs.readdirSync(env.ROHY_BACKUP_DIR);
        expect(snapshots).toHaveLength(1);
        expect(fs.readFileSync(path.join(env.ROHY_BACKUP_DIR, snapshots[0], 'database.sqlite'), 'utf8')).toBe('rows-before-update\n');

        // Regression lock: the dry-run only compared checksums; the SQL was
        // first executed by the service starting on the live database.
        const migrated = fs.readFileSync(path.join(env.STUB_DIR, 'migrated.log'), 'utf8').trim().split('\n');
        expect(migrated).toHaveLength(1);
        expect(migrated[0]).toMatch(/\/backups\/\.migrate-trial\.[^/]+\/database\.sqlite$/);
        expect(readDb()).not.toContain('migrated');

        const recipe = JSON.parse(fs.readFileSync(path.join(env.ROHY_STATE_DIR, 'rollback', 'last'), 'utf8'));
        expect(recipe).toMatchObject({ from_sha: oldSha, to_sha: newSha, destructive: false });
    });

    // Regression lock: these two failures called `die`, which left the new
    // code checked out and the service stopped, with no rollback.
    it.each([
        ['the migration dry-run fails', { FAKE_MIGRATE_FAIL: 'dry' }, 'migration dry-run failed'],
        ['the migrations fail on the copy', { FAKE_MIGRATE_FAIL: 'trial' }, 'failed on a copy of the database'],
        ['the new version does not start', () => ({ FAIL_START_SHA: newSha }), 'did not start on']
    ])('rolls back when %s', (_name, extraEnv, message) => {
        // A running install in WAL mode has both files beside the database.
        // Regression lock: a restore left them, and SQLite replayed the log
        // into the restored file.
        fs.writeFileSync(`${db}-wal`, 'log of the replaced database');
        fs.writeFileSync(`${db}-shm`, 'index');
        const result = run(['apply', '--yes'], typeof extraEnv === 'function' ? extraEnv() : extraEnv);
        expectRolledBack(result, message);
        expect(fs.readdirSync(env.ROHY_BACKUP_DIR).filter(name => name.startsWith('.'))).toEqual([]);
    });

    // Regression lock: after a failed apply the recipe on disk still described
    // the apply before it, and `rollback` restored that older snapshot.
    it('rollback refuses when the repository is not on the commit of the last recorded apply', () => {
        expect(run(['apply', '--yes']).status).toBe(0);
        git(repo, '-c', 'advice.detachedHead=false', 'checkout', '-q', oldSha);
        fs.writeFileSync(db, 'rows-written-since\n');

        const result = run(['rollback'], {}, 'y\n');
        expect(result.status).toBe(1);
        expect(result.stderr).toContain(`the last recorded apply moved to ${newSha}`);
        expect(readDb()).toBe('rows-written-since\n');
        expect(head()).toBe(oldSha);
    });

    it('rollback after a successful apply returns to the old commit and snapshot', () => {
        expect(run(['apply', '--yes']).status).toBe(0);
        fs.writeFileSync(db, 'rows-written-by-the-new-version\n');
        const result = run(['rollback'], {}, 'y\n');
        expect(result.status).toBe(0);
        expect(head()).toBe(oldSha);
        expect(readDb()).toBe('rows-before-update\n');
    });

    it('restore-backup replaces the database and removes the old write-ahead log', () => {
        expect(run(['apply', '--yes']).status).toBe(0);
        const [snapshot] = fs.readdirSync(env.ROHY_BACKUP_DIR);
        fs.writeFileSync(db, 'rows-written-after-the-update\n');
        fs.writeFileSync(`${db}-wal`, 'log of the replaced database');
        fs.writeFileSync(`${db}-shm`, 'index');

        const result = run(['restore-backup', snapshot], {}, 'y\n');
        expect(result.status).toBe(0);
        expect(readDb()).toBe('rows-before-update\n');
        expect(fs.existsSync(`${db}-wal`)).toBe(false);
        expect(fs.existsSync(`${db}-shm`)).toBe(false);
        expect(fs.existsSync(path.join(env.STUB_DIR, 'active'))).toBe(true);
    });
});
