---
out: whats-new.html
key: whats-new
title: "What's new in Rohy 3.1 · virtual patient simulator releases"
description: "Rohy release notes from 1.0 to 3.1: eight languages, per-agent knowledge, the on-call specialist phone, case packages, hands-free voice and two security audits."
eyebrow: "What's new · Rohy 3.1"
headline: "From a virtual patient to a clinical simulation platform."
lead: "Version 1.0.0 provided a text-based virtual patient with a basic monitor, a single room, session persistence, a case editor and multi-tenant authentication. The current release, 3.1.20 of 18 December 2026, is a virtual patient simulator for the learning and study of clinical reasoning: spoken interaction with embodied patients, clinical roles with controlled knowledge, scenario-driven deterioration, clinical rooms chosen per case, courses with questionnaires and case packages, consent-based gaze and affect sensing, transition-network learning analytics and eight interface languages, tested in two independent security audits."
---

## What changed between the 3.0 beta and Rohy 3.1.

The 3.0 line moved through release candidates to 3.1.0 on 1 November 2026 and to 3.1.20 on 18 December 2026. The main changes for learners, educators, researchers and operators, with the version each one landed in. The <a href="docs/changelog.html">changelog</a> holds every entry.

### Eight interface languages

*3.0.0-beta.27 to beta.29 · September 2026*

French and Kazakh join English, German, Spanish, Italian, Finnish and Swedish.

- French and Kazakh (in Cyrillic) are in the language registry, each with a full interface catalogue.
- Kazakh speech comes from Piper voices; French adds Google Chirp 3 HD voices.
- The patient's alarm lines follow the case language in all eight languages (rc.59).
- The top-bar menu folds the eight languages into one Language row (rc.50).

### What each agent knows

*3.0.0-beta.91 · September 2026*

One knowledge setting for every persona, per case.

- Scope runs none, handover, summary, history and chart.
- The answer key is a separate switch, off by default.
- A nurse set to handover receives a shift handover built on the server from the recorded observations.
- Learners receive no answer key through the order API (rc.53).

### The on-call specialist phone

*3.0.0-beta.85 to beta.102 · September 2026*

A phone in every room reaches the case's specialists.

- A pathologist, a cardiologist, a radiologist and a laboratory specialist.
- Push-to-talk calls with the agent's own voice, live captions, mute and typing.
- The laboratory and radiology specialists are on every case.
- Specialists answer like colleagues and keep the diagnosis to the learner (rc.76).

### Rooms chosen per case

*3.0.0-beta.110 to rc.87 · September to October 2026*

The educator decides which rooms a case offers.

- A Rooms step in the case wizard switches rooms off, and the server locks them for learners.
- A running session keeps the rooms it started with.
- One examination room per case: 2D Physical examination, 3D Bedside or none (rc.87).

### Case packages, course gates and questionnaires

*3.0.0-rc.9 to rc.40 · October 2026*

Cases travel between servers and sit inside a course.

- A <code>.rohycase</code> package exports a case with its media and, from rc.40, its course. The feature is off by default and admin-only.
- Course lessons can stay locked until the learner has worked on the case.
- Case questionnaires: single-choice, multiple-choice and free text, including pre- and post-tests, in a 14th wizard step.
- Case version history with restore in the editor (rc.9).

### Voice

*3.0.0-rc.70 to 3.1.3 · October to November 2026*

Faster speech and hands-free conversation.

- Kokoro can synthesise on a remote GPU host, set up in Settings → Voice.
- Hands-free conversation: a short pause ends the turn and the learner can interrupt the patient (3.1.1, a learner preference, off by default).
- One voice engine for the patient chat, the phone, the debrief and the Bedside (3.1.2).
- A switch turns a reasoning model's thinking off; for gpt-oss-120b the first reply went from about 680 ms to about 260 ms (rc.74).

### Cases that keep the diagnosis to the learner

*3.0.0-rc.16 to 3.1.12 · October to December 2026*

The seeded cases teach by discovery.

