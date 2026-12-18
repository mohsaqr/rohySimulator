---
out: rooms.html
key: rooms
title: "Clinical simulation rooms: patient, exam, labs, ECG, PACS · Rohy"
description: "The rooms of the Rohy virtual patient simulator: Patient, 3D Bedside, Examination, Laboratory, Radiology, 12-lead ECG, Pathology, PACS and the Consultant debrief."
eyebrow: "The clinical workspace"
headline: "Each part of clinical work is represented by its own room."
lead: "The simulated encounter is organised into rooms for the patient, the examination, the laboratory, radiology and the consultant, with additional rooms for the bedside, electrocardiography, pathology and PACS when a case requires them. The rooms of each case are chosen by its author. The case continues while the learner moves between rooms: results become available during the history, treatments take effect in the background and the patient's condition evolves. Clinical work requires attention to be distributed across several sources of information, and the room in which each action is taken is recorded, so that this distribution can be examined after the case."
image: assets/screenshots/patient-room.webp
---

## Patient room

**History taking beside the monitor.** Every case begins in the patient room. The patient, simulated by a language model, is interviewed by text or by speech and is represented by an animated head that speaks the replies. Responses are given in lay language and from the patient's own history, and information is disclosed only in response to the questions asked, so that history taking is practised as a communicative skill.

The monitor beside the conversation displays the vital signs and waveforms continuously, which allows changes in the patient's condition to be observed while the history is taken. Alarms are raised when a value crosses its limit and remain active until the underlying problem is treated. Treatments are ordered and then administered from this room, and the patient's records are available for review. Nurses, relatives and consultants can join the same conversation. The case is concluded by a separate action that stops the scenario and opens the reflection on the case.

<figure class="shot"><img src="assets/screenshots/patient-room.webp" alt="The Patient room in Rohy 3.0.0-beta.17. Left: the 3D avatar of John Martinez, 55, male, above an empty transcript reading 'Start a conversation with your patient' and a message box. Right: the live monitor with lead II ECG, plethysmograph and respiration traces, heart rate 110, SpO2 94%, NIBP 160/95, respiratory rate 22, temperature 37.2 °C and EtCO2 32, with Treatments, Records and Memory buttons under the traces. The header holds the Oyon capture pill, the session clock at 0:13, the date, alarms, settings and End & Debrief. The navigator along the bottom lists Patient, Bedside, Examination, Laboratory, Radiology, Consultant and Course." loading="lazy"><figcaption>Avatar, dialogue and the live monitor in one space. The session clock, the alarm bell and the End &amp; Debrief action sit in the header.</figcaption></figure>

## Bedside

**The same patient, seen at the bedside.** The bedside room presents the patient in a three-dimensional hospital room, with the monitor at the bedside. It is an alternative view of the same case: the conversation, the findings and the vital signs are shared with the patient room, so that a question asked at the bedside appears in the same record and a treatment given here acts on the same physiology.

Regions of the body can be examined directly at the bedside, and the findings are recorded exactly as in the examination room. For each case the author chooses whether the examination takes place in the bedside room or in the examination room.

<figure class="shot"><img src="assets/room-3d.jpg" alt="Bedside during the Acute Chest Pain – STEMI case. A patient in a tweed jacket lies in a hospital bed in a rendered ward with an IV pole and a bedside table. A camera wheel labelled 'View: Patient' sits at the left, a Move arrow pad at the top, and a live monitor panel at the top right shows sinus tachycardia on lead II, heart rate 110, SpO2 94, respiratory rate 22, NIBP 158/94 and temperature 37.2 with the status 'Stabilizing — physiology is responding'. A caption reads: 'Doctor… my chest. It is like something heavy is sitting on it. It started about three quarters of an hour ago and it will not let go. My arm aches, my jaw aches. I am soaked through. Please… my father died of this.' Body map, Treatments and Records buttons sit at the bottom left, 'Tap to talk' at the bottom centre, and the room navigator shows Bedside selected." loading="lazy"><figcaption>The bedside. One patient, one conversation, one set of vitals, shared with the Patient room.</figcaption></figure>

