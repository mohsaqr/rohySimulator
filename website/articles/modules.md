---
out: modules.html
key: modules
title: "Modules of Rohy"
description: "Clinical and educational modules for patient simulation, investigation, treatment, authoring cases and organising courses in Rohy."
lead: "A module represents a part of clinical practice or teaching. Clinical modules provide the findings and responses of the virtual patient. Educational modules allow cases to be prepared and assigned."
---

## Scenarios and clinical deterioration

A scenario specifies the course of a patient's condition over time. For example, a case can be designed to allow the recognition of falling blood pressure during an interview and the assessment of the response to treatment.

The timeline consists of *keyframes*. Each keyframe specifies the state of the patient at a given time, including target vital signs, cardiac rhythm and changes to the electrocardiographic trace. Intermediate values are calculated between keyframes. A neutral label, such as a time or an observable event, can be used to avoid disclosing the intended diagnosis.

<figure class="shot"><img src="assets/screenshots/sim-scenarios.webp" alt="Rohy simulator controls with the scenario of an acute chest pain case: keyframes at 0, 10 and 20 minutes labelled initial presentation, worsening with premature ventricular contractions, and deterioration, beside the live monitor" loading="lazy"><figcaption>The timeline of an acute chest pain case is shown beside the monitor. The scenario can be paused, reset or advanced to a selected keyframe.</figcaption></figure>

Sixteen editable templates are provided, including septic shock, respiratory failure, anaphylaxis and acute ischaemic stroke. Scenarios written by an institution's administrators can be shared within it. Alternative courses can be prepared for the same patient and selected by an instructor during the session.

<figure class="shot"><img src="assets/screenshots/case-scenario.webp" alt="Rohy case editor, Scenario step, with the scenario repository, quick templates, alternative evolutions and the timeline preview" loading="lazy"><figcaption>The timeline can be reviewed in the case editor before the case is assigned.</figcaption></figure>

## The live patient monitor and treatment

The monitor displays heart rate, cardiac rhythm, blood pressure, oxygen saturation, respiratory rate, temperature and end-tidal carbon dioxide. When a value crosses its limit, an alarm is raised. Acknowledgement silences the notification. The underlying condition remains available for assessment.

The treatment catalogue includes more than 5,000 FDA-approved drugs, intravenous fluids, oxygen therapy and nursing interventions. The dose, route and frequency of a medication are specified when it is ordered. Possible contraindications are reported and high-alert medications are flagged for verification.

Ordering and administration are recorded separately. After administration, the effect of a treatment develops and declines over time. The contribution of each active treatment to the vital signs is shown beside the monitor. During a session the instructor can also adjust a vital sign over a selected interval.

## Laboratory

Laboratory tests are standardized, with reference ranges matched to the patient's sex. The catalogue includes haematology, biochemistry, blood gases, cardiac markers, endocrine and toxicology tests, drug levels and body fluid analysis. Results are specified by the case author. A value within the reference range is returned when no result has been specified.

<figure class="shot"><img src="assets/laboratory.jpg" alt="Rohy laboratory module with test catalogue, report and worklist" loading="lazy"><figcaption>Investigations are selected from the catalogue. The report and the status of each order are displayed together.</figcaption></figure>

Each test is assigned a turnaround time. The times of the order and subsequent review are recorded. Immediate release of results can be enabled when the learning objective concerns interpretation alone.

## Radiology and the PACS workstation

Imaging is requested in the radiology module. After the turnaround interval, images can be examined in the picture archiving and communication system (PACS). Studies are presented in the Digital Imaging and Communications in Medicine (DICOM) format.

<figure class="shot"><img src="assets/radiology-pacs.jpg" alt="Rohy PACS workstation with a DICOM study" loading="lazy"><figcaption>Series can be compared in up to four panes. Image contrast and brightness can be adjusted for each view.</figcaption></figure>

A stack of images can be reviewed one slice at a time or played as a continuous sequence. Window width and level determine the range of values displayed. Measurements are calculated from the stored values. Distances are given in millimetres when pixel spacing is available. The mean and standard deviation can be calculated for a circular region.

The findings and the learner's impression are recorded with the series opened, images reviewed and measurements taken. The expected findings are withheld from the learner.

## Twelve-lead electrocardiography

A fixed twelve-lead electrocardiogram (ECG) is provided for systematic interpretation. The live rhythm remains available on the patient monitor. The ECG is displayed on calibrated paper with a rhythm strip and a calibration pulse of 1 mV. Gain, paper speed and filtering can be adjusted to examine their effects on the tracing.

<figure class="shot"><img src="assets/ecg-workstation.jpg" alt="Rohy twelve-lead ECG workstation with calibrated paper and calipers" loading="lazy"><figcaption>The lead map relates each lead to its electrode position and the myocardial territory represented. Measurements can be made with calipers.</figcaption></figure>

Intervals, amplitudes and rate are retained with the lead, gain, speed and filter settings. When the QT and RR intervals have been measured, the corrected QT interval is calculated using the Bazett and Fridericia formulae. The learner's interpretation is retained for discussion during debriefing.

## Pathology

Tissue can be examined on whole-slide images and photographs of gross specimens. Regions of interest can be measured, annotated and bookmarked for inclusion in the discussion of a report. A library of de-identified cardiac pathology slides and imaging studies is available for installation.

<figure class="shot"><img src="assets/pathology-slide.jpg" alt="Rohy whole-slide pathology viewer" loading="lazy"><figcaption>A field of tissue can be located at low magnification and examined in detail at higher magnification.</figcaption></figure>

## The case editor

The learning objectives of a case determine the history, findings, clinical roles and [rooms](rooms.html) to be made available. The editor provides fourteen steps for specifying the patient, scenario, investigations, treatments, media and course materials. Inconsistencies between starting vital signs and the first keyframe are flagged.

<figure class="shot"><img src="assets/admin-cases.jpg" alt="Rohy case management listing cases in English, German, Spanish and Italian" loading="lazy"><figcaption>Cases are grouped by course and identified by a short code. The language is specified separately for each case.</figcaption></figure>

The language of a case determines the language of conversation and speech recognition. The interface language can be selected independently. A copy of the case is fixed at the start of each session so that subsequent edits do not affect an encounter in progress. Cases and their materials can be exchanged between institutions as packages.

## Courses and questionnaires

A course organises cases and lessons for a group of learners. A lesson can be released after a specified interval from the first attempt, after every pathology slide has been opened or after both conditions have been met. Until then, the title and attached files are withheld to avoid disclosing the diagnosis.

Single-choice, multiple-choice and free-text questions can be presented during or after a case. When the same questions are used in a pre-test and post-test, scores and correct answers are withheld until the post-test has been completed. Responses can be exported for analysis.

## Classes and user management

A class is a group of learners assigned to one or more teachers. Class membership determines which learners are included in reports. Enrolment is possible individually, in bulk or by registration code.

Access is assigned by role. Guest, student, reviewer, teacher and administrator roles are provided. Reviewers can examine sessions and analytics without authoring cases. Permissions are limited by the role of the person granting access. Administrative actions are logged, and data for separate institutions can be held on the same installation.