- The default STEMI case, version 2: a real 12-lead ECG, Killip I throughout, a care team and a treatment rubric.
- Eight of the nine built-in cases stopped telling the patient its own diagnosis (3.1.10), and the original STEMI case followed (3.1.12).
- Spoken greetings lose their stage directions (3.1.10).

### Oyon consent and control

*3.0.0-beta.55 to 3.1.5 · September to November 2026*

Learning measures are opt-in at every level.

- Teachers switch Oyon on per course, and learners opt in themselves (rc.86).
- Learners can delete their own Oyon data.
- One camera consent; heart rate and breathing are a learner preference, off by default (rc.90).
- Voice capture stores measurements of each turn and keeps the recording out of storage (beta.55). OyonR moves to 3.5.14 (3.1.5).

### Text and voice analytics

*3.0.0-beta.56 to beta.61 · September 2026*

Typing and speaking become analysable signals.

- Text and Voice tabs in Learning Analytics, aggregated across the course, case, student and date filters.
- Writing-process charts.
- Typing and voice as sources for transition network analysis.

### Security and load

*3.0.0-rc.48 to 3.1.0 · October to November 2026*

Two audits and a load test, every finding fixed with a regression test.

- A load test with 30 learners served 96,390 requests with 0 errors at 419 requests per second (rc.48).
- Audit 1 found 4 critical or high and about 40 medium and low issues, all fixed in rc.78.
- Audit 2, by nine independent reviewers, found 9 high and about 30 medium issues, all fixed in rc.89.
- Terms of use, enforced by the server, in the reader's language.

### Install and operations

*3.0.0-beta.47 to 3.1.8 · September to December 2026*

Safer defaults for a new server.

- The installers generate the first administrator's password (rc.78).
- Production binds to 127.0.0.1 unless <code>ROHY_BIND</code> is set; Docker sets 0.0.0.0 (rc.89).
- The Docker image serves its own slide library and ships OpenSlide (rc.39, rc.51).
- Read-only smoke tests run after <code>rohy-update apply</code> (beta.47), and <code>npm ci</code> works again on Linux x64 (3.1.8).

### Installation, documentation and the website

*3.1.14 to 3.1.20 · December 2026*

Every documented installation path was tested and corrected.

- A published Docker image permits installation within minutes, with a separate volume for the starter content (3.1.14).
- The single-machine and server installers fetch every dependency they need and check the Node.js version (3.1.14).
- About sixty help pages were checked against the code and corrected, and a plain-language licence page was added (3.1.15).
- The website was rewritten, with features, modules and components pages and an explained screenshot gallery (3.1.16, 3.1.18).

### A clearer licence

*3.1.13 to 3.1.17 · December 2026*

The Carm Research License v1.5 with the Rohy Additional Permission.

- Non-commercial hosting and the addition of cases, content and modules are free and require no notice.
- Modification of the core code is free after prior notification by email to saqr@saqr.me.
- Commercial use, integration into another product, distribution of modified copies and rebranding require written permission.
- All use, especially the collection and analysis of camera, gaze, affect and physiological data, requires consent, the required permissions, respect for ethics and privacy, and compliance with applicable law (3.1.17). <a href="docs/license.html">Full licence →</a>

### The baseline

*Version 1.0.0 · April 2026*

The first public release shipped the core virtual-patient experience.

- Text-based virtual patient chat with case-bound system prompts
- A basic monitor
- A single-room layout
- Session persistence
- An admin case editor
- Multi-tenant authentication

### The current release

*Version 3.1.20 · December 2026*

The same core, inside an integrated clinical environment.

- Voice, 3D avatars, lipsync and a 3D bedside room
- Patient, nurse, consultant, family and discussant agents, an on-call specialist phone, and knowledge set per agent
- Core rooms for the patient, examination, laboratory, radiology and debrief, plus Bedside, 12-lead ECG, Pathology and PACS plugin rooms
- Courses, lessons, surveys, questionnaires, case packages, rosters and assigned access
- Eight interface languages
- Oyon affect, gaze, head pose, posture and rPPG capture
- Transition-network analytics with clustering