## Examination

**Physical examination as a structured sequence.** A region of the body is selected on a body map in anterior and posterior views, and then an examination technique: inspection, palpation, percussion or auscultation. The finding written by the case author for that combination is returned, or a normal finding when none was written. Neurological examination and special tests are provided where the case defines them, and auscultation is supported by heart and lung sounds.

Each step is entered in a timed examination log. The log therefore records which findings were sought and which were omitted, and it is provided to the discussant who guides the reflection after the case, which allows omissions in the examination to be discussed alongside the findings obtained.

<figure class="shot"><img src="assets/screenshots/examination-finding.webp" alt="The Examination room. Left: the anterior male body map with the chest region highlighted, Anterior and Posterior switches, a legend for hover, normal, abnormal and selected, and General and Neuro buttons. Right: 'Chest' with four technique buttons, Inspection selected beside Palpation, Percussion and Auscultation; the finding 'Chest / Inspection' flagged Normal, reading 'Chest wall is symmetrical with no visible deformity…'; and an examination log with one entry, Chest – Inspection at 02:47 PM. An Export button sits in the panel header." loading="lazy"><figcaption>The Examination room. A region is chosen on the body map, a technique on the right, and the finding the case author wrote for that pair is recorded in the log with its time.</figcaption></figure>

## Laboratory

**The selection of investigations is part of the diagnostic work.** The complete catalogue of 201 tests in 33 groups is presented, so that the investigations are selected by the learner rather than offered by the case. Reference ranges are specific to sex where these differ, and tests for which the case author has written no result return values within the reference range.

Each test is assigned a turnaround time. Orders are tracked as pending, ready and viewed, a notification is shown when a result becomes available, and the opening of each result is recorded. Decisions must therefore be taken, as in clinical practice, while some of the evidence is still outstanding, and the selection, timing and reading of investigations become part of the session record.

<figure class="shot"><img src="assets/screenshots/laboratory-results.webp" alt="The Laboratory room. Left: the catalogue of 201 tests with a search box and group filter; Hemoglobin, White Blood Cell Count and Platelet Count are marked ordered. Centre: a laboratory report from VipSim Medical Center for John Martinez, accession LAB-000191, status Final, showing Potassium, serum 4.20 mEq/L against a reference range of 3.5–5 with a Normal flag, Show Ranges and Show Flags toggles, a legend and an 'Electronically Verified' footer. Right: a worklist of 5 with Potassium under Ready and Platelet Count, Troponin I, White Blood Cell Count and Hemoglobin pending with about 3 minutes remaining. A toast reads 'Ordered 1 test(s) — instant'." loading="lazy"><figcaption>Catalogue, report and worklist. Orders move through pending, ready and viewed, with a controlled delay between requesting information and receiving it.</figcaption></figure>

## Radiology

**Imaging is requested, awaited and then read.** Imaging and other diagnostic studies are requested from a catalogue and follow the same course as laboratory investigations: each study is pending for its turnaround time, becomes ready, and is recorded as viewed once its report is opened. The report of each study is written by the case author.

The images themselves are read in separate workstations: radiological studies in the PACS room and electrocardiograms in the electrocardiography room. This separation reproduces the distinction between the request for a study and the interpretation of its images in hospital practice.

<figure class="shot"><img src="assets/screenshots/radiology-report.webp" alt="The Radiology & diagnostics room. Left: a catalogue of 74 studies filtered as All 74, Imaging 58, Diagnostics 16, with the X-ray group listing chest, abdominal, spine, pelvis and hand films, each with a one-minute turnaround. Centre: a radiology report from VipSim Medical Center for John Martinez, accession RAD-000193, status Final, for Chest X-Ray (PA/Lateral): clinical indication, technique, findings reading 'The lungs are clear bilaterally without focal consolidation, effusion, or pneumothorax…' and an impression of no acute cardiopulmonary disease and normal heart size. Right: a worklist with the study under Viewed. A toast reads 'Ordered 1 study(s) — instant'." loading="lazy"><figcaption>A chest X-ray reported. The report is laid out like a hospital report, and the study moves to Viewed in the worklist once it is opened.</figcaption></figure>

