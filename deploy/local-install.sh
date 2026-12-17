#!/usr/bin/env bash
# deploy/local-install.sh — run-it-anywhere installer.
#
# Use this for: a personal devbox, a classroom lab machine, a demo box,
# a quick evaluation install. No systemd, no nginx, no apt-as-root. Runs
# rohy directly under your user account on whatever HTTPS port you pick.
#
# This script does NOT replace the production deploy path:
#   - Production / multi-user / public  → use deploy/docker/ or deploy/bootstrap.sh
#   - Single-machine evaluation         → use this script
#
# What it does (idempotent):
#   1. Verifies node (20.19+ or 22.12+), npm, git are on PATH (helps you install if not).
#   2. Clones the dynajs sibling repo if missing, builds it.
#   3. Installs the pinned 3D patient-room sibling (../3D) if missing.
#   4. Runs `npm install` and a production build for rohy. The build is served
#      from the site root (http://host:port/), because nothing in front of
#      rohy strips a /rohy/ prefix on this path.
#   5. Generates `server/.env` (the file the server reads) with a fresh
#      JWT_SECRET (only if absent).
#   6. Optionally pre-warms the Kokoro HF cache so the first TTS request
#      doesn't sit on a 330 MB download.
#   7. Optionally generates a self-signed TLS cert via mkcert (if installed)
#      so the mic works on a non-localhost LAN URL.
#   8. Prints the exact command to start rohy.
#
# It does NOT:
#   - Install Node, Python, mkcert, etc. — prints what to install if missing.
#   - Set up systemd / launchd / nssm — that's deploy/bootstrap.sh / docker.
#   - Open firewall ports — that's host-level, OS-specific.
#
# Usage:
#   bash deploy/local-install.sh                        # interactive
#   bash deploy/local-install.sh --port 4000 --host 0.0.0.0
#   bash deploy/local-install.sh --skip-piper           # default; Kokoro is fine
#   bash deploy/local-install.sh --with-piper           # if you want offline TTS
#   bash deploy/local-install.sh --prewarm-kokoro       # download model now
#   bash deploy/local-install.sh --bind localhost --port 3000  # dev mode
#   bash deploy/local-install.sh --no-oyon              # disable Oyon emotion capture
#   bash deploy/local-install.sh --allow-defaults       # provision an admin with a
#                                                       # generated password (printed once)

set -euo pipefail

# -- args ------------------------------------------------------------------
PORT=4000
BIND_HOST="127.0.0.1"
WITH_PIPER=0
PREWARM_KOKORO=0
SKIP_BUILD=0
ALLOW_DEFAULTS=0
WITH_OYON=1   # default on — install paths also fetch the Oyon binary bundles

while [[ $# -gt 0 ]]; do
    case "$1" in
        --port)            PORT="$2"; shift 2 ;;
        --host|--bind)     BIND_HOST="$2"; shift 2 ;;
        --with-piper)      WITH_PIPER=1; shift ;;
        --skip-piper)      WITH_PIPER=0; shift ;;
        --prewarm-kokoro)  PREWARM_KOKORO=1; shift ;;
        --skip-build)      SKIP_BUILD=1; shift ;;
        --allow-defaults)  ALLOW_DEFAULTS=1; shift ;;
        --no-oyon)         WITH_OYON=0; shift ;;
        --with-oyon)       WITH_OYON=1; shift ;;
        --help|-h)
            sed -n '2,41p' "$0" | sed 's/^# \?//'
            exit 0 ;;
        *)
            printf 'unknown arg: %s (use --help)\n' "$1" >&2
            exit 2 ;;
    esac
done

# -- paths -----------------------------------------------------------------
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DYNAJS_DIR="$(cd "$REPO_DIR/.." && pwd)/dynajs"
ROOM3D_DIR="$(cd "$REPO_DIR/.." && pwd)/3D"
# server/.env, not the repo root: server/bootstrap-env.js and
# server/middleware/auth.js load exactly that file. An earlier revision wrote
# $REPO_DIR/.env, which nothing reads, so the generated JWT_SECRET never
# reached the server and `npm run production` refused to start.
ENV_FILE="$REPO_DIR/server/.env"

