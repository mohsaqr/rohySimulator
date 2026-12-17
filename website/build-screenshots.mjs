#!/usr/bin/env node
// build-screenshots.mjs — website/screenshots.html, from the screenshots that
// website/screenshot-shots.mjs takes and the captions it records.
//
//   node website/screenshot-shots.mjs     # against a running dev server
//   node website/build-screenshots.mjs     # this file
//
// The page is a gallery in sections: every picture is the real application,
// driven the way a person drives it, and every caption is written here once
// per scene (in the shot script) and once per section (below). A scene the
// script recorded but whose PNG is missing fails the build, so the page never
// links a picture that is not there; a section with no pictures is dropped.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeHtml, shell, subnavHtml } from './build-docs.mjs';
import { LANGUAGES } from '../server/shared/languages.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ASSETS = join(HERE, 'assets', 'screenshots');
const OUT = join(HERE, 'screenshots.html');

const manifest = JSON.parse(readFileSync(join(ASSETS, 'shots.json'), 'utf8'));

// The interface languages come from the registry the application itself
// reads, so the page states the count the release ships.
const LANGUAGE_NAMES = Object.values(LANGUAGES).map((l) => l.name);
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const inWords = (n) => WORDS[n] ?? String(n);
const listOf = (names) => `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

// The release every picture shows in its header bar. The shot script records
// the date; the release is read off the pictures and written here.
const SHOT_RELEASE = '3.0.0-beta.17';
const PACKAGE_VERSION = JSON.parse(readFileSync(join(HERE, '..', 'package.json'), 'utf8')).version;
const CURRENT_LINE = PACKAGE_VERSION.split('.').slice(0, 2).join('.');

// Short labels for the "On this page" row; the headings themselves carry
// the longer, searchable wording.
const NAV_LABEL = {
    'signing-in': 'Signing in', patient: 'Patient room', simulator: 'Simulator controls',
    orders: 'Orders', exam: 'Examination', labs: 'Labs and radiology', pacs: 'PACS',
    ecg: '12-lead ECG', consultant: 'Debrief and course', authoring: 'Authoring',
    plugins: 'Plugin editors', settings: 'Settings', analytics: 'Analytics', oyon: 'Oyon',
    setup: 'Setup and ending',
};

// The page. Each section has an id, a heading, a paragraph on what the user
// does there and why it matters for teaching, and two or three scenes chosen
// from the manifest by name. Every scene carries a caption (what it shows and
// why) and alt text (what is on the screen, for a reader who cannot see it).
// The shot script records every scene it takes; this list decides which of
// them the page shows.
const PAGE = [
    ['signing-in', 'Signing in and the first visit',
        `A learner or an educator signs in with a username and password, or creates an account with an invitation code from a course. Rohy ${CURRENT_LINE} offers ${inWords(LANGUAGE_NAMES.length)} interface languages: ${listOf(LANGUAGE_NAMES)}. On the first visit a four-step guided tour points out the rooms, the monitor and the debrief, so a student reaches the first patient without a separate briefing from the teacher.`,
        [
            ['login', 'The sign-in page. The left panel summarises the platform: AI patients, the care team, laboratory and radiology, affect and gaze tracking, and process analytics. The language menu sits at the top right.',
                'Rohy sign-in page in English. A dark blue panel on the left reads "The patient changes while you\'re still thinking" above five feature lines. On the right, a "Welcome back" form with username, password, a Sign In button, a Create Account link and a "Register with an invitation code" button, and a language menu set to English.'],
            ['getting-started', 'The guided tour on the first sign-in. It opens with "Welcome to Rohy", can be skipped, and can be reopened later from Help & Support.',
                'The Patient room dimmed behind a dialog titled "Welcome to Rohy", step 1 of 4, explaining that the learner will run a virtual patient case, with Skip and Next buttons.'],
        ]],
    ['patient', 'The Patient room: history taking with an AI patient',
        'The Patient room is where every case begins. The learner takes a history from an AI virtual patient by typing or speaking, while the live monitor shows the ECG, the plethysmograph, the respiration trace and six vital signs. The patient answers through the configured language model from the case\'s own history and personality, in lay language. Interviewing, watching the monitor and deciding what to do next happen on one screen, which is how clinical reasoning works at a real bedside.',
        [
            ['patient-room', 'The Patient room at the start of a session with John Martinez, a 55-year-old man with acute chest pain. The monitor shows sinus tachycardia at 110 bpm, SpO2 94% and blood pressure 160/95.',
                'Rohy Patient room. Left: a 3D avatar of John Martinez, 55-year-old male, above an empty chat reading "Start a conversation with your patient". Right: a patient monitor with green lead II ECG, blue pleth and orange respiration waveforms; HR 110, SpO2 94%, NIBP 160/95, RESP 22, TEMP 37.2 °C and EtCO2 32. Treatments, Records and Memory buttons sit under the traces and a room navigator runs along the bottom.'],
            ['chat-turn', 'A typed history question and the patient\'s reply. Every message is logged for the debrief and for the learning analytics.',
                'The Patient room with a chat exchange: the learner asks "Hello, what brings you in today? When did the pain start?" and the patient replies "I think it started about an hour ago." The monitor still shows HR 110 and SpO2 94%.'],
            ['voice-mode', 'Voice mode. The learner holds the button or the space bar to speak, and the patient answers with the voice configured for the case.',
                'The Patient room in voice mode: a green "Click to talk to John Martinez" button with the hint "or press Space to talk" replaces the message box, and a "Voice on" toggle is lit above the conversation.'],
        ]],
    ['simulator', 'Simulator controls for the educator',
        'During a session the educator opens the simulator controls beside the monitor and changes the rhythm, the vital signs, the running scenario, the alarms and the release of results. Changes ramp over a chosen time, so the learner sees the patient deteriorate or recover gradually. A teacher can raise or lower the difficulty for one learner, or stage a crisis at the moment it teaches most.',
        [
            ['sim-rhythm', 'The Rhythm tab lists ten rhythms, from normal sinus rhythm to asystole and pulseless electrical activity, with PVC and wide QRS modifiers.',
                'The Simulator Controls panel open beside the monitor on its Rhythm tab: buttons for Normal Sinus Rhythm (selected), Sinus Tachycardia, Sinus Bradycardia, Atrial Fibrillation, Atrial Flutter, SVT, Ventricular Tachycardia, Ventricular Fibrillation, Asystole and PEA, an ECG pattern preset menu, and toggles for PVCs and Wide QRS.'],
            ['sim-scenarios', 'The Scenarios tab. The current scenario has timed steps at 0, 10 and 20 minutes. Alternative evolutions such as untreated MI progression can be started at any point.',
                'The Simulator Controls Scenarios tab showing the current scenario "Acute Chest Pain" with steps at 0:00 Initial presentation (active), 10:00 Worsening with PVCs and 20:00 Deterioration, a Build Custom Trend button, and alternative scenarios "Untreated MI Progression" and "Hypertensive Crisis".'],
        ]],
    ['orders', 'Ordering treatments',
        'Treatment orders open from the monitor in an order-entry drawer. Medications, IV fluids, oxygen and nursing orders come from the platform catalogue, and each entry carries its dose, its route and the physiological effects the engine applies after administration. Ordering and giving a drug are two steps, so the learner practises the full loop: decide, order, administer and then watch the vital signs respond.',
        [
            ['orders-treatments', 'The Treatments tab of the order drawer with the four order categories and the medication list.',
                'The Order Entry drawer open over the Patient room with Treatments, Records and Memory tabs; under Treatments, category tabs for Medications, IV Fluids, Oxygen and Nursing, a medication search box, entries for intravenous and oral acetaminophen with dose limits and routes, and an empty active-orders panel.'],
            ['orders-medications-search', 'A search for aspirin in the medication catalogue. The result shows the drug class, the indication and the route.',
                'The Order Entry drawer with "aspirin" typed in the search box and one result: Aspirin, COX-1 antiplatelet, chew for ACS, route oral.'],
        ]],
    ['exam', 'Physical examination and the 3D bedside',
        'The Examination room presents a body map with anterior and posterior views. For each region the learner chooses inspection, palpation, percussion or auscultation, and receives the finding the case author wrote, with heart and lung sounds where they apply. The Bedside room shows the same patient in a 3D ward with the live monitor, so examination happens in a setting closer to the ward. Every manoeuvre is logged, which shows a teacher how systematic each learner\'s examination was.',
        [
            ['examination-finding', 'Inspection of the chest. The finding is written to the examination log and to the patient record.',
                'The Physical Examination room: a body map with the chest highlighted, buttons for Inspection, Palpation, Percussion and Auscultation, the chest inspection finding describing a symmetrical chest wall and a respiratory rate of 14, and an examination log with one normal entry.'],
            ['bedside', 'The Bedside room. The learner moves around the bed, talks to the patient by voice and reads the monitor on the right.',
                'The 3D Bedside room: an empty hospital bed and IV pole in a rendered ward, a live monitor panel showing HR 108, SpO2 94, RR 21, NIBP 160/95 and temperature 37.2, the caption "I think it started about an hour ago", a camera selector, and a Tap to talk microphone button.'],
        ]],
    ['labs', 'Laboratory and radiology orders',
        'The Laboratory room lists 201 tests in groups. The learner ticks tests and orders them, and each result arrives after its own turnaround, laid out like a hospital report with reference ranges and flags. The Radiology room works the same way with 74 imaging and diagnostic studies. Because results take time, the learner decides what to do while waiting, and the analytics record which investigations were chosen and in what order. Educators can release a result immediately.',
        [
            ['laboratory-results', 'A potassium result opened as a laboratory report with the reference range and a normal flag. Four earlier orders are still pending in the worklist.',
                'The Laboratory Investigations room: a test catalogue of 201 tests on the left, a hospital-style report in the centre showing serum potassium 4.60 mEq/L against a reference range of 3.5 to 5 flagged Normal, and a worklist on the right with potassium ready and troponin I, hemoglobin, white cell count and platelet count pending.'],
            ['radiology-report', 'The chest X-ray report with clinical indication, technique, findings and impression, written by the case author.',
                'The Radiology and diagnostics room: a catalogue of 74 studies on the left, and a Radiology Report for a PA and lateral chest X-ray with clinical indication, technique, findings of clear lungs and a normal cardiac silhouette, and an impression of no acute cardiopulmonary disease.'],
        ]],
    ['pacs', 'PACS: reading DICOM images',
        'The PACS room appears in the navigator once imaging has been ordered. The study opens in a DICOM reading room with a series rail, window and level controls, transfer functions, measurement tools and a report pane. Learners read the actual images before they read the radiologist\'s text, which trains image interpretation alongside the rest of the case.',
        [
            ['pacs', 'The PA chest film of the ordered study, with window width and level, gamma and edge enhancement in the right panel.',
                'The PACS DICOM viewer showing a posteroanterior chest radiograph, a series rail with PA Chest and Lateral Chest, and a right-hand panel with window width 32767, level 16383, linear and sigmoid transfer functions, gamma, edge enhancement and a Findings report box.'],
            ['pacs-study', 'The lateral series of the same study with a sigmoid transfer function applied.',
                'The PACS viewer showing the lateral chest radiograph of the same study, with the Lateral Chest series selected and the sigmoid transfer function switched on.'],
        ]],
    ['ecg', 'The 12-lead ECG workstation',
        'The 12-lead ECG room appears when the case carries an ECG record. The tracing sits on calibrated paper with gain, sweep speed, filters and calipers. The learner works through a systematic read of rate, rhythm, axis, intervals and morphology, and every caliper measurement is kept with the session, so a teacher can see how the learner reached the interpretation.',
        [
            ['ecg-room', 'The admission ECG of the STEMI case on calibrated paper, with the systematic-read panel on the right.',
                'The 12-lead ECG workstation: twelve leads and a lead II rhythm strip on pink calibrated paper at 25 mm/s and 10 mm/mV, toolbar controls for lead map, lens, isolate, interval, amplitude and rate calipers, and a Systematic read panel with rate, rhythm, axis, PR, QRS and QT fields and a findings checklist.'],
            ['ecg-caliper', 'The Measure tab with an interval caliper placed on the rhythm strip.',
                'The 12-lead ECG workstation with an interval caliper spanning 724 ms on the lead II rhythm strip and the Measure tab listing one measurement of 724 ms.'],
        ]],
    ['consultant', 'Consultant debrief and course lessons',
        'The Consultant room holds the case debrief with a discussant persona, a senior clinician-educator who asks the learner to reason through the case after it ends. The Course room holds the lessons, readings and surveys attached to the learner\'s course, with progress kept per learner, so cases sit inside a structured curriculum.',
        [
            ['consultant', 'The Consultant room with the patient summary on the left and the discussant on the right, ready to start the debrief.',
                'The Case Debrief screen for Acute Chest Pain - STEMI: the patient John Martinez, 55, on the left with a View full case summary button, and the discussant avatar, a woman with blonde hair, on the right above a Start debrief button.'],
            ['course-lesson', 'A lesson in the Course room. The STEMI lesson is marked completed and ends with knowledge questions and a reflection survey.',
                'A course lesson titled "STEMI: Recognition & Management", marked Completed, with an overview of ST-elevation myocardial infarction, ECG criteria for ST elevation, coronary territories and immediate management, followed by a "Check your knowledge" heading.'],
        ]],
    ['authoring', 'Authoring a virtual patient case',
        'Educators build cases in a step-by-step case editor: demographics, avatar and voice, story, scenario, vitals, labs, radiology, examination findings, records, treatments, agents and plugins. The editor saves as the author works, and earlier versions can be restored. Authoring stays in the hands of the teacher, so a department can write cases for its own curriculum and language.',
        [
            ['case-editor', 'The Demographics step of the STEMI case, with the case steps in the rail above the form.',
                'The case editor for "Acute Chest Pain - STEMI" on the Demographics step: tabs for Demographics, Avatar & Voice, Story, Scenario, Vitals, Labs, Radiology & diagnostics, Exam, Records, Treatments, Agents and Plugins, and a form with patient name John Martinez, case language English (EN-0001), age 55 and gender Male.'],
            ['case-scenario', 'The Scenario step. A scenario from the repository gives the patient timed steps, and alternative evolutions can be added for the educator to trigger.',
                'The case editor Scenario step: a Browse Repository button, a quick-template menu, an Alternative evolutions section, and a timeline preview with 0:00 Initial presentation, 10:00 Worsening with PVCs and 20:00 Deterioration.'],
            ['case-treatments', 'The Treatments step. Each treatment can be marked expected, contraindicated or hidden for this case, and effect values come from the shared treatment library.',
                'The case editor Treatments step: filters for All, Medications, IV Fluids, Oxygen and Nursing, a search box, and a list of treatments beginning with albumin 20% 100 ml, albumin 5% 250 ml, D5W 500 ml and dextrose 10% 500 ml.'],
        ]],
    ['plugins', 'Plugin editors: ECG, pathology and imaging',
        'The Plugins step of the case editor opens the tools that add their own material to a case. The ECG studio, the pathology editor and the imaging editor each save into the case, so the ECG tracing, the slides and the images travel with it when the case is exported or shared.',
        [
            ['ecg-studio', 'The ECG case studio. The author picks a signal pattern, sets the patient and the learning purpose, and previews the learner\'s 12-lead ECG.',
                'The "Author a 12-lead ECG case" studio: case title "Admission 12-lead ECG", a learning purpose about a 55-year-old man with 45 minutes of crushing chest pain, a grid of signal patterns from normal sinus rhythm to complete heart block with "Anterior acute injury pattern" selected, and a publication readiness panel.'],
            ['pathology-editor', 'The pathology case editor. Slides come from the slide library, gross photographs can be added, and publish checks list what the case still needs.',
                'The pathology Case Studio: a Slides section with an Add slide button, a Gross pathology section with a photograph drop zone and a gross description field, and a Publish checks panel reporting that the case has nothing for a learner to look at yet.'],
            ['imaging-editor', 'The imaging case editor. The 74 studies of the radiology catalogue are shown with their normal imaging, and the author changes the ones that differ for this patient.',
                'The Imaging case editor: filter chips for All 74, Changed, With imaging 23 and No imaging yet 51, and a grid of study cards with radiograph thumbnails for chest, abdomen, cervical spine, lumbar spine, thoracic spine and pelvis.'],
        ]],
    ['settings', 'Settings and administration',
        'The settings surface is where administrators and educators run the platform: cases, scenarios, agents, avatars, voice, affect, users, courses, lessons, analytics, Oyon, logs, the body map, the lab database, medications, treatments, platform configuration, plugins and notifications. The AI provider, the text-to-speech engines and the case library are all configured here, with local and cloud options side by side.',
        [
            ['settings-cases', 'The Cases tab. Cases are grouped by course in several languages, and each one can be loaded, exported, duplicated, edited or hidden.',
                'Settings, Manage Cases: tiles for 9 total, 9 available and 0 hidden cases; under "Basic course" four cases in English, German, Spanish and Italian (Acute Chest Pain - STEMI, Akute Anaphylaxie nach Wespenstich, Cetoacidosis Diabetica, Ictus Ischemico Acuto), each with course, Hide, Set Default, Load, Edit, Duplicate and Delete controls.'],
            ['settings-voice', 'The Voice tab. Kokoro, Google Cloud TTS, OpenAI TTS and Piper are enabled here, and each voice plays on its own engine.',
                'Settings, Voice & Avatar: four voice provider cards, Kokoro-82M (free, local), Google Cloud TTS (paid API), OpenAI TTS (paid API) and Piper (free, local), each with an enabled checkbox and a status line.'],
            ['settings-platform-ai', 'The AI section of the Platform tab. The provider, base URL and model apply to every user, and the current wiring is shown below the form.',
                'Platform settings, AI/LLM tab: LLM Service switched on, provider LM Studio (Local), base URL http://localhost:1234/v1, a model field, a "Currently wired up" summary, and max output tokens and temperature fields.'],
        ]],
    ['analytics', 'Learning analytics: transition networks and clusters',
        'Every learning event feeds the analytics: each question, examination, order, treatment and room change, stamped with the time, the room and the vital signs. The same filters for course, case, learner, dates and room apply on each tab. Sequences of clinical states are read as a transition network, as a process map and as clusters of learners, so a teacher sees how a cohort reasoned through a case and which learners followed a different path.',
        [
            ['analytics-network', 'The Network tab. Ten clinical states form a transition network with edge weights, and the centrality panel ranks them by in-strength.',
                'Analytics, Network tab: filters for course, case, student, dates, source, mapping, room and grouping; tiles for 55 sequences, 9022 events, 10 states, density 51.0% and 51 edges; a circular TNA network of clinical states; and a centrality bar chart led by navigating at 2.423.'],
            ['analytics-process', 'The Process map with 8,967 transitions across 55 sessions, with a threshold slider and CSV and PNG export.',
                'Analytics, Process Map tab: a flow diagram from Start through investigating, regulating, monitoring, assessing, navigating and communicating, with node counts such as assessing 5238 and edge counts between them, plus Export CSV and Export PNG buttons and a threshold slider.'],
            ['analytics-clusters', 'The Clusters tab. Fifty-five sequences fall into three clusters with a silhouette score of 0.917, each with its own state profile and network.',
                'Analytics, Clusters tab: "3 clusters found, silhouette score 0.917 (cluster good)"; Cluster 1 with 1 session led by monitoring, Cluster 2 with 5 sessions led by assessing, Cluster 3 with 49 sessions led by navigating and regulating, each with a bar chart of states and a transition network.'],
        ]],
    ['oyon', 'Oyon: affect, attention and gaze',
        'Oyon estimates affect, attention and gaze from the camera on the learner\'s own device, with consent. Inference runs in the browser, and the browser sends aggregated ten-second windows to the server; camera frames stay on the device. The dashboard reads the windows by session, so researchers can relate emotion and attention to what the learner was doing in the case.',
        [
            ['oyon-dashboard', 'The Affect tab of the Oyon dashboard with the emotion co-occurrence map, the heat strip, the affect plane and the arousal and valence mix.',
                'The Oyon Dashboard Affect tab for session 483 with 446 windows: an 8-emotion co-occurrence map, an emotion heat strip over time with totals of 317 neutral, 70 anger, 22 disgust and 16 happy windows, an affect plane, and an arousal-valence mix.'],
            ['oyon-attention', 'The Attention & engagement tab with the measured signals over time, a descriptive state ribbon and the attention episodes.',
                'The Oyon Attention & engagement tab: a measured-signals chart, a descriptive state ribbon with 432 windows available (97%) and 14 away (3%), and attention-episode panels.'],
        ]],
    ['setup', 'Platform setup and ending a session',
        'The setup wizard walks an administrator through the AI engine, the default language, the default course, voices, emotion capture and access, and tests the AI connection before students can talk to patients. It can be finished later and reopened from the menu. A session ends on purpose: the learner confirms, the case stops, and the debrief opens in the Consultant room.',
        [
            ['setup-wizard', 'The AI engine step of the platform setup. The connection is tested before students can talk to patients.',
                'The Platform setup wizard on the AI engine step: a checklist of AI engine, default language, default course, voice, emotion capture and access, a warning that students cannot talk to patients until the connection works, provider LM Studio (Local), a base URL and model, and a "Save & test connection" button.'],
            ['end-confirm', 'The confirmation before a session ends. The timeline stops, orders and chat are locked, and the transcript stays available in the debrief room.',
                'A dialog titled "End this session?" over the dimmed Patient room, listing that the patient timeline stops, orders, exams and chat are locked, and the transcript remains reviewable in the debrief room, with Cancel and End & Debrief buttons.'],
            ['debrief', 'The debrief in progress. The discussant has joined, the learner can talk or type, and the transcript and notes are open from the header.',
                'The Case Debrief in voice mode: the patient card on the left, the discussant avatar in the centre with a purple Tap to talk microphone button and a Type option, and Notes and Transcript buttons in the header.'],
        ]],
];

const byName = new Map(manifest.shots.map((s) => [s.name, s]));
const incomplete = PAGE.flatMap(([id, label, intro, picks]) => [
    ...(intro && label && NAV_LABEL[id] ? [] : [`section ${id}`]),
    ...picks.filter(([, caption, alt]) => !caption || !alt).map(([name]) => `scene ${name}`),
]);
if (incomplete.length) {
    console.error(`screenshots: every section needs a heading, a paragraph and a nav label, and every scene a caption and alt text: ${incomplete.join(', ')}`);
    process.exit(1);
}
const missing = PAGE.flatMap(([, , , picks]) => picks.map(([name]) => name)).filter((name) => !byName.has(name));
if (missing.length) {
    console.error(`screenshots: the manifest has no scene named ${missing.join(', ')} — re-run website/screenshot-shots.mjs`);
    process.exit(1);
}
for (const shot of byName.values()) {
    const file = join(ASSETS, shot.file ?? `${shot.name}.png`);
    if (!existsSync(file) || statSync(file).size === 0) {
        console.error(`screenshots: ${shot.file ?? shot.name + '.png'} is missing — re-run website/screenshot-shots.mjs`);
        process.exit(1);
    }
}

const figure = ([name, caption, alt]) => {
    const s = byName.get(name);
    return `            <figure class="shot gallery-shot">
                <img src="assets/screenshots/${s.file ?? `${s.name}.png`}" alt="${escapeHtml(alt)}" loading="lazy" width="${manifest.viewport.width}" height="${manifest.viewport.height}">
                <figcaption>${escapeHtml(caption)}</figcaption>
            </figure>`;
};

const body = PAGE.map(([id, label, intro, picks]) => `        <section class="gallery-section" id="${id}">
            <h2>${escapeHtml(label)}</h2>
            <p>${escapeHtml(intro)}</p>
            <div class="gallery-grid">