## Twelve-lead ECG

**Electrocardiogram interpretation as a measurement task.** A fixed twelve-lead recording is displayed on calibrated paper, with control of gain, paper speed and filtering, so that the interpretation is performed by the learner rather than read from a report. Intervals, amplitudes and rate are measured with calipers, and each measurement is retained with the conditions under which it was taken. A lead map relates each lead to the myocardial territory it represents, and the interpretation is recorded in a systematic sequence of rate, rhythm, axis, intervals and morphology. Because the measurements and the interpretation are retained, the reading of the tracing can be discussed in the reflection after the case.



<figure class="shot"><img src="assets/screenshots/ecg-room.webp" alt="Cardoyon, the 12-lead ECG workstation, in the Acute Chest Pain – STEMI case. A toolbar with 12-lead and Lead focus views, Lead map · II, Lens, zoom, Isolate, the caliper modes Interval, Amplitude and Rate, and a Cart. The tracing on calibrated pink paper at 25 mm/s and 10 mm/mV shows leads I, II, III, aVR, aVL, aVF and V1 to V6 with a lead II rhythm strip, and ST elevation in the anterior leads. A hint reads 'Click two points to span an interval. Drag either leg to adjust it.' On the right, the Systematic read tab: rate, rhythm, frontal QRS axis, PR, QRS and QT fields, and a findings checklist beginning with sinus rhythm, sinus bradycardia, sinus tachycardia and atrial fibrillation. The navigator shows 12-lead ECG selected." loading="lazy"><figcaption>Calibrated paper, selectable gain and sweep speed, diagnostic and monitor filters, calipers whose intervals are retained, and a lead map showing the anatomical region each lead represents.</figcaption></figure>

## Pathology

**Whole-slide images as a measurable visual environment.** Histopathology is examined on whole-slide images and photographs of gross specimens. The slide is navigated across magnifications with a scale in micrometres, and regions are annotated with tools that measure length and area. Adjustments of brightness, contrast and colour alter only the display, while measurements are derived from the calibration of the scanner.

The opening of each slide is recorded, and course materials can be withheld until every slide of a case has been examined, which allows the examination of the material to precede instruction.

<figure class="shot"><img src="assets/pathology-slide.jpg" alt="The Pathology room showing an H&E core biopsy of the left breast at 11× interpolated magnification. A toolbar offers pan, select, ruler, arrow, rectangle, ellipse, polygon, pen, curve, point and grid tools, a classification tag, a magnification ladder from 1× to 40×, and view controls. Overlays read '100 µm' scale bar, '536,000 µm² field' and slide coordinates x 66,317, y 48,227. An ellipse annotation is labelled 32,024 µm². A display panel with Brightness 1.16, Contrast 1.00, Gamma 1.00 and Saturation 1.00 sliders carries the note 'Display only. These change what you see, never the measurements — those come from scanner metadata', with a 'Reset to the scanned image' button. A slide navigator thumbnail and an 'Area by class' summary sit at the bottom right." loading="lazy"><figcaption>Pathology as an interpretive workspace. Whole-slide navigation, magnification control, scale in micrometres, and annotation tools capable of quantitative measurement.</figcaption></figure>

## PACS

**The DICOM reading room.** Radiological studies in the DICOM format are read with their series, in one or more panes, with control of window width and level, presets appropriate to the modality, and measurement of distances and regions. Adjustments of the display alter the appearance of the image while the stored values are preserved, which distinguishes the visualisation of data from the data themselves. A report is written as findings and impression, and the numbers of series opened, images reviewed and measurements taken are recorded with it.



