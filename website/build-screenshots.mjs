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
import { escapeHtml, shell } from './site-shell.mjs';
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

// The page. Each section has an id, a heading, a paragraph on what the user
// does there and why it matters for teaching, and two or three scenes chosen
// from the manifest by name. Every scene carries a caption (what it shows and
// why) and alt text (what is on the screen, for a reader who cannot see it).
// The shot script records every scene it takes; this list decides which of
// them the page shows.
const PAGE = [
    ['signing-in', 'Signing in and the first visit',
        `A username and password are required for access. Registration may be linked to a course through an enrolment code. The interface is available in ${inWords(LANGUAGE_NAMES.length)} languages (${listOf(LANGUAGE_NAMES)}).`,
        [
            ['login', 'The sign-in page. The left panel summarises the simulator: virtual patients, clinical roles, laboratory and radiology, sensing and process analytics. The language menu is at the top right.',
                'Rohy sign-in page in English. A dark blue panel on the left reads "The patient changes while you\'re still thinking" above five feature lines. On the right, a "Welcome back" form with username, password, a Sign In button, a Create Account link and a "Register with an invitation code" button, and a language menu set to English.'],
            ['getting-started', 'The guided tour on the first sign-in. It opens with "Welcome to Rohy", can be skipped, and can be reopened later from Help & Support.',
                'The Patient room dimmed behind a dialog titled "Welcome to Rohy", step 1 of 4, explaining that the learner will run a virtual patient case, with Skip and Next buttons.'],
        ]],
    ['patient', 'History taking in the patient room',
        `The history is taken by text or speech while the vital signs are monitored. Responses are generated from the case history and expressed in lay language.`,
        [
            ['patient-room', 'The Patient room at the start of a session with John Martinez, a 55-year-old man with acute chest pain. The monitor shows sinus tachycardia at 110 bpm, SpO2 94% and blood pressure 160/95.',
                'Rohy Patient room. Left: a 3D avatar of John Martinez, 55-year-old male, above an empty chat reading "Start a conversation with your patient". Right: a patient monitor with green lead II ECG, blue pleth and orange respiration waveforms; HR 110, SpO2 94%, NIBP 160/95, RESP 22, TEMP 37.2 °C and EtCO2 32. Treatments, Records and Memory buttons sit under the traces and a room navigator runs along the bottom.'],
            ['chat-turn', 'A typed history question and the patient\'s reply. Every message is logged for the debrief and for the learning analytics.',
                'The Patient room with a chat exchange: the learner asks "Hello, what brings you in today? When did the pain start?" and the patient replies "I think it started about an hour ago." The monitor still shows HR 110 and SpO2 94%.'],
            ['voice-mode', 'Voice mode. The learner holds the button or the space bar to speak, and the patient answers with the voice configured for the case.',
                'The Patient room in voice mode: a green "Click to talk to John Martinez" button with the hint "or press Space to talk" replaces the message box, and a "Voice on" toggle is lit above the conversation.'],
        ]],
    ['simulator', 'Scenarios and deterioration',
        `A scenario specifies how the patient's condition changes over time. During a session the instructor can adjust the rate of change, pause the scenario or move to a specified clinical state.`,
        [
            ['sim-rhythm', 'Ten cardiac rhythms can be selected. Premature ventricular contractions and widening of the QRS complex can be specified separately.',
                'The Simulator Controls panel open beside the monitor on its Rhythm tab: buttons for Normal Sinus Rhythm (selected), Sinus Tachycardia, Sinus Bradycardia, Atrial Fibrillation, Atrial Flutter, SVT, Ventricular Tachycardia, Ventricular Fibrillation, Asystole and PEA, an ECG pattern preset menu, and toggles for PVCs and Wide QRS.'],
            ['sim-scenarios', 'The scenario has steps at 0, 10 and 20 minutes. An alternative course of myocardial infarction without treatment can be selected during the session.',
                'The Simulator Controls Scenarios tab showing the current scenario "Acute Chest Pain" with steps at 0:00 Initial presentation (active), 10:00 Worsening with PVCs and 20:00 Deterioration, a Build Custom Trend button, and alternative scenarios "Untreated MI Progression" and "Hypertensive Crisis".'],
        ]],
    ['orders', 'Ordering and administering treatment',
        `The catalogue includes more than 5,000 FDA-approved drugs, intravenous fluids, oxygen therapy and nursing interventions. Ordering and administration are recorded separately so that the time between a decision and its implementation can be examined.`,
        [
            ['orders-treatments', 'The Treatments tab of the order drawer with the four order categories and the medication list.',
                'The Order Entry drawer open over the Patient room with Treatments, Records and Memory tabs; under Treatments, category tabs for Medications, IV Fluids, Oxygen and Nursing, a medication search box, entries for intravenous and oral acetaminophen with dose limits and routes, and an empty active-orders panel.'],
            ['orders-medications-search', 'A search for aspirin in the medication catalogue. The result shows the drug class, the indication and the route.',
                'The Order Entry drawer with "aspirin" typed in the search box and one result: Aspirin, COX-1 antiplatelet, chew for ACS, route oral.'],
        ]],
    ['exam', 'Physical examination and the bedside',
        `A region of the body and an examination technique are selected to elicit a finding. For auscultation, heart and lung sounds are provided. The examination can also be conducted at the three-dimensional bedside.`,
        [
            ['examination-finding', 'Inspection of the chest. The finding is written to the examination log and to the patient record.',
                'The Physical Examination room: a body map with the chest highlighted, buttons for Inspection, Palpation, Percussion and Auscultation, the chest inspection finding describing a symmetrical chest wall and a respiratory rate of 14, and an examination log with one normal entry.'],
            ['bedside', 'The Bedside room. The learner moves around the bed, talks to the patient by voice and reads the monitor on the right.',
                'The 3D Bedside room: an empty hospital bed and IV pole in a rendered ward, a live monitor panel showing HR 108, SpO2 94, RR 21, NIBP 160/95 and temperature 37.2, the caption "I think it started about an hour ago", a camera selector, and a Tap to talk microphone button.'],
        ]],
    ['labs', 'Laboratory and radiology',
        `Laboratory tests are standardized, with reference ranges matched to the patient's sex. The imaging catalogue contains 74 studies. Each result is released after a specified interval. This allows decisions made while results were pending to be reviewed.`,
        [
            ['laboratory-results', 'A potassium result opened as a laboratory report with the reference range and a normal flag. Four earlier orders are still pending in the worklist.',
                'The Laboratory Investigations room: the test catalogue on the left, a hospital-style report in the centre showing serum potassium 4.60 mEq/L against a reference range of 3.5 to 5 flagged Normal, and a worklist on the right with potassium ready and troponin I, hemoglobin, white cell count and platelet count pending.'],
            ['radiology-report', 'The chest X-ray report with clinical indication, technique, findings and impression, written by the case author.',
                'The Radiology and diagnostics room: a catalogue of 74 studies on the left, and a Radiology Report for a PA and lateral chest X-ray with clinical indication, technique, findings of clear lungs and a normal cardiac silhouette, and an impression of no acute cardiopulmonary disease.'],
        ]],
    ['pacs', 'Interpretation of radiological images',
        `Images can be interpreted before the radiology report is opened. Studies are organised into series in a picture archiving and communication system (PACS). Measurements and the learner's report are retained with the case.`,
        [
            ['pacs', 'The posteroanterior chest radiograph of the ordered study, with window width and level, gamma and edge enhancement in the right panel.',
                'The PACS DICOM viewer showing a posteroanterior chest radiograph, a series rail with PA Chest and Lateral Chest, and a right-hand panel with window width 32767, level 16383, linear and sigmoid transfer functions, gamma, edge enhancement and a Findings report box.'],
            ['pacs-study', 'The lateral series of the same study with a sigmoid transfer function applied.',
                'The PACS viewer showing the lateral chest radiograph of the same study, with the Lateral Chest series selected and the sigmoid transfer function switched on.'],
        ]],
    ['ecg', 'The twelve-lead ECG workstation',
        `A twelve-lead electrocardiogram (ECG) is displayed on calibrated paper. Rate, rhythm, axis, intervals and waveform morphology are assessed in sequence. Measurements are retained for review.`,
        [
            ['ecg-room', 'The admission ECG in a case of ST-elevation myocardial infarction (STEMI) on calibrated paper, with the systematic-read panel on the right.',
                'The 12-lead ECG workstation: twelve leads and a lead II rhythm strip on pink calibrated paper at 25 mm/s and 10 mm/mV, toolbar controls for lead map, lens, isolate, interval, amplitude and rate calipers, and a Systematic read panel with rate, rhythm, axis, PR, QRS and QT fields and a findings checklist.'],
            ['ecg-caliper', 'The Measure tab with an interval caliper placed on the rhythm strip.',
                'The 12-lead ECG workstation with an interval caliper spanning 724 ms on the lead II rhythm strip and the Measure tab listing one measurement of 724 ms.'],
        ]],
    ['consultant', 'Reflection after the case and course lessons',
        `The discussion after the case is called debriefing. It is guided by a discussant with access to the session record. Lessons and questionnaires can be released after the first attempt at the case.`,
        [
            ['consultant', 'The Consultant room with the patient summary on the left and the discussant on the right, ready to start the debrief.',
                'The Case Debrief screen for Acute Chest Pain - STEMI: the patient John Martinez, 55, on the left with a View full case summary button, and the discussant avatar, a woman with blonde hair, on the right above a Start debrief button.'],
            ['course-lesson', 'A lesson in the Course room. The STEMI lesson is marked completed and ends with knowledge questions and a reflection survey.',
                'A course lesson titled "STEMI: Recognition & Management", marked Completed, with an overview of ST-elevation myocardial infarction, ECG criteria for ST elevation, coronary territories and immediate management, followed by a "Check your knowledge" heading.'],
        ]],
    ['authoring', 'Authoring a virtual patient case',
        `The patient's history, examination findings, investigations, treatments and clinical roles are specified by the educator. Drafts are saved as the case is written. Earlier versions can be restored.`,
        [
            ['case-editor', 'The Demographics step of the STEMI case, with the case steps in the rail above the form.',
                'The case editor for "Acute Chest Pain - STEMI" on the Demographics step: tabs for Demographics, Avatar & Voice, Story, Scenario, Vitals, Labs, Radiology & diagnostics, Exam, Records, Treatments, Agents and Plugins, and a form with patient name John Martinez, case language English (EN-0001), age 55 and gender Male.'],
            ['case-scenario', 'The Scenario step. A scenario from the repository gives the patient timed steps, and alternative evolutions can be added for the educator to trigger.',
                'The case editor Scenario step: a Browse Repository button, a quick-template menu, an Alternative evolutions section, and a timeline preview with 0:00 Initial presentation, 10:00 Worsening with PVCs and 20:00 Deterioration.'],
            ['case-treatments', 'The Treatments step. Each treatment can be marked expected, contraindicated or hidden for this case, and effect values come from the shared treatment library.',
                'The case editor Treatments step: filters for All, Medications, IV Fluids, Oxygen and Nursing, a search box, and a list of treatments beginning with albumin 20% 100 ml, albumin 5% 250 ml, D5W 500 ml and dextrose 10% 500 ml.'],
        ]],
    ['plugins', 'Preparation of tracings, slides and images',
        `Tracings, slides and radiological images are prepared in separate editors. The material is saved with the case and included when it is exported.`,
        [
            ['ecg-studio', 'The ECG case studio. A signal pattern is selected and the patient and learning objective are specified before the tracing is previewed.',
                'The "Author a 12-lead ECG case" studio: case title "Admission 12-lead ECG", a learning purpose about a 55-year-old man with 45 minutes of crushing chest pain, a grid of signal patterns from normal sinus rhythm to complete heart block with "Anterior acute injury pattern" selected, and a publication readiness panel.'],
            ['pathology-editor', 'The pathology case editor. Slides come from the slide library, gross photographs can be added, and publish checks list what the case still needs.',
                'The pathology Case Studio: a Slides section with an Add slide button, a Gross pathology section with a photograph drop zone and a gross description field, and a Publish checks panel reporting that the case has nothing for a learner to look at yet.'],
            ['imaging-editor', 'The imaging case editor. The 74 studies of the radiology catalogue are shown with their normal imaging, and the author changes the ones that differ for this patient.',
                'The Imaging case editor: filter chips for All 74, Changed, With imaging 23 and No imaging yet 51, and a grid of study cards with radiograph thumbnails for chest, abdomen, cervical spine, lumbar spine, thoracic spine and pelvis.'],
        ]],
    ['settings', 'Settings and administration',
        `Cases, courses, clinical catalogues and accounts are managed through the settings area. Language models and voices can be provided locally or through hosted services.`,
        [
            ['settings-cases', 'The Cases tab. Cases are grouped by course in several languages, and each one can be loaded, exported, duplicated, edited or hidden.',
                'Settings, Manage Cases: tiles for 9 total, 9 available and 0 hidden cases; under "Basic course" four cases in English, German, Spanish and Italian (Acute Chest Pain - STEMI, Akute Anaphylaxie nach Wespenstich, Cetoacidosis Diabetica, Ictus Ischemico Acuto), each with course, Hide, Set Default, Load, Edit, Duplicate and Delete controls.'],
            ['settings-voice', 'The Voice tab. Kokoro, Google Cloud TTS, OpenAI TTS and Piper are enabled here, and each voice plays on its own engine.',
                'Settings, Voice & Avatar: four voice provider cards, Kokoro-82M (free, local), Google Cloud TTS (paid API), OpenAI TTS (paid API) and Piper (free, local), each with an enabled checkbox and a status line.'],
            ['settings-platform-ai', 'The AI section of the Platform tab. The provider, base URL and model apply to every user, and the active configuration is shown below the form.',
                'Platform settings, AI/LLM tab: LLM Service switched on, provider LM Studio (Local), base URL http://localhost:1234/v1, a model field, a "Currently wired up" summary, and max output tokens and temperature fields.'],
        ]],
    ['analytics', 'Transition networks and clusters',
        `A transition is a change from one recorded activity to another. The frequency and sequence of transitions can be examined for an individual session or compared across learners, cases and courses.`,
        [
            ['analytics-network', 'The Network tab. Ten clinical states form a transition network with edge weights, and the centrality panel ranks them by in-strength.',
                'Analytics, Network tab: filters for course, case, student, dates, source, mapping, room and grouping; tiles for 55 sequences, 9022 events, 10 states, density 51.0% and 51 edges; a circular TNA network of clinical states; and a centrality bar chart led by navigating at 2.423.'],
            ['analytics-process', 'The Process map with 8,967 transitions across 55 sessions, with a threshold slider and CSV and PNG export.',
                'Analytics, Process Map tab: a flow diagram from Start through investigating, regulating, monitoring, assessing, navigating and communicating, with node counts such as assessing 5238 and edge counts between them, plus Export CSV and Export PNG buttons and a threshold slider.'],
            ['analytics-clusters', 'The Clusters tab. Fifty-five sequences fall into three clusters with a silhouette score of 0.917, each with its own state profile and network.',
                'Analytics, Clusters tab: "3 clusters found, silhouette score 0.917 (cluster good)"; Cluster 1 with 1 session led by monitoring, Cluster 2 with 5 sessions led by assessing, Cluster 3 with 49 sessions led by navigating and regulating, each with a bar chart of states and a transition network.'],
        ]],
    ['oyon', 'Gaze and affect sensing, with consent',
        `Capture requires explicit consent and is started by the learner. Images are processed in the browser. Only aggregate observations over ten-second windows are sent to the server. Capture can be stopped, consent withdrawn and the data deleted at any time. Research use requires ethical approval and the permission of participants.`,
        [
            ['oyon-dashboard', 'The Affect tab of the Oyon dashboard with the emotion co-occurrence map, the heat strip, the affect plane and the arousal and valence mix.',
                'The Oyon Dashboard Affect tab for session 483 with 446 windows: an 8-emotion co-occurrence map, an emotion heat strip over time with totals of 317 neutral, 70 anger, 22 disgust and 16 happy windows, an affect plane, and an arousal-valence mix.'],
            ['oyon-attention', 'The Attention & engagement tab with the measured signals over time, a descriptive state ribbon and the attention episodes.',
                'The Oyon Attention & engagement tab: a measured-signals chart, a descriptive state ribbon with 432 windows available (97%) and 14 away (3%), and attention-episode panels.'],
        ]],
    ['setup', 'Platform setup and the end of a session',
        `During setup the connection to the language model is tested before interviews are enabled. At the end of a case, confirmation is required before the scenario is stopped and the session record is made available for reflection.`,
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
    ...(intro && label && id ? [] : [`section ${id}`]),
    ...picks.filter(([, caption, alt]) => !caption || !alt).map(([name]) => `scene ${name}`),
]);
if (incomplete.length) {
    console.error(`screenshots: every section needs a heading, a paragraph and an id, and every scene a caption and alt text: ${incomplete.join(', ')}`);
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
    return `            <figure class="shot">
                <img src="assets/screenshots/${s.file ?? `${s.name}.png`}" alt="${escapeHtml(alt)}" loading="lazy" width="${manifest.viewport.width}" height="${manifest.viewport.height}">
                <figcaption>${escapeHtml(caption)}</figcaption>
            </figure>`;
};