## The encounter became multimodal, multi-agent and multi-room.

Rohy moved from a patient chat surface to a structured clinical environment with voice, avatars, rooms, investigations, reading instruments, treatments and debrief.

### Voice, avatars and lipsync

Students interact by text or voice with animated 3D patient avatars.

- Google, OpenAI, Kokoro and Piper text-to-speech, with local Piper voice packs per language.
- Viseme-driven lipsync over 28 bundled GLB heads and voice-mode subtitles.
- Case-owned voice identity with per-persona rate and pitch.
- Browser speech-to-text with continuous mode.

### Multi-agent care team

The learner addresses a team.

- Patient, nurse, consultant, family and debrief discussant personas.
- Page and call flows with server-anchored arrival timing.
- Separate language-model routing per persona.
- Knowledge scope controlled per agent and per case.

### A room for each task

The single room became a clinical workspace.

- Patient, Examination, Laboratory, Radiology and Consultant as core rooms; Bedside, 12-lead ECG, Pathology and PACS as plugin rooms.
- Room activity badges for ready results.
- Room-stamped learning events.
- Refresh-safe navigation state. <a href="rooms.html">Every room →</a>

### Reading instruments

Clinical media are read and measured.

- A DICOM reading room with multi-series studies, dual viewports, and window, level, gamma and transfer-function controls.
- A whole-slide pathology viewer with a magnification ladder, scale bar and measuring annotations.
- A 12-lead ECG workstation with calibrated paper, filters, calipers and a lead map.
- Display adjustments labelled as display only in all three.

### Investigations

Laboratory and imaging behave as clinical tasks.

- Standardized laboratory tests with reference ranges matched to the patient's sex.
- 74 radiology and diagnostic studies.
- Sex-specific reference ranges.
- A one-to-five-minute turnaround band, worklists, and viewed states.

### Structured examination

The exam surface is specific and teachable.

- 67 named regions on anterior, posterior and lateral maps.
- Inspection, palpation, percussion and auscultation, plus special tests.
- Site-specific auscultation audio.
- An examination log that the debrief receives.

### Live physiology and treatment

The monitor carries the case's temporal spine.

- Real-time ECG synthesis with rhythms and modifiers, and multi-parameter vitals.
- A treatment engine with 33 default treatments and onset, peak and duration.
- Alarm routing through one central notification dispatcher.
- Case snapshots frozen at session start.

### Debrief

The post-case phase has its own room and persona.

- A separate Socratic discussant with its own voice, avatar and model.
- The learner's encounter record supplied to the discussant since 2.9.97.
- Transcript, notes and case summary alongside the conversation.
- Structured feedback captured for cohort export.

### Bedside

Rohy 3 adds a bedside room.

- The patient in bed with the live monitor, a camera wheel and an examination wheel.
- One conversation shared with the Patient room.
- Findings that open the same chart and persist like the 2D room's.
- Shipped as a plugin through the new plugin capability surface.

## Courses, users, enrolment and assignment are core product areas.

The platform supports teaching administration: rosters, registration codes, assignment, bulk operations, course reports, lessons, surveys and controlled learner access.

### Courses and cohorts

Teachers manage classes.

- Teacher-owned courses and classes.
- Join and registration codes.
- Co-teachers and course settings.
- Per-course case assignment.

### Lessons and surveys

Cases sit inside authored teaching material.

- Rich lessons authored by educators.
- Surveys collected per course.
- A student classroom experience on the same platform.

### Roster and completion

Course reporting is built around enrolled people.

- Roster views and a completion grid.
- A live feed.
- Course export.

### Registration governance

Enrolment is controlled by policy.

- Open, closed, invite-only and administrator-approval modes.
- Email-domain rules and revocable invitation links and codes.
- Course auto-enrolment and an approval queue that stores only password hashes.
- Fresh installations default to closed registration.

### Enterprise user operations

User administration scales to larger deployments.

- Bulk operations and a bulk import workflow.
- Enrolment and assignment flows aligned across users, courses and cases.
- Target-rank ceilings so administrators manage only accounts below their own rank.

