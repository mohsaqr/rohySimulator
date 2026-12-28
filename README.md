# Rohy: a virtual patient simulator for clinical reasoning

**Rohy is a virtual patient simulator for the learning and study of clinical reasoning.** A patient simulated by a language model is interviewed by text or speech, examined, investigated and treated, while the patient's condition follows a scenario that is altered by the management given. The case is followed by structured reflection, and every action is recorded for formative feedback and research. Rohy is installed on an institution's own server.

[Quick start](#quick-start) · [Installation guide](docs/INSTALL.md) · [Documentation](docs/index.md) · [Product guide](docs/product/index.md) · [Releases](https://github.com/mohsaqr/rohySimulator/releases)

**Intended users**

- **Learners** in medicine and the other health professions practise the complete encounter: history, examination, investigation, treatment, communication with a nurse, a consultant or a relative, and reflection after the case.
- **Educators** author cases and scenarios, organise courses, classes and lessons, and review the actions of each learner in order and in context.
- **Researchers** study clinical reasoning through the session record: sequences of actions, transition networks, recurring patterns and clusters of learners, with optional measures of gaze and affect estimated in the browser.

## Quick start

Run the published image with Docker (Compose v2), no clone or build. In an empty folder:

```bash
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

1. Open **https://localhost/rohy/** (accept the browser's warning about Caddy's local certificate) and log in as `admin` with that password. The account is created on the first boot only.
2. In the **Platform setup** wizard, complete the **AI engine** step: choose an LLM provider (OpenAI, Anthropic, OpenRouter, Groq, Together AI, Azure OpenAI, LM Studio, Ollama or any OpenAI-compatible server), a model and a key. **Until then the patients cannot talk.**
3. For the PACS and Pathology rooms, install the imaging content (about 780 MB): `docker compose -f compose.image.yml exec rohy npm run setup:content`, then `docker compose -f compose.image.yml restart rohy`.

Other paths (a single machine without Docker, Linux with systemd, building from source, air-gapped sites) and troubleshooting are in the [installation guide](docs/INSTALL.md).

## About Rohy

Rohy combines a conversational virtual patient, a physiological monitor, structured examination, laboratory and imaging investigations, treatment, further simulated clinical roles, reflection after the case and learning analytics in one environment. The sequence and context of the learner's actions are preserved throughout.

A case proceeds as a continuous encounter: a history is taken, the patient is examined, investigations are ordered and interpreted, treatment is given, the response is monitored, and other clinical roles are consulted. Each action is recorded with its time, room, case and learner, so that the course of the encounter can be reviewed.

[CI status](https://github.com/mohsaqr/rohySimulator/actions/workflows/ci.yml)

## Scope of the simulator

| Area | Provision |
|---|---|
| Virtual patients | Conversation by text or speech, animated avatars, and patients defined per case. |
| Monitoring and scenarios | Vital signs that change over time, cardiac rhythms, alarms, scenario events and physiological responses to treatment. |
| Structured examination | Selection of a body region and a technique, examination findings and an examination log. |
| Investigations | Laboratory and imaging catalogues, ordering, turnaround times, worklists and reports. |
| Treatment | Medications, fluids, oxygen and nursing interventions, with effects that develop and decay over time. |
| Clinical roles | Patient, nurse, consultant and relative, each defined separately, and a discussant for the reflection after the case. |
| Electrocardiography | Continuous rhythm monitoring and a twelve-lead ECG workstation with calibrated traces, filters, calipers, interval measurement and structured interpretation. |
| Radiology (PACS) | A DICOM reading workstation with navigation of studies and series, slice scrolling, cine playback, windowing, measurement and reporting. |
| Pathology | Whole-slide microscopy and photographs of gross specimens, with magnification, calibrated measurement, annotation, bookmarked fields and reports. |
| Bedside | A three-dimensional patient room beside the conversation and the clinical rooms. |
| Sensing | Optional estimates of facial expression, valence, arousal and gaze, computed in the browser with consent and aligned with clinical activity for analysis. |
| Reflection | The record of the encounter and a discussant for reflection after the case. |
| Learning analytics | Sequences of actions, transition networks, recurring patterns, clustering and comparison across sessions and learners. |

Educators author cases and scenarios, organise courses, classes and lessons, and review the activity of learners. Administrators manage users, roles, institutional settings and the configuration of providers.

Conversation uses hosted or local language models. Speech is synthesised by Kokoro, Piper, Google or OpenAI. The interface is provided in English, Italian, Finnish, Swedish, German, Spanish, French and Kazakh; the language of each case is set independently of the interface language.

## Electrocardiography, radiology and pathology

**Electrocardiography.** Cardiac scenarios combine changing vital signs, continuous rhythm waveforms, alarms and responses to treatment with a **twelve-lead ECG interpretation workstation**. Calibrated recordings are examined with adjustable paper speed and gain, selectable filters and individual leads, and intervals, amplitudes and rate are measured with calipers. Systematic interpretation, notes linked to leads and the corrected QT interval are supported. Educators supply generated signals, uploaded recordings or scanned ECG sheets, and the available tools follow the format of the recording. Measurements and interpretations form part of the record of the encounter. See the [ECG guide](docs/trainee/ecg.md).

**Radiology.** The ordering of investigations and the review of reports are connected to a **picture archiving and communication system (PACS) reading workstation**. DICOM studies and series are explored by scrolling through image stacks and by cine playback, window width and level are adjusted, and distances and regions are measured. Findings and an impression are reported, and the series and images viewed are recorded. Image interpretation is thereby placed within the clinical sequence of order, turnaround and subsequent decision. See the [PACS guide](docs/trainee/imaging-reading-room.md).

**Pathology.** A **digital pathology workstation** presents whole-slide microscopy and photographs of gross specimens within the case. Tissue is examined at different magnifications, measured on calibrated scales and annotated, fields are bookmarked and a report is prepared. The slides and specimens are selected by the educator to suit the clinical problem. See the [pathology guide](docs/trainee/pathology.md).

These rooms share the context of the case, the learner and the session. They are available when the case and the installation provide the material, and their activity contributes to the reflection after the case and to learning analytics.

## Sensing and learning analytics

**Sensing is optional and requires consent.** Camera images are processed in the learner's browser to estimate facial expression, valence, arousal and the area of the screen being looked at. Capture is enabled by the installation and the course, begins only after the learner has given consent and started it, and can be stopped and deleted by the learner. Numerical measurements are sent to the server: summaries over short windows and the individual samples behind them. Camera images are neither stored nor transmitted. Rough estimates of heart rate and breathing rate are off by default and require a separate choice by the learner. Each estimate is accompanied by indicators of confidence and capture quality.

**Learning analytics** relate these measures to movement between rooms, conversation, the review of investigations, treatment, alarms and changes in the scenario. Maps of gaze and affect, timelines of valence and arousal, sequences of actions, recurring patterns, transition networks and clusters of learners give complementary views of an encounter. Questions such as how gaze changes around a deterioration, or whether the review of investigations precedes treatment, can thereby be examined. The estimates are contextual evidence for interpretation and do not establish the inner emotional state of the learner.

When sensing is enabled, the position of the learner's face also directs the eye contact of the avatar. See [learning analytics](docs/product/analytics.md), [Oyon analytics](docs/educator/oyon-analytics.md), the [Oyon project](OyonR/README.md) and [Oyon governance](docs/security/oyon-ai-act.md).

## A look inside

![Patient interview and live monitor](docs/images/screens/patient-room.jpg)

The patient room: the conversation, the monitor, the treatment controls and the navigation between rooms.

![Laboratory ordering and reports](docs/images/screens/laboratory.jpg)

The laboratory: ordering, turnaround, reports and the learner's worklist.

![Twelve-lead ECG interpretation workstation](docs/images/screens/ecg-workstation.jpg)

The ECG workstation: calibrated traces, measurement and systematic interpretation.

![PACS imaging workstation](docs/images/screens/radiology-pacs.jpg)

The PACS workstation: image review and measurement within the encounter.

![Digital pathology slide viewer](docs/images/screens/pathology-slide.jpg)

The pathology workstation: examination of tissue, annotation and reporting.

![Emotion and affect analytics](docs/images/screens/affect-analytics.jpg)

Summaries of expression and affect, reviewed alongside the clinical timeline.

![Gaze analytics](docs/images/screens/gaze-analytics.jpg)

Gaze, related to the rooms and screens used during the case.

![Transition networks and learner clusters](docs/images/screens/tna-clusters.jpg)

Transition networks and clusters of learners, derived from the sequences of actions across encounters.

More views: [screenshot gallery](website/screenshots.html) and [room guide](docs/trainee/rooms.md).

## How Rohy is organised

A learner works through one clinical case in a session. The case is presented in rooms, one for each clinical activity. Three services stand behind every room: a simulator that keeps the patient's condition, AI characters that speak for the patient and the care team, and a voice layer that allows the encounter to be spoken. What the learner does is recorded, so that it can be discussed in the debrief and studied afterwards.

![The components of Rohy and the parts within each](docs/images/rohy-architecture.png)

The components of Rohy and the parts within each. Thick arrows run between components and thin arrows within one.

| Component | What it is for |
|---|---|
| Rooms | The places of a clinical encounter: talking to the patient, examining, ordering laboratory tests and imaging, and a debrief. Moving between them follows the order of clinical work. |
| Specialist rooms | A three-dimensional bedside, a 12-lead ECG, a pathology slide viewer and an imaging workstation, added to the cases that need them. |
| Simulator | Keeps the patient's vital signs changing with the course of the case and with the treatments given, and raises alarms, so that decisions have visible consequences. |
| Agents | The AI characters of a case: the patient, a nurse, a consultant, a relative, on-call specialists and a debrief tutor. Each knows only what its role would know. |
| Voice, sound and avatars | The learner speaks with the patient and hears the answer from a talking avatar. Alarms, heart sounds and lung sounds are heard as they would be at the bedside. |
| Case authoring | Where an educator writes a case: the patient, the course of the illness, the findings, the results and the characters. |
| Classroom | Courses that learners join with a code. The teacher assigns cases, adds lessons and questionnaires, and follows the class through reports. |
| Oyon (optional) | With the learner's consent, emotion and gaze are estimated from the camera, to study attention and affect during a case. The camera image is not stored. |
| Logs | A record of what was done in each room, together with the patient's condition at that moment. |
| Platform analytics | Shows how a learner or a class worked through a case: what was done, in what order and for how long. |
| Real-time analytics | Shows the emotion and gaze measurements of a session. |
| Platform | Accounts and roles, institutions, languages and the protection of data. |

## Getting started locally

Use Node.js **22.x**, npm, Git, Bash, `curl`, and a SHA-256 utility (`sha256sum` or `shasum`). Dependency installation downloads the Oyon model files and needs network access. If native dependency binaries are unavailable for your system, installation also requires Python 3 and C++ build tools.

Rohy has two local package dependencies: `dynajs` and the Bedside package, `rohy-3d-patient-room`. They must sit beside the Rohy checkout. The helper below installs the Bedside release pinned by this repository. If its repository requires authentication, provide `ROOM3D_GIT_TOKEN` to the helper.

```bash
git clone https://github.com/mohsaqr/rohySimulator.git
cd rohySimulator

git clone https://github.com/mohsaqr/dynajs.git ../dynajs
(cd ../dynajs && npm install)
bash scripts/clone-room3d.sh ../3D

npm install
cp server/.env.example server/.env
```

Edit `server/.env` before starting. Replace the example `JWT_SECRET` with a long random secret and keep `PORT=3000` for the development proxy. Generate a secret locally with:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

```bash
npm run dev
```

Open **http://localhost:5173**. The API runs at **http://localhost:3000**. Development installs seed `admin` / `admin123` and `student` / `student123`. Sign in as the administrator to configure an LLM provider and model before running patient conversations. A local LM Studio or another OpenAI-compatible endpoint can be used instead of a hosted provider.

Default development credentials are not the production bootstrap path; see [first administrator setup](docs/ADMIN_FIRST_RUN.md).

Optional setup:

- `npm run setup:content` installs the PACS and Pathology content archives.
- `npm run install:piper` installs local Piper voices.
- `npm run setup:oyon` verifies and re-fetches Oyon models. To enable the add-on routes in a source install, also set `OYON_ENABLED=1` in `server/.env`.

## Other installation paths

Choose the path that matches the target environment:

| Environment | Start here |
|---|---|
| Classroom or single-machine installation | [Local installer](deploy/local-install.sh) and [installation guide](docs/INSTALL.md). |
| Linux service with systemd and a reverse proxy | [Bootstrap installer](deploy/bootstrap.sh), then [deployment guide](docs/DEPLOY.md). |
| Docker built from this checkout | [Compose configuration](deploy/docker/compose.yml) and the example below. |
| Published container image | [Quick start](#quick-start) and [`compose.image.yml`](deploy/docker/compose.image.yml). |
| Offline (air-gapped) bundle | [Tagged release assets](https://github.com/mohsaqr/rohySimulator/releases) and the [installation guide](docs/INSTALL.md#air-gapped-target). |
| Updating or restoring an existing installation | [Update guide](docs/UPDATING.md). |

For a **Docker source build**, run from the Rohy checkout with Docker Compose installed:

```bash
cp deploy/docker/.env.example deploy/docker/.env
# Edit deploy/docker/.env and set ROHY_HOSTNAME to the hostname you will use.
docker compose --env-file deploy/docker/.env -p rohy \
  -f deploy/docker/compose.yml up -d --build
```

This builds the local `rohy:latest` image. The stack includes Caddy and named volumes for the database, the generated JWT secret, the model cache, uploads, the pathology slide library and the imaging content. The app is served at `https://<ROHY_HOSTNAME>/rohy/`. The container's configuration comes from Compose (`deploy/docker/.env` and the `environment:` list in `compose.yml`); `server/.env` is not copied into the image. Its default TLS configuration uses Caddy's internal certificate authority; public HTTPS configuration is described in the [Caddyfile](deploy/docker/Caddyfile) and [deployment guide](docs/DEPLOY.md). Private Bedside repository access during a Docker build uses the build secret described in the [Dockerfile](deploy/docker/Dockerfile).

To run a published image instead, use [`compose.image.yml`](deploy/docker/compose.image.yml), which is the same stack without the build; set `ROHY_IMAGE_TAG` in `.env` to pin a release rather than following `latest`. The version in [`package.json`](package.json) describes this checkout; it can differ from a published release or a running deployment. Use the [changelog](CHANGELOG.md) for source changes and `/api/health` for the running instance's version.

## Development and testing

The client uses React and Vite; the server uses Express and SQLite. Room plugins provide the specialist workspaces, while learning events connect activity to session and analytics records. [Architecture and product documentation](docs/product/platform-technologies-operations.md) describe these components in detail.

| Command | Purpose |
|---|---|
| `npm run dev` | Run the client and API with development reload. |
| `npm run lint` | Check JavaScript and JSX with ESLint. |
| `npm test` | Run client and server Vitest projects. |
| `npm run test:ci` | Run Vitest with coverage and JUnit output. |
| `npm run test:client` / `npm run test:server` | Run one test project. |
| `npm run test:monkey` | Run seeded browser walks against the built application. |
| `npm run docs:dev` / `npm run docs:build` | Preview or build the documentation site. |
| `npm run plugins:check` | Validate plugin manifests, event declarations and locales. |

Browser tests require a build served from the root path:

```bash
npm run test:e2e:install
npm run build:e2e
npm run test:e2e
```

`build:e2e` uses `/` as its asset base. The production `npm run build` uses `/rohy/` and includes the documentation build; it is intended for the corresponding reverse-proxy configuration. These builds are not interchangeable. To test the app as it is served under `/rohy/`, behind a proxy that strips the prefix:

```bash
npm run build:basepath
npm run test:basepath
```

Client code builds addresses with `apiUrl()`/`baseUrl()` from `src/config/api.js`; ESLint rejects a hand-written root address such as `'/api/…'` or `'/uploads/…'` in `src/`.

Additional checks include the [HTTP audit scripts](scripts/), API fuzzing in [CI](.github/workflows/ci.yml), and [Prova's automated and human test catalogue](prova/README.md). Browser reports and coverage results complement human acceptance checks; they do not record those verdicts.

## Documentation

| Reader | Guide |
|---|---|
| Learners | [First case](docs/trainee/getting-started.md) and [rooms](docs/trainee/rooms.md). |
| Educators | [Case authoring](docs/product/case-authoring.md), [educator guides](docs/educator/), and [learning analytics](docs/product/analytics.md). |
| Administrators | [First administrator session](docs/ADMIN_FIRST_RUN.md) and [administration guides](docs/admin/). |
| Operators | [Installation](docs/INSTALL.md), [deployment](docs/DEPLOY.md), and [updates](docs/UPDATING.md). |
| Developers and integrators | [Integration guides](docs/integrator/) and [API reference](docs/reference/api/). |
| Governance and data handling | [Security documentation](docs/security/). |

The [documentation home](docs/index.md) organizes the full guides by role. The application also links to relevant articles through Help & Support. The public website sources are in [`website/`](website/README.md).

## Author and licence

Rohy is primarily conceptualised and developed by [Mohammed Saqr](https://www.saqr.me), and co-developed by Sonsoles López-Pernas, at the University of Eastern Finland.

Rohy is distributed under the [Carm Research License v1.5](LICENSE) together with the [Rohy Additional Permission](LICENSE-ROHY). For non-commercial use, hosting, the addition of cases, content, themes and modules, and the changes necessary to run, secure or repair an installation are free and require no permission. Any other modification of the core code, repackaging in any form, rebranding, distribution of altered copies, commercial use and use within another product require prior written permission. Third-party components are listed in [NOTICE.md](NOTICE.md), with their licence texts under [`licenses/`](licenses/) and [`OyonR/licenses/`](OyonR/licenses/).

For licensing and institutional enquiries: [saqr@saqr.me](mailto:saqr@saqr.me).
