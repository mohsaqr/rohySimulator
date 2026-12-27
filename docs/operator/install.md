---
description: "Install Rohy, the AI virtual patient simulation platform: a five-minute Docker quick start, the published release, local development, a Linux systemd server, and air-gapped sites."
---

# Installing Rohy

This document covers **putting Rohy on a machine**: local dev, single
classroom box, multi-user systemd install, Docker, and air-gapped
sites. Once installed, see [DEPLOY.md](/operator/deploy) for production
hardening (TLS, reverse proxy, env, security checklist) and
[UPDATING.md](/operator/updating) for ongoing upgrades.


::: tip Source of truth
This page mirrors [`docs/INSTALL.md`](https://github.com/mohsaqr/rohySimulator/blob/main/docs/INSTALL.md)
in the repository. Env vars, CLI flags and exit codes are single-sourced in
[Config & env](/reference/config/) and [CLI & ops](/reference/cli/).
Terms like *snapshot* and *additive migration* are defined in the
[Glossary](/reference/glossary).
:::

---

## Quick start (Docker, about five minutes)

The shortest path runs the published image. You need Docker with Compose v2
(Docker Desktop on macOS or Windows, Docker Engine on Linux), ports 80 and 443
free, and no clone or build (on Windows, run the commands in WSL or Git Bash):

```bash
mkdir rohy && cd rohy
curl -fsSLO https://raw.githubusercontent.com/mohsaqr/rohySimulator/main/deploy/docker/compose.image.yml
curl -fsSLO https://raw.githubusercontent.com/mohsaqr/rohySimulator/main/deploy/docker/Caddyfile
cat > .env <<EOF
ROHY_HOSTNAME=localhost
ROHY_ADMIN_USERNAME=admin
ROHY_ADMIN_PASSWORD=Rohy-$(openssl rand -hex 12)-Aa1
EOF
docker compose -f compose.image.yml up -d
grep ROHY_ADMIN_PASSWORD .env        # your first admin password
```

The first start downloads about 1.2 GB (the compressed image) and takes a
minute or two to become healthy (`docker compose -f compose.image.yml ps`).
Then:

1. **Open `https://localhost/rohy/`.** Caddy serves it with a certificate from
   its own internal authority, so the browser warns once; accept it for a
   local trial (the comments in the `Caddyfile` explain trusting that CA or
   switching to Let's Encrypt).
2. **Log in as `admin`** with the password from `.env`. That account is
   created on the first boot only, while the database is empty. After the
   first login you may delete the `ROHY_ADMIN_PASSWORD` line; it is never
   applied again.
3. **Configure the AI engine.** The Platform setup wizard opens for the admin;
   its **AI engine** step takes an LLM provider (OpenAI, Anthropic,
   OpenRouter, Groq, Together AI, Azure OpenAI, a local LM Studio or Ollama, or
   any OpenAI-compatible server), a model and a key. **Until this is done the
   virtual patients cannot talk.** For a model server on your own machine,
   `localhost` in the base URL means the container; with Docker Desktop use
   `http://host.docker.internal:1234/v1` (LM Studio) or port `11434` (Ollama).
   Details: [ADMIN_FIRST_RUN.md](https://github.com/mohsaqr/rohySimulator/blob/main/docs/ADMIN_FIRST_RUN.md).
4. **Install the imaging content** if you use the PACS and Pathology rooms
   (about 780 MB, verified by SHA-256):

   ```bash
   docker compose -f compose.image.yml exec rohy npm run setup:content
   docker compose -f compose.image.yml restart rohy
   ```

For a server with a real hostname, set `ROHY_HOSTNAME` to it and see
[§ Docker](#docker) for TLS. To upgrade later:
`docker compose -f compose.image.yml pull && docker compose -f compose.image.yml up -d`
(on images up to `v3.1.3`, repeat step 4 afterwards; see [Known gaps](#known-gaps)).
If ports 80/443 are taken, add `CADDY_HTTP_PORT=8080`, `CADDY_HTTPS_PORT=8443`
and `FRONTEND_URL=https://localhost:8443/rohy` to `.env` and open
`https://localhost:8443/rohy/`.

---

## Choose a path

| Target | Path | What you get |
|---|---|---|
| **Pre-built release** (fastest) | [§ Quick start](#quick-start-docker-about-five-minutes), [§ Published release](#published-release-recommended) | `docker compose -f compose.image.yml up -d`: image already built, models baked in |
| **Local dev** (your laptop) | [§ Local development](#local-development) | `npm run dev`: Vite + Express, hot reload, default seeded users |
| **Single machine** (lab / classroom) | [§ Local install](#single-machine-local-install) | `bash deploy/local-install.sh`: runs as your user, no root, no Docker |
| **Linux + systemd** (multi-user prod) | [§ Linux + systemd](#linux-systemd-bootstrap) | `sudo deploy/bootstrap.sh`: systemd unit, nginx vhost, env file |
| **Docker (build from source)** | [§ Docker](#docker) | `docker compose -f deploy/docker/compose.yml up -d --build`: Caddy TLS, named volumes |
| **Air-gapped** (no internet on target) | [§ Air-gap](#air-gapped-target) | One tarball, sha256-verified, platform-stamped |

After any path → [§ First boot](#first-boot) (first admin, **AI engine**),
[§ Imaging content](#imaging-content) and [§ Smoke verify](#smoke-verify).

### Which channel

There is one: the `current` tag. It includes the PACS, Pathology and ECG
rooms. The `advanced` tag is kept on the same commit for installs that
already follow it; it is no longer a different build.

A plugin room shows only on a case that has material for it: Pathology
needs a slide or gross photograph, ECG an ECG document. PACS opens on a case
with imaging studies **or** once a learner orders imaging, and the default
case orders four, so it appears on the first case. An educator can also
switch any room off for a case in the case wizard's Rooms step.

If you do not teach imaging, set `ROHY_STARTER_CONTENT=off` (see below).
The PACS room then reports that no content is configured instead of showing
starter studies.

---

## Prerequisites

| Requirement | Versions known to work | Notes |
|---|---|---|
| **Node.js** | 22.x (LTS) | Vite 7 requires 20.19+ or 22.12+. Rohy targets 22. Not needed for the Docker paths |
| **npm** | 10.x | Bundled with Node 22 |
| **git** | any | Clones rohy and its two siblings |
| **SQLite** | 3.x | System `sqlite3` binary, used on servers by `deploy/preflight.sh`, backups and `bin/rohy-update`. Rohy itself uses the bundled `sqlite3` npm package |
| **curl** | any | Required for the post-install Oyon model download (~93 MB from Google Storage and GitHub); skip with no internet → see air-gap path |
| **Python 3** | 3.9+ | Optional: the Piper TTS engine, and JSON parsing in `post-verify-rohy.sh` |
| **python3, make, g++** | any | Only on systems whose C library is older than glibc 2.38 (Debian 12, Ubuntu 22.04): the prebuilt database driver does not load there, and `npm install` compiles it instead, in about a minute. `deploy/bootstrap.sh` installs them. Ubuntu 24.04, macOS and the Docker paths need nothing |
| **OS** | macOS arm64, Linux x86_64, Linux arm64 | Native binaries are platform-locked; cross-builds need Docker (see [§ Air-gap](#air-gapped-target)) |

### The `dynajs` sibling: clone it before `npm install`

`package.json` declares `dynajs` as `file:../dynajs`, so it must be cloned
**beside** the rohy checkout, outside it:

```bash
git clone https://github.com/mohsaqr/rohySimulator.git rohy
git clone https://github.com/mohsaqr/dynajs.git dynajs     # sibling, not nested
cd dynajs && npm install && cd ../rohy
```

Get this wrong and `npm install` does not fail. It resolves the dependency to
an empty stub, and the build breaks later somewhere unrelated. That risk is
why this item leads the prerequisites.

---

### The `3D` sibling: the Bedside package, also beside the checkout

`package.json` also declares `rohy-3d-patient-room` as `file:../3D`. It is a
plain ES-module package (no build step). Install the exact release pinned by
this Rohy checkout:

```bash
bash scripts/clone-room3d.sh ../3D                           # sibling, not nested
```

The helper reads `scripts/room3d-version.json`, uses `ROOM3D_GIT_TOKEN` as a
one-shot HTTP credential when the repository is private, and removes Git
metadata after cloning. Re-running it is a no-op when the pinned version is
already there; anything else at that path is reported and left alone.
`deploy/local-install.sh` and `deploy/bootstrap.sh` call it for you.
`deploy/preflight.sh` checks for the package (step 9), and `npm run build`
refuses a missing or mismatched version.

---

## Published release (recommended)

If a release has been tagged, pulling the pre-built image is the fastest
install. Every tag publishes three artifacts:

| Artifact | What | Where |
|---|---|---|
| `ghcr.io/mohsaqr/rohy:<tag>` | Multi-arch Docker image (amd64 + arm64), models baked in | GitHub Container Registry |
| `rohy-airgap-source-<sha>-linux-x86_64-<date>.tar.gz` | Source tarball with its npm packages (~1 GB). See the warning under [Air-gap tarball](#air-gap-tarball-zero-network-target) | GitHub Releases |
| `rohy-airgap-docker-<sha>-linux-amd64-<date>.tar.gz` | `docker save`'d image tarball (~1.2 GB) for air-gapped sites with Docker | GitHub Releases |

Each tarball has a `.sha256` sidecar for integrity verification.

### Docker pull (smallest, simplest)

`deploy/docker/compose.image.yml` runs the published image. It is the same
stack as `compose.yml` (Caddy, the same environment and volumes) without the
`build:` block. The [Quick start](#quick-start-docker-about-five-minutes)
downloads just that file and the `Caddyfile`; from a clone it works in place:

```bash
git clone https://github.com/mohsaqr/rohySimulator.git rohy
cd rohy
cp deploy/docker/.env.example deploy/docker/.env
# edit deploy/docker/.env: ROHY_HOSTNAME, and ROHY_ADMIN_USERNAME + ROHY_ADMIN_PASSWORD
docker compose --env-file deploy/docker/.env -f deploy/docker/compose.image.yml up -d
```

This skips the ~10-minute local build entirely. Models, vendor wasm, and
all dependencies are already inside the image. `latest` follows the newest
release on `main`; set `ROHY_IMAGE_TAG=<tag>` in `.env` to pin one (the tags
are listed on the [releases page](https://github.com/mohsaqr/rohySimulator/releases)).
Do not edit `compose.yml` to swap `build:` for `image:`: its `build:` block
has nested keys, and a one-line rewrite leaves invalid YAML behind.

### Air-gap tarball (zero-network target)

**The published source tarballs, up to and including `v3.1.3`, do not contain
the built web app.** Rohy starts from them, but every page answers
`Frontend not found`. For an offline site use the
[Docker tarball](#air-gapped-docker-target-has-docker-but-no-internet), or
build a complete source bundle yourself: [§ Air-gap](#air-gapped-target).

To check a later release before you carry it to the target:

```bash
# On a host that CAN reach the internet. gh is the GitHub CLI; the two files
# can also be downloaded by hand from the releases page.
TAG=v3.1.3   # the release you want
gh release download "$TAG" --repo mohsaqr/rohySimulator --pattern 'rohy-airgap-source-*'
sha256sum -c rohy-airgap-source-*.sha256
tar tzf rohy-airgap-source-*.tar.gz | grep -c 'repo/frontend/index.html'   # 1 = complete, 0 = unusable
```

A complete tarball installs as in [Target host](#target-host-last-network-step-is-the-download).

### Air-gapped Docker (target has Docker but no internet)

```bash
# On a connected host (gh is the GitHub CLI; the releases page works too):
TAG=v3.1.3   # the release you want
gh release download "$TAG" --repo mohsaqr/rohySimulator --pattern 'rohy-airgap-docker-*'
sha256sum -c rohy-airgap-docker-*.sha256
docker pull --platform linux/amd64 caddy:2-alpine           # the reverse proxy is not in the tarball
docker save caddy:2-alpine | gzip > caddy-image.tar.gz

# Transfer both .tar.gz files, plus deploy/docker/compose.image.yml and
# deploy/docker/Caddyfile, to one folder on the offline target. Then, in it:
TAG=v3.1.3   # the same release
docker load < rohy-airgap-docker-*.tar.gz                   # loads ghcr.io/mohsaqr/rohy:$TAG
docker load < caddy-image.tar.gz
printf 'ROHY_IMAGE_TAG=%s\nROHY_HOSTNAME=your-host\n' "$TAG" > .env   # plus ROHY_ADMIN_* as in the Quick start
docker compose -f compose.image.yml up -d                   # both images are local, so nothing is pulled
```

The image holds no Kokoro voice model and no imaging content; both are
downloads. Without the model, Kokoro voices are silent on an offline host.

---

## Local development

```bash
git clone https://github.com/mohsaqr/rohySimulator.git
cd rohySimulator
git clone https://github.com/mohsaqr/dynajs.git ../dynajs && (cd ../dynajs && npm install)
bash scripts/clone-room3d.sh ../3D             # the pinned Bedside package
npm install                                    # also fetches Oyon models (~93 MB)
cp server/.env.example server/.env
# edit server/.env — at minimum set JWT_SECRET (server refuses to start without it)
npm run dev
```

- **Frontend**: `http://localhost:5173`
- **Backend API**: `http://localhost:3000`
- **Default seeded users**: `admin` / `admin123`, `student` / `student123`
  → never seeded in production, which also refuses to boot with `ALLOW_DEFAULT_USERS=1`. Change them before any real user touches the box.

The API answers on port 3000; open the app on 5173. Port 3000 serves the app
itself only after `npm run build:e2e`.

`npm install` stops with an error if it cannot fetch the Oyon models. Once
`curl` and the network are there, run it again. To fetch only the models:

```bash
npm run setup:oyon          # idempotent — only fetches missing files
```

---

## Imaging content

**If you teach with imaging.** The PACS and Pathology rooms read gigabytes of
pixels: DICOM series and Deep Zoom tile pyramids, far too large to
live in the repository or the image. They are published separately and
installed with one command:

```bash
npm run setup:content
```

That fetches 741 MB of imaging (48 studies) and 35 MB of cardiac pathology
(27 slides), verifies both by SHA-256, and installs them under
`server/plugin-content/`, which rohy serves from its own disk. To put it
elsewhere, set `ROHY_STARTER_CONTENT_DIR` both in rohy's env file and in the
shell that runs this command: the installer does not read the env file. It is
idempotent: re-running after an upgrade is a no-op unless the content version
changed. **Restart rohy afterwards** if it was
already running: the server remembers a missing content directory until it
restarts.

On a systemd install, run it as the service user:

```bash
cd /opt/repos/rohy && sudo -u rohy npm run setup:content
sudo systemctl restart rohy
```

In Docker, run the same command inside the container, then restart it:

```bash
docker compose -f deploy/docker/compose.image.yml exec rohy npm run setup:content   # or compose.yml
docker compose -f deploy/docker/compose.image.yml restart rohy
```

The imaging is de-identified in the DICOM headers, and the pixels of every
ultrasound and angiographic study have been reviewed by hand for identifiers
burned into the image itself: text no header operation can reach. Where any
were found they are masked. Clinical and technical annotation (view, stage,
heart rate, ECG, depth, probe) is left intact because it carries no identity
and you need it to read the study.

**Do not skip this step** unless you turn the content off (below). The default
case orders imaging studies, so a learner reaches the PACS room on the first
case they open. Without content that room is empty.

### Installing from a file: no credentials at all

The installer verifies each archive against the SHA-256 recorded in
`scripts/content-sources.json`. The host the bytes came from plays no part
in that check.
So the transport is interchangeable and needs no token: a download, a shared
folder, a university mirror, a stick carried into an offline site.

```bash
npm run setup:content -- --from /path/to/downloaded/folder
npm run setup:content -- --only pathology      # slides without the 741 MB
```

Point `--from` at a directory holding the `.tar.gz` files, or straight at one
of them. A truncated transfer, the wrong archive, and the HTML error page some
services hand out in place of a file are all refused here, before anything is
written, so a bad download cannot damage a working installation.

This is the simplest route for a new site, and the only one that works behind a
firewall that cannot reach GitHub.

### Installing from the published release

```bash
npm run setup:content
```

The archives are public: no token, no account, nothing to configure. The
installer resolves them from `scripts/content-sources.json` and refuses
anything whose SHA-256 does not match.

### If you serve your own archive

A site with its own licensed imaging points rohy at it and installs
nothing:

```
ROHY_PLUGIN_ORIGINS=pacs=https://slides.example.edu
ROHY_PLUGIN_ORIGIN_TOKENS=pacs=…       # if that origin is closed
```

A configured origin always wins over installed content. To run with **no**
imaging at all, set `ROHY_STARTER_CONTENT=off`. The rooms
then report honestly that no content is configured, which is the right state
for a deployment that must show only its own material.

### Known gaps

The Docker image and the air-gap tarballs do **not** carry imaging content;
install it as above after the stack is up. Images newer than `v3.1.3`, and
images you build from this checkout, set
`ROHY_STARTER_CONTENT_DIR=/var/lib/rohy-content`, which both compose files
mount as the `rohy-content` volume, so the content survives an image upgrade.
Images up to and including `v3.1.3` install it inside the container itself: it
survives a restart but not a `pull` + `up -d`, after which you run the command
again.

---

## Single-machine local install

For a classroom or lab box where one person owns the machine and there is
no shared `systemd` unit. Runs as your user, no root needed.

```bash
git clone https://github.com/mohsaqr/rohySimulator.git
cd rohySimulator
bash deploy/local-install.sh --port 4000 --allow-defaults
npm run production
```

Then open http://127.0.0.1:4000/. `local-install.sh` is idempotent and will:
- Check for Node 20.19+ or 22.12+, npm and git
- Clone and build the `dynajs` sibling, and install the pinned `3D` sibling,
  beside the checkout if they are missing
- Install npm dependencies (`npm install`, which also fetches the Oyon models)
- Build for the site root: there is no proxy in front of Express on this
  path, so the app is served at `/`, not `/rohy/`
- Generate `server/.env` with a random `JWT_SECRET`, `ROHY_DB` and the cache
  path under `data/`, if no `server/.env` exists
- With `--allow-defaults`, provision an `admin` with a generated password,
  printed once. Without it, the first account you register becomes the admin.

Useful flags: `--host 0.0.0.0` to listen on the LAN (the browser microphone
then needs HTTPS, below), `--with-piper` for offline TTS, `--prewarm-kokoro` to download the voice model now, `--no-oyon`
to set `OYON_ENABLED=0`. Then sign in, finish the **AI engine** step, and run
`npm run setup:content` for the imaging rooms.

For HTTPS on the LAN, make a self-signed certificate for the machine's address
(here `192.168.1.20`) and give your user the key, which the script leaves
readable by root only:

```bash
bash scripts/gen-self-signed-tls.sh 192.168.1.20       # writes /etc/rohy-tls/{cert,key}.pem, uses sudo
sudo chown "$USER" /etc/rohy-tls/key.pem
cat >> server/.env <<EOF
TLS_CERT_PATH=/etc/rohy-tls/cert.pem
TLS_KEY_PATH=/etc/rohy-tls/key.pem
EOF
```

Restart rohy and open `https://192.168.1.20:5000/`: HTTPS listens on the HTTP
port plus 1000 unless you set `HTTPS_PORT`. The browser warns once.

---

## Linux + systemd (bootstrap)

The packaged path for a real multi-user deploy on a Linux box. It builds
rohy **in the checkout it is run from**, writes `/etc/rohy/env`, drops a
`/etc/systemd/system/rohy.service` whose `WorkingDirectory` is
`ROHY_REPO_DIR` (default `/opt/repos/rohy`), writes an nginx (or Caddy) site
for you to complete, and
starts the service; migrations run on its first start. So clone into
`ROHY_REPO_DIR`, as the service user, which must already exist:

```bash
sudo adduser --system --group --home /home/rohy rohy       # once; bootstrap does not create it
sudo mkdir -p /opt/repos && sudo chown rohy:rohy /opt/repos  # the siblings are cloned beside the checkout
cd /opt/repos
sudo -u rohy git clone https://github.com/mohsaqr/rohySimulator.git rohy
cd rohy
sudo ROHY_USER=rohy deploy/bootstrap.sh \
    --frontend-url=https://your-host/rohy \
    --admin-bootstrap \
    --with-dynajs
```

It needs Node 20.19+ or 22.12+. The default apt package on Debian 12 and
Ubuntu 24.04 is Node 18, so install Node 22 from
[NodeSource](https://github.com/nodesource/distributions) first; the script
stops with that instruction otherwise. The pinned `3D` sibling is installed
automatically.

Flags:

| Flag | Default | Effect |
|---|---|---|
| `--frontend-url=URL` | unset | Public URL (ends with `/rohy` behind the shipped nginx/Caddy config). Without it the service is not started until you edit `/etc/rohy/env` |
| `--admin-bootstrap` | off | Write `ROHY_ADMIN_USERNAME=admin` and a generated `ROHY_ADMIN_PASSWORD` into the env file and print the password once |
| `--with-dynajs` | off | Clone and build the `dynajs` sibling if it is missing (needed on a fresh box) |
| `--reverse-proxy=nginx\|caddy\|none` | `nginx` | Which reverse proxy to configure. `none` builds the app for the site root and binds `0.0.0.0` |
| `--no-nginx` | | Same as `--reverse-proxy=none` |
| `--no-piper` | Piper on | Skip the Piper TTS venv |
| `--prewarm-kokoro` | off | Download the Kokoro voice model now (~330 MB). Recommended if you use Kokoro voices: the model is kept in `node_modules`, which the service cannot write to |
| `--skip-build` | build on | Skip `npm install` + build (CI produced the build) |
| `--dry-run` | off | Print every step without doing it |

Paths and the port come from the environment: `ROHY_USER` (default: the user
who ran `sudo`), `ROHY_REPO_DIR`, `ROHY_DATA_DIR` (`/opt/data/rohy`, the
database), `ROHY_HF_CACHE`, `ROHY_ENV_FILE` (`/etc/rohy/env`), `ROHY_PORT`
(`4000`). Set `OYON_ENABLED=0` in `/etc/rohy/env` to turn Oyon off.

Re-running `bootstrap.sh` is **idempotent**: it detects existing
state and skips what is already done. It is safe to use as an upgrade tool
too, though [`bin/rohy-update`](/operator/updating) is the operator path for that.

After install, finish the reverse proxy. The site it wrote names a placeholder
host and certificate, and nothing is reachable from outside until you replace
them:

```bash
sudoedit /etc/nginx/conf.d/rohy.conf   # server_name and the two certificate paths (Caddy: /etc/caddy/Caddyfile)
sudo nginx -t && sudo systemctl reload nginx
sudo systemctl status rohy             # confirm running
sudo journalctl -u rohy -f             # live logs
```

[DEPLOY.md](/operator/deploy) covers certificates.

---

## Docker

For ad-hoc deploys, ephemeral test environments, or operators who
prefer to avoid systemd. Caddy reverse-proxies; the shipped Caddyfile uses Caddy's internal
certificate authority, and its foot explains the switch to Let's Encrypt.
Named volumes hold the database, the speech and Oyon models, uploads
and the pathology slide library.

```bash
cd deploy/docker
cp .env.example .env
# edit .env — at minimum ROHY_HOSTNAME, and ROHY_ADMIN_USERNAME + ROHY_ADMIN_PASSWORD
# (JWT_SECRET is generated on first boot if unset)
docker compose up -d --build                    # builds from this checkout
# or, with no build, the published image:
docker compose -f compose.image.yml up -d
```

Compose files: `deploy/docker/compose.yml` builds the image from the
checkout; `deploy/docker/compose.image.yml` runs `ghcr.io/mohsaqr/rohy`
and is otherwise identical (a test keeps them in step). Two services:
- `rohy`: node 22 + sqlite3, listens on 4000 inside the bridge network (not published)
- `caddy`: reverse proxy with `Caddyfile` template, publishes 80 and 443

Persistent volumes (named volumes, prefixed with the Compose project name):
- `rohy-db` → `/var/lib/rohy`: the SQLite database
- `rohy-secrets` → `/var/lib/rohy-secrets`: the generated JWT signing secret
  (losing it logs everyone out)
- `rohy-hf-cache` → `/var/cache/rohy-hf`: downloaded speech and Oyon models
- `rohy-uploads` → `/opt/rohy/public/uploads`: uploaded images
- `rohy-plugin-library` → `/var/lib/rohy-plugin-library`: imported pathology
  slides. The image sets `ROHY_PLUGIN_LIBRARY_DIRS` to it, so case packages
  with slides import with no further setup. Importing a slide from a link
  uses the image's libvips (left out when built with `INCLUDE_VIPS=0`) and
  also needs an import allowlist; see
  [Pathology slides](/admin/pathology-slides#what-an-operator-provisions).
  Plan the volume's size: a slide package is gigabytes.
- `rohy-content` → `/var/lib/rohy-content`: the PACS/Pathology content from
  `setup:content` (images newer than `v3.1.3`; see
  [Known gaps](#known-gaps))

Configuration reaches the container through Compose only. `server/.env` is
not copied into the image; the container receives the variables listed under
`environment:` in `compose.yml`, filled from `deploy/docker/.env`. To pass
another variable, add it to that list. Without `JWT_SECRET`, the entrypoint
generates one on first boot and keeps it on the `rohy-secrets` volume.

The image is built with `npm run build`, so the app is served under `/rohy/`:
Caddy strips the prefix before the request reaches Rohy and redirects `/` to
`/rohy/`. Open `https://<ROHY_HOSTNAME>/rohy/`.

`OYON_ENABLED=1` is the compose default. Disable with `OYON_ENABLED=0`
in `.env`.

---

## Air-gapped target

For sites with **no internet on the target host**: clinical labs,
secured networks, or restricted egress. One tarball carries
everything bundled.

### Build host (must match target's OS+arch)

```bash
git clone https://github.com/mohsaqr/rohySimulator.git
cd rohySimulator
git clone https://github.com/mohsaqr/dynajs.git ../dynajs && (cd ../dynajs && npm install)
bash scripts/clone-room3d.sh ../3D
npm install                                                    # fetches Oyon models
npm run build                                                  # required: the bundler packs frontend/, it does not build it
npm run setup:content                                          # optional, imaging rooms (+776 MB)
bash server/scripts/install-piper.sh                           # optional, Piper voices (+326 MB)

# optional, Kokoro voices (+330 MB): downloads the model into node_modules, which the bundle includes
node -e "import('./server/services/kokoroTts.js').then(m => m.loadKokoro()).then(() => console.log('cached'))"

deploy/bundle-airgap.sh --mode=source --with-dynajs --with-3d

# → dist/airgap/rohy-airgap-source-<sha>-<platform>-<date>.tar.gz   (~1 GB before the optional parts)
# → dist/airgap/rohy-airgap-source-<sha>-<platform>-<date>.tar.gz.sha256
```

Common bundler flags:

| Flag | Effect |
|---|---|
| `--mode=source\|docker\|both` | Source tarball (needs node + sqlite3 on target), `docker save`d image (needs only docker), or both |
| `--with-hf-cache` | Bundle the folder named by `$TRANSFORMERS_CACHE`. Not needed for Kokoro: the installed model library ignores that variable and keeps the model in `node_modules`, which is always bundled |
| `--with-dynajs` | Bundle the `../dynajs` sibling clone, so the target can rebuild the app |
| `--with-3d` | Bundle the `../3D` sibling clone (the Bedside package), so the target can rebuild the app |
| `--no-piper` / `--with-piper` | Exclude/require the Piper venv (auto-detected; saves ~326 MB if excluded) |

**Cross-platform note**: bundles are platform-stamped because they
contain native binaries (`node_sqlite3.node`, `onnxruntime.so`/`.dylib`,
`Darwin/FBX2glTF`). To build a Linux-x86_64 bundle from a Mac:

```bash
mkdir airgap-build && docker run --rm -v "$PWD/airgap-build:/work" -w /work --platform=linux/amd64 \
    node:22-bookworm bash -c "
        apt-get update && apt-get install -y rsync python3-venv sqlite3 && \
        git clone https://github.com/mohsaqr/rohySimulator.git && \
        git clone https://github.com/mohsaqr/dynajs.git && (cd dynajs && npm install) && \
        cd rohySimulator && bash scripts/clone-room3d.sh ../3D && \
        npm install && npm run build && \
        deploy/bundle-airgap.sh --mode=source --with-dynajs --with-3d
    "
# → airgap-build/rohySimulator/dist/airgap/
```

It clones afresh so that the Linux packages do not replace the Mac ones in your
own checkout.

Or use `--mode=docker`: Docker images are Linux regardless of build
host, and the target needs only Docker. They are still built for one CPU
architecture (an Apple-silicon Mac builds arm64), and the bundle does not carry
`caddy:2-alpine`: save and load it as in
[Air-gapped Docker](#air-gapped-docker-target-has-docker-but-no-internet).

### Publish

The bundler prints all three:

```bash
gh release create v$(git rev-parse --short HEAD) \
    dist/airgap/*.tar.gz dist/airgap/*.sha256
huggingface-cli upload <user>/rohy-airgap dist/airgap/ .
rclone copy dist/airgap/ r2:rohy-airgap/
```

### Target host (last network step is the download)

The target needs Node 22, `sqlite3`, `rsync` and a reverse proxy (`nginx` or
`caddy`) already installed.

```bash
curl -LO <release-url>
curl -LO <release-url>.sha256                                  # keep the names: the checksum file records them
sha256sum -c rohy-airgap-source-*.sha256                       # verify integrity
tar xzf rohy-airgap-source-*.tar.gz && cd rohy-airgap-*/
sudo adduser --system --group --home /home/rohy rohy           # once; the installer does not create it
sudo ./airgap-install.sh \
    --user=rohy \
    --repo-dir=/opt/rohy \
    --frontend-url=https://your-host/rohy \
    --proxy=nginx                                              # nginx | caddy | none
sudoedit /etc/rohy/env                                         # ROHY_ADMIN_USERNAME + ROHY_ADMIN_PASSWORD, see First boot
sudoedit /etc/nginx/conf.d/rohy.conf                           # server_name and certificate paths
sudo nginx -t && sudo systemctl reload nginx
sudo systemctl start rohy
```

`--user` and `--frontend-url` are required. The app is built for a proxy that
serves it under `/rohy/`, so `--proxy=none` is for a host where you configure
your own.

`airgap-install.sh` refuses to install on a mismatched platform so a
darwin-arm64 bundle cannot get unpacked onto linux-x86_64 by accident.

It also loads the bundled database driver once. A bundle built on a newer
Linux than the target (built on Ubuntu 24.04, installed on Debian 12) carries
a driver the target cannot load; the installer then tries to compile it and,
when it cannot, stops with that message. Build the bundle on the same OS
release as the target or an older one: the `node:22-bookworm` container above
produces a bundle that Debian 12, Ubuntu 24.04 and newer all load.

---

## First boot

Whichever path you used:

1. **Migrations + seeders auto-run** on first start (see
   `migrations/MANIFEST.md` for the additive-only policy).
2. **The first admin** comes from one of these, on the first boot only
   (while the users table is empty):
   - `ROHY_ADMIN_USERNAME` + `ROHY_ADMIN_PASSWORD` in the env (`.env` for
     Docker, `/etc/rohy/env` for systemd, `server/.env` otherwise). The
     password must have 8+ characters with an upper-case letter, a
     lower-case letter and a digit, or the account is not created.
     `--admin-bootstrap` / `--allow-defaults` generate one for you.
   - Otherwise **the first account registered through the UI becomes admin**.
     Set `ROHY_SETUP_TOKEN` to require that token as the invite code for that
     first registration. After that, registrations default to `student`.
   - Development only: `admin/admin123` and `student/student123` are seeded
     when `NODE_ENV` is not `production`. Production refuses them, and
     refuses to boot with `ALLOW_DEFAULT_USERS=1`.
3. **Configure the AI engine** (the admin's Platform setup wizard, or
   Settings): an LLM provider, model and key. Without it the patients cannot
   answer. See [ADMIN_FIRST_RUN.md](https://github.com/mohsaqr/rohySimulator/blob/main/docs/ADMIN_FIRST_RUN.md).

On systemd boxes:

```bash
sudo systemctl status rohy
sudo journalctl -u rohy -n 50              # last 50 log lines
```

In Docker:

```bash
docker compose -f deploy/docker/compose.image.yml logs -f rohy   # or compose.yml
```

The rohy container's boot log names which admin bootstrap is active.

---

## Smoke verify

End-to-end check from the operator host. Run this after every install
or upgrade:

```bash
scripts/smoke.sh https://your-host/rohy
```

For a self-signed certificate, including Caddy's internal one:
`ROHY_SMOKE_INSECURE=1 scripts/smoke.sh ...`.

Light liveness probe: confirms the service answers and the SPA shell
loads. If smoke passes but something else feels off, run the heavier
verifier:

```bash
scripts/tech-test.sh https://your-host/rohy
```

About 35 checks: liveness, frontend bundle integrity, Oyon API surface, nginx
parity, auth gating, security headers, response timing. Used as the
deploy verifier in the SaqrServer hub flow and by `bin/rohy-update` as
its post-deploy step.

This one takes `ROHY_INSECURE=1` for a self-signed certificate.

To go beyond "is it up?" and confirm the Oyon validator runs
correctly, set up the contract probe. See [DEPLOY.md § Deploy
verification](/operator/deploy#deploy-verification-live-monitoring).

---

## What is installed where

After a `bootstrap.sh` install:

| Path | Owner | What is there |
|---|---|---|
| `/opt/repos/rohy/` | `rohy` user | Source tree (git clone). `bin/rohy-update` reads from here. |
| `/opt/data/rohy/database.sqlite` | `rohy` user | SQLite DB. Persists across upgrades. |
| `/etc/rohy/env` | `root` | systemd `EnvironmentFile`. Edit to change `OYON_ENABLED`, `JWT_SECRET`, and related variables. |
| `/etc/rohy/update.conf` | `root` | `bin/rohy-update` config (optional; defaults work). |
| `/etc/systemd/system/rohy.service` | `root` | systemd unit. |
| `/etc/nginx/conf.d/rohy.conf` | `root` | nginx vhost (with Caddy: `/etc/caddy/Caddyfile`). |
| `/var/backups/rohy/` | `root` | Snapshot dir for `rohy-backup.sh` and `rohy-update`, created by the first backup. |
| `/var/log/journal/` | `root` | NDJSON logs via systemd-journald. `journalctl -u rohy`. |

After Docker:
- Configuration is the compose file, `Caddyfile` and `.env`; state is in the named volumes listed under [§ Docker](#docker).

---

## Troubleshooting install

**`JWT_SECRET` missing → server refuses to start.** Required, no default. Generate one:

```bash
openssl rand -hex 32
```

**Oyon download failed during `npm install`.** Re-run `npm install`. Needs `curl` and internet access to `storage.googleapis.com` and `raw.githubusercontent.com`.

**`GLIBC_2.38' not found (required by …/node_sqlite3.node)`.** The database driver was built for a newer Linux than this one. Install `python3 make g++` and run `node scripts/ensure-sqlite3.mjs` in the repository; it compiles the driver for this host. `npm install` does this by itself from 3.1.58.

**Native module mismatch (`Error: ELF header invalid`).** Cross-platform bundle. Rebuild on the target's OS+arch, or use `--mode=docker`.

**`bootstrap.sh` stops at "node … is too old".** The distro package is Node 18. Install Node 22 from NodeSource and re-run; the script is idempotent.

**`npm run build` fails at `verify:room3d`.** The `../3D` sibling is missing or at another version. Run `bash scripts/clone-room3d.sh ../3D` (a no-op when the pinned version is already there), then `npm install`.

**Docker: `docker compose up` says the port is already allocated.** Something else holds 80 or 443. Set `CADDY_HTTP_PORT`/`CADDY_HTTPS_PORT` and a matching `FRONTEND_URL` in `.env` (see the [Quick start](#quick-start-docker-about-five-minutes)).

**Docker: the rohy container keeps restarting with "FRONTEND_URL is not set".** `ROHY_HOSTNAME` is empty. Set it in `.env` next to the compose file (or pass `--env-file`).

**Port 4000 already in use.** Set `ROHY_PORT=N` before the first `bootstrap.sh` run, pass `--port N` to `local-install.sh`, or change `PORT` in the env file (and in the nginx or Caddy site). Express falls through to the next free port automatically in dev but not in production.

**nginx 502 immediately after install.** Express needs ~3-6s to finish migrations + seed checks. Wait, then `sudo systemctl status rohy`. If still 502 after 30s, check `journalctl -u rohy`: most often the cause is a missing env var.

**Oyon disabled but Settings tab still loads.** Expected. Disabled mode shows a friendly panel in place of 404s. Re-enable: `OYON_ENABLED=1` in `/etc/rohy/env`, then `sudo systemctl restart rohy`.

---

## Next

- **Got the binary running, now configure it?** → [ADMIN_FIRST_RUN.md](https://github.com/mohsaqr/rohySimulator/blob/main/docs/ADMIN_FIRST_RUN.md): LLM provider, TTS provider + voice slots, default personas, diagnostic bar, smoke session.
- **Going to production?** → [DEPLOY.md](/operator/deploy): TLS, reverse proxy, security checklist, env reference, monitoring.
- **Already running, want to upgrade?** → [UPDATING.md](/operator/updating): `rohy-update`, rollback, off-site backups.
- **Embedding Oyon into another app?** → [`OyonR/INSTALL.md`](https://github.com/mohsaqr/rohySimulator/blob/main/OyonR/INSTALL.md).