cd "$REPO_DIR"

# -- helpers ---------------------------------------------------------------
RED=$'\033[0;31m'; YEL=$'\033[0;33m'; GRN=$'\033[0;32m'; BLU=$'\033[0;34m'; CLR=$'\033[0m'
say()  { printf '%s==>%s %s\n' "$BLU" "$CLR" "$1"; }
ok()   { printf '  %s✓%s %s\n' "$GRN" "$CLR" "$1"; }
warn() { printf '  %s!%s %s\n' "$YEL" "$CLR" "$1"; }
die()  { printf '  %s✗%s %s\n' "$RED" "$CLR" "$1" >&2; exit 1; }

# -- step 1: prerequisites --------------------------------------------------
say "checking prerequisites"

if ! command -v node >/dev/null 2>&1; then
    die "node not found. Install Node 20+ from https://nodejs.org or:
    macOS:   brew install node@22
    Linux:   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash - && sudo apt-get install -y nodejs
    nvm:     nvm install 22 && nvm use 22"
fi
# Vite 7 declares engines "^20.19.0 || >=22.12.0"; anything older fails
# inside the build with an error that does not name the Node version.
if ! node -e "const [a, b] = process.versions.node.split('.').map(Number); process.exit(a >= 23 || (a === 22 && b >= 12) || (a === 20 && b >= 19) ? 0 : 1)"; then
    die "node $(node --version) is too old; rohy needs 20.19+ or 22.12+ (22 recommended)."
fi
ok "node $(node --version)"

command -v npm >/dev/null 2>&1 || die "npm not found (it ships with node — check your install)"
ok "npm $(npm --version)"

command -v git >/dev/null 2>&1 || die "git not found. Install git via your package manager."
ok "git $(git --version | awk '{print $3}')"

# -- step 2: dynajs sibling -------------------------------------------------
say "checking dynajs sibling at $DYNAJS_DIR"

if [[ ! -d "$DYNAJS_DIR/.git" ]]; then
    warn "dynajs not found — cloning"
    git clone https://github.com/mohsaqr/dynajs.git "$DYNAJS_DIR"
fi

if [[ ! -f "$DYNAJS_DIR/dist/index.mjs" && ! -f "$DYNAJS_DIR/dist/index.js" ]]; then
    say "building dynajs (npm install runs the prepare script that creates dist/)"
    (cd "$DYNAJS_DIR" && npm install --prefer-offline --no-audit --no-fund)
    [[ -f "$DYNAJS_DIR/dist/index.mjs" || -f "$DYNAJS_DIR/dist/index.js" ]] \
        || die "dynajs build did not produce dist/. Look at: cd $DYNAJS_DIR && npm install"
fi
ok "dynajs ready at $DYNAJS_DIR"

# -- step 2b: 3D patient-room sibling --------------------------------------
# package.json declares rohy-3d-patient-room as file:../3D, and `npm run
# build` (prebuild → verify:room3d) refuses to bundle without the pinned
# release. The helper is idempotent: the pinned version already in place is
# a no-op, anything else there is reported rather than overwritten.
say "checking 3D patient-room sibling at $ROOM3D_DIR"
bash "$REPO_DIR/scripts/clone-room3d.sh" "$ROOM3D_DIR" \
    || die "could not install the 3D sibling at $ROOM3D_DIR (see the message above)"
ok "3D patient room ready at $ROOM3D_DIR"

# -- step 3: rohy install + build ------------------------------------------
if (( SKIP_BUILD )); then
    say "skipping rohy install + build (--skip-build)"
