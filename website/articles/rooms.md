---
out: rooms.html
key: rooms
title: "Rooms of Rohy"
description: "The clinical rooms of Rohy are described in the order of an encounter, from history taking to the structured discussion after the case."
lead: "A room is a view of the case dedicated to a clinical task. The patient's condition continues to change as the learner moves between rooms."
image: assets/screenshots/patient-room.webp
alt: "The patient room with the clinical conversation and vital signs"
---

## Patient room

The [history](docs/trainee/history.html) is taken by text or speech. The virtual patient responds in lay language from the history written for the case. A nurse, relative or consultant may join the conversation.

Vital signs are displayed continuously. A change in the patient's condition can prompt further questions, examination or treatment. The time at which an alarm is acknowledged is recorded separately from the time of treatment.

<figure class="shot"><img src="assets/screenshots/patient-room.webp" alt="The Patient room in Rohy 3.0.0-beta.17. Left: the 3D avatar of John Martinez, 55, male, above an empty transcript reading 'Start a conversation with your patient' and a message box. Right: the live monitor with lead II ECG, plethysmograph and respiration traces, heart rate 110, SpO2 94%, NIBP 160/95, respiratory rate 22, temperature 37.2 °C and EtCO2 32, with Treatments, Records and Memory buttons under the traces. The header holds the Oyon capture pill, the session clock at 0:13, the date, alarms, settings and End & Debrief. The navigator along the bottom lists Patient, Bedside, Examination, Laboratory, Radiology, Consultant and Course." loading="lazy"><figcaption>The conversation is displayed alongside the physiological monitor. Treatments and records are accessible below the waveforms.</figcaption></figure>

## Bedside

The [three-dimensional bedside](docs/trainee/room-3d.html) allows the patient to be examined during conversation. For each case, the educator can enable examination at the bedside, use a separate examination room or omit physical examination.

<figure class="shot"><img src="assets/room-3d.jpg" alt="Bedside during the Acute Chest Pain – STEMI case. A patient in a tweed jacket lies in a hospital bed in a rendered ward with an IV pole and a bedside table. A camera wheel labelled 'View: Patient' sits at the left, a Move arrow pad at the top, and a live monitor panel at the top right shows sinus tachycardia on lead II, heart rate 110, SpO2 94, respiratory rate 22, NIBP 158/94 and temperature 37.2 with the status 'Stabilizing — physiology is responding'. A caption reads: 'Doctor… my chest. It is like something heavy is sitting on it. It started about three quarters of an hour ago and it will not let go. My arm aches, my jaw aches. I am soaked through. Please… my father died of this.' Body map, Treatments and Records buttons sit at the bottom left, 'Tap to talk' at the bottom centre, and the room navigator shows Bedside selected." loading="lazy"><figcaption>The conversation, vital signs and findings are shared with the patient room.</figcaption></figure>

## Examination

In a [physical examination](docs/trainee/examination.html), a body region is selected on an anterior or posterior view of the body. A technique is then selected. Inspection, palpation, percussion and auscultation are available, with heart and lung sounds for auscultation. Special tests can be specified for a case.

<figure class="shot"><img src="assets/screenshots/examination-finding.webp" alt="The Examination room. Left: the anterior male body map with the chest region highlighted, Anterior and Posterior switches, a legend for hover, normal, abnormal and selected, and General and Neuro buttons. Right: 'Chest' with four technique buttons, Inspection selected beside Palpation, Percussion and Auscultation; the finding 'Chest / Inspection' flagged Normal, reading 'Chest wall is symmetrical with no visible deformity…'; and an examination log with one entry, Chest – Inspection at 02:47 PM. An Export button sits in the panel header." loading="lazy"><figcaption>The finding for the selected region and technique is entered in the examination log with the time of examination.</figcaption></figure>

## Laboratory

[Laboratory investigations](docs/trainee/investigations.html) are selected from the full catalogue. Laboratory tests are standardized, with reference ranges matched to the patient's sex. When no result has been specified for a test, a value within the reference range is returned.

<figure class="shot"><img src="assets/screenshots/laboratory-results.webp" alt="The Laboratory room. Left: the test catalogue with a search box and group filter; Hemoglobin, White Blood Cell Count and Platelet Count are marked ordered. Centre: a laboratory report from VipSim Medical Center for John Martinez, accession LAB-000191, status Final, showing Potassium, serum 4.20 mEq/L against a reference range of 3.5–5 with a Normal flag, Show Ranges and Show Flags toggles, a legend and an 'Electronically Verified' footer. Right: a worklist of 5 with Potassium under Ready and Platelet Count, Troponin I, White Blood Cell Count and Hemoglobin pending with about 3 minutes remaining. A toast reads 'Ordered 1 test(s) — instant'." loading="lazy"><figcaption>Orders are marked as pending, ready or viewed. The interval between the release of a result and its review can be examined after the case.</figcaption></figure>

## Radiology

An imaging study is requested from a catalogue. The report written by the case author is released after the specified turnaround time. Images can be examined separately in the picture archiving and communication system (PACS).

