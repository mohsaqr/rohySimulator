# Rohy: AI virtual patient simulator for clinical education

**Rohy is a self-hosted AI virtual patient simulator for clinical education.** Learners talk to AI patients by text or voice, take a history, examine, order and read labs and imaging, interpret ECGs and pathology slides, give treatment and watch a live monitor respond; educators author the cases and review every step afterwards.

[Quick start](#quick-start) · [Installation guide](docs/INSTALL.md) · [Documentation](docs/index.md) · [Product guide](docs/product/index.md) · [Releases](https://github.com/mohsaqr/rohySimulator/releases)

**What it is for**

- **Learners** in medicine and the other health professions practise clinical encounters end to end: history, examination, investigations, treatment, communication with a nurse, consultant or relative, and a debrief.
- **Educators** author cases and scenarios, organize courses, cohorts and lessons, and review what each learner did, in order and in context.
- **Researchers** study clinical reasoning with learning analytics: action sequences, transition networks, patterns and clusters, with optional in-browser emotion and gaze estimates.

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

Rohy is an AI-enabled virtual patient simulation platform. It combines conversational virtual patients, physiologically dynamic monitoring, structured examination, laboratory and imaging workflows, therapeutic interventions, multi-agent clinical interactions, post-case debriefing, and learning analytics within a single environment. The emphasis throughout is on preserving the sequence and context of learner actions.

A case unfolds as a continuous encounter: the learner takes a history, examines the patient, orders and interprets investigations, administers treatment, monitors the response, and communicates with other clinical roles. Session records connect these actions to their timing, room, case and learner context, supporting review of how the encounter developed.

[CI status](https://github.com/mohsaqr/rohySimulator/actions/workflows/ci.yml)

## What Rohy brings together

| Area | What it supports |
|---|---|
| Virtual patients | Text and voice conversations, animated avatars, and case-specific patient personas. |
| Monitoring and scenarios | Evolving vital signs, ECG rhythms, alarms, scenario events, and physiological responses to interventions. |
| Structured examination | Anatomical region and technique selection, examination findings, and an examination log. |
| Investigations | Laboratory and imaging catalogues, ordering, turnaround times, worklists, and result interpretation. |
| Therapeutic interventions | Medications, fluids, oxygen and nursing actions, with configured effects over time. |
| Clinical interactions | Patient, nurse, consultant and relative roles with distinct personas, plus a separate debrief discussant. |
| Cardiology and ECG | Live cardiac rhythm monitoring and a dedicated twelve-lead ECG workstation with calibrated traces, filters, calipers, interval measurements and structured interpretation. |
| PACS imaging | A DICOM reading workstation with study and series navigation, slice scrolling, cine playback, windowing, measurements and reporting. |
| Pathology | Whole-slide microscopy and gross specimen photography, with magnification, calibrated measurements, annotations, bookmarked fields and reports. |
| Bedside interaction | A three-dimensional patient room alongside the conversation and clinical workspaces. |
| Multimodal and emotion sensing | Optional browser-side facial-expression estimates, valence/arousal and gaze signals, aligned with clinical activity for analysis. |
| Debrief | Encounter records and a dedicated discussant for reflection after the case. |
| Learning analytics | Action sequences, transition networks, recurring patterns, clustering, and comparisons across sessions and learners. |

Educators can author cases and scenarios, organize courses, cohorts and lessons, and review learner activity. Administrators manage users, roles, tenant settings and provider configuration.

Conversation can use hosted or local LLM endpoints. Speech supports Kokoro, Piper, Google and OpenAI providers. The interface supports English, Italian, Finnish, Swedish, German, Spanish, French and Kazakh; case language is configured independently of interface language.

## Cardiology, imaging and pathology

**Cardiology and ECG.** Cardiac scenarios combine evolving vital signs, live rhythm waveforms, alarms and treatment responses with a dedicated **twelve-lead ECG interpretation workstation**. Learners can examine calibrated recordings, adjust paper speed and gain, select filters, focus individual leads, and use calipers to measure intervals, amplitudes and rate. The workstation supports systematic interpretation, lead-linked notes and corrected QT calculations. Educators can supply generated signals, uploaded recordings or scanned ECG sheets; the tools available follow the recording format. Measurements and interpretations remain part of the encounter record. See the [ECG guide](docs/trainee/ecg.md).

**PACS and radiology.** Investigation ordering and report review connect to a **picture archiving and communication system (PACS) reading workstation**. Learners explore DICOM studies and series, scroll through image stacks, use cine playback, adjust window width and level, and take distance and region measurements. Findings and impression fields support reporting, while recorded viewing activity preserves which series and images the learner explored. This makes image interpretation part of the clinical workflow, alongside the order, its turnaround and the subsequent decision. See the [PACS guide](docs/trainee/imaging-reading-room.md).

**Pathology.** A dedicated **digital pathology workstation** brings whole-slide microscopy and gross specimen photography into the case. Learners navigate tissue at different magnifications, use calibrated scales and measurements, annotate findings, bookmark fields and prepare a report. Educators select the slides and specimen material that support the clinical problem. See the [pathology guide](docs/trainee/pathology.md).

These workspaces share the case, learner and session context. Their availability follows the authored material and deployment configuration, and their activity contributes to debrief and learning analytics.

## Multimodal interaction, emotion sensing and analytics

Rohy's multimodal environment combines **text, speech, animated patient avatars, clinical waveforms, images and interaction traces**. AI patients and other clinical roles participate in the same encounter, while the learner's actions are recorded with their timing and context.

**Oyon adds optional emotion and gaze sensing.** Camera frames are processed in the learner's browser to estimate facial expressions, expression probabilities, valence, arousal and gaze areas of interest. Capture follows deployment settings and explicit learner consent; the sensing pipeline sends aggregate windows rather than camera frames to Rohy. Confidence and capture-quality indicators accompany the estimates.

**Multimodal learning analytics** connect these signals with room navigation, conversations, investigation review, treatment, alarms and scenario changes. Emotion and gaze heatmaps, valence/arousal timelines, action sequences, recurring patterns, transition networks and learner clusters offer complementary views of an encounter. Educators and researchers can examine, for example, how gaze and expression estimates change around deterioration or how investigation review precedes treatment. The estimates provide contextual evidence for interpretation; they do not establish a learner's inner emotional state.

When enabled, face-position and gaze signals also support avatar eye contact and attention shifts, including glances toward the monitor during alarms. See [learning analytics](docs/product/analytics.md), [Oyon analytics](docs/educator/oyon-analytics.md), the [Oyon project](OyonR/README.md), and [Oyon governance](docs/security/oyon-ai-act.md).

## A look inside

![Patient interview and live monitor](docs/images/screens/patient-room.jpg)

The patient room brings the conversation, live monitor, treatment controls and session navigation together.

![Laboratory ordering and reports](docs/images/screens/laboratory.jpg)

Investigation workspaces connect ordering and turnaround with reports and the learner's worklist.

![Twelve-lead ECG interpretation workstation](docs/images/screens/ecg-workstation.jpg)

The ECG workstation supports calibrated tracing review, measurements and systematic interpretation.

![PACS imaging workstation](docs/images/screens/radiology-pacs.jpg)

The PACS workspace brings image review and measurement into the patient encounter.

![Digital pathology slide viewer](docs/images/screens/pathology-slide.jpg)

The pathology workspace supports tissue exploration, annotation and reporting.

![Emotion and affect analytics](docs/images/screens/affect-analytics.jpg)

Oyon expression and affect summaries can be reviewed alongside the clinical timeline.

![Gaze analytics](docs/images/screens/gaze-analytics.jpg)

Gaze views connect estimated attention areas to the rooms and screens used during the case.

![Transition networks and learner clusters](docs/images/screens/tna-clusters.jpg)

Learning analytics retain the structure of action sequences for reviewing workflows across encounters.

More views: [screenshot gallery](website/screenshots.html) and [room guide](docs/trainee/rooms.md).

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

Created by [Mohammed Saqr](https://www.saqr.me).

Rohy is distributed under the [Carm Research License v1.5](LICENSE) together with the [Rohy Additional Permission](LICENSE-ROHY). For non-commercial use, hosting Rohy and adding cases, content or modules is free and needs no notice. Changing the core code is also free, but email [saqr@saqr.me](mailto:saqr@saqr.me) before others use the modified version. Commercial use, use inside another product, rebranding and distributing modified copies need written permission. Third-party components are listed in [NOTICE.md](NOTICE.md), with their licence texts under [`licenses/`](licenses/) and [`OyonR/licenses/`](OyonR/licenses/).

For licensing and institutional enquiries: [saqr@saqr.me](mailto:saqr@saqr.me).