else
    say "installing rohy deps + building (this is the slow step, ~2-5 min)"
    # `npm install` runs our postinstall hook which downloads the Oyon
    # MediaPipe + ONNX vendor bundles (~93 MB, gitignored). The hook is
    # tolerant — runs the explicit downloader below to surface failures
    # loudly so a broken Oyon doesn't ship silently.
    npm install --prefer-offline --no-audit --no-fund
    # `npm run build` bakes the /rohy/ base path in, which only works behind
    # a proxy that strips that prefix (Caddy in deploy/docker, nginx from
    # deploy/bootstrap.sh). Here the browser talks to Express directly, and
    # Express serves the SPA and /api from the root, so build for the root.
    # The same gates and docs site `npm run build` runs come first.
    npm run prebuild
    npm run docs:build || warn "docs site build failed — in-app Help links will 404 until it is rebuilt"
    npm run build:e2e
    ok "build complete (frontend/ regenerated, served from /)"
fi

# -- step 3b: Oyon model + vendor bundles (~93 MB, idempotent) -------------
say "fetching Oyon model + vendor bundles (idempotent — skips files already present)"
if [[ -x "$REPO_DIR/OyonR/scripts/download-models.sh" ]]; then
    if bash "$REPO_DIR/OyonR/scripts/download-models.sh"; then
        ok "Oyon assets present in OyonR/standalone/{models,vendor}"
    else
        warn "Oyon download failed — face / emotion capture will not work."
        warn "Re-run later with:  bash OyonR/scripts/download-models.sh"
        warn "Common causes: no curl on PATH, no internet, upstream URL gone."
    fi
else
    warn "OyonR/scripts/download-models.sh missing — Oyon support unavailable."
fi

# -- step 4: env file -------------------------------------------------------
say "configuring env"

if [[ -f "$REPO_DIR/.env" && ! -f "$ENV_FILE" ]]; then
    warn "$REPO_DIR/.env exists but the server never reads it (it loads server/.env)."
    warn "Writing a fresh $ENV_FILE; copy any settings you added to the old file across."
fi

if [[ -f "$ENV_FILE" ]]; then
    warn "$ENV_FILE exists — leaving alone (delete it manually if you want a fresh one)"
else
    JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('base64'))")
    SCHEME="https"
    [[ "$BIND_HOST" == "127.0.0.1" || "$BIND_HOST" == "localhost" ]] && SCHEME="http"
    FRONTEND_URL="${SCHEME}://${BIND_HOST}:${PORT}"

    {
        echo "# rohy local install — generated $(date -u +%Y-%m-%dT%H:%M:%SZ)"
        echo "# Safe to edit. JWT_SECRET is unique to this install."
        echo
        echo "NODE_ENV=production"
        echo "JWT_SECRET=${JWT_SECRET}"
        echo "PORT=${PORT}"
        # Production binds 127.0.0.1 unless ROHY_BIND says otherwise, so a
        # LAN host passed with --host has to be written here or it is ignored.
        echo "ROHY_BIND=${BIND_HOST}"
        echo "FRONTEND_URL=${FRONTEND_URL}"
        echo "ROHY_DB=${REPO_DIR}/data/database.sqlite"
        echo "TRANSFORMERS_CACHE=${REPO_DIR}/data/hf-cache"
        # Oyon emotion-capture add-on. Default-on because we also fetched
        # the binary bundles in step 3b. Use --no-oyon to opt out; the
        # server will then mount a 503 stub that tells settings tabs why.
        echo "OYON_ENABLED=$([[ $WITH_OYON -eq 1 ]] && echo 1 || echo 0)"
        # --allow-defaults used to write ALLOW_DEFAULT_USERS=1 (admin/admin123),
        # which production now refuses at boot. It provisions the first admin
        # through ROHY_ADMIN_* with a generated password instead; the fixed
        # affixes satisfy the password policy (upper, lower, digit).
        if (( ALLOW_DEFAULTS )); then
            ADMIN_PASSWORD=$(node -e "console.log(['Rohy', require('crypto').randomBytes(12).toString('hex'), 'Aa1'].join('-'))")
            echo
            echo "# First-boot admin (applied only while the users table is empty)."
            echo "# Safe to delete both lines after the first login; never re-applied."
            echo "ROHY_ADMIN_USERNAME=admin"
            echo "ROHY_ADMIN_PASSWORD=${ADMIN_PASSWORD}"
        fi
    } > "$ENV_FILE"
    chmod 600 "$ENV_FILE"
    mkdir -p "$REPO_DIR/data" "$REPO_DIR/data/hf-cache"
    ok "wrote $ENV_FILE (mode 0600)"
    ok "FRONTEND_URL=$FRONTEND_URL"
    if (( ALLOW_DEFAULTS )); then
        ok "first admin: username 'admin', password ${ADMIN_PASSWORD}"
        warn "record that password now — it is not printed again (it stays in $ENV_FILE until you remove it)"
    fi