<figure class="shot"><img src="assets/screenshots/pacs-study.webp" alt="The PACS room. Left: the study list with Chest X-Ray (PA/Lateral), marked Ordered. Centre: the Lateral Chest image of a CR study, slice 1/1, window 32767 level 16383, zoom 1.00×, with a 5 cm scale bar. A series rail shows PA Chest and Lateral Chest thumbnails. Right: Width and Level sliders, Linear and Sigmoid transfer-function buttons with Sigmoid selected and a note that sigmoid rolls contrast off instead of clipping, a Gamma control, an Edge enhancement slider labelled 'Display only — measurements are unaffected', an 'Interpolate when zoomed out' checkbox, 'Reset to as acquired', and a Findings report field. The navigator shows PACS Workstation selected." loading="lazy"><figcaption>The lateral series with a sigmoid transfer function. Window, level, gamma and edge enhancement are kept per pane, and measurements stay in acquired units.</figcaption></figure>

## Consultant and reflection

**Reflection grounded in the record of the encounter.** During the case, the consultant can be consulted for advice, and the case continues while the consultant room is visited. The case is concluded by a separate action that stops the scenario, closes orders and examinations, and opens the reflection on the case, commonly termed debriefing.

The reflection is guided by a discussant to whom the record of the session is provided: the questions asked, the examinations performed, the investigations ordered and the treatments given, each with its time. The discussion can therefore address what was omitted and the order of decisions as well as the final diagnosis, and it is conducted by questioning rather than by instruction. It can be held by voice or in writing.

<figure class="shot"><img src="assets/screenshots/debrief.webp" alt="The Case Debrief for Acute Chest Pain – STEMI with the Default Discussant. Left: the patient card for John Martinez, 55 y, male, above a 'View full case summary' button. Right: the discussant's avatar, a woman with fair hair tied back, above a microphone button labelled 'Tap to talk' and a 'Type instead' option. The header holds Back to patient, the Oyon capture pill, language, Logout, Notes and Transcript with one entry. The navigator shows Consultant · Debrief selected." loading="lazy"><figcaption>The debrief. The AI discussant has its own persona and access to the encounter history: examinations, orders, treatments and their temporal sequence.</figcaption></figure>

## Between rooms

**Moving between rooms does not interrupt the case.** The rooms can be visited in any order and as often as required. The case, the scenario, the findings, the orders and the conversation are preserved across changes of room and across reloading of the page, and a session ends only when the case is concluded, another case is loaded or the instructor ends it.

A room that has been switched off for a case is hidden and is also refused by the server, so that the design of the case cannot be bypassed. An on-call telephone is available in every room, through which specialists can be consulted by voice or in writing. Each action is recorded with the room in which it was taken, which allows the analysis to distinguish behaviour between settings. Ordering is recorded separately from viewing, acknowledging an alarm separately from treating its cause, and ordering a treatment separately from administering it; these distinctions make the course of the learner's reasoning interpretable.

## One session record

Every action across every room is recorded in one sequence with its time, room and context. The use of this record in teaching and research is described with the components of the simulator. The record and its analysis are described with the [components](components.html#learning-analytics); the [modules](modules.html) and the [features](features.html) are described separately.

## Learner guides

The documentation is provided with the simulator and is also available within it, filtered by role. The guides for learners on the rooms above are listed here.

- <a href="docs/trainee/history.html">Taking a history (Patient room)</a>
- <a href="docs/trainee/room-3d.html">Bedside (Bedside)</a>
- <a href="docs/trainee/examination.html">Physical examination (Examination)</a>
- <a href="docs/trainee/investigations.html">Ordering labs &amp; imaging (Laboratory & Radiology)</a>
- <a href="docs/trainee/ecg.html">The ECG workstation (12-lead ECG)</a>
- <a href="docs/trainee/pathology.html">Reading a pathology slide (Pathology)</a>
- <a href="docs/trainee/imaging-reading-room.html">The PACS reading room (PACS)</a>
- <a href="docs/trainee/debrief.html">Debrief (Consultant)</a>
- <a href="docs/trainee/rooms.html">The rooms (All rooms)</a>
- <a href="docs/trainee/courses.html">Courses, lessons &amp; surveys (Courses)</a>
