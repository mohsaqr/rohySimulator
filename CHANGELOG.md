# Changelog

All notable changes to rohy are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Going forward: bump versions with `npm version major|minor|patch` from the
repo root (this updates `package.json` + `package-lock.json` and creates a
tag in one step). Add a new section at the top of this file for every
release before tagging.

## [Unreleased]

## [3.1.70] — 2026-12-31

### Added
- **An Echo room: the patient's heart by ultrasound.** A case can now carry an echo study. The learner sees the
  heart beating as from the chest wall, chooses among twelve standard views (parasternal, apical, subcostal and
  suprasternal), and moves the probe by rotating, tilting, sliding and changing the depth, so that the picture
  changes as it does at the bedside. Where the case offers it, Doppler adds the flow of blood in colour and a
  velocity trace at a sample position. The picture quality runs from clear to the grain of a real examination. The
  room names the view and gives no measurement, score or diagnosis: what the picture shows is for the learner to
  say. The heart is a computer model drawn for the case, not a recording of a patient.
- **An echo case editor in the case wizard.** A teacher describes the heart (ejection fraction, walls that move
  less, fluid around the heart, strain of the right ventricle, valve disease, rate and rhythm) and sees a beating
  preview, with what was set beside what is measured in the heart as drawn. The teacher chooses whether Doppler is
  offered and whether the picture quality is fixed, and writes the expected findings, which learners never receive.
  Findings that cannot occur together are named, and the room stays closed until the heart can be shown.
- The Echo room appears only for a case that has an echo study, is recorded in the session's activity like the
  other rooms, and has its own screen in the gaze view. Its labels are translated into the seven languages.
- The heart model is based on EchoSim (MIT licence), credited in the third-party notices.

## [3.1.69] — 2026-12-31

### Fixed
- A damaged drug register file is named, with the line at fault, on servers
  that run Node 22 as well. There, a wrong line or a wrong text encoding in a
  register was reported only as "The operation was aborted": the search
  answered as if the source were unavailable, and the log did not say which
  file to repair. Later Node versions were not affected.

## [3.1.68] — 2026-12-31

### Changed
- **The built-in medications carry their international names.** Twelve entries of the built-in list are renamed:
  Acetaminophen is Paracetamol, Albuterol is Salbutamol, Acyclovir is Aciclovir, Glycopyrrolate is Glycopyrronium
  bromide, Isoproterenol is Isoprenaline, Penicillin G is Benzylpenicillin, Rifampin is Rifampicin, Phytonadione is
  Phytomenadione and Dextrose 50% is Glucose 50%; the brand name is removed from the lipid emulsion. An existing
  installation is updated when it starts: cases, orders and sessions in progress follow the new names, and a case
  package exported earlier is imported under them.

### Fixed
- **Twenty built-in medications carried a wrong RxNorm code.** Nine pointed at another drug (calcium gluconate carried
  buspirone's code, so a search for buspirone opened calcium gluconate) and eleven at no drug in the register. Each
  now carries its own.

## [3.1.67] — 2026-12-31

### Added
- **Drug search that does not leave the server.** A server that holds the RxNorm and FDA drug-label registers searches
  them itself, so a teacher's drug search needs no internet connection. The folder is set with `ROHY_REGISTERS_DIR`.
  The register files are not part of this repository: a server without them searches online as before, and the search
  now says when one of its sources could not be read.
- **Adding a drug brings its label.** "Add" opens the editor filled with the drug's name, its codes and the text of its
  FDA label (indications, contraindications, boxed warning, side effects, interactions), all of it editable before
  saving. One save stores the treatment together with its entry in the medication list.

### Changed
- **Drugs are shown by their international name.** On a server with the registers, search results and the "Add" form
  use the WHO international non-proprietary name (paracetamol, salbutamol, glibenclamide). A search by an American
  name or a brand still finds the drug and says which word found it; brands and makers are not listed.

## [3.1.66] — 2026-12-28

### Added
- **An Architecture page on the website, and "How Rohy is organised" in the README.** Both show the components of Rohy
  in one figure and say what each is for: the rooms, the simulator, the AI characters, speech, case authoring, the
  classroom, the record of a session and its analysis. On the website the figure also opens in a navigable form, in
  which each component and each of its parts is explained and three requests can be followed step by step.

## [3.1.65] — 2026-12-27

### Changed
- **Changing Rohy's core code now needs written permission.** Clause (c) of the Rohy Additional Permission allowed it
  after an email. Cases, content, themes, settings, modules, updates and the changes needed to run, secure or repair an
  installation stay free for non-commercial use and do not count as modifications. Repackaging Rohy for others, in any
  form, needs permission too, and so does passing on an altered copy (clause (f)). Copies obtained earlier keep their terms
  until they are updated.

## [3.1.64] — 2026-12-27

### Fixed
- **The check of the published Docker image no longer fails at random.** On some GitHub machines port 443 is already in
  use, and the proxy could not start there. The check now uses ports 8080 and 8443, as the install guide says for such a
  host, and still verifies that the defaults are 80 and 443. CI only.

## [3.1.63] — 2026-12-27

### Changed
- **OpenAI voices end on 6 January 2027, and Rohy says so.** OpenAI shuts down every model behind its speech endpoint
  on that date, and its replacement may not say a text word for word, so it cannot speak for a scripted patient. Until
  then the voices play as before. The OpenAI card in Settings → Voice shows the date and lists every case, persona, agent
  in a case and default voice to replace, the voice pickers show the date, and the server log names the same voices at
  start. From that date the engine is shown as retired and its voices cannot be picked; a character that still has one
  is silent with a message that names the voice, instead of a 502 while Settings said "ready". No voice is replaced
  automatically. `ROHY_OPENAI_TTS_END_DATE` follows OpenAI if the date moves. Shipped personas use Kokoro voices and are
  not affected.

### Fixed
- **The debrief tutor no longer goes silent without a word.** When its voice cannot play, the learner gets the same
  message as in the patient chat, once.
- **`GET /api/tts/voice-usage`** and the voice check at start also cover voices set for an agent inside one case; the
  first also lists default voices.

## [3.1.62] — 2026-12-27

### Changed
- **jsdom 31.3.0** (was 25), the DOM used by the client tests. Development only. It removes one finding of
  `npm audit` (22 → 21). Running the client tests now needs Node 22.22.2 or newer.

## [3.1.61] — 2026-12-27

### Fixed
- **Browser test of the room bar on a slow machine.** It allows a minute for the 3D room to draw, but each read inside
  that minute was cut off after 10 seconds. The read now has the same limit. Test only.

## [3.1.60] — 2026-12-27

### Fixed
- **One copy of the tiptap editor.** 3.1.59 moved only the starter kit to 3.35.3 and left the editor core at 3.31.4, so
  two copies of the core and of its document model were installed. All tiptap packages are now 3.35.3.

## [3.1.59] — 2026-12-27

### Changed
- **Direct dependencies updated inside their declared ranges** (lockfile only, `package.json` ranges unchanged):
  react and react-dom 19.3.1, @playwright/test 1.66.1, @tanstack/react-query 5.108.11, tiptap 3.35.3,
  @react-three/fiber 9.8.2, @react-three/drei 10.7.9, i18next 26.7.2, react-i18next 17.1.13, i18next-icu 2.7.1,
  express-rate-limit 8.7.6, tailwindcss 4.3.5, eslint 9.39.5, msw 2.15.0, supertest 7.3.2, openseadragon 6.1.1,
  postcss 8.5.35, autoprefixer 10.7.1 and the testing-library and React type packages. Packages that are not
  direct dependencies stay where they were: updating all of them pulled in a `quick-temp` release with four new
  `npm audit` findings.

## [3.1.58] — 2026-12-27

### Changed
- **sqlite3 6.0.1, compiled from source where its binary does not load.** The prebuilt binary of sqlite3 6 needs
  glibc 2.38, which Debian 12 (the Docker image) and Ubuntu 22.04 do not have. `scripts/ensure-sqlite3.mjs` now runs
  first in `postinstall`: it loads the driver and, when that fails, compiles it with node-gyp. The Docker builder
  stage already has the compiler; `deploy/bootstrap.sh` now installs `make` and `g++` (`gcc-c++` on dnf), and the
  air-gapped installer checks the bundled binary on the target host. Hosts on Debian 12 or Ubuntu 22.04 need
  `python3 make g++` before updating (see UPDATING, "Coming from 3.1.57 or older"). The upgrade removes the `tar`
  and `node-gyp` findings of `npm audit` (28 → 22).

## [3.1.57] — 2026-12-26

### Fixed
- **sqlite3 back at 5.1.7.** The prebuilt binary of sqlite3 6.0.1 needs glibc 2.38; the Docker image (Debian 12,
  glibc 2.36) and any Debian 12 or Ubuntu 22.04 host could not load it and the server did not start
  (`GLIBC_2.38 not found`, Install from scratch check). 3.1.56 must not be deployed on those systems. The upgrade
  needs the driver compiled from source at install time before it can return.

## [3.1.56] — 2026-12-26

### Security
- **sqlite3 6.0.1** (was 5.1.7). The 5 line installed with tar 6 and node-gyp 8, the source of the critical
  advisory in the production tree; 6 uses tar 7 and node-gyp 12. Reported vulnerabilities: 28 to 22, none
  critical in production.

### Changed
- The driver's JavaScript layer is unchanged; the bundled SQLite engine goes from 3.44.2 to 3.52.0. sqlite3 6
  needs Node 20.17 or later (Rohy requires 22).

## [3.1.55] — 2026-12-26

### Security
- vitest, `@vitest/ui` and `@vitest/coverage-v8` at 4.1.12 (was 4.1.9): closes the path traversal and the mock
  registration advisories in `@vitest/mocker`. Development only. Reported vulnerabilities: 32 to 28.

## [3.1.54] — 2026-12-26

### Security
- Non-breaking `npm audit fix`: 47 reported vulnerabilities down to 32 (lockfile only, `package.json` ranges
  unchanged). Updated among others: papaparse 5.7.2, dompurify 3.5.2, ws 8.23.4, undici 7.30.5, tar 7.5.24,
  protobufjs 7.6.6, zod 4.6.7, vite 7.3.8, terser 5.51.4.
- The lockfile was repaired with npm 10 (`npm install --package-lock-only`) after the fix, and `npm ci --dry-run`
  passes with npm 10 and npm 11, with and without the sibling folders. The attempt in 3.1.47 was written by
  npm 11 alone, which drops the nested React 18 that npm 10 expects under `@docsearch/js`.
- Still open: major upgrades (sqlite3 6, jsdom 31) and packages with no fixed release (vite, kokoro-js,
  @huggingface/transformers, mathjs, sharp, vitepress, esbuild, webeyetrack).

## [3.1.53] — 2026-12-26

### Reverted
- The lockfile update of 3.1.47. `npm audit fix --package-lock-only` removed entries that `npm ci` needs (react 18
  for a nested dependency), and every CI job failed at install. The lockfile is the one of 3.1.46 again; the 47
  reported vulnerabilities stand.

## [3.1.52] — 2026-12-26

### Fixed
- Configuration reference regenerated (the acute-case seeder now reads `ROHY_DB`), and the update and deployment
  pages name the versions in which 3.1.48 and 3.1.49 changed behaviour.

## [3.1.51] — 2026-12-26

### Fixed
- Website, clinical modules page: scenarios are written by an institution's administrators (the Scenarios tab is
  shown to them only), not by educators.

## [3.1.50] — 2026-12-26

### Fixed
- **Selected medication unreadable in the Treatments room.** The brand layer in `src/index.css` repaints every pink
  dark tint pale mint, also on the simulator's dark surfaces, and the row's white name vanished on it. Medications
  use a teal theme, which that layer repaints only in the light administration interface.

## [3.1.49] — 2026-12-26

### Fixed
- **nginx template**: `listen 443 ssl http2;` instead of `http2 on;`, which nginx before 1.25.1 (Ubuntu 24.04,
  Debian 12) refuses.
- **`public/uploads` is created by `deploy/bootstrap.sh` and by the air-gap installer.** The systemd unit names it
  and did not start on a fresh clone. The install guide no longer asks for it by hand.
- **The air-gap installer no longer deletes uploaded images** when a newer bundle is installed over an existing
  install (`rsync --delete` without an exclusion).
- **The release source bundle carries the built web application.** The release workflow clones dynajs at the
  image's commit and runs `npm run build` first, and `deploy/bundle-airgap.sh --mode=source` stops when
  `frontend/index.html` is missing.
- **`server/scripts/seed-acute-cases.cjs` honours `ROHY_DB`.**

### Added
- `tests/server/install/deploy-contracts.test.js`: one text-level lock per defect above.

## [3.1.48] — 2026-12-26

### Fixed
- **`rohy-update rollback` after a failed or interrupted apply** followed the recipe of the apply before it and would
  have restored that older snapshot over everything written since. It now compares the repository's commit with the
  recipe's and refuses when they differ.
- `rohy-update --help` prints the whole configuration list.

## [3.1.47] — 2026-12-26

### Security
- `npm audit fix` without breaking changes: 47 reported vulnerabilities down to 32 (lockfile only; `package.json`
  ranges unchanged). The rest need a major upgrade (sqlite3 6, jsdom 31) or have no fixed release (vite, kokoro-js,
  @huggingface/transformers, mathjs, sharp, vitepress).

## [3.1.46] — 2026-12-26

### Fixed
- API reference regenerated: 3.1.45 moved the line numbers of the session routes, which the reference records, and
  the Docs drift gate failed.

## [3.1.45] — 2026-12-26

### Fixed
- **`POST /sessions` answered before the session's settings row existed.** That row carries the pinned treatment
  rubric; a client acting on the new session at once could find it missing, and
  `tests/server/order-treatment-guards.test.js` failed that way about once in a full run under load. The answer now
  waits for the row, written or failed.

## [3.1.44] — 2026-12-26

### Fixed
- `tests/server/install/oyon-runtime-assets.test.js` pinned `--retry 3`; 3.1.43 changed the download to six tries
  without it, which failed the Vitest job in CI.

## [3.1.43] — 2026-12-26

### Fixed
- **The Oyon model download tries six times instead of three** (`OyonR/scripts/download-models.sh` and its overlay
  copy), waiting up to about a minute in all. A host that answered 503 for more than seven seconds failed
  `npm install`, and with it a CI job.

## [3.1.42] — 2026-12-25

### Changed
- **Every GitHub Action in the workflows is pinned to its current release**, all of which run on Node 24: the
  runners had been forcing the previous pins (Node 20, deprecated) onto Node 24 with a warning on every job.
  checkout 7.0.1, setup-node 7.2.0, cache 6.1.0, upload-artifact 7.0.2, setup-python 7.1.0, codecov 7.2.0,
  docker build-push 7.4.0, login 4.8.0, setup-buildx 4.4.1, setup-qemu 4.4.0, action-gh-release 3.1.1. The release
  workflow has not run with the new pins yet.

## [3.1.41] — 2026-12-25

### Fixed
- **Wording on what camera sensing sends.** Since 3.1.5 each window carries the individual numeric samples behind
  its aggregates, among them the sampled point of gaze on the screen. The gaze view no longer says "Aggregates
  only — never a raw point stream" (all languages), the Oyon settings describe the samples, and
  `docs/security/oyon-ai-act.md`, `docs/educator/oyon-analytics.md` and the website's components page list what is
  sent, where it is stored and how it is erased. Camera images and landmarks still never leave the browser.

## [3.1.40] — 2026-12-25

### Fixed
- **`bin/rohy-update` printed no error text.** `exec 9>lock 2>/dev/null` made the redirection of the error stream
  permanent, so every `✗` line and every error of git, npm and the migration runner after the lock was lost.
- **A failed migration dry-run, a service that did not start, and a service that did not stop now roll back.** They
  used to exit with the new code checked out and the service down.
- **The automatic rollback rebuilds the web application**, so the old server no longer serves the new pages.
- **A restore removes the replaced database's `-wal` and `-shm` files** (automatic rollback, `rollback`,
  `restore-backup`). Left in place, SQLite replayed them into the restored file.
- **The first `apply` creates the backup directory.** Without it the disk-space check failed.
- A rollback after which the old version does not start exits with code 2, as the header always said.

### Added
- **The pending migrations are run on a copy of the snapshot** before the service starts on the new code; the
  `--dry-run` alone only compares checksums. A failure rolls back with the live database untouched.
- `ROHY_LOCK`, `ROHY_LOG`, `ROHY_STATE_DIR` and `ROHY_START_TIMEOUT` can be set (defaults unchanged).
- `tests/server/rohy-update.test.js`: the script run against a throwaway repository, six cases.

### Changed
- Update, migration, backup and incident pages describe the new behaviour and keep the old one for a `rohy-update`
  from 3.1.39 or older (the copy that runs an update is the one installed before it).

## [3.1.39] — 2026-12-25

### Changed
- **Landing page**: laboratory tests are described as standardized, without a count, and the transitions between the
  stages of a scenario as modelled algorithmically (the engine has no machine learning).

## [3.1.38] — 2026-12-25

### Added
- **A second menu in saqr.me's style** on every page and in the documentation: Product, Get Rohy (installation,
  first sign-in, updating, deployment, source code on GitHub, releases, licence) and Documentation, with a direct
  GitHub link. The same links form four columns in the footer.
- **Features page as a catalogue**: 18 areas, each with a short summary and its features in tables that open on
  request, from an inventory of the code.
- **Evolving scenarios page** (`scenarios.html`): how a patient passes through stability, instability and crisis,
  the sixteen supplied scenarios with their durations, and four pictures taken from a running case.

### Changed
- **The landing page is the page that stood at saqr.me/rohy/ until 2026-12-22**, with its title and description;
  it now names sixteen scenarios and links the author's university profile. The questions follow it.
- The menus of the header open over the documentation sidebar.

## [3.1.37] — 2026-12-25

### Fixed
- **README**: camera sensing sends window summaries and the individual numeric samples behind them, never camera
  images; heart-rate and breathing estimates are off by default.
- **`NOTICE.md`**: Oyon 3.5.14, the licence quotation of v1.5, and the bundled 3D patient room, pathoyon, radoyon and
  cardoyon components.
- **Integrator pages**: three `file:` dependencies; streamed routes have their own timeout; the terms-of-use gate in
  `authenticateToken`; tenant scoping is written in each query; `isolatedTransaction`; two examples that could not
  run are replaced.

## [3.1.36] — 2026-12-25

### Fixed
- **Deployment** (`docs/operator/deploy.md`; `docs/DEPLOY.md` is now a short index into it): images are verified
  after the push; the nginx snippet serves `/standalone/` and `/api/addons/oyon`; `gen-self-signed-tls.sh` takes a
  positional host and `TLS_OUT_DIR`; certbot runs `certonly --standalone`; the contract probe needs an educator
  account with capture on; settings that do not exist are removed (Postgres variables, `ROHY_RETENTION_DAYS`,
  `--proxy=nginx`, a four-hour token).
- **Backup and restore**: the environment copy is outside the snapshot; a restore removes the old `-wal` and `-shm`
  files, without which earlier rows return; what a snapshot omits; Docker backup and restore.
- **Incidents**: the write-ahead log is copied aside and never deleted; a failed update; a locked-out administrator;
  a broken audit chain.
- **Observability and retention**: health endpoints, both log formats, `/proxy/llm` as the access-log skip path;
  the retention cron line sets `ROHY_DB`.

## [3.1.35] — 2026-12-25

### Fixed
- **Update manuals** (`docs/UPDATING.md`, `docs/operator/updating.md`, both update-strategy pages), checked against
  `bin/rohy-update` in a sandbox: only a failed checkout, install, build or verification rolls back; a failed
  migration dry-run or service start stops without one; the automatic rollback does not rebuild the web
  application; error lines are not shown on screen; the environment copy is in `/var/backups/rohy-env/`; `npm
  install`, not `npm ci`. Added: an `apply` that stops without a message, the baseline backup, Docker database
  restore, and what the snapshots leave out.
- **Migration guide** (`docs/operator/migrations.md`): the dry-run checks checksums and lists pending files and does
  not execute the SQL; the automatic backup name and keep-five rule; always set `ROHY_DB`.
- **Release notes index**: links to the changelog, Help → What's new and the releases page.

## [3.1.34] — 2026-12-25

### Fixed
- **Installation guide** (`docs/INSTALL.md`, `docs/operator/install.md`), checked by installing from a fresh clone:
  the source tarballs up to v3.1.3 hold no built web application, so the guide points to the Docker bundle or to
  building a bundle; release files are fetched with `gh release download`; the target host needs `--user`, the
  uploads folder and a completed nginx site; the air-gapped Docker path saves and loads `caddy:2-alpine`; the tech
  test has about 35 checks.
- **First sign-in** (`docs/ADMIN_FIRST_RUN.md`, `docs/admin/first-week.md`): the Platform setup wizard, voice mode
  off by default, each voice owning its engine, ten seeded personas.
- **Operator quick start**: `scripts/seed.js` adds no users or cases; Rohy is started once before the acute-case
  seeder. `docs/operator/index.md` names `sweep-retention.js`.
- **`server/.env.example`**: `OYON_ENABLED=1` (without it Oyon answers 503), and commented database, bind,
  administrator, TLS and content variables.

## [3.1.33] — 2026-12-22

### Fixed
- The published-image install check (`install-from-scratch.yml`) asks which content is installed as the administrator:
  in production `/api/health/plugins` tells an anonymous caller only which plugins answer, so the check always failed.

### Removed
- The `website-pages` workflow (GitHub Pages): the website is served at saqr.me/rohy/.

## [3.1.32] — 2026-12-22

### Changed
- saqr.me's header copied again (`website/theme/`): the name is larger, as on the rest of saqr.me. The new stylesheet
  address also replaces one whose 404 Cloudflare had cached while the site was first copied to saqr.me/rohy/.
- `website/README.md`: how the site is copied to saqr.me/rohy/ (`theme/` is needed; assets before pages).

## [3.1.31] — 2026-12-22

### Added
- **Notice on the limits of the algorithms** in the footer of every website and documentation page, on the licence
  page and in the medical-training disclaimer: all algorithms used in Rohy and its components have known limitations
  and must not be taken as medical-grade or research-grade accurate instruments.
- `/rohy/features/`, `/rohy/modules/` and `/rohy/components/` forward to the website's pages (saqr.me addresses it
  replaces).

### Removed
- The "Edit this page" link, from the website and from the application's documentation.

## [3.1.30] — 2026-12-19

### Changed
- **Privacy page rewritten** (`website/articles/privacy.md`): the website is presented for information about
  research and does not use, collect, sell, trade or share visitors' data by itself; statistics of visits come from
  Google Analytics, whose processing is referred to Google's own policies.

## [3.1.29] — 2026-12-19

### Added
- **Privacy and cookies page** (`website/privacy.html`, from `website/articles/privacy.md`), linked in the footer of
  every website and documentation page: no personal data are collected or stored by the website itself; visits are
  counted with Google Analytics under Google's privacy policy; installations of Rohy are not reached by the website.

### Fixed
- The documentation's previous/next links were labelled "true" (`docFooter` took booleans where VitePress expects
  label text); they now read "Previous page" and "Next page".
- The two footer links ran together; they are now spaced.

## [3.1.28] — 2026-12-19

### Added
- **Google Analytics on the website and its documentation**, through saqr.me's own loader (`/assets/analytics.js`,
  property G-J5QY9QMC46), in `website/site-shell.mjs` and the website-mode VitePress head. The loader counts only
  on the live saqr.me address, so the preview and the app's built-in documentation are not counted.

## [3.1.27] — 2026-12-19

### Added
- **Collaboration page** (`website/collaboration.html`, from `website/articles/collaboration.md`): collaboration on
  clinical reasoning research, learning analytics, development of the simulator, teaching and joint funding
  applications is welcomed, with contact addresses for Mohammed Saqr and Sonsoles López-Pernas. The page is in
  the Rohy menu on every website and documentation page and is linked from the overview.

## [3.1.26] — 2026-12-19

### Fixed
- **Pages lost their layout in a browser that had visited the site before.** The new page markup was styled with
  a cached copy of the old `site.css`. The website's stylesheets and script are now addressed with a hash of their
  content (`site.css?v=…`), in the website's own pages (`versioned()` in `website/site-shell.mjs`) and in the
  VitePress documentation's head, so a changed file is fetched anew. `check-links.mjs` ignores the query.

## [3.1.25] — 2026-12-19

### Fixed
- The website and its documentation share one Rohy navigation bar. The
  documentation retains VitePress search, guide navigation, page outlines
  and previous and next links. The application build keeps its default theme.
- The overview, articles, screenshots and reference use one left-aligned
  reading column with inline figures. Captions, guide introductions and
  descriptions of clinical reasoning were revised for teaching and research.
- The website link check now rejects links to files excluded from deployment.

## [3.1.24] — 2026-12-19

### Changed
- **The website's documentation is built by VitePress.** `npm run website:build` runs `vitepress build docs`
  with `ROHY_SITE_BUILD=1`, which builds the same documentation into `website/docs/` with saqr.me's header,
  footer, type and colours (`docs/.vitepress/theme/`): a navigation column, an outline of the page, previous and
  next links, local search and a phone layout. The bar carries the website's pages and a Documentation menu.
  Website mode also publishes the operator manuals (INSTALL, DEPLOY, UPDATING and others) with the operator
  guides' navigation, shows their shell placeholders as text, sends links to files outside the documentation to
  GitHub, gives headings their GitHub ids as well, and gives every page its own description and title. The
  documentation the app serves is built as before; without the variable the config and theme change nothing.
- `website/build-docs.mjs` becomes `website/site-shell.mjs`, the page shell shared by the overview, articles,
  screenshots and help pages; its hand-written documentation renderer is removed. `website/check-links.mjs`
  checks every address in the built site, documentation included. `website/docs/` is build output and is no
  longer tracked.
- **Plain titles and text in the register.** Page headlines become plain titles (Features of Rohy, Modules of
  Rohy, …). What's new is rewritten as a short account of Rohy 3.1 by the users concerned and an outline of the
  versions; the About page's design section is rewritten. Links go to the documentation's licence page and to
  the changelog on GitHub.

## [3.1.23] — 2026-12-19

### Changed
- **README and the documentation home in the scientific register.** The README's opening, "About Rohy", the
  scope table, the electrocardiography, radiology and pathology section, the sensing and analytics section, the
  picture captions and "Author and licence" are rewritten as impersonal descriptive prose; installation steps keep
  their instructions. The credit names Sonsoles López-Pernas as co-developer. Four card descriptions on the
  documentation home lose "you" and "the platform".

## [3.1.22] — 2026-12-19

### Fixed
- **Catalogue wording on the website.** Treatments are described as a catalogue of more than 5,000 FDA-approved
  drugs with intravenous fluids, oxygen therapy and nursing interventions; laboratory tests as standardized, with
  reference ranges matched to the patient's sex. The counts of the seed files alone (185 medications, 201 tests),
  given in 3.1.21, understated the catalogue.

## [3.1.21] — 2026-12-19

### Changed
- **Every page of the website has one layout, saqr.me's article page.** A title block at the left (eyebrow,
  title, lead and the sections of the page as plain links) is followed by one reading column with figures and
  their captions inside it. The centred heroes, card grids, alternating picture rows and pill buttons are gone.
  The documentation's sidebar becomes a "Contents of the documentation" block that folds out at the top of the
  column.
- **All pages are generated from one template.** The overview (`website/home/overview.md`, the approved text of
  the saqr.me Rohy page), the rooms, what's new and about pages are now Markdown in `website/articles/` and
  `website/home/`, rendered through `shell()` in `build-docs.mjs`. `build-home.mjs` keeps its own structured data
  (SoftwareApplication, FAQPage) through a new `ld` argument of `shell()`. `sync-chrome.mjs` and the hand-written
  `home/body.html` are removed; the screenshot lightbox is part of every page's end.

### Fixed
- **Catalogue sizes on the website.** The laboratory has 201 tests in 33 groups (222 entries across
  `lab_database.json` and `lab_cardiac_tests.txt`), not 196 in 32. Radiology has 74 studies. Treatments are
  described with their counts: 185 medications in 204 drug and route combinations, 16 intravenous fluids, 13 forms
  of oxygen therapy and 31 nursing interventions (`server/data/treatment_effects.json`).

## [3.1.20] — 2026-12-18

### Changed
- **The website takes the look of saqr.me and is built to be served inside it, at `/rohy/`.** Every page opens
  with saqr.me's own header, menu and search, followed by a Rohy menu bar, and closes with the Rohy footer and
  saqr.me's footer. Colours, type and the Geist font come from saqr.me's `/assets/tokens.css`, the menus and search
  from its `/assets/site.js`. `website/theme/sync-saqrme.mjs` copies saqr.me's current header, search dialog,
  footer and their style rules into `website/theme/`. The stylesheet is converted from the dark theme to saqr.me's
  light palette, and the default public address is now https://saqr.me/rohy/.

## [3.1.19] — 2026-12-18

### Changed
- **The website holds everything the saqr.me Rohy pages hold.** The About page states the approved credit
  (conceptualized and developed by Mohammed Saqr, co-developed by Sonsoles López-Pernas), the home page links the
  two saqr.me blog posts on Rohy, and the documentation landing page is written in the same register as the rest
  of the site.

## [3.1.18] — 2026-12-18

### Changed
- **The website is one coherent site in a scientific register.** New Features, Modules and Components pages
  (generated from `website/articles/`) describe the simulator by its purpose in teaching and research, with
  scenarios and clinical deterioration given the most space. The home page is generated from `website/home/` and
  its FAQ, and the rooms, screenshots and "What's new" pages are rewritten as prose. Every page carries the same
  navigation (Overview, Features, Modules, Components, Rooms, Screenshots, Docs, Install, About).
- Camera-based sensing is described everywhere as optional, enabled only after consent, started by the learner,
  deletable by the learner, and usable in research only with ethical approval and the participants' permission.
- Working papers (documentation audits and plans, design drafts and agreements, Oyon integration notes) are no
  longer published on the site, and the mock browser bars no longer name a non-public host.
- `ROHY_SITE_URL` sets the site's public address for a build served elsewhere.

## [3.1.17] — 2026-12-18

### Changed
- **The Rohy Additional Permission gains clause (g), lawful and ethical use.** All use of Rohy, especially the
  collection and analysis of camera, gaze, affect and physiological data, requires the consent of the persons
  concerned, the required permissions, respect for ethics and privacy, and compliance with applicable law. The
  plain-language licence page says the same, and the licence contract test pins the new clause.

## [3.1.16] — 2026-12-18

### Changed
- **The public website is ready for search and for GitHub Pages.** Every page has its own title, description,
  canonical address, link-preview image and structured data; a generated `sitemap.xml` lists all 154 pages, and the
  build fails on a missing or duplicated entry. The home page gains a FAQ and links the new quick start.
- The screenshots page explains each section and every picture, with descriptive alt text.
- "What's new" covers the releases since 3.0 beta. The licence text is v1.5 with the Rohy Additional Permission
  everywhere; the provider list no longer names Google Gemini, which Rohy does not support as a language model.
- A `website-pages` workflow publishes `website/` to GitHub Pages.

## [3.1.15] — 2026-12-18

### Changed
- **The help documentation is current again.** About sixty pages were checked against the code and corrected:
  eight interface languages (was six), the patient answers in the case's language, only the Patient room is fixed,
  logins last seven days, retention runs daily in-process, model resolution is agent → session → platform, and
  settings paths, wizard steps and button names match the app. Environment variables the code never reads were
  removed.
- **A plain-words licence page** (`/licence`), also in the in-app Help drawer for administrators. The docs footer said
  "MIT licensed".
- **The docs site can be found by search engines.** It carried `robots: noindex`; it now has a sitemap, canonical
  addresses, descriptions and link previews. The "Edit this page" and GitHub links pointed at a repository that
  does not exist.
- `docs/operator/install.md` follows the new installation guide.

## [3.1.14] — 2026-12-18

### Fixed
- **Every documented install path works again.** The "Docker pull" instructions edited `compose.yml` with `sed` and
  left an invalid file; a standalone `deploy/docker/compose.image.yml` now runs the published image, and a new
  five-minute **Quick start** opens `docs/INSTALL.md` and the README.
- `deploy/local-install.sh` and `deploy/bootstrap.sh` fetch the `../3D` sibling, which the build refuses to run
  without. `local-install.sh` also writes `server/.env` (the server never read the root `.env` it wrote), builds for
  the root path it serves, honours `--host`, and checks the Node version.
- Imaging content installed in Docker now lives in a `rohy-content` volume (`ROHY_STARTER_CONTENT_DIR`) and survives
  an image upgrade.
- The systemd section listed flags `bootstrap.sh` does not have.
- A new install-from-scratch CI job pulls the published image, starts it, signs in and installs content.

## [3.1.13] — 2026-12-17

### Changed
- **Rohy moves to the Carm Research License v1.5** (from v1.4), with a new **Rohy Additional Permission**
  ([`LICENSE-ROHY`](LICENSE-ROHY)) that applies to Rohy only and prevails where the two conflict. For non-commercial
  use, hosting Rohy and adding cases, content or modules is free and needs no notice; changing the core code needs an
  email to saqr@saqr.me before others use the modified version. Commercial use, use inside another product, rebranding
  and distributing modified copies need written permission. Copies obtained earlier keep the terms they came with.
- The About dialog's License tab shows both texts, and the Docker image carries both. The vendored Oyon copy still
  ships its own v1.4 text.

## [3.1.12] — 2026-12-12

### Fixed
- **The original STEMI case no longer tells the patient its diagnosis.** 3.1.10 corrected eight seeded cases and
  missed this one: on an install where the original was edited, it is kept beside v2 as the default case, and its
  instructions still opened "experiencing an acute myocardial infarction (STEMI)". Migration 0078 replaces that
  sentence; an edited prompt is left alone.

## [3.1.11] — 2026-12-11

### Fixed
- **Medication lines in the patient's instructions no longer end in "undefined"** when a medicine has no frequency
  ("Apixaban 5 mg Orale undefined" in the Spanish and Italian cases).
- **A history written as plain text now reaches the patient and the team agents.** Only the structured form was
  printed, so the German, Spanish and Italian patients never received their history.

## [3.1.10] — 2026-12-11

### Fixed
- **Eight of the nine built-in cases told the patient its own diagnosis.** Their instructions opened with it
  ("… with diabetic ketoacidosis (DKA)", "… experiencing a heart attack", and the same in the German, Spanish and
  Italian cases), so a model asked "what do you think is going on?" could simply answer. Each now says who the
  patient is, why they came, and that they do not know the cause, as the STEMI v2 case already did. Nothing else
  in the prompts changed.
- **Three greetings opened with a stage direction** ("\*clutching chest, sweating heavily\*") that the voice read
  aloud: Maria Mercedes, the German anaphylaxis case and the Italian stroke case. They are spoken words only now.
- Migration `0077` makes both corrections on existing installs. It matches the whole shipped text, so a prompt or
  greeting an educator edited is left as it is. Sessions already started keep the prompt they started with.

## [3.1.9] — 2026-12-11

### Fixed
- **A vital changed on the monitor now reaches the patient.** The patient is told its current vitals so it can say
  how it feels, and it was told nothing: the patient record's vitals stayed empty for the whole session, and the
  server never fell back to the monitor's own readings because an empty record still counted as a record.
  - The server reads the monitor's newest reading first and the record for what the monitor has no channel for
    (pain) — one reader, `currentVitals()`, for the patient and for the team agents.
  - A manual change is written once the slider settles, at any size. It used to need a jump of 10 bpm, 5 % SpO₂
    or 10 mmHg before anything was stored, so a deliberate small change was lost.
  - The monitor also updates the record's current vitals when a vital is changed by hand.

## [3.1.8] — 2026-12-04

### Fixed
- **`npm ci` failed on every Linux x64 machine** (GitHub CI, the Docker image build, the prod server's deploy):
  `onnxruntime-node` 1.21.0 (kokoro-js → @huggingface/transformers) downloads a CUDA build at install time, and that
  GitHub release asset now answers 404. Rohy runs onnxruntime on the CPU only, so the CUDA download is skipped: a
  root `.npmrc` (`onnxruntime-node-install-cuda=skip`) for plain `npm ci`, and `ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip`
  in `deploy/docker/Dockerfile`'s builder stage. npm 12 will refuse the unknown `.npmrc` key; the variable is the
  durable form.

## [3.1.7] — 2026-12-04

### Fixed
- **PRV-91: a vital alarm no longer stays on screen after the vital recovered.** Every alarm latched until
  Acknowledge, so an SpO₂ that dipped and came back kept its banner and its sound.
  - A warning clears itself once the vital is back in range (it stays in the alarm history).
  - A critical stays latched until acknowledged, but once the vital recovers its banner reads
    "spo2 recovered: now 100 (was 82)" and its sound stops.
  - A recovered alarm that breaches again, and a warning that worsens to critical, fire again.
  - After a reload, a recovered critical comes back latched and marked recovered; a recovered warning is not
    re-asserted.

### Added
- Notification center `update(key, patch)`: changes an active notification's title, message, data or audio
  pattern in place, with no history row and no subscriber event. A repeat fire of a key now carries its new audio
  pattern and data.

## [3.1.6] — 2026-12-04

### Fixed
- **PRV-91: the patient no longer speaks the model's planning or an imagined learner turn.** gpt-oss-120b at
  reasoning_effort 'low', behind an OpenAI-compatible gateway, sometimes sent several messages in one reply, joined
  with no space ("…I'm also a smoker.We have ready to find out…"); the later ones carried its planning ("The patient
  is asked for consent… As per role, answer briefly.") or a question it imagined the learner asked. On vprohy: 7 of
  312 patient replies since 2026-11-04, all from that model. New `server/lib/replyLeakGuard.js`, run by
  `POST /proxy/llm` on streamed and non-streamed replies of every in-character agent:
  - the reply ends at the first message boundary (sentence end followed directly by a capital, after a lower-case
    letter, so "3.5 cm", "Dr. Smith" and "U.S.A." are untouched);
  - for the patient and a relative, sentences narrating the conversation from outside are dropped up to the next
    line break; if nothing survives, the patient asks to hear the question again, in the case language;
  - the debrief discussant and non-agent utility calls are left alone; a team agent's stored turn
    (`agent_conversations`) is the guarded text;
  - a guarded reply is logged as `agent reply leak guarded`.
- Text from an in-character agent now streams a sentence at a time, as a specialist's already did.
- A clean reply comes back byte for byte, whatever the upstream's chunking.

## [3.1.5] — 2026-11-14

### Changed
- **OyonR re-vendored from Oyon 3.3.3 to 3.5.14** (`npm run oyon:update`, now pinned to 3.5.14 in
  `scripts/update-oyonr.sh`). The vendored validator now checks raw-only envelopes, `raw_streams` and `raw_part`
  itself, so `server/lib/oyonRawValidation.js` is a thin seam over it that refuses to start on an older OyonR, and
  `joinRawParts` is re-exported from `oyon/records` instead of ported.
- **PRV-75 now comes from Oyon.** The windowed POS heart-rate projection Rohy patched into its vendored copy (and
  into the minified bundle) is upstream in Oyon 3.5.14, so the re-vendor keeps it. `tests/server/oyon-pos-window.test.js`
  still pins the algorithm against OyonR's source; its bundle check now verifies a bundle built from that source.
- The capture pill keeps its interface language and keyboard / screen-reader access (Oyon's 3.3.3 release is part of
  3.5.14).

### Added
- **Ready for Oyon 3.5.11 per-sample streams before the OyonR re-vendor.** From Oyon 3.5.11 every window carries
  `raw_streams` (the per-sample series behind its aggregates), and two new payloads travel beside the windows:
  raw-only envelopes (`modality: 'raw'`; rows sent at stop, when a face track ends, or at the recorder's row bound)
  and continuation parts of a window split across POSTs (`raw_part`). Before this, a window whose samples outgrew
  the 20 000-character event bound was refused whole, a raw-only envelope was refused as an unknown modality, and a
  part keyed on its window's span would have been dropped as a duplicate.
  - Migration `0076_oyon_raw_streams.sql`: a new `oyon_raw_streams` table, one row per payload. The emotion record
    or signal window keeps its aggregates where it always did, so no count, distribution or list changes, and a
    raw-only payload never becomes a window. Each payload's identity is its window's own record id, or (raw-only)
    its span plus reason, parent modality, track and part index — not the part's random id, so a retried POST
    collapses onto the stored row.
  - Streams follow the same tenant switches, physiological consent and accepted contract as the window blocks
    (`raw_streams_dropped` in the ingest answer).
  - `GET /addons/oyon/raw-streams?session_id=` (educator+, same read scope) returns a session's windows with their
    parts joined back, and the raw-only envelopes.
  - Erased by the learner's own deletion, the user purge (hard delete) and Oyon retention.
  - The client packs window POSTs to the server's batch limit (`OYON_MAX_BATCH_EVENTS`, 64, one constant in
    `server/shared/oyonRawParts.js`) and to 240 KiB where it can; the emotion-records route alone accepts bodies
    up to 2 MB so one long window with its samples always fits (the general limit stays 256 KB).
  - While OyonR is 3.3.3, `server/lib/oyonRawValidation.js` checks raw-only envelopes and `raw_streams` with Oyon
    3.5.11's rules; `joinRawParts` is a port of Oyon's. Both are marked for removal at the re-vendor.

## [3.1.4] — 2026-11-03

### Fixed
- **A gateway's error page no longer appears in the patient's chat bubble.** When the AI model could not be reached,
  the server answered with a short JSON error (502), Cloudflare replaced it with its own HTML "Bad gateway" page, and
  the streaming chat printed that whole page after "Error:" (production, 2026-11-03, during a ~90-minute outage of the
  server's outbound internet). The stream now reads failures the same way every other request does
  (`apiErrorFromResponse` in `apiClient.js`) and shares one classifier with the non-streaming path: a gateway status
  whose body is not the server's JSON shows the translated "The AI service is unavailable right now" line. The
  server's own JSON errors keep their text, as before.
- **The same page no longer reaches a voice toast.** A failed speech request showed the first 200 characters of the
  HTML; it now reads "Server unavailable (bad gateway) (502)".

## [3.1.3] — 2026-11-02

### Voice engine fixes (Codex review of 3.1.1–3.1.2, and a red CI e2e on 3.1.2)
- **Push-to-talk no longer drops the last words (all surfaces).** 3.1.2 sent what was heard at the moment of the stop
  tap and ignored the final words Chrome delivers after it. A stop now waits for the recogniser's end (at most 1.5 s)
  and sends the longer of the two; never twice. The button shows "thinking" for that moment. **(change)**
- **Voice focus follows which screen is on top.** Layers chat < Bedside room < phone call: the Bedside room no longer
  silences a phone call above it, and a chat that remounts under an open room is silenced from its first render.
- **The patient's own unprompted lines are not sent as the learner's.** A Bedside reaction (or an alarm line) spoken
  while hands-free is listening is treated as echo; the mic reopens when it ends.
- The phone's hands-free mic now opens once voice settings have loaded and nothing is in flight (it stayed idle if the
  call connected first). Space interrupts a hands-free reply like the button does.
- Echo filter: a cut-off echo ("I was wait…", fi "odotan" → "odota") is no longer taken as a stop command; spoken
  numbers and units ("twenty five milligrams" for "25 mg") no longer make the patient interrupt itself; polite and
  plural stop/wait forms in every case language.
- **Debrief caption visible again (CI e2e red on 3.1.2).** The Hands-free row under the debrief mic squeezed the
  discussant's caption to 0 px on a 720 px-high screen; the caption keeps a height floor and the avatar shrinks
  instead, and the switch shares the status row.

## [3.1.2] — 2026-11-02

### One voice engine for every voice surface
- The patient chat, the on-call phone call, the debrief and the Bedside (3D) room now share one voice engine
  (`src/hooks/useVoiceConversation.js`) with two modes, push-to-talk and hands-free, and one shared mic control.
  The Hands-free switch is one preference: on anywhere means on everywhere.
- **Phone call:** a fifth key, Hands-free. The mic opens when the specialist picks up; a pause sends the turn; talking
  over the specialist interrupts them; their own voice is ignored by comparing with what they are saying. The phone
  keys are slightly smaller (56 px) so five fit. **(change)**
- **Debrief:** hands-free turns end on a pause and the mic reopens after the discussant; the discussant is still never
  interrupted. **Bedside room:** hands-free with interruption; still listens in the case language; Space still taps.
- **One microphone at a time, and voice focus.** A screen on top (a phone call from the moment it rings, the Bedside
  room) takes the microphone; the chat underneath stops listening at once and sends nothing it heard. After the call
  or the room, the chat waits for a tap. **(change)**
- No screen starts the speech recogniser directly any more (a test enforces it), so the four copies of the
  listen/send/reopen loop are gone.

## [3.1.1] — 2026-11-02

### Hands-free voice conversation (learner preference, off by default)
- Voice mode on the patient tab gains a **Hands-free** switch. With it on, a pause of about 0.9 s ends the learner's
  turn and sends it, the microphone reopens by itself when the patient finishes, and the learner can interrupt the
  patient by talking (two new words, or a one-word "stop"/"wait" in any of the eight case languages); a tap still
  ends or interrupts a turn. Off, push-to-talk and Space work exactly as before. The switch is saved with the
  learner's preferences on the server.
- Interruption uses the speech recogniser itself while the patient speaks, and ignores the patient's own voice by
  comparing what it hears with the text the patient is saying. There is deliberately no second microphone capture:
  on macOS Chrome an echo-cancelled capture beside the recogniser left it hearing nothing (three live trials).
- In hands-free mode the Oyon voice measure is not started (it opens a second capture); push-to-talk still starts it.
- Fix: a message typed while the patient was still speaking was dropped (a regression in the first hands-free draft,
  never released).

## [3.1.0] — 2026-11-01

Version 3.1: the rc.89–rc.91 security and consent pass (see those sections below) plus the fixes for every open
Prova bug that code can fix, two regressions the nightly monkey walk found on rc.91 and two found by a Codex review.

### Fixes
- **Agent replies are recorded by the server.** Since rc.89 the browser had to echo every agent reply back, and the server
  refused any echo it could not match to a reply it had produced. The debrief discussant was never matched, so the
  tutor's half of every debrief was dropped silently; a stubbed or restarted turn showed a 403. `/proxy/llm` now stores
  the reply the learner actually received, for every case agent (nurse, consultant, on-call phone chat and call,
  laboratorian) and the discussant; the browser no longer posts it. A forged assistant turn is still refused.
- **Pathology room no longer crashes when it is left mid-load.** A viewer could be built into a host React had already
  detached ("Cannot read properties of null (reading 'appendChild')", uncaught). rohy now wraps the OpenSeadragon viewer
  constructor so such a viewer is built inert and destroyed; the upstream Pathoyon fix is still owed.
- **Registering with a course's code works (PRV-68), and teachers can copy a registration link (PRV-67).** A course's
  registration code was only checked as an admin invite, so new students were told it was "not valid". It now creates a
  student in that course (open mode), or queues the request with the course (approval mode; migration 0075). Invite-only
  and closed platforms still refuse it, with a message that says why. The course page has "Copy registration link"; the
  link pre-fills the code, and a signed-in student who opens it joins the course.
- **Students see their course's surveys (PRV-61).** A case placed in a teacher's course also stays in the Basic course,
  and the course lookup took the lowest id, so students were shown the Basic course's lessons and surveys. A teacher's
  course now comes before the default course. Answered surveys show "Completed", anonymous ones included (an answered
  anonymous survey used to show the form again and refuse the submit with 409).
- **Oyon heart-rate estimate follows the POS method (PRV-75).** The POS projection ran once over the whole 12 s buffer;
  it now uses Wang et al. (2017)'s 1.6 s sliding window with per-window normalisation and overlap-add, which keeps the
  estimate stable when lighting changes during the window. The 12 s heart-rate window is unchanged, so the reporting
  delay is too.
- **Educators see their own Oyon practice sessions again.** The rc.89 read scope gave educators only their learners'
  rows; their own rows now follow the same self-view rules as a learner's.
- **The Bedside (3D) room speaks the case's language (PRV-64 follow-up).** Its reaction lines followed the interface
  language and its microphone and default voice read a field cases do not have, so a Finnish case answered in English.
  Alarm lines were already fixed.

### Migrations
- `0075_registration_request_course.sql` — additive: a nullable `cohort_id` on `registration_requests`.

## [3.0.0-rc.91] — 2026-10-26

### Fixes (CI only, no behaviour change)
- `tests/e2e/retention.spec.js` still asserted the old `deleted_user_<id>` pseudonym in a second place; it now expects the
  random rc.89 form.
- `tests/server/sec2-c-limiters.test.js` removed its temporary database directory while `db.js` was still migrating it in
  the background, which surfaced as an unhandled `SQLITE_IOERR` after every test had passed. The teardown now waits for
  `dbReady` first.

## [3.0.0-rc.90] — 2026-10-26

### One camera consent, heart rate and breathing as a learner preference
- The Oyon camera consent now names everything the camera may be used for: facial expression, gaze, and, only if the
  learner switches it on, rough estimates of heart rate and breathing rate. There is no second consent. **(change)**
- A switch under the consent (first-run card, Settings → Oyon, consent-update card) lets the learner turn the heart-rate
  and breathing estimates on; it is off by default, turning the camera consent off resets it, and the browser never runs
  those two estimators unless it is on. Existing camera consenters see the updated card once, and only on tenants where an
  admin has switched heart rate or respiration on. Card title is now "Camera-based learning measures".
- Terms of use **v1.2**: §7 lists the optional estimates in the same sentence as gaze; §8 no longer claims the measures are
  not physiological and calls them rough learning-feedback estimates, never medical measurements. The seven shipped
  translations carry the same two sentences. Nobody is re-prompted while `terms_required` is off.

### Fixes
- Plugin import queue: fairness between tenants is keyed by a claim counter instead of the millisecond clock, so two claims
  in the same millisecond no longer hand the older tenant two turns (rc.89 regression caught by its own test).
- Tests and audit script updated for rc.89 behaviour: random purge pseudonyms (`scripts/audit-retention.sh`,
  `tests/e2e/retention.spec.js`), sealed learner slide references under a base path (`tests/basepath`), translation status
  entries for the new auth strings.

## [3.0.0-rc.89] — 2026-10-26

**Security release (audit #2).** A second read-only audit of rc.88 by nine independent reviewers (authentication,
authorization and tenancy, the LLM and TTS proxies, files and plugins, the client, deployment and CI, the data layer and
privacy, abuse and availability, plus a live probe) found 9 high and about 30 medium issues, and showed that 14 of the
rc.78 fixes were only partial. Every code-level finding is fixed here, each with a regression-lock test
(`tests/server/sec2-*.test.js`, `src/**/*.sec2.test.*`). The audit report stays out of the repository. Behaviour
changes operators and educators will notice are marked **(change)**.

### Authentication and sessions
- A locked account answers every password with the same generic 401; a wrong password during a lock no longer extends
  it. Unlock by setting the status to active, resetting the password, or `node scripts/unlock-user.js`. **(change)**
- The CSRF token is bound to the session (HMAC over the session hash); a stale token gets `csrf_stale` plus a fresh
  cookie and the client retries once. Body `_csrf` is ignored for form-encoded, multipart and text bodies.
- Login, register and refresh return the JWT in the body only to bearer clients (`X-Rohy-Auth: bearer`, a bearer
  refresh, or a non-browser caller). Browsers use the cookie. **(change)**
- First-admin bootstrap is an atomic conditional insert (one winner, others get `bootstrap_claimed`); optional
  `ROHY_SETUP_TOKEN` gates it. Suspending, deactivating or moving a user revokes or re-tags their sessions; password
  changes revoke by user id across tenants. `PUT /user/password` has a per-user attempt limit; failed logins take at
  least 250 ms. Usernames are compared case-insensitively on every admin path; e-mails are normalised.
- Invites die when their creator is deleted, deactivated, moved or demoted below the invite's role. Approval-mode
  registration always answers 202. Invite/join/key query values and any JWT are redacted from request logs.

### Authorization and tenant isolation
- Writes to install-wide data (master catalogues, platform-scope catalogue rows and promotion, platform treatment
  effects, `/labs/*`, model pricing, install-level settings reads) require a platform admin (tenant 1). A tenant
  admin's new treatment defaults to tenant scope. `DELETE /master/medications/all` is reachable again. **(change)**
- `tenant_id` is stamped on `session_notes`, `patient_record_*`, `active_treatments`, `clinical_notes`, `llm_usage`
  and `tts_usage`; migrations 0072 and 0074 backfill existing rows from the owning session or user. Audit rows take
  the tenant from the request instead of defaulting to 1; agent-template audit rows store a prompt hash, not the prompt.
- Case labs (`POST`/`PUT /cases/:id/labs` and their readers) are tenant-checked. Questionnaire, emotion-log and
  settings-log writes validate the session and take the case from it. Learner analytics (seven routes and the
  complete-session export) carry the case code, never the authoring title or description. `GET /cases/:id/agents`
  honours case visibility.
- Cohort staff roles require educator rank (`resolveManageableCohort`, `POST /cohorts/:id/teachers`), closing the
  staff lesson view (MCQ keys, unpublished lessons) to student-rank co-teachers. A co-teacher cannot delete the
  owner's course; `POST /scenarios` needs educator. **(change)**
- `/interactions` and the patient record are owner-only and close two minutes after the session ends; staff can no
  longer order, administer or discontinue inside a learner's session. **(change)**
- Oyon affect data read from analytics (moments, chat-log turns, case insights, feeds, CSV, system log) goes through one
  read-scope helper: role, per-role view switches, per-row `*_can_view`, and educators see only learners in courses they
  own or co-teach. **(change)**

### LLM and TTS proxies
- The outbound-URL guard classifies addresses by bytes (`net.BlockList`): IPv4-mapped/compatible IPv6, NAT64, 6to4,
  Teredo, site-local, 198.18/15 and 192.0.0/24 are refused; hostnames are checked again at connect time
  (`secureFetch`), redirects are never followed. Link-local and metadata stay blocked even with
  `ROHY_ALLOW_PRIVATE_LLM_HOSTS=1`.
- `/proxy/llm`: per-user rate limit (60/min) and in-flight cap (3), both env-tunable; a 6-minute streaming backstop;
  budgets reserve estimated input and output atomically and settle afterwards; new per-tenant daily caps; streams
  request `include_usage` and fall back to a character estimate so no reply is metered as zero. **(change)**
- `/tts`: per-user rate limit, bounded synthesis queue (`tts_busy`), 120 s deadline, atomic character reservation.
- Non-streamed replies are rebuilt as `{choices, usage, model}`; `<think>` blocks and reasoning fields are stripped;
  upstream bodies are capped; learners get a generic upstream error. Changing a template's provider or endpoint clears
  its stored key unless a new key is supplied. Agent temperature and max-tokens are clamped.
- A learner can store an `assistant` turn only when the proxy produced it (`reply_not_attested`); the specialist
  "after effort" gate counts only turns the agent was asked. The LLM-test fingerprint is HMAC-keyed and never sent to
  clients. The general limiter is keyed by signed-in user (600/min), anonymous traffic per IP (1200/min). Plugin
  slot/settings routes and the report relay are rate-limited. Large JSON parsers run behind a signed token.
- Kokoro model files are verified by SHA-256 before loading (`KOKORO_INTEGRITY` disables local Kokoro on mismatch;
  `ROHY_KOKORO_MODEL_SHA256` overrides deliberately).

### Privacy and data
- Heart-rate and respiration estimation default **off**; migration 0073 turns them off on tenants where nobody ever
  saved the signal settings. Ingest stores physiological blocks only when the tenant switch is on and the person holds
  the separate `oyon_consent_physio` consent. Every per-modality switch is enforced at ingest; the course sensing gate
  derives the course from the session; a consent grant needs the stored account consent and withdrawal is honoured.
  **(change)** Terms wording for the new consent is pending the owner's approval.
- Deleting a user no longer breaks the audit hash chain. Audit rows now hash username, status, error message and
  session id too (`hash_version` 2; older rows still verify). New audit rows store e-mails as an HMAC digest and IPs
  truncated to /24 or /48; terms-acceptance IPs are truncated; unknown login names are stored as a digest.
- The GDPR purge covers both Oyon signal tables, registration requests and invite uses, terms acceptances (IP and UA
  dropped), cohort membership, lesson progress, survey responses and usage budgets; client logs and rejected events are
  actually anonymised; the pseudonym is random and the purge audit row carries it, not the real name. Dry-run plan and
  purge come from one step list.
- A daily retention sweep applies Oyon `retention_days` to all three Oyon tables; opt-in retention for login logs,
  expired sessions, terms acceptances and registration rows via `ROHY_RETENTION_*`.
- Learning-event ingest writes one audit row per batch, refuses a batch with more than one forged event or more than five
  sessions, counts events against a per-user budget, and always stores session-less events under the caller. The audit
  queue is capped. Client timestamps may be at most 10 minutes old and never before the session start.
- Surveys: one response per person (unique `dedupe_key`, migration 0073; anonymous surveys keyed by digest, hour-level
  timestamps); submits run in an isolated transaction. Legacy questionnaire responses: one per session or case.
  Pathology reads are verified server-side against the slides actually served.
- `scripts/migrate.js` takes a 0600 pre-migration backup. Backups are written under `umask 077` and the env file goes to
  a separate `ROHY_BACKUP_ENV_DIR`.

### Files, plugins, client
- Learners receive sealed, opaque PACS/pathology references (`pluginOpaqueRefs`) in the catalogue and in their case
  document; the proxy unseals them. Catalogue descriptions and bundle paths no longer reach learners. **(change)**
- `/uploads/*` requires sign-in; the lesson-file guard normalises paths and refuses dot segments; stale `frontend/uploads`
  copies are never served and the build no longer snapshots `public/uploads`. Upload names use `randomUUID`.
- The pathology library is tenant-checked and refuses `source/` originals and staging directories; `.webp` is served
  as `image/webp`; symlinks cannot escape the content root. Import jobs are deduplicated and capped per tenant.
- The server-side lesson sanitiser parses tags like the HTML spec, iterates to a fixpoint, drops `script`, `base`,
  `meta` and SVG animation elements; the client DOMPurify config drops `id` and allowlists classes. The lesson video
  iframe is sandboxed and limited to YouTube/Vimeo; CSP gains `frame-src 'self'`.
- Body silhouettes and bodymap regions are platform-admin writes and audited. `remote:` plugin references reject dot
  segments. The vendored 3D Bedside room (v1.0.0-beta.3) escapes every host-supplied string. `public/case.html` and
  `public/dashboard/oyon.html` are removed.
- All client CSV exports use one formula-safe cell escaper. A previous person's Oyon consent flag is cleared on a shared
  browser, and signing in as a different user purges the previous user's parked browser state.

### Deployment, CI, supply chain
- `.dockerignore` excludes databases, backups, logs, env files, audit material and e2e tokens at any depth (contract
  test). Production refuses placeholder or low-entropy `JWT_SECRET` values; `preflight.sh` applies the same rule.
- The air-gap bundle is built from `git archive`. The release workflow validates the tag, passes it via `env:`, requires
  the version to match and moves `:latest` only for commits on `main`. CI pins the dynajs clone and runs `vendor:check`.
- Production binds `127.0.0.1` unless `ROHY_BIND` is set (Docker sets `0.0.0.0`). Dev CORS origins are dev-only;
  `ROHY_EXTRA_ORIGINS` adds operator origins. HSTS (one day) behind a trusted TLS proxy. Boot warnings for disabled
  limiters and `ROHY_TRUST_PROXY=true`. `/api/ready` and `/health/plugins` give anonymous callers verdicts only.
  **(change)**
- Unit tests default `ROHY_DB` to a temp file so an in-process import can never migrate a developer's database.

### Deferred (documented, not fixed here)
- `PRAGMA foreign_keys` stays off (boot warning only); `__Host-` cookie prefix; absolute session lifetime; patient and
  debrief history still client-supplied; `sqlite3` 5→6 major bump (npm audit); existing heart-rate rows are kept.

## [3.0.0-rc.88] — 2026-10-25

- **e2e:** the tablet-layout "examination room fits" test measures the body-map Examination room on a copy of the case
  that chose it. The seeded case examines at the 3D Bedside since rc.87, and the WebGL scene stalls screenshots under
  CI's software renderer. No product change.

## [3.0.0-rc.87] — 2026-10-25

- **One examination room per case.** A case offers either the 2D Physical examination room (default) or the 3D
  Bedside, never both. The case wizard's Rooms step replaces the two switches with one "Examination room" choice:
  Physical examination, 3D Bedside (when installed) or None. A case that had switched the Bedside on now offers the
  Bedside alone (no migration), and the server refuses the other room. New `examinationRoomOf()` /
  `withExaminationRoom()` in `server/shared/caseRooms.js`.
- **About and licence in Settings.** The Settings & Administration header has an About button: the running version,
  the copyright, the licence name (read from `LICENSE`) and a contact link, with tabs for the full Carm Research
  License and the third-party notices. New `GET /api/help/license`. The terms renderer also shows `#`/`###` headings,
  tables, code blocks, rules, inline code and safe http(s)/mailto links — still text only, never HTML.

## [3.0.0-rc.86] — 2026-10-25

- **Optional learning measures (Oyon) are switched on per course, by the teacher.** A learner is measured only when
  the platform has Oyon enabled, they are an active member of a current course that enables it, and they opted in
  themselves. Staff keep the platform switch alone. The server enforces it: emotion records, signal events and consent
  grants from a learner without such a course get `403 sensing_not_enabled_for_course` and nothing is written;
  consent withdrawal and self-service deletion are always allowed. `/addons/oyon/config` adds
  `course_sensing_required` / `course_sensing_enabled`, and Settings → Oyon tells a learner when none of their courses
  enables it.
- **A course can carry an optional agreement** (licence, research information, course rules) in Markdown, with a
  preview, shown to learners under "My classes". Rohy shows it and records no acceptance; the course form states that
  obtaining agreements is the teacher's responsibility and may happen outside Rohy, including on paper.
- Course settings are validated (`oyon_sensing_enabled` boolean; agreement title ≤ 200 chars, body ≤ 64 KB);
  `GET /cohorts/mine` no longer returns the raw settings blob.
- e2e: the Oyon specs turn capture on and enrol their learners in an Oyon-enabled course, and the terms spec follows
  the 1.1 text — the CI failures of rc.85. New interface strings are machine-translated (unreviewed).

## [3.0.0-rc.85] — 2026-10-25

- **New terms of use (agreement version 1.1).** The default agreement is rewritten as terms of use: Rohy is an
  educational simulation designed for practice; permitted use (not a medical device, diagnostic or decision-support
  tool, not an assessment instrument); the constraints of hardware, software and simulation and ongoing development;
  the limitations of AI-generated and simulated clinical content; the optional learning measures (Oyon) named plainly
  — webcam, microphone, keyboard, on-screen interaction — with their hardware and algorithmic limitations; opt-out and
  self-service deletion; uses beyond these Terms need a separate agreement; demonstration material without personal
  data; limitation of liability. Written in the third person throughout. The seven shipped translations are
  regenerated for 1.1 (machine translation, no legal review). Where acceptance is required, everyone is asked to
  accept 1.1 at their next sign-in.
- **Learners can delete their own Oyon data.** Settings → Oyon shows how many Oyon records are stored for the account
  and deletes all of them (emotion windows, typing and voice signal windows, voice events) after a second explicit
  click. Own tenant and own rows only; consent records are kept; works even when the student view is switched off;
  audited with counts only. `GET` / `DELETE /api/addons/oyon/student/me/data` (DELETE needs `{ "confirm": true }`).
- **A fresh install starts with Oyon capture off.** The tenant capture switch used to default to on, so a new install
  measured any learner who consented before an administrator had chosen to run Oyon. It now starts off until an admin
  turns it on in Settings → Oyon; existing installs keep their setting. The consent option's help text no longer
  claims "Default: on".

## [3.0.0-rc.84] — 2026-10-25

- **Test suite:** the body-map audit test polls for the audit row the server appends after answering (the same
  fire-and-forget race the upload test already waited for); it failed on a slow CI runner.

## [3.0.0-rc.83] — 2026-10-25

- **Docs:** API reference regenerated after rc.82 (the voice-settings handler moved, and the reference records source
  line anchors); no behaviour change.

## [3.0.0-rc.82] — 2026-10-25

- **Saving a remote Kokoro key now verifies it.** A key the host refused (production 2026-10-25: HTTP 403 "model not
  available for this API key") was "saved successfully", every reply then fell back to local CPU synthesis on the
  server, and nothing on the Voice card said so. Saving the URL or key now runs one real synthesis against the host,
  like the cloud TTS keys: the settings are still saved, but the response carries a warning the Voice tab shows as an
  error, and the card remembers the failure (`last request failed`). Every remote test — on save or from the Test
  button — is now logged with its outcome, so "the test passed" can be checked afterwards.

## [3.0.0-rc.81] — 2026-10-25

- **Voice mode: a burst of sentences no longer 500s on the usage budget.** Since rc.70 the client synthesises sentences
  concurrently, so two `recordUsage()` writes could overlap. Both ran a transaction on the ONE shared sqlite
  connection, whose serialisation does not span awaits, and the second `BEGIN IMMEDIATE` failed with "cannot start a
  transaction within a transaction" — the `/api/tts` request answered 500 (seen in production right after the rc.80
  deploy; never in the week before). Budget writes now run one at a time per process, each on its own connection
  (`isolatedTransaction`), so concurrent sentences wait instead of colliding and no increment is lost. Regression lock:
  `tests/server/usage-budget-concurrent.test.js` (reproduces the exact error against the old code).
- **Test suite:** the legacy-timestamp contract test derived the UTC offset from *today*, so it failed on a DST
  switch day for any runner outside UTC; it now uses the offset of the date it parses.

## [3.0.0-rc.80] — 2026-10-24

- **A user purge no longer edits the audit chain.** Purging a learner used to set `system_audit_log.user_id = NULL` in
  place; every row's hash covers that column, so the chain reported tampering after any purge — which the new chain
  verification in `scripts/audit-retention.sh` caught on CI. Audit rows are now retained unchanged (the purged user
  row is gone, so the id alone identifies no one) and the `purge_user` entry records the erasure in the chain itself.
  `system_audit_log` is also out of the age-based retention list for the same reason. The upload-audit test polls for
  the row the server appends after answering.

## [3.0.0-rc.79] — 2026-10-24

- **CI follow-up to the security release.** A platform admin may again move another admin between tenants (placing a
  new tenant's first admin is the job; `tests/e2e/tenant.spec.js` does exactly that) — only moving your own account
  is refused (`403 self_move`). `scripts/audit-redaction.sh` creates its keyed test session as an admin, since a
  student's `llm_settings.apiKey` is now dropped on write, and checks that drop separately. Two auth tests poll for
  the `login_logs` row the server writes after it has answered.

## [3.0.0-rc.78] — 2026-10-24

**Security release.** A full read-only audit of the repository (authentication, authorization and tenant isolation,
the LLM and TTS proxies, file handling, SQL construction, the client, plugins, deployment and CI) found 4 critical or
high server-side issues and about 40 medium and low ones. Every code-level finding is fixed here, each with a
regression-lock test. The audit report itself is kept out of the repository. Behaviour changes operators and
educators will notice are marked **(change)**.

- **Authorization and tenant isolation**
  - The system-log table viewer (`GET /system-log/table/:name`) showed any table raw. `platform_settings` has no
    tenant column, so any tenant's admin could read the LLM, Google TTS, OpenAI TTS and remote Kokoro API keys in
    clear, plus `users.password_hash` and `active_sessions.token_hash`. It now serves only an allowlist of tenant-
    scoped log tables, through the same redaction every other route uses.
  - **(change)** Creating tenants and moving a user between tenants is limited to a *platform admin* (an admin of the
    default tenant); an admin can no longer move a peer or superior. Every write to the install-wide
    `platform_settings` (LLM, voice, registration, terms, case packages, language, monitor, chat, affect, avatars,
    rate limits, user fields, cohort enforcement) is platform-admin only too (`403 platform_admin_required`).
  - Complete-session export, questionnaire responses and emotion logs are tenant- and owner-scoped (an educator could
    export any tenant's transcript and student e-mail; a reviewer could list every tenant's questionnaire answers).
  - Orders accept only investigations that belong to the session's own case and tenant; lab-result edits and
    treatment lookups are bound to the session's case; private scenarios are readable only by their author;
    catalogue "promote" is tenant-bound; deleted sessions are hidden from every session route.
  - **(change)** Master catalogue writes (medications, lab tests, diagnoses, the lab database file) need an admin, not
    an educator. The public master lists cap a page at 200 rows and treat `%` and `_` in a search literally.
  - `/llm/usage/all`, `/tts/voice-usage` and `/admin/export-records` show only the caller's tenant.
  - The route-auth test now scans every route module, so an unauthenticated route can no longer land unnoticed.
- **LLM and TTS proxies**
  - A custom agent endpoint (`llm_provider: custom`) was sent the **platform** API key when the template had none of
    its own, so an educator could collect it at a host they control. The platform key now travels only to the
    platform URL.
  - **(change)** Students can no longer set a custom `baseUrl`, `apiKey` or `provider` on a session or in their
    preferences (they could receive the hidden persona prompt, including answer material, at their own server, and
    make rohy call internal hosts). Educator-set URLs, agent `llm_endpoint`s and the admin probes are validated by
    `server/lib/outboundUrl.js`: http(s) only, no credentials, no loopback/link-local/private host, redirects not
    followed. Set `ROHY_ALLOW_PRIVATE_LLM_HOSTS=1` for an on-premises model server on the LAN.
  - Session-supplied model, `maxOutputTokens` and temperature are bounded (catalogue model, platform token cap,
    0–2); client messages must be `user`/`assistant` text only (≤ 200 messages, ≤ 200,000 characters);
    `rate_limit_requests_per_user_hourly` is now enforced (`429 hourly_limit`); the budget pre-flight reserves at
    least 256 tokens.
  - The Google TTS key moves from the URL to the `X-Goog-Api-Key` header and timeout errors drop query strings, so a
    timeout no longer logs the key. Piper input goes to a private temp directory.
  - Removed the broken `POST /agents/templates/:id/test-llm` route (it read a table no migration creates) and its
    editor button; `avatar_url` and imported template fields are validated.
- **Authentication**
  - **(change)** A JWT with no `active_sessions` row is refused (`401 session_unknown`); the "legacy token"
    fall-through meant a forged or pre-rotation token could never be revoked. Every signed-in user re-authenticates
    once after this deploy.
  - Login no longer reveals whether an account exists, is disabled or is locked: unknown users cost a bcrypt compare
    too, and 403/423 come only after a correct password. An expired lockout resets the failure counter (one wrong
    password used to re-lock an account for another 15 minutes, indefinitely).
  - **(change)** The terms of use are enforced by the server (`451 terms_required` on every non-exempt route while
    acceptance is pending); the client gate re-probes when it sees one.
  - Cookies are `Secure` whenever `FRONTEND_URL` is https; registration trims and validates username and e-mail;
    approved and rejected registration requests no longer keep the applicant's password hash.
  - **(change)** In production a `JWT_SECRET` under 32 characters and `ALLOW_DEFAULT_USERS=1` are fatal. The first
    admin is provisioned with `ROHY_ADMIN_USERNAME`/`ROHY_ADMIN_PASSWORD`; the installers generate the password.
- **Server and deployment**
  - **(change)** Docker trusts the Caddy container (`ROHY_TRUST_PROXY=uniquelocal`): with `loopback`, Express ignored
    `X-Forwarded-For`, so every user shared one login rate-limit bucket and the audit log recorded Caddy's address.
    Production warns when the value is unset or `loopback`.
  - In production every 5xx answers `Internal server error` plus a request id instead of the raw message
    (236 handlers echoed `err.message`); multer errors answer 413/415. `X-Powered-By` is gone.
  - Only `OyonR/standalone` is served under `/oyon` (the whole tree, including internal notes, was public).
    Production fails fast on a busy port instead of binding the next one; an uncaught exception drains and exits.
    New `ROHY_BIND`.
  - The old retention sweep deleted audit-chain rows and inserted an unhashed one, which made the tamper-evidence
    chain report "broken"; it now delegates to the chain-safe sweeper, `audit-retention.sh` verifies the chain, and
    example systemd units run a daily verification. Pre-migration `.bak` snapshots are pruned to the newest five.
  - Invite tokens are redacted from the request log; `/health/plugins` caches origin probes for 30 s; `/ready` and
    `/health/plugins` are limited to 30 requests a minute per IP.
  - `dynajs` is pinned to a commit with a version check and the image is built with `npm ci`; the JWT secret gets
    its own Docker volume; compose drops all capabilities; the systemd unit no longer lets the service write its own
    code; third-party GitHub Actions are pinned to commit SHAs; `googlekey.text` and the Prova notes are excluded
    from the Docker build context.
- **Uploads, imports, lessons, plugins, client**
  - **(change)** `POST /api/upload` is educator-only, 25 MB, byte-checked against the declared image type and
    audited (any signed-in role could fill the uploads volume at 100 MB a request). Body-map regions are admin-only
    and validated.
  - The lesson HTML scrub reads attributes tag by tag and catches `/`-separated handlers, `srcdoc`, `formaction` and
    entity-encoded `javascript:` URLs; lesson file, link and embed URLs are allow-listed; embeds lose
    `allow-same-origin`.
  - Learners no longer receive lesson MCQ answer keys in the page; answers are checked by
    `POST /courses/lectures/:id/mcq/check`.
  - A pathology slide import is per tenant (the same URL in another tenant renamed and re-tiled the first tenant's
    slide); a session keeps at most 32 plugin documents per plugin; every plugin route requires sign-in.
  - **(change)** Oyon affect capture is persisted only after an explicit consent; no stored choice means local-only.
  - Logout clears the case-edit draft and debrief transcripts from localStorage.
  - Dependencies: `dompurify` 3.4.17, `multer` 2.5.0, `express` 5.3.0, `body-parser` 2.4.0 (all had open advisories).

## [3.0.0-rc.77] — 2026-10-24

- **`npm run lint` ignores the local `tmp/` folder.** It is gitignored scratch space (Prova verification runs keep
  whole copies of the repo there), and linting it reported ~1,100 errors that CI never sees, hiding the real result.

## [3.0.0-rc.76] — 2026-10-24

- **The on-call specialists talk like colleagues, not tutors.** The cardiologist answered a learner's "Hello" with
  "What have you looked at so far on the ECG, and how did you start your interpretation?" — five layers told it to.
  All four specialists (pathologist, cardiologist, radiologist, laboratory specialist) now answer the question asked,
  report or confirm the findings in their brief when asked, ask at most one question and only when they need the
  answer, and teach only on request. They still never name the diagnosis: the conclusion stays the learner's.
  - Seeded prompts and `dos`/`donts` rewritten (`server/db.js`).
  - The default disclosure is now `on_request` instead of `after_effort` (3 learner turns + a visit to the
    specialty's room before any finding). An educator can still pick the gate per case.
  - The server brief no longer says "teach them how to look" / "ask what THEY found", and the line that replaces a
    reply naming the diagnosis is now "That conclusion is yours to draw. I can only tell you what the findings
    show." (all eight languages).
  - Migration **0071** brings existing installs along, but only where a template still holds exactly what was
    seeded (prompt, dos/donts, default disclosure — each matched separately), so an educator's edits are kept.
    Per-case overrides are never touched. A test pins that an upgraded install ends up identical to a fresh one.

## [3.0.0-rc.75] — 2026-10-24

- **Thinking is off by default, and gpt-oss thinks as little as it can.** For a custom OpenAI-compatible server the
  "Turn the model's thinking off" box now starts ticked: an unset `llm_thinking` means off, and only an admin who
  unticks it (`'on'`) lets the model think. The API values are now `'off' | 'on'` (rc.74's `'default'` is gone; rc.74
  was never deployed). With thinking off the request also carries `reasoning_effort: "low"`, because each model family
  reads only one switch: Qwen3 reads `chat_template_kwargs.enable_thinking` (no thinking at all), gpt-oss reads
  `reasoning_effort` and cannot stop thinking entirely. Measured on api.dynasite.org: gpt-oss-120b first text
  ~680 ms → ~260 ms with `low`, reasoning ~80% shorter; qwen3.8-27b ~2.5 s → ~0.15 s. `reasoning_effort: "none"` is
  rejected by gpt-oss with a 400 and is never sent (locked by a test). One helper, `thinkingIsOff()` in
  `server/shared/llmCatalogue.js`, decides it for the proxy, Test Connection and the settings API. Help text in all
  eight languages.

## [3.0.0-rc.74] — 2026-10-24

- **"Turn the model's thinking off"** (Settings → LLM, shown for a custom OpenAI-compatible server). A reasoning
  model (e.g. Qwen3 behind a vLLM/SGLang gateway) thinks before it answers; rohy never shows or speaks that
  thinking (only the answer text is read), but the patient's first word waits for it. With the setting on, every
  patient/agent request — and Test Connection — carries `chat_template_kwargs: {"enable_thinking": false}`.
  Measured on `qwen3.8-27b` at api.dynasite.org: first answer text at 0.24 s instead of 2.4 s. Off by default
  (`llm_thinking` empty = the model decides), so no install changes behaviour until an admin ticks it. Sent only to
  providers with a known switch (`THINKING_OFF_PARAMS` in `server/shared/llmCatalogue.js`: custom only) — an
  OpenAI-style API rejects unknown parameters. Label and help text in all eight languages.

## [3.0.0-rc.73] — 2026-10-24

- **A custom OpenAI-compatible LLM server can take an API key.** The "Custom OpenAI-Compatible API" provider was
  keyless by definition, so Settings → LLM (and the setup wizard) hid the key field and a hosted gateway that needs
  one (e.g. a GPU host behind a proxy) could not be configured: every request was refused. The key is now offered
  there and never required (`optionalKey` in `server/shared/llmCatalogue.js`); LM Studio and Ollama stay keyless.
- **Model detection uses the saved key.** The settings form holds a `[redacted]` placeholder for a saved key and
  sent it back to `POST /platform-settings/llm/models/detect`, which used it verbatim as the bearer token — so
  detecting models on any key-protected server always failed once a key was saved. The placeholder now means "use
  the saved key".

## [3.0.0-rc.72] — 2026-10-24

- **The remote Kokoro host can be set in Settings → Voice** (the Kokoro card), next to the cloud keys: an
  OpenAI-compatible base URL, an API key (masked, never sent back to the browser, redacted in the audit chain and
  the settings list), where it stands now (host, where it came from, last failure in plain words such as "the key
  was refused (HTTP 401)", or paused after failures), and a **Test remote host** button. Saving applies at once,
  with no restart, and a changed URL or key resets the circuit breaker so the fix is tried on the next reply.
- **Settings override the env file**, as for the Google and OpenAI keys, with one rule on top: the
  `ROHY_KOKORO_API_KEY` from the env file is sent only to `ROHY_KOKORO_URL`, never to a URL entered in Settings
  (otherwise an admin could point the URL at their own host and receive the operator's key). A key saved in
  Settings goes to whichever URL is in use; the card names that host.
- **The test checks the SAVED values, with no local fallback** (`POST /api/platform-settings/voice/kokoro-remote/test`,
  admin only): a refused key is reported, not covered by the local voice. The reply names the HTTP status and
  failure kind, never the remote host's response body. The button waits until edits are saved.
- The remote fields are in the voice settings GET for admins only; learners' GET is unchanged. A URL must be http(s)
  without credentials, query or fragment (≤ 512 chars); one validator serves both the save and the synthesis path.

## [3.0.0-rc.71] — 2026-10-24

- **The patient starts speaking sooner.** The first spoken chunk of a reply may now end at a clause break
  (`,` `;` `:` or an em dash, followed by a space) once it holds 6 words, instead of waiting for the whole first
  sentence; every later chunk still waits for a full sentence, and "1,000", decimals and abbreviations never split.
  `createSpeechChunker()` in `src/utils/sentenceSplit.js` (switch: `EARLY_FIRST_CHUNK`, threshold:
  `FIRST_CHUNK_MIN_WORDS`), used by the patient chat and the debrief room.
- **Sentences are fetched in parallel.** `voiceService` used to request sentence N+1 only after sentence N had
  fully downloaded, which could leave gaps between sentences. Each sentence's `/tts` request now starts when it is
  enqueued (at most 3 open per session) and its audio is buffered until its turn; playback order, the
  one-failed-sentence-is-skipped behaviour and cancel are unchanged.
- **Debrief room: every sentence in a chunk is spoken on time.** Its inline splitter took one sentence per LLM
  delta, so a delta carrying two finished sentences held the second back until the next token arrived.

## [3.0.0-rc.70] — 2026-10-24

- **Kokoro can synthesize on a remote GPU host** (opt-in, `ROHY_KOKORO_URL` + `ROHY_KOKORO_API_KEY`, optional
  `ROHY_KOKORO_TIMEOUT_MS`, default 8000). Same model and voices, sent to an OpenAI-compatible
  `POST <url>/audio/speech` with `response_format: pcm` (int16 mono 24 kHz, the format a local chunk already has),
  one request per sentence with the next sentence requested ahead. Measured from a dev Mac against
  `api.dynasite.org`: first audio of a 3-sentence reply at ~0.14 s warm (~0.35 s on a cold connection), the whole
  reply (7.1 s of speech) by ~0.3 s; local CPU synthesis is ~1.3 s per sentence plus a reload after every idle
  unload. Unset URL = today's local behaviour.
- **The local model is only the fallback in remote mode.** It is not warmed at boot (saves ~400–600 MB on the
  3.7 GB box) and loads the first time a remote request fails. Any remote failure (network, timeout, HTTP error,
  malformed audio) speaks that request — or the rest of a stream from the failing sentence — locally. After 3
  failures in a row the remote host is skipped for 60 s; then one trial request goes out while everyone else stays
  local.
- **Voices are validated before any request**, from the voice map bundled in kokoro-js (the 28 voices the local
  engine can play), so remote mode never loads the model to check a voice and an unknown voice is the same
  `UNKNOWN_VOICE` in both modes. The parser moved to `server/services/kokoroVoices.js`, shared with
  `ttsProviders.js`. With a remote host configured, a local model that failed to load no longer marks Kokoro as
  incapable.
- `validateEnv`: a malformed `ROHY_KOKORO_URL` or `ROHY_KOKORO_TIMEOUT_MS` is fatal at boot; a URL without a key,
  a key without a URL, or plain http to a non-local host in production is a warning.

## [3.0.0-rc.69] — 2026-10-14

- **Two timing-dependent tests made deterministic** (rc.68's CI failed on both; no application change):
  - `tests/e2e/gate-screen.spec.js` (SESSION.END.01): returning to the patient room remounts the monitor, which
    shows 0:00 until it has re-read the session's start; the test read the clock in that moment. It now takes the
    reading once it has settled, then checks it no longer moves.
  - `tests/server/course-gate-slide-reads.test.js`: a slide read is recorded just after the descriptor is served;
    the test now waits for the row instead of reading the table once.

## [3.0.0-rc.68] — 2026-10-14

- **A Prova catalogue to re-test the FI-0010 review fixes** (`prova/fi-0010-fixes-cases.yaml`, imported as
  "FI-0010 review fixes (rc.62–rc.67)"): 26 manual cases in five features — course pages and surveys, the on-call
  pathologist and team agents, ending a case / late pre-test / stale tab, the pathology room, and the case package
  import. All `extended`, so they do not hold up the release gate. No application change.

## [3.0.0-rc.67] — 2026-10-14

- **A failed team-agent reply is not the agent talking.** In the main chat, a nurse's or other team agent's
  failed request became "Error: Could not communicate with Nancy. LLM API Error (500): …", shown — and in voice
  mode spoken — as the agent's own reply (the phone was fixed in rc.63). The chat now shows its localized error
  line, marked as an error and left out of the agent's history. The team log it fetched after every reply, and
  never used, is no longer fetched.

## [3.0.0-rc.66] — 2026-10-14

Case package import (the 3 GB FI-0010 package sat at "Checking media…" for up to an hour with no sign of life):

- **Progress you can read.** Each phase reports files and bytes done of the total and the elapsed time
  ("12 340 / 71 200 files · 512 MiB of 2,8 GiB · 3:07").
- **Faster.** One read per file, bounded parallel hashing and copying, folders created once, a staged file moved
  instead of copied. On a synthetic 20 000-tile slide: import 35 s → 4 s, export 181 s → 11 s.
- **Cancel cancels.** "Cancel import" stops the job and rolls back everything it placed; once the import has
  committed, cancel is refused and the dialog says it finished. "Close" now says the import continues, and a
  running or finished import can be found again from the case list, so nobody retries blindly into a duplicate
  course. New routes `GET /case-packages/jobs` and `POST /case-packages/jobs/:id/cancel`.
- **Housekeeping files no longer defeat slide reuse.** `.DS_Store`, `Thumbs.db`, `._*`, `__MACOSX` and the like
  are ignored everywhere, so re-importing the same package reuses its slides instead of copying them again.
- **What to do next.** The result lists the case's visibility (with "Show to learners"), the course's members and
  its lessons/locks, with links. A re-import's course is named after its new case code, not the old one's.
- The import dialog keeps keyboard focus inside it, closes with Escape and returns focus; sizes use the interface
  language's decimal mark (KiB/MiB/GiB).

## [3.0.0-rc.65] — 2026-10-14

Pathology room (pathoyon 0.3.0 @ 88c4d47, re-vendored) and the host around it:

- **"How this slide was read" feedback works, scored on the server.** The learner never had the rubric (right)
  but nothing scored the read either, so the promised feedback never appeared. The browser now records the
  viewport without the rubric; on report submission rohy scores it server-side against the protected rubric
  (`POST /api/sessions/:id/pathology-reads`, owner only, once per activity so missed findings cannot be
  probed) and returns only the summary. Educators can list the full results.
- **Reports and annotations are saved on the server.** They lived only in the browser (lost across devices,
  last tab wins). Plugin session documents are now stored per session with a revision; a stale write is refused
  and the room reloads the server copy and says so; localStorage is only an offline draft. The session CSV
  export lists submitted reports.
- **The room works at phone width.** Slide list, marks/report and specimen panels become drawers over the
  slide below the `lg` breakpoint.
- **A slide or photograph that fails to load says so**, names it, and offers Retry.
- **Specimens keep the size they were created with** (B and C lost theirs).
- Finnish wording: "Näytteestä ”{part}” ei otettu makrokuvaa.", "Tälle makrokuvalle ei ole ilmoitettu
  mittakaavaa.", "Makrokuvat"; the "plate" wording became "photograph" in sv, de, es, it and fr.
- Migrations 0069 `plugin_session_documents`, 0070 `pathology_read_assessments` (additive).

## [3.0.0-rc.64] — 2026-10-14

- **No patient chat after the case has ended.** The server still admitted a learner's patient request on an
  ended session and sent it to the model; it now refuses it (409 `session_ended`) before building anything.
  The debrief keeps working.
- **A failed "End case" stays a running case.** The end request's failure was swallowed and the screen moved to
  the debrief anyway, while the server still had the session open. The dialog now stays, says it failed, and
  offers Try again; the ended state is committed only after the server accepts it.
- **A missed pre-test is still offered, marked late.** A learner whose course gate opened before they answered
  the pre-test went straight to the post-test. They now get the pre-test first; one answered after the gate
  opened is stored as late, shown to the learner and with a "late" badge (and CSV column) to the teacher.
  Unsent answers survive a reload.
- **Course questionnaire errors in the learner's language** instead of the server's English text.
- **A stale tab sends nothing at all.** rc.61 stopped a stale tab's event log; every other request now stops
  too, and signing out in a stale tab no longer signs the other person out. The "signed in elsewhere" message
  traps the keyboard and makes the page underneath inert.
- **Numbers in the interface language:** temperature shows 38,6 °C in Finnish (monitor and case summary).

## [3.0.0-rc.63] — 2026-10-14

- **The on-call specialist cannot say the diagnosis in another form.** The reply guard matched only the authored
  answer phrases word for word, so "Kyseessä on adenokarsinooma.", "Löydös sopii adenokarsinoomaan.", "Tämä on
  syöpä." and "This is adenocarcinoma." all reached a learner in the FI-0010 course. It now guards every word of
  the answer labels by stem (Finnish and Kazakh inflection included), adds malignancy words in eight languages
  when the answer is malignant, and never guards a word the learner can already read in the case. Streamed
  replies were not guarded at all; they are now held and checked sentence by sentence. The fallback question is
  in the case language.
- **A failed call is not the specialist talking.** Connection, rate-limit and missing-agent errors were shown
  (and spoken on a call) as the specialist's reply. The phone now shows a localized error with Retry, marks the
  question "Not answered", and stores the learner's message only once.
- **The seeded specialists have names in the interface language** ("Päivystävä patologi"); a name an educator
  changed is shown as written.

## [3.0.0-rc.62] — 2026-10-14

From the FI-0010 course review (Codex, 2026-10-14):

- **A copied lesson keeps its case lock.** Duplicating a lesson locked behind a case dropped the lock, so once
  the copy was published a learner who had never started the case could read it — diagnosis title and sections
  included. The copy now carries `unlock_case_id` like the availability window.
- **Course surveys accept only the answers they offer.** A single choice must be one of the options, a multiple
  choice distinct options, free text at most 4000 characters; anything else is refused with a code
  (`survey_answer_not_an_option`, …) instead of being stored and counted as an extra option in the results.
- **The course pages speak the interface language.** The lessons module (ported from LAILA) looked up its own
  namespaces that rohy never shipped, so every language fell back to English ("Course", "6 lessons",
  "Mark complete", the survey editor and results). It now has catalogues for all eight interface languages, ICU
  plurals instead of hand-built English ones, and the remaining hardcoded English is translated.
- **A failed load is not an empty course.** The course room tells loading, failed and empty apart, offers Try
  again, keeps what it had when a refresh fails, and finds the case's course itself if the first lookup failed.
- **No dead links in survey results.** The breadcrumbs pointed at `/classes…` routes rohy does not have; they
  now go back within the course view. Results dates and percentages follow the interface language.
- **Course surveys and case questionnaires are told apart.** The tab is "Course surveys", with a note that the
  case's pre-test, post-test and reflection live in the case editor's Course step, and (for admins) a button to
  open them.

## [3.0.0-rc.61] — 2026-10-14

- **A tab left open when the browser signs in as someone else stops, and says so.** A browser keeps one
  sign-in for all its tabs, so signing in as another person in one tab made every other open tab act as
  that person while still showing the previous one. On a shared machine such a tab kept running for half an
  hour; its events carried the first person's session under the second person's sign-in and the server
  refused all of them (vprohy: 299 `not_owner` rejections in two days). Each tab now announces who it
  signed in as; a tab that hears someone else (or a sign-out) stops sending events and covers the page with
  "Signed in as someone else — Reload" (8 languages). Signing back in as the tab's own user clears it.

## [3.0.0-rc.60] — 2026-10-13

- **Request a feature, several screenshots and a conversation with the team** (Prova report widget 1.4.0,
  relay 1.3.0, both vendored unchanged):
  - The user menu has **Request a feature…** after Report a problem…; the dialog switches between a problem
    and a feature request and keeps what was typed. A feature request sends no recent errors.
  - Up to five screenshots per report (each at most 2 MB, 6 MB together), by paste, drop or choosing several.
    `/api/report` takes the relay's own body cap (8.5 MB) instead of 4 MB.
  - **My reports** shows each report's messages from the team and "A question for you"; a report opens its
    conversation, with answer buttons for a question and a box to write back. New routes
    `GET`/`POST /api/reports/:id/messages` (signed in, the same checks as `/api/report`; 16 KiB bodies; 404 while
    the installation has no key, so nothing registers by accident). The answer reaches whoever asked in Prova.

## [3.0.0-rc.59] — 2026-10-13

- **The patient's alarm lines speak the case language.** They were hardcoded English, so a Finnish
  patient (FI-0017, 38.6 °C) said "I feel hot and unwell." in English each time the fever alarm fired.
  The lines now exist for all 8 case languages and follow the case, not the interface; a test fails if a
  language is added without them. The alarm voice also no longer keeps a previous case's language.

## [3.0.0-rc.58] — 2026-10-13

- **Faster survey authoring.** Each question has a **Duplicate** button
  (`POST /api/surveys/:id/questions/:questionId/duplicate`: one transaction, copy placed after the original,
  audited). Option presets fill a question in one click (Agreement 5 and 7, Frequency 5, Quality 5,
  Yes/No), asking first before replacing typed options. Pasting a list makes one option per line, and
  "Same options as previous question" copies them over.
- **Survey screens no longer show raw text keys (PRV-54).** 45 `t()` calls across the lessons survey
  and editor screens had no English default; each now carries one, and a test keeps it that way.

## [3.0.0-rc.57] — 2026-10-13

- **The course room tells staff what students can't see.** Unpublished lessons and surveys carry a
  "Not published" badge (only staff are ever sent them).
- **A student outside the case's course is told so.** `GET /courses/for-case/:caseId` returns
  `reason: 'not_enrolled' | 'no_course'` (course name withheld), and the room says "You are not enrolled
  in this case's course" instead of "not linked to a course yet".

## [3.0.0-rc.56] — 2026-10-13

- **Course access is on by default, and the default case is for self-registered students.**
  - Unset, `enforce_cohort_case_access` now means ON: a student sees the cases of their courses.
  - The default case goes to students who are in no other course: someone who registered on their own.
    A student invited into a course gets that course's cases, not the default case, unless the course
    turns on the new setting "Members also get the default case" (`settings.default_case_access`).
  - Invites and CSV imports enrol into the named course before auto-enrolment, so an invited student
    is never put in the default course as well.
  - `studentCaseVisibility()` in `_helpers.js` is the one rule for the case list, case read, session
    launch and case-course reads.
- **The course-access switch is back in Settings → Courses (PRV-59).** It was only reachable in the
  first-run wizard. Admins get a Course access card; `GET /cohorts/:id` reports `case_access_enforced`.
- A landing page with no visible default case opens the first case the student can see.
- Prova FI-0010 catalogue: GATE.04 needs a fresh student; AUTHOR.02/AUTHOR.03 steps follow the new
  Settings and import paths.

## [3.0.0-rc.55] — 2026-10-13

- **A case package dropped on the JSON Import button gets a clear message (PRV-60).** A 3 GB package
  failed with Chrome's raw `NotReadableError`. The JSON import now recognises a package (or an unreadable
  file) before reading it and says to use Case packages instead, or that Case packages is switched off.
  New `caseImportFile.js`, used by ConfigPanel and CasePackages; 3 new strings in 9 catalogues.

## [3.0.0-rc.54] — 2026-10-13

- **The pathology room shows the request (PRV-58).** It used to open straight onto the slides, so the
  learner never saw what the clinician asked for. A request panel (accession, specimen summary, clinical
  history) now sits open above the Microscopy/Gross switcher. Pathoyon re-vendored at c91646e;
  `pathology_request` in all 8 plugin catalogues.

## [3.0.0-rc.53] — 2026-10-12

- **Learners can no longer read the answer key from the order API.** The screen never showed it, but the
  responses did, readable in the browser's developer tools:
  - The lab catalogue sent every configured lab's value and abnormal flag before anything was ordered.
    A `source` field and the id prefix also marked which tests the author had set up.
  - The lab and radiology worklists sent results while the turnaround was still running.
  - Radiology reports said whether the author wrote them or the catalogue's normal study did.

  A learner now gets test names only, with one id shape for every test. Results arrive when they are due,
  and reports carry no provenance flags. Educators and admins keep the full payloads.
- Ordering a lab-database test again (in any session) reuses the case's row instead of adding a new one.

## [3.0.0-rc.52] — 2026-10-12

- Tests only: two server test files did not wait for the database to finish booting, so a fast run could
  delete it while seeding still wrote — an unhandled `SQLITE_READONLY` that failed rc.51's CI with every
  test passing. Both now await `dbReady` first.

## [3.0.0-rc.51] — 2026-10-12

- **Docker image includes libvips** (with OpenSlide), so importing a pathology slide from a link works in
  Docker; the build fails if the OpenSlide loader is missing. `INCLUDE_VIPS=0` leaves it out (~70 MB).
  rc.39's note that slide imports "work with no setup" in Docker was true only for case packages.
- Operator, admin and trainee docs brought in line with the code (Docker configuration via Compose,
  `/rohy/` base path, slide library, debrief "Back to patient", the menu's new place for Cases).
- Prova: `prova/fi-0010-cases.yaml`, a 33-case manual battery for the Finnish pathology case FI-0010
  (all `extended`, so it does not hold up the release gate).

## [3.0.0-rc.50] — 2026-10-12

- **A shorter top-bar menu.** The eight languages fold into one "Language" row showing the current one,
  and Emotion Analytics, Oyon Dashboard, Case Analytics and Platform setup fold into "Analytics & admin"
  (educators and admins only). Both start closed each time the menu opens; every item keeps its test id
  and visibility rule. New key `app.menu_tools` in all languages.

## [3.0.0-rc.49] — 2026-10-12

- **The monitor's numbers move again while a scenario runs** (MONITOR.VITALS.01). The scenario engine
  ticks every second and handed React a new parameters object each tick, even on a plateau where no
  value moved. That re-ran the monitor's sync effect, which resets the display to the un-jittered
  values, so the 2-second bedside jitter showed for under 100 ms in every 2 s and the digits looked
  frozen. Found by the gate e2e under repetition (it failed 2 runs in 8). A tick that changes nothing
  now keeps the same object (`mergeIfChanged`), so React skips it.

## [3.0.0-rc.48] — 2026-10-12

Rohy under load. A load test of rc.47 (5–30 learners working through a case at once) crashed the server
in every run, as early as 26 s in with 5 learners, and lost or doubled work before it did.

- **No more crash on a stray error.** `kokoro-js` pulls in phonemizer, whose Emscripten code, on import,
  registers process handlers that rethrow every unhandled rejection and uncaught exception — so one failed
  fire-and-forget write killed the server, whatever `server.js`'s own log-and-continue handlers said.
  kokoro-js is now loaded on first use and the two handlers it adds are removed straight after. Write
  failures nobody awaits are logged with their SQL.
- **One writer.** The audit chain wrote on a connection of its own. In WAL mode each of its commits made
  every read in flight on the main connection stale, and a write behind such a read is refused at once
  (`SQLITE_BUSY`, whatever the timeout) — the source of the bursts of failed writes. An audit append is
  now one INSERT that carries its own chain check (it lands only if the head is still the one it hashed
  from, and reads again otherwise), on the main connection. Trade-off, documented in `audit-chain.js`:
  an append that lands inside another route's transaction goes with it if that route rolls back; the
  chain stays valid.
- **Fewer writes, retried properly.** `last_activity_at` is written at most once a minute per session
  instead of on every request. Prepared writes (learning-event ingest) are retried on `SQLITE_BUSY` like
  every other write; they were not, and lost events.
- **Identical requests at the same moment make one record.** Lab, imaging and treatment orders and exam
  findings checked "already there?" and then inserted; parallel identical requests all passed the check —
  doubled orders, and a repeated expected treatment scored twice. The lab check is now inside the INSERT;
  imaging, treatment and exam run check and write under a lock on the session and item
  (`server/lib/keyedLock.js`).
- **A failed order is not an order.** Lab and imaging orders whose write failed answered 200, so the
  learner waited for a result that never came. They now answer 503 (`ORDER_WRITE_FAILED`); a retry is
  safe — whatever did land is skipped as a duplicate.
- **No raw database errors on screen.** A 5xx carrying sqlite's own text ("SQLITE_BUSY: database is
  locked", seen in the case editor) answers in plain words; a busy database answers 503 with
  `retryable: true`.
- **A late answer after a route timeout is dropped**, not thrown as "Cannot set headers after they are
  sent".
- **Shutdown finishes under load.** Answers sent during shutdown close their connection and idle
  keep-alive sockets are closed, so SIGTERM no longer waits for the hard kill.
- Plugin job progress writes land in order (a retried 21 % could overwrite 40 %); the case-package work
  directory sweep is awaited by every caller (two uploads at boot could write into a directory being
  removed).

Measured with the same load script, 5 → 15 → 30 learners, 2 minutes each: rc.47 crashed in all three
runs. rc.48 served 96,390 requests with 0 errors, 0 failed session starts, 0 SQLITE_BUSY and 0 unhandled
rejections, at 419 requests/s with 30 learners (147/s with the audit chain still on its own connection);
the race test (8 identical requests at once) made no duplicate; afterwards integrity_check was ok and the
audit chain verified over all 7,210 rows. Every fix has a regression test that fails against the old code.

## [3.0.0-rc.47] — 2026-10-12

Two safeguards against addresses that ignore the base path, after every slide 404'd on an install served
at `/rohy/` (fixed in rc.44). The first run of the new e2e found two more of the same bug.

- **Oyon works under a base path.** The `<oyon-app>` element script and the asset base it loads its
  models and WASM from were root addresses (`/oyon/standalone/…`), so on an install served at `/rohy/`
  emotion capture could not start. Both are built through `baseUrl()`.
- **Lessons work under a base path.** A lesson's files and the images in its text are stored as
  `/uploads/…`; they are shown with the base path (`resolveFileUrl`, and the lesson HTML on display —
  what is stored is unchanged). The lessons module's direct `fetch` calls, the page-close session end
  and the survey export also go through `apiUrl()` now.
- **Lint rule.** A hand-written root address in client code — `'/api/…'`, `'/uploads/…'`, `'/oyon/…'`,
  `'/standalone/…'`, `'/avatars/…'`, `'/docs/…'`, as a string or a template — is an error unless it is
  passed to `apiUrl()`/`baseUrl()`. Two deliberate exceptions carry a reason. The rule has its own test.
- **E2E under a base path** (new CI job "Playwright under a base path"): the app built for `/rohy/`
  (`npm run build:basepath`) behind a proxy that strips `/rohy` and answers 404 everywhere else, as an
  install behind Caddy does. A learner walks every room of a case with a pathology slide; the slide's
  descriptor must load from `/rohy/api/plugins/…`, no request may leave `/rohy/`, and no app, Oyon or
  plugin file may fail. With the rc.44 fix reverted it fails. `npm run test:basepath` runs it locally.

## [3.0.0-rc.46] — 2026-10-12

- **The room-bar tour (NAV.ROOMS.01) made robust on CI.** On CI's headless Chromium it failed at the 3D
  bedside although the bedside had rendered (CI screenshot): the room's text was read through
  `innerText` on the `display: contents` room-view wrapper, which is now read from its children, and
  the room buttons are pressed at their centre as a learner presses them (as the on-call phone spec
  already does) rather than with an actionability-checked click.

## [3.0.0-rc.45] — 2026-10-12

- **Two gate tests made fit for CI** (their first CI run, on rc.43): the on-call phone's "covers
  nothing" check counted the patient's avatar portrait, which CI draws on a canvas, as something the
  phone must not cover — it now counts what the case names (vital signs, monitor traces, room controls,
  End & Debrief); and the room-bar tour, which opens and measures every room including the 3D bedside,
  has a 2-minute budget instead of the default 30 seconds.

## [3.0.0-rc.44] — 2026-10-12

- **Slides and specimen photos load on an install served under a base path.** A plugin's `remote:`
  references (slides, gross photographs, PACS series) are turned into addresses the browser loads
  directly — tile sources and `<img src>` — and they were built as `/api/plugins/…`, ignoring the base
  path. On an install served at `/rohy/` every slide failed ("HTTP 404 attempting to load TileSource").
  They are now built with the base path, as every API call already was; an address saved without it
  still reads back. Regression-lock test. An install served at the root is unchanged.

## [3.0.0-rc.43] — 2026-10-12

- **The active-treatments panel names the drugs.** Under the monitor it showed only "N Active Treatments"
  and the summed change to the vital signs, so a learner could not tell which drug was moving the
  monitor. It now lists each drug acting on the patient with its own effect ("Atropine HR +12"), and
  the sum underneath when more than one is active. The per-drug figures were already computed by the
  effects engine; the panel read only the total.
- **CASE.TREAT.01 is automated**: a browser test orders atropine IV, gives it, and checks that the order
  leaves "Ordered", that the panel lists atropine with a heart-rate rise, and that the monitor's heart
  rate rises past where it started. The case's step names the button as it reads, **Give**. The 3.0.0
  gate now needs a human pass on 8 core cases.

## [3.0.0-rc.42] — 2026-10-12

- **26 core cases are automated end to end.** The 3.0.0 gate asked a person to pass 35 core cases by hand.
  26 of them check what is on screen, so they are now Playwright tests that assert every clause of the
  case's expected text, in the browser: starting, reloading and ending a case; the room bar and its
  ready-result badge; the monitor (three traces measured scrolling right to left, units, drifting
  values); the lab worklist countdown, Ready, report and Viewed, Order instantly, the full catalogue; a
  chest auscultation's badged finding and log row; the body map; the radiology report; alarms raised by
  a scenario, latched until acknowledged and kept out of the debrief; the patient reply that is slow or
  fails; the debrief's failed turn and retry, the no-discussant message, the answer key withheld until
  the end; a contraindicated order's warning; the admin's password rule; the Rooms step; where the
  on-call phone sits at desktop and tablet width, and which specialists a case puts on it. New specs:
  `gate-screen`, `gate-alarms`, `gate-debrief`, `gate-oncall`; `gate-rooms` and `gate-exam` extended. The
  model is never called: the tests answer the browser's model request themselves.
- **Catalogue.** The 26 cases are `kind: automated` with their tests under `covers:` (104 patterns, all
  matching a real test). The gate now needs a human pass on 9 core cases: the patient interview (3),
  the debrief discussion (2), the case's language, a rhythm's shape, the PACS link (CI has no PACS
  content) and the active-treatments panel (CASE.TREAT.01 expects drug names the panel does not show).
  Four case texts now describe the app as it deliberately is: a learner with no saved case lands in the
  default case and picks another from Cases (SESSION.START.01); inside a case the body-map figure is the
  patient's and has no switch (CASE.EXAM.03); the radiology report prints no clinical indication
  (PRV-37) (CASE.IMAGING.01); the composer is disabled while the patient answers, so a second message
  cannot be sent (CASE.INTERVIEW.04).
- **Test hooks** (`data-testid`, no behaviour change): the room view, room badges, chat turns and the
  no-case pane, the monitor's traces, vital values and alarm bell, alarm rows, the worklist rows, the
  exam verdict, finding and log, the debrief's failure banner, no-discussant message and missed list,
  the Rooms step rows and notes, case agent cards, case Load and Edit buttons, the top-bar menu.
- **Small UI fixes found on the way.** The NIBP box shows its unit (mmHg), as every other vital does. The
  admin's create-user form is a dialog to assistive technology (`role="dialog"`, labelled).
- **Test fixture.** `enterLiveCase` always gets a new session: `POST /sessions` reuses a learner's open
  session on the same case started under 30 seconds ago, so two tests close together shared one session
  and the second saw the first one's findings.

## [3.0.0-rc.41] — 2026-10-12

- **Test: an invite's audit row is awaited, not raced.** `registration-invites` › "never writes the token
  to the audit log" read the newest audit row right after minting, but the audit write lands after the
  response. Under a loaded full run it failed (no row yet), and otherwise it could pass on an older
  invite's row without checking this token. It now waits for this invite's own row. Found by the
  pre-release battery: full vitest twice (with coverage: 472/472 files, 6104 tests), Playwright 195/195
  plus monkey, schemathesis as educator and student (no server errors), all 18 audit scripts, and the
  deployed smoke on vprohy (rc.40) and production (rc.37).

## [3.0.0-rc.40] — 2026-10-11

- **A case package carries the case's course.** A case linked to a course used to arrive without it:
  the lessons, the sections and the locks behind the case's course gate had to be rebuilt by hand on
  the receiving server. The package now has a `course.json` beside `case.json` (the manifest says so):
  the course's name and description, every lesson with its sections, order and published state, and
  which lessons are locked behind the case. Files the lessons use (images, PDFs and other documents
  under `/uploads`, also inside lesson HTML) travel with the case's media, and a file renamed on import
  is renamed in the lessons too. The import creates a new course owned by the importer, links the new
  case, recreates the locks, and adds no learners. Lesson HTML is cleaned as on any lesson write; a
  lesson link that is neither a carried file nor an http(s) address refuses the package.
  Not carried, and named in the export notes: a lesson locked behind a different case of the course
  (it would open on the target), and the platform's default course. A server before rc.40 refuses a
  package with a course instead of importing the case without it. The export and import dialogs name
  the course and its lessons in all languages (native review pending). Regression-lock tests: export,
  import with locks and a renamed file, a case with no course, a missing `course.json`, an unsafe link.

## [3.0.0-rc.39] — 2026-10-11

- **Rohy serves its own slide library.** The content proxy served `library/…` only through a content
  bundle or a content origin, so the library had to sit inside one of them. A deployment with a library
  and neither (every Docker install) imported slides it could not show, and the import said only that
  "this server does not serve its library". The proxy now serves library files from
  `ROHY_PLUGIN_LIBRARY_DIRS` directly, with the same path checks as before, and asks the bundle or the
  origin only for a library file it does not have, so existing deployments behave as they did.
- **Docker installs ship a slide library.** The image creates `/var/lib/rohy-plugin-library/pathology`,
  owned by the app user, and sets `ROHY_PLUGIN_LIBRARY_DIRS` to it; `compose.yml` mounts the new
  `rohy-plugin-library` volume there. Slide imports and case packages with slides work with no setup.
- **An unwritable library is named.** A library Rohy cannot write (a host path such as `/srv/www` that
  does not exist inside a container, or a root-owned folder) failed a case-package import as "The
  package job failed" after the upload was unpacked. The import now refuses before placing anything,
  naming the folder (`case_package_library_unwritable`). `GET /api/health/plugins` reports every
  library under `libraries`, with `writable`, also when the plugin has no content origin.
- **`server/.env` is no longer copied into the Docker image.** `.dockerignore` excluded `.env` only at
  the repository root, so a host's `server/.env` (its JWT secret and local paths) was baked into the
  image. Every `.env` is now excluded; configuration reaches a container through Compose. The JWT
  secret was never read from it in a container: the entrypoint sets one first.
- Docs: the Docker install guides listed volumes Compose does not create (`./data`, `./oyon-cache`);
  they now list the four named volumes. Pathology slides and Case packages describe the library as
  Rohy-served. Regression-lock tests for a library-only deployment, an unwritable library, and the
  health report.

## [3.0.0-rc.38] — 2026-10-11

- **A case package with slides is refused on a server with no slide library.** The import used to
  create the case anyway and list each slide as a warning ("This server has no slide library
  (ROHY_PLUGIN_LIBRARY_DIRS); the slide was not imported"), leaving a pathology case whose slides point
  nowhere. It now refuses the whole package before writing anything (`case_package_no_library`), saying
  how many slide or specimen files had nowhere to go; set `ROHY_PLUGIN_LIBRARY_DIRS`, restart and import
  again. Packages without slides import as before. Regression-lock test; documented in Case packages and
  Pathology slides.

## [3.0.0-rc.37] — 2026-10-11

- **The audit chain verifies again.** `node scripts/verify-audit-chain.js` on a copy of the production
  database reported the chain broken at row 103. It was not tampering: every link was intact, and all 29
  failing rows (6 treatment orders of 2026-05-07, 23 rejected forged learning events up to 2026-09-14)
  verify once `resource_id` is read as a number. Their writers passed a numeric `resourceId`, the chain
  hashed the number, and the TEXT column stored it as text, so the verifier read back something other
  than what was hashed. The writer now hashes and stores `resource_id` and `resource_name` in their stored
  text form; the verifier also accepts the one legacy form (an integer id hashed as a number), and a
  changed row still fails both. With the fix, all 960 production rows verify. Regression-lock tests for
  a numeric id, a legacy row and a changed legacy row; the old test passed only string ids.

## [3.0.0-rc.36] — 2026-10-11

- **Lockfile readable by npm 10 again.** rc.35's `package-lock.json` was written by npm 11, which leaves out
  the nested react-18 entries npm 10 requires, so `npm ci` failed in CI, in the Docker install and on the
  server (`EUSAGE`, "Missing: react@18.3.1 from lock file"). Regenerated with npm 10
  (`npx npm@10 install --package-lock-only`); the dependency versions are rc.35's.

## [3.0.0-rc.35] — 2026-10-11

Pre-release dependency security pass for 3.0.0.

- **Security updates.** `npm audit fix` (no breaking upgrades) plus Tiptap 3.27 → 3.31.4 (the lesson editor;
  `mergeAttributes()` `__proto__` and Markdown ReDoS advisories). Fixed among others: `proxy-addr`
  (critical, IP spoofing through Express's trusted-proxy check), `multer` (two DoS), DOMPurify (XSS
  bypasses), `prosemirror-view` (paste XSS), `qs`, `nanoid`, PostCSS, `ip-address`, `http-cache-semantics`,
  `brace-expansion`, `fflate`, `source-map-js`. Production advisories went from 55 to 14.
- **Still open, with reasons.** Seven advisories, including the critical `tar`, sit in `sqlite3`'s
  install-time build chain (`node-gyp`, `tar`, `cacache`, `make-fetch-happen`), used when the native module
  is installed and not at run time; their fix is the `sqlite3` 6 major upgrade, left for after 3.0.0. Seven
  have no upstream fix yet: `sharp`/libvips, and `kokoro-js` → `@huggingface/transformers` →
  `onnxruntime-node` → `global-agent` → `roarr` → `sprintf-js`.
- **Lab turnaround test (PRV-7).** The default-catalogue lab test now asserts the exact wait imposed for an
  override of 5, an override of 0 and no override (3 minutes); it used to accept any span under 4 minutes,
  which an instant result also met. All three are imposed: PRV-7 does not reproduce.

## [3.0.0-rc.34] — 2026-10-11

Closes the three course-gate findings left open in rc.32.

- **The server now decides which slides a learner has opened.** The course gate's "every pathology
  slide opened" condition used to count OPENED_SLIDE events posted by the learner's browser, so a
  learner could post them and open the course materials and the post-test without opening a slide.
  Slides reach a learner only through Rohy's authenticated content proxy, which now records the first
  time it serves each user a slide descriptor (`.dzi`) in the new `plugin_content_reads` table
  (migration 0068), and the gate counts those. Descriptors are sent `private, no-cache`, so a second
  learner on the same browser is recorded too. Only a slide an author linked by a full web address,
  which never passes through the proxy, still counts the browser's report. The reads are erased with
  the user.
- **Files of a locked lesson are held back with the lesson.** `/uploads` is served without a sign-in,
  so a PDF or picture attached to a locked lesson could be opened by anyone with its address. A file
  that a locked lesson uses is now served only to a signed-in reader for whom one of those lessons is
  open (`private, no-store`); everyone else gets 401 or 404. A file no locked lesson uses, or one a
  published open lesson also shows, is served as before.
- **Guests are refused the course routes.** `GET /cases/:id/course-state` and questionnaire answers
  now require a student or above; a guest's Course panel shows nothing instead of an error.
- **Translations.** A review pass over the course and questionnaire strings in de, es, fi, fr, it, kk
  and sv corrected 20 strings (meaning, agreement, terms used elsewhere in each language). It was a
  careful machine review, not a native-speaker review. The editor's note on the gate now says the
  server measures both conditions, in every language.
- **Docs.** The educator course page describes the server-measured slides, held-back files and guests.
  The learner room pages and the operator install page no longer say the PACS, Pathology and ECG rooms
  need the `advanced` channel: `current` and `advanced` are the same build.

## [3.0.0-rc.33] — 2026-10-11

- **Docs: Building a pathology case** (`docs/educator/pathology-cases.md`), the educator's
  walk-through from a scanned slide file to a finished case: what the administrator sets up, importing
  and labelling slides, calibration, specimen parts and gross photographs, the task and the protected
  rubric, the learner preview, locking lessons behind the case, and moving it as a case package. A table
  lists every place a learner can see before answering and the wording that gives the diagnosis away.
  Linked from the educator sidebar and overview and from the admin Pathology slides page.

## [3.0.0-rc.32] — 2026-10-10

Fixes from an adversarial review of rc.25–30 (course gate, questionnaires, case packages).

- **A locked lesson no longer sends its title.** A learner gets its place in the list and the gate
  progress only. A title such as "Colorectal adenocarcinoma" names the answer on its own. The course
  panel shows how many lessons are waiting instead of listing them.
- **A questionnaire that is not open yet sends no content.** Before it opens, and until answered, a
  learner receives only its id, timing and whether it is graded: no title, instructions or questions.
  Before, only the answer key and feedback were removed, so a question written for after the
  materials could name the diagnosis.
- **Deleting a case no longer releases the lessons locked behind it.** They stay locked for learners.
  The case editor marks them "waits for a deleted case", and saving the locked lessons of any other
  case in the course opens them unless they are ticked.
- **Questionnaire answers are erased with the learner.** `case_questionnaire_responses` was missing
  from the user purge and the hard user delete.
- **The answers CSV is safe to open in a spreadsheet.** A free-text answer that starts with `=`, `+`,
  `-` or `@` is written with a leading apostrophe, as the other CSV exports already do.
- **`__proto__`, `constructor` and `prototype` are refused as question and questionnaire ids.** An
  answer stored under one was dropped, and scored 0.
- **Case package export holds the whole archive to the import limit.** Before, export counted only the
  media, so a package near the limit could be refused on import.
- **Two package uploads at once can no longer both take the last free space.** The free-space check
  and the reservation are now one step.
- **A failed export closes its output file** before the job removes it, so its disk space is released.
- **The tar writer no longer hangs on an output that closes without an error.** It fails with
  `tar_output_closed`.
- Verification: a regression-lock test for each fix, each failing without its fix. Full suite 6,078
  passed, 15 skipped; one load-flaky file (`treatments-library`) failed in the full run and passed
  22/22 alone.

## [3.0.0-rc.31] — 2026-10-10

Release candidate 31 of Rohy 3.0, "Version 3 RC 31", released as the tag `v3.0.RC31` (package
version `3.0.0-rc.31`). No code changes beyond rc.30; it gathers 3.0.0-rc.2–30 since RC01:

- **Course materials behind the case, and case questionnaires.** Lessons can be locked behind a
  case until the learner has worked it (minutes since the case started, every pathology slide
  opened). Cases carry questionnaires: graded quizzes, reflections and pre/post tests, with the
  answer key withheld until the attempt is closed. Wizard step 14 "Course" (rc.29).
- **Case packages.** Export and import a whole case with its media as one file (rc.26–27).
- **No answers for learners.** Students receive an allow-list projection of the case: no title,
  description, diagnosis, rubric or objectives. The patient, discussant and team prompts are built
  on the server, and the diagnosis stays out of them (rc.8, rc.12–15).
- **Case version history.** Numbered versions written atomically before the save answers (rc.9, rc.11).
- **Simulation fixes.** The monitor keeps real vitals, alarms survive a reload, doses apply once,
  and lab saves keep learner orders (rc.6–7).
- **Data safety.** Write routes answer only after their COMMIT lands, isolated write
  transactions, and a strict tar container (rc.4, rc.25).
- **Report a problem.** Gear menu entry, relayed to Prova intake, with a "My reports" list (rc.2–3).
- **Pathology.** Starter slides can be added; slide import no longer stalls or crashes (rc.20, rc.28).
- **Languages and consent.** Plurals and new strings in every language, terms of use in the
  reader's language, fresh student consent, and Oyon 3.3.3 with an accessible capture pill
  (rc.5, rc.19, rc.21, rc.24).
- **Security and analytics.** Fixes to settings, session security and analytics, no credentials
  in the audit scripts, and learner analytics that carry the case code, not the title (rc.17–18, rc.23).

## [3.0.0-rc.30] — 2026-10-10

- **CI fix:** the case-packages integration test wrote a fixture into `public/uploads` without creating it. That folder is gitignored, so a fresh checkout has none, and every CI run since rc.26 failed in Vitest with `ENOENT`. The test now creates the folder, and its cleanup no longer throws when setup failed before that. Reproduced and verified in a clean worktree: 26 of 26 tests pass, where before 7 passed and 19 were skipped.

## [3.0.0-rc.29] — 2026-10-10

- **Course materials that open after the case.** A case can hold its course lessons back until a learner has worked on it. The conditions are minutes since the learner first started the case, and every pathology slide opened (`config.courseGate`). A lesson waits for a case through the new `lessons.unlock_case_id` (migration 0067). Until the conditions are met, the server sends the learner the lesson's title and their progress, never its description, body, video or sections. Asking for them directly answers 403 `lesson_locked`. Once opened, a lesson stays open.
  - The slide condition counts the learner's own `OPENED_SLIDE` events. That is fine for teaching material, but not an exam lock. The time condition is measured by the server.
- **Case questionnaires** (`config.questionnaires`): single-choice, multiple-choice and free-text questions, graded or not. Each questionnaire is answered once during the case, twice as a pre/post test around the materials opening, or once after the materials open.
  - The server decides which attempt is open and scores the answers.
  - A learner's copy has no correct answers or feedback. A submitted attempt shows them only when it may: never after a pre-test, and after the post-test together with both scores.
  - Answers are stored once per learner, case, questionnaire and attempt (`case_questionnaire_responses`), with a snapshot of the questions as they were answered.
- **New endpoints:** `GET /cases/:caseId/course-state`, `POST /cases/:caseId/questionnaires/:questionnaireId/responses`, `GET /cases/:caseId/questionnaire-responses` (educator), `GET /cases/:caseId/course-lessons` and `PUT /cases/:caseId/course-locks` (educator). A case save refuses a malformed gate or questionnaire (400 `invalid_course_gate` / `invalid_questionnaires`). Both travel with the case in exports and case packages.
- **UI:**
  - The Course view opens with the gate's progress (a live countdown, slides opened, the lessons waiting) and the questionnaires.
  - The case wizard has a 14th step, **Course**, for the conditions, the locked lessons, a questionnaire editor and the answers, with a CSV of one row per answer.
- 92 new strings in all 8 languages (a new `course` namespace). The 7 non-English ones are machine translations, marked so in `src/locales/.status`.
- New educator guide page: `docs/educator/course-and-questionnaires.md`.
- Verification: 71 server tests (rules and endpoints) and 14 client tests. The locks on locked content and on the answer key were each shown to fail when their protection is removed. Full suite green after updating the wizard's last-step test (the last step is now Course).

## [3.0.0-rc.28] — 2026-10-10

- **Slide import no longer floods the database.** A plugin job wrote its progress on every network chunk — tens of thousands of writes per slide — so the server stalled and a download crawled (28 MB in 6 minutes). Progress is now written only when the whole percentage changes, at most 101 times per job.
- **A lost progress write no longer crashes the server.** A `SQLITE_BUSY` on a progress update became an unhandled rejection, which the TTS library's `unhandledRejection` handler rethrows, taking Rohy down mid-import. The write is now logged and the job carries on.
- **Imported slides can be added to a case.** Managed slide-library entries now carry the optics the case editor requires (`downsample`, native and tiled objective, and the level-0 slide size), so a slide imported from a link passes the editor's check.
- Verification: three regression tests (41 writes for 20,000 progress reports; a busy progress write resolves; a managed entry passes the editor's catalog check), each shown to fail without its fix.

## [3.0.0-rc.27] — 2026-10-10

- **Case packages (UI):** a **Case packages** switch in Settings → Platform → General, off by default.
  - When it is on, each case row gets an **Export package** button and the case list gets **Import package**. Both are admin-only and sit beside the existing JSON buttons, which are unchanged. The buttons appear as soon as the switch is saved.
  - Export downloads the finished package by navigation, so the browser streams it to disk. Import uploads in the server's chunk size, retries a failed chunk, and lists what the receiving server lacks.
- 28 new strings in all 8 languages. The 7 non-English ones are machine translations, marked so in `src/locales/.status`. The en-XA pseudo-locale is regenerated, which also fills earlier gaps in `auth`.
- New admin guide page: `docs/admin/case-packages.md`.
- Verification: 7 client tests. These cover no buttons while the switch is off, the buttons appearing on save through the real settings card, chunk order, the import report, and a failed settings load making exactly one request. Full suite: 463 files, 5,955 tests; Playwright: 195 passed.

## [3.0.0-rc.26] — 2026-10-10

- **Case packages (server):** export a whole case as one `.rohycase` file and import it on another Rohy server as a new case. **Off by default** (platform setting `case_packages_enabled`) and admin-only. Until it is switched on, every new route answers 403 `case_packages_disabled`.
  - **What is carried:** the case row, its agents, its labs and imaging, its treatment rubric, uploaded media, and managed-library pathology slides (tiles, preview and calibration; never the scanner original).
  - **Content Rohy ships** is referenced by path and SHA-256, not copied. The import compares it with the receiving server's content and reports anything missing or different.
  - **Pathology content from a deployment's own origin** is fetched and placed in the receiving server's slide library. PACS content is referenced only.
- **Import is checked before anything is written.**
  - Only allowlisted entry names are read, every file must be declared in the manifest and verified against its SHA-256, and uploads must be real media.
  - Library paths must match a fixed pattern, and `.dzi` files are capped.
  - Disk space is reserved and checked per filesystem.
  - A slide is reused only for the same tenant with the same files and calibration, and never overwritten.
  - The database write runs in its own transaction (`isolatedTransaction`). Placed files are removed if it fails.
  - Uploads arrive in 16 MB chunks, which stays under proxy body caps and the route timeout.
- Personas are matched by type, name **and prompt**. A same-named persona with a different prompt gets an "(imported)" copy. Template LLM routing and keys are never exported.
- Existing code: an `export` keyword is added to five functions, with their bodies unchanged. The existing case routes and the JSON Export/Import are untouched.
- The regenerated API/config reference also picks up earlier line-number drift in auth, admin, users, analytics, notification and cases.
- Verification: 32 package integration tests across two and three real servers, 3 unit tests. Every guard has a regression lock confirmed to fail without its fix. A two-server browser round trip on the seeded STEMI case was run.

## [3.0.0-rc.25] — 2026-10-10

- Add `dbAdapter.isolatedTransaction(work)`: a write transaction on a connection of its own. A transaction on the shared connection takes in any other request's write issued while it is open, so a rollback could undo a write that request had already reported as saved. Additive; the existing `transaction()` and its callers are unchanged.
- Add `server/lib/tarStream.js`, a strict streaming tar writer and reader with no dependency, as the container for case packages. The reader accepts regular files only (links, directories and devices are refused). It also refuses truncation, forged headers and data after the end marker, and releases an open entry when an archive is cut off. The writer rejects instead of hanging when its output fails between writes.
- Verification: 14 tar tests, including interop with the system `tar` in both directions; isolation tests that fail on the shared connection and pass on the isolated one.

## [3.0.0-rc.24] — 2026-10-09

- Prevent a new student from inheriting another account's emotion-capture consent through shared browser storage. The welcome checkbox always starts unchecked and records only an explicit opt-in to its displayed camera contract.
- Add direct browser/API regressions for retained lab history in running and completed sessions, diagnosis-bearing authoring labels across learner views and APIs, and fresh/shared-browser student consent. Add exact automated Prova cases for these three release blockers while preserving the broader manual checks.
- Verification: seven targeted browser checks and 38 affected component/API tests pass. The shared-browser consent regression failed against the previous implementation and passes with this fix.

## [3.0.0-rc.23] — 2026-10-09

- Protect user purge by role rank, revoke other sessions on password changes, and refuse sign-in when a revocable session cannot be recorded.
- Preserve redacted personal API keys, numeric temperature zero, and omitted profile fields. Fix notification preference persistence, tenant ownership, and edits made during initial loading; align class matching and reject conflicting import identities.
- Keep manual ECG controls and presets through scenario updates, make monitor settings keyboard accessible, and reject invalid monitor flags and case difficulty values.
- Repair Analytics feed/export schema mismatches and tenant isolation, including audit records. Handle insufficient clustering data and bound group counts to available sequences.
- Prevent the Oyon dock from overlapping tablet settings headers. Restore 14 disabled browser tests and add complete desktop/tablet settings traversal, profile persistence, and schema/isolation regressions. Bound the portability audit to source files.
- Verification: 5,902 tests passed with coverage floors met; 188 main browser tests and 13 affected follow-up checks passed without retries; 18 API audits, 26,856 API fuzz cases, and both monkey walks passed. Live Google voice tests failed because billing is disabled; the release owner accepted those nine failures as an exception.

## [3.0.0-rc.22] — 2026-10-04

- **Test fix:** the learner case-title test exercised the Oyon route only where the developer's shell
  had `OYON_ENABLED=1`; CI's unit job has none, so the route answered 503 and the run failed. The test
  now starts its server with Oyon on and requires the route to answer.

## [3.0.0-rc.21] — 2026-10-04

- **Oyon 3.3.3: the capture pill speaks the interface language and can be used by keyboard and screen
  reader.** Every pill string follows rohy's UI language (en, de, es, it, fi, sv, fr, kk; rohy passes
  `lang` at creation and live, without restarting the camera); every button has an accessible name; the
  status line is announced; a visible focus ring. The element no longer depends on a hand-edited bundle:
  WebGazer is never inlined and its top-level "could not resolve" throw is gone at the source, with a
  build check that fails on either. `scripts/update-oyonr.sh` now expects 3.3.3 and no longer copies
  untracked build output and editor files from the source checkout.

## [3.0.0-rc.20] — 2026-10-04

- **Pathology starter slides can be added (PRV-25).** Every slide in the starter library is
  `measurable: false` (displayable, no optical calibration), and adding one failed with "optics must be
  an object". Fixed upstream in Pathoyon (68b3dab, re-vendored): such a slide is carried as an
  unmeasurable asset, validates, and the room shows it uncalibrated — no scale bar, no measurement,
  no crash. Rohy's room gate now accepts it.

## [3.0.0-rc.19] — 2026-10-04

- **Terms of use in the reader's language.** The agreement is shown in the user's interface language
  when a translation renders the current version, with shipped machine translations of the default text
  (de, es, it, fi, sv, fr, kk). Administrators can add or edit translations per language in Settings;
  a translation of an older version is never shown as current — readers get the main text and are told
  so. Accepting in any language accepts that version; the acceptance now records the language read
  (migration 0066).
- **Translations:** the password rules in German, Spanish, Italian, Finnish and Swedish still said "at
  least 6 characters" — they now state the actual policy (8–128 characters, an uppercase letter, a
  lowercase letter and a number). Every locale is fully translated (no new or stale keys).

## [3.0.0-rc.18] — 2026-10-04

- **No case titles in a learner's analytics.** Learning events, moments, chat turns, case insights, the
  CSV export and the learner's own Oyon records carried the authoring title (often the diagnosis);
  below reviewer they now carry the case code.

## [3.0.0-rc.17] — 2026-10-04

- **No hardcoded credentials in the audit scripts (CWE-798).** The `audit-*.sh` scripts fell back to
  `admin123`/`student123` and created users with fixed passwords; they now take credentials only from the
  environment (`scripts/_audit-lib.sh`) and generate random passwords for the users they create. CI
  provisions its audit server with per-run, masked, random admin and student passwords and JWT secret
  instead of the seeded development accounts.
- **The locale pipeline works again.** `scripts/translate-locales.mjs` names the admin-only
  `localization` persona on `/proxy/llm` (the proxy refused sessionless requests since rc.12); the
  server supplies its system prompt.

## [3.0.0-rc.16] — 2026-10-04

- **The default STEMI case, v2.** John Martinez (55, anterior STEMI, Killip I) is rebuilt to use what
  rohy has grown since he was written, and to stop giving the answer away:
  - **Nothing a learner receives names the diagnosis or the plan.** The triage note no longer reads the
    ECG ("anterior STEMI … cath lab contacted"), the monitor's step labels are neutral ("Arrival",
    "10 minutes"), the exam no longer mentions defibrillator pads, radial access or a femoral backup
    site, and the patient's prompt no longer tells the model he is having an infarct.
  - **The Records tab holds what a chart holds** before the learner arrives — past history, medicines,
    procedures, a triage note, a GP letter — not the HPI and the full examination.
  - **A real 12-lead in the ECG room** (anterior injury pattern with reciprocal inferior change, no Q
    waves yet), so the on-call cardiologist now stands on the case and has findings to give. The
    radiology room's ECG and angiogram entries no longer hold the answer (and no longer fall through to
    the database's "normal sinus rhythm" / "angiographically normal coronaries").
  - **Killip I throughout:** clear lungs, an S4 you can hear (a synthetic clip,
    `public/sounds/s4-gallop.wav`, from `scripts/generate-auscultation-audio.mjs`), a normal chest film
    (a PA order opens the archive's real normal radiograph), a focused echo report. Exam flags now match
    their text. One troponin (hs-TnT).
  - **The monitor plays the untreated course** and no longer reperfuses by itself at 30 minutes; the
    post-PCI course is an alternative the instructor starts, beside VF arrest and cardiogenic shock.
  - **A team:** the nurse (chart), his wife Elena (history), an on-call interventional cardiologist,
    Dr. Priya Raman (handover), and the debrief tutor (chart, with the answer key, after the case ends).
  - **A treatment rubric** (aspirin, ticagrelor, heparin, statin expected; fibrinolysis, NSAIDs and
    high-flow oxygen at 95 % flagged), a 3D bedside, his voice and photo.
- **Existing installs are upgraded once, without overwriting anyone's work.** A boot step
  (`server/seedStemiCase.js`) replaces the case in place only if it is exactly as shipped (never
  edited, a shipped prompt, no rubric, no agents beyond the standing specialists); otherwise it adds
  "Acute Chest Pain - STEMI (v2)" beside it in the default course. A deleted case stays deleted. Running
  sessions keep their frozen case.
- **The lesson quiz is anterior-focused** (localisation, reciprocal change, aVL, thresholds, not waiting
  for troponin, PCI over lysis, oxygen, de Winter, early VF, septal rupture), with the answers spread
  across positions. An untouched quiz is upgraded; an edited one is left alone.
- **Case-authoring guide:** scenario step labels reach learners — keep them neutral.
- **The debrief tutor opens when the case ends — enforced by the server.** Only the browser enforced
  `unlock_trigger`, and a tutor attached to a case showed as a chat tab, so its answer key was one click
  (or one request) away mid-case. The proxy now answers 403 `discussant_locked` until the session has
  ended, by either route, unless the educator chose "Always available"; the tutor no longer has a chat
  tab (its room is the debrief); and ending the case waits for the server to record the end before the
  debrief opens.
- **A full chat tab strip no longer hides the voice toggle.** With five agents the tabs overflowed
  unclipped and pushed "Voice" under the monitor, where it could not be clicked; the tabs now scroll on
  their own and the toggle stays put.

## [3.0.0-rc.15] — 2026-10-04

- **Students receive only the case fields their screens use.** `GET /cases`, `GET /cases/:id`, the
  session's `case_snapshot` (`GET /sessions/:id`) and `/analytics/sessions*` used to send learners the case
  as stored: the authoring title (often the diagnosis), description, system prompt, expected diagnosis,
  the author's notes to the AI, persona settings and scenario alternatives. Below reviewer these are now an
  allow-list (`server/services/caseProjection.js`) of what the learner runtime reads: patient identity,
  presenting complaint, history, records, vitals and alarms, exam findings, voice, avatar, rooms, plugin
  documents (after their own learner projection) and the scenario timeline. A key added to cases later is
  private until it is named there. Reviewers and above are unchanged. The session routes also stop sending
  learners the joined case title and description.
- **Case investigations are an authoring view.** `GET /cases/:id/investigations` returned every result
  value to any signed-in user; it now requires educator. Learners get results through the session order
  routes, when ordered.
- **Saving a treatment rubric is atomic.** The delete and the inserts ran as separate statements, so a bad
  row left a partial rubric saved and reported success. They now run in one transaction, in order; a failed
  save changes nothing and answers 500.
- Telemetry and the monitor's scenario label fall back to the case code where a learner's case has no title.

## [3.0.0-rc.14] — 2026-10-04

- **The debrief discussant is built on the server.** Its prompt — persona, the case context its
  knowledge scope allows (diagnosis only with `answerKey`), and the opening-turn directive — was
  assembled in the browser from its copy of the whole case and used verbatim. The proxy now builds it
  from the session's case and the case's discussant (or the platform default), and ignores any prompt
  the client sends. The debrief names the persona (`agent_llm_config: {persona: 'discussant'}`, with
  `discussion_opening: true` for the first turn). A tenant with no discussant answers 404 `no_discussant`.
- **Team agents at `summary`, `history` and `chart` get a server-built situation.** The browser used to
  build it — case context, vitals, team log — and the proxy passed it through, so a `history` nurse was
  as well informed as the browser chose to make it. The server now assembles it from the session's case,
  its latest vitals (chart only) and the team log (chart: everyone; below: the family and the agent's own
  type). Every case-agent request is now built entirely server-side.
- **No more client-built prompts.** A request with a session that names no persona is 400
  `persona_required`, and so is a team template named by id without its `case_agent_id` — the last two
  ways to have the client's own system prompt answered.
- **Learners receive no agent prompt.** `/agents/templates`, `/cases/:id/agents` and
  `/sessions/:id/agents` no longer send any authored prompt to a learner — the patient's and the
  discussant's included — and trim agent config to the presentation keys the runtime reads (`voice`,
  `gender`, `unlock_trigger`, `show_encounter_record`). Knowledge scopes, disclosure rules and dos/donts
  stay with educators.

## [3.0.0-rc.13] — 2026-10-04

- **The patient is built on the server.** The patient's system prompt used to be assembled in the
  browser and used verbatim by the AI proxy. The proxy now builds it from what the server owns — the
  session's frozen case snapshot, the patient template the case resolves to (same rules as before, a
  female case is never given a male template) and the session's synced record — and ignores any prompt
  the client sends. The chat names the persona (`agent_llm_config: {persona: 'patient'}`); older clients
  that name the patient template get the server-built patient too. The patient speaks the case's own
  language.
- **The patient no longer learns results.** Session activity in the patient's prompt is limited to what
  a patient would know — what they were asked, examined for, given, and said — never lab values, orders
  or the clinician's notes.
- **One prompt builder.** The assembly moved to `server/shared/patientPrompt.js` together with
  `casePromptContext`, `aiPromptContext` and `historyGroups`; the `src/` paths re-export them.
- **Prompt inspector reads the server.** The DiagnosticBar's "Show assembled prompt" fetches the exact
  prompt from the reviewer-only `GET /sessions/:id/patient-prompt`; the browser keeps no copy.

## [3.0.0-rc.12] — 2026-10-04

- **The AI proxy no longer answers outside a session.** A request that named no agent and carried no
  session was answered with whatever system prompt it sent, on the platform's key, for anyone signed in.
  It is now 400 `session_required`. A bare template id must also come with a session and name a patient
  or discussant template, or one attached to that session's case — it used to load any template in the
  tenant, borrowing its provider, model and key.
- **The treatment rubric is no longer sent to students.** Expected, contraindicated, points and feedback
  were also stored in `cases.config.treatments`, which students receive with the case, and
  `available-treatments` echoed it. The rubric now lives only in `case_treatments`: the server strips it
  on every save, the editor reads it from the new educator-only `GET /cases/:id/treatments`, and migration
  0065 backfills rows where a case had only the config copy before removing it from cases and session
  snapshots. The rubric PUT is now tenant-scoped.
- **No more authoring title in learner-facing places.** The patient could introduce himself by the case
  title when no patient name was set; the 3D bedside showed the title and description; the editor
  auto-generated "You are <title>. <description>" as the system prompt. All now use the patient's name
  or the presenting complaint.
- **The browser stores only the case id.** The saved session held the whole case object (answer key
  included) in localStorage; it now keeps the id and re-fetches the case on reload.

## [3.0.0-rc.11] — 2026-10-04

- **Case versions are numbered atomically and exist before the save answers.** A version was numbered by
  reading the highest number and inserting separately, after the response had gone out: two quick saves
  (the editor auto-saves on every step) could share a number, and the version a save created could be
  missing from a History list read right after it. One `INSERT … SELECT MAX+1` statement now writes it,
  and create, update and restore answer only once it has landed.

## [3.0.0-rc.10] — 2026-10-04

- **The audits and the e2e journey now hold the new contracts.** `audit-investigations.sh` and
  `audit-schema.sh` asserted the old behaviour that PRV-20 removed — deleting or bulk-replacing a case
  lab had to erase the learners' orders. They now assert the orders are kept and still reference a real
  (soft-deleted) lab row. The Oyon analytics journey ticks the camera-consent box, which no longer comes
  pre-ticked (PRV-22). `audit-investigations.sh` is also safe to rerun against the same database.

## [3.0.0-rc.9] — 2026-10-04

- **Case version history in the editor.** Every save was already versioned server-side but nothing in the
  UI reached it; a History button now lists a case's versions and restores one after an explicit second
  click.
- **Treatment configuration saves.** The case editor dropped treatment edits (local state reset on every
  parent render, and the treatments were never sent); they now persist with the case.
- **Learners pick a patient, not a diagnosis.** The student case list shows the patient's name and chief
  complaint instead of the authoring title and summary.
- **Admin create-user follows the password policy** with the same live checklist as registration, and
  will not submit a password the server would reject.
- **Setup checklist** reads the remembered AI-engine test; **settings copy** no longer promises a muted
  telemetry channel stops recording, and the default-voice help says defaults never replace a configured
  voice. The analytics "Students" card counts students only.

## [3.0.0-rc.8] — 2026-10-04

- **The diagnosis stays out of prompts unless an agent is given it.** The authoring title and summary
  (often the diagnosis) reach the patient prompt and the agent/discussant briefs only when that agent's
  `answerKey` argument is on; it is off by default.
- **Students no longer see the authoring title** in the plugin rooms, the debrief summary or its patient
  card — the patient's name stands in.
- **A failed AI reply is an app notice**, not a patient speech bubble, and it is never sent back to the
  model as something the patient said. Learners' own messages carry their own name.
- **Debrief you can read.** The discussant's line sits inside its column (no overlay over the controls),
  without markdown, and stays visible after the audio so a learner answering by text can see the
  question — which the text composer now shows as well.
- **The configured voice is the one that plays** (read from the session's case snapshot); an unplayable
  voice on the alarm-speech path is reported instead of failing silently.
- **Emotion-capture consent starts unticked.** Plugin rooms no longer re-log "opened" on every render
  (the ECG room flooded learning events). The exam log comes back after a reload. Radiology reports
  stop listing generic catalogue indications as the patient's.
- **Accessibility.** Named Send button and composer, labelled lab search and filter, dialog semantics
  and Escape on the case summary and End-session confirm, visible focus on the language selects.
- **Translation fixes.** Patient gender is translated ("55 v Mies"), "Name (Role)" keeps its space, and
  a long End & Debrief label no longer wraps over the patient's photo.

## [3.0.0-rc.7] — 2026-10-04

- **A paused or remounted monitor keeps the patient's real vitals.** The restore of the session's last
  reading raced the case-load effect, which reset to the admission vitals when the case snapshot landed
  late — a falsely recovered patient. The restored reading now wins in either order.
- **Alarms survive a reload.** The center's live alarms are memory-only; the monitor now re-asserts an
  unacknowledged alarm it still holds (with its reading) once after a reload. An ended case raises no
  new alarms, and its clock keeps the elapsed time at the end instead of showing 0:00.
- **Treatment effects stay applied.** The jitter loop rebuilt the display from untreated values, so with
  any treatment running the numbers flickered between treated and untreated every second. Doses are
  applied once (morphine 4 mg no longer acts like 8 mg) and the order form previews the effect at the
  typed dose.
- **Cleaner vitals history.** Nothing is persisted until the session's own reading has been restored and
  the clock is anchored to the server start time — no admission-vitals rows at minute 0 on room switch.
- **Muted sources stay in Recent activity**; muting still silences toasts, banners and audio.
- **Layout and accessibility.** The simulator drawer is inert while closed and its tabs wrap; alarm rows,
  the treatment summary and the order buttons no longer overlap on a tablet or a crowded monitor; the
  treatment order form is labelled field by field and no longer sits inside a button.

## [3.0.0-rc.6] — 2026-10-04

- **Saving a case's labs no longer erases learners' lab orders.** `PUT /cases/:id/labs` (fired by the
  editor's auto-save) deleted every lab row and every order that referenced one. It now reconciles:
  matching tests are updated in place, new ones inserted, removed ones soft-deleted — orders keep
  resolving. Removing a single lab is soft-only too.
- **Page-close flush keeps its CSRF token.** The unload beacon cannot set headers, so it carries the
  token in the body; the CSRF check accepts `_csrf` from a JSON body for cookie clients.
- **A passed AI-engine test is remembered.** The setup checklist reports "Tested" for exactly the saved
  provider/model/URL/key that passed, and drops back to "Untested" when any of them changes.
- **Students see the AI label, not its address.** Below educator, `GET /platform-settings/llm` returns
  provider and model only — no base URL (an internal host for a self-hosted model) and no key flags.
- **Unknown `/api` paths answer JSON** `{ error, code: 'not_found' }` instead of an HTML page.
- **"My reports" never registers the install on page load**; only startup and a real report do.
- **Analytics "Students" counts students** (`uniqueLearners`), not the staff who tested a case.
- **One dose rule.** `server/shared/treatmentDose.js` is the multiplier the administer route and the
  order form share; radiology results no longer store the catalogue's generic indications.
- **Seeded German/Spanish/Italian cases have their accents back** ("42-jähriger", "22 años",
  "último año"). Migration 0064 corrects existing installs column by column, leaving educator edits.
- **No invented doctor name.** The chat-name setting has no default; unset, each learner sees their own.

## [3.0.0-rc.5] — 2026-10-04

- **Counts read as words, not "(s)".** "1 new results", "Ordered 1 test(s)" and "1 study(s)" are now
  real plurals in every language whose nouns inflect (ICU), so German, Finnish, Spanish, French,
  Swedish and Italian read naturally for one and for many.
- **Per-category search prompts.** The treatment search placeholder is one whole sentence per category
  instead of a lower-cased category spliced into "Search {category}…", which lower-cased German nouns.
- **New strings in every language.** Labels added for accessibility, the case version history, the
  debrief composer, gender labels and the setup-wizard copy are translated into de, es, it, fi, sv, fr
  and kk; the lab and radiology report header no longer carries the retired "VipSim" name.

## [3.0.0-rc.4] — 2026-10-03

- **Writes answer after they commit.** Six admin and educator write routes (delete a user, delete one or
  all catalogue medications, replace a case's labs, remove a case lab) sent their 200 before the
  database COMMIT had landed. A read straight after could still see the old rows, and the audit chain
  recorded a success for a change that might not have committed. They now go through `commitThen()`,
  which answers only after COMMIT; a failed COMMIT rolls back and returns 500 `COMMIT_FAILED`.

## [3.0.0-rc.3] — 2026-10-03

- **Report a problem, translated.** The four menu strings rc.2 added in English only ("Report a
  problem…", "My reports", the new-count and the news notice) are now in every shipped language.
- **Lab groups with a `%` in the name.** `GET /api/labs/group/:groupName` decoded the name twice and
  answered 500 to any name containing `%`; it now decodes once (found by the API fuzzer).
- **One release channel.** `docs/INSTALL.md` and the README described `current` as a build without the
  PACS, Pathology and ECG rooms. It has included them since 3.0; `advanced` marks the same commit. A
  plugin room shows only on a case with material for it.

## [3.0.0-rc.2] — 2026-10-02

- **Report a problem.** The gear menu's Help & Support has "Report a problem…" and "My reports". A
  report (what happened, what you expected, steps, an optional screenshot, and the technical details
  shown before sending — never case content) goes through Rohy's own server to the Prova test service,
  so nobody needs a Prova login. My reports shows each report's status; a dot marks news. Settings:
  `ROHY_PROVA_URL` (`off` disables), `ROHY_PROVA_INSTALLATION_KEY`, `ROHY_REPORT_KEY_FILE`,
  `ROHY_REPORT_HOST`, `ROHY_REPORT_LABEL`.

## [3.0.0-rc.1] — 2026-09-24

Release candidate 1 of Rohy 3.0, released as the tag `v3.0.RC01` (package version `3.0.0-rc.1`). It is
the 3.0.0-beta.109–120 line as deployed to rohy.lacarm.com on 2026-09-23, unchanged:

- **Per-case rooms.** An educator switches rooms off in the case wizard's Rooms step; a switched-off
  room is hidden and locked on the server, its material kept. Bedside is off by default. Without a
  debrief room, End & Debrief ends on the case summary.
- **The on-call phone on every case.** The lab and radiology stand on every case; the pathologist
  and cardiologist on any case with slides or an ECG. A specialist whose rooms are off is listed
  but does not answer.
- **SQLite hardening.** Bounded retry on SQLITE_BUSY, `BEGIN IMMEDIATE` for writers, WAL from boot.
- **API robustness.** ~50 fuzz-found 500s now answer 400/404/409/502 as they should.
- **Test infrastructure.** A seeded monkey walker, API fuzzing, a 10-minute production check and a
  flake quarantine, all in CI (see the beta.114–120 sections below).

## [3.0.0-beta.120] — 2026-09-23

### Fixed

- **The fuzz job still failed on CI after beta.118, on the same four pathology paths.** The
  requests were `GET`s on POST/PUT/DELETE-only routes: schemathesis's coverage phase probes every
  declared route with the methods it does not declare, and under `/api/plugins/:id/` an unmatched
  method falls through to the content proxy's catch-all, which answers its designed 503 on a
  deployment with no content. A plugin's own routes are now fuzzed only with
  `ROHY_FUZZ_PLUGIN_ROUTES=1`, on a box that has run `npm run setup:content`; CI leaves them out.
  Locally, gated: educator 13,202 of 13,202, student 13,306 of 13,306. The lasting fix is a 405
  from the plugin router for a known path with an unsupported method (not done).

## [3.0.0-beta.119] — 2026-09-23

### Fixed

- **The CI monkey walk reported the plugin content proxy's designed 503.** With no content
  installed (CI never runs `npm run setup:content`), opening PACS asks `/api/plugins/pacs/catalog`,
  which answers 503 `plugin_remote_not_configured` — an honest, pinned answer
  (`plugin-rooms.spec.js`), not a crash. The walker's "no ≥ 500" invariant and its console
  allowlist now make that one exception (`serverErrorAllowed` in `tests/monkey/walker-lib.js`);
  every other 5xx is still a finding. Seed 1790186927161, step 296, replayed clean locally.

## [3.0.0-beta.118] — 2026-09-23

### Fixed

- **The fuzz job failed on its first CI run on four pathology routes** (`/api/plugins/pathology/imports`,
  `/jobs/:id/cancel`, `/assets/:id`, `/assets/:id/calibration`). They answer 503
  `plugin_import_no_library` by design when the deployment has no slide library, CI has none, and
  the fuzzer reports any 5xx. `scripts/fuzz-api.sh` now gives its server an empty library
  directory (`ROHY_PLUGIN_LIBRARY_DIRS`), so the routes are exercised for real: educator 13,505 of
  13,505 and student 13,560 of 13,560 pass locally with it.
- **`POST /settings/log` answered before its `learning_events` dual-write landed**, so a reader that
  trusted the 200 could find no row yet — `learning-events-room-column.test.js` did, once, on a slow
  CI runner. The response now follows the write; a failure to mirror the event is logged and still
  answers 200, as before.

## [3.0.0-beta.117] — 2026-09-23

### Added

- **Flake quarantine.** Playwright: a test whose title carries `@quarantine` is skipped by the
  default projects (`grepInvert`) and runs only in the opt-in `quarantine` project
  (`ROHY_PW_PROJECTS=quarantine`, `npm run test:quarantine`), which CI runs after the gate with
  `continue-on-error` and `PROVA_LABEL=quarantine`. Vitest: `describeQuarantine(name, fn)` in
  `tests/utils/describeQuarantine.js` is a plain `describe` locally; with `ROHY_QUARANTINE=1` (now
  set in the CI `test` job) a failure — or a failed setup hook — is logged as a warning and the
  test is reported skipped. The block uses the `it`/hooks it is handed. Tested for real in
  `tests/server/quarantine.test.js`, which runs a fixture in a child vitest both ways.
- `scripts/check-quarantine.mjs` (lint job, `npm run check:quarantine`): every quarantined test
  must sit under `// QUARANTINED: YYYY-MM-DD` and, on the line directly above it,
  `// PROVA-DEFECT: <url>`; a quarantine older than 30 days, or dated in the future, fails.

### Fixed

- **A fresh database served its first requests in rollback-journal mode.** `dbAdapter.js` is
  written for WAL, but only the audit chain's connection set it, lazily, on the first audited
  write; measured on a fresh test server, `journal_mode` read `delete` after boot and after a
  login. `server/db.js` now switches to WAL at the end of boot, while it is the only connection
  (after the migrations and the pre-migration backup, which are unchanged; non-fatal if the
  filesystem refuses). Existing databases were already WAL. Regression test:
  `tests/server/db-wal-at-boot.test.js`.

### Not quarantined: `users-preferences-merge.test.js` › "persists a language-only PUT"

It failed once on CI (run 35867130955, attempt 1) and could not be reproduced locally: 15 runs of
the file, and 48 fresh servers (4 in parallel) doing the same first PUT and GET, all passed. So it
is not quarantined. What the CI log does show: `expected undefined to be 'it'` — the GET returned
a body with no `language` key, i.e. an error response rather than a stale row — and the test took
1052 ms, the shape of a read that waited out the shared handle's 1000 ms busy timeout. In
rollback-journal mode a reader can fail that way while the other connection commits or switches
the journal; in WAL it cannot. The WAL fix above removes that precondition; the test now asserts
the GET's status with the body as the message, so a recurrence names its cause. A separate, harder
contention was measured and is NOT fixed: 8 users doing concurrent PUT+GET on
`/users/preferences` get some PUTs answered 500 SQLITE_BUSY after ~10-15 s, in either journal
mode.

## [3.0.0-beta.116] — 2026-09-23

### Added

- **A scheduled production check** (`.github/workflows/prod-check.yml`, every 10 minutes and on
  demand). It compares production's `/api/health` version with `package.json` at the `current` tag
  and fails when they differ once the tag is more than 15 minutes old (the tag's commit time stands
  in for when it moved; inside that window a deploy is presumably in flight). Then it runs the
  6-test read-only smoke battery against production through `scripts/smoke-deployed.sh`, posting
  to Prova under `PROVA_LABEL=prod` when the secrets are set and with `--reporter=list` otherwise.
  It installs only Playwright, not the application.
- **Alerting, for now, is one GitHub issue** titled "prod check failing": created on the first
  failure, commented on by later ones, closed by the first passing run. The alert channel is not
  decided; the workflow says where to replace it.
- `npm run check:prod` runs the version comparison locally (`scripts/check-prod-version.mjs`; the
  tag is fetched into `FETCH_HEAD`, never into the local tag). Unit tests in
  `tests/server/check-prod-version.test.js`: same version ok, different inside 15 minutes grace,
  different after that a failure.
- `scripts/smoke-deployed.sh` passes any arguments after the URL to Playwright.

## [3.0.0-beta.115] — 2026-09-23

### Added

- **API fuzzing** (`scripts/fuzz-api.sh`, CI job `fuzz`). Boots an isolated server, mints an
  educator and a student token, and runs schemathesis (pinned 4.28.0) over the generated OpenAPI
  document once per role, 30 examples per operation. Fails on any response ≥ 500, any response
  slower than 5 s, or a server that dies mid-run. Destructive and session-ending routes are
  excluded, each with its reason in the script. Only the `not_a_server_error` check and the
  response-time budget run: the reference has no response schemas and lists only the shared
  statuses, so with `--checks all` the conformance checks fail by construction (measured: 150
  unsupported-method, 140 undocumented-status and 57 rejected-valid-request findings as an
  educator, none of them server errors). `FUZZ_CHECKS=all` still measures them.
- `scripts/fuzz-api-spec.mjs` builds the fuzzer's document: the reference plus an optional
  JSON-object body on every POST/PUT/PATCH, for the fuzzer only, because the reference cannot say
  what a route's body is.

### Fixed

- **A bodiless POST was a 500 on ~40 routes.** Express 5 leaves `req.body` undefined when no parser
  ran, and handlers destructure it. `server/server.js` now defaults it to `{}`, so the handler's own
  400 answers.
- **Six routes stored a missing required field as NULL and answered 500** (SQLITE_CONSTRAINT):
  `POST /cases`, `/master/body-regions`, `/master/scenario-templates`, `/master/lab-tests`,
  `/master/medications` and `/settings/log`. They now answer 400 naming the field (`missingField`
  in `server/routes/_helpers.js`; "missing" means exactly what NOT NULL refuses, so an empty string
  is still accepted).
- **`PUT /cases/:id` on an unknown case answered 200** (an UPDATE of nothing, then a version
  snapshot that failed its foreign key). It is a 404; and without a `name` it is a 400, not a 500.
- **Duplicating an agent template twice answered 500** (UNIQUE `agent_type, name`, which spans
  every tenant and soft-deleted rows). An unnamed copy takes the first free "(Copy N)"; a
  requested name that is taken is a 409.
- **`/proxy/llm` answered an unreachable provider with 500.** It is an upstream failure: 502
  `LLM provider unreachable`.
- **The OpenAPI reference** declares every path parameter (OpenAPI requires it; the fuzzer skipped
  undeclared ones), writes Express's `*splat` as `{splat}`, gives `/` as the server (the paths
  already start with `/api`, so `/api` sent clients to `/api/api/…`), and names the auth cookie
  `rohy_auth`, not `token`.
- Regression tests: `tests/server/fuzz-regressions.test.js`, `tests/server/fuzz-api-spec.test.js`.

### Known, not fixed

- `POST /agents/templates/:id/test-llm` reads the platform LLM settings from a table named
  `config` that no migration creates, so it answers 500 for every template without its own
  provider override. Excluded from the fuzz run with a comment naming the bug; the fix belongs with
  the LLM resolution in `/proxy/llm`.

## [3.0.0-beta.114] — 2026-09-23

### Added

- **A seeded monkey walker** (`tests/monkey/walker.spec.js`, Playwright project `monkey`). It enters a
  live case as a learner — by the `rohy_auth` cookie a real login sets, not the legacy bearer lane —
  and for `MONKEY_MINUTES` (default 2) presses at random: rooms, any visible enabled button (the
  language menu included), text fields, Escape, the phone, scrolls, and resizes between 1280×800 and
  820×1180. After every press it fails on an uncaught exception or unhandled rejection, a
  `console.error` outside a commented allowlist, a response ≥ 500, a blank page, or a room bar that
  differs from the rooms the case offers. Randomness is mulberry32 seeded by `MONKEY_SEED` (printed
  at the start); a failure attaches the seed, the last 20 actions, a screenshot, the trace and the
  video. End & Debrief, sign-out, the settings-menu surfaces and anything that deletes, removes,
  purges, resets or exits are denied by test id and by the translated words in every UI language
  (derived from `src/locales`). Two cases: default rooms, and Bedside on with a pathology
  photograph.
- `npm run test:monkey`; a 2-minute-per-case walk in the CI `e2e` job after the gate run;
  `.github/workflows/nightly.yml` walks 15 minutes per case at 02:00 UTC (`PROVA_LABEL=nightly`).
- Opt-in Playwright projects: `ROHY_PW_PROJECTS=monkey` (or `all`) defines the project, so a bare
  `npx playwright test` — the gate run — never includes it. Opt-in runs write
  `playwright-report-<name>/`, `test-results-<name>/` and their own JUnit file. The Prova key dump
  is now `ROHY_PW_PROJECTS=all npx playwright test --list --reporter=./prova/dump-check-keys.mjs`.
- Prova feature `MONKEY.WALK` (two automated cases).
- Test ids for everything that leaves the case's rooms: `logout` (both sign-out buttons),
  `menu-cases`, `menu-profile`, `menu-settings`, `menu-help`, `menu-lessons`,
  `menu-emotion-analytics`, `menu-oyon-dashboard`, `menu-case-analytics`, `menu-setup`, and
  `room-course` on the room bar's Course button.

### Fixed

- **The PACS room re-opened its study on every render.** The adapter handed the room a new
  `{ log }` object on each render; Radoyon memoises its logger on that object and keys its
  OPENED/CLOSED study effect on the logger, so every host render logged CLOSED_STUDY + OPENED_STUDY
  and those events re-rendered the host — a loop. Found by the walker (`MONKEY_SEED=3`: a learner
  orders a T-spine X-ray, opens PACS): about 95 learning-event batches a second until the per-user
  limiter answered 429, and a page too busy to close. The adapter now passes one wrapper per host
  logger (`eventLoggerFor` in `src/plugins/pacs/index.jsx`). Regression test in
  `tests/client/plugins/pacs-room.test.jsx`.

## [3.0.0-beta.113] — 2026-09-23

### Changed

- **Bedside is off by default.** The immersive 3D room examines the patient too, duplicating the
  Examination room, so for now a case gets it only when an educator switches it on in the Rooms
  step. `server/shared/caseRooms.js` gains `DEFAULT_OFF_ROOMS` (`room3d`) and a second list,
  `config.rooms.enabled`, which only takes default-off rooms (anything else is dropped with a
  warning); `withRoom()` is the one writer that picks the right list and stores nothing at the
  defaults. Existing cases lose the Bedside tab until it is switched on; a running session keeps
  the rooms it started with. Examination findings are still refused only when both rooms are off.
- The Rooms step says why Bedside is off; the case wizard doc describes the default.
- e2e: the on-call phone's every-room test plays its own case with Bedside switched on
  (`createAssignedCase` in `tests/e2e/fixtures/liveCase.js`, which also publishes the case — a new
  case is hidden from students, so the learner's `GET /cases/:id` answered 404).

## [3.0.0-beta.112] — 2026-09-23

### Fixed

- **The Rooms step's OFF switch was invisible.** The admin light theme (`.rohy-admin-light` in
  `index.css`) repaints every `bg-neutral-*` and `bg-white` to the white card surface, so a
  switched-off room's switch was drawn white on white and an educator could not see how to switch
  it back on. The switch now takes its colours inline from the theme's own tokens. A test fails if
  it is drawn with a class the theme repaints again.

## [3.0.0-beta.111] — 2026-09-23

### Added

- **Per-case rooms, in the app.** Educators switch rooms off in a new **Rooms** step of the case
  wizard, appended after Plugins so existing step numbers and deep links stay put. Patient is shown
  locked on. The step says when a switched-off room's material is kept, names the specialists who
  will not answer, and says what End & Debrief does without a debrief room.
- **Hidden rooms.** The room bar shows only the rooms the case keeps (`enabledRooms` in `App.jsx`,
  core rooms included for the first time). `navigateToRoom` will not enter a switched-off room, and
  a restored or stale room falls back to Patient.
- **No debrief room.** With Consultant off, End & Debrief ends the case and opens the case summary
  over the patient room; a **Case summary** button reopens it.
- **The phone rings out.** A specialist the server marks `answers: false` is listed as "No answer".
  A call rings for six seconds and ends in "No answer", and a message screen says they are not
  answering. Nothing is paged or sent, and they do not count toward the phone's reachable tally.
- **Agent context follows the rooms.** An agent given the chart no longer receives lab, radiology
  or examination results from rooms the case switched off.
- New strings in all eight languages; the case wizard doc describes the Rooms step (and now lists
  the Plugins step it was missing).

## [3.0.0-beta.110] — 2026-09-23

### Added

- **Per-case rooms, on the server.** A case can switch rooms off:
  `config.rooms = { disabled: [room key, ...] }` (`server/shared/caseRooms.js`). The list is of
  rooms turned OFF, so every existing and seeded case, and every newly installed plugin room, is on
  with nothing stored. The patient room (`chat`) cannot be switched off. The setting travels in the
  session snapshot, so a running session keeps the rooms it started with.
  - **Saved safely.** `POST`/`PUT /cases` refuse a shape they cannot read, or switching off the
    patient room (400 `invalid_rooms`), and drop an uninstalled room key with a warning.
  - **Locked for learners.** Lab and imaging catalogues and orders, examination findings (refused
    only when both the examination room and the bedside are off) and the discussant (`/proxy/llm`)
    answer 403 `room_disabled` in a switched-off room. Reviewers and above pass, to preview.
  - **Plugin material withheld.** The learner projection drops a switched-off plugin room's whole
    document, so the room cannot light in any client.
  - **The phone rings out.** A specialist whose rooms are all off stays on the phone, but
    `GET /sessions/:id/agents` marks it `answers: false`, and paging, the conversation log and
    `/proxy/llm` answer 409 `no_answer`.

## [3.0.0-beta.109] — 2026-09-23

### Fixed

- **A case with a Pathology room had no pathologist on the phone.** The STEMI case showed Pathology,
  and the phone listed only the laboratory and radiology: those two were the only specialists the
  server attached, whatever the case held. A specialist now stands on a case in one of two ways
  (`standing` in `server/shared/specialties.js`):
  - `always` — the laboratorian and the radiologist, on every case, as before;
  - `with_material` — the pathologist on a case whose config holds a pathology document, the
    cardiologist on one that holds an ECG record.
  The material rule (`hasSpecialtyMaterial`) is "a non-empty document is stored at the room's
  plugin id". That is a superset of both rooms' own gates, which the server cannot run (they live in
  `src/`, which the Docker image does not carry), so wherever the room shows, its specialist is on
  call. A client test pins that relation against the pathology gate's own fixtures.
- The attach now also runs when a case is **saved** (`PUT /cases/:id`), so adding slides puts the
  pathologist on the phone at once; case create, session start and the boot sweep attach as before.
  It only ever adds: removing the slides later leaves the pathologist, who is then removable.
- A specialist that stands on a case cannot be removed from it (409 `standing_specialist`; disable
  it instead), and an educator's own persona of that specialty swaps into its slot. Both now follow
  the per-case rule. `GET /cases/:id/agents` returns `standing` per agent, and the case editor's
  badge and Remove button read it rather than re-deriving it. The badge reads "Always on call" (was
  "On every case"), in all eight languages.

## [3.0.0-beta.108] — 2026-09-23

### Fixed

- **SQLITE_BUSY on the shared database handle.** CI logs showed it failing the phone's
  `GET /sessions/:id/agents` (and it did so before the on-call work too), and it had cost case-code
  stamps, invite claims and standing-specialist attaches. Diagnosed and measured, not assumed:
  - **The handle was not at zero wait.** node-sqlite3 opens every handle with a 1000 ms busy
    timeout, so the long-standing comments saying "no busy_timeout" were wrong. `db.js` now sets it
    explicitly (`DB_BUSY_TIMEOUT_MS = 1000`) so a driver upgrade cannot change it silently.
  - **The common failure is a stale WAL read snapshot, which a timeout cannot fix.** The shared
    handle runs statements in parallel, and the audit chain commits on its own connection. When a
    statement on the shared handle is still reading while the audit connection commits, the next
    write on the shared handle is refused in **0 ms**, whatever the timeout (measured with
    `busy_timeout=5000`). It clears as soon as the read finishes. `dbAdapter.run` now retries a
    write that fails `SQLITE_BUSY`, with bounded backoff (`BUSY_RETRY_DELAYS_MS`, 375 ms in all),
    for every caller. That replaces the three copies in `stampCaseCode`, `claimInviteUse` and
    `standingSpecialists`. Retrying is safe because a statement that failed `SQLITE_BUSY` did not
    run. Transaction control is never retried.
  - **Write transactions open with `BEGIN IMMEDIATE`** (`dbAdapter.transaction()` and the seven
    route-level `BEGIN`s). A deferred transaction that reads and then writes is refused at once when
    the audit connection commits in between; taking the write lock up front makes it wait instead.
  - **The timeout is not raised.** The retry already rides out a lock held past one timeout, and
    raising the timeout would multiply the worst-case stall (6 attempts × timeout) for nothing.

## [3.0.0-beta.107] — 2026-09-23

### Fixed

- **`oncall-phone.spec.js` failed on CI's first run while the app was fine.** On the GPU-less runner,
  the bedside's WebGL scene renders in software and starves the main thread, so Playwright's
  `locator.click()` never finished its scroll-into-view step. The failure screenshot shows the phone
  on screen and uncovered. The spec now presses each control with a real mouse event at its centre
  (`page.mouse.click`, through hit-testing), and gives the box measurement 30 s. It still catches a
  covered button: with the beta.103 bedside bug put back, it fails on "the handset opens from
  room3d".

## [3.0.0-beta.106] — 2026-09-23

### Added

- **The on-call phone joins the test battery.** It had no case in `prova/rohy-cases.yaml`, so the
  release gate knew nothing about it. New feature `ONCALL.PHONE` (core):
  - `.01` (automated): the phone opens and closes from every room in the bar, the bedside included.
  - `.02` (automated): a case nobody set up can reach the lab and radiology.
  - `.03` (manual): the button covers nothing, at desktop and tablet width.

  The automated half is `tests/e2e/oncall-phone.spec.js`. Each room is checked by CLICKING the
  button, because a Playwright click fails when anything is drawn over it. Putting the beta.103
  bedside bug back makes it fail with `… z-30 … intercepts pointer events`. All 79 coverage
  patterns match a real test.

### Fixed

- `prova/validate-catalog.mjs` failed on every catalogue (`doc.map is not a function`) against
  Prova 0.1.2, whose `parseCatalogYaml` now returns `{ header, features }`. It accepts both
  shapes.

## [3.0.0-beta.105] — 2026-09-23

### Fixed

- **The phone could not be reached in the bedside room (beta.103).** Moving the button into the
  shared top bar put it under the immersive bedside: that room is a full-bleed overlay (z-30) over
  an `inert` chat layout, so the button was hidden and unclickable. Over an overlay room the button
  now sits beside the Oyon "Ready" pill, in the host's own chrome row below the room's top bar,
  which is already kept clear of the package's controls (ISSUE-0023). It is shown only in the case
  view: the pill also renders on settings, lessons and analytics, where the handset is not mounted.
- **Focus fell to the page after changing room with the phone open.** The button lives in each
  room's own header, so a room change replaces it; the handset returned focus to the node it
  captured when it opened, which was detached by then. It now reads the button at close time.
- The button and the handset carry `data-testid` hooks (`oncall-phone-button`, `oncall-phone`) for
  the e2e suite. Their accessible names are translated and include a live count.

## [3.0.0-beta.104] — 2026-09-22

### Fixed

Found reviewing beta.102–103.

- **A lab or radiology row on a soft-deleted template could not be repaired.** Runtime hides such a
  row, so the phone had no lab, while the boot sweep counted it, DELETE refused it
  (`standing_specialist`) and a fresh add refused it (`specialty_already_attached`). All three now
  ignore rows whose template is deleted: the sweep re-attaches, and the dead row can be removed.
  (`executeUserPurge` soft-deletes a departing author's templates without touching `case_agents`.)
- **An educator could not use their own lab or radiology persona on a new case.** The default is
  attached at creation and cannot be removed, so adding one's own answered 409. For a standing
  specialty, `POST /cases/:caseId/agents` now **swaps** the persona into the existing slot (enabled
  state and per-case overrides kept), answers 200 `{ id, swapped: true }`, and audits
  `swap_case_agent_template`. Re-adding the persona already there is still 409.
- **A case whose create-time attach failed stayed without its lab and radiology until a reboot.**
  `POST /sessions` now attaches whatever the case is missing before the session starts: idempotent,
  non-fatal.
- **A bad case id widened a one-case attach into a sweep of every case.** node-sqlite3 binds `NaN` as
  `NULL`, which the query read as "all cases". `attachStandingSpecialists({ caseId })` now requires a
  positive integer and throws `TypeError` otherwise; the boot sweep is its own
  `attachStandingSpecialistsToAllCases()`.

## [3.0.0-beta.103] — 2026-09-22

### Fixed

- **The on-call phone covered the monitor.** Its button floated at a fixed spot on the right
  edge and sat on the HR number, cut off by the screen edge. It now lives in the shared top bar
  (`TopBarControls`, new `trailing` slot) after the menu and Logout: the one header every room
  renders, so it is in the same place in the patient room, the lab, radiology, plugin rooms and
  the debrief, and never over a room's content. Sized to the bar's controls (38px, 34px on a
  phone).
- In the patient room the top controls and **End & Debrief** were two absolutely positioned
  corners that collided when the column was narrow; at 1024px End & Debrief covered the phone.
  They are one wrapping row now.

## [3.0.0-beta.102] — 2026-09-22

### Changed

- **The on-call phone is on every case, and every case can ring the lab and radiology.** The phone
  rendered nothing on a case with no specialist attached, and nothing attached one: specialists were
  added by hand in the case editor, and "Add Default Agents" skips them on purpose. So on an
  upgraded install — prod included — the phone was on no case at all.

  - The laboratorian and the radiologist are now **standing** specialists
    (`standing: true` in `server/shared/specialties.js`). `services/standingSpecialists.js`
    attaches them when a case is created (`POST /cases`, settled before the response) and, at boot,
    to every existing case. The sweep is idempotent and never touches a case that already holds one
    — enabled or disabled, from the shipped template or an educator's own. A tenant with no
    specialist template gets nothing rather than another tenant's persona. The pathologist and the
    cardiologist stay opt-in: they only make sense on a case with slides or an ECG.
  - A case without lab or radiology material is fine: the specialist's brief says no findings were
    provided, and they answer that honestly.
  - `DELETE /cases/:caseId/agents/:agentId` answers **409 `standing_specialist`** for a standing
    specialist, because the boot sweep would put it back. **Disable** is the off switch, and the
    sweep leaves a disabled one alone. The case editor hides "Remove" for them and badges them
    "On every case".
  - The phone button now renders in every case session, specialists or not. A case whose educator
    disabled both opens on the "nobody on call" contact list instead of the phone vanishing.

### Fixed

- The attach retries briefly on `SQLITE_BUSY`, like `stampCaseCode` does. The audit chain writes on
  its own connection just before it, and without the retry every case created after the first
  lost its specialists.

## [3.0.0-beta.101] — 2026-09-19

### Fixed

- **Seven cases were being cleared from the release gate by automation that does not cover them.**
  `kind: manual` plus a `covers:` line does NOT keep the human requirement — Prova accepts the
  linked automated pass and the case leaves the missing list. `kind: both` is the kind that needs a
  counting manual pass *and* a counting automated one, and it is the correct encoding for "a machine
  covers part of this, a person still judges the rest".

  `NAV.ROOMS.01`, `CASE.IMAGING.02`, `DEBRIEF.DISCUSS.04`, `I18N.CASE.01`, `CASE.EXAM.03`,
  `SESSION.START.02` and `AUTH.PASSWORD.01` move to `kind: both`. Each has a clause nothing asserts:
  the examination log does not survive a reload (PRV-8), the admin form states no password rule
  (PRV-9), there is no figure toggle inside a case, and whether room labels stay English or anything
  hides behind the room bar is not judged by a machine.

  The gate's core-case shortfall goes 25 → 32 as a result. That is the honest number: those seven
  were never really covered.

## [3.0.0-beta.100] — 2026-09-19

### Added

- **The examination room, and the two persistence cases, automated.** `tests/e2e/gate-exam.spec.js` drives the body map, its aspect and shortcut controls and the examination log; `gate-rooms.spec.js` gains the reload and browser-restart cases. `CASE.EXAM.02` and `AUTH.SESSION.03` move to `kind: automated`; `CASE.EXAM.03`, `SESSION.START.02` and `AUTH.PASSWORD.01` keep `kind: manual` with `covers:`, each for a clause the automation does not settle (see **Found**).
- **`tests/e2e/gate-core.spec.js`** gains the two cases whose `expected` is a server contract wearing a UI description: that a repeated region-and-technique is one row and one increment, and that the client's password mirror predicts the real endpoint password by password, across every boundary the rules name, with each accepted password proved by a real login.
- Seven `data-testid` hooks in the examination room — `exam-aspect-<view>`, `exam-figure`, `exam-shortcut-<region>`, `bodymap-region-<id>`, `exam-technique-<id>` with `data-performed`, `exam-finding`, `exam-log` with `data-entry-count`, and `exam-log-row`. Every alternative selector there is a translated label, and `bodymap-region-*` is an SVG `<polygon>` with no text at all.
- **`tests/e2e/fixtures/liveCase.js`** — entering a running case, the room button, the clock read that waits for `PatientMonitor` to recompute, and `ageSession`/`expectClockMatchesSession`, extracted from `gate-rooms.spec.js` now that two specs need them. Two copies would drift the moment the restore contract changed, and that contract is what both specs depend on.

### Hardened after adversarial review

A second pass (Codex) attacked the automation for coverage it claimed but did not assert. Nine
findings, all acted on:

- **The restart case was testing the wrong credential.** It injected a bearer token into
  `localStorage`, but `AuthService.login()` defaults to `rememberToken = false` — a returning learner
  is authenticated by the `rohy_auth` cookie alone, and `apiClient` prefers a bearer token when one is
  present. The only test that asks whether a learner survives a browser restart was therefore exercising
  the legacy lane and would have stayed green through a regression that stopped honouring the cookie.
  It now carries no token at all.
- **Every clock claim is now measured against the session's own `start_time`**, not against an earlier
  reading of the same clock: `after >= before` is satisfied by a clock that restarted at zero and
  ticked past a small `before`, and by one that is frozen. `ageSession()` runs before the action under
  test, because what separates a surviving clock from one that restarts on every mount is how much of
  the session had already elapsed when the monitor last mounted. Mutating `PatientMonitor` to ignore
  the server anchor now fails all five tests that make a claim about time; before this it failed three,
  and the two that passed were the reason the helper was added.
- **`CASE.EXAM.02` now asserts what is rendered**, not only state attributes: `logCount()` checks the
  drawn `exam-log-row` count against `data-entry-count`, and the "already done" cue is read off the
  button rather than inferred from `data-performed`.
- **The server read no longer races the write.** `usePhysicalExam` posts findings fire-and-forget, so
  the assertion polls and then holds, rather than reading once after an unrelated UI assertion.
- **Password cleanup moved to `afterAll`** and registers each created user *before* the verdict is
  judged — a password the server unexpectedly accepts used to leave an account behind in the shared
  database on exactly the run where something was already wrong. It is not a `finally`, because a
  throwing `finally` would replace the failure that got you there.
- **The body-map case proves a redraw**, comparing region ids across the aspect toggle and clicking a
  posterior region, rather than counting polygons that a view stuck on anterior would also satisfy.
- Four comments asserted things that are not true and were corrected — `storageState` does not carry
  `addInitScript` registrations, `loginAs` prefers the globalSetup cache over a real login, nothing
  reads `sessions.exam_findings_count`, and the PRV-9 note below contradicted itself.

### Fixed in the tests themselves

- **A real flake, found and fixed rather than retried.** The restart case inserted its conversation
  through the API *after* the app had already opened the case. ChatInterface restores from its
  `rohy_chat_history` localStorage copy first and only falls back to `GET /interactions/:session` when
  that copy is absent — so whether the inserted turns survived depended on whether the case's own
  opening exchange had reached localStorage first. It passed alone and failed in a combined run. The
  conversation is now recorded before the browser opens the case, which is both deterministic and the
  truthful shape: a learner who comes back has a history the app itself put there.

### Found

- **PRV-8 (major)** — the examination log empties when the learner leaves the room or reloads, though the server still holds the findings. Measured: 1 entry after the examination, 0 after a room round trip, 0 after a reload, 1 row on the server throughout. `ManikinPanel` holds `examLog` in `useState([])` and nothing rehydrates it from `GET /sessions/:id/exam-findings`. The "already done" marks and the abnormal-region shading go with it. This is the clause that keeps `SESSION.START.02` manual.
- **PRV-9 (minor)** — the admin's create-user form applies no password rule: it neither states it nor refuses before submitting. `UserFormModal.jsx` imports neither half of `src/utils/passwordRules.js`, so a failing password is posted and the only feedback is the server's 400 in a toast. It is minor rather than major because the two rules cannot silently DISAGREE on that screen — with no client check there is only one judge — but the admin still gets a round trip and a raw server string where the form should have stated the rule up front. This is the clause that keeps `AUTH.PASSWORD.01` manual.
- `CASE.EXAM.03`'s second step, switching the figure between the male and female silhouette, **cannot be performed inside a case**: `ManikinPanel` renders a locked indicator once the patient has a sex, and switching the figure away from the patient in front of you would be the bug rather than the feature. The spec asserts the lock instead. The case text still describes the pre-case behaviour and wants amending.

## [3.0.0-beta.99] — 2026-09-19

### Added

- **Test hooks for the learner's chrome, and five more gate-blocked cases automated.** `tests/e2e/gate-rooms.spec.js` drives the room bar, the session clock and the end-of-case confirmation in a real browser. Four cases move to `kind: automated` (NAV.ROOMS.03, MONITOR.VITALS.02, SCENARIO.TIME.02, SESSION.END.02); NAV.ROOMS.01 keeps `kind: manual` because its expected includes "nothing is hidden behind the bar or off the bottom of the screen", which the automation does not judge.
- Three `data-testid` hooks, each replacing a selector that would pass or fail for the wrong reason: `room-navigator`/`room-button-<key>` (room names are translated, and a room's accessible name gains "2 ready" when results land), `session-clock` with `data-elapsed-seconds` (the rendered value is formatted m:ss), and `end-session` with its confirm/cancel buttons (the label is `max-lg:sr-only`, so at tablet width the button has no text at all).

### Note

The spec enters a live case by seeding `rohy_active_session`, the same contract App.jsx restores from, rather than guessing at a Start affordance — the approach `case-lifecycle.spec.js` adopted for the same reason. Reads of the clock wait for it to recompute: `PatientMonitor` holds elapsed time in `useState(0)` and recomputes from a wall-clock anchor on the next tick, so a read taken straight after any room change catches the reset rather than the elapsed time.

## [3.0.0-beta.98] — 2026-09-19

### Added

- **`tests/e2e/gate-core.spec.js`** — five core-tier cases the Prova gate was blocked on, automated at the contract layer. They are driven through the API rather than the UI, following the convention `case-lifecycle.spec.js` states outright: the learner-facing chrome for these has no stable hook, while the contract underneath it does, and the contract is what each case's `expected` describes. `CASE.TREAT.03` and `DEBRIEF.REVIEW.01` move to `kind: automated`, removing them from the gate's manual burden; the other three keep `kind: manual` with `covers:` because the automation covers only part of what the case asks a person to judge.

### Found

- **`turnaround_override` is ignored for default-catalogue labs** (Prova PRV-7). Ordering the same `default_*` lab with `turnaround_override: 0` and with `5` yields an identical `available_at`, and the catalogue advertises a `turnaround_minutes` it never imposes. So "Order instantly" cannot be distinguished from an ordinary order, and an author's delayed-result setting is silently dropped. `CASE.LABS.03` is deliberately left un-automated for this reason — with everything already instant, any assertion would pass without testing the case.

## [3.0.0-beta.97] — 2026-09-19

### Changed

- **CI reads the Prova reporter with a read-only deploy key** instead of a personal access token. `mohsaqr/prova` is private and a job's `GITHUB_TOKEN` is scoped to the repository it runs in, whoever owns the others — so something had to be granted. A deploy key is the least privilege that works: read on exactly one repository, where a PAT carries the whole account. The key is exported for the whole clone because `--filter=blob:none` makes a partial clone and `sparse-checkout` then fetches from the promisor remote; scoping ssh to the clone alone left that second fetch unauthenticated and it failed *after* the clone appeared to succeed.

## [3.0.0-beta.96] — 2026-09-19

### Fixed

- **A bad `PROVA_GIT_TOKEN` turned CI red instead of skipping.** The clone helper added in beta.95 ran under `set -e`, so a rejected credential failed the whole Playwright job — main went red over a token, while saying nothing about the software. A failed clone now degrades exactly like a missing token: it warns loudly on stderr and carries on without the reporter, which is the contract the job already had for forks and secret-less PRs. `GIT_TERMINAL_PROMPT=0` makes a rejected token fail fast rather than block on a terminal that is not there.

## [3.0.0-beta.95] — 2026-09-19

### Fixed

- **CI ran the e2e suite and recorded nothing in Prova, silently.** The `e2e` job is named "Run Playwright and report to Prova" and passes `PROVA_URL`/`PROVA_TOKEN`, but `playwright.config.js` adds the reporter only `if (fs.existsSync('../prova/reporters/playwright.mjs'))` — and the job cloned the `dynajs` and `3D` siblings, never `prova`. The secrets reached a reporter that was never loaded, and a reporter that does not load cannot warn, so the failure was invisible: a green job, a clean log, and no build in Prova. `scripts/clone-prova.sh` now fetches the reporter (blobless sparse clone, one-shot auth header rather than a credential in the remote URL) and skips cleanly without `PROVA_GIT_TOKEN` so forks and secret-less PRs still run.

## [3.0.0-beta.94] — 2026-09-19

### Changed

- **The knowledge axis joins the Prova test battery.** `prova/rohy-cases.yaml` gains four cases under `PERSONA.AGENTS`: three `automated` ones mapping the 17 new end-to-end checks by describe block, and one `manual` case — *"An unbriefed colleague admits what it was not told instead of inventing it"* — with no `covers:`, because the suite can prove the prompt SAYS the agent knows nothing while only a person can judge whether the model honours it rather than back-filling. Coverage moves from 125 to 142 of 161 checks mapped, with no pattern matching nothing.

## [3.0.0-beta.93] — 2026-09-19

### Added

- **`tests/e2e/agent-knowledge.spec.js`** — 17 Playwright tests covering the knowledge axis from the browser to the prompt. The assertions read **the literal system prompt the server sent upstream**: the spec starts its own recording HTTP server and points the platform at it, so what is checked is the real wire payload rather than an intermediate the test built. For `none` it posts a situation carrying the diagnosis, the history and the vitals and asserts that not one string of it reaches the model; for `handover` it asserts the prompt carries the vitals the SERVER read from `session_vitals` and NOT the ones the browser sent.

## [3.0.0-beta.92] — 2026-09-19

### Added

- **A settings screen for what an agent knows.** The case-agent editor gains a block for `config.knowledge`: the scope, whether the expected diagnosis comes with it, and whether the agent is told what the learner has done. Choosing "knows nothing" clears the encounter-record toggle, because an agent told nothing about the patient and then handed the full list of everything ordered is a contradiction the learner cannot see. Thirteen new strings, translated into all nine locales.

### Fixed

- The save handler now **accumulates** into one `config_override` instead of assigning it per agent type. That was safe only while no agent could match two blocks; the knowledge block spans nearly every type, so a discussant now matches two and the second assignment would have silently dropped the first — taking `unlock_trigger` and `show_encounter_record` with it on every save.

### Removed

- The per-case `context_filter` select in the case editor. It was stored and never read — the only consumer in the repo was that select's own `value=`, so an educator could set it, reopen the editor, see it remembered, and have it change nothing.

## [3.0.0-beta.91] — 2026-09-19

### Added

- **One knowledge axis for every persona.** `config.knowledge` — `{ scope, answerKey, record }` — decides what the server puts in an agent's prompt before the conversation starts, per agent per case. `scope` runs `none` → `handover` → `summary` → `history` → `chart`. This builds `docs/design/agent-behaviour-model.md` §4, specified 2026-08-07 and unbuilt since: an agent set to `none` knows only what the learner tells it, so the handoff a learner performs is no longer theatre.
- **A consultant you have to brief.** Setting a consultant to `none` gives it a server-built block that denies every category of knowledge by name and forbids back-filling "what a case like this usually looks like". The learner must present the case.
- **A nurse who has just taken over.** `handover` builds a shift handover server-side: who the patient is, why they presented, and the LAST RECORDED OBSERVATIONS read from `session_vitals` — live values the server read itself, not the browser's.
- For `none` and `handover` the route **drops the client situation** and assembles the block itself, reusing the specialist pattern. An agent that is supposed to know nothing cannot have that enforced by the learner's own browser.

### Fixed

- **The top rung of `context_filter` bundled the answer key.** `full` was the only value that carried the configured results, and it also emitted `### Authoring Expectations` — the expected diagnosis, treatment plan and learning objectives. There was no "knows the chart but not the answer" rung, so the seeded consultant (`context_filter: 'full'`) was handed the diagnosis it was meant to coach the learner towards, and its own prompt said so: *"You have access to the patient's full record."* The answer key is now an explicit `answerKey` flag, off for every shipped persona.
- **A stored differential reached the family member.** `formatLegacyClinicalRecords` emitted `### Differential Diagnosis` and `### Management Plan` unconditionally on the discussion path while the patient path filtered them out by a regex on section titles. The seeded relative sits at the history scope, so any case authored with a stored differential handed it to a relative. Both are now answer-key material, gated in one place for both callers.
- **The discussant shipped a database column name to the model.** Its seeded prompt contained the literal string `when context_filter='full'`. Migration 0063 corrects it and the consultant's full-record claim, matching the whole old prompt so an educator's edits survive.
- **The prompt argued with itself.** The case-context block ended "ask the learner about what they did rather than assuming" while the encounter record appended a few lines later said "Rely on it instead of asking the learner to recall what they did". Both shipped in the same prompt; the contradicting half is gone.
- An agent told to know nothing could still be handed the learner's full action log: the `RECORD_AGENT_TYPES` allowlist says who MAY see the encounter record, and nothing said who DOES. `knowledge.record` now narrows it per agent per case, and the editor turns it off when the scope is set to `none`.
- **The family member read the monitor.** `=== CURRENT VITALS ===` in `buildDebriefingContext` had no agent-type gate of any kind, so the learner's live haemodynamics went to whoever was talking — including the relative, whose scope withholds even the configured vitals. Now gated on the chart scope, like everything else.
- An unrecorded vital sign was rendered into a handover as `EtCO2 0 mmHg` — `Number(null)` is 0, and 0 is finite. A genuine recorded zero still reports; a NULL column no longer invents a value incompatible with life.

### Removed

- `context_filter_override`, read in `discussionService` and `patientTemplate` for a column that exists in no migration. Its unit test passed by hand-feeding a fake row, so it proved the mapping and never the plumbing.
- The `memory_access` verb filter in `AgentService`, whose only branch called `getFilteredNarrative` — a method defined nowhere in the repo. The column reached no runtime object either.

### Note

`config.knowledge` is backfilled onto seeded personas by a key-absent `json_patch` loop in `seedDefaultAgents`, which runs on every boot and never clobbers a stored value — so an upgraded install picks up the shipped defaults without a migration. An agent carrying neither `config.knowledge` nor a backfill keeps its exact previous behaviour: `normalizeKnowledge` maps the legacy `context_filter` column, and `full` still implies the answer key.

## [3.0.0-beta.90] — 2026-09-18

### Fixed

- **Authored dos and don'ts reached no server-built agent.** `buildPersonaBlocks()` lived on the client assembly path, so when persona assembly moved to the server in beta.83 the nurse, consultant, relative and every on-call specialist silently stopped reading `config.dos` / `config.donts` — while the persona editor went on offering the controls for all of them. The seeded nurse has been carrying "Speak up if an order seems unsafe" unread ever since. The helper moves to `server/shared/personaBlocks.js` (the Docker image ships `server/`, not `src/`; the client re-exports it, as `roleAnchor` already did) and `buildAgentPersonaPrompt()` now emits it.
- A specialist's CASE BRIEF is passed to `buildAgentPersonaPrompt()` as its own argument rather than glued onto the authored prompt beforehand, so the order is anchor → persona → dos/donts → brief → situation. The brief stays the last word on what may be disclosed: an educator cannot author a "do" that argues with the disclosure gate and have the model read it afterwards.

### Note

This changes what existing agents say. Every seeded nurse, consultant and relative already stores three do's and three don'ts that have never been read; they take effect on the next turn. All of them reinforce what those personas already say, and the on-call specialists were authored this session with the same fields in mind.

## [3.0.0-beta.89] — 2026-09-18

### Fixed

- **The on-call phone was English-only in every other language.** `src/locales/en/oncall.json` held the whole handset — contacts, thread, call screen, paging status — and the namespace was `{}` in de, es, it, fi, sv, fr and kk. All seven are now translated, and the `AWAITING_TRANSLATION` allowance in `tests/server/locales-integrity.test.js` is deleted rather than raised. `npm run i18n:check` never saw this: it is i18next-parser asserting that every `t()` call has an ENGLISH entry, so an empty namespace passes it.
- Spanish `can_be_paged` read "Puede ser pagado" — *can be paid*. "Paged" was read as "paid". Now "Se puede localizar", matching the phone's own Spanish vocabulary for paging.
- French used `appeler` for both paging a doctor and placing a call, which the phone now puts side by side ("Biper" next to "Appeler {name}"). Paging is `biper` product-wide, so the educator editor and the learner's handset name the same action the same way.
- `oncall.nav_label` is removed. No `t()` call referenced it — a leftover from when the phone button was going to live in the bottom room navigator. `keepRemoved: true` in the parser config means no gate would ever have flagged it.

### Note

These seven passes are machine translations, stamped `machine` in `src/locales/.status/`, and have not had native-clinician review. Each language's least-certain strings are the specialty titles, where every language has a real professional title longer than the contact row allows.

## [3.0.0-beta.88] — 2026-09-18

### Fixed

- **Existing installs kept the old specialist personas.** `seedDefaultAgents` is `INSERT ... WHERE NOT EXISTS` — it adds a seeded row but never updates one already present. So on upgrade the new laboratory specialist arrived while the pathologist, cardiologist and radiologist went on introducing themselves as "the on-call consultant …", with no limit on discussing symptoms, on every install created since beta.83. Their `role_title` is spoken aloud by the ROLE anchor on every single turn. Migration `0062` rewrites the three, matching the FULL old prompt and old role_title so a persona an educator edited in place is left alone and a database that never saw beta.83 matches nothing. The server-composed brief was always correct — it is built per request — so only the stored persona was stale.

## [3.0.0-beta.87] — 2026-09-18

### Added

- **A settings screen for the disclosure gate**, in the case editor's agent overrides: when the specialist will discuss findings (after the student has tried / whenever they ask / never), how many messages first, and whether a visit to the specialty's own room is required. The gate has existed since beta.84 with no UI at all — `grep -rn "disclosure" src/` returned nothing — so every case in the product ran on the shipped default and an educator had no way to change it.
- The two effort controls are disabled rather than hidden outside `after_effort`, so a trip through "whenever they ask" and back does not lose the stored numbers.

### Fixed

- The save rebuilds the disclosure block instead of spreading the stored one forward. A case authored before `requireInterpretation` was removed still carries it, and spreading it into the PUT would make the server refuse the whole save as `invalid_disclosure` — locking an educator out of a case they never mis-authored. Keys the panel does not edit (`voice`, `dos`, `donts`) still survive the round-trip, as the discussant block learned to do in v2.9.101.

## [3.0.0-beta.86] — 2026-09-18

### Changed

- **An on-call specialist is a room expert, not a consultant on the case.** It has read one room's material — the slides, the tracing, the images, the analyser run — and it knows nothing else: not the patient, not their symptoms, not their history, not why they presented. It explains findings and teaches how to look; it never names a diagnosis. The seeded personas say so themselves, and none of them calls itself a consultant any more.
- The brief no longer carries a patient summary. It led with patient name, age, sex and **chief complaint**, which is a symptom — the withholding layer was handing over the very thing it exists to withhold. `caseSummary()` is gone; a brief is now the scope line ("you have not seen the patient…"), the findings for that domain, and the no-diagnosis rule.
- `requireRoomActivity` is **enforced**. Under `after_effort` the learner must have been in the specialty's own room, read from `learning_events.room`, as well as having sent the configured number of messages. The probe only runs when a case asks for it.
- `requireInterpretation` is **removed** from the disclosure config. Whether a free-text turn contains the learner's own interpretation is not something the server can check, and a setting that never fires is worse than no setting. A stored value is now refused on write with a named error instead of being silently ignored.

### Added

- **A laboratory specialist** (`laboratorian`), the fourth specialty: the person who ran and validated the case's tests. Reached from the lab room, briefed from `investigations.labs[]` — each resulted test against its reference interval, with the abnormal flag — and from nothing else; the authoring shortcuts (`preset`, `normal_samples`) stay private. It teaches how to read a result and raises pre-analytical explanations as questions.
- The specialty registry gained `rooms` (core room keys) alongside `pluginIds`, so a specialty whose room is not a plugin — the lab — is expressible, and `roomKeysOf()` / `specialtyTypeForRoom()` answer both "whose room is this" and the room-activity gate from one list. The phone's own room mapping was a second copy and now delegates to it.

### Fixed

- A seeded avatar filename that does not ship (`rb_business_female_04.glb`) would have 404'd silently on the contact row and the 3D head. A test now stats every seeded specialist's avatar.

## [3.0.0-beta.85] — 2026-09-17

### Added

- The on-call phone. A round call icon at the right edge of the case screen — present in every room, clear of the monitor's numbers — opens a handset with three screens: contacts (the case's specialists, with the patient strip and who can be reached), a messaging thread per specialist, and a call. Opening it from a room a specialist owns lands straight in their thread and pages them: the pathology room reaches the pathologist, PACS and the legacy radiology room the radiologist, the ECG room the cardiologist; anywhere else it opens on the contact list, and the back arrow always reaches the whole team.
- A call reuses the platform's own voice: push-to-talk speech recognition as in the patient chat, the reply read aloud in the agent's configured voice, live captions, mute, and typing for a browser without speech recognition. Call turns are stored with the call's id and appear in the thread afterwards, tagged.
- Specialists no longer appear as chat tabs in the patient room; the phone is where they live.

### Known gap

- The `oncall` namespace is English-only in the other locales — the machine pass needs a live server with a working `/api/proxy/llm`. `tests/server/locales-integrity.test.js` declares the allowance (52 keys) so the gap is bounded and visible; delete the entry when the translations land.

## [3.0.0-beta.84] — 2026-09-17

### Added

- The specialist brief, built on the server (`server/services/specialistBrief.js`). An on-call specialist's prompt is the authored persona plus a brief the server composes from the session's case document: a safe clinical frame, and the authored findings for that domain — pathology and ECG rubric findings, PACS report findings, the legacy radiology block — once the disclosure gate opens. The diagnosis never enters the brief. `after_effort` opens at the configured number of learner turns, counted in the database; `on_request` opens with a "share only when asked" instruction; `never` stays shut. `requireRoomActivity` and `requireInterpretation` are carried and logged as not yet enforced.
- A reply guard for specialists: a non-streaming reply has any sentence naming the case's expected or accepted diagnosis removed before it reaches the learner, and a reply that is nothing but the answer becomes a question back. Streaming replies are not guarded and say so in the log.
- `POST /sessions/:id/agents/:type/conversation` accepts `channel` (chat or call) and `call_id`, rejecting anything else with 400 `invalid_channel` / `invalid_call_id`, and resolves `case_agent_id` server-side. GET returns both. The GET also orders by timestamp then id, so turns stored in the same second keep their order.

### Fixed

- A specialist was handed the answer through the back door. The browser's "situation" text is `buildDiscussionCaseContext(activeCase, 'full')` — the whole case, expected diagnosis and every report's interpretation included — and the proxy appended it to the specialist's prompt (37 KB per turn in a real conversation). For a specialist that text is now dropped, and logged; the brief's own summary frames the case.

## [3.0.0-beta.83] — 2026-09-17

### Added

- On-call specialists, the data layer. `server/shared/specialties.js` is the registry — pathologist, cardiologist and radiologist, each its own `agent_type`, with the domain whose case document it reads and its default disclosure gate. Adding a specialty later is one entry here plus one seeded template, not a feature. Three shipped personas are seeded in `server/db.js` with conduct-only prompts: ask what the learner has looked at, teach how to look, never state the diagnosis, and discuss only the findings the server's brief provides.
- Migration `0061_oncall_specialists.sql` (additive): `agent_conversations` gains `channel` (chat or call, enforced in code — SQLite cannot add a CHECK through ALTER), `call_id` and `case_agent_id`; `llm_request_log` gains `agent_type` and `case_agent_id`.

### Changed

- A learner is no longer sent a team agent's authored prompt. `GET /sessions/:id/agents` and `GET /cases/:id/agents` withhold it for every type the browser does not assemble itself (patient and discussant), the same allow list the template library already used. The session route also returns `case_agent_id` and `agent_template_id`, and hides an agent whose template was soft-deleted so the list agrees with the proxy.
- "Add default agents" no longer attaches the specialists — they are a deliberate per-case choice. Attaching a second specialist of the same specialty is refused (409 `specialty_already_attached`), as is retyping an attached template into or out of a specialty (409 `specialty_retype_attached`), because agent state, conversations and chat tabs are keyed by agent type.
- Disclosure overrides are validated on write: 400 `invalid_disclosure`, `invalid_config_override` or `disclosure_not_applicable`.

### Fixed

- `/proxy/llm` wrote no tenant to `llm_request_log`, so every row took the column default of 1. Requests now log the real tenant, plus the agent type and case agent they spoke as.

## [3.0.0-beta.82] — 2026-09-17

### Fixed

- Learner reads of a case carried plugin answer keys that `learnerOmit` could not reach. `omitPath` walked dotted object paths only and returned early on an array, so the PACS document — `{version, worklist[]}` — kept every study's `rubric` and the full text of reports the author had marked *not released* in the payload sent to a student's browser; the room hid them client-side, devtools did not. Strip rules now accept an array step (`worklist[].rubric`), and a new `learnerOmitWhen` rule removes named fields when a condition on the same object holds (`report` fields when `released: false`, matching `readEntry`, where an absent flag means released). Both rules are declared in the manifest, parsed once by `parseDocumentPath`, and applied for every role below reviewer.

## [3.0.0-beta.81] — 2026-09-17

### Fixed

- `oyon-typing.spec.js` waited for the first typing-event upload and expected keystrokes in it. The event transport also flushes on a 2-second timer, so under CI's timing the episode's lone "start" event was uploaded by itself while onboarding dialogs were still being dismissed (CI failed on beta.80). The test now waits for the upload that contains the keystrokes.

## [3.0.0-beta.80] — 2026-09-17

### Fixed

- The analytics journey test counted typing and voice state events per batch and treated a batch holding both kinds as an error. The event transport batches by time, not modality, so under CI's timing a message sent just before a voice turn shared a batch with it, and the voice count fell short (CI failed on beta.79). Events are now counted one by one, and every sent event must be stored with none refused by consent.

## [3.0.0-beta.79] — 2026-09-17

### Changed

- Regenerated the API and configuration reference for the terms-of-use routes (line numbers, and `ROHY_DISABLE_AUTH_RATE_LIMIT` now also read by `terms-routes.js`).

## [3.0.0-beta.78] — 2026-09-17

### Added

- `tests/e2e/terms-of-use.spec.js` checks, in the browser:
  - the agreement is readable from the login screen;
  - with acceptance required, a learner cannot reach Rohy without accepting, and declining signs out;
  - reading to the end and agreeing opens Rohy, and the step does not return;
  - the admin editor shows the adoption count.
- Prova catalogue: `TERMS.ACCEPT.01`.

## [3.0.0-beta.77] — 2026-09-17

### Added

- **Terms of use in the app**, ported from chatoyon+'s licence gate:
  - **Sign-in step.** When an admin requires acceptance, a person who has not accepted the current version meets a full page after signing in; Rohy does not open behind it. The tick box unlocks after reading to the end. Choices are Decline and sign out, or Agree and continue. A version published while the page is open is shown instead of being accepted blindly.
  - **Public page.** A Terms of use link under the login card opens the agreement before signing in.
  - **Admin editor.** Settings → Platform → Users → Terms of use: require acceptance, title, version, text (with a copy of the default to edit, and a preview), and how many active accounts have accepted.
  - **Languages.** Interface text is in all eight languages. The agreement itself is shown as the administrator writes it.
- **Login footer** now names the Carm Research License v1.4, matching the repository's `LICENSE` (it said v1.0).

## [3.0.0-beta.76] — 2026-09-17

### Added

- **Terms of use, server side** (migration 0060). The agreement lives in platform settings: a title, a body, a version, and whether acceptance is required. It is **off by default**, and the default text is the draft modelled on chatoyon+'s, kept in `server/shared/terms.js`.
  - `GET /api/terms` serves it publicly, so it can be read before signing in.
  - `GET /api/terms/status` tells a signed-in person whether they must accept the current version.
  - `POST /api/terms/accept` records an acceptance once per person per version. It snapshots the exact text, time, IP address and browser, and writes an audit entry. It refuses (409) a version other than the current one, so nobody is recorded as accepting text they did not see.
  - Admins read and edit it at `/api/platform-settings/terms`, which validates and audits edits and reports how many active accounts have accepted.

## [3.0.0-beta.75] — 2026-09-17

### Removed

- **The first-time Oyon consent card from beta.73 is withdrawn** (never deployed). Rohy shows no consent pop-ups: Oyon measurement is opt-in, turned on by the learner, and consent is carried by a terms-of-use agreement and by researchers' own agreements. The decision and the plan are in `docs/design/oyon-licence-agreement.md`. A draft agreement, modelled on chatoyon+'s, is in `docs/design/rohy-terms-of-use-draft.md`.

## [3.0.0-beta.74] — 2026-09-17

### Fixed

- **The browser tests' built-in admin and student accounts answer the Oyon consent question in global setup.** Since beta.73 an account that has never answered is asked with a modal card, which covered every screen those tests drive; the full Playwright run failed across the auth, multi-tab, tablet-layout and signal-analytics specs. The accounts now record "no", which keeps their earlier behaviour (capture off). The Oyon specs still set their own consent. Full suite: 127 passed, 14 skipped.

## [3.0.0-beta.73] — 2026-09-17

### Fixed

- **An account that has never answered the Oyon consent question is now asked.** Found on production: an admin switched Oyon Voice on, talked to the patient, and nothing was captured. Capture needs the person's own consent, and the only place a never-answered person was asked is the welcome page. Admins never see it (they get the platform setup wizard), and the consent card asked only people who had already said yes. The card now also asks anyone who has never answered and has no welcome page coming, with first-time wording in all eight languages. That wording names the camera, since agreeing covers it, and drops the "keeps your existing choice" note. Declining is still an answer and is not re-asked; anyone who has not finished the welcome page is still asked there. Once they agree, capture starts on the same page (beta.70).
- `tests/e2e/oyon-consent-first-ask.spec.js` proves it on a fresh admin with Voice on: the card appears and names the microphone, agreeing records the tenant's contract, a typed message is captured without a reload, and a reload does not bring the card back. Prova catalogue: `OYON.CONSENT.02`.

## [3.0.0-beta.72] — 2026-09-17

### Changed

- `oyon-analytics-journey.spec.js` now matches what real capture records. A session started from the chat is labelled with the learner's username (the chat sets `student_name` from it), and the fake microphone's tone guarantees Turn start and Turn end states but not Speech. With PRV-5 (beta.70) and PRV-6 (beta.71) fixed, all four journey tests pass.

## [3.0.0-beta.71] — 2026-09-17

### Fixed

- **Every message is captured, not only the first on a page** (Prova PRV-6). Sending a message finalizes Oyon's typing episode and removes the adapter's listeners, but the chat only attached the adapter on mount or a tab switch — so nothing started the next episode, and a whole session yielded typing analytics for one message. The chat now starts a new episode once a sent message has cleared the composer. It waits for the box to be empty because the adapter takes the box's length as its baseline; attaching earlier would read the next keystroke as deleting the whole previous message. Regression lock in `ChatInterface.behavior.test.jsx`.

## [3.0.0-beta.70] — 2026-09-17

### Fixed

- **Typing and voice capture start as soon as a learner accepts the consent prompt, without a reload** (Prova PRV-5). The signal gate read the learner's consent once, when the page loaded, and nothing told it when the choice changed. Every new learner completes the welcome page (camera-only consent) and then accepts the prompt that names typing and voice, so no new learner's first session produced typing or voice data. Every surface that records a consent choice — the prompt, Settings → Oyon, the welcome page — now announces the change once it is saved (`OYON_CONSENT_CHANGED_EVENT`), and the gate reads consent again. Found by the new analytics journey test; regression lock in `useOyonSignalGate.test.jsx`.

## [3.0.0-beta.69] — 2026-09-17

### Added

- **`tests/e2e/oyon-analytics-journey.spec.js`: the whole typing and voice analytics journey on real capture.** A brand-new learner completes the welcome page, accepts the consent prompt, types two messages (a typo fixed with backspace, a pause mid-message) and speaks one voice turn on the fake microphone. An admin then opens Learning Analytics filtered to that learner, and the test checks that Text and Voice count exactly what the server stored during capture, that the writing process is drawn with bursts that agree with Oyon, and that the Typing and Voice networks are built from that learner's own states. It runs in the `chromium-voice` project.
- Prova catalogue: feature `ANALYTICS.SIGNALS`. Case `.01` is the journey (`kind: both`); case `.02` covers the seeded cohort-figures spec.

## [3.0.0-beta.68] — 2026-09-16

### Changed

- **Signal-analytics end-to-end data looks like real use.** The seeded typing episodes and voice turns in `tests/e2e/oyon-signal-analytics.spec.js` had identical values per turn, which drew flat lines and identical bars. They now vary speed, pauses, pause locations, bursts, turn length, silences and pitch, and the writing-process message has an uneven rhythm with a typo fixed on the spot. Every asserted figure was recomputed by hand and the assertions stay pointed at the two honesty rules: the cohort speed (172) differs from the pooled one (150), so each learner counts once; the speaking share (56%) would read 55% if the unmeasurable turn leaked in.
- The spec now photographs the whole Text and Voice tabs and both network sources by growing the viewport to the dashboard's scroll height, and checks the Text tab at phone width for sideways overflow.

## [3.0.0-beta.67] — 2026-09-16

### Fixed

- **Network pages show whole state names.** A long state such as "Patient speaking" was cut to "Patient spe…" in its node and in the centrality chart. Nodes now break a two-word name onto two lines at the space that balances them, and shorten only a single word that still does not fit (the node's tooltip always has the full name). The centrality and state-frequency charts size their label column to the longest name, and the state-distribution legend no longer clips.
- **Centrality measure labels read "In-strength", "Out-strength", "Closeness", "Betweenness"** instead of "Sna.m in strength". The beta-era regression lock tested the bare keys, but the charts pass namespaced ones (`courses:sna.m_in_strength`), which the translation shim did not resolve; it now looks up the bare key too, and a new regression lock tests the keys as the charts pass them.
- The centrality table's first column is headed "State" for state sources (Typing, Voice, emotions, rooms, gaze) instead of "Verb".

## [3.0.0-beta.66] — 2026-09-16

### Changed

- **The Text and Voice tabs look like the rest of Learning Analytics.** Their headline figures are the dashboard's own stat cards — icon, label, large value — in an even grid (four across for Text, five for Voice) instead of small grey boxes clustered at the left. Each card shows the median large with its unit, and the interquartile range plus a plain-words hint underneath ("IQR 152–192 · active typing time"). Sections are the dashboard's panels, the scope note carries an info icon, and tables share the Time-on-task table's spacing.
- **Less dead space.** The pause histograms fill their panels and sit side by side on wide screens (keystroke pauses next to where learners pause; voice pauses next to the unmeasurable turns). The writing-process charts are a two-by-two grid; the four voice trend panels are shorter and sit two (or four) across.
- **Turns that could not be measured** now open with a coverage bar ("8 of 9 turns measured"), and an unmeasurable turn in the time-composition chart says so beside its bar.
- **Writing process opens on a message it can draw.** A message stored as a summary only (no edit-by-edit series) is marked "summary only" in the picker and shows one plain note instead of four "not drawable" cards; the picker defaults to the newest message that has a series.
- The tabs reflow to one column at phone width without pushing the page sideways.

## [3.0.0-beta.65] — 2026-09-16

### Changed

- **Text and Voice charts draw at their real size.** Every chart on the Text and Voice tabs used a fixed drawing box stretched to the panel's width, so its labels grew with the screen — huge in the voice trend panels, tiny in narrow charts. They now measure the space they have and draw in real pixels, so axis and label text stays at 11 px on a phone and on a wide monitor.
- **Rounded axes with units.** Value axes pick round steps and print only the decimals the step needs, with the unit on the tick: "0% 50% 100%" instead of "0.0 50.0", "160 Hz", "0.5 s". The voice trend panels number their turns along the x axis; the turn-composition chart has a seconds axis and labels speech and pause spans inside the bar when they fit; silence after speaking has its own texture, so the two silences are not told apart by shade alone.
- The burst strip marks deletions with their own legend entry, and the keystroke-interval histogram prints each bar's count.
- What the charts show is unchanged: no gap is bridged, an unmeasurable turn stays hollow, residuals and retention caps are still disclosed.

## [3.0.0-beta.64] — 2026-09-16

### Changed

- The Learning Analytics dashboard's stat card, metric grid and panel now live in one shared module (`src/components/analytics/ui/DashboardCards.jsx`) instead of inside `TnaDashboardV2.jsx`, so other analytics views can draw with the same pieces. The landing cards and the stat cards were the same component twice and are now one. A panel can carry a one-line description under its title. No visual change to the existing tabs.

## [3.0.0-beta.63] — 2026-09-16

### Fixed

- The static SQL-injection guard flagged the signal-events count query added in beta.57. The interpolated `whereSql` is built by `buildSignalWindowsWhere` from fixed fragments with every value bound as `?`, so the line is added to the guard's line-specific allowlist with that justification, as the guard prescribes.

## [3.0.0-beta.62] — 2026-09-16

### Fixed

- **The voice consent card says what is actually kept.** It said pitch, loudness and pauses were "measured moment by moment", which implied a continuous recording of the voice over time. What is stored is a summary for each turn, and — since beta.57 — when within the turn the learner speaks or falls silent. The item now says exactly that, in all eight languages (en, de, es, fi, fr, it, kk, sv) and the pseudo-locale. The contract version is unchanged: the new wording describes less than the old one did, not more.

## [3.0.0-beta.61] — 2026-09-16

### Added

- **Turns in one session, on the Voice tab.** Pick a learner and a session to see how their speaking changed from turn to turn — speaking share, median pitch, pauses per minute and mean speech run — and where each turn's time went: silence before speaking, speech, pauses, silence after, and patient playback. Ported from Oyon's Analyze · Voice page with its derivations unchanged. A turn with no value leaves a gap the line never bridges; a turn Oyon could not measure reliably is drawn hollow and never quoted as the "latest" figure; a turn whose parts do not add up shows the residual rather than being stretched to fit.
- Oyon's other voice charts — speech timeline, loudness envelope, pitch contour — are deliberately not included: they need a per-frame series that Oyon's capture library does not send, only its own test page records.

## [3.0.0-beta.60] — 2026-09-16

### Added

- **Writing process on the Text tab.** Pick a learner and one of their messages to see Oyon's four writing-process charts for it: **Progression** (where each edit happened over time — a drop below the leading edge is a jump back to revise), **Production curve** (message length after every edit against the mean rate), **Pause-length distribution** (keystroke intervals on a log scale, with the pause threshold the counts were cut at) and **Burst strip** (runs of typing ended by a pause or by a revision, rebuilt from the stored edits and checked against Oyon's reported counts). Ported from Oyon's Analyze · Typing page with its maths unchanged; drawn in the Okabe-Ito palette, with every edit type also told apart by shape.
- **More cohort figures on the Text tab:** where learners pause (mid-word, between words, sentences or paragraphs), the share of typed text kept in the message, and the share of bursts ended by revising — each learner counting once.
- `typingChartMath.test.js`, ported from Oyon, including its check that the rebuilt bursts agree with the real aggregator on 200 seeded episodes; a browser test that stores a window produced by Oyon's own aggregator and checks the charts, the burst agreement and the stored pause threshold on screen.

### Fixed

- **Signal windows keep Oyon's `quality` block** (migration 0059, `oyon_signal_windows.quality_json`). Ingest stored the typing measurements and dropped the block that says what they mean — the pause threshold and whether a per-edit series hit its retention cap. Windows stored earlier read back with `quality: null`, and the charts say they are using Oyon's default threshold.

## [3.0.0-beta.59] — 2026-09-16

### Fixed

- **Long messages no longer lose their typing data.** A typing window keeps one keystroke interval and one revision location per edit, about 107 bytes each, and the ingest refused any window over 20 KB — so every message longer than about 180 keystrokes was rejected, along with everything else in its batch. Typing windows now have their own 240 KB ceiling, and the client caps retained edits at 2000 per message (`TYPING_MAX_INTERVALS`), which holds the largest window at about 214 KB — under the server's 256 KB body limit. Past the cap Oyon flags the window truncated; its counts and rates still cover the whole message. Sizes were measured with Oyon's own aggregator, and a regression test posts the largest window the client can produce.

## [3.0.0-beta.58] — 2026-09-16

### Added

- **Typing and Voice in the Source dropdown** of Network, Patterns, Process Map and Clusters, beside Activity, Emotions, Locations and Gaze targets. Each builds one sequence per capture from the stored state log — insert, pause, delete, send; speech, silence, pause, patient speaking — under the same course, case, student and date filters, with stat cards for sequences, actions and states. Two rules follow Oyon's own Dynamics view: sequences are never joined across captures (that would invent a transition), and consecutive repeats are kept, because insert → insert is fluent typing rather than a repeated sample.
- `signalEventSequences.test.js` (per-capture chaining as a regression lock, repeats kept, order invariance) and two browser tests that seed two learners' state logs through the real ingest and check the network's sequence, action and state counts on screen.

## [3.0.0-beta.57] — 2026-09-16

### Added

- **Oyon's typing and voice state log is stored** (migration 0058, `oyon_signal_events`). Windows summarise a message or a turn; sequence analysis needs the states themselves, in order — insert, pause, delete, submit; speech, silence, pause. Oyon's capture already produced that log and Rohy discarded it. `useSignalCapture` now batches it (50 events or 2 s, flushed when capture stops) to `POST /api/addons/oyon/signal-events`, and educators read it from `GET /api/addons/oyon/signal-events`. This is the data the Network, Patterns, Process Map and Clusters tabs will use for typing and voice.
- The ingest applies the window rules per event: only the session owner writes, consent must be granted, and the accepted contract must name the modality (typing v2, voice v3) — anything else is dropped and counted. `detail` keeps only offset, length, edit kind and playback phase, so a client cannot store anything else, text included. Retried batches store nothing twice.

### Fixed

- **Each signal capture now has its own `capture_id`.** Rohy started captures without one, and Oyon does not generate it. Windows did not need it; the event log does, because its position counter restarts at 0 on every capture — without an id, a second capture in a session would collide with the first and be dropped as a retry.

## [3.0.0-beta.56] — 2026-09-16

### Added

- **Text and Voice tabs in Learning Analytics.** Stored Oyon typing episodes and voice turns, aggregated across the dashboard's course, case, student and date filters: cohort figures (median of per-learner medians, so each learner counts once, with the interquartile range), a pause-length chart, and breakdowns by learner, case and session. Voice turns Oyon marked as unmeasurable are counted and explained, and kept out of every figure.
- `src/components/analytics/signals/signalAnalytics.test.js` (quantiles checked against R type 7, per-learner weighting, exclusion of unmeasurable turns) and `tests/e2e/oyon-signal-analytics.spec.js`, which seeds two learners through the real consent and ingest path and reads the figures off the screen.

## [3.0.0-beta.55] — 2026-09-16

### Added

- **Oyon voice capture.** When a learner who has accepted consent v3 speaks to the patient in voice mode, Oyon measures the turn — pitch, loudness, pauses, spectral shape and speech activity — and stores those measurements, never the recording. Three gates, none defaulted: the tenant's new **Voice** switch in Settings → Oyon (off by default), the learner's v3 contract, and a learner-initiated voice turn.
- `tests/e2e/oyon-voice.spec.js`, under a new `chromium-voice` Playwright project with a fake microphone (plain headless Chromium refuses `getUserMedia`, measured). It asserts a v3 learner's turn is stored **and that the speech detector actually ran**, that nothing leaves for a third-party CDN, that no raw audio is sent, and that a v2 learner has nothing captured.

### Fixed

- **The Silero speech detector now runs.** Voice stored windows from the start, but four separate defects kept the detector off, each silently — every window reported `vad_coverage: 0`, `speech_ratio: 0` and `poor_vad_coverage`, and nothing logged an error:
  1. Rohy never set `vadEnabled: true`; unset, Oyon's worker runs DSP-only.
  2. `onnxruntime-web` is aliased to a stub to keep ~48.7 MB out of the bundle, justified by "voice is disabled, so the VAD never runs". The stub now loads the **real** runtime at run time — but only inside a Web Worker — from the vendored copy this server already serves for the camera. The alias, and its size saving, are unchanged; a normal page load still fetches no ONNX (verified).
  3. Asset URLs doubled to `/api/api/…`: `apiUrl()` already prepends `/api`.
  4. Given only the runtime directory, onnxruntime-web 1.27.0 requests JSEP glue that `download-models.sh` never installs. The single-threaded simd pair is now named explicitly.
- **The detector loads from this server, not from GitHub and jsDelivr.** Oyon's defaults fetch the model from `raw.githubusercontent.com` and the runtime from `cdn.jsdelivr.net`, in the learner's browser, on every voice turn — sending learner traffic to both and failing outright on air-gapped installs.

### Notes for reviewers

Rohy's speech recognition is the browser's `SpeechRecognition`, which captures internally and exposes no `MediaStream`, so there is no single microphone owner to share. Oyon opens its own measurement stream for the length of the learner's turn and releases it when listening stops. The turn starts inside the click handler, because Chrome suspends an `AudioContext` created outside a user gesture. Only the conversation with the **patient** is measured — the consent card says "while you speak to the patient" — so the debrief is deliberately not captured.

## [3.0.0-beta.54] — 2026-09-16

### Fixed

- **Typing capture records on every device, not just the one where the learner consented.** The session consent row took `accepted_version` from the request body, which the client filled from `localStorage`. A learner who accepted v2 on one machine and opened Rohy on another sent nothing, was recorded as v1, and had every typing window dropped as `consent_blocked` — while the client gate, which reads server preferences, kept capturing. Nothing on either side reported it. The server now reads the version from its own record (`user_preferences.onboarding_settings`), which follows the user and is written only by the surfaces that display each contract. This also stops a client from claiming a contract the learner never saw.
- **Turning voice on no longer stops typing.** The client signal gate compared the learner's contract against the tenant's required version as a whole. Since that version is the newest any enabled modality needs, enabling voice raised it to v3 and closed the gate for every learner on v2 — although v2 names typing and the server would still accept it. The gate now passes through exactly the modalities the accepted contract names, mirroring the server.

### Added

- `tests/e2e/oyon-typing.spec.js`: a learner holding consent v2 types in the patient composer and the server stores a typing window; a learner on the camera-only contract has nothing captured. It also asserts the consent card's promise — the posted payload contains the rhythm, never the words.
- The e2e server now runs with `OYON_ENABLED=1`, so the battery covers the capture learners actually get. The full suite stays green (115 passed, 0 failed).

### Notes for reviewers

Typing had been fully wired for months without producing a row, and every unit test of each piece passed throughout. The end-to-end spec is the first test that exercises the whole path — which is how the cross-device failure was found.

## [3.0.0-beta.53] — 2026-09-16

### Fixed

- **Accepting Oyon consent v2 no longer authorizes microphone capture.** The v2 card lists typing, interaction and discourse, but the server's v2 set also held `voice` and `ai_assist` — so a learner accepting it was, server-side, agreeing to audio capture from a card that never mentions audio. Latent only because the client forced voice off. Each modality now maps to the OLDEST contract that names it: typing, interaction and discourse need v2; voice and ai_assist need the new **`oyon-consent-v3`**, whose card names the microphone.
- **The student first-run card records the consent it shows.** Its checkbox reads "Allow camera-based emotion capture during my sessions" and is pre-checked, but it recorded the tenant's ADVERTISED version. A student who clicked Start without unticking it was stored as consenting to keystroke dynamics — and, with voice on, to the microphone. It now records camera-only (v1) in both the server row and the local mirror. This also unblocks typing: a student who finishes first-run now holds v1, which is exactly the state the upgrade prompt exists to ask about.
- **A tenant asks for the contract its enabled modalities need.** `/config` derived nothing and returned a stored constant, so a tenant with voice on would have asked for v2 and silently refused every voice window. The required version is now computed from the modalities switched on.
- **The server enforces "the audio recording is not kept".** Oyon's raw-media denylist names video and image fields and no audio field. Voice windows carrying `waveform`, `pcm`, `raw_audio` and similar are now refused with `oyon_raw_audio_forbidden`.

### Added

- Migration `0057`: `oyon_settings.voice_enabled` (default off — it gates microphone hardware) and `ai_assist_enabled` turned off, because Rohy has no AI-suggestion cycle to report and the flag would otherwise raise every tenant's required contract to v3. `ensureSettings` names both flags explicitly, since the migration's `UPDATE` cannot reach a tenant created afterwards.
- Consent-card strings for voice and AI assistance in all eight languages, with a voice-specific note: voice keeps a per-frame series of measurements, so the typing-era "only summaries are stored" would be untrue.

### Notes for reviewers

None of these were caught by the existing 375 Oyon tests — each is now locked, and each lock was verified to fail against its reverted fix. The status sidecars mark the new translations `machine`, unreviewed.

## [3.0.0-beta.52] — 2026-09-16

### Fixed

- **Regenerated the API reference** after the beta.51 change to `server/routes/plugins-routes.js`. The drift is line numbers only (the rewritten 503 added twelve lines, moving three route citations), but `docs/reference/**` is generated and gated, so it has to move with the source.

### Notes for reviewers

The repo rule is that touching `server/routes/*` means running the matching `docs:gen:*` and committing the regenerated reference **in the same change**. I split it across two, and the Docs workflow caught it — which is what that gate is for.

## [3.0.0-beta.51] — 2026-09-16

### Fixed

- **The plugin CATALOGUE route now gives the same honest 503 as the content proxy (QA-0025, second call site).** The beta.37 rewording landed on the content proxy and missed `GET /api/plugins/:id/catalog`, which kept the old sentence — *"No remote origin is configured for plugin 'pacs'. Set ROHY_PLUGIN_ORIGINS."* That is the route a plugin ROOM calls first, so it is the message an operator actually meets, and it sent them after a variable they did not need while the learner sat in an empty workstation.

### Changed

- `tests/e2e/plugin-rooms.spec.js` treats "no plugin content installed" as the legitimate deployment state it is. `server/plugin-content/` is gitignored and built by `npm run setup:content`, which neither CI nor the Dockerfile runs; the checks that need real content skip themselves, and the ones that hold either way (the message, the non-oracle, auth) always run.

### Notes for reviewers

The miss survived because the only test covering that message probed the content proxy. There is now a sibling lock on the catalogue route in `tests/server/plugin-starter-content.test.js`, verified to fail against the un-fixed server.

Found by the new CI e2e job on its first real run — CI has no plugin content, so it exercised a path no local run does.

## [3.0.0-beta.50] — 2026-09-16

### Fixed

- **`playwright.smoke.config.js` is linted with node globals.** `eslint.config.js` listed `playwright.config.js` by exact name in both of its node-globals blocks, so the new smoke config got browser globals only and every `process.env` read was a `no-undef` error — 4 errors, which failed the Lint job and skipped every job that needs it. Both entries are now the glob `playwright*.config.js`, so the next config is covered too.

### Notes for reviewers

The failure was missed locally by reading the wrong line of ESLint's summary. `0 errors and 15 warnings potentially fixable with the --fix option` counts what `--fix` could repair; the real total is the line above it, `✖ 262 problems (4 errors, 258 warnings)`. Check the `✖` line, or just the exit code.

## [3.0.0-beta.49] — 2026-09-16

### Fixed

- **`test-results.smoke.junit.xml` is gitignored**, alongside the e2e JUnit artifact it mirrors. Left tracked, a single smoke run would make `git status --porcelain` non-empty, and Prova's gate counts a result only when the build is clean — so running the deployed smoke would have quietly stopped the next e2e run from counting.

## [3.0.0-beta.48] — 2026-09-16

### Added

- **Nine machine-checked contracts are now named cases** rather than unattributed assertions: the cookie/CSRF session lane, who may register, the role matrix, tenant isolation, what the plugin content route gives away, the text-to-speech wire contract, alarm acknowledgement, agent-template editing and the clinical note. All are `kind: automated`, so they cost a tester nothing and are satisfied by the suite that already runs.
- `DEBRIEF.REVIEW.02`, `CASE.LABS.02` and `AUTHOR.VISIBILITY.01` become `kind: both` — the machine now checks the contract, a person still judges the surface.

### Notes for reviewers

Automated checks mapped to a case went from **68 of 123** to **112 of 127**. Coverage patterns went from 32 to 55, every one verified against a real check key by `prova/check-coverage-links.mjs`.

The point is not the number. An assertion no case claims is invisible to the battery: nobody reading Prova can tell whether tenancy isolation is guarded or simply untested. Naming them makes the catalogue describe what is actually checked.

## [3.0.0-beta.47] — 2026-09-16

### Added

- **A read-only smoke battery for a DEPLOYED build**, so an update is verified and recorded rather than eyeballed: `npm run test:smoke https://host` (`scripts/smoke-deployed.sh`, `playwright.smoke.config.js`, `tests/smoke/`). It checks that the instance is alive and names its version, that the database answers and migrations are applied, that the application shell and its assets actually load, and that protected endpoints refuse an anonymous caller.
- **`scripts/post-verify-rohy.sh` runs it after `tech-test.sh`**, so `bin/rohy-update apply` exercises it on every upgrade.

### Notes for reviewers

Every check in `tests/smoke/` is read-only and unauthenticated — it never logs in, never writes, and never touches case or learner data. That is what makes it safe to aim at production, which the e2e suite is not and must never be.

Two things that would otherwise be silently wrong:

- **The build is read from the TARGET's `/api/health`**, not from the working copy. Otherwise the Prova reporter falls back to the local `package.json` and attributes a remote deployment's results to whatever version this checkout happens to sit on.
- **Every path in the smoke is relative and the base URL carries a trailing slash.** The deploy hub verifies path-prefixed targets (`https://host/rohy`), and `new URL('/api/health', 'https://host/rohy')` resolves to `https://host/api/health` — the prefix is dropped and the smoke silently checks the wrong application.

The hook is opt-in (it runs only with `PROVA_URL` + `PROVA_TOKEN`) and non-blocking by default, because `rohy-update` rolls back on a failing post-verify and a new check should not start reverting deploys on day one. Set `ROHY_SMOKE_BLOCKING=1` to make it a gate.

## [3.0.0-beta.46] — 2026-09-16

### Added

- **Playwright is back in CI, and now reports to Prova.** A new `e2e` job runs the suite on every push and pull request and posts the run as the automated half of rohy's test battery. `npm run test:e2e:prova` is the same thing locally.

### Notes for reviewers

E2E was removed from CI on 2026-05-17 as a brittle harness that was red on main. The largest single cause has since been found and fixed: the suite built with `npm run build`, pinned to `--base=/rohy/`, while the test server serves from `/` — so every asset 404'd and every UI spec failed with "element(s) not found". The job uses `npm run build:e2e`, and the suite has run 109 passed / 14 skipped / 0 failed repeatedly since.

Two things the job comments spell out because both fail silently: **never pass `--reporter` on the command line** (it replaces the array from `playwright.config.js` and drops the Prova reporter, posting nothing), and **never use `npm run build`** for e2e. Without the `PROVA_*` secrets the reporter does nothing, so forks and secret-less pull requests still run the suite normally.

## [3.0.0-beta.45] — 2026-09-16

### Added

- **The two teaching guardrails are now checked by machine on every build** (`tests/e2e/clinical-guardrails.spec.js`), instead of once per manual sweep:
  - *The answer key never leaves the server while the case is live.* The consultant room is reachable mid-session, so `treatment-debrief` must withhold the "expected but not ordered" list until the session has ended. The test asserts `pending: true` with an empty `missed` while live, and `pending: false` once ended — opposite values in two states, so it cannot pass vacuously.
  - *The investigation catalogues stay full.* Narrowing the orderable list to what a case authored hands the learner the diagnosis by elimination. The test asserts the lab catalogue still spans many groups and that clinically irrelevant tests (glucose, thyroid, vitamin) remain orderable, and the same for radiology.

### Notes for reviewers

Both rules have had to be defended before — "unadded tests still show" has been filed as a bug twice and is invalid both times. They back `DEBRIEF.REVIEW.02`, `CASE.LABS.02` and `AUTHOR.VISIBILITY.01` in the Prova catalogue, which now name these test titles in their `covers:` patterns.

## [3.0.0-beta.44] — 2026-09-16

### Changed

- **`WEBSITE-DOCS-PLAN.md` joins the local-only working notes in `.gitignore`**, alongside `HANDOFF.md`, `LEARNINGS.md`, `CHANGES.md` and `AGENT-NOTE-*.md`.

### Notes for reviewers

Not housekeeping for its own sake: an untracked file makes `git status --porcelain` non-empty, so Prova's Playwright reporter records the build as **dirty** — and the release gate counts a result only when `b.dirty = 0`. A stray scratch file in the working tree would therefore have posted a full e2e run to Prova whose results counted for nothing.

## [3.0.0-beta.43] — 2026-09-16

### Fixed

- **The generated config reference documents `EXTRA_CORS_ORIGINS`.** `36e05c6` added the variable to `server/server.js` without regenerating `docs/reference/config/index.md`, so `npm run docs:check` has been failing on `main` since that commit (the drift also included a line-number shift for `ROHY_SHUTDOWN_GRACE_MS`). Regenerated.

### Notes for reviewers

`docs:check` compares the generated reference against the **committed** file, not the working tree — running the `docs:gen:*` scripts does not clear the failure until the result is committed.

## [3.0.0-beta.42] — 2026-09-16

### Added

- **The manual half of rohy's test battery, as a Prova catalogue** (`prova/rohy-cases.yaml`): 44 features / 92 cases covering the clinical spine, the plugin rooms, auth, language, voice, layout, accessibility and the educator surfaces. Each case is one observable expectation in at most six steps, written for someone who has not read the code.
- **Prova's shipped Playwright reporter is wired in** (`playwright.config.js`). It is attached only when the sibling Prova checkout is present, and does nothing at all without `PROVA_URL` + `PROVA_TOKEN`, so local runs stay silent and never contact the server.
- **`prova/validate-catalog.mjs`** — validates the catalogue offline using Prova's *own* parser and validators against a throwaway server. Must be run with `--apply`: field, tier, kind and case-id rules are checked when the plan is built, but `covers:` patterns are only validated when it is applied.
- **`prova/dump-check-keys.mjs` + `prova/check-coverage-links.mjs`** — prove every `covers:` pattern matches a Playwright test that actually exists, and exit non-zero on an orphan. Currently 32/32, with 68 of 123 automated checks mapped to a case.

### Notes for reviewers

`tier` is a **feature** property and the gate rule is `core_cases_on_platforms` over chrome+edge+firefox+safari, so tier is a budget rather than a label: a `core` case with an explicit browser list demands a human pass on all four browsers, while `platforms: [any]` is satisfied by one, and `kind: both` demands a manual *and* an automated pass. The catalogue therefore uses `[any]` almost everywhere and reserves browser lists for cases where the engine is itself under test. Tiering is set so **40** core cases block a release; if that is still too expensive per build, the lever is the gate rule (`kinds: [automated, both]`) rather than the catalogue.

A coverage pattern that matches nothing is worse than no pattern: Prova validates a pattern's syntax on import but cannot know whether a check key matches it, so a renamed test leaves a case looking automated while no machine watches it. That is what the link check exists to catch.

## [3.0.0-beta.41] — 2026-09-16

### Added

- **Four e2e specs covering the areas the battery had no automation for** (18 tests, all passing):
  - `boot-health.spec.js` — health, readiness, the SPA shell and unknown-API-path handling. It also pins `/api/health`'s `version` to `package.json`, which is the contract that keeps a manual run and an automated run on the *same build* in Prova; if they disagree the two halves of the battery silently land on different builds.
  - `plugin-rooms.spec.js` — a plugin serves its catalogue or explains how to install it, a 12-lead ECG is not carried in the imaging archive (the beta.37 lock), the content route serves only declared paths, and it cannot be used to enumerate installed plugins.
  - `i18n-pass.spec.js` — every shipped language is offered before login, switching works, the choice survives a reload, and no string on the sign-in screen is hardcoded English.
  - `a11y-floor.spec.js` — accessible names for every control and button, the keyboard path through sign-in, and the `<html lang>` attribute.

### Notes for reviewers

The localisation check uses the pseudo-locale rather than string matching: `?pseudo=1` renders `en-XA`, which wraps every *translated* string in brackets with accents (`"Sign In"` → `"[Šíğñ Íñ··]"`), so any plain ASCII English still on screen is a string that never went through `t()`. "Rohy" is the legitimate exception — it is a brand name.

Readiness is `/api/ready`, **not** `/api/health/ready`: sub-routers in `server/routes.js` declare their own full paths and mount bare on `/api`. Probing the wrong path returns a 404 that looks like a dead build.

## [3.0.0-beta.40] — 2026-09-16

### Fixed

- **`npm run test:e2e` can produce a working SPA again.** `npm run build` is pinned to `--base=/rohy/` for the path-prefix deploy, but `playwright.config.js` serves the SPA from `/`. A bundle built with the `/rohy/` base and served at `/` 404s every asset, so `index.html` loaded, `#root` stayed empty, and every UI spec failed with "element(s) not found" — a failure that reads like a broken application rather than a wrong base path. `docs/DEPLOY.md` already states the rule for deployments ("Do not mix"); it applies to the test server too. Added `npm run build:e2e`, which builds with `--base=/`.

### Notes for reviewers

Playwright was removed from CI in 2026-05-17 as flaky, so nothing caught this: the entire UI half of the e2e suite had been failing locally. With the correct base the suite is **109 passed / 14 skipped / 0 failed** in 1.4 min.

## [3.0.0-beta.39] — 2026-09-16

### Fixed

- **The sign-in fields have an accessible name.** The Username and Password `<label>` elements on the sign-in card were real and translated, but unassociated with their inputs: each label is a *sibling* of its input (the input lives inside the icon-positioning `div`), with no `htmlFor`/`id` pair and no wrapping. A sighted user saw "Username" above the box; a screen reader announced an unlabelled edit box. The placeholder does not rescue it — assistive tech may skip placeholder text, and it vanishes on the first keystroke.

### Notes for reviewers

Found by a new accessibility check written for the Prova test battery. The regression lock lives in the **client** tier (`tests/client/auth-accessibility.test.jsx`, which resolves the name through `getByLabelText` exactly as a screen reader would) rather than in the matching e2e spec, because Playwright is not in CI — an e2e-only lock would guard nothing on a push. It was verified to fail against the un-fixed component.

## [3.0.0-beta.38] — 2026-09-10

### Fixed

- **The two monitor keys added in beta.34 reach the pseudo-locale and the translation status sidecars.** `pause_simulation` and `resume_simulation` were added to the eight shipping locales but not regenerated into `en-XA`, and the five sidecars under `src/locales/.status/` had no entry for them — so `locales-integrity` and the `i18n-xliff` bootstrap lock failed in CI (six failures) even though lint, `i18n:check`, `docs:check` and the build were all green. Regenerated with `npm run i18n:pseudo` and `npm run i18n:status -- --bootstrap <lang>`.

### Notes for reviewers

Adding a key to `src/locales/en/` is not finished at `i18n:check`. Two further gates live in the SERVER vitest project and are easy to miss when running filtered suites: `locales-integrity.test.js` holds every locale including `en-XA` to key parity, and `i18n-xliff.test.js` requires a committed status entry per translated key. Run `npx vitest run --project=server locales-integrity i18n-xliff` after touching any catalogue.

## [3.0.0-beta.37] — 2026-09-10

### Fixed

- **PACS no longer claims a study it can never serve (QA-0025).** Reported by the external pilot against 3.0.0-beta9: "PACS radiology and 12-lead ECG are not visible from the patient simulation room ... when opening a radiology exam the PACS room appears but the images attached to the ordered exam cannot be loaded". `ecg_12lead` is orderable from rohy's radiology catalogue with modality `Cardiac`, so ordering a 12-lead ECG counted as an imaging order: it opened the PACS room, which holds no DICOM for a trace and never will, and left a dead "no images for this study" row — while the ECG room that owns it stayed hidden, its gate reading an authored recording rather than an order. The ordered study still appears in the core Radiology room.
- **The empty-PACS 503 names the step an operator actually needs (QA-0025).** It said only "Set ROHY_PLUGIN_ORIGINS", sending operators after a variable they did not need while the learner sat in an empty workstation. Installing the bundled starter content (`npm run setup:content`, documented in INSTALL.md) is the ordinary route and is now named first.

### Notes for reviewers

The exclusion matches the study by NAME because no catalogue key survives onto an order row — `investigation_id` is a per-case `case_investigations.id`, and that table has no catalogue-key column — which is the same join `mergeOrderedStudies` already makes. A test pins the literal against the shipped catalogue so a rename in the data breaks the build rather than silently disabling the fix. Only studies another ROOM owns belong in the set: the other trace and procedure entries in the Cardiac group (Holter, event monitor, tilt table, EPS) have no room of their own, so PACS keeps listing them rather than making the order vanish from every surface.

The visibility gating itself is by design (RPS-1 R20) and is unchanged. Two further causes of "images will not load" are not code and are untouched: the shipped PACS archive covers 30 of 74 orderable studies, and `server/plugin-content/` is gitignored and built by `npm run setup:content`, which the Dockerfile never runs — so a deployment that skipped that step answers 503 on every image, which the corrected message now explains. An educator's image attached to a radiology study is still deliberately withheld from plugins (see the header of `src/plugins/hostOrders.js`); reversing that is an answer-key decision.

## [3.0.0-beta.36] — 2026-09-10

### Fixed

- **The Oyon pill no longer covers the bedside room's pan control (QA-0023).** Reported by the external pilot against 3.0.0-beta9: "the pan control in the 3D patient bedside room overlaps with the oyon pill so three over four commands of the pan tool (up, left, right) are not reachable; the pan tool is anchored and does not relocate when changing the size of the view". The immersive room centres a 74px camera-nudge wheel in a 90px top bar; the pill's historical viewport-top-centre spot sat on top of it at z-80, and the pill is the only host overlay that stacks above a plugin room. The room is a pinned package that owns its own chrome, so the host overlay is the piece that moves: below the bar and on the left edge, clear of the package's top-centre notices and above the band its side wheel occupies.

### Changed

- The pill's placement moves out of `App.jsx` into `src/components/oyon/pillPlacement.js`, a pure function, so it can be tested without mounting the application shell. It keys off `presentation: 'overlay'` rather than a plugin id, so the host still knows nothing about which plugins exist and an uninstalled one takes nothing with it.

## [3.0.0-beta.35] — 2026-09-10

### Fixed

- **Typing dynamics can start at all (QA-0019).** Reported by the external pilot against 2.9.140: "the typing monitor does not start even if typing monitoring is enabled in Settings → Oyon → Signals → Typing dynamics". The setting was on; the consent RECORD was unusable. Settings → Oyon wrote `oyon_consent: true` with no `oyon_consent_version`, and every reader treats a missing version as v1, the camera-only contract — so `useOyonSignalGate` refused the widened signal scope, `useSignalCapture` never imported the capture chunk, the chat composer was never attached, and `oyon_signal_windows` stayed empty. Three coordinated fixes, none of which loosens the gate: the settings toggle records which contract was accepted, `needsConsentUpgrade` treats a versionless grant as the v1 grant it is rather than as "never answered" (which made the state permanent, since the re-consent prompt was the only repair path), and that prompt is now rendered on the case screen, where the learner actually is.

### Notes for reviewers

The version the settings toggle records is the camera-only contract, deliberately, and never the tenant's current one. That checkbox says "capture emotions during my simulation sessions ... with the camera pill" and describes nothing else; typing rhythm, interaction and discourse are named only by the re-consent prompt, which exists so they are asked about rather than assumed. Recording the tenant's current version there would be consenting on the learner's behalf to a scope the control never showed — and it also made the written version depend on an async config fetch that has not necessarily landed when the box is clicked. The repair path is camera grant → prompt → widened grant → gate opens, and `oyonConsent.test.js` pins that sequence.

## [3.0.0-beta.34] — 2026-09-10

### Fixed

- **Pause now means paused, and survives leaving the room (QA-0021).** Reported by the external pilot against 2.9.140: "when pausing a simulation in the patient monitor, if you open another room and then go back to the patient room, the simulation is not in pause anymore and the timer shows the exact time". Two defects behind one report. The monitor's pause button was a bare `useState` inside `PatientMonitor`, which `App.jsx` unmounts on every room switch, so pausing, stepping into Laboratory and coming back returned a running case; and it gated only the waveform draw, so the case clock counted real time straight through a pause. Pause is now a wall-clock anchor persisted per session (`rohy_session_pause`), the same pattern the scenario timeline already used: the clock subtracts every millisecond spent paused, the vitals jitter holds, and a running scenario trajectory freezes and resumes with the button. A trajectory the educator paused by hand is not restarted by it.

### Added

- The pause button gains an accessible name (`pause_simulation` / `resume_simulation`, all eight locales). It was an icon-only control that screen readers announced as "button", and that nothing could address by role.

### Notes for reviewers

This changes what pause DOES. Treatment pharmacokinetics and alarms still run: pausing those is a larger decision about what a frozen case means for an infusion in progress, and is not taken here. `rohy_session_pause` is keyed by session id with no user discriminator, exactly as `rohy_scenario_anchor` already is, and both are cleared on logout.

## [3.0.0-beta.33] — 2026-09-07

### Added

- **The ECG and pathology rooms speak all seven languages.** `src/plugins/ecg/locales/` and `src/plugins/pathology/locales/` gain `de`, `es`, `fi`, `fr`, `it`, `sv` and `kk` (Cyrillic) — 5,453 strings, 779 keys per language. Translated by seven language agents, one per locale, from the glossary and rohy's own `common`/`examination`/`authoring_radiology` catalogues so shared terms (slide, report, accession, room names) match what the host already shows. Verified mechanically, never from the agents' reports: key parity and sort order, ICU argument parity, brace balance, every plural rendered in-locale at 1/2/5, Kazakh carrying no `one` branch anywhere. `plugins:check` now checks 16 catalogues.
- `tests/client/plugin-context-translator.test.js` also locks that a shipped non-English catalogue resolves through `ctx.t` once its language is loaded.

### Changed

- `plugin-locale-layering.test.js` used `kk` as its "language no plugin ships" fixture; that is now `en-XA`, which rohy generates and no plugin ever ships.

### Notes for reviewers

Keys left byte-identical to English per locale are all units, interval names, file formats or genuine cognates (de 28, es 19, fi 13, fr 48, it 20, sv 25, kk 13). The agents independently flagged the same English-source defects, all upstream: Pathoyon `gross_and_slide_counts`, `slides_across_blocks` and `report_summary` lack a `one` plural branch ("1 blocks"); Cardoyon `import_max_error` writes "uV" for µV and `finding_strain_pattern` is labelled "Lateral strain pattern" under a territory-neutral key. The Kazakh glossary's "Peak" → «шыңы» is a drug-level term and was not applied to peaked T waves.

## [3.0.0-beta.32] — 2026-09-07

### Changed

- **Plugins now render the catalogues they ship.** `createPluginContext` binds `ctx.t` to `[<plugin namespace>, 'common']`. Until now every plugin received rohy's bare default-namespace translator, while a shipped catalogue is loaded under the plugin's own namespace — so a package asking for a plain key (`slide_label`) looked up `common:slide_label`, missed, and rendered its inline English. The ~780 ECG and pathology keys were validated by `plugins:check` and reached by nothing. Prefixed keys a plugin keeps in `common` (`radoyon_*`) still resolve, second in line. Regression lock: `tests/client/plugin-context-translator.test.js`.
- Re-vendored **cardoyon 0.5.2** (`548d1d95`, was 0.3.0) and **pathoyon 0.3.0** (`278656ec`, was 0.2.0), the i18n-capable releases: both take `t(key, fallback[, values])` as an injected prop and ship plain ICU keys. The ECG adapter now passes `t` to the room and the author surface (it never had); the ECG plugin catalogue grows 334 → 360 keys. `vendor:check` is green for all five entries.
- `ecg-room.test.jsx`: the summary label is always `ecg_summary_recordings` — the plural lives inside the ICU message now, not in a key choice made by `count === 1`.

The shipped catalogues are English only; translating ECG (360) and pathology (419) into the other eight locales is the next step.

## [3.0.0-beta.31] — 2026-09-06

### Changed

- Regenerated `docs/reference/config/index.md`. Line-number drift only, from the i18n script edits — `docs:check` compares the generated reference against what is committed, so it has to land in the same series.

## [3.0.0-beta.30] — 2026-09-06

### Changed

- **Every registry language is now held to full parity.** `fr` and `kk` join `TRANSLATED` in `locales-integrity.test.js`, which grows from 381 to 499 tests. A language belongs there the moment its catalogue is complete; until then it is the one locale nothing checks.
- `AWAITING_TRANSLATION` is introduced and left empty. English keys land before they are translated — the pass needs a live server — and seeding the English verbatim would satisfy the key-set check while defeating the "no English leftovers" locks that exist to catch exactly that. So the gap is declared, bounded and visible: a locale may be missing up to N keys of a named namespace and never more, and may never carry a key English lacks. The Oyon allowance opened at 383 and closed the same day.
- `.status/` gains ~19,000 entries across seven languages, so every machine translation carries a `tgt` hash and is itself protected from silent overwrite.

### Fixed

- `loadGlossary()` strips every `_`-prefixed key — correct, so `_comment` is not read as a language — which silently made `_unreviewed` invisible to the glossary checker. The "glossary is a DRAFT" banner had **never** printed, on precisely the two languages it exists for. Metadata inside a data file now has its own reader, `unreviewedGlossaries()`.
- `kk/investigations.json#radiologist_credentials` was left as `"MD, FRCR"` under the "keep abbreviations unchanged" rule. It is a report signature line, not an international standard, and every other locale renders its own credential.

## [3.0.0-beta.29] — 2026-09-06

### Added

- **The full Kazakh catalogue, in Cyrillic** — all 28 namespaces, 4,211 keys, 84 ICU plurals, verified on the same axes as French with zero defects. Every plural uses only the `other` category: a Kazakh noun stays singular after a numeral (`3 талдау`), so one form is correct and ICU falls back `one`→`other`. This is a deliberate choice, **not** a CLDR fact — `Intl.PluralRules('kk')` does report `['one','other']`.

### Notes for the reviewing clinician

Kazakh had no existing catalogue to anchor to, so the clinical register was established from scratch and is itself the thing to review. Three or more independent passes converged on the same four glossary defects, which is what makes them credible rather than stylistic:

- **`administer` → `енгізу`** means *insert/inject*. It renders "insert paracetamol PO", and is also the everyday word for "enter data". Suggested: `беру`, or a route-aware pin.
- **`Peak` → `шыңы`** is a mountain summit, and *inflected* — as a bare pharmacokinetics column header it reads "its summit". Suggested: `пик`.
- **`vital signs` → `өмірлік маңызды көрсеткіштер`** is 28–30 characters against 11 in English and truncates in monitor gauges. Suggested: `өмірлік көрсеткіштер`.
- **`BP` → `АҚҚ`** expands to *артериялық қан қысымы*, but the phrase is pinned as plain `қан қысымы`. Pin them as a matched pair.

## [3.0.0-beta.28] — 2026-09-06

### Added

- **The full French catalogue** — all 28 namespaces, 4,211 keys, 84 ICU plurals. Verified independently of the translation itself: namespace coverage, key parity, on-disk sort order, ICU argument-set parity against English, ICU parse, plural rendering in-locale, no byte-identical plural copies, no empty values. Zero defects on every axis.

### Notes for the reviewing clinician

The French glossary is still a **draft**. Four independent passes flagged the same defect: `BP` is pinned to `TA` while `blood pressure` is pinned to `pression artérielle` — two different French traditions (*tension* vs *pression*, abbreviated `TA` vs `PA`). Both are real usage; the pair as pinned is not internally consistent. Also unpinned: no term for "lab test", so the catalogue standardises *analyse* (laboratory) against *examen* (imaging) — worth pinning before later namespaces drift.

## [3.0.0-beta.27] — 2026-09-06

### Added

- **French (`fr`) and Kazakh (`kk`) join the language registry.** Kazakh is recorded as **Cyrillic** — Kazakhstan's Latin transition is scheduled but not complete, and switching script later is a content decision affecting every string, so it is written down rather than left implicit.
- Four `fr-FR-Chirp3-HD-*` Google voices. **Kazakh is deliberately absent**: Google publishes no `kk-KZ` voice in any family, so Kazakh speech comes from Piper. The coverage test gains a named `NO_GOOGLE_VOICE` exemption plus a ratchet that fails the day Google ships one — inventing a voice id would move the failure from CI to a learner's first spoken reply.
- Draft 24-term clinical glossaries for both, marked `_unreviewed`. `npm run i18n:translate` now **refuses** (exit 3) to translate into a language whose glossary is a draft, unless `--accept-draft-glossary` is passed.

### Changed

- `scenarioCategories.js` gains `LATER_LANGUAGE_ALIASES` with French and Kazakh spellings for all 10 categories. Needed because `foldSpelling()` does not transliterate: `'Сепсис'` shares no letters with the id `'Sepsis'`, so a scenario authored in Kazakh would not resolve on import without an explicit alias.
- `voiceCatalogueAudit.test.js` derives its expected language list from the registry instead of hardcoding six, so it cannot go stale on the next language.

## [3.0.0-beta.26] — 2026-09-06

### Added

- **The Oyon analytics module has its own `oyon` namespace** — 407 keys, translated into German, Spanish, Finnish, Italian and Swedish. It had 22 `t()` calls and ~380 hardcoded strings; it now has 381.

### Changed

- The 24 pre-existing `oyon_*` keys moved out of `app`, `common` and `first_run` into the new namespace, carrying their five translations **and their review state** — the `.status` entries were renamed with their `src`/`tgt` hashes intact, so nothing lost its provenance. Call sites outside the module (`TopBarControls.jsx`, `StudentFirstRun.jsx`) were updated with them.
- Every `count === 1` ternary in the module became an ICU plural. Picking between a singular and a plural key in JavaScript is wrong in Finnish and Swedish, which is the reason the repo mandates ICU for all messages.
- `emotionLogShared.qualityVerdict()` returns a `labelKey` instead of English prose, so the rollup itself is language-free.

## [3.0.0-beta.25] — 2026-09-06

### Added

- **Plugins can ship their own translations.** Locale resolution is now three layers, deliberately layered rather than merged: rohy's `src/locales/<lang>/<ns>.json` wins, a plugin's `src/plugins/<id>/locales/<lang>.json` fills the gaps, and the inline `t(key, 'English')` in the package is the floor. A plugin therefore works on install without rohy translating anything, and rohy can still override any string — only its override goes through review and locking.
- `npm run plugins:locales` (also inside `plugins:check`) validates plugin catalogues: ICU compiles, argument sets match English, `en.json` is required as the key set, and no two plugins ship the same string. It also reports keys a plugin duplicates from rohy's `common`/`app`, where one copy renders and the other silently drifts.

### Changed

- `mergeNamespace()` is deliberately NOT used for locales. It throws on any collision, which is right for verbs and object types — a silent overwrite there changes what analytics rows mean — and wrong here, where rohy shadowing a plugin is the intended act. Two *plugins* colliding still throws, because nothing decides which should win.
- Manifests declare only `locales.namespace`; embedding catalogues is refused with a message naming where they belong, since `manifests.generated.js` is imported by the server, which renders no strings.
- `npm run vendor` now refuses a package that carries locale files or imports `react-i18next` — either would create a second source of truth inside rohy.

## [3.0.0-beta.24] — 2026-09-06

### Added

- **Reviewed translations are written in stone.** The status sidecar now records `tgt` — a hash of the translation itself — beside `src`, the hash of the English. `src` detects that the English moved; only `tgt` detects that the *translation* moved, so an overwrite of reviewed text is now visible instead of silent. Entries also carry `origin` (`machine|human|xliff|plugin|upstream|db`) and `locked`.
- **`npm run i18n:verify`** fails when a protected translation no longer matches its hash; `--backfill`, `--strict`, `--json`.
- **`npm run i18n:lock`** claims hand-edited strings without an XLIFF round-trip — named ids or `--all-changed`, plus `--unlock`, `--dry-run`, `--state=`, `--reviewer=`.
- **`npm run i18n:glossary`** checks clinical glossary adherence against catalogues **on disk**. `xliff-import` validated renderings on the way in, so anything written straight into `src/locales/` bypassed it — which is exactly the path a machine pass takes.

### Fixed

- **`scripts/translate-locales.mjs` never read the status sidecar.** When an English string changed it sent the key back to the LLM and overwrote the human's text, leaving `state` and `reviewer` intact so the file still claimed the string was approved. It now holds back `reviewed`/`approved`/`locked` keys and reports them; `--force-stale` opts into reviewed/approved but never `locked`.
- The pass also stamps its own writes into `.status/`, honours `--root`/`ROHY_LOCALES_ROOT` like every other script in the pipeline, and reads each catalogue once per language instead of once per key.

## [3.0.0-beta.23] — 2026-09-05

### Added

- **Gaze maps over the actual screens.** In Analytics → Gaze, each per-screen map draws its 3×3 grid over a toned-down miniature of that room, so a zone reads as the part of the screen it covers. All nine navigator rooms always get a panel; Settings, Analytics and Course panels appear when a session holds gaze windows from them. `src/components/oyon/gazeScreens.js` maps room stamps to pictures; `ZoneBubbleMap` takes a `screen` prop. Pictures live in `public/gaze-screens/`, exported from the website miniatures by `npm run website:gaze-screens` (`website/export-gaze-screens.mjs`).

## [3.0.0-beta.22] — 2026-09-05

### Changed

- Website documentation pages regenerated (`npm run website:build`): the Screenshots entry in every page's nav and footer, and the analytics note on screen-backed gaze maps.

## [3.0.0-beta.21] — 2026-09-05

### Added

- **Screenshots page** (`website/screenshots.html`, "Screenshots" in every page's nav): 15 sections, 36 real screenshots of this release with captions, generated by `website/build-screenshots.mjs` from `website/assets/screenshots/shots.json`. `website/screenshot-shots.mjs` (`npm run website:shots`) photographs 96 scenes of a running dev server as the seeded admin, writes WebP plus a 480 px miniature per scene, hides the Diag pill and picks the richest Oyon session. `npm run website:build` now also builds the page.

### Changed

- The front page and the rooms page show the current screens inside a browser-window frame; the room cards and the rooms page's "On this page" row carry tinted miniatures. The 12-lead ECG room is photographed for the first time.
- README, help page and link-preview pictures regenerated from the new screenshots under their old names; README captions follow.

## [3.0.0-beta.20] — 2026-09-05

### Fixed

- `scripts/build-starter-content.mjs` never copied PACS thumbnails into a starter bundle (a doubled `thumbs/` prefix, and a silent miss), so the imaging case editor showed a broken image on every card; the builder now copies them and fails loudly when the origin lacks one. `buildPacs`/`buildPathology` are exported and tested (`tests/server/build-starter-content.test.js`). The published content-v1 bundle still lacks the thumbnails; a content-v2 pack is needed.

## [3.0.0-beta.19] — 2026-09-05

### Fixed

- The floating Diag pill (admin diagnostic-bar toggle) sat over the room navigator's Course tab; it now rests above the navigator. Regression lock in `DiagnosticBar.test.jsx`.

## [3.0.0-beta.18] — 2026-09-05

### Fixed

- The strict plugin logger (dev/test) rejected the host's own `PluginAuthor` and `PluginRoom` component stamps, so every plugin authoring surface crashed with "Something went wrong in this view". `HOST_COMPONENTS` now pass the component gate; regression lock in `tests/client/plugins/plugin-logger.test.js`.

## [3.0.0-beta.17] — 2026-09-05

### Fixed

- The audit row for a rejected forgery (`learning_event_rejected`) is now
  written before the batch response is sent; it was fire-and-forget, and under
  load the audit chain's retry landed it after a reader had already looked.

## [3.0.0-beta.16] — 2026-09-05

### Changed

- `docs/design/plugin-standard.md` → RPS-1 **1.6**: the v2 manifest anatomy,
  rules R33–R36 and the corrected allowlists, `ctx.log` in §6, attribution /
  one writer / quarantine in §7, the deep-compare drift gate, the editor's rows,
  five new checklist items, §14 items 1 and 3 closed, vendoring currency and
  the emission gate. `docs/integrator/vendored-packages.md`, the vendored
  folders' READMEs and the glossary follow.

## [3.0.0-beta.15] — 2026-09-05

### Added

- **Analytics surface.** `GET /api/analytics/events` — paged, the same filter
  object as every aggregate, so the admin dashboard's charts and stat cards
  describe one population (it used to fetch the newest 5,000 rows tenant-wide
  and slice them client-side); `?room=` and `?session_id=` now reach the
  aggregates; `?lens=` on both `tna-sequences` endpoints; `rooms` in
  filter-options; `GET /api/analytics/sessions/:id/reconcile`;
  `GET /api/cohorts/:id/analytics/events`; `GET /api/analytics/rejected-events`;
  `/learning-events/verbs` authenticated and returning facets and aliases. The
  CSV export appends `verb_canonical`, `room`, `client_time`, `plugin_id`,
  `plugin_version` and the vitals after the original columns. `CohortReports`
  and the TNA dashboard label the same data with the same facets; the activity
  table gains room and plugin columns. `scripts/verify-timestamps.js` audits
  every time column.

### Fixed

- Chat turns were double-counted in moments and case insights when a session
  had both `interactions` and `learning_events` chat rows.
- `/learning-events/verbs` was unauthenticated; `/learning-events/all` is
  deprecated with a `Deprecation` header.

## [3.0.0-beta.14] — 2026-09-05

### Added

- **Upstream packages re-vendored on the 1.6 contract.** Radoyon 0.4.0
  (`createRadoyonLogger`, positional calls, namespaced object-type keys, v2
  facets; `CLOSED_STUDY`, `REVIEWED_SERIES`, `CHANGED_WINDOW`,
  `DRAFTED_REPORT`, `SUBMITTED_REPORT` now emitted), Cardoyon 0.3.0 (v2
  facets, `hint_requested`, three verbs declared planned with notes), Pathoyon
  0.2.0 (v2 facets, `Pathology*` components, answer key and learner prose
  removed from rows, `CLOSED_SLIDE`, throttled `PANNED_SLIDE` /
  `ZOOMED_SLIDE` / `DWELLED_REGION`, task lifecycle and feedback rows). All
  three byte-identical to their committed upstreams; stamps updated.
- **Manifest rules R33–R36.** Every shipped manifest declares
  `vocabulary.version: 2` with the full facet row per verb and a
  `componentPrefix`; `assertShippedManifest` in the generator refuses
  otherwise. `scripts/check-plugin-emissions.mjs` (`npm run plugins:emissions`,
  part of `plugins:check`) reads each plugin's source and refuses a declared
  verb nothing emits, unless it is server-only or planned with a note. Adapter
  versions: pacs 0.2.0, ecg 1.1.0, pathology 1.1.0.
- **Bedside vocabulary.** The 3D room declares six verbs of its own
  (`OPENED_EXAM_WHEEL`, `OPENED_BODY_MAP`, `CLOSED_BODY_MAP`,
  `SELECTED_BEDSIDE_PROP`, `OBSERVED_PATIENT_STATUS`, `VOICED_PATIENT_LINE`),
  `PERFORMED_PHYSICAL_EXAM` as a core verb, and logs through `ctx.log` with a
  `vitals` capability instead of the host singleton.

### Fixed

- Every PACS learning event was rejected at ingest (`verb=[object Object]`).

## [3.0.0-beta.13] — 2026-09-05

### Added

- **Every interaction produces a row.** Session end with its reason; alarm
  firing (`TRIGGERED_ALARM`, `context.actor = 'system'`); treatment kinds by
  object type with contraindication, expected-treatment and effect-phase
  outcomes; agent paging, arrival and messages, and the chat/agent tab switch;
  debrief open and close, notes autosave, `SUBMITTED_DEBRIEF`, case summary
  and memory tab; investigations search, filter, toggle, result close and
  `RELEASED_RESULT`; record tabs as `VIEWED_RECORD`; monitor sliders
  (debounced), rhythm, scenario start / pause / resume / `JUMPED_SCENARIO_STEP`,
  monitor presets; case, catalogue, persona and template saves, exports and
  duplicates; onboarding tours, the admin wizard and the student first run;
  the help centre; Oyon consent and capture; lessons course open / close,
  lecture submit and the video family (the nine lowercase xAPI verbs used to
  be rejected); MCQ answers with their result; the end-of-session
  questionnaire submit; `RECORDED_HISTORY` mirrored from the patient record.

## [3.0.0-beta.12] — 2026-09-05

### Added

- **Plugin logging contract (RPS-1 1.6).** `ctx.log` is a narrowed logger built
  per mount by `src/plugins/logger.js`: three positionals (the one-object form
  is accepted for one release, marked and warned), undeclared verbs redirected
  to `UNDECLARED_VERB` and never dropped, prose keys stripped, `context`
  capped at 4 KB, host-stamped room, plugin id and version, parent component
  and `context.surface`. `ctx.eventLogger` becomes a deprecation proxy that
  forwards `log` and throws on global-state mutation; removed in 1.7.
  `ctx.surface` and a `vitals` capability join the context.
- The runtime drift guard deep-compares the whole canonical manifest and names
  the first differing path; `vendor:check` reports commits behind upstream.
- Plugin rooms and the plugin editor log through `ctx.log`: render errors as
  `RAISED_ERROR`, and `OPENED_PLUGIN_EDITOR` / `EDITED_PLUGIN_DOCUMENT`
  (debounced, shape only) / `SAVED_PLUGIN_DOCUMENT` with `surface = 'author'`.
- Notification routing: a `plugin` source with rows of its own, `telemetry` and
  `system` success rows, and acknowledged or snoozed notifications still
  persisted to the backend ("stop shouting" is not "stop recording").

## [3.0.0-beta.11] — 2026-09-05

### Added

- **One ingest writer.** `server/lib/learningEventIngest.js#ingestEvents` is the
  only code that inserts into `learning_events`; `recordServerEvent` is the
  server-side entry the auth, orders and settings writers now use, and
  `ctx.emit()` in the plugin server slot goes through it too. Rows the pipeline
  cannot write are **quarantined** in `learning_events_rejected` (migration
  0056) with their reason instead of dropped; forgeries are stored as a shape
  summary and audited. `/api/ready` gains `ingest` (`ROHY_REJECTED_EVENTS_ALERT`)
  and `timestamps` checks; the retention sweep and the system-log table know
  the new table.
- **Plugin attribution.** `plugin_id` / `plugin_version` on every plugin row
  (migration 0055, back-filled from `room`). A `plugin_id` the host does not
  ship, or a verb that plugin does not declare, strips the attribution and
  keeps the row.
- `server/lib/sessionReconcile.js`: per-session reconciliation of
  `learning_events` against `patient_record_events`.

### Fixed

- Three server-side order writers wrote rows with NULL severity/category, and
  radiology result reads were labelled as lab reads (`VIEWED_RESULT` is typed
  by the investigation).
- Unknown-user failed logins no longer write a learning row under tenant 1.
- Auth lockout counter updates were not awaited.

## [3.0.0-beta.10] — 2026-09-05

### Added

- **One learning-event registry with analytics facets.** `server/shared/learningVerbs.js`
  is the single source for every verb: severity, category, clinical state,
  action, fine-grained label, emitter, domain, TNA merge target and pulse bucket
  per verb (`BASE_VERB_FACETS`); enums and derivation tables in
  `learningVerbFacets.js`, object types in `learningObjectTypes.js`, rooms in
  `rooms.js`. Every consumer — the TNA merge map, the seven client lenses, the
  cohort pulse buckets, the room labels — resolves through `eventFacets.js`;
  `clinicalStates.js` and `activityMappings.js` are shims over it. Plugin
  manifests fold their facets in through `pluginRegistry.js` (v1 derived, v2
  declared). A new clinical state `studying` covers the lessons room.
- **Verb aliases.** Forty-four historical verb names are read through
  `VERB_ALIASES` — combined families such as `ORDERED_TREATMENT` + object type,
  `VIEWED_RECORD` + object id, `VIEWED_RESULT`, `CANCELLED_ORDER`, `TOGGLED`,
  `ANSWERED`, `RAISED_ERROR` / `FAILED_REQUEST` / `FAILED_VALIDATION`. Read-time
  only: stored rows are never rewritten. `tests/server/derived-maps-parity.test.js`
  pins that every old name keeps its clinical state, action and TNA bucket.
- `EventLogger` helpers rewritten around the canonical vocabulary (combined
  treatment, record, result, search, toggle helpers; agent, alarm, debrief,
  content, tour, consent, capture helpers) with an undeclared-verb guard
  (throws in dev/test, `UNDECLARED_VERB` in production); `sessionEnded` no
  longer clears the session context, so debrief rows keep their session.

### Changed

- Aggregates merge on the canonical verb; date bounds are normalised to the
  stored ISO shape (an un-normalised `start_date` skipped rows in a string
  sort); `buildEventFilter` accepts `room`; `tnaSequences` takes a `lens`.

## [3.0.0-beta.9] — 2026-09-03

### Fixed

- **Plugin delivery and content installation hardening.** The private 3D-room
  credential is now a BuildKit secret rather than a URL/build argument, Git
  metadata is removed before packaging, and one version contract pins CI,
  Docker, source bundles and local verification. Remote PACS/Pathology bodies
  are byte-limited while streaming. Starter archives are hashed without a
  whole-file allocation, staged and validated before replacement, and restored
  on a failed swap.
- **Bedside naming, voice and language state.** The user-facing 3D room is now
  named **Bedside** in navigation, room chrome, help and documentation. An
  explicit room mute now overrides the hidden chat voice mode, and a runtime
  language switch remounts translated Bedside chrome, callbacks and monitor
  labels.

## [3.0.0-beta.8] — 2026-09-03

### Changed

- **The default patient answers only what is asked** (`server/db.js`
  `PATIENT_TEMPLATE_PROMPT`, migration `0054`). The shipped "Default Patient"
  and "Default Female Patient" prompts told the model to answer truthfully and
  express feelings, and small models recited the whole case on "how are
  you?". The new baseline is one question, one answer, one or two sentences,
  nothing volunteered, everyday words, a number when a number is asked for,
  with a short example exchange. The dos and don'ts lists match. Migration
  0054 rewrites installed copies that still carry the shipped text and leaves
  an admin-edited template alone. Regression lock in
  `tests/server/patient-template-short-answers.test.js`.

## [3.0.0-beta.7] — 2026-09-03

### Added

- **Every document rendered into the public website** (`website/build-docs.mjs`,
  `website/docs/**`): 135 pages built from `docs/`, `CHANGELOG.md` and
  `LICENSE` in the site shell, with a sidebar parsed from the VitePress
  config, callouts for `:::` containers, escaped placeholder tokens, anchor
  aliases for both slug spellings, generated indexes for directories without
  an `index.md`, GitHub links for paths outside the rendered set, and a build
  that fails on any missing link target. Output is byte-identical across
  runs. `npm run website:build` runs it together with the help page
  generator, which now shares the same shell template.
- The site gains a `Docs` nav item; the footer, the rooms guide links and the
  install links point at the rendered pages. Page titles use `Name · Rohy`.

## [3.0.0-beta.6] — 2026-09-03

### Changed

- **Documentation style pass** over the trainee, educator, admin, operator
  and product guides plus `INSTALL.md`, `DEPLOY.md`, `UPDATING.md` and the
  docs home: declarative present tense, one fact per sentence, contractions
  expanded, em dashes and antithesis removed, room counts replaced by room
  names. Link targets and code blocks are unchanged in every file; 28
  headings changed text and none was referenced by an anchor. The
  `UPDATING.md` troubleshooting heading now quotes the message
  `bin/rohy-update` emits; two `docs/index.md` frontmatter values are quoted.

## [3.0.0-beta.5] — 2026-09-03

### Changed

- **Public website rebuilt** (`website/`): shared `site.css`/`site.js`, new
  `rooms.html` (every room with a screenshot, in navigator order),
  `about.html` (author page) and a generated `help.html` (the root README
  rendered into the site shell by `website/build-help.mjs`); `index.html` and
  `whats-new.html` rewritten for the 3.0 beta. Screenshots replaced with
  current JPEG captures of the rooms and analytics.
- **README rewritten** as the source of the website's help page: shorter
  install path, the nine rooms, features, architecture, configuration,
  testing, roles and licence.

## [3.0.0-beta.4] — 2026-09-03

### Added

- **Trainee documentation for the plugin rooms** (`docs/trainee/`): five new
  pages — Bedside, 12-lead ECG, reading a pathology slide, the PACS
  reading room, and courses, lessons & surveys — wired into the VitePress
  sidebar. `rooms.md` now covers all nine rooms in navigator order.
- **Help & Support drawer** lists the same pages (`src/help/helpContent.js`)
  in the order a learner meets the material, unconditionally: a learner whose
  case does not enable a plugin room still gets the article explaining why the
  tab is absent. New `help` catalogue keys in all six languages plus `en-XA`.

## [3.0.0-beta.3] — 2026-09-03

### Fixed

- **Intermittent Cloudflare 502s on a healthy server** (`server/config/keepAlive.js`).
  rohy.lacarm.com sits behind cloudflared, which pools idle origin sockets for
  90 s; node's `http.Server` closed them after its 5 s default, so a request
  that reused a just-closed socket got a TCP reset before Express saw it and
  the browser rendered Cloudflare's 502 page (a lost chat message, eight
  times in the last fortnight). Both listeners now set `keepAliveTimeout` to
  95 s and `headersTimeout` to 96 s, so the upstream outlives the proxy pool.
  Regression lock in `tests/server/keep-alive-timeouts.test.js` holds a raw
  keep-alive socket idle for 6.5 s and expects the second request to be served.

## [3.0.0-beta.2] — 2026-09-02

Second beta of Rohy 3. Rohy 3 adds a sixth room: the patient in a 3D bedside room, sharing the
session's physiology and its one patient conversation with the chat room.
The major bump marks a new sibling dependency and a new plugin capability
surface; no existing API or data shape changes.

### Added

- **Bedside** (`src/plugins/room3d/`), an RPS-1 plugin rendering the
  `rohy-3d-patient-room` package (`file:../3D`, a sibling clone like
  `dynajs`) as the SECOND room in the navigator. The case's patient lies in
  bed with the live monitor, the room's camera wheel and the examination
  wheel; findings open the real finding chart (auscultation points and
  sounds included) and persist like the 2D room's; the chart and IV pole
  open the Records and Treatments drawers. The room is drawn OVER the chat
  layout (`room.presentation: 'overlay'`), so the physiology engine and the
  conversation keep running underneath.
- **One patient conversation.** `PatientConversationContext` publishes the
  chat room's transcript and send handler; the host narrows it into a new
  `conversation` plugin capability. A question spoken at the bedside runs
  through the chat's own handler (persona, agent template, record write,
  voice) and appears in the chat transcript as it streams; a typed question
  is captioned at the bedside. One turn at a time is enforced.
- `interactions.source` (migration 0053): where a turn came from — `typed`,
  `voice`, or a plugin room id — for the educator's transcript and analytics.
- Plugin capabilities `case` (a deep-frozen copy of the case snapshot),
  `conversation`, and `drawer`; `room.presentation` on the manifest,
  validated. `PluginRoom` layers live grants onto the memoised context.
- The room is translated in all seven locales (`room3d` namespace), including
  the package chrome through its new `labels` option; rhythm names come from
  the monitor's vocabulary.
- `deploy/preflight.sh` step 9 and `scripts/verify-room3d-install.mjs`
  (`prebuild`) check the `3D` sibling; `deploy/bundle-airgap.sh --with-3d`;
  the Docker builder clones it beside rohy (`ROOM3D_GIT_URL` / `_REF`).
- Core generalisations shared with the new room: `hooks/usePhysicalExam`
  (now also persists exam findings for both rooms), `services/ecgWaveform`
  (extracted from PatientMonitor, bit-identical), `utils/patientTemplate`,
  `components/voice/SubtitleBand` + `useSubtitleReveal`, additive props on
  `VoiceControl`, `AuscultationPanel`, `FindingDisplay`, `OrdersDrawer`.

### Changed

- Trainee docs: "The five rooms" is now "The six rooms".
- `OrdersDrawer`: the backdrop is a sibling of the panel (click-outside and
  dimming work again), Escape closes, the close button has a name, and the
  closed panel is inert (its catalogue was in the tab order).
- The chat's `handleSendToPatient(text, meta)` accepts `source` and
  `spoken`; the model payload is projected to role + content.
- `AuscultationPanel` guards its one-shot auto-play with a ref (no double
  analytics row under StrictMode).

### Fixed

- (3D package) a WebGL context leaked per room visit; avatars of different
  heights are placed by their head bone so no head sits under the pillow.

## [2.9.148] — 2026-09-01

### Fixed

- **Server tests that build their own database no longer race a 5s clock.**
  `vitest.config.js` already raised `hookTimeout` to 90s because parallel
  server boots contend for ports and sqlite migrations, and `--coverage`
  makes it worse — but several server tests do that setup in the TEST body
  (`await createTestDb()`, `await freshCtx(...)`), applying fifty-odd
  migrations before the first assertion, where `hookTimeout` does not reach
  them. They passed in 2.6s locally and timed out on a loaded CI runner where
  the full suite takes ~28 minutes. `testTimeout: 30_000` on the server
  project only; the client project keeps the 5s default.

## [2.9.147] — 2026-09-01

### Changed

- **The content archives are public; `setup:content` needs no credential.**
  The repository was private because the licensing position was unsettled and
  then because the pixels were unreviewed. Both are now closed — every item is
  CC0, CC BY or CC BY-SA, and the burned-in identifier review is done — so the
  gate was no longer protecting anything. It was also never a security
  boundary: `--from` is a documented, credential-free path, because what the
  installer trusts is the SHA-256 in `content-sources.json`, not the host the
  bytes came from. A gate whose bypass is in the install instructions is an
  install tax, not a control.

  `scripts/content-sources.json` sets `"private": false`. Installation
  instructions, `deploy/env.example` and the README drop the token sections.
  `ROHY_CONTENT_TOKEN` still works and is still documented, for a deployment
  that mirrors the archives behind its own private release.

## [2.9.146] — 2026-09-01

### Security

- **Burned-in patient identifiers removed from the shipped imaging.** Every
  ultrasound entry in the starter archive was reviewed pixel by pixel — 28
  series across 11 entries, max-projected over every frame, because burned-in
  text changes within a loop and frame 0 does not show it. Nineteen series
  carried identifiers rendered into the image itself, where no header
  operation reaches: patient names, hospital and department names, a probable
  date of birth, accession numbers and acquisition dates and times. All are
  masked on every frame. View labels, stress stage, heart rate, ECG trace,
  depth, probe and MI/TIS are preserved — they carry no identity and the study
  cannot be read without them.

  Masking was applied at the source archive and rebuilt forward, so a later
  rebuild cannot restore the originals. DICOM headers were separately
  confirmed clean across all 4,070 instances: every patient name is a
  pseudonym, every id is synthetic or a public dataset citation key, and no
  institution, accession, physician, birth date or address value survives.

- **Ingest now refuses to write an at-risk study that nobody has looked at.**
  `burnedInAnnotationRisk()` had flagged all eleven ultrasound entries
  correctly, every run — and printed `REVIEW REQUIRED` at the end of a
  *successful* one. Detection was never the problem; the warning had no
  consumer, so the archive shipped anyway. An at-risk study now requires
  `--pixels-reviewed "<who looked, when>"`, recorded in the entry's
  `provenance.pixelsReviewed` beside its licence (Radoyon 0.3.4).

### Changed

- Content archives repacked and republished; `scripts/content-sources.json`
  carries the new checksums, sizes and content versions. The imaging archive
  is now 741 MB (re-encoding the masked frames costs about 10 MB).
- Installation instructions lead with the no-credential `--from` path, which
  needs no token because the installer verifies the archive's checksum rather
  than trusting its host. The token section now specifies a fine-grained,
  single-repository, read-only token and warns that an expired token returns
  the same 404 as a missing one.
- `docs/contributing/burned-in-masks.json` records the mask geometry and the
  categories removed — deliberately not the strings, since writing those down
  re-creates the disclosure the masking exists to undo.

## [2.9.145] — 2026-08-31

### Fixed

- The room navigator wrapped onto three lines. The plugin rooms wrote
  sentences where the core rooms use one word — "Interpret a calibrated
  12-lead tracing" beside "chat" and "physical exam" — and because the
  buttons share a row, one wrapped label makes the whole bar taller.
  Shortened to the register the core rooms already use, in all six
  locales: `interpretation`, `workstation`, `slides`, and `Radiology` for
  a title that ran to two lines.
- The radiology SUBTITLE is unchanged on purpose. It is what tells a
  student the room holds the diagnostic tests as well as imaging, which
  the navigator's own tests document; only its title was wrapping.
- Labels are now held to one line and truncate. Wording alone cannot fix
  this — German builds `Befundungsarbeitsplatz` and Finnish
  `kuvantamistyöasema`, single compounds no editing shortens — so the row
  has to hold a label that does not fit. Truncating one keeps the bar a
  single line; wrapping it moves every other room. `min-w-0` is what lets
  the flex child shrink at all; without it `truncate` silently does
  nothing.

## [2.9.144] — 2026-08-31

### Added

- `GET /api/health/plugins` reports the content **installed on this host**,
  not only what a configured origin serves. A deployment that ran
  `npm run setup:content` has no origin, so the response previously read
  identically to one with no content at all — the single thing an operator
  verifying an install most needs to distinguish. Counts and the content
  version only; the route is public so the deploy verify needs no
  credentials.

### Fixed

- The install documentation never told anyone to clone `dynajs` as a
  sibling, though `package.json` declares it `file:../dynajs`. Getting it
  wrong does not fail `npm install` — it resolves to an empty stub and the
  build breaks later somewhere unrelated. Now the first step in
  `README.md`, `docs/INSTALL.md` and `docs/operator/install.md`.

## [2.9.143] — 2026-08-31

### Fixed

- The starter-content tests depended on content being installed on the
  machine. The bundles are gigabytes, generated by `npm run setup:content`
  and gitignored, so a CI runner has none — the tests passed locally and
  failed in CI, which is the wrong way round for a test to be wrong. They
  now build a small fixture bundle and point `ROHY_STARTER_CONTENT_DIR` at
  it, so they test the serving contract rather than whatever happens to be
  installed.

### Added

- **`ROHY_STARTER_CONTENT_DIR`** — where the installed content lives,
  overriding the in-tree `server/plugin-content/`. The bundles are
  generated rather than committed, so a container should serve them from a
  mounted volume rather than an image layer; this is the mount point. It
  also answers the open question in the delivery plan about whether the
  Docker image should bake content in — it need not.

## [2.9.142] — 2026-08-31

### Fixed

- `validateEnv` threw `ReferenceError: fatal is not defined` whenever a
  deployment set `ROHY_PLUGIN_ORIGIN_TOKENS` — the branch pushed to an
  array that does not exist. The variable is `errors`, as the block
  directly below it uses. Caught by ESLint in CI, which is late: the
  branch had no test, so nothing exercised the path it validates.
- Added the missing tests, verified by breaking the fix on purpose: a
  malformed credential map is an error, the credential never appears in
  that error, and a well-formed or absent map is accepted.

## [2.9.141] — 2026-08-31

### Changed

- The installation documentation covers imaging content. `README.md`,
  `docs/INSTALL.md` and `docs/operator/install.md` now name
  `npm run setup:content` as an install **step**, not an option — the
  default case orders four imaging studies, so a learner on the advanced
  channel reaches the PACS room on the first case they open, and without
  content that room is empty.
- All three documents now state which channel a deployment is on:
  `current` is the pre-plugin build with no PACS, Pathology or ECG rooms
  and nothing to install; `advanced` has the rooms and needs the content.
  That distinction existed in the tags and in nobody's documentation.
- The offline route (`--from`), the own-archive route
  (`ROHY_PLUGIN_ORIGINS`), `ROHY_STARTER_CONTENT=off`, and the private-repo
  404 are all documented, along with the known gap: the Docker image and
  air-gap tarballs do not yet carry content.

## [2.9.140] — 2026-08-31

### Fixed

- **The slide bundler selected by id prefix rather than by licence.** It
  kept assets whose id began `cardiac-`, which gave the right answer only
  because the three slides that cannot ship happen to be named `local-*`.
  A naming coincidence was doing the work of a licence control, and it
  would have failed silently in both directions the moment anything was
  renamed. Both bundlers now ask `redistributableAssets()` /
  `redistributableEntries()`, and both name every asset they exclude and
  why — material dropped for want of a licence is something to go and
  establish, not a number to notice later.
- The slide bundle now carries its attribution notices at the top level,
  as the imaging bundle already did.

### Added

- `docs/contributing/imaging-content.md` — the pipeline from finding an
  open dataset to a learner in another country opening the study, with
  the gate at each step and the release checklist. The rule it rests on:
  provenance is recorded at ingest because that is the only moment the
  person who knows is present.
- Vendored pathoyon 0.1.2, which adds `redistributableAssets()` and
  `attributionNotices()`.

## [2.9.139] — 2026-08-31

### Added

- Content is published: **`mohsaqr/rohy-content`, release `content-v1`**
  — 731 MB of imaging (48 entries) and 35 MB of cardiac pathology (27
  slides). `npm run setup:content` installs from it.
- The repository is private, so `setup:content` authenticates: it reads
  `ROHY_CONTENT_TOKEN` or `GITHUB_TOKEN`, falls back to the `gh` CLI when
  that is logged in, and resolves the asset through the GitHub API — a
  private asset's `browser_download_url` is not fetchable with a token,
  the API's asset endpoint is. An unauthenticated request to a private
  release answers **404, not 401**, which reads as a missing release; the
  installer names that case rather than letting someone hunt a
  publishing mistake that never happened. `--from` still needs no token.

## [2.9.138] — 2026-08-31

### Added

- **`npm run setup:content`** — installs the imaging and slide content at
  install time, the way rohy already installs the Oyon models:
  SHA-256 verified, idempotent, safe to re-run. One transfer per
  deployment instead of one per tile per learner, and nothing breaks
  afterwards if the publisher is offline.
- The source is a flag, not a constant. What the installer trusts is the
  checksum, not the host, so the transport is interchangeable — a GitHub
  release, a mirror, a shared drive a colleague downloaded by hand, or a
  stick carried into an air-gapped hospital:

      npm run setup:content
      npm run setup:content -- --from /media/usb/rohy-content
      npm run setup:content -- --only pathology

  The same verification catches the three failures that matter in all of
  them: a truncated transfer, the wrong archive, and the HTML
  interstitial that large-file services hand out instead of a file. The
  check runs **before** anything is deleted, so a bad download cannot
  destroy a working installation.
- **`npm run pack:content`** builds the release archives and records
  their checksums. Gzip takes the imaging bundle from 1,483 MB to 731 MB
  — inside GitHub's 2 GB asset ceiling, which the packer now prints so
  the limit is visible before it is hit.
- `deploy/env.example` now leads with `setup:content`. Most deployments
  need no content-origin configuration at all; the origin variables are
  for the other case, a site serving imaging from its own archive.

## [2.9.137] — 2026-08-31

### Added

- **`ROHY_PLUGIN_ORIGIN_TOKENS`** — a per-deployment credential rohy
  presents to a plugin content origin, so imaging can be hosted centrally
  and closed to the public rather than merely unadvertised. Sent only on
  rohy's own server-to-server fetch; the learner's browser never contacts
  the origin, so the page's CSP stays at `'self'` and the origin need not
  be reachable from the public internet. It is not the caller's
  credential — the proxy still forwards no cookies, no Authorization
  header and no query string upstream — because rohy deciding whether
  this learner may read and the origin deciding whether this
  *installation* may read are two different questions. Malformed is fatal
  at boot; the value is classified as a secret and never appears in a log
  or an error message.
- A 401 from an origin now reports `plugin_remote_unauthorized`, distinct
  from a wrong slide path, because the fix is a credential rather than a
  path.
- `deploy/env.example` documents content origins for the first time — the
  deploy path previously never mentioned them, which is why a deployer
  could follow it end to end and still find empty rooms.
- `deploy/nginx/content-origin.conf.example` — the hosting side, with
  per-deployment bearer tokens, the `types{}` block DICOM needs, and
  access logging that names which deployment is pulling.

### Fixed

- The config docs generator classified `*_TOKEN` as a secret but not
  `*_TOKENS`. A variable holding several credentials is no less secret
  than one holding a single credential.

## [2.9.136] — 2026-08-31

### Changed

- The PACS starter ships **the whole redistributable archive** — 48
  entries, 1.48 GB, 21 attribution notices — rather than a curated
  subset. Curating was tried twice and failed silently both times: a
  hardcoded list of entry ids stopped describing what the product needed
  once the default case became an anterior STEMI, and narrowing to
  abnormal chest removed every normal comparator, which is most of what
  makes an abnormal legible. "Everything we are allowed to send" has no
  such failure mode, and the licence audit exists so that rule can be
  stated: the built origin already ships only `redistributableEntries()`,
  so everything in its catalogue is shippable by construction.

## [2.9.135] — 2026-08-31

### Changed

- The PACS starter bundle is **abnormal chest studies**, selected by a
  predicate over the archive's own metadata rather than a hardcoded list
  of entry ids. The list had gone stale in the way hardcoded lists do:
  it was chosen for breadth of modality before the default case was
  filled with anterior-STEMI content, and shipped no cardiac MRI on a
  platform whose flagship case is an acute myocardial infarction. The
  bundle is now 13 entries — chest radiographs and CT, the full
  echocardiography set including the transoesophageal study and the
  post-infarct free wall rupture, exercise stress, and cine cardiac MRI.

## [2.9.134] — 2026-08-31

### Added

- **A fresh deployment now finds imaging instead of an environment
  variable.** Both plugin rooms were empty until an operator set
  `ROHY_PLUGIN_ORIGINS`, and the Slide Library said so by naming that
  variable at an educator who cannot set one — with no public host to
  point it at, because a content origin is something you build from a
  licence-audited archive. rohy now serves a small bundled one from
  disk when no origin is configured: 14 imaging studies and 27 cardiac
  pathology slides, all CC0/CC BY/CC BY-SA, every attribution notice
  travelling with the pixels. A configured origin always wins, and
  `ROHY_STARTER_CONTENT=off` refuses the samples outright for a
  deployment that must show only its own material.
- **Cardiac histopathology**: a complete infarct ageing series (myofiber
  waviness at 0–4 h through to a dense fibrous scar past two months),
  normal myocardium from 40× to 400×, reperfusion injury with
  contraction-band necrosis, and lymphocytic myocarditis as the
  differential.
- **The default STEMI case is filled out.** Its config went from 349
  bytes to 49 KB: 32 laboratory results validated against the lab
  database, 4 imaging studies, 80 examination findings across 25
  regions, a 6-frame haemodynamic scenario with VF-arrest and
  cardiogenic-shock alternatives, structured history, medications,
  procedures, differential and management plan.
- `npm run starter-content` builds the bundles from the sibling content
  origins. They are gitignored, not committed.

### Fixed

- Pathology slides can be **displayable without being measurable**. The
  catalogue refused any slide without measured optics — correctly, since
  every measurement is `slidePixels × nativeMpp` and a plausible scanner
  value is still wrong data — which also meant a published
  photomicrograph could not enter the library at all. Such slides now
  carry no optics and say so; the ruler and the counting frame are
  withheld rather than reporting a number derived from a guess.

### Changed

- Vendored pathoyon 0.1.1 (`1a00bbe8`).

## [2.9.133] — 2026-08-31

### Added

- **Cardiac imaging in the PACS room.** Twelve licence-audited cardiac
  entries reach the archive: echocardiography (standard TTE and TEE,
  mitral prolapse, post-infarct free wall rupture, aortic valve
  vegetation, Gerbode shunt, constrictive pericarditis, heart failure
  with LBBB, coronary colour Doppler, pacing and exercise stress) and
  cine cardiac MRI (a normal study and heart failure with infarct).
  Every one is CC0, CC BY or CC BY-SA and ships with its attribution;
  the content origin grows to 48 entries and 195 series.

### Fixed

- **Colour ultrasound and angiography display at all.** The vendored
  viewer only ever called the grayscale reader, which raises on three
  samples per pixel, so a Doppler echo or an angiographic run rendered
  nothing.
- **A cine loop plays.** A stack was counted in files rather than
  images, so a forty-frame echo showed as a single still reading
  `Im 1/1`, and it now plays at the rate the loop itself states — an
  echo acquired at 50 fps and replayed at a fixed 12 shows a ventricle
  that looks like it is failing.
- **Compressed (JPEG/RLE) studies display.** The decoder existed and
  nothing called it.
- **A cardiac MRI resolves into readable series.** Studies whose
  exporter reuses one SeriesInstanceUID across an entire examination no
  longer collapse into a single stack of every image, and a cine series
  is grouped by slice level rather than by cardiac phase.
- **The ECG trace is legible.** Its stroke width was a millimetre value
  read as pixels — 0.27 of a pixel — which the browser drew as a pale
  grey wash at every zoom. Calipers carried the same fault.

### Changed

- Vendored radoyon 0.3.3 (`e32735ac`) and cardoyon 0.2.2 (`91dd191f`).

## [2.9.132] — 2026-08-30

### Fixed

- Release artifacts and CI checkouts pass the vendored-package stamp
  gate again (a Finder .DS_Store had been hashed into the ecg stamp);
  the vendor tool now ignores OS junk. Local-only knowledge-base tests
  skip on CI instead of failing on missing sources.

## [2.9.131] — 2026-08-30

### Fixed

- **The PACS room no longer crashes to the error boundary when switching
  studies while images are loading** — a missing frame renders as loading
  instead of throwing mid-render.
- Pending imaging orders announce their real state to screen readers.

## [2.9.130] — 2026-08-30

### Added

- **Ordering imaging now produces images.** Order a study in Radiology
  and the PACS room appears with that study — the case's changed
  version if the author configured one, otherwise the archive's normal
  example — honoring the turnaround clock, with a "View images in
  PACS" link on the radiology report. Studies without archive backing
  say so honestly.

## [2.9.129] — 2026-08-30

### Fixed

- **The ECG studio no longer demands a clinical-review sign-off** to
  publish, and no longer duplicates the case's patient details (age,
  vitals, history) inside the plugin — the case owns the patient.

## [2.9.128] — 2026-08-30

### Fixed

- **The ECG authoring studio can be saved, exited, and scrolled** — the
  host's Done/Discard controls now reach the studio's header slot, and
  the studio scrolls inside the authoring overlay.

## [2.9.127] — 2026-08-30

### Fixed

- A ~180 requests/minute `GET /api/patient-record` retry loop — the
  record-init effect no longer re-arms on every render.

## [2.9.126] — 2026-08-30

### Fixed

- **Radiology imaging works end to end.** The case editor lists rohy's
  full 74-study catalogue, relays the content origin's archive of real
  radiographs (with thumbnails), and the learner PACS room resolves and
  renders the authored study. Without a configured origin the editor
  says so instead of showing an empty catalogue. The series loader now
  accepts the origin's v2 indexes.

## [2.9.125] — 2026-08-30

### Fixed

- **You can exit the ECG and PACS rooms again, and the ECG room
  scrolls.** The workstation was viewport-sized inside a smaller pane,
  pushing the room navigator out of reach; the shell now takes its
  height from the host, the tracing stays put, and the interpretation
  rail scrolls in its own pane.

## [2.9.124] — 2026-08-30

### Fixed

- **`POST /api/sessions` dedup responses carry the full create shape**
  (id, case_id, user_id, student_name, tenant_id) plus the reuse note.
- e2e suite green end-to-end (91/0/14, three consecutive runs); new
  `ROHY_DISABLE_GENERAL_RATE_LIMIT` escape for test harnesses — never
  production.

## [2.9.123] — 2026-08-30

### Changed

- **Locale catalogues synced across all six languages**: review-session
  strings, 148 new PACS workstation keys (740 machine translations,
  flagged for native review in the status sidecars), and the ECG room
  vocabulary as ICU plurals.

## [2.9.122] — 2026-08-30

### Added

- **A 12-lead ECG reading room (Cardoyon) as the third RPS-1 plugin.**
  Educators author calibrated tracings from curated presets or uploads;
  learners record a structured read with notes and measurements; the
  rubric never reaches the learner's browser. Vendored and stamped like
  PACS and Pathology (`npm run vendor -- ecg` / `-- ecg-styles`).

## [2.9.121] — 2026-08-30

### Changed

- **PACS workstation lifted to Radoyon 0.3.1**: hanging layouts, real
  radiographs, compressed pixel decode (RLE/JPEG), reader's report pane,
  and the new two-library case editor.

## [2.9.120] — 2026-08-30

### Changed

- Pathology package re-vendored at upstream's hardening commit
  (`befc00c4`); stamps verified.

## [2.9.119] — 2026-08-30

### Added

- The help center and onboarding tour are fully localized (`help`
  namespace, six locales).

## [2.9.118] — 2026-08-30

### Fixed

- Oyon capture widget reports loading/local-only/error states honestly;
  the vendored element no longer throws at load when webgazer is absent.

## [2.9.117] — 2026-08-30

### Fixed

- **A rate-limited or 5xx token verify no longer logs you out** — only
  401/403 are definitive; everything else retries.
- Login/register errors carry status+code to the UI, localized.
- Profile password change enforces the same policy as the server.

## [2.9.116] — 2026-08-30

### Fixed

- Chat remembers the active agent tab; agent vs transport failures are
  distinguished in the banner.
- A failed tutor reply in the discussion room is surfaced as an alert
  instead of silently dropped.
- Config panel shows the effective discussant override.

## [2.9.115] — 2026-08-30

### Fixed

- TNA dashboard shows explicit empty states; the clusters spinner
  terminates when there is nothing to cluster.
- Patient-record context is memoised; storage registry dropped a dead key.

## [2.9.114] — 2026-08-30

### Fixed

- Patient monitor renders only vitals that exist — no NaN traces.
- Orders drawer dropped its retired labs surface (1142→267 lines).
- Treatment effects hook is referentially stable across ticks.
- Lab panel quick-search aliases use full test names (a bare "WBC"
  matched CSF tests into blood panels).

## [2.9.113] — 2026-08-30

### Fixed

- **Identity timestamps are UTC ISO** (migration 0052; automatic on boot,
  with the standard pre-migration backup).
- Students receive an allow-listed projection of agent templates — never
  educator prompt internals.
- Cohort member counts include only live student memberships.
- The model dropdown detects upstream catalogue additions.

## [2.9.112] — 2026-08-30

### Added

- **An error boundary around the app and each plugin room** — a render
  crash shows a localized retryable fallback instead of a white screen,
  and a plugin crash is contained to its room.

### Fixed

- Room-change events are stamped synchronously, so analytics ordering
  survives a crashing room.

## [2.9.111] — 2026-08-30

### Fixed

- Pale `-50` tint compatibility selectors no longer substring-match `-500`
  classes (24 selectors moved to whole-token `[class~=…]` matching).

## [2.9.110] — 2026-08-30

### Fixed

- **Alarm logging and notification persistence work again for
  cookie-authenticated users** — four dead pre-cookie token guards removed.
- Muting notifications (minSeverity, DND, source mutes) no longer stops
  backend persistence; "be quieter" is not "stop recording".

## [2.9.109] — 2026-08-30

### Fixed

- **A token refresh can no longer log you out.** Every JWT now carries a
  unique `jti`, and a refresh that cannot record its server-side session
  fails with 500 instead of silently revoking the caller's own token.
- The CSRF cookie TTL is derived from the same `authTtlSeconds` as the
  auth cookie (new `server/middleware/authTtl.js`).

## [2.9.108] — 2026-08-30

### Changed

- **The lab catalogue moved out of the repo root, and the Docker special case
  went with it.** `Lab_database.json` and `heart.txt` sat at the root only
  because that is where they were first written — `radiology_database.json`,
  `treatment_effects.json` and `lab_loinc_mapping.json` have always lived in
  `server/data/`. They are now `server/data/lab_database.json` and
  `server/data/lab_cardiac_tests.txt`.

  The point is what this deletes. The Dockerfile carried two explicit `COPY`
  lines for these files, added after a release shipped with an empty lab table:
  the directory-level `COPY … /server ./server` missed them because they were
  not under `server/`. Those lines are gone. The files now travel with the
  directory that already ships, so the failure mode is structurally impossible
  rather than prevented by a comment someone has to keep reading.

  Five readers updated (`labDatabase.js`, `seed-lab-tests-from-json.js`,
  `clamp-turnaround-defaults.js`, `orders-routes.js`, `admin-routes.js`).
  Verified from the new path: 222 tests across 33 groups, cardiac set merged.

- `codecov.yml` → `.github/codecov.yml`, a location Codecov reads natively.

### Fixed

- **`POST /api/admin/seed/lab-tests` has never worked.** It read
  `../../Lab_database.txt` — a file that has never existed in this repository —
  and then `JSON.parse`d it, so the endpoint returned 404 on every call since it
  was written. It now reads the catalogue the rest of the platform uses.

## [2.9.107] — 2026-08-30

### Changed

- **The repository root is readable again.** It carried four superseded planning
  documents, two setup scripts still branded with the pre-rename product name, an
  agent note that should never have been committed, and roughly twenty untracked
  scratch files — notes, screenshots, `.docx` exports, air-gap tarballs and a
  built docs site. The root is the first thing a contributor reads.

  Planning docs moved to `docs/design/` (`i18n-plan.md`, `voice-2.0-plan.md`,
  `voice-defaults-plan.md`, `audio-improvements.md`) and the demo case to
  `docs/examples/`. **42 files** referencing them were updated — they are cited
  from source comments, migrations, scripts and tests, not only from docs.

  `SETUP_ENV.sh` / `.bat` removed: unreferenced, and still printing "VipSim
  Authentication Setup" from before the rename. `server/.env.example` plus
  `docs/INSTALL.md` have covered this for a long time.

  Everything else is now ignored rather than deleted — the scratch files stay on
  disk, they just no longer appear in `git status`. `.dockerignore` gained the
  same entries, since a local `docker build` sees the working directory and not a
  clean clone.

  One reference was deliberately left stale: `0034_voice2_provider_follows_voice.sql`
  still names `VOICE2_PLAN.md` in a comment. Applied migrations are checksum-
  tracked and editing one throws at boot — rewriting that comment broke the whole
  suite until it was reverted. A stale name inside an immutable file beats a boot
  failure.

  `Lab_database.json` and `heart.txt` deliberately stay at the root: the runtime
  reads them from there, and a repo-root runtime file has to survive both the
  `.dockerignore` and the explicit `COPY` in the runtime stage. Moving them is
  the exact shape of a bug this project has already shipped twice.

## [2.9.106] — 2026-08-30

### Changed

- **README opens with what Rohy actually is.** Rohy combines the diagnostic depth
  of virtual patients with the time pressure of educational escape rooms: the
  patient can be diagnosed and treated, but only if the student works fast enough
  and in the right order. The intro now says that, credits the **CRETIC** project
  (Optimizing Clinical Reasoning in Time-Critical Scenarios, led by Sonsoles
  López-Pernas, funded by the Research Council of Finland), and explains the name
  — *Rohy* is the Egyptian Arabic word for soul or spirit.

  A new **"Instruments, not pictures of instruments"** section states the fidelity
  claim plainly: a real DICOM reading room driven by window width and level, whole-slide
  pathology measuring in microns from scanner metadata, a twelve-lead ECG
  workstation with calibrated paper and working calipers, and a bedside ECG that
  is generated rather than looped.

## [2.9.105] — 2026-08-30

### Changed

- **README: every count removed, and a screenshot tour added.** The counts had
  already drifted — it claimed *24 versioned migrations* against 51 on disk,
  *225 lab tests* in one place and *215* in two others, *65 tables* in one and
  *40+* in another. A number in a README is a promise to update it on every
  release, and that promise is never kept; each one is now replaced by the thing
  it stood in for. The two survivors are constraints, not inventories: the 1–5
  minute turnaround band, which is an actual clamp, and "3D".

  A new **A tour of the interface** section embeds thirteen screenshots in the
  order a learner meets them, with commentary on what each screen shows about the
  design rather than a caption of what is visible.

## [2.9.104] — 2026-08-30

### Fixed

- **"Last Active" in the Users tab was stale by the viewer's UTC offset.**
  `users.last_login` was written with `CURRENT_TIMESTAMP`, whose
  `YYYY-MM-DD HH:MM:SS` shape carries no zone marker although sqlite means UTC,
  and `usersUi.js` read it with `Date.parse`, which treats that shape as LOCAL.
  Reported from the field as "3 hours behind"; reproduced here at UTC+3 to the
  second. Migration 0050 never touched this column.

- **The order tables held both timestamp shapes at once — caused by 0050.**
  That migration normalised `investigation_orders` and `treatment_orders` rows
  but did not fix their writers, so every order since went back in as legacy.
  Worse than uniformly legacy: `ORDER BY available_at` is a string sort, so
  `' '` (0x20) puts every legacy row before every ISO row whatever the instants
  were; and `OrdersDrawer`'s `available_at + 'Z'` — correct while all rows were
  legacy — produced `...ZZ` and an **Invalid Date** for exactly the rows 0050
  had converted, breaking the worklist countdown on pre-existing orders.

  Ten writers fixed, including three INSERTs silently leaning on
  `DEFAULT CURRENT_TIMESTAMP` (a column default sqlite cannot alter without
  rebuilding the table, so the fix is to name the column). New `sqlNowPlus()`
  covers the deadline form. Three readers now use the shared `timeMs`, which
  accepts either shape — they must keep doing so while deployments catch up.

- **Migration 0051** normalises `users.{last_login,locked_until}`,
  `investigation_orders.{ordered_at,available_at,viewed_at}` and
  `treatment_orders.{ordered_at,administered_at,completed_at,discontinued_at}`.
  Same double guard as 0050, verified on a seeded database: `SUM(julianday)`
  byte-identical before and after, idempotent on re-run, and an unparseable row
  left exactly as it is rather than nulled.

### Changed

- **The time-contract test now scans `UPDATE`s.** It checked `INSERT INTO
  <table> ( … )` column lists, and an UPDATE names no column list — so
  `UPDATE users SET last_login = CURRENT_TIMESTAMP` was invisible to it *by
  construction*, not merely missed. Green suite, live bug, one line apart, for
  eleven releases. The new scanner is a curated (table, column) list rather
  than a blanket `CURRENT_TIMESTAMP` ban: ~40 `updated_at` / `deleted_at`
  writes remain and nothing renders them, and a rule that fires on those is
  noise that ends up disabled.

## [2.9.103] — 2026-08-30

### Fixed

- **Selected medications were unreadable in the Treatments room.** The row built
  its class name by interpolation — `` `bg-${color}-900/30` `` — and Tailwind's
  JIT only emits classes it can see written out in the source. The class was
  never generated, so the selected row had **no background at all** and its
  `text-white` label sat on whatever was behind it. It affected only the
  Medications tab because only that tab colours rows by category, exactly as
  reported.

  Nothing can catch this: the markup is valid, devtools shows the class, and
  there is no error. The repo already warned about the trap twice, in
  `RoomNavigator.jsx` and `AuscultationPanel.jsx` — `TreatmentPanel` predated
  both notes and violated it in three places, with a fourth in
  `CaseTreatmentConfig`.

  All four now read from `treatmentTheme.js`, where every class string is
  literal and complete. An unknown colour falls back to a plain visible style
  rather than to `''`, which would reproduce the bug for any category the
  palette has not met. A source scan fails the build if an interpolated colour
  utility returns. Reported against v2.9.82.

## [2.9.102] — 2026-08-30

### Fixed

- **Course self-check headers rendered `Q{{I}} OF {{N}}`.** rohy runs
  `i18next-icu` for **all** messages (Finnish and Swedish plurals need it), and
  ICU's placeholder is `{x}`. The lessons module was ported from LAILA, which
  used plain i18next `{{x}}` — so ICU found no placeholder and emitted the
  braces verbatim. Nothing can warn about this: to the parser it is literal
  text.

  One key was reported; **ten** were broken, including the shared table footer
  ("Showing {{from}}–{{to}} of {{total}}") on every paginated lessons table.
  All ten converted, and a source scan now fails the build if a `{{x}}`
  defaultValue reappears in that module.

  `{{count}} file(s)` became a real ICU plural while it was open, since
  avoiding "file(s)" is what ICU was turned on for. Reported against v2.9.82.

## [2.9.101] — 2026-08-30

### Fixed

- **The case summary showed learners `thighRight` and `upperBack`.** Debriefing
  is where a learner reviews what they examined, and the one surface that
  bypassed `regionLabel()` was that summary — `CaseSummaryModal` rendered the
  stored `body_region` id directly, while the exam room three clicks away said
  "Right Thigh" for the same finding. `exam_type` had the same problem.

  Both now go through the exam room's own `regionLabel` / `techniqueLabel`
  resolvers, which fall back to the raw id for author-defined regions — worse
  than a name, far better than blank. The resolvers live in the `examination`
  namespace, so the modal takes a second `tExam` hook, the same pattern
  `PhysicalExamEditor` uses. Reported against v2.9.82.

## [2.9.100] — 2026-08-30

### Fixed

- **Centrality tabs in the Network view read "Sna.m in strength".** The LAILA
  i18n shim humanises any key it has no override for — strip a `ns:` prefix,
  swap underscores for spaces, capitalise. That fallback keeps new upstream keys
  readable, but it does not strip a *dotted* prefix, so `sna.m_in_strength`
  became "Sna.m in strength" and the four visible tabs all named an internal
  key. Seven measures now have explicit labels, the same way the `sna.layout_*`
  family already did. Reported against v2.9.82.

## [2.9.99] — 2026-08-30

### Fixed

- **A saved per-case discussant override never displayed, and re-saving
  silently reverted it.** `GET /cases/:id/agents` returns the merged
  `{...template_config, ...config_override}` object as `config`, and sends **no**
  top-level `unlock_trigger` and no per-case `context_filter` — the top-level
  `context_filter` it does send is the *template's*. The editor read
  `editingAgent.unlock_trigger` and `editingAgent.context_filter`, so both
  controls showed the default however the case was actually configured. Opening
  the editor for any other reason and pressing Save then wrote those defaults
  back over the educator's real setting.

  Both now read `editingAgent.config?.<key>` first, which is where the value has
  always lived. Found while adding a third control to the same panel in v2.9.98
  — that one was written against `config` from the start, and would otherwise
  have inherited the same defect.

## [2.9.98] — 2026-08-30

### Added

- **An educator can show learners their own encounter record at debrief.** Off
  by default, per case. When on, the debrief screen offers a read-only "Your
  actions" panel — the same record the discussant is given, with the operator
  affordances removed: no force-sync, no raw sync error, no JSON export. A
  learner has no use for those and no business seeing them, so `readOnly`
  removes them rather than disabling them.

  Timing is the whole point of the setting. During the case the panel would be a
  checklist that does the remembering for the learner; after it, the same list
  is a reflection aid. Some educators will also want the learner to reconstruct
  the encounter unaided first, which is why it stays off unless asked for.

  Stored in the discussant's existing `case_agents.config_override` blob, so
  there is **no migration** — `cases.config` and `config_override` are JSON
  columns — and no new fetch: `GET /cases/:id/agents` already merges
  `{...template_config, ...config_override}` and `fetchDiscussantForCase` already
  carries the result to the client. The flag is read as `=== true`, so a truthy
  string or a stray `1` in the blob is not consent.

## [2.9.97] — 2026-08-30

### Added

- **The discussant is finally told what the learner actually did.** Every
  clinically relevant act has been logged to `patient_record_events` in eight
  verbs since the beginning — and nothing ever read them back. `toNarrative()`
  had exactly one call site: the debug panel retired in v2.9.96. Meanwhile the
  discussant's own case context ended by apologising for the absence of that
  data ("ask the learner about what they did rather than assuming"), a sentence
  that papered over the gap convincingly enough that nobody looked.

  `server/services/encounterRecord.js` renders those rows into a prompt block
  that `/proxy/llm` appends **server-side**, on the same terms as the
  observed-affect note: read from the database, never from client text. The
  browser holds the same record and could have sent it, but then a learner's
  own client would be dictating what their debriefing tutor believes they did —
  and the omission a learner most needs to discuss is the one they would most
  like to leave out.

  The block states that an absent action did not happen, because the gap is the
  teaching point: a model told only what *did* occur treats a short record as
  missing information and debriefs on nothing.

- **Rendering is per-verb, because the named columns are a lossy projection.**
  `patient-record-routes.js` writes nine named columns and then stores the whole
  event again as JSON in `details`. Four fields survive only there: `technique`
  (EXAMINED), `dose` and `route` (ADMINISTERED), `parameter`/`from`/`to`
  (CHANGED), and `test_name` (ELICITED). A generic renderer emits "gave Aspirin"
  and "observed change in heart_rate" — technically true, useless to debrief
  against. Each verb now has its own formatter.

- **Which agents receive it is an allowlist, not a denylist** — `discussant`,
  `nurse`, `consultant`, `pharmacist`, `technician`. A patient who can recite
  their own troponin is not a patient, and a relative does not know what was
  ordered from another room; either breaks the simulation in a way the learner
  cannot detect or challenge. An agent type nobody has considered yet therefore
  receives nothing until somebody decides it should.

  The type is read from `agent_templates` by the template id the client names,
  so the client chooses *which* agent and the server decides what that agent may
  know. A source-scanning test pins that the route still consults the gate — a
  gate nobody calls passes every unit test ever written.

## [2.9.96] — 2026-08-30

### Security

- **The "Memory" tab was a developer debug panel shipped to every learner.**
  `PatientRecordViewer` — whose own header said "can be hidden later but useful
  for development/debugging" — has been a floating pill in every student's
  session since 2026-01-15 (`c3f65d9`), carrying a force-sync button, a raw
  sync-error dump and a JSON export of their own session. It is now admin-only,
  gated by an `isAdmin` prop that fails closed when a call site omits it: an
  undefined prop is not permission.

  Nothing had gated it because nothing had been *written* to gate it. A React
  tab in an array is visible to everyone by default, and a default does not
  show up in review the way a wrong line does. The `isAdmin` prop already
  existed in `App.jsx` — it was passed to the component on the line above and
  never to `OrdersDrawer`. When auditing exposure, look for surfaces with no
  role predicate at all, not for ones with the wrong predicate.

  Learners meet the same record at debrief instead, read-only, when the
  educator turns it on for the case (v2.9.98).

## [2.9.95] — 2026-08-29

### Fixed

- **`kb -- stale` reported "0 of 7 open bugs" while all seven were invisible to
  it.** A bug that cites no file was skipped by a bare `continue`, so a set it
  had never examined printed as a clean result — "0 of 7 have later work" reads
  as *checked and clear* when it meant *not checked at all*. It now lists what
  it could not check and says why. A tool that filters silently will eventually
  report an empty set as an all-clear.

- **The bug parser never scanned the Verdict column**, which is where the pilot
  triage puts its reasoning and every file it names — its remaining column is
  only `Effort: ½ day`. All 13 of that report's findings therefore carried no
  code references at all, which is what made them invisible to `stale`.

- **`statusOf` classified prose by substring, and the words overlap.**
  `CONFIRMED (design gap)` (an open defect) and `DESIGN/GAP — …` (an undecided
  question) collided, and an `ALREADY` rule swallowed "the data model already
  allows it". Rewritten as ordered rules — fixed, then nothing-to-build, then
  confirmed-defect, then undecided — because the order is what disambiguates
  words that legitimately appear inside one another. `EXISTS` (the reporter
  asked for something already shipped) and a bare `DESIGN` are now classified
  instead of falling through to `unknown`, which read as "nobody looked".

## [2.9.94] — 2026-08-29

### Added

- **A knowledge base for the repository.** `npm run kb:build` derives one
  SQLite file from what the repo already holds — 536 commits, 128 releases and
  the 330 individual changes inside them, 41 triaged bugs, 318 learnings, 50
  migrations, 36 agent notes and memory files, and 140 documents — with FTS5
  search across all 1,579 of them. `npm run kb -- search "audit chain"`,
  `-- file server/routes/orders-routes.js`, `-- bugs --status open`,
  `-- release 2.9.93`, `-- stats`. Modelled on Carm's `data/knowledge.db`.

  Two deliberate differences from the original:
  - **Derived, never authored.** Every row is parsed from git or from markdown
    already in the repo, and the build drops and rebuilds from scratch in about
    three seconds. There is no second source of truth to forget to update.
  - **Never committed.** Carm's equivalent was re-committed on every update and
    now accounts for 6.24 GB of that repo's history, with its website copies
    adding 2.6 GB more — recorded in its own `AGENT-NOTE-git-bloat.md`. Ours is
    gitignored.

- **`npm run kb -- stale`** — open bugs with later work on the files they
  blamed. A triage report is a snapshot: it records what was true the day it was
  written and is almost never edited when the fix ships, so `bugs --status open`
  over-reports. This lists each still-open bug beside the later commits that
  touched exactly the files it cited. It does not claim anything is fixed — a
  confidently wrong record is worse than a stale one — it is a prompt to
  re-triage. It currently flags **14 of 21** open bugs.

- Documentation: `docs/integrator/knowledge-base.md`.

### Fixed

- Three defects the tool found in itself while being built, each caught by a
  view rather than by a crash:
  - **The table parser read 32 of `MANIFEST.md`'s 50 migration rows** and
    reported success. Strict markdown ends a table at the first blank line;
    that file spaces its rows out for readability. Blank lines inside a table
    are now tolerated, and a test asserts the parser reads exactly as many rows
    as the file contains.
  - **Prose citations never resolved to a module.** Reports and learnings cite
    `orders-routes.js:1745`, not the full path, so 17 of 41 bugs and 99 of 318
    learnings classified as "unclassified" while the modules they were plainly
    about read zero. Basenames now resolve through an index learned from every
    path in git history, ambiguity broken by frequency and then alphabetically
    so rebuilds stay deterministic. Unclassified bugs: 17 → 1; learnings:
    99 → 35.
  - **Root-level files had no home.** Every version bump touches
    `package.json`, so "unclassified" was the single largest module in the repo
    at 182 commits and told nobody anything. They are `repo:meta` now.

## [2.9.93] — 2026-08-29

### Fixed

- **Two timestamp shapes lived in the same columns, and the ordering was wrong
  because of it.** Anything a browser wrote arrived as
  `2026-08-29T12:34:56.789Z`; anything falling through to sqlite's
  `DEFAULT CURRENT_TIMESTAMP` was written as `2026-08-29 12:34:56` — also UTC,
  but with a space, no zone marker and no milliseconds. sqlite's own date
  functions read the two identically (`julianday(iso) - julianday(space)` is
  exactly `0.0`), so every `julianday()` and `date()` filter was always correct,
  which is why this survived so long. Two things were not correct:
  - **Ordering.** These columns have TEXT storage, so `ORDER BY <ts>` is a
    *string* sort, and `' '` (0x20) sorts before `'T'` (0x54) — a row a full day
    later sorted first. Measured on the development database: **2169 of 3119
    `learning_events` rows sat in the wrong position**, from only 107 legacy rows
    among 3012 conforming ones. A minority shape is enough to scramble the
    majority. After migration 0050: 0.
  - **Rendering.** `new Date('2026-08-29 12:34:56')` is not an ISO string, so
    browsers parse it as *local* time and every server-stamped row rendered at
    the viewer's UTC offset — three hours out in Europe/Helsinki, a different
    number per viewer, and a different number across a DST boundary.
    `interactions`, `login_logs` and `emotion_logs` were 100% server-stamped, so
    in the unified Activity view every chat turn sat hours away from the learning
    events between which it belonged.

  Migration 0050 rewrites the legacy shape across nineteen tables. It is a
  reformat, not a reinterpretation — verified by `SUM(julianday(timestamp))`
  being byte-identical before and after — and each statement skips rows that
  already conform and rows sqlite cannot parse, so an unexpected value is left
  alone rather than nulled.

- **The correct parser already existed and nothing imported it.**
  `eventTimeMs()` in `activityTime.js` had handled this exactly right, with a
  comment naming the bug, and was used by its own file and nowhere else. It is
  now `timeMs()` in `server/shared/time.js`, the one definition both sides use.
  Twelve analytics call sites that parsed naively now go through it, including
  six byte-identical private copies of the same `fmtTime` helper — one bug
  written six times — replaced by `src/utils/formatTime.js`.

- **The cross-source merge in the Activity view was a string sort too**
  (`localeCompare` on the raw value, across fourteen tables). It now sorts on
  parsed time, so it cannot silently mis-order the day a fifteenth source
  arrives carrying something else.

- **A subprocess-free defect in the vendored pathology plugin**: it wrote
  `plugin_assets` timestamps by omitting `created_at` from its INSERT and by
  naming `CURRENT_TIMESTAMP` in three UPDATEs — a plugin quietly choosing a
  second shape in a host table. Fixed upstream (pathoyon `a2c9b14`) and
  re-vendored; the package now pins the rule with its own source-scanning tests
  so the author sees the failure before the host does.

### Changed

- **The server owns the clock; the learner's device is recorded, not trusted.**
  `/learning-events/batch` used to persist whatever the browser put in
  `timestamp`, unverified — so a device set a few hours wrong dragged a whole
  session away from the chat turns beside it, indistinguishable afterwards from
  a genuine overnight resume. The server now stamps `timestamp` itself and keeps
  the browser's reading in the new `learning_events.client_time`, which turns
  clock skew from an invisible corruption into a measurable per-event column.
  Spacing is preserved exactly: each event reports how long before the flush it
  happened and the server subtracts that from its own receipt time, so the gaps
  time-on-task and TNA actually read are unaffected. A client that sends neither
  field still works.

- **`system_audit_log` is deliberately excluded from the rewrite.** Its
  `timestamp` is inside the tamper-evident hash (`canonicalRow()` emits it as
  `ts`), so reformatting it would make all 509 historical rows fail verification
  — the chain cannot tell a reformat from a forgery, and that is the property it
  exists to have. It gains `ts_utc`, a VIRTUAL generated column plus an index;
  ordering and date filtering moved to it. Verified by
  `scripts/verify-audit-chain.js` producing byte-identical output with and
  without the column.

### Added

- **RPS-1 §17 "Time"** — one contract for every instant rohy stores or transmits,
  with rules R31 (a plugin takes every instant from `ctx.now()`) and R32 (an
  INSERT into a shared plugin table names its time column, because a column
  DEFAULT cannot be altered in sqlite and the guarantee rests entirely on the
  statement). Both pinned by source-scanning tests in the host *and* in the
  package, so a plugin author fails in their own repo first.

- **`ctx.now()` and `ctx.emit()` on the plugin server context.** A plugin's
  server work had no way into analytics: a slide import that ran for four
  minutes wrote `plugin_jobs` rows and not one learning event. `ctx.emit()`
  writes a server-side learning event, restricted to verbs the plugin declared
  in its manifest — the same rule the ingest route applies to a browser — with
  the trinity derived from the session and the timestamp taken from the server,
  so a plugin can say what happened but never when.

- **`plugin_jobs` as the fourteenth source in the Activity view.** Operational
  plugin work is not learner activity and is deliberately not dressed as a
  learner verb; it now appears beside `system_audit_log`, carrying the job's
  phase and its failure reason.

- Documentation: `docs/admin/system-logs.md` gains "Timestamps and time zones"
  and "Where Activity-view rows come from" (all fourteen sources, and how the
  two halves of plugin telemetry differ).

## [2.9.92] — 2026-08-29

### Fixed

- **A race in the PACS room test, surfaced by re-vendoring.** It waited for the
  series rail to appear and then read the logged analytics verbs *synchronously*.
  Those are two independent async effects, and assuming an order between them is
  a race — radoyon's lazy-loading path (vendored at `029e4e1` in 2.9.91) moved
  the emit later, so it passed on a fast machine and failed in CI with
  `expected [] to include 'OPENED_STUDY'`. The verb assertions are now awaited.
  A vendored upgrade changing *when* something happens is exactly the class of
  break the stamp makes visible; the test just had to stop assuming.

## [2.9.91] — 2026-08-29

### Added

- **RPS-1 §16 — the vendoring contract, one standard for every vendored plugin.**
  rohy carries byte-identical copies of `pathoyon` (client and server halves) and
  `radoyon`, because it ships a Docker image and an air-gap bundle and a
  `file:../Radoyon` dependency resolves on a laptop and nowhere else. Vendoring
  was never the mistake; *untracked* vendoring was.
  - **`.vendor.json`** in each vendored folder records the package, version,
    upstream commit and a content hash. Rules **R27–R30**.
  - **`npm run vendor`** / `npm run vendor -- <id>` / **`npm run vendor:check`**
    replace the pathology-only shell script. The registry lives in
    `scripts/vendor-plugins.mjs`; a package may ship its own installer (radoyon
    does) and the host delegates to it, then verifies the stamp it wrote. One
    contract, one gate, more than one permitted implementation.
  - **`tests/server/vendored-packages.test.js`** fails the build on a missing
    stamp or a copy edited in place. Honest about its limits: a stamp proves
    provenance and integrity, not *currency* — a copy three commits behind hashes
    perfectly against its own stamp, so staleness is reported by `vendor:check`
    where the upstream checkout exists.
  - `docs/integrator/vendored-packages.md` for the day-to-day workflow.
  - This closes a real gap: `src/components/pacs/` had sat frozen at one commit
    while both repos advanced, and nothing in rohy said so or could have —
    `portability.test.js` checks imports, not currency, and the room's own tests
    stay green against stale code. rohy's copy is now current with radoyon
    `029e4e1` and stamped.

### Fixed

- **A conversion job could starve the server it runs on.** libvips uses every
  core by default; measured on the 4-core target server, one `dzsave` took
  **301% CPU for 21 seconds**. `ctx.runBinary` now bounds image tools to half the
  machine's cores (`ROHY_PLUGIN_VIPS_CONCURRENCY` overrides). This also keeps the
  measured peak RSS honest, since libvips' memory scales with thread count.
- **A subprocess inherited every secret rohy holds.** `runBinary` passed the
  parent environment straight through, so `vips` ran with `JWT_SECRET` and every
  provider API key readable. The child now gets an allowlist — `PATH`, `HOME`,
  `LANG`, `VIPS_CONCURRENCY` — built by `childEnv()`, which is exported so the
  policy is testable rather than buried in a spawn call.
- `gen-config.mjs` listed `PATH`, `HOME` and `LANG` as rohy configuration once
  the spawner read them. They are the operating system's, not knobs an operator
  sets; inherited names are now skipped unless `ROHY_`-prefixed.

## [2.9.90] — 2026-08-29

### Fixed

- **`npm run build` failed on `main`: the frozen plugin manifest was missing
  `pacs`.** `server/shared/plugins/manifests.generated.js` is the snapshot the
  SERVER reads, and it had been regenerated from a working tree in which
  `src/plugins/pacs/` was still untracked — so once that plugin was committed,
  the generated file listed only `pathology`. `plugins:check` correctly reported
  drift, `prebuild` runs it, and the Docker "Install from scratch" workflow
  failed. Regenerated with both plugins; additive only, no manifest content
  changed.

## [2.9.89] — 2026-08-29

### Added

- **Settings → Plugins.** The admin surface for RPS-1 1.4's settings slot, and
  the last piece of slide import. The host renders it **generically from the
  schema each manifest declares**: one card per declared group, one control per
  field type (`boolean`, `int`, `bytes`, `enum`, `enumList`, `origins`). A second
  plugin gets an admin page by adding a `settings` block to its manifest, not by
  anyone writing another React screen — which is the difference between closing
  §14.4's gap and closing it once. A plugin without the slot is simply not
  listed.
  - **Save sends only the keys that changed.** The PUT is a key-presence merge,
    so sending every field would overwrite a value another admin edited between
    the page loading and the click.
  - An `enum` sends the value **in the type the schema declared**. A `<select>`
    hands back a string, a `tileSize` is a number, and `"1024"` would be refused
    by the server's own validator.
  - The server's field-level error is shown verbatim, because it names which of
    the four cards is wrong.
  - An **Imported slides** table lists every managed asset whatever state it is
    in, with its failure reason and Remove. It renders nothing at all until it
    knows whether this deployment has a managed library — "no library" and "an
    empty library" are different, and a header that appears then vanishes is
    worse than one that arrives a beat late.
- **`docs/admin/pathology-slides.md`** — the educator, admin and operator
  workflow end to end: the five states, why an uncalibrated slide is not offered,
  the two halves of a library, the three things an operator provisions, and the
  limits (one conversion at a time, an interrupted import restarts, no
  multi-file formats yet).
- Plugin standard **§7a.2 — the managed library**: the prefix table, the three
  rules that keep the host's `/library` and the bundle's prefixes from
  destroying each other, and why the two halves fail independently.

### Fixed

- **The end-to-end import test was order-dependent.** Its cases shared one
  asset, so the re-import case reset the calibration the case before it had just
  set — invisible in isolation, intermittent under full-suite load. Each case now
  imports its own slide.

### Notes

- The 29 new admin-settings strings are English in de/es/fi/it/sv, recorded in
  `src/locales/.status/*.json` as `state: 'new'`. `translate-locales.mjs` runs
  through the app's own LLM proxy, which needs a live server and a provider key;
  the keys are seeded so the locale key sets stay identical (which
  `locales-integrity` requires) and the translation pass is visible as
  outstanding rather than silently missing.

## [2.9.88] — 2026-08-29

### Added

- **An educator can paste a link and get a tiled slide.** The editor half of
  slide import, and the end of the chain the last three releases built.
  `hostAssetService` gains `importUrl`, `pollJob`, `cancelJob`, `remove` and
  `calibrate`; Case Studio's slide library grows an **Import from link** panel
  with the live phase, plus Remove on a failed import and a calibration form on
  a slide whose file carried no optics.
  - `available` stays **false** even though the service now writes. It is not a
    general "can this do things" flag — in the editor it gates the *scan/process*
    panel specifically, and a host has no source to scan. Setting it true would
    render a "Scan source" button that can only ever answer *"Scanning requires a
    configured asset service."* The import panel is gated on `importUrl` being
    present, which is the capability it actually needs.
  - `list()` merges the catalog with the plugin's own `/assets`, so a slide that
    is still importing or has **failed** is visible. Without it an author who
    pasted a link had no way to see what became of it. A 404 or 503 from
    `/assets` reads as "there is no managed half"; a 403 is re-thrown, because
    showing an empty library and calling it normal hides a real problem.
  - A failed import **rejects** the poll promise with the server's reason rather
    than resolving with a sad object — the editor's `catch` is what puts the
    reason in front of the author.
  - New `DELETE /api/plugins/pathology/assets/:assetId`. The directory removal
    is the **host's** (`ctx.removeAssetDirectory`), not the plugin's: the asset
    id arrives from a URL parameter, and unlike a bad read a bad recursive
    delete cannot be undone by retrying. Two checks — the id must have the shape
    the host generates, and the resolved path must still be inside the library.
  - A full end-to-end test drives the whole stack against **real libvips** and a
    real slide over HTTP: enable → allow an origin → import → tile → calibrate →
    offer → remove. Skipped where `vips` is absent, which is honest: the feature
    genuinely does not work without it.

### Fixed

- **A deployment that imports slides but ships no content bundle had an
  invisible library.** `GET /catalog` answered 503 the moment no content origin
  was configured, because before 1.4 the bundle was the only source there was —
  so slides on disk, with rows in the database, were reported to the editor as
  "this plugin has no catalog". The two halves now fail independently: the
  bundle's absence is *named* in the response (`bundleUnavailable`) so the editor
  can say which half is missing, and 503 is reserved for having genuinely
  nothing to show. Found by the end-to-end test, not by review.

## [2.9.87] — 2026-08-29

> Released as 2.9.87 rather than 2.9.86: this work and the PACS room below were
> developed in parallel and the PACS commit absorbed these files, so the two
> shipped in one commit under 2.9.86 while `package.json` had already moved to
> 2.9.87. Kept as separate sections because they are separate features.

### Added

- **Pathology can import a slide from a link.** The first user of the server
  slot: Pathoyon's `server/` module is vendored into `server/plugins/pathology/`
  the same way its `src/` already is, and the host mounts it at
  `/api/plugins/pathology/` (`POST /imports`, `GET /jobs/:id`,
  `POST /jobs/:id/cancel`, `GET /assets`, `PUT /assets/:id/calibration`).
  - **The managed library shares the bundle's origin and nothing else.**
    `/library` joins `/tiles` and `/gross` in the manifest's `remote.paths`, so
    an imported slide is addressed as `remote:library/<assetId>/slide.dzi` —
    host-agnostic, exactly like a bundled one. `GET /catalog` now merges the two
    halves so the editor asks one endpoint: *which half did this slide come
    from* is an operator's question, not an author's.
  - Only `ready` assets reach the catalog. A slide still importing, failed, or
    awaiting calibration is real but not usable, and offering it would let an
    author build a case around a slide whose scale is unknown.
  - `GET /api/health/plugins` gains a `library` block — counts and bytes only.
    The route is public so a deploy verify needs no token, and what a tenant has
    imported is not public information. A deployment with no library directory
    reports **no block at all** rather than zeroes, so "not configured" and
    "configured and empty" stay distinguishable.
  - `npm run pathology:vendor` now vendors **both** halves, each guarded by its
    own sentinel, and `server/plugins/pathology/portability.test.js` is the
    server half's gate. It allows *no* peer dependencies — and specifically
    refuses `node:child_process` and `node:http`, naming `ctx.runBinary` and
    `ctx.download` as what to use instead: those two are precisely the powers
    the allowlist and the byte cap exist to mediate.

### Fixed

- **`tiling.regionShrink` shipped a value libvips rejects.** The design note
  called the default `average`; libvips calls it `mean`, and `dzsave` exits 1
  with *"enum 'VipsRegionShrink' has no member 'average'"*. Caught by running
  the real tiler. The field now mirrors libvips' own enum
  (`mean, median, mode, max, min, nearest`) — a settings field that feeds a
  tool's flag mirrors that tool's spelling, or it is a validated value that
  fails at the one place validation was supposed to protect.
- **Five API endpoints were undocumented.** A plugin's server module declares
  real routes, and `gen-api.mjs` scanned only `server/routes/*.js`. It now scans
  `server/plugins/*/index.js` under the `/plugins/<id>` prefix, reports each
  route's true source file, and understands `ctx.guards.educator` as the
  `requireEducator` it actually is — without that, every plugin route was
  documented as unauthenticated.
- **The db-adapter boundary test flagged `ctx.db`.** RPS-1 hands `dbAdapter` to
  a plugin *as* `ctx.db`, precisely so a plugin cannot open its own handle;
  flagging it pushed authors toward importing `dbAdapter` directly, which the
  portability gate then forbids — leaving no legal way to write a query.
- **Both portability gates read comments as imports.** A JSDoc
  `@param {import('express').Router}` is a type reference, not a dependency.
  Comments are now stripped before scanning, in the client gate too.

## [2.9.86] — 2026-08-29

### Added

- **PACS — a DICOM reading room (RPS-1 plugin `pacs`).** Radiology could order a
  study and read a paragraph; there was no image anywhere. A learner can now
  read the actual pixels, on a workstation that behaves like the one they will
  sit at afterwards.
  - **Why `pacs` and not `radiology`.** R3 rejects a plugin claiming a core room
    key, and the constraint turned out to describe the real division of labour:
    the RIS is where a study is ordered and its report read, the PACS is where
    the images are read. Radiology keeps ordering, `turnaround_minutes` and the
    text report exactly as they were; this room is where the study opens. A
    learner crosses the same boundary a clinician does.
  - **Real DICOM, and therefore real Hounsfield units.** The vendored package
    reads Implicit VR LE, Explicit VR LE and Explicit VR BE, sequences of any
    nesting, and multi-frame images, and applies the modality LUT — so a CT is
    in HU, not stored integers, and window presets, HU probing and ROI density
    are quantitatively right rather than approximately right. Compressed pixel
    data is located and refused *by error code*; transcoding belongs at ingest,
    not in every learner's browser.
  - **A normal archive, and cases authored by substitution.** A case starts from
    a complete normal examination and the author says only what is *different*.
    Everything untouched stays normal, so finding the abnormality means
    excluding a real study. Whole-series substitution is geometrically
    self-consistent; a slice-range splice is permitted and *geometry-checked*,
    because spliced material at a different matrix or spacing makes every
    measurement across the seam wrong.
  - **Studies are addressed, never embedded** (§7a `remote:`, `/dicom` and
    `/thumbs` via `ROHY_PLUGIN_ORIGINS`), for the same reason slide pyramids
    are: one chest CT is ~150 MB and has no business in the Docker image, the
    backups, or the air-gap bundle.
  - **The rubric never reaches the learner.** `learnerDocument()` rebuilds each
    entry without the field rather than deleting it from a copy, and the
    manifest declares `document.learnerOmit: ['rubric']` so the server strips
    the path from every read below reviewer. Two defences, not one.

### Notes

- `src/components/pacs/` is a byte-identical vendored copy of
  `~/Documents/Github/Radoyon/radoyon/src` — edit upstream and re-vendor, never
  here. Rohy's gates on the folder are its own `portability.test.js` (which also
  fails if any DICOM or imaging library creeps in: the parser, the modality LUT
  and the VOI transform are the package's own, and its only peers are react,
  react-dom and lucide-react) and `tests/client/plugins/pacs-room.test.jsx`,
  which renders the real room with synthetic DICOM through the real descriptor.
- Four new `common.json` keys are English in every locale pending translation.

## [2.9.85] — 2026-08-29

### Added

- **RPS-1 1.4 — the server slot (§11b).** Everything before this was a plugin
  running in a browser. Whole-slide import is not: it downloads gigabytes, runs
  a tiler for minutes, and writes to a directory only the server can see. A
  plugin may now ship `server/plugins/<id>/index.js` exporting `{ jobs, routes }`,
  mounted by the host exactly as its room and editor are.
  - **Peaceful exclusion, preserved on the server.** Discovery is a directory
    read plus a dynamic `import()` in a try/catch: a module that is absent,
    throws, or has no manifest is *reported* unavailable and rohy boots. A plugin
    that can take the server down at boot is not a plugin, it is a dependency.
  - **A persisted job queue** (`plugin_jobs`, migration 0049) with exactly one
    worker. Not a knob: measured this session, `openslideload --level 2` on a
    2.1 GB NDPI peaks at 252 MB RSS and `dzsave` at 299 MB against a 3 GB budget
    — four workers turn that margin into an OOM kill, and an OOM-killed tiler
    leaves a partial pyramid nothing distinguishes from a complete one.
  - **A job found `running` at boot is requeued from the START**, never resumed
    from its recorded phase: the owning process is gone, so `phase` is the last
    phase *announced*, not the one reached. Trusting it is how a half-downloaded
    file gets tiled. Past three attempts it is abandoned with a message saying so.
  - **Cancellation is cooperative**, checked at phase boundaries — a `dzsave`
    killed mid-write leaves a directory of tiles that looks exactly like a
    finished one.
  - **`ctx` narrows everything a server module could otherwise reach**:
    `download` (allowlist pre-resolved, byte cap enforced while streaming,
    sha256, path containment), `runBinary` (allow-listed argv, **never a
    shell**), `libraryDir` (the one writable directory), `registerJob`
    (namespaced `<id>:<kind>`), `settings`, plus rohy's own `guards` and
    `helpers` so a plugin does not hand-roll an auth check that loses CSRF and
    revocation.
  - **Route ordering is part of the contract** (§11b.4): host specific routes →
    plugin routes → the content-proxy catch-all. Mounted in any other order a
    plugin's `GET /plugins/pathology/jobs/:id` is answered as an undeclared
    content path. The slot router is created synchronously so the async module
    load cannot land it behind the catch-all.
  - New operator variables, both fatal at boot if malformed:
    `ROHY_PLUGIN_IMPORT_ORIGINS` (the outer allowlist a tenant admin narrows and
    can never widen — a tenant admin is not the server operator) and
    `ROHY_PLUGIN_LIBRARY_DIRS` (plural and per-plugin, because a singular
    variable cannot serve a second plugin).
  - Migration `0049_plugin_jobs_assets.sql` (additive). Rules **R24–R26**, two
    conformance rows, §14.2 narrowed. 28 tests.

### Fixed

- **The API reference was silently omitting 7 endpoints.** `gen-api.mjs` matched
  route registrations only on the literal identifier `router`, so a file
  declaring a second Express router documented none of its routes —
  `catalogue.js:556` has a `groupRouter` with 7 live endpoints that had never
  appeared in `docs/reference/api/`. The scanner now *discovers* which
  identifiers in a file are `express.Router()` rather than assuming the name,
  and understands the mixed `import x, { y } from` form. Discovered rather than
  loosened to `<anything>.get(`, which would match `dbAdapter.get('SELECT …')`
  and invent endpoints out of SQL.

## [2.9.84] — 2026-08-29

### Added

- **RPS-1 1.4 — the settings slot (§11c).** A plugin's material is per-case;
  its *policy* is per-deployment, and until now there was nowhere to put it.
  §14.4 recorded the gap as "no per-tenant enable/disable" and named
  `oyon_settings` as the pattern to copy — but copying that literally (a column
  per knob) means **a migration per plugin**, which solves it for pathology and
  leaves the second plugin exactly where the first one was. So the host now
  renders and stores plugin settings **generically from a schema the manifest
  declares**: `settings: { groups, fields }` with types `boolean`, `int`,
  `bytes`, `enum`, `enumList`, `origins`.
  - `GET`/`PUT /api/plugins/:pluginId/settings`. The PUT is a **key-presence
    merge** (like `/platform-settings/voice`, deliberately not the full replace
    `/addons/oyon/settings` is), and storage is a **flat map of dotted keys**
    because "which keys did the caller send" has exactly one answer on a flat
    map and several defensible ones on a nested one.
  - Gating is per **field**, not per route — one page holds an admin-only import
    policy and an educator-readable library table. A field with no stated
    `minRole` is admin: the strictest reading of an omission.
  - `ceilingEnv` lets a numeric field bind to a deployment-wide operator limit
    (`ROHY_PLUGIN_IMPORT_MAX_BYTES`). A tenant admin may set a value below it and
    never above it. The list of bindable ceilings is **closed and host-owned**
    (`HOST_CEILING_ENVS`), so a manifest cannot declare a ceiling nothing reads.
  - A **default is validated against its own field** at `plugins:gen` time (R21).
    This is the load-bearing check: `{ max: 16 GiB, default: 64 GiB }` would ship
    64 GiB to every tenant that never opened the settings page, while the page
    itself refused to save it — a schema that fails open.
  - An unknown key in a PUT is **refused, not ignored** (a silently dropped typo
    is how an operator believes a limit is in force that nothing reads); on read,
    a key the schema no longer declares is dropped and a value it now rejects
    falls back to the default — what a plugin upgrade looks like from the DB.
  - Pathology declares the first schema: 14 fields across import policy,
    conversion and job retention. Every default makes a fresh install do nothing
    surprising — **imports off, allowlist empty**, so enabling them is two
    deliberate acts.
  - Migration `0048_plugin_settings.sql` (additive). Rules **R21–R23**, two new
    conformance rows, §14.4 marked closed. 36 tests.
- **One definition of "a host rohy's server may talk to."** The `origins`
  setting type and `ROHY_PLUGIN_ORIGINS` now share `normalizeOrigin()` in
  `server/shared/pluginSettings.js`. Two copies of that rule was two chances to
  refuse a userinfo segment in one place and accept it in the other.

## [2.9.83] — 2026-08-29

### Fixed

- **The documented re-vendor command had become destructive.** The README in
  `src/components/pathology/` told you to
  `rsync -rc --delete ~/Documents/Github/Pathoyon/rohy-pathology/src/ …`, but the
  upstream "Rename to Pathoyon" commit moved the package to `pathoyon/` and left
  `rohy-pathology/` behind as a stray `.vite/deps` cache. rsync has no notion of
  "this source looks wrong" — an empty source is a valid instruction to empty the
  destination — so the command as written **deleted the vendored package**.
  `portability.test.js` would not have caught it either: it walks whatever files
  exist and passes vacuously on none.
  Replaced with `npm run pathology:vendor` (`scripts/vendor-pathology.sh`), which
  refuses to run unless the source actually contains the package and then asserts
  the copy is byte-identical apart from the two rohy-only files — the same
  discipline as `content-bundle.sh` refusing a bundle with no `.dzi` in it. The
  stale path is corrected in `docs/design/plugin-standard.md` too.

## [2.9.82] — 2026-08-29

### Fixed

- **The pathology editor's slide library was empty on rohy.** The editor asks
  an injected `assetService.list()` for its catalog; the standalone app
  builds one from `slides/library.json`, rohy passed none. The catalog is now
  part of the content contract (RPS-1 §7a.1): the bundle ships
  `catalog.json` with every URL a `remote:` reference, rohy relays it to
  authoring roles (`GET /api/plugins/<id>/catalog` — gated on
  `authoring.minRole`, JSON only, 4 MB cap, any non-`remote:` URL rejected),
  and a host asset service hands it to the editor with references resolved.
  The adapter now resolves the stored document on the way into the editor
  and un-resolves it on every change (`unresolveRemoteRefs`, the exact inverse
  of `resolveRemoteRefs`), so the case never stores a host address.
  `/api/health/plugins` reports `has_catalog`.

## [2.9.81] — 2026-08-29

### Fixed

- **Case wizard step strip truncated every label at desktop widths.** With a
  twelfth step (Plugins, 2.9.73) the desktop-only equal-width row shrank each
  label to two letters — "De…", "Av…", "Sc…". The strip now wraps at every
  width with content-sized buttons (as it already did below `xl`), so labels
  are always readable; a second row is cheaper than an unreadable first one.
  Hovering a step shows its full name.

## [2.9.80] — 2026-08-29

### Added

- **A plugin's content origin is a deployable contract, not a hand-made
  nginx block (RPS-1 §7a.1).** `GET /api/health/plugins` probes every
  `ROHY_PLUGIN_ORIGINS` entry for its `content.json` — the self-description
  every plugin content bundle serves at its root — and reports `reachable`,
  `content_version`, `file_count`, and a mismatch when the origin serves
  another plugin's bundle; 503 when any configured origin is dark. Public
  like `/health` so the deploy hub can gate on it without credentials, and
  therefore never echoes the origin URL. `scripts/tech-test.sh` (the hub's
  `POST_VERIFY`) fails a deploy on 503; `deploy/preflight.sh` checks each
  origin before a restart; `deploy/systemd/rohy.service.example` and
  `server/.env.example` say where the variable goes. The bundle script lives
  in Pathoyon (`scripts/content-bundle.sh`) and the `KIND=plugin-content`
  recipe in the deploy hub (`./deploy.sh pathoyoncontent`).

## [2.9.79] — 2026-08-29

### Fixed

- **Re-vendored upstream: the pathology editor's publish lifecycle and slide
  scoring both worked against the author.** Publish was offered on a draft and
  threw every time (the model requires `review`), and after Submit review the
  editor was stranded with no control that could return the revision to draft.
  The permitted transitions now come from the model and the header renders them.
  Separately, "Add scoring for this slide" seeded a zero `tissueBounds`, which
  validation calls an error — one click made a case permanently unpublishable,
  with nothing to remove the criteria again.

  Neither reaches rohy's own code; both are in the vendored package. Listed here
  because the vendored copy moved and because the wizard's Plugins card shows
  `validate()` output, which the third fix below changes: `empty_case` required
  zero slides AND zero specimens, but every case carries one specimen part, so a
  completely empty case used to validate clean. It now reports itself, and the
  card says so.

## [2.9.78] — 2026-08-29

### Fixed

- **A plugin's answer key no longer reaches a learner's browser.** The
  pathology room rendered the package's learner projection, but `GET /cases`,
  `GET /cases/:id` and every endpoint returning `sessions.case_snapshot` sent
  the whole `config.pathology` — `rubric` included: every expected answer,
  ROI and dwell threshold — to the student being assessed with it. The
  manifest now declares `document.learnerOmit = ['rubric']` (validated
  strictly, since a typo fails open) and the server strips those paths for
  every role below reviewer at all five read sites (`/cases`, `/cases/:id`,
  `/sessions/:id`, `/analytics/sessions`, `/analytics/sessions/:id`).
  Educators and above receive the whole document. Spec §11a.2a.
- **The wizard's Plugins card showed raw i18n keys** (`room_pathology_author`,
  `pathology_summary_slides`): a plugin's keys live in the `common` namespace,
  the step's own strings in `authoring_config`. Plugin keys are now resolved in
  `common` explicitly.
- Pressing *Done* on a never-edited new case wrote `config.<plugin> = null`;
  it now removes the key, as *Remove* does. The Plugins step index is derived
  from `WIZARD_STEP_KEYS` rather than the literal 12.

## [2.9.77] — 2026-08-29

### Fixed

- **Analytics "Minutes" tile showed the calendar span of the dataset, not
  time spent.** It was `max(timestamp) − min(timestamp)` over every filtered
  event — right for one session, meaningless for a cohort (147,585 min = 102
  days on a local DB). It is now **Active minutes**: idle-capped time on task
  (Kovanović et al., 2015) — per session, the sum of gaps between consecutive
  events with each gap capped at 5 minutes, the last event earning nothing;
  rolled up per learner and in total, grouped exactly as TNA groups sequences.
  The detail line shows session minutes (first → last event) and the median
  active minutes per session. A new **Time on task** panel lists every
  learner (sessions, events, active, session, median) with the idle cap
  selectable (2 / 5 / 10 / 30 min) so the sensitivity is visible rather than
  assumed. `sessions.duration` was not used: most sessions are never
  explicitly ended, so it is NULL or stale.
- **TNA sequences could be mis-ordered.** `learning_events.timestamp` holds
  two formats — the client's ISO string and sqlite's zone-less
  `CURRENT_TIMESTAMP` fallback — and `eventsToSequences` sorted by string, so
  a server-stamped row sorted before client rows of the same day. Both now
  sort by numeric time (the sqlite form pinned to UTC), through one shared
  comparator and one shared grouping rule (`activityTime.js`).

## [2.9.76] — 2026-08-29

### Added

- **Gross photographs can be referenced instead of carried, which is what makes
  a photographic pathology case storable at all.** A case now says
  `remote:gross/case42/a.jpg` and the host resolves it, exactly as slide
  pyramids already work. Measured: one 438x320 photograph embedded as a `data:`
  URL puts a case document at 34 KB and two put it at 83 KB, past the 64 KB cap
  v2.9.72 enforces; the same photographs referenced leave the whole case at
  **2.2 KB**, verified in a browser end to end.

- `resolveRemoteRef(uri, pluginId)` split out of `resolveRemoteRefs` in
  `src/plugins/context.js`, and handed to the editor through `authorProps`. The
  ROOM never needed it — `createPluginContext` resolves `ctx.data` up front —
  but the EDITOR is given the raw stored document, so without this an author
  referencing a photograph sees a placeholder where their own picture should be
  and cannot tell a correct reference from a typo.

### Note

- The upstream package gained a `resolveRef` prop on `CaseStudio`,
  `CaseAuthor`, `PathologyRoom` and `PathologyScreen`, plus `src/remoteRef.js`.
  Deliberately no `/api/...` prefix lives in any of them: resolution is the
  host's rule, and a package that knew rohy's mount could not be dropped into
  anything else. Vendored copy re-synced and byte-identical.

## [2.9.75] — 2026-08-29

### Changed

- **RPS-1 1.3 is implemented, and the spec says so.** Status header moved to
  "1.0–1.3 implemented (rohy v2.9.59–v2.9.74)"; every *(1.3, proposed)* marker
  removed; §11's "rohy has no case-config write path yet" replaced with how the
  path actually works; §12 step 5 now describes the wizard's Plugins step rather
  than editing `config` by hand. **§14 item 4 — "No store behind the authoring
  seam" — is deleted**, which was the whole point of the exercise: it was the
  gap that kept the authoring slot from being end-to-end.

- **§11a.1 now states what the 64 KB cap costs, with measurements.** An empty
  canonical pathology case is 1.0 KB and a text case with slides, ROIs and prose
  stays near it — but one 438x320 gross photograph embedded as a `data:` URL
  takes the document to 34 KB and two take it to 83 KB, past the cap. Case
  Studio bounds photographs at 1600px, several times larger again. The section
  already said bulk bytes belong behind the remote proxy; it now says what
  ignoring that costs, and that closing it properly needs the upload path §14.2
  records as missing.

## [2.9.74] — 2026-08-29

### Added

- **The plugin authoring surface, and the write path it closes (RPS-1 §11a.3(2),
  §11a.4).** "Open editor" on the Plugins step now opens the plugin's editor
  full-viewport; **Done** hands the whole document back into the wizard's
  `config[<pluginId>]` and the ordinary case save persists it. That closes the
  loop the standard describes — wizard → editor → `PUT /cases` →
  `case_snapshot` → `available(ctx)` — and with it the last gap that kept the
  authoring slot from being end-to-end. §14 item 4 is gone.

  Done and Discard live in the plugin's OWN header, through the `topBarControls`
  slot the package exposes. A host header stacked above the plugin's would be
  the second header the surface exists to avoid. Discard is guarded once the
  draft is dirty: authored material is expensive to recreate.

### Changed

- The wizard's "Save & Finish" test now targets the final step rather than
  naming Agents, and a sibling test asserts Next still appears on the step
  before it. Agents stopped being last in 2.9.73; the invariant that matters is
  that exactly one step ends the linear path.

### Note

- **Deviation from `todo/pathology-authoring-plan.md` WP4, deliberate.** The
  plan put the surface behind an `App.jsx` early-return like
  `personaEditorTarget`. That works for the persona editor because it saves
  through its own endpoint; this one must hand its document back to a wizard
  that is still mounted and holding the draft (§11a.3(3): the ordinary case save
  and nothing else). Unmounting ConfigPanel would tear that draft down and
  restore it from the localStorage stash — showing "Resumed draft from …"
  immediately after the author pressed Done on their own edit. Mounted from
  CaseWizard instead, the wizard owns the draft throughout and no handoff prop
  is needed.
- **The adapter still mounts `CaseAuthor`, not controlled `CaseStudio`**, also
  deliberately. A controlled mount needs a NORMALISED document to render, and
  the host cannot produce one for a blank case without knowing what a pathology
  document is — `toStudioDocument(null)` mints a fresh document per render and
  would reset the editor mid-keystroke. `CaseAuthor` is upstream's uncontrolled
  wrapper for exactly this. Switching would need a `blankDocument()` descriptor
  hook the standard does not define.

## [2.9.73] — 2026-08-29

### Added

- **A "Plugins" step in the case wizard (RPS-1 §11a.3(1)).** One card per
  plugin that ships an editor this role may open, showing the plugin's own
  one-line summary and its own validation issues, with **Open editor** and
  **Remove** (confirmed). Before this, a plugin's material could only reach a
  case by hand-pasting its editor's JSON export into `config` — the authoring
  slot was real in the standard and imaginary in the product.

  `src/components/settings/CasePluginsStep.jsx` knows nothing about pathology:
  the label comes from `authoring.labelKey`, the summary from `summarize(doc)`
  and the problems from `validate(doc)`. A second plugin with an editor appears
  here with no change to the file, which is the whole test of the standard. Its
  tests drive a fake plugin through a mocked registry for that reason — if they
  needed the real descriptor, the component would have failed it.

  The step is hidden when `registry.authors(role)` is empty, and it is filtered
  out of what RENDERS rather than out of `WIZARD_STEP_KEYS`: that list is what
  `wizardStepNumber()` resolves deep links against, so dropping a key would
  silently renumber every later step and send an existing `wizardStep=11` link
  to the wrong page — the same trap as bug report 2.9.15 #2. The footer's
  last-step test now derives from the visible list rather than the full one.

  Removal deletes the key rather than setting it to `undefined`: an explicit
  `undefined` survives a spread and still reads as present to anything checking
  with `in`, so the room would stay lit on a case whose material was removed.

  Errors are listed before warnings, and neither blocks saving — a half-finished
  case is the normal state of an unfinished one (§11a.2). A descriptor whose
  `validate()` throws is reported as one unreadable-material issue rather than
  taking the wizard down.

## [2.9.72] — 2026-08-29

### Added

- **A plugin's case document is guarded on write (RPS-1 §11a.3(4)).**
  `normaliseCaseForStorage` now checks `config[<pluginId>]` for every manifest
  in the frozen snapshot that declares `authoring`: it must be a plain object
  within the plugin's cap, and every `remote:` reference in it must fall under
  one of that plugin's declared `remote.paths`. Anything else is
  `400 { error, code: 'invalid_plugin_config' }` — never a 500. Absent and
  `null` both mean "no material" and are left alone, as are config keys no
  manifest claims: policing those would make this a gate on the whole case
  shape. New `server/shared/pluginDocument.js`; driven entirely by the manifest
  snapshot, so a second authoring plugin needs no change here.

  The cap defaults to 64 KB and a plugin may raise it with
  `document: { maxBytes }` in its manifest — per plugin, never globally, so one
  plugin's appetite cannot enlarge every request rohy accepts. `validateManifest`
  checks that block, because a typo there fails OPEN: a manifest saying
  `maxbytes` would silently keep the default and the author would meet a
  rejection the manifest appears to have prevented.

  The `remote:` check is deliberately duplicated from the proxy, which already
  403s an undeclared prefix at read time. Failing at authoring time tells the
  AUTHOR which field is wrong; failing at read time tells a LEARNER their slide
  is broken.

### Note

- **The 64 KB cap and inline gross photography cannot both stand.** Measured
  through Pathoyon's real canvas pipeline: an empty canonical case is 1.0 KB, one
  438x320 gross photograph takes it to 34 KB, and **two take it to 83 KB** —
  already over. Case Studio bounds photographs at 1600px, several times larger
  again, so no cap below express's 256 KB body limit makes a photographic case
  fit. The cap was left at the specified 64 KB rather than inflated to a number
  that still would not work: a text pathology case (slides, ROIs, prose) measures
  about 1 KB, so the limit only bites on embedded images, which belong behind the
  remote proxy. Closing this needs an upload path (§14.2), which does not exist.

## [2.9.71] — 2026-08-29

### Changed

- **Pathology reads through the document contract (RPS-1 1.3, read side).**
  The adapter no longer decides anything about a pathology case itself; it
  asks upstream's `hostDocument.js` (vendored with this release, package
  renamed `pathoyon`). `available()` was the `ctx.data != null` anti-pattern
  R20 names — a saved-but-empty document lit the room onto its own empty
  state; it now asks `caseDocumentIsServable()`. The room is handed
  `learnerCase(doc)`, the published projection, instead of the author's
  document — which carried the rubric, every expected answer and ROI, into
  the browser of the learner being assessed with it. `validate()` (R19) and
  `summarize()` are on the descriptor for the host's wizard card; the editor
  opens on `readCaseDocument()` so a legacy flat case comes back canonical,
  rubric included. 16 client tests.
- Summary strings are ICU (`{count, plural, …}`) in all six locales; the
  first cut used i18next-v1 `{{count}}`/`_plural` and only English.

## [2.9.70] — 2026-08-28

### Documentation

- **RPS-1 1.3 draft — the document contract.** A plugin is part editor, part
  room; 1.1 named both halves and gated them, and this draft says what travels
  between them. New §11a: the plugin's slice of the case is one opaque JSON
  document at `config[<id>]`, handed back whole (§8 applied to authoring),
  capped at 64 KB, judged by the plugin's own `validate(doc)` (required, R19)
  and `summarize(doc)` (optional); `available()` must judge the document, not
  the key (R20); the host owes the editor half a discoverable entry point, a
  full-page surface, persistence only through the case save, and a
  manifest-driven server guard. Every new section is marked *(1.3, proposed)*
  — nothing here is implemented yet, and §14 item 4 stays until it is.
  Implementation plan: `todo/pathology-authoring-plan.md`.

## [2.9.69] — 2026-08-28

### Fixed

- **Pathology: re-vendored from the real upstream, and the record set
  straight.** 2.9.68 said the package's upstream checkout was retired and the
  rohy folder canonical. Wrong: upstream is
  `~/Documents/Github/Pathoyon/rohy-pathology` (its own repo, 429 tests), and
  rohy's `src/components/pathology/` is a **byte-identical copy of its `src/`**
  — `INTEGRATION.md` "Copy the package". The copy was also behind: this
  release brings in `CaseStudio` (the controlled editor `CaseAuthor` now
  wraps), `caseCore/` (structural + semantic validation, packaging), asset
  catalogue / slide source / thumbnail modules and previews. Verified
  `diff -rq` clean apart from the two rohy-only files.
- ESLint now ignores the vendored folder like it does `OyonR/` — its lint
  posture is upstream's — while rohy's own `portability.test.js` stays linted
  and now walks subfolders and allows `react-dom`, matching upstream's
  `ALLOWED` list. README rewritten with the re-vendor procedure.

## [2.9.68] — 2026-08-28

### Changed

- **The pathology package is now a package, and the tree is its home.**
  `PathologyScreen` used to call `useTranslation()` — a reach for a host React
  context that made it render only inside rohy. It now takes `t` as a prop
  (defaulting to the fallback string); the RPS-1 adapter passes `ctx.t`, so
  nothing visible changes. `CaseAuthor` gains the same `topBarControls` header
  slot the room already had. A new `index.js` barrel is the package's public
  surface for all three ways of consuming it (standalone app, npm dependency,
  vendored). `portability.test.js` fails the build on any import that is not a
  sibling file or react / openseadragon / lucide-react — the promise the
  barrel makes, now enforced. The separate upstream checkout is retired;
  `src/components/pathology/` is canonical (README: "Where this package lives").

## [2.9.67] — 2026-08-28

### Added

- **A case can offer alternative evolutions** (QA ISSUE-0012, from 5th-year
  students). Besides its own scenario, a case may carry
  `scenario.alternatives[]` — named trajectories the instructor starts from
  the monitor's Scenarios tab or switches to mid-case. They never
  auto-start. Authored in the case wizard's scenario step (add from the
  repository or a built-in template, remove); the primary can be replaced
  or removed without losing them, and a case may have alternatives with no
  primary at all. Stored inside the existing scenario JSON, so the session
  snapshot, export/import and case versions carry them unchanged.
  Server-side: at most 8, name required, timeline validated and rhythms
  canonicalised like the primary; bad input is a 400
  (`invalid_scenario_alternatives`).
- Not built on purpose: chaining one evolution after another, and running
  two at once (two state timelines cannot be superimposed; overlays are what
  treatment effects already do).

## [2.9.66] — 2026-08-28

### Added

- **Logout is one click away on every screen** (QA ISSUE-0018). It used to
  exist only as the last item of the top-bar dropdown, below Language,
  Analytics and Setup, and pilot testers could not find it. A direct
  Logout button now sits beside the menu trigger, and the full-page
  Settings header — which has no top-bar menu at all — gets a Logout
  button beside "Back to Simulation". The menu item stays.

## [2.9.65] — 2026-08-28

### Fixed

- **An ended case kept "living" on the monitor** (QA ISSUE-0015). After
  End & Debrief → back to the patient room, the session clock, scenario
  engine, vitals jitter and waveforms all kept running, because
  `PatientMonitor` derived "alive" from `sessionId`, which the host keeps
  so the debrief can query it. The monitor now takes `caseEnded` /
  `caseEndedAt`: the clock freezes at the instant the case ended, every
  loop holds its last frame, and a "Case ended — vitals frozen" badge
  says so. The chat composer and mic are disabled with an "ended"
  placeholder.
- The debrief's "Back to Cases" button is now **"Back to patient"** — it
  returns to the patient room; there was never a case list behind it.

## [2.9.64] — 2026-08-28

### Fixed

- **First-run wizard: the Emotion-capture pill said "Off" while its checkbox
  was ticked** (QA ISSUE-0014). The tenant's `oyon_settings` row is created
  lazily by the first reader; the wizard sidebar read the table raw (no row
  → Off) while the step body read through `ensureSettings()` (inserts the
  default → On). The two only agreed after one toggle. `/setup/status` now
  reads through the same `ensureSettings()`, which moved to
  `server/lib/oyonSettings.js` so it is reachable when the Oyon router is
  not loaded (`OYON_ENABLED` unset). Regression lock in
  `tests/server/first-run-setup.test.js`.
- `docs/reference/**` regenerated (line-number drift in `admin-routes.js`).

## [2.9.63] — 2026-08-28

### Fixed

- **"Detect models" in the first-run wizard was unreadable** (QA ISSUE-0017).
  The button carried `rohy-btn-secondary`, a light-theme class that paints a
  white surface, under the dark-only wizard's grey text. It now uses the
  same plain dark classes as its sibling buttons.

## [2.9.62] — 2026-08-26

### Fixed

- **`npm ci` rejected the lockfile, so CI and Docs both failed at the install
  step.** v2.9.59 added a real dependency (`openseadragon`, for the pathology
  slide viewer) and the lockfile was refreshed with
  `npm install --package-lock-only` under npm 11 / Node 25. That pruned nested
  entries a Node 22 `npm ci` still expects — `@docsearch/js`'s own react@18.3.1
  and friends, which vitepress pulls in — leaving `package.json` and
  `package-lock.json` out of sync from npm 10's point of view. Nothing was
  wrong with the dependency set; the lockfile was simply written by the wrong
  npm.
- Regenerated from the last CI-green lockfile using Node 22.17 / npm 10.9, the
  version CI pins, and verified with `npm ci --dry-run`. **Refresh this
  lockfile with the Node version in `.github/workflows/ci.yml`, not whatever
  node is on PATH** — a newer npm silently produces a lockfile that only a
  newer npm will accept, and the failure surfaces on a runner rather than
  locally.

## [2.9.61] — 2026-08-26

### Added

- **A plugin's bulk content can now live on another server** (RPS-1 1.2, the
  `remote` capability). A whole-slide pyramid is gigabytes; carrying it in
  rohy's Docker image, its backups and its air-gap bundle was never a packaging
  inconvenience so much as a different product. A plugin declares
  `capabilities: ['remote']` plus a `remote` block naming the path prefixes and
  content types it needs; a case then writes `remote:tiles/case42/slide1.dzi`
  and the browser is handed `/api/plugins/pathology/tiles/case42/slide1.dzi` —
  same origin, so rohy's CSP never has to hear about the slide host.
- `GET /api/plugins/:pluginId/*`, the read-only relay behind it. This is also
  the first plugin surface rohy's *server* renders, and therefore the first
  place `minRole` is enforced server-side rather than declared and trusted.
- `ROHY_PLUGIN_ORIGINS`, a `<pluginId>=<origin>` allowlist. Unset — the default
  — means no plugin has a remote origin and every proxy route answers 503: a
  fresh install talks to nothing. A malformed entry stops the server booting,
  because the failure that matters is an operator believing slides come from a
  host rohy never contacts.

### Security

- **The origin is operator configuration and nothing else.** A manifest naming
  `remote.origin` is rejected outright, and a case config cannot name a host at
  all — it picks a path. rohy has already paid for the alternative once:
  `proxy-routes.js` accepts a client-supplied `endpoint` and then deliberately
  ignores it, because honouring it was an SSRF and API-key exfiltration hole. A
  plugin proxy is the same risk wearing a friendlier name.
- The proxy does not follow redirects. `fetch`'s default is `follow`, and with
  it an origin allowlist is advisory: the configured slide host could return a
  302 to the cloud metadata endpoint and rohy would fetch it with the server's
  own network position. A 3xx is a 502.
- A path outside the manifest's declared prefixes is refused **before the
  upstream is contacted** — a check applied to the response would already have
  fetched whatever it was refusing.
- Traversal is stopped in both of its spellings, which turn out to be caught by
  different checks: `%2e%2e/` is normalised away by Express before routing and
  fails the prefix test, while `..%2f` survives as a single decoded segment
  containing a separator and fails the segment test. Dropping either check
  leaves one spelling live.
- An undeclared content type is a 502. Relaying `text/html` from the configured
  origin would serve attacker-controlled markup from rohy's own origin — an
  HTML-injection primitive handed out by a well-meaning image proxy.
- GET only; 32 MB and 15 s upstream budgets; client cookies, `Authorization` and
  query strings are not forwarded upstream and upstream `Set-Cookie` is not
  returned. The two sides share a path and nothing else.

### Changed

- The plugin proxy is exempt from `generalLimiter` and carries its own limiter
  at 2000/min keyed by (tenant, user). `generalLimiter` is 600/min keyed by IP,
  and a deep-zoom pan is hundreds of requests in seconds — in a teaching lab
  behind one NAT address, one student reading a slide would otherwise spend the
  whole building's budget.
- `remote:` references are resolved by the HOST, in `createPluginContext`, and
  only for a plugin that requested the capability. The pathology adapter needed
  no code for any of this, which is the test that the seam is real: resolving it
  per-descriptor would have made every future plugin reimplement the same walk,
  differently.

## [2.9.60] — 2026-08-26

### Security

- **A learning event can no longer be forged into another learner's session.**
  `resolveSessionTrinity()` verified that a `session_id` belonged to the
  caller's tenant, but never that it belonged to the *caller*. Because the
  server deliberately derives `(user_id, case_id)` from the sessions row rather
  than trusting the client, that gap did more than let a forged row through — it
  stamped the row with the victim's identity, producing activity that is
  indistinguishable from the real thing in every analytics surface, export and
  TNA sequence rohy builds. Any authenticated user could do it by counting
  upward through integer session ids. The resolver now takes an optional
  `principal`; both `POST /api/learning-events` (403) and
  `POST /api/learning-events/batch` (dropped, counted as `not_owner`, and logged
  with the offending session ids) pass it. Rank does not widen this — a bypass
  for staff would let an educator author learner activity, and no feature needs
  that. Server-derived writes that legitimately act on the owner's behalf, such
  as the instructor lab-value edit in `orders-routes.js`, omit `principal` and
  are gated by their own educator guard.
- Session lookups in the resolver now exclude soft-deleted rows
  (`deleted_at IS NULL`). Writing a fresh event against an erasure tombstone
  re-created analysable activity for someone who had asked to be forgotten,
  after the purge that would have collected it had already run.

### Fixed

- **`learning_events.severity` and `.category` are actually written.** Both
  columns exist, both carry `CHECK` constraints, and the client faithfully sent
  both — but neither `INSERT` listed them, so every row ever ingested through
  the canonical endpoints landed NULL in both. The verb→metadata map moved from
  `src/services/eventLogger.js` to `server/shared/learningVerbs.js`, next to the
  verb whitelist it belongs with, so the server can *derive* severity and
  category from the verb instead of depending on the client to supply them.
  Plugin manifests already declare metadata per verb (RPS-1 rule R7); that
  declaration now reaches the database.
- A caller may still override either value — `LAB_RESULT_READY` is genuinely
  `IMPORTANT` for an abnormal result and `INFO` otherwise — but only within the
  enum. An out-of-enum value used to be impossible to send at all (the column
  was dropped); now it is rejected as `invalid_event_metadata` rather than
  coerced silently or left to fail the `CHECK` constraint, where it would have
  surfaced as an infrastructure `db_error` and hidden the client bug.
- EventLogger stamps the exact xAPI severity into the notification payload.
  It previously survived the round trip only through the lowercase notification
  severity, which is lossy: `ACTION` collapsed into `info` and came back `INFO`.

### Changed

- `POST /api/learning-events/batch` now caps a batch at 500 events
  (`batch_too_large`), matching BackendSurface's own queue cap, and runs behind
  a per-user rate limiter at 240/min. The endpoint was not unlimited before —
  `routes.js` mounts a 600/min general limiter over all of `/api` — but that one
  is keyed by IP, and rohy is deployed to teaching labs where a room of students
  shares one NAT address. The highest-volume endpoint in the product was
  spending a budget it shared with every other request from the building. A
  legitimate client sends roughly 12 batches a minute.
- `dropped_reasons` on the batch response gains `not_owner` and
  `invalid_metadata`. Folding either into `cross_tenant` or `db_error` would
  have hidden the two failures most worth seeing.

## [2.9.59] — 2026-08-26

### Added

- **RPS-1, a plugin standard: a room, a vocabulary and a session, declared not
  hardcoded.** Installing the Pathology room previously meant hand-editing five
  shared files (`App.jsx`'s `ROOM_KEYS`, `RoomNavigator`'s `ROOM_DEFS`,
  `eventLogger.js`, `clinicalStates.js`, and the server's verb whitelist), each
  carrying a "delete this if you remove the folder" comment. A plugin now
  declares itself in a manifest and rohy names no individual plugin anywhere.
  - `src/plugins/<id>/manifest.js` (pure data: room, vocabulary, states,
    capabilities) + `index.jsx` (component, availability gate, prop adapter).
  - Manifests are frozen into `server/shared/plugins/manifests.generated.js` via
    `npm run plugins:gen`, with `npm run plugins:check` failing on drift — the
    server needs a plugin's verb list and the Docker runtime stage copies
    `server/` but not `src/`.
  - Discovery uses `import.meta.glob`, so deleting a plugin directory still
    leaves a bootable app instead of becoming a build failure.
  - Spec: `docs/design/plugin-standard.md`.
- **Plugin state is persisted by the host.** `ctx.store` (async,
  localStorage-backed, registered as `rohy_plugin` with a `session` lifetime).
  Pathology annotations, draft reports and diagnoses now survive leaving and
  re-entering the room; previously `onAnnotationsChange` was never wired at the
  mount site and every annotation was discarded on unmount.

### Fixed

- **Plugin verbs were accepted or rejected depending on which endpoint the
  client used.** `POST /learning-events` validated against a hardcoded
  `LEARNING_VERBS` array containing zero pathology verbs, while
  `POST /learning-events/batch` checked only that a verb was present. Pathology
  events survived solely because `EventLogger` batches; any single-event post
  returned 400. Both paths now validate against one registry
  (`server/shared/learningVerbs.js`), and batch reports an `unknown_verb` drop
  reason.
- **A plugin vocabulary collision was silent.** Plugin verbs and TNA state rows
  were merged with a raw object spread, so a future rohy verb colliding with a
  plugin verb would have overwritten it and quietly changed what existing
  `learning_events` rows meant. All merges now go through `mergeNamespace()`,
  which throws — plugin-vs-rohy and plugin-vs-plugin alike. The vendored
  pathology package shipped a throwing `mergePathologyStates()` for exactly this
  and the integration had bypassed it.
- **A case with no pathology material no longer shows a Pathology tab.** Plugins
  gate themselves via `available(ctx)`; the navigator hides a declined room
  rather than opening onto an empty state.

## [2.9.58] — 2026-08-26

### Fixed

- **A test server that died mid-run was invisible.** `startTestServer` only
  watched the child until readiness; after that nothing did. When the process
  died mid-file every later request failed `ECONNREFUSED` in ~1 ms, so the run
  reported a pile of unrelated-looking assertion failures, and the child's
  stderr was dumped only in `afterAll` — far from the failing test, and
  truncated in CI logs. The handle now reports an unexpected exit the moment it
  happens, with the exit code, signal and full stderr, and states plainly that
  the failures below it are consequences rather than causes. It also exposes
  `getExitInfo()` (null while healthy) and `pid`.
  - This is a **diagnosability** fix, not a fix for the underlying crash. It was
    written while chasing the intermittent `cohorts-routes.test.js` failure
    (CI run 32849292369): six tests went red including one that shares no state
    with the others, which is what revealed the server had died rather than the
    assertions being wrong. The crash itself is still unidentified — the
    captured stderr points into `phonemizer` (a `kokoro-js` dependency, pulled
    in by the static import in `kokoroTts.js`) about 7 s after boot, but the CI
    log truncates at the error text and the failure did not reproduce across
    five full local runs.

## [2.9.57] — 2026-08-25

### Fixed

- **`package-lock.json` claimed rohy was MIT.** rohy is licensed under the
  **Carm Research License v1.4** ("all rights reserved"), and `package.json`
  correctly says `SEE LICENSE IN LICENSE` — but the lockfile's ROOT entry still
  carried a stale `"license": "MIT"` from before that change. npm only rewrites
  the field when the lockfile is regenerated, so it survived indefinitely, and
  the lockfile ships: it was a false licensing statement about a proprietary
  product. Regenerated; the only change is that one line. (`../dynajs` already
  read correctly, and `MIT` on actual third-party packages is untouched and
  right.)
- **A test now pins it.** `tests/server/license-contract.test.js` checked
  embedded licence FILES, NOTICE links and the Docker image, but nothing checked
  what rohy declares about *itself* — which is why this sat unnoticed. It now
  locks `package.json`'s licence field, the LICENSE file being the Carm Research
  License, and the lockfile root matching `package.json`.

## [2.9.56] — 2026-08-25

### Added

- **Body Map silhouettes can be reset to the bundled default** (bug report
  2.9.37 #4). An admin could replace a silhouette but had no way back. There is
  nothing to "reset" in a database — `useBodyImage()` probes
  `/uploads/bodymap/<type>.png` → `.svg` → the bundled `/<type>.png`, so the new
  admin-only `DELETE /api/body-image/:type` removes the uploaded override and
  the reader falls through to the default on its own. Both extensions go: either
  one left behind would keep shadowing. Idempotent — resetting an already-default
  slot is a 200 with `wasCustom: false`, not a 404 — and audited as
  `reset_body_image`. The four hand-copied slot blocks in the Body Map editor
  were collapsed into one `BodyImageSlot` component so the new action exists
  once rather than four times; the type allowlist is now shared with the upload
  route so the two cannot disagree. Strings in all six languages.

## [2.9.55] — 2026-08-25

### Added

- **Lesson authors get an inline preview of an attached image** (bug report
  2.9.37 #3). `FileCard` already offered a "View" action that opens the file in
  a new tab, but an author checking a lesson before publishing should not have
  to leave the page to confirm they attached the right scan. The lesson editor
  now renders the image above the file card. Deliberately editor-only — the
  student-facing card is unchanged — and image-only, since a PDF in an `<img>`
  is a broken-image icon, which is worse than the card alone. This adds the
  first tests to the vendored `src/components/lessons/**` module.

## [2.9.54] — 2026-08-25

### Fixed

- **The Chat Log now names the speaker for `learning_events` rows** (bug report
  2.9.37 #5). `speakerFor()` resolved a speaker for `interaction`, `agent` and
  `team` rows but returned nothing for `event` rows, so a feed dominated by them
  read as a wall of bare `assistant` against a "—" speaker. Those rows now
  resolve too, split by `le.component`: the patient thread (`ChatInterface`) and
  the debrief discussant (`DiscussionScreen`) are no longer conflated. Non-chat
  verbs (`TTS_PLAYED`, `EXPRESSED_EMOTION`, `STT_RESULT`…) arrive with `role` set
  to the verb itself and correctly stay blank rather than being swept into
  "patient". Client-only — no schema, API or docs change.
  - Note: the `role` column itself is unchanged and must stay that way. `role`
    is the LLM wire protocol (`user`/`assistant`/`system`); rewriting it to
    `patient`/`consultant` as the report suggested would corrupt the payload
    sent to the model. Supporting agents were already correctly named — they
    write to `agent_conversations` with an `agent_type`, never to `interactions`.

## [2.9.53] — 2026-08-25

### Fixed

- **The horn button on the Alarm System panel now silences a sounding alarm**
  (bug report 2.9.37 #6). `routeNotification()` runs once at `notify()` time and
  its result is frozen onto `notification.routedSurfaces`; `AudioSurface`
  filtered on that snapshot, so flipping `prefs.audioMuted` while an alarm was
  already sounding never reached it — the oscillator kept beeping until the
  breach was acknowledged or resolved. `AudioSurface` now re-checks
  `prefs.audioMuted` live. This mirrors `routing.js` rather than widening it:
  `audioMuted` is the one mute applied unconditionally there (it is *not*
  bypassed by critical clinical, unlike DND / minSeverity / mutedSources), so
  muting is meant to silence even a life-threatening alarm. Unmuting pages
  again while the breach is still active. Acknowledge/Snooze were never
  affected — they remove the notification from `active`.
- **`AudioSurface` has tests for the first time.** It was previously untestable:
  the shared `tests/setup.js` AudioContext stub has no `createOscillator()`, so
  the surface threw on mount. The new suite supplies its own instrumented
  AudioContext instead of widening the global stub, and includes a control test
  (ack silences) so a mute failure cannot be mistaken for a blind harness.

## [2.9.52] — 2026-08-16

### Added

- **Educators can narrow the radiology catalogue** (bug report 2.9.15 #5,
  the last open item of that triage). `GET /sessions/:id/available-radiology`
  used to return the full 74-study master DB unconditionally — labs had
  `investigations.defaultLabsEnabled`, radiology had no counterpart, so a
  first-year case could not stop offering a PET-CT. New
  `investigations.defaultRadiologyEnabled` (absent = true, so every existing
  case is unchanged): when off, the student catalogue is only the studies
  configured on the case (matched by `studyId`, or by name for entries
  authored before ids were stamped) plus custom studies, and the response
  carries the flag. Unlike labs, the narrowing is also **enforced at order
  time**: `POST /order-radiology` refuses a hidden master study with 409
  `RADIOLOGY_UNAVAILABLE` (`unavailable_ids` listed, nothing inserted) —
  same shape as `TREATMENT_UNAVAILABLE`. The Radiology & Diagnostics editor
  gains the same header toggle as the labs editor, with the empty-catalogue
  warning when it is off and nothing is configured. Strings in all six
  languages + pseudo-locale (registered as `machine` in the review
  sidecars). Server round-trip test + editor tests.

## [2.9.51] — 2026-08-16

### Changed

- **Kokoro TTS is loaded lazily and unloaded when idle.** The ~330 MB
  Kokoro-82M model used to be warmed at boot and held resident for the
  life of the process — ~400 MB on a 3.7 GiB production box whether or
  not anyone used voice mode. It now loads on the first synthesis and is
  released after `ROHY_KOKORO_IDLE_UNLOAD_MIN` minutes without one
  (default 10; `0` restores always-resident + boot warmup). Measured on
  the production host: `dispose()` returns ~380 MB (667 → 285 MB RSS);
  the remaining ~200 MB is the ORT runtime and only leaves with the
  process. An in-flight synthesis or an open stream always pins the model
  (an early-closed response releases the pin via the generator's
  `finally`), and a request arriving mid-dispose waits for the teardown
  before reloading. Cost: one warm reload (~1.7 s with a persistent
  `TRANSFORMERS_CACHE`) on the first voice reply after a quiet spell.
  Voice listing and the capability probe already worked from the static
  package catalogue when the model is not resident, so nothing else
  changes. `server/.env.example` documents both `TRANSFORMERS_CACHE` and
  the new variable; the config reference is regenerated.

## [2.9.50] — 2026-08-16

### Changed

- **Release notes come from the CHANGELOG.** The Release workflow now
  writes the tag's `## [x.y.z]` section above the install-path text
  instead of publishing boilerplate only (heredoc is quoted so the code
  fences are never command-substituted; owner/repo/tag are substituted
  afterwards).

## [2.9.49] — 2026-08-16

### Fixed

Adversarial review (Codex, range v2.9.12 → v2.9.48; 12 findings, 9 fixed,
1 rejected, 2 by decision — full report in `reports/`):

- **Case versions were not tenant-scoped.** `GET /cases/:id/versions` and
  `POST /cases/:id/restore/:versionId` resolved the case and version by
  global id; an admin of tenant A could read tenant B's snapshots and
  restore over its live case. Both now resolve the case with
  `tenant_id` first (404 otherwise).
- **Version snapshots held pre-validation data and restore skipped
  validation.** Snapshots now equal what was stored (clamped vitals,
  canonical rhythms, gender write-back); restore runs the same
  normalisation as PUT and re-derives every denormalised column
  (chief_complaint, difficulty_level, patient_*), respecting the
  immutable case language.
- **`POST /scenarios/seed` wrote into tenant 1 and duplicated on repeat.**
  Seeds into the caller's tenant, per-tenant idempotent (`skipped`).
- **Treatment ordering ignored hidden treatments and re-awarded points on
  every repeat.** `case_treatments.is_available = 0` → 409
  `TREATMENT_UNAVAILABLE`; a name unknown to both the case rubric and the
  visible catalogue → 404 `TREATMENT_UNKNOWN`; points are awarded once per
  (session, treatment) — repeats return `repeat: true` with 0 points, so
  the debrief total can no longer be farmed.
- **Debrief used the live rubric.** The case's treatment rubric is pinned
  at session start into `session_settings.settings_snapshot` (server-only
  — not into `case_snapshot`, which the learner can read) and used by
  listing, ordering and debrief alike; older sessions fall back to live.
- **XLIFF import path traversal.** `target-language` is validated against
  the language registry + strict shape, namespaces against `en/`, and the
  resolved path must stay under `<root>/<lang>/`; a stripped provenance
  note no longer bypasses stale-source detection (unit skipped unless
  `--allow-missing-note`, and then capped at *reviewed*).
- **RxNorm enrichment amplification.** Bounded proxy cache (2000 entries,
  expiry sweep), enrichment cap 10 → 6 and only for hits missing name or
  term type, 4 s upstream timeouts + abort on client disconnect, and a
  per-user 30/min limit on the search endpoints (429 `RATE_LIMITED`).
- **Default course renamed before the 2.9.41 upgrade** was not flagged and
  the seeder would recreate "Basic course". Migration 0047 flags the
  lowest-id `auto_enroll` cohort in tenants without a default.
- **Unrecognised rhythm is now visible** on the monitor (admin rhythm
  panel) instead of silently rendering sinus.

Rejected: "migration 0042 erased agent delays" — deliberate 2.9.19
decision, already applied. By decision: unknown rhythms are kept verbatim
+ warned (non-breaking policy); tenant treatment rows keep the global
`UNIQUE(name, route)` (table rebuild deferred, documented in MANIFEST).

## [2.9.48] — 2026-08-16

### Added

- **Curated treatment formulary widened 101 → 264 rows** (204 medications,
  16 IV fluids, 13 oxygen/airway, 31 nursing procedures): a realistic
  teaching formulary — antibiotics incl. the meningitis set
  (dexamethasone, ampicillin, acyclovir, cefotaxime, gentamicin,
  linezolid, penicillin G), osmotherapy (mannitol 20 %, hypertonic saline
  3 %), oral cardiovascular / endocrine / GI staples, antiemetics,
  anticoagulants, sedation/ICU drugs, antidotes, blood products, NIV/HFNC
  devices and ward nursing procedures (isolation precautions, head-of-bed
  30°, neuro obs, seizure precautions …). Every medication carries an
  RxCUI looked up live against RxNav and a DailyMed/RxNav evidence link;
  drugs without acute haemodynamic effect are orderable and scored with
  zero vital effects. Existing rows unchanged except four RxCUI
  corrections (Flumazenil carried fentanyl's; three nulls resolved). The
  medications mirror now links sublingual and rectal rows too.

## [2.9.47] — 2026-08-16

### Fixed

- **Treatments library: "Show deactivated" read as a no-op.** The
  checkbox only mixed deactivated rows, faintly styled, into the active
  list. Replaced by an explicit **Active | Deactivated | All** status
  view with counts, badge and Restore in the Deactivated view; the
  deactivate confirmation uses the translated dialog.

### Added

- **Add from RxNorm / openFDA** inside the Treatments library: search the
  full drug universe through the existing proxy, see term type
  (ingredient / clinical drug / brand / FDA label) and RxCUI, pick a hit
  to open the add form prefilled (name, RxCUI, route guess, effects none)
  — hits already in the library say so and open the row instead. The
  RxNorm proxy now returns `tty`, fills empty names from
  `/rxcui/{id}/properties`, and sorts ingredients first (cached 24 h).
  The case editor's treatment tab links to *Manage library*.

## [2.9.46] — 2026-08-16

### Added

- **XLIFF 1.2 review pipeline (phase 1).** Human translation review now
  has a place to live: a committed per-language status sidecar
  (`src/locales/.status/<lang>.json` — source hash, state
  new/machine/reviewed/approved, reviewer, clinical-risk level derived
  from the namespace) plus three npm commands. `i18n:status` classifies
  every key (new / stale / machine / reviewed / approved / removed, with
  an opt-in `--check` release gate for clinical keys); `i18n:xliff:export
  <lang>` writes an incremental XLIFF 1.2 file per language pair (one
  `<file>` per namespace, states mapped, glossary in the header, ICU
  argument names in notes); `i18n:xliff:import <file>` validates (ICU
  compiles and keeps the same arguments, braces balanced, glossary
  renderings honoured — fail on clinical, warn on low, stale source hash
  skipped) and writes the reviewed targets back into the existing JSON
  catalogues without changing their structure. All five languages
  bootstrapped as `machine`. Docs: `docs/integrator/i18n-review.md`.

## [2.9.45] — 2026-08-16

### Added

- **Treatments library.** Settings → Libraries → *Treatments* (next to
  Medications) edits the list students actually order from —
  medications, IV fluids, oxygen and nursing procedures with their
  onset/peak/duration and per-vital effects, RxCUI and evidence links.
  Until now that table (`treatment_effects`) could only be changed by
  editing the seed JSON and reseeding. New audited routes
  `POST/PUT/DELETE /treatment-effects` (+ `/restore`); educators add
  rows for their own tenant, admins manage platform rows. Migration
  0046 adds `scope`/`tenant_id`/`created_by`/`updated_at` (additive,
  defaults keep every existing row platform-wide and visible exactly as
  before). The Medications reference catalogue is unchanged.

## [2.9.44] — 2026-08-16

### Added

- **Scenario language.** Repository scenarios carry a language
  (migration 0045, default `en`): language select on create/edit,
  language filter and flag badge in the list, `?language=` on
  `GET /scenarios`, round-tripped by export/import.

### Changed

- **Scenario categories are a shared vocabulary** with translated labels
  (`server/shared/scenarioCategories.js`) instead of free text with a
  computed translation key. **Non-breaking by design:** on save and
  import, recognised values and every locale's labels — including prose
  that contains one unambiguous label ("Emergenza Neurologica / Terapia
  Intensiva" → Neurological) — are canonicalised; anything else is
  stored verbatim and reported in an additive `warnings` array, never
  rejected. The same leniency now applies to ECG rhythms on
  `POST/PUT /cases` and `/scenarios` (the 400 introduced in 2.9.40 is
  gone; "Bradicardia Sinusale Marcata" → Sinus Bradycardia, unknown kept
  + warned). Unknown stored values stay visible and selectable in the
  editor.

## [2.9.43] — 2026-08-16

### Changed

- **"Radiology" is now "Radiology & diagnostics".** The 12-lead ECG,
  Holter, echo and the other *Cardiac* studies were always orderable
  through the radiology pipeline (image/video upload included) but
  nobody looked for them there. The student room, its tab and the case
  editor tab are relabelled in all six languages; an *All | Imaging |
  Diagnostics* filter (Diagnostics = Cardiac today; EEG/spirometry
  later) sits above the study list in both the student catalogue and
  the case editor; modality names show translated labels while stored
  values stay the English data strings. The editor's modality dropdown
  now comes from a shared list that includes DEXA and Mammography (both
  present in the data, missing from the old hardcoded list — a
  data-drift test now locks the two together). Internal room key
  unchanged.

## [2.9.42] — 2026-08-16

### Fixed

- **Importing a case whose gender is written in the UI language works.**
  `resolvePatientGender()` now accepts every locale's own labels
  (Femmina, Weiblich, Mujer, Nainen, Kvinna, …) as aliases for the three
  canonical values, so a hand-authored Italian JSON no longer stops at
  `invalid_patient_gender`. `POST/PUT /cases` also fall back to the
  top-level `patient_gender` an export carries when
  `config.demographics.gender` is absent (that was the "gender doesn't
  show after import" symptom), and write the canonical value back into
  the config so column and config agree. Version restore now re-derives
  `patient_name/gender/age`; the lab reference-range lookup routes
  through the resolver instead of `|| 'Male'`.

## [2.9.41] — 2026-08-16

### Fixed

- **The default course is now flagged, not named.** Migration 0044 adds
  `cohorts.is_default` (backfilled from the seeded "Basic course",
  unique per tenant among live rows). Seeders, language-case linking
  and the cases list key on the flag, so renaming the default course
  (e.g. to "Corso base") no longer makes the next boot create a second
  "Basic course". While the seeded English name is untouched, the Cases
  and Courses screens show it through the UI language ("Corso base",
  "Grundkurs", …) with a "Default" badge; a renamed course shows its
  own name.

## [2.9.40] — 2026-08-16

### Fixed

- **One ECG rhythm vocabulary.** The case editor, the scenario
  repository and the monitor engine each had their own rhythm strings —
  "Atrial Fibrillation" chosen in the case editor never reached the
  monitor's AFib waveform, and an imported scenario with
  "Tachicardia sinusale" silently rendered as sinus. New
  `server/shared/rhythms.js`: ten canonical ids, `resolveRhythm()` with
  aliases (long English names, common abbreviations, every locale's
  labels), translated labels in all six languages. Case and scenario
  save/import canonicalise on the way in and reject unknown values with
  `400 invalid_rhythm`; the monitor canonicalises every external entry
  point (case load, scenario frames, persisted vitals, settings import).

## [2.9.39] — 2026-08-16

### Fixed

- **Posterior body-map hit-areas land on the limbs again.** The
  coordinate editor drew the silhouette letterboxed inside a fixed
  500×900 box while the SVG overlay filled the whole box, so every
  polygon traced there was in letterbox space; the viewer (correctly)
  uses the image's own aspect ratio, so on the narrow posterior PNGs the
  arms, forearms and hands were pulled ~6–11 points toward the spine
  (female most visibly, male latently). Editor now uses the same
  intrinsic-ratio canvas as the viewer; posterior x-coordinates were
  re-derived and verified against the PNG pixels; the browser cache of
  regions is versioned so stale local copies are discarded.
- **Body-map editor and Exam tab fully translated.** The editor had no
  i18n at all (title, buttons, hints, toasts, region names, a raw
  `confirm()`); the Exam tab showed region and technique names
  ("Left Forearm", "Inspection", "Palpation") in English. Both now use
  the existing region/technique key maps.

## [2.9.38] — 2026-08-16

### Fixed

- **Confirm dialogs no longer show an English "Cancel"/"Confirm" in
  other languages.** `ToastContext` hardcoded the fallback labels and
  ~15 call sites only passed a confirm label; the defaults are now
  `common:cancel` / `common:confirm`, resolved at render time. The
  notification-preferences reset also moved from `window.confirm` to
  the translated dialog.

## [2.9.37] — 2026-08-09

### Fixed

- **Uploaded body-map images now survive image redeploys.** They were
  written into the container layer (`public/uploads/`), which every
  redeploy discards. New named volume `rohy-uploads` mounted at
  `/opt/rohy/public/uploads`; the runtime image pre-creates the
  directory node-owned so the volume inherits correct ownership (a
  volume mounted over a nonexistent path is created root-owned and
  breaks writes). Additive for existing stacks — the volume starts
  empty, matching what a redeploy would have left anyway.

## [2.9.36] — 2026-08-09

### Fixed

- **Empty lab catalogue — the last open item of the 2.9.15 tester
  report (#3) — closed with wire evidence.** Reproduced against a live
  server: "All labs by default" ON + Instant Results + configured tests
  returns the full catalogue (201 labs — the tester's claimed conflict
  does not exist), and default OFF + configured tests returns exactly
  those tests. The ONLY way to an empty catalogue is default OFF with
  no tests persisted — and since the toggle ships checked, "selecting"
  it actually turns it off. The Labs editor now shows a red warning the
  moment that combination exists ("Students will see NO lab tests…"),
  in all six languages.

## [2.9.35] — 2026-08-09

### Fixed

Three defects surfaced by an adversarial (Codex) review of the
v2.9.20–v2.9.34 series:

- **A revoked session could keep a zombie UI forever.** The
  verify-before-logout path added in v2.9.20 expected
  `AuthService.verifyToken()` to throw on rejection — but it returned
  `null` for both a real rejection and a network blip (and deleted the
  bearer token on the blip). The contract is now explicit: user on
  success, null + token cleared on definitive rejection (→ logout),
  THROW with token kept on network failure (→ retry, never logout).

- **Switching sessions could silence an identical alarm.** The v2.9.21
  alarm fire-state restore only *overwrote* the refs when the new
  session had stored state; a fresh session inherited the previous
  session's fired keys and suppressed the same breach for up to the
  5-minute refresh window. Refs now reset when no stored state exists.

- **End & Debrief was a cheat flow.** Ordering was not terminal at
  session end: a learner could end the session, read the
  missed-expected list from the debrief, then order the revealed
  treatments into the ended session to farm their points. Treatment
  orders on an ended session now return 409 `SESSION_ENDED`.

Also reviewed and accepted as designed: the order response's
`is_expected`/`points_awarded` fields (they power the intentional
points toast and CI warning; per-order probing reveals only what the
learner has already committed to).

## [2.9.34] — 2026-08-09

### Fixed

- **The Playwright e2e suite runs again** (it left CI on 2026-05-17 and
  quietly rotted: 20 of 88 tests failed on the current app for harness
  reasons, none of them app defects). Repairs: global-setup now
  completes the first-run gates that shipped after the suite was
  written (the admin Platform-setup wizard and the student welcome page
  were occluding every assertion on a fresh e2e DB); the e2e server
  disables the auth rate limiter like CI's audit server (login-heavy
  specs and back-to-back local runs blew the 10/15-min cap and
  cascade-429'd); the canary's login sentinel matched a heading that no
  longer exists ("Sign In" → "Welcome back"); cookie-auth tests logged
  in through the isolated `request` fixture and then read cookies from
  the browser context — two different jars, so they could never have
  passed as written (now `context.request`); and multi-tab tests waited
  on a `/admin/i` sentinel the in-session UI no longer renders — they
  now anchor on "End & Debrief", which also guarantees the restored
  session has validated before the storage-event assertions run.
  Result: 73/74 running tests pass (14 skipped); the one residual
  failure (voice-runtime lock 2) passes 8/8 in isolation and fails only
  from inter-spec state bleed on the shared server — the suite's known
  pre-existing weakness, documented for a dedicated isolation pass.

## [2.9.33] — 2026-08-08

### Fixed

- **"View full case summary" was missing History, Initial vital signs,
  and Examination findings** (tester bug report 2.9.15 #16). Three
  independent causes: (1) the modal read history keys nothing ever
  wrote — it now resolves through a shared `resolveCaseHistory()` built
  on the prompt builder's existing alias table, covering both
  `structuredHistory` and `clinicalRecords.history` shapes; (2) the
  vitals section implemented none of the monitor's fallback chain —
  it now mirrors it (initialVitals → earliest scenario frame → legacy
  flat config); (3) exam findings were fetched from an endpoint no
  client ever wrote to — performing an exam now persists the finding
  (best-effort, non-blocking) and the renderer reads the real
  `body_region`/`finding` columns. ManikinPanel previously never even
  knew the session id; it is now threaded through PhysicalExamScreen.

## [2.9.32] — 2026-08-08

### Added

- **Students can finally see the classes they belong to** (tester bug
  report 2.9.15 #18). Joining a class only fired a toast — no
  student-facing endpoint listed memberships, so a successful join was
  indistinguishable from a failed one. New `GET /cohorts/mine` (live,
  tenant-scoped memberships) and a "My classes" list in the join panel
  that refreshes after each join. A join code from a soft-deleted class
  now answers "That class has been closed" (`COHORT_DELETED`) instead
  of the generic not-found — the exact confusion that produced this bug
  report, since every seeded per-case course is soft-deleted.
  Cross-tenant codes still get the generic 404 (no existence leak).

## [2.9.31] — 2026-08-08

### Removed

- **The permanently-grey Records → Radiology stub** (tester bug report
  2.9.15 #6, product decision: delete rather than implement). The
  student tab and the authoring AI-access checkbox gated a field —
  `clinicalRecords.radiology` — that no UI could ever populate. The
  data reads stay: imported or hand-authored case JSON containing past
  radiology records still feeds the AI prompt and radiology order
  resolution.

## [2.9.30] — 2026-08-08

### Added

- **Treatment debrief in "View full case summary"** (tester bug report
  2.9.15 #10). Points were written per order and never summed; feedback
  texts were stored and never rendered; nothing computed "expected but
  not ordered". A new `GET /sessions/:id/treatment-debrief` returns the
  session's total points, each order's feedback, and the missed-expected
  list with `feedback_if_missed` — with a server-side gate: the missed
  list (which names the answers) is sealed until the session has ended,
  since the consultant room is reachable mid-session. The case summary
  renders the new section (six new i18n keys; en + pseudo shipped,
  de/es/it/fi/sv machine translations pending — English fallback until
  then).

### Fixed

- **Every treatment name in the case summary rendered blank** — the
  renderer read `treatment_name` but the `treatment_orders` column is
  `treatment_item` (the row callback was also named `t`, shadowing the
  i18n function on the same line).

## [2.9.29] — 2026-08-08

### Fixed

- **Configured lab tests ignored the case's default wait time, and the
  catalogue disagreed with the worklist about pending times** (tester
  bug report 2.9.15 #4). Three causes, all fixed: (1) every added lab
  was eagerly stamped with a concrete 3-minute turnaround, so the case
  default could never apply — unset is now stored as NULL ("follow the
  case default") and the editor shows the effective default as a
  placeholder; (2) an author's per-test "Immediate" (0) was silently
  discarded by the resolver — an explicit 0 now means instant,
  end-to-end; (3) the catalogue rendered the stored raw value while the
  worklist rendered the server-computed remainder — available-labs now
  returns `effective_turnaround_minutes` from the same resolver the
  order path uses, and both surfaces render it.

- **Ordering a lab stamped the order-time resolved wait into the shared
  case row** — including a student's "Order instantly" 0, which under
  the new contract would have made that test instant for every future
  learner. Materialization now stores the author's value (or NULL), and
  migration 0043 resets historical stamped 0s to NULL (no authored 0
  ever produced instant behavior, so nothing real is lost).

## [2.9.28] — 2026-08-08

### Fixed

- **Students received the treatment answer key** (tester bug report
  2.9.15 #7, plus #8 and #9). The available-treatments payload carried
  `is_expected`, `is_contraindicated`, points and both feedback texts to
  every authenticated caller — readable in DevTools even without the
  "Expected"/"CI" badges the panel also rendered. Below educator rank
  the payload now drops the grading fields AND hidden treatments
  (#9 — `is_available` was authored, stored, transmitted and then
  ignored); the badges and pre-order row tinting are gone, which also
  kills the stray "00" (React renders integer SQLite booleans — two
  adjacent `{0 && …}` guards printed literal zeros).

- **Hide + Expected/Contraindicated could be selected together**
  (#8). The three flags are now a mutually exclusive status in the
  authoring UI, enforced server-side by a normalization guard on save:
  hidden clears both statuses; if expected and contraindicated both
  arrive, the safety flag (contraindicated) wins.

## [2.9.27] — 2026-08-08

### Fixed

- **Selecting a scenario from Browse Repository dropped the teacher on
  the Story step** (tester bug report 2.9.15 #2). The return step was a
  hard-coded index that went stale when the Avatar step was inserted.
  Wizard step indices are now derived from a single ordered key list the
  step table itself is built from, so deep-links can't drift again —
  locked by source-contract tests banning numeric step literals.

- **Body Map image upload reported success but the image never appeared
  — anywhere, ever** (tester bug report 2.9.15 #13). The server wrote
  the file into the repo's `public/` root, which is never served (the
  SPA's assets come from `frontend/`; only `/uploads/*` maps to
  `public/`). Uploads now land in `public/uploads/bodymap/` and every
  reader (config previews, BodyMap, BodyMapDebug) probes the uploaded
  image first with a cache-busted fallback to the bundled default.
  Note for ops: uploaded silhouettes survive container restarts but not
  image redeploys — a volume for `public/uploads` is a follow-up.

## [2.9.26] — 2026-08-08

### Fixed

- **Emotion-questionnaire answers were stored but invisible everywhere**
  (tester bug report 2.9.15 #19). Both admin log feeds queried
  `el.created_at` — the `emotion_logs` column is `timestamp` — and the
  feed helper silently converted the SQL error into an empty result, so
  the source vanished with no trace. Columns fixed in both feeds; the
  helper now logs swallowed subquery failures; and the emotion-logs
  endpoints are tenant-scoped (the GET was a cross-tenant read, and the
  POST now stamps the caller's tenant so scoped reads keep seeing new
  rows).

- **Virtual patient and consultant were indistinguishable in Logs →
  Chat log — both just "assistant"** (tester bug report 2.9.15 #20).
  The persona was stored and returned all along but hidden behind a
  default-hidden column labeled "model". A visible "speaker" column now
  shows patient / student / the agent's role (e.g. consultant).

## [2.9.25] — 2026-08-08

### Fixed

- **Lesson-editor image/video/file uploads always failed with "Something
  went wrong"** (tester bug report 2.9.15 #12). The vendored lessons
  module's auth shim was stubbed to `null` (wrongly assuming rohy is
  cookie-only), so its raw upload XHR carried no `Authorization` and no
  `X-CSRF-Token` — the cookie path then failed CSRF with a 403 the toast
  swallowed. The shim now reads the real bearer token, the XHR attaches
  both headers, endpoints resolve through `apiUrl()` (base-path safe
  under `/rohy/`), and the server's actual error message reaches the
  toast. Seven regression tests lock the wire shape.

## [2.9.24] — 2026-08-08

### Fixed

- **"Brunette — middle-aged" and "Brunette — elderly" were the same 3D
  head** (tester bug report 2.9.15 #1). `brunette-t.glb` is a
  texture-reduced copy of `brunette.glb` with identical geometry — not
  an older person — and it was also the only entry in the
  `female.elderly` auto-pick bucket, giving every elderly female patient
  a mislabeled face. It is now labeled honestly ("middle-aged, light
  textures", kept so saved cases referencing it don't lose their
  avatar), and `female.elderly` falls back to the full-quality
  `brunette.glb` — mirroring how the male side already handles the
  missing-elderly-head gap. Four manifest-integrity regression tests
  now lock bucket/label consistency.

## [2.9.23] — 2026-08-08

### Fixed

- **The monitor's "Alarm" bell and "Monitor settings" gear opened the
  exact same window for students** (tester bug report 2.9.15 #17).
  Non-admins have exactly one drawer tab (alarms), so the gear was a
  duplicate of the bell; it is now rendered for admins only, where it
  opens on the rhythm tab. A source-contract test locks the rule.

## [2.9.22] — 2026-08-08

### Fixed

- **Enabled AI agents showed "Not Available" during simulation — no Call
  button, dead composer** (tester bug report 2.9.15 #11). The
  session-agents endpoint's hand-built projection never included
  `enabled`; the client treats an absent field as disabled, so every
  agent was unreachable even though the SQL only returns enabled ones.
  The projection now emits `enabled: true` and a server regression test
  pins the field; the 2.9.19 paging test's fixture (which hardcoded a
  shape the server never produced, masking this) now matches the real
  wire format.

## [2.9.21] — 2026-08-08

### Fixed

- **The session clock reset to 0 on every room switch, and the vital-sign
  scenario replayed from the beginning** (tester bug report 2.9.15 #14).
  `PatientMonitor` unmounts whenever the learner leaves the patient room,
  and both the clock and the scenario position were plain counters inside
  it. Both are now wall-clock anchored and *recomputed* each tick instead
  of incremented: the clock anchors to the server's `sessions.start_time`,
  and the scenario timeline persists an anchor
  (`{sessionId, scenarioId, startMs, offsetSec, playing}` — see
  `src/utils/sessionAnchors.js`, declared in the storage registry) so
  room switches, page refreshes, pause/resume, and background-tab timer
  throttling all land on the true position. Anchor reads are
  sessionId-scoped, so stale anchors from ended sessions are inert.

- **Alarms re-fired their audio every time the learner returned to the
  patient room.** `useAlarms` fire-state died with the unmount, so every
  still-breaching vital counted as a brand-new breach. Fire-state now
  parks per session in sessionStorage (per-tab, self-pruning) and is
  restored on mount — only genuinely new breaches sound.

## [2.9.20] — 2026-08-08

### Fixed

- **Logins collapsed after 4 idle hours — and a laptop sleeping through
  the refresh window got logged out mid-case.** The login lifetime was
  hardcoded in three places that silently had to agree: the JWT's `exp`,
  the `rohy_auth` cookie's maxAge, and the `active_sessions` row. All
  three now derive from one source, `authTtlSeconds()` (`JWT_EXPIRY`
  env; default raised to **7 days** — safe because every request
  re-checks server-side revocation, so logout/force-logout/password
  change still invalidate a token instantly).

  Separately, the client's "refresh 5 minutes before expiry" timer does
  not run while the machine sleeps and is throttled in hidden tabs, so
  it could fire *after* expiry — and any failed refresh (including a
  transient network error at wake) hard-logged the user out.
  `AuthContext` now also refreshes on tab wake/focus/reconnect when the
  token is inside its last hour, and a failed refresh consults
  `/auth/verify` before ending the session: only a definitive rejection
  logs out. Logout additionally clears the scenario anchor introduced
  in 2.9.21.

## [2.9.19] — 2026-08-07

### Fixed

- **Paging an agent did nothing visible, and the agent never arrived.**
  `agents` is fetched once per session and never written again;
  `agentStates` is the live layer the paging flow and the ETA-convergence
  loop keep current. `currentAgent` read straight off the stale array, so
  `agentStatus` — which gates the countdown card, the Call button *and*
  the composer's `disabled` attribute — never moved off its page-load
  value.

  From the learner's chair: you press "Call Dr. Chen" and nothing
  changes, so you press it again, which re-stamps the ETA and pushes the
  arrival further away. When the consultant does arrive, the convergence
  loop refreshes `agentStates` only — so the tab dot turns green next to
  a chat box that still refuses to accept input. The one escape was
  leaving the room and coming back, which remounted the chat and
  refetched the list. Status now reads through a single live overlay.

- **"Instant" was unreachable, and asking for it gave the longest wait
  in the system.** The page handler computed
  `Math.max(60, Math.min(180, configuredMinSec || 60))`. Two defects in
  one line: `|| 60` treats a configured **0 as absent** because 0 is
  falsy, and `Math.max(60, …)` floors it there again regardless. The
  ceiling had the mirror flaw, turning a configured max of 0 into 180.

  Net effect: `0/0` — the setting that asks for **no** wait — produced a
  uniform random 60–180 second wait, the widest band the system could
  generate, so configuring instant was strictly worse than configuring
  1–2 minutes. Wait times are now honoured literally. What remains is a
  15-minute ceiling, and it is a typo guard rather than pacing policy.

- **Instant is now a distinct state, not a zero-length countdown.** An
  instant page writes `present` with no `arrives_at`, so no wait card
  renders and nothing has to converge — the two mechanisms most likely
  to strand a learner are simply not involved.

### Changed

- **Agent arrival is instant by default.** Every seeded persona ships
  `response_time 0/0`, and migration `0042` zeroes existing rows plus the
  seeded consultant's template config (which shipped 2–5 minutes, i.e.
  2–3 minutes of every training session spent on a progress bar). A
  delay is now a deliberate teaching device a case author opts into —
  and, for the first time, one that behaves as configured. The
  consultant stays `on-call`: deciding to ask for help is still a
  decision the learner makes, it just no longer costs wall-clock.

- **`On-call · responds in 1–3 minutes` → `On-call · answers when you
  call`** across all six languages and the pseudo-locale. The old string
  described the removed clamp.

### Removed

- **`AgentService.calculateWaitTime()`** — a second, client-side
  implementation of the arrival delay that only its own unit tests ever
  called. It returned *minutes* where the live server path returns
  *seconds* and applied none of the clamping, so wiring it up would have
  shipped a wait an order of magnitude off. Its tests passed for the
  entire period the real feature was broken.

### Added

- **`docs/design/agent-behaviour-model.md`** — the four-axis model
  (availability · knowledge · stance · initiative) for supporting agents,
  what each proposed scenario needs, the `briefed` knowledge source that
  would make a handoff mean something, the learner-role gap behind
  nurse-student cases, and honest effort estimates. Includes a post-mortem
  of the delay bug above.

- **Coverage for `POST /sessions/:id/agents/:type/page`**
  (`tests/server/agent-page-wait.test.js`) and the client paging contract
  (`src/components/chat/ChatInterface.paging.test.jsx`). The endpoint had
  none, which is why the bug shipped and survived. Both suites were
  confirmed to fail against the pre-fix code.

## [2.9.18] — 2026-08-06

### Fixed

- **`docker compose up` no longer fails on the compose file itself.**
  Since v2.9.12 the file set

  ```yaml
  FRONTEND_URL: "${FRONTEND_URL:-https://${ROHY_HOSTNAME:-localhost}/rohy}"
  ```

  which puts one interpolation inside another's default. Compose has no
  nested interpolation and rejects the whole file:
  `invalid interpolation format for services.rohy.environment.FRONTEND_URL`.
  Every Docker deploy was dead on arrival, and nothing in the repo ran
  this file, so lint, tests and CI all stayed green.

  The composition itself is the documented contract — `.env.example` has
  always said `FRONTEND_URL` is derived from `ROHY_HOSTNAME` — so it moved
  to `entrypoint.sh`, where a shell can express a fallback and a test can
  execute it. Compose now passes both variables through unmodified.

  Note for anyone who patched this locally: escaping to
  `$${ROHY_HOSTNAME:-localhost}` makes the error go away but is worse than
  the error. `$$` is Compose's literal-dollar escape, so the container
  receives the text `https://${ROHY_HOSTNAME:-localhost}/rohy` verbatim
  and uses it, unexpanded, as its public origin.

- **Setting no hostname is now fatal instead of silently wrong.** The old
  default resolved to `https://localhost/rohy` whenever `ROHY_HOSTNAME`
  was unset, which defeated the entrypoint's own guard against booting
  production without a known origin. An unset hostname now reaches that
  guard and the container refuses to start, naming both ways to fix it.

### Changed

- **Documented the compose project name.** With no `name:` in the file,
  Compose derives the project from its directory — `deploy/docker/` — so
  resources land under the generic project `docker` (the DB volume is
  `docker_rohy-db`). A leftover volume of that name from an unrelated
  stack gets adopted by this one, which shows up as a container that
  never turns healthy rather than as a collision error. `.env.example`
  now ships `COMPOSE_PROJECT_NAME=rohy`, the quickstart uses `-p rohy`,
  and `docs/DEPLOY.md` explains why it must be chosen before the first
  run — plus how to move the volume if it wasn't. The default is
  unchanged, so no existing deploy loses sight of its database.

### Added

- **`tests/server/docker-compose-contract.test.js`** — nine checks that
  parse `compose.yml`, reject nested interpolation and `$$`-escaped
  values in any environment block, and execute the real `entrypoint.sh`
  to confirm the derivation, the explicit-override precedence, and the
  production refusal. The interpolation bug shipped because the only
  detector was a human typing `docker compose up`; this is that detector.
  Verified to fail against the v2.9.12 file.

## [2.9.17] — 2026-08-06

### Fixed

- **The patient room no longer clips the monitor on an iPad in portrait.**
  The chat column and the monitor column carried 350px and 600px minimum
  widths inside a viewport that never scrolls, so on any screen under
  950px the right-hand edge of the monitor — including part of the vitals
  column — was cut off with no way to reach it. Below 1024px the two now
  stack: conversation on top, vitals underneath. Desktop layout unchanged.
- **Vitals boxes no longer shrink and clip their own readings.** Each box
  in the monitor's vitals column is a fixed-height flex child that hides
  its overflow, but none of them declared `shrink-0`. In a column shorter
  than their combined height the browser squeezed them instead of
  scrolling — the heart-rate box rendered at 25px against its declared
  96px, showing the bottom half of "110" as if it were the whole reading.
  A clipped vital that still looks like a number is the worst failure in
  this list. Reproduced on any short window, not only tablets.
- **The lab and radiology rooms are usable on a tablet.** Their three
  columns left the report viewer about 280px wide in portrait, enough to
  wrap a one-line empty state over ten lines and to overlap the
  READY/PENDING/VIEWED counters. Below 1024px the panes stack full-width.
- **Room headers no longer run underneath the capture pill.** The Oyon
  pill is a fixed overlay centred at the top of the viewport; on a
  tablet-width header the case title ran beneath it. Titles now stop short
  of the centre, and "End & Debrief" collapses to its icon.
- **The body-map legend no longer clips.** Four keys in one non-wrapping
  row need ~330px and had ~250px; the first and last were cut mid-word.
- **The case wizard no longer strands an author mid-way.** The step strip
  put eleven equal-width buttons in one non-shrinking row, so on anything
  narrower than a desktop the later steps overflowed off-screen; the row
  now wraps below 1280px. The footer separately treated step 9 as the last
  (it was, before two steps were added), so "Next" disappeared after
  Records and Treatments/Agents offered only "Save & Finish" — the last
  step is now derived from the step list. Regression-locked in
  `ConfigPanel.test.jsx`.
- **The physical exam editor stacks below 1024px.** The body map at a
  third of a tablet's content column was too small to hit a region
  reliably, and its 500px inner scroller became a scroll trap once
  stacked.

### Added

- `npm run test:e2e:tablet` — Playwright checks every student-facing room
  at 820x1180 and 1180x820, asserting no horizontal overflow (the failure
  mode above: content pushed outside a clipped container is unreachable,
  not merely ugly) and writing a screenshot per room per viewport to
  `test-results/tablet-layout/`. Requires `npm run build` first; like the
  rest of the Playwright suite it is not in CI.

## [2.9.16] — 2026-08-06

### Fixed

- **The Voice settings tab no longer claims the default voice is a
  fallback.** It said the per-language default plays "when a configured
  voice can't — missing engine, missing key, or a paid-service outage".
  That is the opposite of how the platform behaves: a character whose case
  or persona names a voice keeps that voice, and goes silent with an error
  if it cannot play. Admins who changed the default expecting a broken
  cloud voice to be replaced got silence instead. The tab now states the
  real rule — a default speaks only for a character with no voice
  configured at all — and points at the case editor and persona editor.

### Changed

- **The case wizard's second step is now labelled "Avatar & Voice"**
  (was "Avatar") in all six languages. The patient's voice picker has
  always lived there; the label hid it, so authors looked for a voice
  setting in the case editor and did not find one.
- **Voice diagnostics now name where a voice is configured.** The resolver
  reports a `source` (`case`, `persona template`, `platform default`)
  alongside the existing tier, and the diagnostic bar shows it on the
  speaker table, the runtime panel and the compact one-liner. A case voice
  and a persona-template voice both reported tier `override`, which left
  "why did changing the platform default do nothing?" unanswerable without
  reading the database.

## [2.9.15] — 2026-07-31

### Fixed

- **Saving a case no longer fails when the interface is not in English.**
  Creating or updating a case returned a server error in German, Spanish,
  Finnish, Italian and Swedish. Authors could edit a case but never save it;
  English was unaffected, so the fault only appeared once someone worked in
  another language.

  The patient-gender dropdown stored whatever it displayed. Because the
  displayed text is translated, choosing "Männlich" tried to store the word
  "Männlich" in a column that only accepts `Male`, `Female` or `Other`, and the
  save was rejected at the last possible moment. English worked purely by
  coincidence — its label for that option is the word "Male", which the column
  happens to accept.

  Every dropdown of this kind now stores a fixed English value and translates
  only what you see. The same fault affected the marital-status and persona
  dropdowns; those did not fail visibly, but they did store the label in
  whatever language the author happened to be using, so the persona instruction
  sent to the model changed with the interface language. Both now store a
  stable value. A case saved before this fix keeps its old value and still
  shows it in the dropdown rather than appearing blank.

- **A patient's sex is no longer read as male whenever the value is
  unfamiliar.** The body map and examination manikin decided sex by testing
  whether the stored value was exactly the English word "female". Anything else
  — including a correct value in another language — silently produced a male
  body map, with no error to notice. That decision now lives in one place, and
  the male default applies only where there genuinely is no distinct anatomy.

- **A rejected save now explains itself.** The failure surfaced as an internal
  server error carrying raw database text, which said nothing useful and
  exposed schema internals. Both the create and update paths now check the
  value first and answer with a plain message naming the accepted values.
  A value that is merely lower-case (`male`) is corrected rather than refused,
  so older API clients and imported cases keep working.

### Added

- **A guard so this class of bug cannot return.** The patient-demographic
  vocabularies live in one shared module (`server/shared/patientDemographics.js`)
  used by both the editor and the server. A new test fails on any dropdown whose
  label is translated but whose stored value is left implicit — the exact shape
  of this bug, which is invisible in review and in every English-language test
  run. A second test drives a real server in all five languages and locks the
  rejection behaviour for both create and update.

## [2.9.14] — 2026-07-31

### Changed

- **rohy is now licensed under the Carm Research License v1.4**, replacing MIT
  and bringing it in line with the rest of the Carm ecosystem (Oyon, ChatOyon,
  Carm, LAILA). It is free for research, teaching, personal learning and
  non-profit use — including industry-sponsored and collaboratively funded
  academic work, which v1.4 places explicitly inside the free grant regardless
  of funding source. Commercial use requires a paid license. Anything you
  produce by running rohy on your own data remains entirely yours.

  MIT was not merely a different choice, it was an inaccurate one. rohy
  git-tracks the vendored `OyonR/` addon — 658 files including its own
  `LICENSE`, `NOTICE.md` and nine third-party texts — which is licensed under
  the Carm Research License and forbids sublicensing and resale. The root
  `LICENSE` was simultaneously granting permission to "sublicense, and/or sell"
  that same tree. The two statements could not both be true.

  The license text is fetched from the canonical
  [carm-license](https://github.com/mohsaqr/carm-license) repository at its
  **version tag**, never `main`, so a routine build cannot silently relicense
  the product; adopting a future version is a deliberate one-line edit.

### Added

- **`NOTICE.md` — a complete index of everything rohy redistributes**, with
  every license embedded in full rather than linked, as the Carm license
  requires. `scripts/licenses.manifest.mjs` is its single source of truth;
  `npm run license:sync` refreshes every text from its canonical upstream on
  each build, `npm run license:verify` is the strict release form, and
  `npm run license:latest` reports when a newer Carm License version exists.

- **`tests/server/license-contract.test.js`** — 54 fully offline assertions
  covering the whole contract: every manifest entry has real committed text,
  every text is linked from `NOTICE.md` alongside its live upstream, the
  version string agrees in every file that names it, the Carm license is
  pinned to a tag rather than a branch, and the Docker image genuinely
  carries `LICENSE`, `NOTICE.md` and `licenses/`.

### Fixed

- **The container image no longer ships without its license.**
  `deploy/docker/Dockerfile` labelled images `MIT` and copied no license file
  at all. It now copies `LICENSE`, `NOTICE.md` and `licenses/` into the
  runtime stage, and `.dockerignore` re-includes `NOTICE.md` past the blanket
  `*.md` exclusion — the same two-gate trap that previously shipped broken
  images for `Lab_database.json`, `heart.txt` and `CHANGELOG.md`.

### Disclosed

Three obligations that were already true but written down nowhere. None of
them change how rohy runs; all three matter before you deploy it.

- **Building the image with `INCLUDE_PIPER=1` redistributes GPL-3.0 software.**
  Piper TTS is `OHF-Voice/piper1-gpl`, and that build variant bakes it into the
  image. The default build does not, and rohy's own terms are unaffected. The
  full GPL text now ships at `licenses/piper1-gpl.COPYING.txt`.

- **The default Piper voices are not uniformly MIT.** The voice repository
  declares MIT, but each voice's `MODEL_CARD` names its own dataset license and
  several are research-restricted — `en_US-lessac-*`, installed by default,
  is trained on the CSTR Blizzard 2013 corpus. Check the card for each voice
  you enable before deploying commercially.

- **The CALIPER paediatric reference ranges are CC BY-NC-SA**, whose
  non-commercial term is incompatible with a commercial deployment. They are
  isolated behind their own `data_sources` row by design, so that source can be
  dropped cleanly without disturbing the adult ranges or the LOINC coding.

`NOTICE.md` also records one unresolved item: the auscultation audio in
`public/sounds/` is committed and shipped, but its origin and license are not
recorded anywhere in the repository or its history. It is listed as unresolved
rather than omitted, because an unknown license is a risk to a redistributor
and an empty row is more honest than an invented one.

## [2.9.13] — 2026-07-31

### Fixed

- **The dark strip below the Oyon dashboard is gone.** The panel stopped short
  of the bottom of the window, leaving a dead band of empty space. It now fills
  the room properly.

## [2.9.12] — 2026-07-30

### Fixed

- **The container image builds again.** The v2.9.11 image build failed outright:
  the Oyon asset verifier added in "build: harden Oyon asset installation" runs
  during `npm install`, but the Docker builder did not copy `scripts/` until
  after that step, so the install aborted and no image was produced. The air-gap
  tarball was unaffected. Operators should use v2.9.12; the v2.9.11 release has
  no container image.

## [2.9.11] — 2026-07-30

### Fixed

- **The Oyon dashboard no longer goes blank after a page refresh.** It used to
  render on the way in and then show "No stored windows yet" on reload. The
  embedded Oyon viewer only ever displays one session at a time — a deliberate
  privacy boundary — and with no session selected it shows nothing at all. The
  dashboard now names the session it is showing and offers a picker for the
  others, so a refresh lands on real data instead of an empty panel.
- The same fault meant only the live session was ever reachable; every earlier
  session in the fetched pool was invisible. All of them can now be opened.

## [2.9.10] — 2026-07-30

### Added

- An end-to-end test covering the whole signal path — real capture engine, real
  window shapes, real validation — so a break in the joins between capture and
  storage is caught before it reaches a learner.

## [2.9.9] — 2026-07-30

### Added

- **Typing rhythm is now actually recorded** for tenants that enabled it: pauses,
  bursts, revisions and whether a message was sent or abandoned — never the
  words themselves. Consented learners only.
- Interaction signals (pointer, scroll, focus, idle) record alongside it.

### Fixed

- Signal capture no longer depends on the camera being switched on. Consent for a
  session is registered once and shared, so a tenant running Oyon without the
  camera gets typing analytics instead of silence.

## [2.9.8] — 2026-07-30

### Added

- The plumbing that carries the new Oyon signals to the server, loaded only when
  a tenant has enabled them and the learner has consented.

### Changed

- The Oyon signal engine is loaded on demand, keeping it out of the main
  application bundle: startup is unchanged for everyone.
- Excluded an unused inference runtime from the browser bundle, cutting about
  48 MB from the shipped build and the container image. Nothing that runs in the
  browser needed it — the same runtime is already served alongside Oyon's models.

## [2.9.7] — 2026-07-30

### Added

- **A consent prompt for the widened capture scope.** Learners who previously
  agreed to camera-based emotion capture are now asked once, plainly, about the
  additional signals: typing rhythm (pauses and bursts, never the words),
  on-screen interaction, and the style of the messages they send. Saying no
  leaves their existing emotion-capture choice untouched, and either choice can
  be changed later under Settings → Oyon.
- The consent version a learner actually saw is recorded when they answer, so a
  future change of scope asks again rather than assuming.

### Changed

- Learners who declined are not asked again, and learners who have never
  answered continue to see the first-run consent card rather than this prompt.

## [2.9.6] — 2026-07-30

### Added

- **Consent version 2, covering the non-camera signals.** Typing dynamics,
  interaction telemetry, discourse analytics and AI-assistance cycles are new
  categories of personal data rather than more camera-derived affect, so they
  are not covered by the original consent. Rohy now records **which consent
  version each learner actually accepted**, and refuses to store any of the new
  signals for a learner whose accepted version predates it. Camera-derived
  signals are unaffected and continue to work under the original consent.
- Administrators get switches for typing, interaction, discourse and
  AI-assistance under Settings → Oyon → Signals. They stay dormant until a
  learner accepts the new consent, whatever the switches say.

### Changed

- Tenants still using the original default consent version are moved to the new
  one. An administrator who set a custom consent version keeps it.

### Security

- The consent check runs on the server at ingest, not only as a prompt in the
  browser, so an out-of-date client cannot record signals a learner never agreed
  to. A client that does not state which consent version it displayed is treated
  as having shown the original one, and so cannot grant itself the new scope.

## [2.9.5] — 2026-07-30

### Added

- **Administrator control over Oyon's signal families.** Settings → Oyon now has
  a Signals section with a switch per family: facial signals, eye/engagement,
  gaze, illumination, learner heart rate, learner respiration, dynamical
  features, body posture, and whether signals travel on one window or their own.
  These signals were already being recorded by the capture component's own
  defaults, and the platform previously had no way to switch any of them off —
  this closes that gap, so the settings now reflect what actually runs.
- Heart rate and respiration are labelled explicitly as camera-derived research
  estimates about the **learner** — never clinical measurements, and unrelated to
  the simulated patient's vital signs.

### Changed

- Body posture is **off by default**. Its pose model is not bundled with rohy, so
  switching it on makes the browser download the model from an external CDN,
  which breaks the guarantee that air-gapped installations never reach the
  internet. The toggle is labelled accordingly and stays available for
  administrators who accept that trade-off.

## [2.9.4] — 2026-07-30

### Added

- **A named Oyon dashboard for educators and administrators.** A new full-page
  surface, reachable from the top-bar menu, that renders Oyon's own Analyze
  dashboards over the platform's stored windows. It sits beside the existing
  Emotion Analytics view rather than replacing it: Emotion Analytics remains
  Rohy's own dashboard, while this surface shows the engine's, so newly enabled
  signals appear here as the engine gains support for them. Access uses the
  existing Oyon permission — educator or administrator, subject to the
  per-role tenant setting — and all authorisation stays on the server.
- Window-shared signal blocks captured under Oyon 3 (facial, posture, heart
  rate, respiration, illumination, capture quality) are now passed through to
  the dashboards, so the new signals can be displayed as they start arriving.

### Changed

- The German, Spanish, Italian, Finnish and Swedish strings for the new
  dashboard are provisional and awaiting native review.

## [2.9.3] — 2026-07-30

### Fixed

- Regenerated the `en-XA` pseudo-locale for `authoring_config`, which had been
  stale since the 2.7.x registration/approval-queue work: 25 keys existed in
  `src/locales/en/authoring_config.json` with no pseudo counterpart, so
  `?pseudo=1` rendered them as plain English and could not flag them as
  translated-but-unverified or catch truncation.

## [2.9.2] — 2026-07-30

### Added

- **Storage and a read API for Oyon 3's new signal modalities** — the groundwork
  that makes enabling them safe, landed before any capture flag is turned on.
  Migration `0039` adds an `oyon_signal_windows` table for standalone
  modality-only windows and host-bounded episodes (typing, voice, interaction,
  discourse, ai-assist), plus six nullable columns on `oyon_emotion_records` for
  the blocks that ride on the emotion window. New `GET /addons/oyon/
  signal-windows` sits behind the existing Oyon read policy (role + per-role
  tenant flag, tenant scoping, redaction) and reports which modalities hold data.

### Fixed

- **Oyon 3 window blocks were discarded on ingest.** Every `*_window_share`
  setting defaults on, so `facial`, `posture`, `heart_rate`, `respiration`,
  `illumination` and `capture_quality` arrive as extra keys on the ordinary
  emotion window — and `insertEmotionRecord` had no columns for them, so they
  were dropped without a trace. This is the same defect migration `0028` records
  about v1 discarding `gaze` and `engagement`, repeated for the v3 signals.
- **A standalone modality window failed its whole batch.** With
  `*_window_share` off (and on stop/flush) Oyon emits `facial_only` /
  `posture_only` / `heart_rate_only` events that carry no emotion data and keep
  `valid_frames` inside the modality block. Routed into `oyon_emotion_records`
  that bound NULL into a NOT NULL column, so the insert threw and the entire
  batch was rejected — losing the emotion windows travelling with it.

### Changed

- Ingest now splits on Oyon's own `isModalityOnlyEvent` seam, so emotion windows
  keep their existing path unchanged. `inserted` / `skipped` still count emotion
  records only; new modality counts are reported separately as
  `signals_inserted` / `signals_skipped`. Existing dashboards, queries and
  response shapes are untouched — the new rows live in a separate table that
  legacy SQL cannot address.

## [2.9.1] — 2026-07-30

### Fixed

- Regenerated `docs/reference/cli/index.md`, which had drifted since 2.9.0: the
  release added `scripts/verify-oyon-install.mjs` and the `verify:oyon` script
  (and chained it into `setup:oyon`) without regenerating the CLI reference, so
  `npm run docs:check` failed on a clean 2.9.0 checkout. No workflow runs on
  release branches, so nothing caught it.

## [2.9.0] — 2026-07-29

### Changed

- Upgraded the isolated 2.9 release line from vendored Oyon 2.2.0 to the
  immutable Oyon 3.3.2 release, retaining Rohy's existing capture, consent,
  same-origin asset, session identity, and database integration contracts.
- Added Oyon v3's sensing, typing, voice, interaction, discourse, and analytics
  modules and its versioned `tnaj` bundle without enabling new capture
  modalities by default.
- Pinned Oyon updates to version 3.3.2 and narrowed runtime-asset preservation
  so future syncs refresh versioned source vendors without deleting downloaded
  MediaPipe, ONNX Runtime, or model assets.
- Hardened fresh installs with atomic, checksummed model downloads and a
  fail-fast verifier covering peer-version runtime copies, models, workers,
  WASM, the multi-file element artifact, and Rohy's persistent sync overlays.
- Rohy now sends the explicit `oyon-window-batch-v4` envelope and requests
  source-rate live sample events from the v3 web component.

## [2.8.0] — 2026-07-29

This is the first published release of the development line previously
versioned as 2.6.x and 2.7.x. The detailed 2.7.x milestone entries remain
below for traceability; they were not published as separate GitHub releases.

### Added

- **Courses, lessons, and surveys.** Educators can organise learners into
  courses, author rich lessons, assign cases, collect surveys, and run the
  student classroom experience from the same platform.
- **Six-language experience.** German, Spanish, Italian, Finnish, and Swedish
  join English across the learner and instructor UI, with language-aware cases,
  voices, and local Piper voice packs.
- **Voice 2.0.** Case-owned voice identity, multilingual Google TTS, improved
  Kokoro and Piper routing, provider-aware settings, and clearer voice controls.
- **First-run onboarding.** Administrators get a platform setup checklist;
  learners and teachers get role-appropriate welcome flows and saved language,
  microphone, voice, and consent choices.
- **Registration governance.** Open, closed, invite-only, and
  administrator-approval modes; email-domain rules; revocable invitation links
  and codes; course auto-enrolment; and an approval queue that stores only
  password hashes.
- **Consent-bound affect routing.** When explicitly enabled, fresh local Oyon
  affect signals can inform the AI patient's in-character response without
  exposing raw camera data or claiming to measure emotion.

### Changed

- Redesigned LLM settings, consolidated top-bar controls, expanded course and
  case browsing, immutable case languages and codes, and plain-text response
  support.
- Fresh installations default to closed registration while preserving a safe
  first-admin claim or explicit `ROHY_ADMIN_*` provisioning path. Existing
  installations retain their prior open behavior until configured.
- Brought forward the verified 2.5 release pipeline: required Oyon asyncify and
  MediaPipe assets are packaged and probed across Docker, air-gap, and
  published-image installation paths.

### Fixed

- Corrected course co-teacher visibility, availability-window updates,
  join-code normalisation, course case-move authorization, affect-setting error
  logging, and a broken lesson survey response action.
- Corrected account lockout timestamp handling east of UTC, refused suspended
  accounts before token creation, and aligned client/server password rules.
- Corrected hard deletion of auto-enrolled users by removing their course
  membership inside the same cleanup transaction.
- Corrected LLM error-message namespace extraction so the i18n gate no longer
  creates empty duplicate keys in the shared catalogue.
- Added regression coverage for registration pathways, course administration,
  first-run bootstrap, runtime assets, and session-running authorization.

### Security

- Closed session and order IDOR paths, enforced session ownership and tenant/case
  binding for lab results, examinations, treatments, and staff access, and made
  order administration atomic.
- Enforced target-rank ceilings so administrators cannot edit, reset, or delete
  peer administrators through direct API calls.

## [2.7.14] — 2026-07-15

### Changed

- Regenerated the `docs/reference/**` reference from source now that the new
  registration/approval routes and migration 0038 have landed (adds the
  registration API page and refreshes the data/schema and config references), and
  synced the i18n catalogues with the approval-queue UI strings. Keeps the
  `docs:check` and `i18n:check` gates green.

## [2.7.13] — 2026-07-15

### Added

- **Server regression tests locking the audit fixes.** New pathway suites:
  `session-running-pathways` (lab-results IDOR, order-labs case binding, exam
  tenant/case trinity), `course-admin-pathways` (co-teacher visibility, window
  read-merge, join-code normalisation, case-move authorisation), and the
  registration/approval-queue pathways (park/approve/reject/re-apply, invite
  skips queue, closed-admits-invite, lockout east of UTC, suspended login).
  Shared `tests/utils/authHttp.js` helper for HTTP + DB seeding.

## [2.7.12] — 2026-07-15

### Fixed

- The affect-settings load/update handlers now log the error before returning
  500 — the failure was previously swallowed, leaving a 500 with no trace. Also
  dropped an unused `getAllProviderStatus` import from the proxy routes.

## [2.7.11] — 2026-07-15

### Fixed

- **Course-administration defects (audit).** A co-teacher now sees the courses
  they co-teach in `GET /cohorts` — the list filtered on `owner_user_id` alone,
  so a course a co-teacher could PATCH and assign cases to never appeared for
  them. The cohort-case window PATCH now read-merges: sending only
  `available_until` no longer wipes `available_from` (which quietly re-opened the
  case earlier than the teacher set). Join codes are normalised on the way in
  (case-folded, separators dropped), so `RKM7-PQ2H` and `rkm7pq2h` are the same
  code. Moving a case out of a course you don't manage is refused (403) — the
  permission was checked on the course the case moved *to* and on nothing it
  moved out of, so any educator could strip another teacher's case from theirs.

## [2.7.10] — 2026-07-15

### Added

- **Registration approval queue (migration 0038).** `approval` mode was
  selectable and advertised by the public probe, but `/auth/register` had no
  branch for it — it behaved exactly like `open`, admitting everyone with a token.
  It now parks an applicant in `registration_requests` (hashed at request time,
  never a user row) and an admin approves or rejects from the Users workspace; on
  approval the hash moves into the new `users` row untouched, so the applicant
  signs in with the password they chose. A valid invite skips the queue.

### Fixed

- **Auth-entry hardening (audit).** Account lockout compared a SQLite UTC
  timestamp parsed as local time, so on a server east of UTC the lock was always
  already "in the past" and did nothing (unlimited guessing) — it now converts
  correctly. Suspended/deleted accounts are refused before bcrypt instead of
  minting a token that immediately stops working. A valid invite now opens a
  `closed` door (closed governs strangers, not admin-issued invitees).

## [2.7.9] — 2026-07-15

### Fixed

- **Session-running IDOR and tenant escapes (audit).** `GET
  /sessions/:id/lab-results` now requires session ownership — it previously
  carried `authenticateToken` and nothing else, so any logged-in student could
  walk session ids and read another learner's results (the graded answer key).
  Lab orders are bound to the session's own case (`AND case_id = ?`), so a client
  can no longer order another case's — or tenant's — investigations. Exam findings
  and treatment orders now persist the caller's `tenant_id` (they defaulted to
  tenant 1, silently moving a tenant-2 learner's data out of their own tenant and
  out of reach of the erasure purge), and take `case_id` from the session rather
  than the request body. `verifySessionOwnership` scopes staff access to their own
  tenant. Administering an order is now a compare-and-swap (409 on a double-fire)
  and the client-supplied turnaround override is clamped, so `Infinity` can no
  longer permanently brick an investigation.

## [2.7.8] — 2026-07-15

### Fixed

- **ESLint is back to zero errors.** Cleared 12 pre-existing errors that were
  blocking a clean lint gate: unused imports/props in `App.jsx`,
  `InvestigationWorklist.jsx`, `LanguageContext.jsx`, a server test, and the
  vendored `lessons/**` editors; one unnecessary regex escape in the lessons
  `sanitize.js` URI allow-list (semantically identical); and a real bug in the
  lessons `SurveyManager` — the injected `onViewResponses` handler was destructured
  by the parent but never threaded to `SurveysTable`, so the "Responses" row action
  referenced an undefined variable (a `ReferenceError` on click, masked only because
  it fell through to the LAILA URL). The handler is now passed down. Warnings are
  untouched; behaviour is otherwise unchanged.

## [2.7.7] — 2026-07-14

### Added

- **A front door worth arriving at.** The logged-out screens now sit in a split layout:
  a brand panel that says what Rohy is — AI patients, an AI care team, real labs and
  radiology, consent-bound affect capture, process analytics — beside the sign-in card.
  The language picker moved into that panel, so it is chosen once and the whole
  login/register flow follows.
- **The invite code has a home on the login card.** "Register with an invitation code"
  opens the register form with the code field already expanded. A code is one artifact
  with two deliveries — a link and something you can read down the phone — so the box
  is now reachable in *every* mode that permits registration, not only invite-only.
  Left collapsed behind a one-line prompt otherwise, and marked optional when it is.

### Fixed

- **The register form no longer accepts passwords the server rejects.** It asked for six
  characters; the server demanded eight with an uppercase letter, a lowercase letter and
  a number, and refused the account after the fact. The rules are now shown as a live
  checklist as you type, from `src/utils/passwordRules.js` — the client mirror of the
  server's `validatePassword()`. Password fields can be revealed.

## [2.7.6] — 2026-07-14

### Added

- **Invites — a link and a code, and they are the same thing.** An administrator
  can mint an invite in Settings → Users → Invites, choose the role and the course
  it grants, cap how many people may use it, and set when it expires. Share it as
  a link (`/register?invite=…`) or read the code out loud — both are the same
  token, so there is nothing to keep in sync. Anyone who uses it lands in the
  course automatically.
- **Invite-only registration.** With the mode set to *Invite only*, an invite is
  required to sign up. A valid invite also gets someone in when self-registration
  is otherwise closed — that is what an invite is: a named exception to the rule
  on the front door.
- Invites are revocable (people who already joined keep their accounts), and every
  redemption is recorded. The code itself never reaches the audit log.

### Fixed

- **Invite links would have 404'd in production.** Only `/` ever served the app,
  so any path-based link died at the web server — invisible in development, where
  Vite's history fallback quietly covers it. `/register` is now served explicitly
  (not by a wildcard, which would have swallowed the docs site).

### Notes

- Rohy still cannot send email, so an invite is a copy-paste artifact — like the
  course join codes teachers already share. The dialog puts the link and the code
  in front of you, ready to copy, rather than making you hunt for them.

## [2.7.5] — 2026-07-14

### Added

- **Registration is no longer always open.** An administrator now chooses how
  people get accounts, in Settings → Platform → Users: **Open** (anyone who can
  reach the page signs up — what Rohy has always done) or **Closed** (only
  administrators create accounts). *Approval required* and *Invite only* appear
  in the picker and land next.
- **Allowed email domains.** Restrict self-registration to your institution's
  domains. Accounts an administrator creates are never restricted.
- **A message for people who can't sign up.** With registration closed the login
  screen no longer shows a dead "Create Account" link; it shows who to ask, using
  the text you set.

### Changed

- **A brand-new install is now closed by default.** Previously any freshly
  deployed instance was open to whoever found the URL. **Existing installs are
  untouched** — with no setting stored, registration stays open exactly as before,
  and upgrading changes nothing.
- **The first account still claims a fresh instance**, in every mode. The
  bootstrap is resolved before the policy is consulted and bypasses it entirely,
  so shipping an instance as closed can never leave it with no way to reach a
  first administrator.
- The register screen no longer tells every visitor that "the first user will
  automatically become an administrator" — it says so only while that is actually
  true.

## [2.7.4] — 2026-07-14

### Security

- **An admin could take over another admin's account.** `PUT /users/:id` and
  `DELETE /users/:id` checked the *requested* role against the caller but never
  the *target's* rank — unlike `PATCH /users/:id/status` and
  `POST /users/bulk-action`, which both refuse a target at or above the caller.
  So any admin could open a peer admin in the edit form and set a new password.
  The Users table hid the Delete button for peers but rendered **Edit**
  unconditionally, and a hidden button is not a security boundary: the API is
  reachable directly. Both routes now carry the same target-rank guard as their
  siblings (editing *yourself* is still allowed), and the client only offers Edit
  where the server would accept it.

## [2.7.2] — 2026-07-14

Ports the two fixes released as 2.5.2 on the 2.5.x line (see below); both bugs
were present here too.

### Fixed

- **A fresh install can reach an admin again.** Production refuses to seed the
  well-known `admin`/`admin123` account and `/auth/register` forced every signup
  to `student`, so a freshly pulled image had no path to an admin at all — and
  the first-run setup wizard assumes you already are one. Now: set
  `ROHY_ADMIN_USERNAME` + `ROHY_ADMIN_PASSWORD` to provision the first admin with
  your own password, or leave them unset and the first account registered through
  the UI claims the instance.
- **The cohort-case enforcement toggle actually does something.** Course-scoped
  case access ships as opt-in (`enforce_cohort_case_access`, default OFF), but
  the case catalog, the direct case read and the session launch gate all applied
  it to every student unconditionally — the flag was read by nobody, so the admin
  toggle (and the setup wizard's step 6) was a no-op, and students on every
  install have been restricted to the default case plus course assignments since
  migration 0030. All three sites now share one `caseAccessEnforcedFor()` gate.

## [2.7.1] — 2026-07-12

### Added

- **First-run setup for administrators.** New admins land in a six-step
  setup checklist: connect the AI engine (with a live connection test —
  students can't chat until it passes, and the wizard says so), pick the
  platform's default language, confirm the default course and case, enable
  voice, enable emotion capture, and choose who sees which cases. Every step
  is optional and everything stays editable later — the checklist can be
  dismissed and reopened any time from the menu → **Platform setup**.
- **A welcome screen for students and teachers.** On first login you pick
  your language, see the case you'll start with, choose whether you want to
  talk to the patient out loud (with a microphone check), and — where the
  camera-based emotion capture is enabled — see and decide the consent that
  was previously set silently. Teachers get a pointer to case authoring.
  Choices are saved to your account, so they follow you across devices.
- **Platform default language.** Administrators can now set the language new
  users start in (previously always English). Each user's own choice still
  wins.

### Fixed

- Your "talk to the patient" preference now survives a page reload instead
  of resetting to off every time.

## [2.7.0] — 2026-07-12

### Added

- **The patient senses how you're doing.** When an administrator enables
  affect routing, the AI patient is told each turn how you currently appear
  (from the consent-gated Oyon emotion capture) and reacts in character — a
  frightened patient settles when you seem calm, and gets more distressed
  when you seem flustered. The patient never claims to see or measure your
  emotions. Off by default, admin-configurable (signal type, confidence and
  freshness thresholds), and restricted to local AI providers unless
  explicitly widened. Nothing is routed without your capture consent.

## [2.5.6] — 2026-07-19

### Fixed

- **Release verification now checks the real MediaPipe model path.** The
  published image correctly ships
  `standalone/models/mediapipe/face_landmarker.task`, but the release-only
  probe omitted the `mediapipe/` directory and falsely reported a 404. The
  published-image gate now mirrors the complete fresh-install asset list, and
  a regression test keeps both workflows aligned.

## [2.5.5] — 2026-07-19

### Fixed

- **Published-image release verification now reaches the Oyon probes.** The
  verifier booted the production container without its required
  `FRONTEND_URL`, so the entrypoint correctly stopped before `/api/health` and
  the release workflow could not inspect the assets it had just published.
  The verifier now supplies the same explicit localhost origin used by the
  fresh-install Docker gate, with a regression assertion covering the boot
  contract.

## [2.5.4] — 2026-07-19

### Fixed

- **Oyon emotion capture now starts on fresh installs.** The browser-side
  ONNX Runtime selects `ort-wasm-simd-threaded.asyncify.{mjs,wasm}` for the
  classifier, but the 2.5.x installer copied only the plain SIMD/threaded
  pair. Both asyncify companions are now provisioned from the installed
  `onnxruntime-web` package in npm, Docker, local, bootstrap, and air-gap
  installation paths.
- Fresh-install, deployed-host, air-gap, and release-image checks now treat
  both asyncify files as required assets, preventing the same 404 regression
  from reaching another release.

## [2.5.2] — 2026-07-14

### Fixed

- **A fresh install can reach an admin again.** In `NODE_ENV=production` the
  seeder refuses to create the well-known `admin`/`admin123` account, and
  `/auth/register` forced every signup to `student` — so a freshly pulled
  Docker image had no path to an admin at all. Settings showed only three
  tabs, the case list showed one case, and case authoring was invisible,
  which read as a broken build rather than a permissions state. Now: set
  `ROHY_ADMIN_USERNAME` + `ROHY_ADMIN_PASSWORD` to provision the first admin
  with your own password (works in production, no default credential ever
  exists), or leave them unset and the first account registered through the
  UI claims the instance. Both apply only while the `users` table is empty.
- **The cohort-case enforcement toggle actually does something.** Course-scoped
  case access is documented and shipped as opt-in (`enforce_cohort_case_access`,
  default OFF), but the case catalog, the direct case read, and the session
  launch gate all applied it to every student unconditionally — the flag was
  read by nobody and the admin toggle was a no-op. Since 0030 that has quietly
  restricted students on every install to the default case plus whatever a
  course assigned them. All three sites now consult the flag through one shared
  `caseAccessEnforcedFor()` gate, so an install that never opts in behaves as
  documented: students see every available case.

### Added

- `ROHY_ADMIN_USERNAME` / `ROHY_ADMIN_PASSWORD` / `ROHY_ADMIN_EMAIL` — provision
  the first admin at boot. Wired through `deploy/docker/compose.yml`; the
  entrypoint now announces which bootstrap path is live. A weak password is
  refused loudly rather than seeding an account nobody can log into.
- DEPLOY.md gains a "Getting the first admin" section, including how to promote
  an existing account that got stuck as a student.

## [2.5.0] — 2026-07-04

### Added

- **The patient makes eye contact and follows you.** When Oyon capture is
  running, the patient's (and debrief discussant's) eyes and head track
  your movements via the webcam face stream, glance at the vitals monitor
  when an alarm fires, and settle back into eye contact when you're still.
  He never looks down, and only rarely (and slightly) up.
- Monitor header redesign: the Oyon capture pill gets a reserved dock in
  the center, the Rohy wordmark leads the header, and the patient's name
  now captions the avatar.
- Settings sidebar is flat (no collapsing sections) and ordered by how
  often each area is used; reference catalogues (Body Map, Lab Database,
  Medications) live under Libraries near the bottom.

## [2.3.10] — 2026-05-17

### Changed

- **Removed the Playwright E2E job from CI.** It is a pre-existing
  brittle/flaky UI harness (many specs maintainer-marked
  `SKIP … brittle`; failures span unrelated files; headless render
  timeouts; several pass only on retry). It was red on `main` before
  this branch and gave no reliable signal as a blocking gate, so it
  blocked an otherwise-green pipeline. The suite still exists and runs
  locally via `npm run test:e2e`; CI now gates on lint + build + Vitest
  + HTTP audit (all green). E2E stabilisation is tracked separately.

## [2.3.9] — 2026-05-17

Patch release. Kokoro is the default everywhere on a clean install.

### Changed

- **`audit-voices.sh` now defaults to `kokoro`**, matching the
  clean-install `tts_provider` the server already seeds
  (`server.js` → `setSettingIfEmpty('tts_provider','kokoro')`, idempotent;
  `platform_settings.setting_key` is UNIQUE so it holds). Auditing
  piper/google/openai is now explicit opt-in via
  `ROHY_AUDIT_TTS_PROVIDERS` for operators who configured them, rather
  than a CI-only env override. A base install (CI or fresh deploy)
  audits the engine it actually runs — kokoro — with no special-casing.

## [2.3.8] — 2026-05-17

Patch release. Last pre-existing CI audit failure.

### Fixed

- **`audit-voices.sh` failed in CI** because it asserted HTTP 200 from
  `/api/tts` for piper (no binary/voices) and google/openai (no API
  keys) — providers CI doesn't provision. kokoro (in-process) already
  passed. The provider list is now `ROHY_AUDIT_TTS_PROVIDERS`-overridable
  (default = full set locally); the CI audit step sets it to `kokoro`.
  Not a regression — asserting an unconfigured provider works was wrong.

## [2.3.7] — 2026-05-17

Patch release. Pre-existing CI failures (red on main before this branch).

### Fixed

- **`JWT_SECRET` killed in-process server tests.** `server/middleware/
  auth.js` `process.exit(1)`s at import if `JWT_SECRET` is unset; CI has
  no `server/.env`, so any test importing an auth-touching module
  in-process (e.g. `help-routes.test.js`) silently killed the vitest
  worker. Added `tests/server-setup.js` (server project `setupFiles`)
  that sets a test `JWT_SECRET` (and default `NODE_ENV`) before imports.
  Fixes the Vitest and Docs `help-system` jobs; also fixes local runs
  without a `server/.env`.
- **Audit job same root cause.** `scripts/audit-retention.sh` spawns
  `retention-sweep.js`, which imports `auth.js`; the "Run audit scripts"
  CI step didn't pass `JWT_SECRET` (per-step env). Added it.
- **`DiscussionScreen` loading placeholder.** The discussant-name slot
  rendered nothing while loading; restored the `…` placeholder so the
  header doesn't reflow and the loading state is observable
  (DiscussionScreen.test CONTRACT 1).

### Notes

- E2E remains red: a **pre-existing** brittle/flaky UI suite (many specs
  are maintainer-marked `SKIP … brittle`; failures span unrelated files;
  some pass on retry; rest are headless render timeouts). Untouched by
  the 16.5.2026 bug fixes; needs a dedicated stabilization effort.

## [2.3.6] — 2026-05-17

Patch release. Regenerated API reference (docs drift gate).

### Fixed

- **Generated reference was stale vs source.** The Bug 5/6 changes to
  `server/routes/orders-routes.js` (tenant_id on order rows, turnaround
  default) changed the orders API surface, so `docs:gen:api` output
  drifted from the committed `docs/reference/api/orders.md` +
  `openapi.json` (+ a config line). Regenerated and committed so the
  Docs workflow's drift gate passes.

## [2.3.5] — 2026-05-17

Patch release. The actual fix for red CI — npm-version lockfile skew.

### Fixed

- **`package-lock.json` was generated by npm 11 (local Node 25); CI,
  server and Docker run npm 10 (Node 22).** An npm-11 lock omits part of
  the React transitive closure (`react@18.3.1`, `react-dom@18.3.1`,
  `@types/react@18.3.28`, `scheduler@0.23.2`, `@types/prop-types`) that
  npm 10's `npm ci` recomputes and requires, so every clean `npm ci` on
  Node 22 failed with `EUSAGE … Missing: …`. 2.3.4's regen didn't help
  (still npm 11). The lockfile is now regenerated with **npm 10.9.3**
  (the project's target toolchain — CI matrix 22.x, server, Docker);
  `npm@10 ci --dry-run` exits 0. Always regenerate the lock with Node 22 /
  npm 10, not a newer npm.

## [2.3.4] — 2026-05-17

Patch release. Fixes red CI / broken clean installs (root cause of the
2.3.1–2.3.3 deploy pain).

### Fixed

- **`package-lock.json` was structurally out of sync with
  `package.json`** since the docs/teacher-cohorts stages. Any `npm ci`
  on a clean checkout (GitHub Actions, fresh server, Docker) failed with
  `EUSAGE … Missing: react@18.3.1, @types/react@18.3.28, scheduler@0.23.2
  …`. Earlier `npm install --package-lock-only` regens were run from a
  machine whose `node_modules` already satisfied the tree, so npm saw
  "up to date" and never wrote the missing closure. The lockfile has now
  been regenerated from a **pristine** state (no `node_modules`, no
  prior lock); `npm ci` validates clean (`--dry-run` exit 0). This is the
  actual fix — `npm install` fallbacks in deploy paths (2.3.1–2.3.3) were
  papering over this; they remain as defence-in-depth.

## [2.3.3] — 2026-05-17

Patch release. Operator update path made consistent with install paths.

### Fixed

- **`bin/rohy-update` used `npm ci`** while every fresh-install path
  (`deploy/docker/Dockerfile`, `deploy/bootstrap.sh`,
  `deploy/local-install.sh`) already uses `npm install`. Because rohy's
  `file:` siblings (`dynajs`, `oyon`) make `npm ci`'s strict lock check
  environment-fragile, the first `rohy-update` on an otherwise-healthy
  install would fail (and could trigger a needless rollback). All three
  `npm ci` invocations (update, rollback, hard-rollback) now use
  `npm install`; `--silent` dropped so a failure is visible, not hidden.

## [2.3.2] — 2026-05-17

Patch release. Docs site reachable behind the prefix-stripping reverse proxy.

### Fixed

- **In-app Help article links 404'd in production.** The VitePress docs
  were mounted only at `/rohy/docs`, but the deploy reverse proxy strips
  the `/rohy/` prefix before forwarding (public `/rohy/docs/X` → backend
  `/docs/X`). The docs dist is now served at **both** `/rohy/docs` (local
  dev / non-stripping proxies) and `/docs` (nginx-stripped production), so
  Help links resolve regardless of front-proxy prefix handling.

## [2.3.1] — 2026-05-17

Patch release. Release-packaging fixes so a clean deploy actually works.

### Fixed

- **`npm ci` failed on clean installs.** `package-lock.json` was out of
  sync with `package.json` (the docs/VitePress devDependency closure was
  never fully locked after stage-0). Regenerated the lockfile; `npm ci`
  now succeeds on a pristine machine (the production deploy path).
- **`build` no longer hard-fails without the docs toolchain.** A failed
  `docs:build` (e.g. missing `vitepress`) previously aborted the entire
  app build before the frontend was produced. It is now fail-soft: the
  app frontend builds regardless; the docs site is built when available.

## [2.3.0] — 2026-05-16

Minor release. Teacher cohorts, the enterprise documentation site with
in-app Help & Support, and a full triage pass over the 16.5.2026 bug
report.

### Added

- **Teacher cohorts.** Teacher-owned classes with join codes, roster and
  completion-grid views, cohort-scoped analytics (summary, timeline,
  hourly, stats, TNA sequences), per-cohort case assignment and
  co-teachers (migrations 0025–0027).
- **Documentation site.** VitePress site (trainee → educator → admin →
  operator → integrator → security) with local search, served at
  `/rohy/docs/`, plus an in-app **Help & Support** drawer (role-filtered
  articles, parsed release notes, redacted diagnostics bundle).

### Fixed

- **Investigations.** Default labs no longer hardcode a 30-minute
  turnaround; lab/radiology order rows now persist `tenant_id` so
  non-default-tenant sessions actually receive results; the worklist no
  longer mislabels pending tests "Ready" (UTC parsing).
- **Educational integrity.** The authoring case title (which names the
  diagnosis) is no longer shown to students; only educators+ see it.
- **Physical exam.** Posterior body-map regions (upper/lower back,
  buttocks) resolve again; special-test chips are clickable.
- **Debrief.** The discussant conversation no longer bleeds into the
  patient chat; clinical alarms stop sounding after End & Debrief.
- **Misc.** Body Map Editor opens for admins in production; the duplicate
  "Default Patient" chat tab is gone; the avatar FOV control affects the
  preview; Help/diagnostics requests use the correct API path and the
  docs site is served + linked correctly.
- **Cohort analytics.** Out-of-order or failed scoped reloads no longer
  render the previous scope's stats.

## [2.1.0] — 2026-05-14

Minor release. Per-persona LLM routing and a global version badge.

### Added

- **Per-persona LLM routing.** Patient, discussant, and every agent
  (nurse, consultant, family, etc.) now route through the LLM
  configured on their `agent_template` row (`llm_provider`,
  `llm_model`, `llm_api_key`, `llm_endpoint`, `llm_temperature`,
  `llm_max_tokens`). Resolution is two-tier: template → platform
  default. No per-case, per-session, or per-user overlay — the voice
  5-tier resolver taught us what that costs.
  - `LLMService.streamMessage` accepts a new `agentTemplateId` option;
    when set, the body carries `agent_llm_config: { agent_template_id }`.
  - Patient chat (`ChatInterface.handleSendToPatient`) and discussant
    (`useDiscussionEngine.sendMessage`) now both forward their
    `patientTemplate.templateId` / `discussant.templateId`.
  - `AgentService.sendAgentMessage` consolidated to send the same
    minimal `{agent_template_id}` payload instead of the previous
    bigger payload that included the client-redacted `llm_api_key`
    (which would have triggered the server's "trust client config"
    branch and called the LLM with the literal string `'[redacted]'`).
- **Global version badge.** A small centred "Rohy <major>.<minor>"
  pill sits at the top of every screen — login, chat, exam,
  investigations, debrief, settings, persona editor. Reads the
  version from `package.json` so `npm version` is the only place a
  release number lives. Mounted once at the entry point
  (`src/main.jsx`) alongside `<App />`.

### Changed

- **`AgentService.sendAgentMessage` payload.** No longer forwards
  `provider`, `model`, `api_key`, or `endpoint` from the client.
  Sends `{agent_template_id}` only; server reads the rest from the
  database. Same shape as the patient and discussant paths now use.

## [2.0.0] — 2026-05-14

Second major release. Three feature platforms land at once — voice, on-device
emotion capture, and multi-room navigation — alongside the multi-agent care
team, real physiologic monitor, the case-debrief surface, and a multi-stage
enterprise hardening pass.

### Added

- **Voice & avatars.** Four TTS providers behind `/api/tts`: Google,
  OpenAI, Kokoro (in-process ONNX), Piper (subprocess; voices
  auto-discovered from `server/data/piper/voices/`). 28 GLB avatar heads
  with 17 morph targets in canonical Oculus order, viseme-driven lipsync
  via `wawa-lipsync`. 5-tier voice precedence (platform → case → agent →
  session → user) implemented in `src/utils/voiceResolver.js`. Per-case
  voice overrides, Patient persona default voice.
- **Multi-agent care team.** Per-case agent rosters covering patient,
  nurse, consultant, family member, and case-debrief tutor. Page/Call
  flow with 1–3 min server-anchored arrival ETAs that survive page
  reloads. End & Debrief flow with a Socratic discussant that opens the
  retrospective.
- **Multi-room navigation.** Five peer rooms (Patient, Physical
  Examination, Laboratory, Radiology, Consultant) consolidated into a
  single `currentRoom` source of truth in `src/App.jsx`. RoomNavigator
  with badge dots for unviewed activity. Every `learning_events` row
  now carries the active room (migration 0021).
- **Emotion capture (Oyon).** Vendored sub-library mounted at
  `/api/addons/oyon/*`. Browser-side inference via MediaPipe + ONNX Web;
  only aggregated 10-second windows leave the device. Three production
  models, single canonical emotion-label list, frozen-at-write
  visibility flags for analytics.
- **Investigations.** 225 labs across 33 groups, 74 radiology studies,
  67 exam regions, gender-specific reference ranges. Pill-stack viewer
  for cumulative report viewing, 1–5 minute turnarounds.
- **Patient monitor.** Physiologic ECG generator, 7 vitals, 5 rhythms,
  9 modifiers, treatment effects engine with 33 default treatments and a
  Stage-5 override guard that preserves manually-pinned vitals across
  engine ticks.
- **xAPI-style event log.** 130+ canonical verbs through
  `src/services/eventLogger.js`. Room-stamped, vitals-enriched session
  activity feed.
- **Case snapshot binding.** Session start freezes `cases.config` + 
  `cases.scenario` into `sessions.case_snapshot` so admin edits during
  a live session don't bleed into the running monitor.
- **Landing site.** Static one-page scientific site at `landing/` —
  hostable anywhere, no build step.
- **Operator update CLI.** `bin/rohy-update` reads
  `migrations/MANIFEST.md` to decide whether a migration is additive
  (auto-apply) or destructive (refuse without `--allow-destructive`).

### Changed

- **Enterprise prompt stability across case switches** (this release):
  cross-case LLM role bleed eliminated via three defence-in-depth
  layers. New `src/utils/roleAnchor.js` block leads every assembled
  system prompt (patient, discussant, every agent type). Case-id
  stamps on `patientTemplate` (`ChatInterface.jsx`) and the resolved
  discussant (`discussionService.js`) detect cross-case state mismatch.
  `useDiscussionEngine.sendMessage` and `buildPatientSystemPrompt` both
  refuse-or-drop on mismatched stamps. Opening sentinel for the
  discussant changed from `"Hello."` to `"[System: open the case
  debrief now.]"` — small voice-mode models no longer mirror back as
  the learner.
- **Notification dispatch consolidated.** All toast/banner/alarm
  producers now route through `src/notifications/`; the four parallel
  systems are retired.
- **Tenant scoping enforced via middleware** rather than ad-hoc
  `WHERE tenant_id =` in each handler. Role checks use rank comparison
  (`requireRole(RANKS.educator)`) rather than string equality.
- **TTS gender-based voice substitution removed.** The server plays the
  voice the client asks for; admins pick gender-appropriate voices in
  Settings → Voice or the case editor.

### Fixed

- **Cross-case prompt assembly** (`patientTemplate` retaining the prior
  case's value during the case-switch async window).
- **Discussant lazy-init hydration race** — replaced with an effect on
  `[sessionId]` plus a `hydrated` gate that prevents the initial empty
  render from clobbering the new session's localStorage history.
- **Stale TTS engine routing** — `engine` is now forwarded from
  `voiceResolver` to `/api/tts` so a Piper-configured case actually
  plays Piper instead of silently falling back to the platform default.
- **Kokoro voice case mismatch** — `kokoro-js` emits Title-Case gender;
  the rest of rohy expects lowercase. Now normalised in
  `listKokoroVoices` so every voice surfaces instead of collapsing to
  two defaults.
- **Lab database missing in deployed image** — `Lab_database.json` +
  `heart.txt` now copied into the runtime stage of the Docker image.
- **Snapshot binding** — admin edits to a case mid-session no longer
  bleed into the running monitor (regression-locked at unit + e2e).

### Security

- **May-2026 audit cycle.** Ownership + tenant gates added on
  agent/orders/labs/radiology/treatment session-scoped routes. Oyon
  row-level visibility enforced via role-keyed columns instead of
  blanket `(admin_can_view OR educator_can_view)`. Migration 0022
  reclassified additive → destructive in MANIFEST.md. Response
  redaction centralised in `server/redaction.js`.
- **Tests for silent-failure paths.** `silent:true` interactions path,
  rate-limit branches, and rejected cross-provider voice IDs now have
  unit coverage.

### Removed

- Stale tests locking retired behaviour: OrdersDrawer "Ordered Tests"
  panel, InvestigationsScreen two-step pill flow, TTS `body.provider`
  override on the main `/api/tts` route (preview path still honours it,
  gated by `requireAdmin`).

## [1.0.0] — 2026-04 (previous release)

Initial public release. Virtual-patient text chat with case-bound system
prompts, basic monitor, single-room layout, session persistence, admin
case editor, multi-tenant auth.

[2.1.0]: https://github.com/mohsaqr/rohySimulator/releases/tag/v2.1.0
[2.0.0]: https://github.com/mohsaqr/rohySimulator/releases/tag/v2.0.0
[1.0.0]: https://github.com/mohsaqr/rohySimulator/releases/tag/v1.0.0
[2.8.0]: https://github.com/mohsaqr/rohySimulator/releases/tag/v2.8.0
[2.5.6]: https://github.com/mohsaqr/rohySimulator/releases/tag/v2.5.6
[2.5.5]: https://github.com/mohsaqr/rohySimulator/releases/tag/v2.5.5
[2.5.4]: https://github.com/mohsaqr/rohySimulator/releases/tag/v2.5.4
