---
out: features.html
key: features
title: "Features of Rohy"
description: "A catalogue of the features of Rohy: the patient encounter, examination, monitoring, investigations, treatment, debriefing, case authoring, courses, analytics and administration."
lead: "Rohy provides simulated clinical encounters in which a history is taken, findings are elicited, investigations are interpreted and treatment is given. The features that support the encounter, its preparation and its later analysis are listed here by area."
---

A virtual patient is a computer-based representation of a patient with whom a clinical encounter can be conducted for learning. In Rohy, the encounter is supported by functions for examination, investigation, treatment and debriefing, and by further functions for teaching, research and administration. An inventory of version 3.1.33 identified 817 features in 18 areas. In the tables that follow, closely related features are described together. Rohy is intended for education and research and is not intended for patient care.

| Area | Features |
|---|---:|
| [The patient encounter](#the-patient-encounter) | 84 |
| [Physical examination](#physical-examination) | 53 |
| [Monitoring and physiology](#monitoring-and-physiology) | 40 |
| [Scenarios and deterioration](#scenarios-and-deterioration) | 34 |
| [Investigations](#investigations) | 120 |
| [Treatment and orders](#treatment-and-orders) | 26 |
| [Debriefing and feedback](#debriefing-and-feedback) | 19 |
| [Case authoring](#case-authoring) | 107 |
| [Courses, cohorts and questionnaires](#courses-cohorts-and-questionnaires) | 45 |
| [Lessons and surveys](#lessons-and-surveys) | 23 |
| [Learning analytics](#learning-analytics) | 59 |
| [Languages and accessibility](#languages-and-accessibility) | 15 |
| [Users and roles](#users-and-roles) | 35 |
| [Administration](#administration) | 55 |
| [AI models and voices](#ai-models-and-voices) | 33 |
| [Privacy, consent and audit](#privacy-consent-and-audit) | 27 |
| [Installation, updating and operations](#installation-updating-and-operations) | 26 |
| [Integration and plug-ins](#integration-and-plug-ins) | 16 |
| **Total** | **817** |

<p><button type="button" class="expand-all" data-open="Open all tables" data-close="Close all tables">Open all tables</button></p>

## The patient encounter

Clinical reasoning begins with the information that is sought from the patient. In Rohy, a history is obtained through conversation, and further information can be requested from colleagues and relatives. The selection of questions, their order and the communication of findings can therefore be practised and later discussed. The spaces in which the encounter takes place are described under [rooms](rooms.html).

<figure class="shot"><img src="assets/room-3d.jpg" alt="Rohy bedside view with a virtual patient describing chest pain and a vital-signs monitor" loading="lazy"><figcaption>In this example, a patient with acute chest pain describes the symptoms and a family history of cardiac death. The history can be interpreted alongside the vital signs.</figcaption></figure>

<details class="feature-list">
<summary>All features: the patient encounter</summary>

### Conversation with the patient

| Feature | What it allows |
|---|---|
| Free-text history taking | Questions are formulated by the learner in ordinary language, without a list of prepared options. |
| Opening statement | The conversation is opened by the patient with a greeting written for the case. |
| Brief answers by default | Only what is asked is answered, in one or two sentences, so that information must be actively elicited. |
| Answers related to the present condition | The current vital signs are made available to the simulated patient and can be reflected in the replies. |
| Replies in the language of the case | The language of the case is retained in the patient's answers, whatever language is used by the learner. |
| Progressive display of replies | The reply is displayed while it is being generated, and one question is handled at a time. |
| Transcript of the interview | The full conversation can be opened, or hidden so that the interview depends on listening. |
| Preservation of the conversation | The conversation is stored with the session and restored when the page is reloaded. |
| Optional record of mood | The learner can be asked to report a mood during the encounter. |
| Separate notices of technical failure | A failure of the language model is reported as a notice of the application and is not presented as the patient's words. |

### Spoken interaction

| Feature | What it allows |
|---|---|
| Spoken interview | Questions are spoken by the learner and answered by the patient in a synthetic voice. |
| Change between speech and text | Either form can be selected at any point in the encounter. |
| Turn-based speech | A spoken question is started with the microphone button or the Space bar. |
| Hands-free conversation | The learner's turn is ended after a pause of 0.9 seconds, without a button press. |
| Interruption of the patient | In hands-free mode, the patient can be interrupted by speaking, as in ordinary conversation. |
| Automatic pause of listening | Hands-free listening is suspended when nothing is heard. |
| Filtering of the patient's own voice | Synthetic speech picked up by the microphone is excluded and is not treated as a question. |
| Speech recognition by case language | Spoken questions are recognised in the language in which the case is conducted. |
| Subtitles | The spoken words are displayed during the encounter. |
| Silent mode | The voice of the patient can be switched off while the conversation continues in text. |
| Explanation of microphone problems | A blocked or absent microphone, silence and an unsupported browser are reported by separate messages. |
| Faithful use of the selected voice | A configured voice is never silently replaced, and the reason is shown when it cannot be played. |

### The patient on screen

| Feature | What it allows |
|---|---|
| Animated three-dimensional head | The patient is represented visually, with blinking and lip movements timed to speech. |
| Direction of gaze | The eyes and head can be turned towards the learner's estimated gaze position, and towards the monitor when an alarm begins. |
| Spoken reactions to alarms | A remark in the first person can be made by the patient when a clinical alarm begins, in all 8 interface languages. |
| Control of alarm remarks | Spoken remarks about alarms can be switched off. |

### Simulated colleagues and relatives

| Feature | What it allows |
|---|---|
| Several people in one case | A separate conversation is conducted with each simulated person. |
| Twelve kinds of simulated person | Roles include the patient, debriefing tutor, nurse, consultant, relative, pharmacist, technician and several specialists. |
| Bedside nurse | Observations and nursing information about the patient can be requested. |
| Consultant | Advice can be requested, which requires the relevant findings to be selected and presented. |
| Family member | A collateral history, obtained from a person other than the patient, can be taken. |
| Presence and availability | Each person is present from the start, on call or absent, and the current state is displayed. |
| Paging and arrival | A person on call is paged and arrives after a wait, during which other work can continue and progress is reported. |
| Timed participation | A person can become available, or leave, at a given minute of the case. |
| Realistic waiting time | A minimum and maximum wait can be defined, and the wait continues if the page is reloaded or the room is changed. |

### On-call specialists by telephone

| Feature | What it allows |
|---|---|
| On-call telephone | Specialists can be contacted from the rooms of the case. |
| Contact list | The specialists on call and their availability are displayed. |
| Four specialities | A pathologist, a cardiologist, a radiologist and a laboratory specialist can be consulted. |
| Text messages | A specialist can be consulted in writing. |
| Telephone calls | A specialist can be consulted by speech, with muting, hands-free conversation and interruption. |
| Typing during a call | Written questions can be entered during a call when speaking is not possible. |
| Call captions | The display indicates who is speaking, listening or preparing an answer. |
| Expected time of answer | The time remaining until a paged specialist answers is displayed. |
| Knowledge limited to the speciality | Each specialist is informed only about the material of the respective discipline. |
| Availability according to the case | Radiology and laboratory specialists are on call in every case, and the others when the case contains relevant material. A specialist whose room is switched off does not answer. |
| Controlled discussion of findings | Findings are discussed after an attempt by the learner, on request or never, as specified for the case. |
| Conditions for disclosure | A number of messages or a visit to the relevant room can be required before findings are discussed. |
| Protection of withheld findings | Replies that would reveal withheld findings are checked and held back on the server. |

### Movement through the case

| Feature | What it allows |
|---|---|
| Rooms of the case | Up to nine rooms are provided: patient, bedside, examination, laboratory, radiology, electrocardiography, pathology, imaging and discussant. |
| Navigation bar | All enabled rooms can be revisited, and the number of results that are ready is indicated. |
| Rooms that depend on material | Electrocardiography, pathology and imaging rooms are displayed only when the case contains material for them. |
| Session notes | Notes can be written while investigations are being reviewed. |
| Examination notes | Observations can be recorded in the examination room. |
| Access to treatment and records | Treatments and patient records can be opened without leaving the room. |

### Patient records

| Feature | What it allows |
|---|---|
| Previous history | The recorded medical history can be compared with the account given by the patient. |
| Past physical examination | Earlier findings can be consulted. |
| Current medication | Regular medication can be reviewed before treatment is ordered. |
| Previous procedures | The indication, findings and complications of earlier procedures can be read. |
| Clinical notes | Notes from earlier contacts can be read. |

### Session control

| Feature | What it allows |
|---|---|
| Session timer | The time elapsed since the start of the encounter is displayed. |
| Return to an interrupted session | The session in progress is resumed when the page is reloaded. |
| Detection of parallel use | A warning is displayed when the session is open in a second tab, and a tab signed in as another person is stopped until reloaded. |
| Confirmed end of the case | The consequences of ending are explained before confirmation is requested. |
| Closure of the completed encounter | Vital signs are frozen, orders, examinations and conversation are locked, and the learner is directed to the debriefing. |

</details>

## Physical examination

Physical examination requires a decision about what to examine and by which technique. In Rohy, a finding is given only after a body region and a technique have been selected. Omitted and unnecessary examinations therefore remain visible in the record.

<figure class="shot"><img src="assets/screenshots/examination-finding.webp" alt="Physical examination in Rohy: the chest is selected on an anterior male body figure, inspection is chosen among four techniques, and a normal finding is displayed above the examination log" loading="lazy"><figcaption>The finding is related to the selected region and technique. The entry in the log allows the extent of the examination to be reviewed.</figcaption></figure>

<details class="feature-list">
<summary>All features: physical examination</summary>

### Examination of the body

| Feature | What it allows |
|---|---|
| Selectable body figure | The patient is examined by selecting a region on a figure, with regions highlighted and named. |
| Anterior and posterior views | Regions on the front and the back of the body can be examined. |
| Male and female figures | The figure is selected according to the sex of the patient. |
| Catalogue of 57 regions | Examination can be directed to regions from the eyes and ears to the heels. |
| General appearance | The overall impression of the patient can be assessed as a separate region. |
| Four classical techniques | Inspection, palpation, percussion and auscultation can be performed. |
| Neurological examination | Mental status, cranial nerves, motor function, sensation, reflexes, coordination and gait can be examined. |
| Sixty-three special tests | Tests such as Kernig, McMurray, Murphy, Romberg, Babinski, straight leg raise and fundoscopy are listed for the regions to which they apply. |
| Findings written for the case | The findings specified by the author are displayed, and a normal finding is given where none was written. |
| Distinction of abnormal findings | Normal and abnormal findings are marked separately. |
| Examination log | The region and technique of each examination are recorded, normal and abnormal findings are counted, and the log can be cleared after confirmation. |
| Export of findings | The findings can be saved as a text file. |

### Auscultation

| Feature | What it allows |
|---|---|
| Eighteen auscultation points | Sounds are related to the anatomical position at which they are heard. |
| Five cardiac points | The aortic, pulmonic, tricuspid and mitral areas and Erb's point can be auscultated. |
| Lung fields and bases | Both sides of the chest can be compared. |
| Abdominal quadrants | Bowel sounds can be sought in four quadrants when a recording has been supplied for the case. |
| Vascular bruits | Aortic, renal and femoral bruits can be sought when a recording has been supplied for the case. |
| Supplied and replaceable sounds | Normal heart and lung sounds are provided and can be replaced with recordings selected for the case. |

### Three-dimensional bedside

| Feature | What it allows |
|---|---|
| Bedside room | The patient is shown in bed with a monitor and equipment. |
| Five camera views | Overview, patient, airway, monitor and equipment views are provided, and the camera can be moved around the bed. |
| Examination on the patient model | Eighteen body regions can be examined on the lying patient with a selection of techniques. |
| Reactions to examination | The patient winces and speaks when an abnormal region is examined. |
| Enlarged finding card | A finding can be displayed on the full screen. |
| Access to the body figure and records | The examination figure and patient records can be opened over the bedside view. |
| Bedside conversation | The interview can be continued by voice or text, and the patient's voice can be muted. |
| Bedside monitor | Live vital signs, their trends and the same electrocardiographic trace as on the patient monitor are displayed. |
| Clinical status label | The patient is described as critical, unstable, stabilising or stable. |
| Case time and scenario time | The elapsed time of the case and the position in the scenario are displayed. |
| Reduced graphics | Clinical controls remain available when three-dimensional graphics cannot be displayed. |
| Selection of the examination setting | Either the examination room or the three-dimensional bedside is specified for a case. |

</details>

## Monitoring and physiology

The interpretation of vital signs depends on their change over time and on the clinical context. A simulated patient monitor is displayed during the conversation so that attention must be divided between the patient and the physiological data. The recognition of an alarm and the subsequent response can be examined separately.

<figure class="shot"><img src="assets/patient-room.jpg" alt="Rohy patient room with conversation and vital-signs monitor" loading="lazy"><figcaption>Changes in vital signs can be observed while the patient is being interviewed.</figcaption></figure>

<details class="feature-list">
<summary>All features: monitoring and physiology</summary>

### Patient monitor

| Feature | What it allows |
|---|---|
| Heart rate and electrocardiographic trace | Rate and rhythm can be observed continuously. |
| Oxygen saturation | The value is displayed with a pulse waveform. |
| Blood pressure | Non-invasive blood pressure can be followed during the encounter. |
| Respiratory rate | The value is displayed with a respiratory waveform. |
| Temperature | Body temperature is displayed with the other vital signs. |
| End-tidal carbon dioxide | The carbon dioxide concentration at the end of expiration can be observed. |
| Ten cardiac rhythms | Rhythms range from sinus rhythm and atrial fibrillation to ventricular fibrillation, asystole and pulseless electrical activity. |
| Configurable display | The visible parts of the monitor are selected by an administrator. |
| Record of vital signs | Values are stored through the session for later analysis. |

### Alarms

| Feature | What it allows |
|---|---|
| Threshold alarms | An alarm is raised when a vital sign crosses its limit. |
| Adjustable limits | Limits can be changed for each vital sign and returned to their defaults. |
| Persistent critical alarms | A critical alarm is retained until acknowledged, even when the value recovers. |
| Self-clearing warnings | A warning is cleared when the value returns to range. |
| Acknowledgement | Alarms can be acknowledged individually or together. |
| Temporary silence | Alarms can be snoozed individually or together for a selected time, and their time of return is listed. |
| Silenced abnormalities | Alarms silenced while the value was abnormal are listed separately and can be reactivated. |
| Sound and banner | Severity is indicated by tone and announced in a banner, and the sound can be muted. |
| Record of alarms | Alarm events are stored for the analysis of responses. |

### Control during a session

These controls are available to administrator accounts.

| Feature | What it allows |
|---|---|
| Adjustment of vital signs | Heart rate, saturation, blood pressure, respiration, temperature and carbon dioxide can be changed while the session is in progress. |
| Change of cardiac rhythm | A different rhythm can be introduced at a selected moment. |
| Electrocardiographic features | ST deviation, ventricular ectopic beats, wide QRS complexes, T-wave inversion and signal noise can be added. |
| Preset electrocardiographic patterns | Ten patterns can be applied, including myocardial infarction, potassium disturbances, pericarditis and left bundle branch block. |
| Gradual trends | Vital signs can be directed towards target values over a selected interval. |
| Pause and resumption | The simulation can be interrupted for discussion and then continued. |
| Marked and reversible changes | Altered values are marked as overrides and can be returned to those of the case. |
| Change of laboratory values | Values can be altered during a session, and results already ordered are updated. |
| Reusable monitor settings | Settings can be saved, exported and imported as a file. |

</details>

## Scenarios and deterioration

A scenario specifies how the condition of the patient changes over time. When deterioration is included, the urgency of an intervention must be weighed against the time required to obtain further evidence. The structure of a scenario is explained under [modules](modules.html#scenarios-and-clinical-deterioration). Scenarios are prepared and controlled with administrator accounts.

<figure class="shot"><img src="assets/screenshots/sim-scenarios.webp" alt="Rohy simulator controls with a chest pain scenario at 0, 10 and 20 minutes, labelled initial presentation, worsening with premature ventricular contractions, and deterioration, beside the monitor and conversation" loading="lazy"><figcaption>The planned course of the illness is displayed beside the conversation. A selected step can be started to match the pace of the teaching session.</figcaption></figure>

<details class="feature-list">
<summary>All features: scenarios and deterioration</summary>

### Course of a scenario

| Feature | What it allows |
|---|---|
| Timed change of vital signs | The physiological state evolves through a sequence of timed steps. |
| Change of the cardiac trace | Rhythm and electrocardiographic features can be altered at each step. |
| Response to treatment | The course of the vital signs is altered by the treatments given. |
| Automatic start | A scenario can begin when the case is loaded. |
| Instructor control | A scenario can be started, paused, resumed, stopped or moved to a selected step. |
| Alternative evolutions | Different courses can be prepared for the same patient and selected during teaching. |

### Preparation of scenarios

| Feature | What it allows |
|---|---|
| Sixteen scenario templates | Cardiovascular, respiratory, metabolic, neurological and toxicological emergencies are included, such as septic shock, anaphylaxis, acute stroke, complete heart block and opioid overdose. |
| Recovery after resuscitation | A template with an improving course is provided in addition to the templates of deterioration. |
| Adjustable duration | A template can be stretched or compressed to a selected duration, from five minutes upwards. |
| Preview of the timeline | The planned course can be reviewed before it is used. |
| Stepwise editor | A time, a label, vital signs and electrocardiographic features are specified for each step. |
| Scenario repository | Scenarios can be stored and used again in other cases. |
| Private and shared scenarios | A scenario can be restricted to its author or made visible to other users. |
| Ten categories | Scenarios are classified from cardiac to paediatric. |
| Search by category and language | Scenarios can be located by content and by the language in which they are written. |
| Duplication of scenarios | An existing scenario can be adapted, while supplied templates are preserved by editing a copy. |
| Exchange of scenarios | Scenarios can be exported and imported as files. |

</details>

## Investigations

Diagnostic reasoning includes the selection of investigations, the interpretation of results and the integration of results with clinical findings. In Rohy, a request and its result are separated by a waiting time, which allows prioritisation to be practised. Primary material can be examined in dedicated workstations, so that interpretation does not depend on a written report alone. The workstations are described further under [modules](modules.html).

<details class="feature-list">
<summary>All features: investigations</summary>

### Laboratory

| Feature | What it allows |
|---|---|
| Catalogue of 201 laboratory tests | Tests in 33 groups can be searched by name and filtered by group. |
| Reference ranges by sex | The 222 reference entries include separate ranges for men and women where they differ. |
| Combined orders | Several tests can be selected and ordered together. |
| Simulated turnaround time | The interval before a result is released can follow the test or the case. |
| Immediate results | Results can be requested without the simulated wait when interpretation is the objective. |
| Indication of existing orders | Tests already ordered are marked in the catalogue. |
| Laboratory worklist | Pending results are displayed with the remaining time, and viewed results are distinguished. |
| Notice of new results | The learner is informed when results are ready. |
| Hospital-style report | Results are presented with patient details and an accession number, which identifies the request. |
| Optional ranges and flags | Reference ranges and high or low flags can be shown, or hidden so that interpretation is unaided. |
| Several open reports | Reports can be kept available and reopened for comparison. |
| Normal values for other tests | Tests not specified by the author return normal values when the full catalogue is enabled. |
| Paediatric reference ranges | Fifty-two ranges are supplied and can be loaded by an operator. |
| Standard laboratory codes | Tests can carry codes of the LOINC terminology, for which 184 matching patterns are supplied. |

### Imaging and diagnostic tests

| Feature | What it allows |
|---|---|
| Catalogue of 74 studies | Imaging and other diagnostic studies can be searched and filtered by type. |
| Radiography, computed tomography and magnetic resonance | Thirteen radiographic, 11 computed tomography (CT) and 11 magnetic resonance studies are included. |
| Ultrasound and cardiac diagnostics | Twelve ultrasound and 16 cardiac studies are included. |
| Nuclear medicine and other studies | Six nuclear medicine and three fluoroscopic studies, mammography and bone densitometry are included. |
| Structured report | Technique, findings and impression are presented separately. |
| Images and videos in the report | Attached images can be viewed and attached videos can be played. |
| Link to the images | The study can be opened directly in the imaging workstation. |
| Normal reports for other studies | A normal report is returned for a study that was not specified by the author. |

### Imaging workstation

A picture archiving and communication system (PACS) is a system in which clinical images are stored and displayed. The workstation in Rohy allows the images of an ordered study to be read before or alongside its report.

| Feature | What it allows |
|---|---|
| Study worklist | Studies and their status can be reviewed, searched and filtered by family. |
| Series thumbnails | A series can be selected by its appearance, and irregular slice spacing is indicated. |
| Comparison of images | One, two or four images can be displayed side by side. |
| Cine loop | A series can be played as a continuous sequence. |
| Window and level | Brightness and contrast can be adjusted by dragging. |
| Nine CT window presets | Settings are provided for lung, mediastinum, abdomen, liver, bone, brain, stroke, subdural collections and angiography. |
| Presets for other modalities | Five display presets are provided for images other than CT. |
| Orientation and magnification | The image can be zoomed, moved, rotated, flipped, inverted and returned to its original view. |
| Measurement of distance | The size of a finding can be determined on the image. |
| Measurement of a region | The mean value and variation within a selected region can be calculated. |
| List of measurements | Measurements can be reviewed and deleted. |
| Contrast curve and gamma | Contrast can be mapped linearly or with a sigmoid curve, and gamma can be adjusted. |
| Edge enhancement and interpolation | Display sharpness can be altered without affecting measurements, and interpolation can be switched off. |
| Coverage of the series | The proportion of slices reviewed is displayed. |
| Learner's report | Findings and an impression can be written and filed. |
| Evidence attached to the report | The series opened, the number of images reviewed and the measurements made are recorded with the report. |
| Copy of the report | The report can be copied as text. |
| Normal comparison | The description of a normal study of the same type can be consulted. |
| Delayed release of images | Images can be withheld until the turnaround time has passed. |

### Electrocardiography

A twelve-lead electrocardiogram (ECG) records the electrical activity of the heart from twelve perspectives. A systematic reading can be practised on calibrated paper, with measurements and conclusions recorded together.

<figure class="shot"><img src="assets/ecg-workstation.jpg" alt="Rohy twelve-lead electrocardiogram interpretation workstation" loading="lazy"><figcaption>Measurements on a twelve-lead electrocardiogram can be retained with the learner's interpretation.</figcaption></figure>

| Feature | What it allows |
|---|---|
| Twelve-lead display | The tracing is presented on ruled paper with a rhythm strip. |
| Focus on one lead | A single lead can be examined at a larger size. |
| Lead map | Each lead is related to electrode position, direction and the septal, anterior, lateral or inferior wall. |
| Gain and paper speed | Half, standard or double gain and speeds of 12.5, 25 or 50 mm per second can be compared. |
| Five filter settings | Unfiltered, diagnostic, monitor and 50 Hz or 60 Hz mains settings demonstrate the effect of filtering. |
| Magnification and isolation | The tracing can be zoomed or enlarged with a lens, and other leads can be dimmed. |
| Adjustable grid | The paper grid can be displayed or hidden. |
| Calipers | Intervals, amplitude and rate can be measured, with optional alignment to the paper squares. |
| Assessment of regularity | A measured interval can be repeated along the strip. |
| Named measurements | Eight labels are provided, including RR, PR, QRS, QT and ST level, and values are described as short, normal or long. |
| Corrected QT interval | The Bazett and Fridericia formulae are applied to the measured intervals. |
| Systematic reading | Rate, rhythm, axis and intervals are recorded in sequence. |
| Checklist of 28 findings | Observed features can be selected from a common list. |
| Interpretive statement | A written description of the tracing can be provided. |
| Anchored notes | A note can be attached to a lead or a measurement. |
| Uploaded recordings | An ECG supplied as an image or PDF can be viewed, zoomed and rotated. |

### Histopathology

In digital pathology, a glass slide is scanned as a whole and examined on screen at different magnifications. The viewer in Rohy allows tissue to be surveyed, measured and reported in the manner of microscopic practice.

| Feature | What it allows |
|---|---|
| Virtual microscope | Whole-slide images can be examined with six objectives, from 1 to 40 times. |
| Gross specimen | Photographs of the specimen and the dimensions and weight of its parts can be reviewed. |
| Pathology request | Accession, specimen summary and clinical history are presented with the slides. |
| Calibrated scale | A scale bar and the area of tissue on screen are displayed. |
| Indication of digital enlargement | Magnification beyond the scanned resolution is identified. |
| Orientation on the slide | An overview navigator is provided, and the slide can be fitted, rotated and flipped. |
| Bookmarked fields | Selected fields can be saved and revisited. |
| Measurement of length | Straight distances and curved paths can be measured in calibrated units. |
| Drawing and marking | Arrows, markers, rectangles, ellipses, polygons and freehand outlines can be placed. |
| Counting frame | Mitoses or other objects can be counted within a frame of 1, 2 or 3 square millimetres. |
| Annotation details | Annotations can be named, described and edited, and changes can be undone and redone. |
| Eight annotation classes | Tumour, stroma, necrosis, normal tissue, inflammation, vessel, mitosis and artefact are distinguished. |
| Area by class | The annotated area is summed for each class. |
| Image adjustment | Brightness, contrast, gamma and saturation can be altered. |
| Export of a field | The current field can be saved as an image with a scale bar. |
| Exchange of annotations | Annotations can be exported and imported in a format readable by the QuPath software. |
| Pathology report | Several reports can be written as drafts or submitted versions, with findings attached. |
| Feedback on findings | Key findings reached and critical findings are reported after submission. |
| Feedback on the reading process | The extent of the slide screened, the highest power used and the time spent are reported. |

### Continuity of the workstations

| Feature | What it allows |
|---|---|
| Saved work | Work in the ECG, imaging and pathology rooms is stored on the server and can be resumed in another browser. |
| Notice of conflicting changes | The learner is informed when the same work was changed in another tab or on another device. |
| Keyboard operation | Shortcuts are provided for imaging tools and for movement, magnification, drawing and editing in pathology. |

</details>

## Treatment and orders

A treatment decision requires the selection of an intervention, its dose and its route, followed by an assessment of the response. In Rohy, ordering and administration are separate steps, and the effects develop over time. The consequences of a decision can therefore be observed on the monitor.

<figure class="shot"><img src="assets/screenshots/orders-treatments.webp" alt="Order entry in Rohy with tabs for medications, intravenous fluids, oxygen and nursing, a medication search field, two paracetamol entries by route and an empty list of active orders, beneath the patient and monitor" loading="lazy"><figcaption>Treatments are selected while the patient and the monitor remain in view. Separate entries are provided for the intravenous and oral routes of the same drug.</figcaption></figure>

<details class="feature-list">
<summary>All features: treatment and orders</summary>

### Ordering and administration

| Feature | What it allows |
|---|---|
| Catalogue of more than 5,000 FDA-approved drugs | Drugs are located in the RxNorm and openFDA registers and added to the catalogue with their indications, contraindications and warnings. |
| Treatments supplied with physiological effects | 264 treatments are supplied with defined effects on the vital signs: 204 combinations of drug and route, 16 intravenous fluids, 13 forms of oxygen therapy and 31 nursing interventions. |
| Intravenous fluids | Sixteen fluids are provided, and the rate of infusion is specified. |
| Oxygen therapy | Thirteen forms of oxygen therapy are provided. |
| Nursing interventions | Thirty-one interventions are provided. |
| Complete prescription | Dose, unit, route and frequency are specified, with seven routes available. |
| Urgency | The priority of an order is stated, including an immediate bolus. |
| Additional instructions | Written instructions can be added to an order. |
| Expected effect | The effect, onset and peak can be reviewed before ordering. |
| Separate administration | An order is given to the patient only after it is administered. |
| Discontinuation | A treatment in progress can be stopped. |
| Active orders | Current orders are listed with their status. |

### Physiological effects

| Feature | What it allows |
|---|---|
| Time course of treatment | Each effect has an onset, a peak and a duration. |
| Effects on vital signs | Heart rate, blood pressure, respiration and oxygen saturation can be altered. |
| Dose dependence | The effect of some treatments varies with the dose. |
| Combined treatments | The effects of several active treatments are applied together. |
| Display of active treatments | Treatments that are acting are shown on the monitor. |

### Safety and assessment

| Feature | What it allows |
|---|---|
| Contraindication warning | A warning is displayed when a treatment is contraindicated in the case. |
| High-alert medication | A reminder to verify dose and route is displayed. |
| Points for treatment | A value defined for the case can be assigned to an order. |
| Feedback on decisions | Comments can be provided for treatments ordered and for expected treatments that were omitted. |
| Protected marking scheme | The scheme is withheld from learners until the session ends. |

</details>

## Debriefing and feedback

Debriefing is the structured reflection that follows a simulated encounter. An omitted examination, or a delay between an abnormal finding and an intervention, can be identified and discussed. The aim is to relate a decision to the information available when it was made.

<figure class="shot"><img src="assets/debrief.jpg" alt="Rohy reflective discussion after a simulated case" loading="lazy"><figcaption>The discussion is conducted with a separate simulated tutor by voice or in writing. The case summary, notes and transcript remain accessible.</figcaption></figure>

<details class="feature-list">
<summary>All features: debriefing and feedback</summary>

### Discussion of the case

| Feature | What it allows |
|---|---|
| Simulated tutor | The case is discussed with a person separate from the patient and the clinical team. |
| Spoken or written discussion | Reflection can take place by voice, hands-free or in writing. |
| Reference to the learner's actions | The record of the encounter can be made available to the tutor, so that questions relate to what was done. |
| Learner's own record | The learner can consult the actions performed when this is permitted for the case. |
| Transcript | The discussion can be read afterwards. |
| Private notes | Notes are written and saved automatically during the discussion. |
| Time of access | The discussion can be opened after the case or at any time, as specified by the author. |
| Automatic opening | The discussion is opened at the end of the case unless the room has been switched off. |
| Return to the patient | The learner can move from the discussion back to the patient's room. |

### Case summary

| Feature | What it allows |
|---|---|
| Patient overview | Demographics, medication, allergies and initial vital signs are summarised. |
| Examinations performed | The extent of the physical examination can be reviewed. |
| Results obtained | Laboratory results and imaging studies are listed. |
| Treatments given | The therapeutic decisions of the encounter are listed. |
| Treatment feedback | Comments and total points are presented. |
| Omitted treatments | Expected treatments that were not ordered are disclosed only after the session ends. |

</details>

## Case authoring

A case is constructed in accordance with its learning objectives, which determine the history, findings, course and resources to be provided. The editor allows these elements to be specified without programming. In the interface, case editing is available to administrator accounts.

<details class="feature-list">
<summary>All features: case authoring</summary>

### The case editor

| Feature | What it allows |
|---|---|
| Fourteen-step editor | The parts of a case are written in an ordered sequence. |
| Patient identity | Name, record number, date of birth, age, sex, height, weight and blood type can be specified. |
| Social background | Ethnicity, occupation, primary language, marital status and an emergency contact can be recorded. |
| Allergies | Allergies can be included for consideration in treatment decisions. |
| Language of the case | The language of conversation is selected for each case. |
| Permanent case code | Each case is identified by a code that begins with its language, such as IT-0064. |
| Drafts | Unsaved work is retained and can be resumed or discarded. |
| Version history | Earlier versions can be listed and restored. |
| Duplication | A new case can be developed from an existing one. |
| Visibility and default case | A case can be shown to or hidden from learners, or selected as the default. |
| Course assignment | A course can be assigned from the list of cases. |
| Notice of active sessions | The number of sessions in progress is displayed before a case is edited. |
| Case summary for selection | A short description can be written for the selection screen. |

### Story and behaviour of the patient

| Feature | What it allows |
|---|---|
| Eight patient types | Communication with, for example, an anxious, angry, depressed, confused or non-adherent patient can be practised. |
| Emotional state and cooperation | The affective state of the patient and willingness to cooperate can be specified. |
| Health literacy and pain tolerance | The understanding of health information and the expression of pain can be varied. |
| Communication style | Detailed, brief, tangential or guarded communication can be selected. |
| First sentence | The opening words of the patient are specified by the author. |
| Rules for disclosure | Limits can be set on what the patient may say. |
| Structured or free-text story | The history can be written in clinical fields or as continuous text. |
| Hidden information | Additional pages are disclosed only when the learner asks about their content. |
| Access to records by the patient | The parts of the clinical record that the patient can discuss are selected. |

### Appearance and voice

| Feature | What it allows |
|---|---|
| Gallery of 28 heads | A three-dimensional face can be selected and its framing adjusted. |
| Selection of a voice | A voice can be chosen from the enabled speech engines and tried before saving. |
| Rate and pitch of speech | The rate can be adjusted, as can the pitch of Google voices. |

### Physiology of the case

| Feature | What it allows |
|---|---|
| Initial vital signs | Values can be entered or taken from the scenario. |
| Case-specific alarm limits | Alarm thresholds can be adapted to the patient. |
| Initial cardiac trace | Rhythm, ventricular ectopic beats, wide QRS complexes, T-wave inversion and ST elevation can be specified. |
| Selection of a scenario | A course can be selected from the templates or the repository. |

### Preparation of laboratory results

| Feature | What it allows |
|---|---|
| Search by name or abbreviation | Tests can be found through 62 search shortcuts, such as CBC, LFT or ABG. |
| Thirty-two condition panels | Results typical of conditions such as sepsis or acute kidney injury can be added together. |
| Rapid entry of values | A normal, high, low or critical value, or a complete group of tests, can be added in one step. |
| Plausibility warning | Physiologically unlikely values are identified. |
| Timing of results | Waiting times can be set for a test or the case, or results can be released immediately. |
| Learner preview | Results can be reviewed as they will be displayed to the learner. |
| Range of available tests | Orders can include the full catalogue or be limited to the configured tests. |
| Reuse and bulk removal | Configured tests can be exchanged as a file, and several tests can be deleted together. |

### Preparation of imaging results

| Feature | What it allows |
|---|---|
| Findings and interpretation | A report can be written for any study. |
| Additional studies | Studies not present in the catalogue can be added. |
| Attached images and videos | An image or a video of up to 100 MB can be added to a result. |
| Editable normal report | The standard report can be copied and adapted. |
| Timing and availability | A waiting time can be set for each study, and orders can be limited to the configured studies. |
| Image study library | Images can be searched, inspected and attached to an ordered study. |
| Provenance of images | The source, attribution and conditions of redistribution are displayed. |
| Modification of a normal study | Abnormal findings can replace a complete series or a range of slices. |
| Release of the report | The author determines whether the written report is released to the learner. |
| Identification of unread material | Studies that have not been read by anyone are marked. |

### Preparation of electrocardiograms

| Feature | What it allows |
|---|---|
| Twelve signal patterns | Patterns include atrial fibrillation, heart block, anterior and inferior injury, pericarditis and hyperkalaemia. |
| Prompt and purpose | A task and its learning purpose can be stated. |
| Learner preview of the tracing | The tracing can be reviewed as it will be displayed to the learner. |
| Publication readiness | Items that must be completed before publication are listed. |

### Preparation of pathology material

| Feature | What it allows |
|---|---|
| Specimens, blocks and slides | The structure of the pathological material can be described. |
| Slide library | Slides can be selected from the library or imported from a web address. |
| Gross photographs | Photographs can be added and their scale declared. |
| Scanner calibration | Calibration can be entered or confirmed so that measurements are possible. |
| Learner tasks and hints | Prompts, instructions and hints can be written. |
| Expected diagnosis | Accepted synonyms, required terms and rejected terms can be defined. |
| Regions of interest | Relevant areas can be marked with the required magnification and viewing time, and critical findings identified. |
| Instructor and learner previews | The case can be reviewed from both perspectives. |
| Publication checks | Conditions that prevent publication are reported. |

### Examination, records and treatment

| Feature | What it allows |
|---|---|
| Findings by region and technique | The result of each examination can be specified. |
| Completion with normal findings | One region or the whole body can be completed with normal findings. |
| Heart and lung recordings | Sounds that represent the findings of the case can be uploaded. |
| Clinical records | Past examinations, medication, procedures and notes can be written. |
| Expected and contraindicated treatments | Treatments can be classified in relation to the case. |
| Points, warnings and comments | Assessment information can be written for each treatment. |

### Simulated people

| Feature | What it allows |
|---|---|
| Addition of standard people | The default roles can be added in one step. |
| Adaptation to the case | Name, availability, waiting time and instructions can be changed for a person. |
| Five levels of knowledge | A person can know nothing, a handover, a summary, the history or the whole chart. |
| Knowledge of the diagnosis | Access to the expected diagnosis is determined separately. |
| Knowledge of the learner's actions | Access to the record of the session is determined separately. |

### Rooms and exchange of cases

| Feature | What it allows |
|---|---|
| Selection of rooms | Rooms can be switched on or off in accordance with the objectives. |
| Specialist material | ECG, imaging and pathology material is added in a separate step. |
| Text export | A case can be exported and imported as a text file. |
| Complete case package | A case can be transferred with its images, slides, people and course. |
| Import as a new case | A package from another installation can be imported and is added as a new case. |
| Progress and guidance | Progress is displayed, the work can be cancelled and the next steps are listed. |
| Reuse of media | Media already present on the receiving server are not copied again. |

### Supplied cases

| Feature | What it allows |
|---|---|
| Initial cases | Septic shock, diabetic ketoacidosis, asthma, stroke and ST-elevation myocardial infarction (STEMI) are included in a new installation. |
| STEMI teaching case | A complete example with its own course is provided. |
| Cases in other languages | One case is provided in each of German (anaphylaxis), Spanish (diabetic ketoacidosis) and Italian (stroke). |
| Six additional acute cases | Further cases, such as pulmonary embolism and pulmonary oedema, can be added by an operator. |

</details>

## Courses, cohorts and questionnaires

The educational value of a case depends on its place in a sequence of learning. A course relates cases to learners, materials and assessment, and the group of enrolled learners forms a cohort. Participation can then be followed for the group and for each learner.

<details class="feature-list">
<summary>All features: courses, cohorts and questionnaires</summary>

### Organisation of courses

| Feature | What it allows |
|---|---|
| Course description | A title, description, code, term, dates and learning objectives can be specified by an educator. |
| Assigned cases | Cases can be selected from the library, with a period of availability for each. |
| Co-teachers | Responsibility for a course can be shared with colleagues. |
| Default course | People who register themselves are placed in a selected course. |
| Restricted access | An administrator can limit learners to the cases of their courses, with optional access to the default case. |
| Course agreement | An agreement or information text can be presented to the members. |
| Optional learning measures | Additional measures are enabled separately for each course. |

### Enrolment

| Feature | What it allows |
|---|---|
| Registration code and link | Learners can join with a code or a shared link. |
| Control of the code | A code can be generated, replaced or disabled. |
| Combined registration | An account can be created and a course joined in one process. |
| Enrolment by an educator | Learners can be added individually or in bulk by username or email address, and can be removed. |
| Learner's overview | The courses joined and their agreements can be reviewed. |

<figure class="shot"><img src="assets/screenshots/cohort-reports.webp" alt="Rohy course management with totals for courses, enrolled students and registration codes, a field for a new course and four courses with controls for reports, codes, export and editing" loading="lazy"><figcaption>Enrolment, registration codes and reports are accessible for each course from one list.</figcaption></figure>

### Case materials

| Feature | What it allows |
|---|---|
| Conditional release of lessons | Lessons selected by the author remain closed until conditions in the case have been met. |
| Release after an interval | A number of minutes spent on the case can be required. |
| Release after slide review | The opening of every pathology slide can be required. |
| Visible progress towards release | The learner is shown the remaining time and the slides opened. |

### Case questionnaires

| Feature | What it allows |
|---|---|
| Questions attached to a case | Single-choice, multiple-choice and free-text questions can be written. |
| Three times of administration | A questionnaire can be answered at any time, before and after the materials, or only after them. |
| Graded questionnaires | A score can be calculated from the answers. |
| Feedback after answering | Correct answers and comments on each question are displayed. |
| Change between attempts | The difference in score between the first and second attempt is displayed. |
| Identification of late pre-tests | Answers given after the materials were opened are marked. |
| Export of answers | Answers can be reviewed in the case editor and downloaded as a CSV file, a table format readable by spreadsheet and statistical software. |

### Reports for educators

| Feature | What it allows |
|---|---|
| Course roster | Sessions, attempted and completed cases and last activity are displayed for each learner. |
| Individual activity | The sessions and actions of a learner can be reviewed. |
| Progress grid | The progress of each learner in each case is displayed. |
| Course status | A summary score and the distribution of learners by status are presented. |
| Learners who may need support | Learners who have not started or have become inactive are listed. |
| Attempt and completion | The numbers of assigned, attempted and completed cases are compared. |
| Patterns of study time | Activity is charted over time, by time of day and by day of the week. |
| Frequent actions | The most common actions and objects of activity are charted. |
| Course transition network | The typical sequence of activities in the course is displayed as a network. |
| Selection of learner or session | Charts can be limited to one learner or one session. |
| Live activity | Activity is displayed while it takes place. |
| Completion report | Completion data can be downloaded as a CSV file. |

</details>

## Lessons and surveys

Clinical cases can be complemented by explanatory material and by the views of learners. Lessons provide this material within the same environment, before, during or after an encounter. Surveys allow course evaluation and educational research without a separate system.

<details class="feature-list">
<summary>All features: lessons and surveys</summary>

### Lesson materials

| Feature | What it allows |
|---|---|
| Lesson editor | Lessons can be written by an educator, retained as drafts and published. |
| Expected duration | The time required for a lesson can be indicated. |
| Formatted text | Headings, lists, emphasis, alignment, links and code blocks can be used. |
| Images, videos and files | Media can be uploaded, videos embedded from YouTube or Vimeo, and files attached. |
| Self-check questions | Questions with an explanation can be placed within a lesson. |
| Order of sections | Sections can be rearranged by dragging or with buttons. |
| Cards or list | The display of lessons can be selected by the learner. |
| Completion of lessons | A lesson can be marked as complete, and the number completed is displayed. |
| Access during a case | Lessons can be opened from the encounter or from the menu. |

### Course surveys

| Feature | What it allows |
|---|---|
| Survey editor | Surveys with single-choice, multiple-choice or free-text questions can be written for a course. |
| Anonymous answers | Responses can be collected without identification of the respondent. |
| Compulsory questions | Selected questions can be required. |
| Five answer scales | Agreement in five or seven steps, frequency, quality and yes or no scales are provided. |
| Efficient preparation | Several options can be pasted at once and questions can be duplicated. |
| Publication and withdrawal | A survey can be made available to learners and later withdrawn. |
| Summary and individual responses | Results can be examined for the group and for each response. |
| Export of results | Results can be downloaded as a CSV file. |

</details>

## Learning analytics

Learning analytics is the analysis of recorded activity to study learning. The order of questions, examinations, investigations and treatments can provide information that a final diagnosis does not. In transition network analysis, activities are represented as nodes and the movement from one activity to the next as connections. The methods are explained under [components](components.html#learning-analytics), and their results are descriptive.

<figure class="shot"><img src="assets/screenshots/analytics-network.webp" alt="Rohy analytics with selection by course, case, student and dates, a transition network of clinical activities such as treating, examining and communicating, and a bar chart of centrality" loading="lazy"><figcaption>The network represents transitions between clinical activities in the selected sessions. The accompanying chart describes the position of each activity in the network.</figcaption></figure>

<details class="feature-list">
<summary>All features: learning analytics</summary>

### Selection of data

| Feature | What it allows |
|---|---|
| Selection of records | Analyses can be limited by course, case, learner and dates. |
| Six kinds of sequence | Activity, emotions, locations, gaze targets, typing and voice can be analysed. |
| Unit of analysis | Sequences can be formed for each session or each learner. |
| Grouping of emotions | Estimated emotions can be analysed singly or in groups. |
| Activity overview | Sessions, learners, time on task and the most used resources are summarised. |
| Eleven clinical activities | Individual actions are grouped into activities such as examining, investigating and treating. |
| Defined vocabulary of actions | Ninety-seven kinds of action are defined, with 52 more from the ECG, imaging, pathology and bedside rooms. |

### Transition networks and sequences

| Feature | What it allows |
|---|---|
| Transition network | The movement between learning activities can be examined visually. |
| Four network models | Relative transitions, frequencies, co-occurrence and an attention model are provided. |
| Adjustable network display | Layout, node size, palette, labels and self-loops can be selected, and weak connections hidden. |
| Redefinition of states | Activities can be renamed, merged or excluded. |
| Centrality | The relative importance of activities in the network is presented in charts and a table. |
| Frequency of activities | The occurrence of each activity is charted. |
| Individual sequences | An index plot displays the steps of each sequence. |
| Distribution over time | The proportion of activities at each step is displayed. |

### Patterns, processes and groups

| Feature | What it allows |
|---|---|
| Frequent patterns | Recurring short and long sequences of activity are identified. |
| Process map | The paths taken are displayed by absolute, relative or case count. |
| Simplification of the map | Infrequent paths can be removed with a threshold. |
| Export of the map | The map can be saved as an image or a CSV file. |
| Clusters of behaviour | Similar sequences are grouped by a selected dissimilarity measure and clustering method. |
| Quality of clusters | The separation of the groups is reported. |

### Writing and speaking

| Feature | What it allows |
|---|---|
| Typing process | Speed, pauses, revision and abandoned messages are summarised. |
| Course of one message | The writing of a message can be followed edit by edit. |
| Speaking process | Share of speaking, length of turns, pitch and pauses are summarised. |
| Comparison of typing and voice | Learners, cases and sessions can be compared. |
| Turns in one session | Spoken turns are charted in order. |
| Unmeasurable turns | Turns that could not be measured are counted and excluded. |

### Optional estimates of expression, attention and gaze

These measures are optional and begin only after consent has been given and the camera has been started by the learner. Images are analysed in the browser and are never sent. Summaries of short time windows and the individual numeric samples from which they are calculated are sent to the server and stored. The estimates are not measurements for diagnosis or grading.

<figure class="shot"><img src="assets/gaze-analytics.jpg" alt="Rohy analytics of visual attention across screens during a case" loading="lazy"><figcaption>Estimated visual attention across rooms can be related to events in the case when camera-based sensing has been enabled with consent.</figcaption></figure>

| Feature | What it allows |
|---|---|
| Estimated facial expression | The dominant expression is displayed over time in short windows. |
| Valence and arousal | Estimates are placed on dimensions of pleasantness and activation. |
| Co-occurrence and change | Expressions that occur together, their rate of change and their instability are displayed. |
| Estimated attention | Focus, eye openness and blink rate are displayed. |
| Interruptions of attention | Periods in which the learner looked away or no face was detected are displayed. |
| Attention and expression | Estimated focus can be compared across expressions. |
| Gaze by screen area | Gaze is summarised in nine zones over a miniature of each room and compared across rooms. |
| Five gaze targets | Time directed to the patient, ECG, vital signs, conversation and lesson text is estimated. |
| Comparison of groups and periods | Learners, cases, sessions or parts of one session can be compared. |
| Signal quality | The quality of each window is described, and windows can be filtered by confidence and visibility of the face. |
| Indicator of estimated anxiety | An indicator can be displayed during the case. |
| Heart and breathing rates | Approximate estimates can be obtained for learning feedback only; they are off by default and require a separate choice. |

### Records and exports

| Feature | What it allows |
|---|---|
| Record of learning actions | Each action is listed with its time, person, case, room and object. |
| Record of sessions | Sessions are listed with duration and status. |
| Record of conversations | Messages are listed with speaker, language model and response time. |
| Critical moments | Clinical events and estimated affect can be related to learner actions. |
| Context of each action | Vital signs and estimates at the time of an action can be examined. |
| Context of conversation turns | Turns can be examined with estimated gaze and expression. |
| Learning events with xAPI fields | Events can be exported as a CSV file with the fields of xAPI, a specification for learning records. |
| Complete session export | The record of one complete session can be exported as a CSV file. |
| Fourteen kinds of log export | Each kind of log can be exported as a CSV file, and records of moments, conversation turns and gaze can also be downloaded. |
| Adjustable tables | Columns can be shown, hidden, filtered and searched. |

</details>

## Languages and accessibility

Clinical communication is learned in a particular language, which may differ from the language in which software is used. In Rohy, the language of the interface and the language of the case are selected independently. Written and spoken alternatives are provided so that participation does not depend on one mode of interaction.

<details class="feature-list">
<summary>All features: languages and accessibility</summary>

| Feature | What it allows |
|---|---|
| Eight interface languages | English, German, Spanish, French, Italian, Finnish, Swedish and Kazakh are available. |
| Selection of language | The language can be changed on the sign-in page and from the menu. |
| Initial language | The language in which new users start is set by an administrator. |
| Independent case language | Conversation, speech recognition and voice follow the case and not the interface. |
| Further recognition options | Turkish, Arabic and British English can be selected for speech recognition. |
| Default voice by language | A voice can be selected for each language. |
| Local conventions | Plural forms, numbers and dates follow the selected language. |
| Translated terms of use | The terms can be read in the language of the interface. |
| Alternatives to audio | Transcripts, captions and text entry are provided, and every spoken exchange can be conducted by typing. |
| Labels for screen readers | Buttons, tables and charts carry text labels. |
| Keyboard shortcuts | Tools in the pathology and imaging rooms can be operated from the keyboard. |
| Tablet layout | The arrangement of the screen adapts to tablets. |

</details>

## Users and roles

Learners, educators, reviewers and administrators require different access to cases and records. Permissions are therefore assigned by role, and registration can be adapted to the policy of the institution. User accounts are managed by administrators.

<details class="feature-list">
<summary>All features: users and roles</summary>

### Accounts

| Feature | What it allows |
|---|---|
| Five roles | Guest, student, reviewer, educator and administrator permissions are distinguished. |
| Individual accounts | Accounts can be created, suspended, reactivated and deleted. |
| Removal of personal data | A deleted account and its personal data can be purged. |
| Import of accounts | Accounts can be created from a CSV file or pasted rows, with a template provided. |
| Checked import | Columns are matched to user fields, and errors are shown for each row before accounts are created. |
| Enrolment during import | Imported users can be placed in courses by name or code. |
| Search and filters | Users can be located by role, status and course. |
| Operations on several users | Enrolment, removal, role change, suspension and reactivation can be applied to many accounts. |
| Preview and report | Such an operation can be reviewed before it is run, and its result downloaded. |
| User details | Role, courses, sessions and assigned cases are displayed, and a course can be assigned from the user list. |
| Immediate change of role | A new role takes effect without another sign-in. |

### Registration

| Feature | What it allows |
|---|---|
| Four registration policies | Registration can be open, by invitation, subject to approval or closed. |
| Restriction by email domain | Registration can be limited to addresses from selected domains. |
| Information for applicants | A message can be displayed to people who cannot register. |
| Invitations | A link and a code can be issued with a role and a course. |
| Limits of an invitation | An expiry date and a maximum number of uses can be set, and an invitation can be revoked. |
| Approval queue | Requests for accounts can be accepted or rejected. |

### Profile and security

| Feature | What it allows |
|---|---|
| Personal profile | Personal information and the password can be changed by the user. |
| Required profile fields | The displayed and compulsory fields are selected by an administrator. |
| Password requirements | Requirements are stated and checked while the password is typed. |
| Protection against repeated attempts | An account is locked for a time after five failed sign-ins. |
| Active sign-ins | Current sign-ins can be reviewed and ended by an administrator. |
| Personal language-model settings | Settings stored by a user are applied when that user's sessions start. |

### Several institutions

| Feature | What it allows |
|---|---|
| Separate institutional data | Several institutions can share an installation while their data are kept separate. |
| Management of institutions | Institutions can be created and users moved between them by a platform administrator. |
| Shared and local libraries | Medication and laboratory libraries can contain common and institution-specific entries. |

</details>

## Administration

A simulation platform must be adapted to local curricula, resources and rules. Settings, libraries and supporting tools are provided in the interface, so that routine administration does not require changes to the software. Most functions in this section are available to administrator accounts.

<details class="feature-list">
<summary>All features: administration</summary>

### First use and general settings

| Feature | What it allows |
|---|---|
| Setup checklist | The language model, language, first case, voice, optional capture and access are configured in sequence, and the checklist can be resumed. |
| Introduction for learners | Language and use of speech are selected, the microphone is tested, and permission for camera-based measures is requested. |
| Guided tour | A short introduction to the interface is provided for learners and educators. |
| Settings overview | Settings are grouped by area. |
| Default case | The case presented to learners at sign-in can be selected. |
| Representation of the learner | The name and picture beside the learner's messages can be set. |
| Rules for case packages | Packages can be permitted or refused, with a maximum size. |
| Limits of language-model use | Daily limits of use and cost can be set for each user and the platform. |
| Current use and cost | Requests, active users, use and cost for the day are displayed. |

### Notifications

| Feature | What it allows |
|---|---|
| Do not disturb | All notifications except critical clinical alarms are silenced. |
| Temporary pause | Notifications can be suspended for a selected time. |
| Minimum severity | Notifications below a selected level can be hidden. |
| Selective muting | Individual sources, sound and the banner can be muted separately. |
| Adjustment of alarms | Volume, pitch and the default length of a snooze can be set. |
| Recent notifications | Earlier notifications can be reviewed. |
| Personal choices | Preferences are stored with the account. |

### Clinical libraries

| Feature | What it allows |
|---|---|
| Laboratory library | Tests can be browsed, added, edited, deleted and exchanged as CSV files. |
| Medication library | Medications can be browsed, added, edited, deleted and imported from a list of names. |
| Drug information | Class, indications, contraindications, side effects and boxed warnings can be recorded. |
| Treatments library | The treatments ordered by learners can be edited by educators. |
| Definition of treatment effects | Onset, peak, duration, dose and effect on vital signs can be specified. |
| Pharmacological sources | The source of the data for a treatment can be recorded. |
| External drug lookup | Drugs can be located in the public databases RxNorm and openFDA and added. |
| Deactivation of treatments | A treatment can be withdrawn from use and later restored. |

### Body figures and avatars

| Feature | What it allows |
|---|---|
| Replacement of body figures | The front and back figures of both sexes can be replaced. |
| Adjustment of body regions | Selectable regions can be positioned by dragging. |
| Default avatars and speech | A face, speech rate and pitch can be set for men, women and children. |
| Avatar gallery | All available avatars can be reviewed. |

### Templates of simulated people

| Feature | What it allows |
|---|---|
| Ten standard templates | Two patients, a nurse, a consultant, a relative, a debriefing tutor and four specialists are supplied. |
| Adaptation of templates | Templates can be duplicated and edited, and supplied versions restored. |
| Character and behaviour | Name, role, manner of communication, avatar, voice and instructions can be specified. |
| Separate language model | A different model can be assigned to a person. |
| Default availability | Availability and waiting time can be specified for reuse. |

### Logs, help and support

| Feature | What it allows |
|---|---|
| Six log views | Activity, sessions, system events, conversations, case insights and optional measurements can be reviewed. |
| Combined system log | Events from several sources can be examined and filtered together. |
| Help centre | Twenty-four articles are listed according to role, with release notes and support information. |
| Support information | Technical details can be copied without personal data. |
| Problem reports | A problem can be reported from the application with up to five screenshots. |
| Feature requests and replies | Requests can be submitted, and users can follow their reports and answer questions. |
| Diagnostic display | Details of the model, voice and session can be examined. |
| Inspection of patient instructions | The complete instructions sent to the patient model can be reviewed. |
| Platform statistics | Database statistics, health and live activity can be read through the programming interface. |
| Version and licence | The installed version, licence and third-party notices can be read. |

</details>

## AI models and voices

The conversation depends on a language model, a system that generates text from written instructions. The choice of model affects quality, cost and the transfer of data to external services. Hosted and locally run models are therefore supported, as are local and external speech engines.

<details class="feature-list">
<summary>All features: AI models and voices</summary>

### Language models

| Feature | What it allows |
|---|---|
| Nine provider options | Anthropic, OpenAI, OpenRouter, Groq, Together AI, Azure OpenAI, LM Studio, Ollama and other OpenAI-compatible services can be used. |
| Locally run models | Conversations can be generated through LM Studio or Ollama without an external service. |
| Detection of local models | Models loaded on a local server can be listed. |
| Connection test | The configuration can be verified with a real request. |
| Adjustment of answers | Temperature, which affects variability, and maximum length can be set. |
| General instruction | A common instruction can be added to every conversation. |
| Control of extended reasoning | Extended reasoning can be switched off for faster answers. |
| Separate model for speech | A faster model can be assigned to voice conversations. |
| Control by the server | Provider, model and connection address cannot be changed by the learner's browser. |
| Explanation of errors | Problems with keys, quota, model name and connection are described. |

### Speech engines

| Feature | What it allows |
|---|---|
| Four speech engines | Kokoro, Piper, Google Cloud and OpenAI can be enabled separately or together. |
| Speech produced locally | Kokoro and Piper operate on the institution's own server. |
| Kokoro voices | Twenty-eight English voices are provided, and the engine can operate on another computer. |
| Piper voices | Voices are installed for English, German, Italian, Finnish and Swedish. |
| Google voices | Forty-nine voices are listed in seven languages: English, German, Italian, Finnish, Swedish, French and Spanish. |
| OpenAI voices | Six voices are listed. |
| Test of an engine | Each engine can be tried before use. |
| Record of speech use | The number of characters spoken is reported by engine and period. |
| Check of configured voices | Voices that cannot be played are reported when the server starts. |
| Platform voice setting | Voice interaction can be switched off for the installation. |

### Estimated affect in the conversation

| Feature | What it allows |
|---|---|
| Transfer of estimated affect | When enabled by an administrator, an estimate of the learner's affect can be passed to the simulated patient. |
| Form of the estimate | A calm or anxious indication or the dominant estimated emotion can be selected. |
| Limits of confidence and age | Uncertain or outdated estimates can be excluded. |
| Restriction to local models | The estimate can be limited to language models operated locally. |

</details>

## Privacy, consent and audit

Records of learning are personal data, and some optional measures are particularly sensitive. Consent, limits on retention and an auditable record of administration are therefore supported. Camera images are analysed in the browser and are never sent. Summaries of time windows and the individual numeric samples behind them are sent and stored. The permission of participants and ethical approval remain necessary for research.

<details class="feature-list">
<summary>All features: privacy, consent and audit</summary>

### Consent

| Feature | What it allows |
|---|---|
| Consent before recording | Optional measures record nothing until consent has been given. |
| Withdrawal of consent | Consent can be withdrawn by the learner at any time. |
| Renewed consent | Consent is requested again when new kinds of measure are added. |
| Separate choice for physiological estimates | Heart rate and breathing rate have their own switch and are off by default. |
| Selection of signals | Facial, eye, gaze, posture, lighting, physiological, typing, interaction, discourse and voice measures are enabled separately by an administrator. |
| Limited typing data | Timing and position are recorded by typing measures, without the text. |
| Access to optional records | Administrators determine whether educators and learners can view the records. |

### Personal data and terms of use

| Feature | What it allows |
|---|---|
| Overview of stored measurements | Learners can see how many optional records are stored about them. |
| Deletion by the learner | Optional measurements can be deleted by the person to whom they relate. |
| Accountable export | The name of the person who exported records is included with the export. |
| Protection of credentials | Keys, passwords and tokens are removed from responses and logs. |
| Acceptance of terms | The terms of use must be accepted before entry and can be read without signing in. |
| Versions of the terms | A new version must be accepted again, and the exact accepted text is stored with its date. |
| Management of terms | Terms and translations can be edited, and the number of accounts that accepted them is displayed. |

### Audit and retention

| Feature | What it allows |
|---|---|
| Audit log | Administrative changes are recorded. |
| Detection of alteration | Changes to the audit log can be detected by a check. |
| Record of sign-ins | Successful and failed sign-ins and sign-outs are recorded. |
| Record of settings | Earlier and later values are stored when a setting is changed. |
| Retention of optional measurements | A period in days is set for each institution, and expired measurements are deleted daily. |
| Retention of other records | Periods can be set for sign-in logs, sessions, superseded terms and registration requests. |
| Deletion of old activity logs | Logs past a selected age can be deleted by command, after a trial that deletes nothing. |

</details>

## Installation, updating and operations

Control over the installation allows an institution to determine where its teaching and research data are held. Rohy can be operated on one computer, an institutional server or a site without internet access. The procedures are described in the guides to [installation](docs/INSTALL.html), [updating](docs/UPDATING.html) and [deployment](docs/DEPLOY.html). The source code is available in the [GitHub repository](https://github.com/mohsaqr/rohySimulator).

<details class="feature-list">
<summary>All features: installation, updating and operations</summary>

### Installation

| Feature | What it allows |
|---|---|
| Published container image | Rohy can be installed with Docker without building the software. |
| Build from source | Containers can be built from the source code. |
| Single-computer installation | The platform can be installed without administrator rights on the computer. |
| Linux server installation | The service and web server are configured by the installation procedure. |
| Installation without internet access | A complete bundle can be prepared for an isolated computer. |
| Preliminary server check | The suitability of a server can be examined before installation. |
| Protected first access | The first administrator can be created from the configuration, and initial registration can require a setup token. |
| Local network certificates | Certificates for encrypted access on a local network can be generated. |
| Starter teaching material | Imaging and pathology archives can be downloaded or installed from a local copy. |

### Updating and recovery

| Feature | What it allows |
|---|---|
| Update command | A new version can be installed after a copy of the data has been made. |
| Protection against data loss | An update that would delete data is stopped unless explicitly permitted. |
| Reversal of an update | The earlier version can be restored after a failed update. |
| Automatic database update | The structure of the SQLite database is updated at start, after the database file has been copied. |
| Scheduled backups | Dated backups are made, checked and thinned automatically. |
| Verification of the installation | An installed server can be checked by a command. |

### Operation

| Feature | What it allows |
|---|---|
| Health checks | The state of the server and the plug-in rooms can be monitored. |
| Structured logs | Each request carries an identifier, and slow database operations are reported. |
| Request limits | The rate of requests is limited for each user and address. |
| Account recovery | A locked account can be unlocked from the command line. |
| Global control of optional measures | Optional measures can be switched off for the whole installation. |

</details>

## Integration and plug-ins

Specialised teaching material and research data may need to be combined with other systems. Rohy can be extended with rooms supplied as plug-ins, which are separate parts of the software that share the case and its record. Documented interfaces and standard formats allow data and translations to be exchanged.

<details class="feature-list">
<summary>All features: integration and plug-ins</summary>

### Plug-in rooms

| Feature | What it allows |
|---|---|
| Four supplied plug-in rooms | The ECG, imaging, pathology and bedside rooms are provided in this form, and further rooms can be added. |
| Dedicated case editors | A plug-in can provide an editor for its own material. |
| Common settings | The settings of plug-ins are managed in one place. |
| Separate content server | Teaching material can be read from another server. |
| Rules for slide import | Import by link can be permitted, refused or limited to named servers, with a maximum size and accepted formats. |
| Conversion of slides | Magnification, tile size and image quality can be configured. |
| Management of imported slides | Imported slides can be listed, removed and corrected for calibration. |
| Background import | An import continues in the background and can be cancelled. |

### Interfaces and formats

| Feature | What it allows |
|---|---|
| Documented programming interface | A machine-readable description in the OpenAPI format is supplied for developers. |
| Search of clinical catalogues | Laboratory tests, medications and codes can be searched by other software. |
| Session record | The actions of a session can be read by administrators as an account, a summary or a timeline, or downloaded as a data file. |
| Exchange of translations | Translations can be exported and imported for review in XLIFF, a standard translation format. |
| Detection of untranslated text | A test language identifies text that has not been translated. |

</details>
