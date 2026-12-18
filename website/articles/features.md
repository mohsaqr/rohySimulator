---
out: features.html
key: features
title: "Rohy Features: Simulation-Based Learning of Clinical Reasoning"
description: "How Rohy supports the learning of clinical reasoning: history taking, communication, prioritisation under deterioration, interpretation of diagnostic evidence, reflection, learning design and research on clinical learning."
eyebrow: "Features"
headline: "Simulation-based learning of <span class="accent">clinical reasoning.</span>"
lead: "How the simulator supports history taking, communication, prioritisation, interpretation, reflection, learning design and research."
---

Rohy is a virtual patient simulator, that is, an interactive simulation of a clinical encounter in which the learner assumes the role of the clinician responsible for the patient. The simulation is designed for the learning of clinical reasoning: the process by which information is gathered, hypotheses are formed and tested, evidence is interpreted and decisions on management are made. Because the encounter is simulated, this process can be practised repeatedly, without risk to patients, and with consequences that follow from the decisions taken. An overview of the project is provided on the [Rohy page](index.html).

<figure class="shot"><img src="assets/room-3d.jpg" alt="Rohy bedside view with a virtual patient describing chest pain and a vital-signs monitor" loading="lazy"><figcaption><strong>A simulated encounter.</strong> A patient presenting with acute chest pain describes the symptoms in lay terms and relates them to a family history of cardiac death. The vital signs on the monitor indicate tachycardia and borderline oxygen saturation. From this point the history, the examination, the investigations and the management are left to the learner.</figcaption></figure>

## Clinical reasoning as the object of practice

In many case-based formats the relevant findings are presented to the learner in advance, and the task is reduced to the recognition of a diagnosis. In Rohy no finding is given before it is sought. The history must be elicited, the examination must be performed, and investigations must be selected, requested and interpreted, so that the diagnosis has to be constructed from evidence gathered by the learner. The completeness, order and timing of this process are therefore part of what is practised and of what can subsequently be reviewed.

## History taking and professional communication

The patient is simulated by a language model instructed to respond as a patient would: in lay language, with concerns and emotions, and without knowledge of the diagnosis. Information is disclosed only in response to appropriate questions, which allows history taking to be practised as a communicative skill rather than read from a case description.

Clinical work also involves communication with colleagues and relatives. A nurse, a consultant, a relative and on-call specialists can therefore be included in a case. The knowledge of each of these roles is set by the educator, from no knowledge of the case to access to the full record. When a consultant is given no prior knowledge, the case can be judged only on what the learner reports, which enables the presentation of a case, the request for advice and the escalation of care to be practised as distinct skills.

## Prioritisation under clinical deterioration

<figure class="shot"><img src="assets/patient-room.jpg" alt="Rohy patient room with conversation and vital-signs monitor" loading="lazy"><figcaption><strong>The patient and the monitor.</strong> The conversation with the patient takes place beside a monitor on which the vital signs are continuously updated, so that history taking and the observation of clinical status proceed together.</figcaption></figure>

The patient's condition is governed by a scenario, that is, a predefined course over time that is altered by the management given. Without appropriate treatment the patient deteriorates, and appropriate treatment changes the trajectory. Vital signs and alarms are displayed as on a clinical monitor. Decisions must therefore be prioritised under time pressure, and the sequence in which assessment and treatment are undertaken carries consequences, as it does in clinical practice. The course of a case can also be modified by an instructor during the session, which allows the level of challenge to be adapted to the learner.

## Interpretation of diagnostic evidence

<figure class="shot"><img src="assets/ecg-workstation.jpg" alt="Rohy twelve-lead electrocardiogram interpretation workstation" loading="lazy"><figcaption><strong>Electrocardiogram interpretation.</strong> A twelve-lead recording is provided for reading with calipers, rather than accompanied by its report, so that the interpretation is performed by the learner.</figcaption></figure>

The results of investigations are provided as primary material wherever possible. Electrocardiograms are read and measured, radiological images are reviewed and measured, and histopathology slides are examined at different magnifications. Laboratory results are returned with reference ranges after realistic delays. Interpretation is thereby trained in the context of a patient whose management depends on it, rather than as an isolated exercise in pattern recognition.

## Reflection after the case

<figure class="shot"><img src="assets/debrief.jpg" alt="Rohy reflective discussion after a simulated case" loading="lazy"><figcaption><strong>Reflection on the case.</strong> A discussion of the learner's decisions follows the encounter and is based on the record of what was asked, examined, ordered and given.</figcaption></figure>

In simulation-based education, much of the learning is attributed to the structured reflection that follows the encounter, commonly termed debriefing. In Rohy this reflection is guided by a discussant to whom the complete record of the session is provided. Omissions, the order of decisions and the reasoning behind them can thus be examined alongside the final diagnosis, which allows the reflection to address the process of reasoning and not only its outcome.

## Learning design

Cases are written by educators with a structured editor, which enables the patient, the findings, the course of the illness and the roles involved to be aligned with the intended learning outcomes of a curriculum. Cases can be organised into courses for cohorts of learners, combined with pre- and post-tests, and followed by learning materials that are released only after the case has been attempted, so that the encounter precedes instruction. Each case can be delivered in the language of the learners, and cases can be exchanged between institutions. Individual sessions and cohort reports are made available to educators for formative feedback.

## Research on clinical learning

Every action taken during a session is recorded with its time and context. Sessions can therefore be analysed as sequences of reasoning steps rather than as final answers alone, which enables the study of how clinical reasoning unfolds, how it differs between learners and groups, and how it changes with instruction. Analyses of sequences, transition networks and process maps are provided for this purpose.

<figure class="shot"><img src="assets/gaze-analytics.jpg" alt="Rohy analytics of visual attention across screens during a case" loading="lazy"><figcaption><strong>Attention during a case.</strong> With the learner's consent, the distribution of visual attention across the patient, examination, laboratory, radiology and reflection screens is summarised, which allows the allocation of attention during clinical reasoning to be studied.</figcaption></figure>

Optional camera-based measures of attention and affect can be added for research. They are never collected automatically: they are enabled only after the learner has given explicit consent, capture begins only when the learner starts it, and the learner can stop it, withdraw consent and delete the recorded data at any time. Their use in research requires ethical approval and the permission of the participants.

<div class="callout">

**Privacy by design.** Camera images are processed in the learner's browser and are neither stored nor transmitted; only aggregate measures are retained. Rohy is installed on the institution's own server, so that all learner data remain under institutional control.

</div>

## Availability and licence

Rohy is provided free of charge for research, teaching, personal learning and non-profit use under the [Carm Research License](docs/license.html) and the [Rohy Additional Permission](docs/license.html). Installation is described in the [installation guide](docs/INSTALL.html). All use of Rohy, especially the collection and analysis of camera, gaze, affect and physiological data, requires the consent of the persons concerned, the required permissions, respect for ethics and privacy, and compliance with applicable law.
