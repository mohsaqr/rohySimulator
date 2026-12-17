# syntax=docker/dockerfile:1.7
#
# rohy — production container image.
#
# Multi-stage build:
#   1. builder  — clones the dynajs sibling, installs full deps, runs vite build
#   2. piper    — optional, builds the Piper TTS Python venv in an isolated layer
#   3. runtime  — slim Node 22 + production deps + built frontend + (optional) Piper
#
# Why slim, not alpine:
#   sqlite3 and @huggingface/transformers ship native modules that link
#   cleanly against glibc. musl (alpine) requires rebuild flags and
#   sometimes runtime-loader quirks. Image size delta (~80 MB) isn't worth
#   the boot-time surprises.
#
# Build:
#   docker build -f deploy/docker/Dockerfile -t rohy:latest .
#
# Build with Piper TTS bundled:
#   docker build -f deploy/docker/Dockerfile --build-arg INCLUDE_PIPER=1 -t rohy:latest .
#
# The dynajs sibling is pinned to a commit (DYNAJS_GIT_REF below) and the
# cloned package.json version is checked against DYNAJS_EXPECTED_VERSION, the
# same way scripts/clone-room3d.sh checks the 3D room. To move the pin:
#   docker build -f deploy/docker/Dockerfile \
#     --build-arg DYNAJS_GIT_REF=<sha> --build-arg DYNAJS_EXPECTED_VERSION=<x.y.z> -t rohy:latest .
# An unpinned `main` meant the image was built from whatever dynajs happened to
# be that day — unreproducible, and a compromised upstream commit would have
# shipped straight into the runtime image.
#
# The 3D patient room (`rohy-3d-patient-room`, "file:../3D") is a second
# sibling. For a private repository, pass its credential as a BuildKit secret:
#   docker build --secret id=room3d_token,env=ROOM3D_GIT_TOKEN ...
# The pinned ref/version live in scripts/room3d-version.json. Credentials are
# never put in a build argument or Git remote, and clone-room3d.sh removes
# repository metadata before the package reaches the runtime image.

ARG NODE_VERSION=22-bookworm-slim
ARG INCLUDE_PIPER=0
# libvips (with OpenSlide) for importing pathology slides from a link or an
# upload: the importer runs `vipsheader` and `vips dzsave`. Without it a case
# package's slides import fine (they arrive already tiled), but a new slide
# cannot be tiled. Set INCLUDE_VIPS=0 to leave it out (~70 MB).
ARG INCLUDE_VIPS=1
ARG DYNAJS_GIT_URL=https://github.com/mohsaqr/dynajs.git
# mohsaqr/dynajs main as of 2026-10-24 (package version 0.1.0).
ARG DYNAJS_GIT_REF=0dbc6bb1fc8a1d33c8b91f7de38670fd61df6798
ARG DYNAJS_EXPECTED_VERSION=0.1.0

# ===========================================================================
# Stage 1: builder
# ===========================================================================
FROM node:${NODE_VERSION} AS builder

ARG DYNAJS_GIT_URL
ARG DYNAJS_GIT_REF
ARG DYNAJS_EXPECTED_VERSION

