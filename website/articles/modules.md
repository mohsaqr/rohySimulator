---
out: modules.html
key: modules
title: "Rohy Modules: Scenarios, Patient Monitor, Laboratory, Imaging, ECG, Case Authoring and Courses"
description: "The modules of the Rohy virtual patient simulator: scenario timelines and clinical deterioration, the live patient monitor and treatment, laboratory, radiology and PACS, twelve-lead ECG, pathology, the case editor, courses and user management."
eyebrow: "Modules"
headline: "The modules of <span class="accent">the simulator.</span>"
lead: "Scenarios and clinical deterioration, the patient monitor and treatment, laboratory, radiology and PACS, electrocardiography, pathology, the case editor, courses and user management."
---

Rohy is composed of modules, each of which represents one part of clinical work or of its teaching. The clinical modules (the scenario engine, the patient monitor, treatment, laboratory, radiology, electrocardiography and pathology) constitute the simulated encounter. The educational modules (the case editor, courses and questionnaires, classes and user management) allow encounters to be authored, sequenced within a curriculum and delivered to cohorts of learners. The components on which these modules are built, namely speech, embodied avatars, gaze and affect sensing, and learning analytics, are described on the [components page](components.html).

## Scenarios and clinical deterioration

A scenario is the predefined course of a patient's condition over the duration of a case. It is the module through which time, deterioration and the consequences of management are introduced into the simulation, and it therefore determines whether a case trains the recognition of a diagnosis alone or the management of a patient whose condition changes.

A scenario is defined as a timeline of keyframes, each of which specifies the state of the patient at a given time: the target vital signs (heart rate, systolic and diastolic blood pressure, oxygen saturation, respiratory rate, temperature and end-tidal carbon dioxide), electrocardiographic conditions (ST-segment elevation, premature ventricular contractions, QRS widening, T-wave inversion and signal noise) and, where required, a change of cardiac rhythm. Between keyframes the vital signs are interpolated, so that the patient passes gradually from one clinical state to the next rather than in discrete steps. A sinus tachycardia may thus be made to progress over minutes to hypotension and hypoxia, or a stable rhythm to ventricular fibrillation at a defined point in the case.

Sixteen templates are provided as starting points: septic shock progression, STEMI progression to cardiogenic shock, hypertensive crisis, progressive respiratory failure, post-resuscitation recovery, anaphylactic shock, diabetic ketoacidosis, acute ischaemic stroke, pulmonary embolism, upper gastrointestinal bleeding, COPD exacerbation, severe hypoglycaemia, complete heart block, atrial fibrillation with rapid ventricular response, opioid overdose and acute decompensated heart failure. A template seeds the timeline, after which every keyframe can be edited, and scenarios written by educators can be shared for reuse within the institution.

The state of the patient at any moment is computed as the scenario timeline combined with the effects of the treatments given. Without appropriate management the patient follows the deterioration that has been authored; treatment modifies the trajectory, and its effect develops and decays over time. Values can also be set manually during a running case, and a manually set value is held against the timeline, which allows an instructor to introduce a complication or to stabilise a patient in response to the learner's performance.

Several alternative evolutions can be defined for the same patient. They never start automatically: the instructor selects one during the case, or switches to it while the case is running, which allows one case to diverge according to the learner's management or to the teaching objective. During a running case the scenario can also be moved to any keyframe, paused or reset, and any vital sign can be changed gradually over a chosen period, so that a deterioration is introduced at a pace that resembles clinical reality.

The labels of keyframes are visible to learners, and neutral labels (a time or an observable event) are recommended so that the course of the illness is inferred rather than announced.

<figure class="shot"><img src="assets/screenshots/sim-scenarios.webp" alt="Rohy simulator controls with the scenario of an acute chest pain case: keyframes at 0, 10 and 20 minutes labelled initial presentation, worsening with premature ventricular contractions, and deterioration, beside the live monitor" loading="lazy"><figcaption><strong>A scenario during a running case.</strong> The keyframes of an acute chest pain scenario (initial presentation, worsening with premature ventricular contractions, deterioration) are shown beside the live monitor, from which the instructor can move, pause or reset the course of the case or select another scenario.</figcaption></figure>