${picks.map(figure).join('\n')}
            </div>
        </section>`).join('\n');

const sections = PAGE;
const count = PAGE.reduce((n, [, , , picks]) => n + picks.length, 0);
const taken = manifest.takenAt.slice(0, 10);
const description = `${count} screenshots of Rohy, the AI virtual patient simulator: history taking, `
    + 'the live monitor, examination, labs, PACS, 12-lead ECG, debrief, case authoring and learning analytics.';

const html = shell({
    depth: 0,
    path: 'screenshots.html',
    ogType: 'website',
    title: 'Screenshots of Rohy, the AI virtual patient simulator',
    description,
    ogImage: `assets/screenshots/${(manifest.shots.find((s) => s.name === 'patient-room') ?? {}).file ?? 'patient-room.png'}`,
    current: 'screenshots',
    eyebrow: 'Screenshots',
    headline: 'Rohy, <span class="accent">screen by screen.</span>',
    lead: `Rohy is an AI virtual patient simulator for medical and health-professions education. `
        + `These ${count} screenshots follow one simulated encounter with the seeded chest-pain case, from sign-in `
        + `to debrief, and then the tools educators and researchers use around it. They were taken on ${taken} `
        + `from a running copy of Rohy ${SHOT_RELEASE}. Click a picture to enlarge it.`,
    subnav: subnavHtml(sections.map(([id]) => ({ id, label: NAV_LABEL[id] }))),
    body,
    bodyClass: 'gallery',
}).replace('<script src="site.js"></script>', `<div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="Screenshot viewer" hidden>
    <button class="lightbox-close" id="lightbox-close" type="button" aria-label="Close screenshot viewer">×</button>
    <img id="lightbox-img" alt="">
    <div class="lightbox-hint">Click outside or press Esc to close</div>
</div>

<script src="site.js"></script>`);

writeFileSync(OUT, html, 'utf8');
console.log(`screenshots.html written: ${sections.length} sections, ${count} shots, ${html.length} bytes`);