<figure class="shot"><img src="assets/screenshots/radiology-report.webp" alt="The Radiology & diagnostics room. Left: a catalogue of 74 studies filtered as All 74, Imaging 58, Diagnostics 16, with the X-ray group listing chest, abdominal, spine, pelvis and hand films, each with a one-minute turnaround. Centre: a radiology report from VipSim Medical Center for John Martinez, accession RAD-000193, status Final, for Chest X-Ray (PA/Lateral): clinical indication, technique, findings reading 'The lungs are clear bilaterally without focal consolidation, effusion, or pneumothorax…' and an impression of no acute cardiopulmonary disease and normal heart size. Right: a worklist with the study under Viewed. A toast reads 'Ordered 1 study(s) — instant'." loading="lazy"><figcaption>The chest radiograph report is marked as viewed when it is opened.</figcaption></figure>

## Twelve-lead ECG

A twelve-lead electrocardiogram (ECG) is a recording of the electrical activity of the heart from different perspectives. The [ECG workstation](docs/trainee/ecg.html) allows rate, rhythm, axis, intervals and waveform morphology to be assessed in sequence.

<figure class="shot"><img src="assets/screenshots/ecg-room.webp" alt="Cardoyon, the 12-lead ECG workstation, in the Acute Chest Pain – STEMI case. A toolbar with 12-lead and Lead focus views, Lead map · II, Lens, zoom, Isolate, the caliper modes Interval, Amplitude and Rate, and a Cart. The tracing on calibrated pink paper at 25 mm/s and 10 mm/mV shows leads I, II, III, aVR, aVL, aVF and V1 to V6 with a lead II rhythm strip, and ST elevation in the anterior leads. A hint reads 'Click two points to span an interval. Drag either leg to adjust it.' On the right, the Systematic read tab: rate, rhythm, frontal QRS axis, PR, QRS and QT fields, and a findings checklist beginning with sinus rhythm, sinus bradycardia, sinus tachycardia and atrial fibrillation. The navigator shows 12-lead ECG selected." loading="lazy"><figcaption>Intervals can be measured with calipers. Each measurement is retained with the lead and display settings used.</figcaption></figure>

## Pathology

[Histopathology slides](docs/trainee/pathology.html) can be examined at different magnifications. Areas of interest can be annotated and measured using the scanner calibration. Photographs of gross specimens may also be provided.

<figure class="shot"><img src="assets/pathology-slide.jpg" alt="The Pathology room showing an H&E core biopsy of the left breast at 11× interpolated magnification. A toolbar offers pan, select, ruler, arrow, rectangle, ellipse, polygon, pen, curve, point and grid tools, a classification tag, a magnification ladder from 1× to 40×, and view controls. Overlays read '100 µm' scale bar, '536,000 µm² field' and slide coordinates x 66,317, y 48,227. An ellipse annotation is labelled 32,024 µm². A display panel with Brightness 1.16, Contrast 1.00, Gamma 1.00 and Saturation 1.00 sliders carries the note 'Display only. These change what you see, never the measurements — those come from scanner metadata', with a 'Reset to the scanned image' button. A slide navigator thumbnail and an 'Area by class' summary sit at the bottom right." loading="lazy"><figcaption>Measurements of length and area are preserved when brightness, contrast or colour is adjusted.</figcaption></figure>

## PACS

In the [PACS reading room](docs/trainee/imaging-reading-room.html), images are organised into studies and series using the Digital Imaging and Communications in Medicine (DICOM) standard. Series can be compared side by side. Measurements, images reviewed and the learner's report are recorded together.

<figure class="shot"><img src="assets/screenshots/pacs-study.webp" alt="The PACS room. Left: the study list with Chest X-Ray (PA/Lateral), marked Ordered. Centre: the Lateral Chest image of a CR study, slice 1/1, window 32767 level 16383, zoom 1.00×, with a 5 cm scale bar. A series rail shows PA Chest and Lateral Chest thumbnails. Right: Width and Level sliders, Linear and Sigmoid transfer-function buttons with Sigmoid selected and a note that sigmoid rolls contrast off instead of clipping, a Gamma control, an Edge enhancement slider labelled 'Display only — measurements are unaffected', an 'Interpolate when zoomed out' checkbox, 'Reset to as acquired', and a Findings report field. The navigator shows PACS Workstation selected." loading="lazy"><figcaption>The lateral series is displayed with a sigmoid transfer function. Display settings can be adjusted separately in each pane.</figcaption></figure>

## Consultant and reflection

During the case, advice can be requested from a consultant. On completion of the encounter, the scenario is stopped and further orders and examinations are closed. A separate discussant guides [debriefing](docs/trainee/debrief.html), the structured reflection on the decisions made during the encounter.

<figure class="shot"><img src="assets/screenshots/debrief.webp" alt="The Case Debrief for Acute Chest Pain – STEMI with the Default Discussant. Left: the patient card for John Martinez, 55 y, male, above a 'View full case summary' button. Right: the discussant's avatar, a woman with fair hair tied back, above a microphone button labelled 'Tap to talk' and a 'Type instead' option. The header holds Back to patient, the Oyon capture pill, language, Logout, Notes and Transcript with one entry. The navigator shows Consultant · Debrief selected." loading="lazy"><figcaption>The discussion can be conducted by voice or in writing. The transcript and notes remain available.</figcaption></figure>

## Between rooms

The [rooms available](docs/trainee/rooms.html) are selected by the case author. All enabled rooms can be revisited. Results can become available during history taking and the effects of treatment can develop during an examination. Specialists can be consulted from any room by telephone or in writing.

The time, room and context of each action are retained in a single session record. This allows [learning analytics](components.html#learning-analytics) to be used to examine how attention was distributed across tasks.