<figure class="shot"><img src="assets/screenshots/case-scenario.webp" alt="Rohy case editor, Scenario step, with the scenario repository, quick templates, alternative evolutions and the timeline preview" loading="lazy"><figcaption><strong>Authoring a scenario.</strong> In the case editor a scenario is chosen from the repository or a template, alternative evolutions are added, and the resulting timeline is previewed.</figcaption></figure>

## The live patient monitor and treatment

The monitor provides the continuous observation of the patient that is available at the bedside: heart rate with an electrocardiographic trace, blood pressure, oxygen saturation, respiratory rate, temperature and end-tidal carbon dioxide. The displayed rhythm, including sinus rhythm, atrial fibrillation, ventricular rhythms and asystole, is generated from the current rate and the rhythm set by the scenario. When a value crosses its limit an alarm is raised and remains active for as long as the value is abnormal. Alarms can be acknowledged or silenced, but silencing does not change the patient's condition. The times at which alarms are raised and acknowledged are recorded, which allows the recognition of, and response to, deterioration to be reviewed after the case.

Treatments are ordered from a catalogue of 185 medications, available in 204 combinations of drug and route, together with 16 intravenous fluids, 13 forms of oxygen therapy and 31 nursing interventions. Each treatment is ordered with a dose, a route and a frequency, and is then administered and, where appropriate, stopped. Orders are checked against the patient: possible contraindications are reported with their reason, and high-alert medications are flagged for verification of dose and route, while the decision to proceed is left to the learner. The contribution of each active treatment to the vital signs is displayed beside the monitor, which allows the effect of a single drug to be distinguished from that of the others and from the underlying course of the scenario.

## Laboratory

The laboratory module reproduces the ordering and reporting of laboratory investigations. A catalogue of 201 tests in 33 groups is provided, ranging from haematology, biochemistry, blood gases and cardiac markers to endocrine, toxicology, drug levels, cerebrospinal fluid and other body fluids, with reference ranges specific to sex where these differ. The results of each case are set by its author, and tests for which no result has been authored return values within the reference range.

<figure class="shot"><img src="assets/laboratory.jpg" alt="Rohy laboratory module with test catalogue, report and worklist" loading="lazy"><figcaption><strong>The laboratory.</strong> Investigations are selected from the catalogue, and results are returned as reports after the turnaround time of each test.</figcaption></figure>

Each test is assigned a turnaround time, so that results become available while the case continues and must be awaited, sought and acted upon as in clinical practice. Orders are tracked as pending, ready and viewed, and the opening of a result is recorded. The selection of investigations, their timing and whether the results were read are therefore part of the session record. Immediate results can be enabled for a case when the time dimension is not the object of teaching.

## Radiology and the PACS workstation

Imaging is ordered in the radiology module and read in a separate picture archiving and communication system (PACS) workstation, which reproduces the division between the ordering of a study and the reading of its images in hospital practice. Images are released after the turnaround of the study.

<figure class="shot"><img src="assets/radiology-pacs.jpg" alt="Rohy PACS workstation with a DICOM study" loading="lazy"><figcaption><strong>The PACS workstation.</strong> A DICOM study is displayed for reading, with series navigation, windowing and measurement.</figcaption></figure>

Studies in the DICOM format are presented with their series, in layouts of one to four panes. Stacks of images can be scrolled or played as cine loops, and the proportion of slices reviewed is recorded. Window width and level can be adjusted directly or selected from presets: on computed tomography these are defined in Hounsfield units for lung, mediastinum, abdomen, liver, bone, brain, stroke, subdural and angiographic windows, and on modalities without an absolute scale they are defined relative to the stored window. Distances are measured in millimetres when the pixel spacing is declared, and circular regions return the mean and standard deviation of the values within them. Display adjustments do not alter the stored values, so measurements always refer to the acquired data. A report is written as findings and impression, and the numbers of series opened, images reviewed and measurements taken are attached to it as a record of the reading. The expected findings of the case are withheld by the server and are not available to the learner.

## Twelve-lead electrocardiography

The electrocardiography module is a reading workstation for a fixed twelve-lead recording, distinct from the live rhythm on the monitor. The recording is displayed on calibrated paper in the conventional layout of three rows of four leads with a rhythm strip, each row preceded by a calibration pulse of 1 mV. Gain (5, 10 or 20 mm/mV) and paper speed (12.5, 25 or 50 mm/s) can be changed, and the signal can be viewed unfiltered, in the diagnostic band of 0.05 to 150 Hz, in the monitoring band of 0.5 to 40 Hz, or with a mains notch filter. The effect of monitoring filters on the ST segment and on R-wave amplitude can therefore be demonstrated on the same recording.