# Build deps: git for cloning dynajs, python3/make/g++ for sqlite3 native
# build, curl for OyonR/scripts/download-models.sh (fetches the ~93 MB
# MediaPipe + ONNX vendor bundles that are gitignored — see .gitignore).
RUN apt-get update -qq \
 && apt-get install -y --no-install-recommends \
        git ca-certificates python3 make g++ curl \
 && rm -rf /var/lib/apt/lists/*

# Clone + build dynajs FIRST so its dist/ exists before rohy's npm install
# runs. Layer is cached on DYNAJS_GIT_REF. A commit sha cannot be `--branch`
# cloned, so clone, check the ref out detached, and verify the package
# version matches what this Dockerfile was written against. Repository
# metadata is dropped so no remote URL travels into the runtime image.
WORKDIR /workspace
RUN git clone "${DYNAJS_GIT_URL}" dynajs \
 && git -C dynajs checkout --detach "${DYNAJS_GIT_REF}" \
 && actual="$(node -p "require('/workspace/dynajs/package.json').version")" \
 && if [ "$actual" != "${DYNAJS_EXPECTED_VERSION}" ]; then \
        echo "dynajs ${DYNAJS_GIT_REF} has package version $actual; expected ${DYNAJS_EXPECTED_VERSION}" >&2; exit 1; \
    fi \
 && rm -rf dynajs/.git
WORKDIR /workspace/dynajs
# Use install (not ci) so the prepare script that produces dist/ runs.
RUN npm install --prefer-offline --no-audit --no-fund

# The 3D patient room beside rohy as well ("file:../3D"). Raw ES modules:
# nothing to build, so no install step. The optional secret is consumed only
# by this RUN and the helper removes .git before the layer is committed.
WORKDIR /workspace
COPY scripts/clone-room3d.sh scripts/room3d-version.json /workspace/room3d-bootstrap/
RUN --mount=type=secret,id=room3d_token,required=false \
    if [ -s /run/secrets/room3d_token ]; then \
        export ROOM3D_GIT_TOKEN="$(cat /run/secrets/room3d_token)"; \
    fi; \
    bash /workspace/room3d-bootstrap/clone-room3d.sh /workspace/3D

# Copy rohy and install. The bind-mount of package*.json gives a cached
# layer when source changes but deps don't. OyonR/ has to be copied
# BEFORE `npm install` because rohy's package.json declares
# `"oyon": "file:./OyonR"` — npm needs that directory present at
# install time to satisfy the local file dep. Without it, the build
# either fails or silently skips Oyon, and the runtime image ships
# without the local module.
WORKDIR /workspace/rohy
COPY package.json package-lock.json* ./
COPY OyonR ./OyonR
# `scripts/` must land BEFORE npm install, not with the `COPY . .` below.
# postinstall → `setup:oyon` → `verify:oyon` → `node
# scripts/verify-oyon-install.mjs`, so without this npm install dies with
# MODULE_NOT_FOUND and takes the whole image build with it. The verifier
# imports only node built-ins, so the directory alone is enough.
#
# This is the same two-gate Docker trap recorded in CLAUDE.md, in its other
# form: not "a root file missed by directory COPYs", but "a file that exists
# in the repo yet not YET in the layer that needs it". Adding a postinstall
# step means checking what the install layer can actually see.
COPY scripts ./scripts
# `npm ci`, not `npm install`: the lockfile is the contract, and an install
# that rewrote it would put a different dependency tree in the image than
# the one the test suite ran against. The `file:../dynajs` and `file:../3D`
# siblings are in place at this point (same layout CI's `npm ci` uses).
# The postinstall hook calls OyonR/scripts/download-models.sh — that fetches
# the ~93 MB MediaPipe + ONNX bundles + emotion models. The script is
# idempotent (skips if already present) and the postinstall is `|| true`
# tolerant, so we re-run it explicitly here to FAIL THE BUILD if the download
# didn't succeed (vs. shipping a runtime image without face/emotion assets).
# onnxruntime-node's install script fetches a CUDA build on linux/x64; that
# release asset 404s since 2026-12-04 and Rohy runs onnxruntime on the CPU,
# so skip it (the script reads this variable directly, whatever npm's version).
ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip
RUN npm ci --prefer-offline --no-audit --no-fund \
 && bash OyonR/scripts/download-models.sh

# Now bring in source and build.
COPY . .
RUN npm run build

# Strip the built tree to production-only deps so the runtime stage copies
# fewer files. Keep dynajs reachable at the same relative path.
RUN npm prune --omit=dev --no-audit --no-fund

# ===========================================================================
# Stage 2: piper-builder (optional — gated by INCLUDE_PIPER)
# ===========================================================================
FROM node:${NODE_VERSION} AS piper-builder
ARG INCLUDE_PIPER

# Build Piper venv only when requested. The bind mount + script approach
# keeps the venv portable across runtime architectures (the wheel ships
# espeak-ng inside it, no system deps needed at runtime).
RUN apt-get update -qq && apt-get install -y --no-install-recommends \
        python3 python3-venv python3-pip ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /piper-out
COPY server/scripts/install-piper.sh ./install-piper.sh

# Mimic the directory layout the runtime expects: /piper-out/data/piper/.
RUN if [ "${INCLUDE_PIPER}" = "1" ]; then \
        mkdir -p /piper-out/server/data/piper && \
        cd /piper-out && \
        bash install-piper.sh ; \
    else \
        echo "INCLUDE_PIPER not set — skipping Piper venv (TTS will use Kokoro/Google/OpenAI)" ; \
        mkdir -p /piper-out/server/data/piper ; \
    fi

# ===========================================================================
# Stage 3: runtime
# ===========================================================================
FROM node:${NODE_VERSION} AS runtime
ARG INCLUDE_PIPER
ARG INCLUDE_VIPS

LABEL org.opencontainers.image.source="https://github.com/mohsaqr/rohySimulator"
LABEL org.opencontainers.image.description="rohy — Virtual Patient Simulation Platform"
LABEL org.opencontainers.image.licenses="LicenseRef-Carm-Research-License"

# Runtime essentials only. python3 stays in case the operator wants to
# re-run install-piper.sh inside a running container; sqlite3 makes
# incident triage possible without exec'ing a separate image.
RUN apt-get update -qq \
 && apt-get install -y --no-install-recommends \
        ca-certificates curl sqlite3 tini \
        $(if [ "${INCLUDE_PIPER}" = "1" ]; then echo "python3 python3-venv"; fi) \
        $(if [ "${INCLUDE_VIPS}" != "0" ]; then echo "libvips-tools"; fi) \
 && rm -rf /var/lib/apt/lists/* \
 && if [ "${INCLUDE_VIPS}" != "0" ]; then vips -l | grep -q openslideload || { echo "libvips has no OpenSlide loader" >&2; exit 1; }; fi \
 && mkdir -p /opt/rohy /var/lib/rohy /var/lib/rohy-secrets /var/cache/rohy-hf \
 && chown -R node:node /opt/rohy /var/lib/rohy /var/lib/rohy-secrets /var/cache/rohy-hf \
 && chmod 700 /var/lib/rohy-secrets

WORKDIR /opt/rohy

# Copy the built rohy + pruned node_modules + dynajs from the builder.
COPY --from=builder --chown=node:node /workspace/rohy/package.json ./
COPY --from=builder --chown=node:node /workspace/rohy/node_modules ./node_modules
COPY --from=builder --chown=node:node /workspace/rohy/server ./server
COPY --from=builder --chown=node:node /workspace/rohy/scripts ./scripts
COPY --from=builder --chown=node:node /workspace/rohy/migrations ./migrations
COPY --from=builder --chown=node:node /workspace/rohy/frontend ./frontend
COPY --from=builder --chown=node:node /workspace/rohy/dist ./dist
# server/routes/analytics-routes.js imports shared analytics + oyon logic from
# src/ (momentsJoin.js, turnRows.js, caseInsights.js and their transitive
# src/components/oyon/* deps). These live under src/, not server/, so the
# directory-level COPYs above miss them — without this the container crashes on
# boot with ERR_MODULE_NOT_FOUND for momentsJoin.js and never becomes healthy.
COPY --from=builder --chown=node:node /workspace/rohy/src ./src
# OyonR/ ships the standalone HTML/JS/wasm/onnx assets that Express
# serves at /oyon/* and /standalone/*; without it those routes 404
# in the container.
COPY --from=builder --chown=node:node /workspace/rohy/OyonR ./OyonR
# (The lab catalogue used to need two explicit COPYs here. It lived at the repo
# root, the directory-level COPYs above missed it, and the runtime image shipped
# with an empty lab table until someone noticed. Both files now live in
# server/data/ beside radiology_database.json, so `COPY … /server ./server`
# above carries them and there is no special case left to forget.)
# Repo-root CHANGELOG.md. `server/routes/help-routes.js` reads it via
# `join(REPO_ROOT, 'CHANGELOG.md')` to power the in-app "What's new" surface.
# It lives at the repo root (not under server/), so the directory-level COPYs
# above miss it — without this line the release-notes endpoint 500s with
# `release_notes_unavailable` in the container. (.dockerignore re-includes it
# past the blanket `*.md` exclusion.)
COPY --from=builder --chown=node:node /workspace/rohy/CHANGELOG.md ./CHANGELOG.md
# Licensing artifacts. The Carm Research License requires third-party notices
# to travel with every copy, so an image without these ships in breach — and
# that bites hardest when the image is built with INCLUDE_PIPER=1, which
# redistributes GPL-3.0 software (see NOTICE.md). Same two-gate trap as
# CHANGELOG.md above: NOTICE.md also needs the `!NOTICE.md` re-include in
# .dockerignore to survive the blanket `*.md` exclusion. LICENSE has no
# extension and is never excluded; `licenses/` is a directory, likewise.
# tests/server/license-contract.test.js pins them all.
COPY --from=builder --chown=node:node /workspace/rohy/LICENSE ./LICENSE
COPY --from=builder --chown=node:node /workspace/rohy/LICENSE-ROHY ./LICENSE-ROHY
COPY --from=builder --chown=node:node /workspace/rohy/NOTICE.md ./NOTICE.md
COPY --from=builder --chown=node:node /workspace/rohy/licenses ./licenses
COPY --from=builder --chown=node:node /workspace/dynajs /opt/dynajs
COPY --from=builder --chown=node:node /workspace/3D /opt/3D

# rohy's package.json declares dynajs at "file:../dynajs" and the 3D room at
# "file:../3D". Recreate that relative layout: both are siblings of /opt/rohy.
RUN ln -snf /opt/dynajs ../dynajs && ln -snf /opt/3D ../3D

# Optional Piper venv (empty dir if INCLUDE_PIPER=0 — TTS still works via
# Kokoro/Google/OpenAI; admin can switch the provider in Settings).
COPY --from=piper-builder --chown=node:node /piper-out/server/data/piper ./server/data/piper

COPY --chown=node:node deploy/docker/entrypoint.sh /usr/local/bin/rohy-entrypoint
RUN chmod +x /usr/local/bin/rohy-entrypoint

# Runtime uploads (body-map silhouettes land in public/uploads/bodymap — see
# server/routes/uploads-routes.js). The repo's public/ tree is build-input
# only (Vite bakes it into frontend/), so the directory does not exist in the
# image unless we create it — and a named volume mounted over a NONEXISTENT
# path is created root-owned, which breaks writes for the node user. Create
# it with the right ownership so the rohy-uploads volume inherits it.
RUN mkdir -p /opt/rohy/public/uploads && chown -R node:node /opt/rohy/public

# The pathology slide library: slides imported from a link and slides carried
# by case packages. Rohy writes it and serves it itself, so a container needs
# no content bundle for imported slides to display. Created node-owned for the
# same reason as uploads above: a volume over a missing path is root-owned.
RUN mkdir -p /var/lib/rohy-plugin-library/pathology \
 && chown -R node:node /var/lib/rohy-plugin-library

# The PACS/Pathology starter content (`npm run setup:content`, ~780 MB). It is
# downloaded after install, not baked in, and both the installer and the
# server read ROHY_STARTER_CONTENT_DIR (set below). Before this it landed in
# /opt/rohy/server/plugin-content, the container's own layer, so every image
# upgrade threw it away. Node-owned for the same reason as the dirs above.
RUN mkdir -p /var/lib/rohy-content && chown node:node /var/lib/rohy-content

# Persistent state lives in volumes so `docker compose down && up` doesn't
# wipe the DB, force a 330 MB Kokoro re-download, or drop uploaded images
# and imported slides. The generated JWT secret has its own volume
# (/var/lib/rohy-secrets, see entrypoint.sh): a database backup or a `docker
# cp` of the DB volume must not carry the signing key with it.
VOLUME ["/var/lib/rohy", "/var/lib/rohy-secrets", "/var/cache/rohy-hf", "/opt/rohy/public/uploads", "/var/lib/rohy-plugin-library", "/var/lib/rohy-content"]

# ROHY_TRUST_PROXY=uniquelocal, not loopback: Caddy is a separate container,
# so its requests arrive from a private bridge address (172.x / 10.x), never
# 127.0.0.1. With `loopback` Express ignored X-Forwarded-For entirely — every
# user shared one login rate-limit bucket and every audit row carried Caddy's
# IP. `uniquelocal` is safe because rohy:4000 is not published to the host and
# Caddy REPLACES X-Forwarded-For with {remote_host} (header_up in Caddyfile),
# so a client cannot smuggle its own value through.
#
# ROHY_BIND=0.0.0.0, explicitly: in production the server binds 127.0.0.1
# unless ROHY_BIND says otherwise (security audit 2026-10-26), and inside a
# container loopback is unreachable from Caddy, which is another container.
# The port is still not published to the host (compose.yml), so 0.0.0.0 here
# means "the bridge network", not "the internet".
ENV NODE_ENV=production \
    ROHY_BIND=0.0.0.0 \
    PORT=4000 \
    ROHY_DB=/var/lib/rohy/database.sqlite \
    ROHY_SECRETS_DIR=/var/lib/rohy-secrets \
    ROHY_PLUGIN_LIBRARY_DIRS=pathology=/var/lib/rohy-plugin-library/pathology \
    ROHY_STARTER_CONTENT_DIR=/var/lib/rohy-content \
    TRANSFORMERS_CACHE=/var/cache/rohy-hf \
    ROHY_TRUST_PROXY=uniquelocal

EXPOSE 4000

USER node

# tini reaps zombies and forwards signals so SIGTERM reaches Node directly,
# enabling installGracefulShutdown to drain in-flight requests.
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/rohy-entrypoint"]
CMD ["node", "server/server.js"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD curl -fsS http://127.0.0.1:${PORT}/api/health || exit 1