fi

# -- step 5: optional Piper -------------------------------------------------
if (( WITH_PIPER )); then
    say "installing Piper TTS venv (this needs python3 + python3-venv)"
    if [[ -x "$REPO_DIR/server/scripts/install-piper.sh" ]]; then
        bash "$REPO_DIR/server/scripts/install-piper.sh" || warn "Piper install failed — TTS still works via Kokoro/Google/OpenAI"
    else
        warn "server/scripts/install-piper.sh not found — skipping Piper"
    fi
else
    say "skipping Piper (--with-piper to enable). Kokoro/Google/OpenAI providers work without it."
fi

# -- step 6: optional Kokoro pre-warm --------------------------------------
if (( PREWARM_KOKORO )); then
    say "pre-warming Kokoro model into HF cache (~330 MB download, one-time)"
    set +e
    node --input-type=module -e "
        import('./server/services/kokoroTts.js').then(async (m) => {
            try {
                await m.loadKokoro();
                console.log('  ✓ Kokoro model cached at:', process.env.TRANSFORMERS_CACHE);
                process.exit(0);
            } catch (err) {
                console.error('  ! Kokoro pre-warm failed:', err.message);
                console.error('    Not fatal — first TTS request will retry the download.');
                process.exit(0);
            }
        });
    " || warn "Kokoro pre-warm crashed — first TTS request will retry"
    set -e
fi

# -- step 7: optional self-signed cert (LAN deploys need TLS for mic) ------
if [[ "$BIND_HOST" != "127.0.0.1" && "$BIND_HOST" != "localhost" ]]; then
    say "non-localhost host detected — getUserMedia needs TLS"
    if [[ -x "$REPO_DIR/scripts/gen-self-signed-tls.sh" ]]; then
        ok "run scripts/gen-self-signed-tls.sh to generate a cert (one-time)"
    fi
    warn "after generating cert, set TLS_CERT_PATH + TLS_KEY_PATH in $ENV_FILE"
fi

# -- step 8: final instructions --------------------------------------------
say "install done — start rohy with:"
cat <<EOF

  cd $REPO_DIR
  npm run production

then open: ${SCHEME:-http}://${BIND_HOST}:${PORT}/

To run as a background process (no systemd):
  nohup npm run production > rohy.log 2>&1 &
  # later: kill \$(pgrep -f 'node server/server.js')

To verify it's healthy:
  scripts/smoke.sh "${SCHEME:-http}://${BIND_HOST}:${PORT}"

First admin: with --allow-defaults, log in as 'admin' with the password
printed above; otherwise the first account you register becomes the admin.

Before learners can talk to a patient, sign in as the admin and finish the
Platform setup wizard's "AI engine" step (an LLM provider and model).
For the PACS and Pathology rooms, install the imaging content (~780 MB):
  npm run setup:content

If you want the boring auto-start path on Linux/macOS, see:
  - deploy/bootstrap.sh   (Linux + systemd)
  - deploy/docker/        (Docker Compose, any OS)

EOF