### Controlled student access

Students see the cases assigned to them.

- The default course and default case remain available.
- Assigned course cases are visible to enrolled students.
- Unassigned cases are blocked from direct API access and from session launch.

### Eight languages

Language is a property of the case.

- English, German, Spanish, Italian, Finnish, Swedish, French and Kazakh across the learner and instructor interface.
- Language-aware cases, voices and model directives.
- Immutable case languages and codes.

### Settings Control Center and onboarding

Administration starts from a command deck.

- A card-based settings landing page with Courses as a top-level area.
- Oyon and Logs grouped under Analytics.
- A first-run setup checklist for administrators and role-appropriate welcome flows for learners and teachers.

### Documentation and help

Operators and educators have a support surface.

- A VitePress documentation site.
- A role-filtered in-app Help &amp; Support drawer.
- Release notes and a diagnostics bundle.
- Trainee, educator, admin, operator, integrator and security guides.

## Rohy produces analysable multimodal learning traces.

The analytics layer connects user activity, course context, rooms, cases, vitals, Oyon signals, logs and learning sequences.

### Oyon capture and analytics

Browser-side affect and gaze capture is integrated into the simulation.

- MediaPipe and ONNX Runtime Web inference in the tab.
- Oyon 3.3.2 with eight-emotion classification, valence and arousal, gaze, head pose, action units, posture and rPPG heart rate.
- Aggregated ten-second windows and normalised gaze targets.
- Gaze maps by simulator room.

### Patient eye contact and affect routing

The avatar reacts to the learner.

- Patient and discussant track the learner's face position.
- The avatar glances at the monitor when an alarm fires.
- Optional, consent-bound affect routing tells the patient how the learner appears, restricted to local providers by default.

### Learning-event log

Simulation activity is encoded for analysis.

- Over 130 canonical verbs.
- Room-stamped and vitals-enriched events with affect columns.
- A session activity feed.
- A team-communications log per session.

### Course analytics

Teachers get course and student views.

- Course filters in analytics and logs.
- Student activity frequencies.
- Case and session drill-downs.

### Sequence and network analysis

The analytics stack supports research patterns directly.

- Transition-network analytics with clustering and a silhouette score.
- State distributions and temporal proportion plots per cluster.
- Timeline and hourly views.
- A shared, versioned TNA bundle.

### Data safety and visibility

Research data exposure is controlled.

- Frozen-at-write Oyon visibility flags.
- Tenant and ownership gates on sessions, orders, results and staff access.
- Centralised response redaction.
- Role-aware access checks and rate limits.

## The change by product generation.

The progression from the first public release to Rohy 3.1. Full entries are in the <a href="docs/changelog.html">changelog</a> and on the releases page.

### v1.0.0: Initial public release

*April 2026*

Virtual-patient chat, a basic monitor, a single-room workflow, session persistence, a case editor and multi-tenant authentication.

### v2.0.0: Simulation expansion

*14 May 2026*

Voice, avatars, the multi-agent care team, multi-room navigation, Oyon emotion capture, richer investigations, the real monitor, event logging, case snapshots, the landing site and the operator update tool.

Prompt stability, notification consolidation, tenant middleware, text-to-speech routing fixes, deployment fixes and the May 2026 security hardening.

### v2.1.x: Persona-level model routing

*14 May 2026*

Patient, discussant and agents route through their own configured language-model settings. The version badge, prompt hardening and default turnaround cleanup landed in this line.

### v2.3.x: Teacher cohorts and documentation

*16 May 2026 onward*

Teacher-owned classes, join codes, roster, completion grid, cohort analytics, per-course assignment and co-teachers.

The documentation site, in-app Help &amp; Support, a bug-fix pass, CI hardening and install fixes.

### v2.4.x – v2.5.x: Oyon v2 analytics, gaze, and enterprise courses

*May – July 2026*

Oyon v2 analytics, gaze capture, room-specific gaze maps, transition heatmaps, shared TNA graphs and normalised gaze targets. Capture persistence through session start and debrief.