const body = PAGE.map(([id, label, intro, picks]) => `<h2 id="${id}">${escapeHtml(label)}</h2>
<p>${escapeHtml(intro)}</p>
${picks.map(figure).join('\n')}`).join('\n');

const count = PAGE.reduce((n, [, , , picks]) => n + picks.length, 0);
const taken = manifest.takenAt.slice(0, 10);
const description = `${count} screenshots of Rohy, the virtual patient simulator: history taking, `
    + 'the patient monitor and scenarios, examination, laboratory, PACS, 12-lead ECG, reflection, case authoring and learning analytics.';

const html = shell({
    path: 'screenshots.html',
    ogType: 'website',
    title: 'Screenshots of Rohy',
    description,
    ogImage: `assets/screenshots/${(manifest.shots.find((s) => s.name === 'patient-room') ?? {}).file ?? 'patient-room.png'}`,
    ogImageAlt: 'The patient room with a conversation and vital signs during a case of acute chest pain.',
    current: 'screenshots',
    headline: 'Screenshots of Rohy',
    lead: 'The assessment of a patient with acute chest pain is illustrated alongside the preparation of the case and the analysis of learner activity.',
    body: `<p>These ${count} screenshots were recorded on ${taken} in Rohy ${SHOT_RELEASE}. Details of the current interface may differ.</p>\n<p>The <a href="#patient">patient encounter</a> is followed by examples of <a href="#authoring">case preparation</a> and <a href="#analytics">learning analytics</a>.</p>\n${body}`,
});

writeFileSync(OUT, html, 'utf8');
console.log(`screenshots.html written: ${PAGE.length} sections, ${count} shots, ${html.length} bytes`);