<figure class="shot"><img src="assets/ecg-workstation.jpg" alt="Rohy twelve-lead ECG workstation with calibrated paper and calipers" loading="lazy"><figcaption><strong>The ECG workstation.</strong> The recording is read on calibrated paper, measured with calipers and interpreted in a structured sequence.</figcaption></figure>

A lead map relates each lead to the position of its electrode and to the myocardial territory it represents (lateral, inferior, septal, anterior), which supports the reasoning on contiguous leads. Calipers measure intervals, amplitudes and rate; each measurement is kept with the lead, gain, speed and filter under which it was taken, and named intervals are compared with conventional adult ranges. When both a QT interval and an RR interval have been measured, the corrected QT is calculated by the Bazett and Fridericia formulae. The interpretation is recorded in a systematic sequence of rate, rhythm, axis, intervals and morphology, followed by a free-text statement. No score is displayed and the expected findings are withheld, so that the reading is carried into the debriefing for discussion.

## Pathology

The pathology module presents whole-slide microscopy and photographs of gross specimens, with magnification, calibrated measurement, annotation and bookmarked fields of view, and a report. A library of de-identified cardiac pathology slides and imaging studies is available for installation.

<figure class="shot"><img src="assets/pathology-slide.jpg" alt="Rohy whole-slide pathology viewer" loading="lazy"><figcaption><strong>Digital pathology.</strong> A whole-slide image examined at increasing magnification.</figcaption></figure>

## The case editor

Cases are authored in a structured editor of fourteen steps: demographics and case language; avatar and voice; the patient's story and the instructions from which the patient is simulated; the scenario; starting vital signs; laboratory results; imaging and other diagnostics; examination findings by system; the clinical record; the treatments available and their effects; the clinical roles attached to the case; material for the ECG, PACS and pathology modules; the rooms available to learners; and the course materials and questionnaires attached to the case. Inconsistencies, such as starting vital signs that differ from the first keyframe of the scenario, are flagged.

<figure class="shot"><img src="assets/admin-cases.jpg" alt="Rohy case management listing cases in English, German, Spanish and Italian" loading="lazy"><figcaption><strong>Case management.</strong> Cases in several languages, each identified by a short code and grouped by course.</figcaption></figure>

The language of a case is fixed when the case is created and determines the language in which the patient and the other roles speak and in which speech is recognised, independently of the learner's interface language. The rooms of a case can be selected, so that a case may be restricted, for example, to the history and a set of pathology slides; a room that is switched off is locked by the server as well as hidden. A case is frozen when a session starts, so that later edits do not affect sessions in progress. Cases are exported and imported as packages that carry their questionnaires and course materials, which allows case libraries to be exchanged between institutions.

## Courses and questionnaires

Courses organise cases and lessons for cohorts of learners. A lesson can be locked behind a case and released only when conditions set by the educator are met: a minimum time after the learner first started the case, the opening of every pathology slide of the case, or both. The conditions are measured by the server, and the content of a locked lesson, including its title and attached files, is not sent to the learner, because a title alone may disclose the diagnosis. This allows the case to precede instruction, so that the materials are encountered after the learner has reasoned about the patient.

Questionnaires with single-choice, multiple-choice and free-text questions can be attached to a case and answered once during the case, once after the materials are released, or twice as a pre-test and post-test with identical questions. Graded questionnaires are scored on the server; after a pre-test neither the score nor the correct answers are shown, so that the post-test is not compromised, and after the post-test both scores and the feedback are shown. Responses are exported with one row per answer, together with a copy of the questions as they were asked, which allows learning gains to be analysed directly.

## Classes and user management

Classes group learners under one or more teachers and define the scope of reports and analytics. Learners are enrolled individually, in bulk or through a registration code, which can be replaced or disabled at any time. Access is governed by five roles of increasing rank: guest, student, reviewer (who may view sessions and analytics without authoring), teacher and administrator. A role can be granted only up to the rank of the person granting it. Accounts can be created individually or imported from a spreadsheet, sessions can be ended remotely, and a learner's personal data can be erased on request while the integrity of the records is preserved. Administrative actions are written to a tamper-evident audit log, and several institutions can be served from one installation with their data kept separate.