Patient eye contact, the monitor and header redesign, the Settings Control Center, enterprise user and enrolment work, course analytics, roster and report improvements, and class-based case access.

### v2.7.0: The affect-aware patient

*12 July 2026*

When an administrator enables affect routing, the AI patient is told each turn how the learner currently appears from consent-gated Oyon capture and reacts in character. Off by default, restricted to local providers unless widened, and gated on capture consent.

### v2.8.0: Courses, lessons, surveys and six languages

*29 July 2026*

The first published release of the 2.6 and 2.7 development line. Courses, lessons and surveys; German, Spanish, Italian, Finnish and Swedish alongside English; Voice 2.0 with case-owned voice identity; first-run onboarding; registration governance; consent-bound affect routing.

Closed session and order authorisation gaps, enforced tenant and case binding, and target-rank ceilings for administrators. The published multi-arch Docker image is tagged from this release.

### v2.9.x: Oyon 3, reading instruments, and the encounter-aware debrief

*29 July – 1 September 2026*

Oyon upgraded to the immutable 3.3.2 release with sensing, typing, voice, interaction, discourse and analytics modules and a versioned TNA bundle. Atomic, checksummed model downloads with a fail-fast verifier.

The DICOM reading room, the whole-slide pathology viewer and the 12-lead ECG workstation shipped as plugins in this line, alongside the Pathology room. From 2.9.97 the debrief discussant receives the learner's encounter record.

### v3.0.0-beta.9: Bedside

*2 September 2026*

A 3D bedside room as the second room in the navigator, rendered from a sibling package as a plugin. The patient lies in bed with the live monitor, the camera wheel and the examination wheel; findings open the same chart and persist like the 2D room's; the chart and IV pole open Records and Treatments. The major bump marks the new sibling dependency and the plugin capability surface. Existing APIs and data shapes are unchanged.

### v3.0.0-beta.27 – beta.29: French and Kazakh

*6 September 2026*

French and Kazakh join the six existing interface languages, each with a full catalogue. Kazakh is written in Cyrillic and speaks through Piper voices.

### v3.0.0-beta.83 – beta.113: The phone, the knowledge setting, rooms per case

*17 – 23 September 2026*

The on-call specialist phone, one knowledge setting for every persona with the answer key as a separate switch, and rooms that an educator switches on or off for each case.

### v3.0.0-rc.1: The first release candidate

*24 September 2026*

The beta line as deployed to the production server, tagged as the first 3.0 release candidate.

### v3.0.0-rc.26 – rc.48: Case packages, course gates and load

*10 – 12 October 2026*

Case packages, course lessons that open after the case, case questionnaires, and a load test with 30 learners that served 96,390 requests with 0 errors.

### v3.0.0-rc.78 and rc.89: Two security audits

*24 – 26 October 2026*

Two read-only audits, the second by nine independent reviewers. Every code-level finding is fixed, each with a regression test.

### v3.1.0: Rohy 3.1

*1 November 2026*

The security and consent pass of rc.89 to rc.91, plus fixes for every open bug report that code can fix.

### v3.1.1 – v3.1.3: Hands-free voice

*2 November 2026*

Hands-free conversation as a learner preference and one voice engine for the patient chat, the phone, the debrief and the Bedside.

### v3.1.10 – v3.1.12: Cases that keep their diagnosis

*11 – 12 December 2026*

The built-in cases stop telling the patient its own diagnosis, and spoken greetings lose their stage directions.

### v3.1.20: Carm Research License v1.5

*18 December 2026*

The licence moves to the Carm Research License v1.5 with the Rohy Additional Permission: non-commercial hosting, cases, content and modules are free.

## One platform for clinical simulation.

The important shift is the integration. Cases, courses, users, assigned access, agents, rooms, vitals, voice, reading instruments, Oyon, logs, analytics, exports and documentation work as one platform surface.

The [overview](index.html), the [rooms](rooms.html) and the [releases](https://github.com/mohsaqr/rohySimulator/releases) are described separately.
