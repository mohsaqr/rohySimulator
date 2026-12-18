---
out: components.html
key: components
title: "Rohy Components: Speech, Embodied Avatars, Gaze and Affect Sensing, and Learning Analytics"
description: "The components on which the Rohy virtual patient simulator is built: spoken interaction, embodied avatars, consent-based gaze and affect sensing in the browser, and learning analytics of clinical reasoning."
eyebrow: "Components"
headline: "The components on which <span class="accent">the modules are built.</span>"
lead: "Spoken interaction, embodied avatars, consent-based gaze and affect sensing, and learning analytics."
---

The modules of Rohy, described on the [modules page](modules.html), are built on a small number of shared components. Speech and embodied avatars provide the communicative channel through which the patient and the other clinical roles are encountered. Gaze and affect sensing provide an optional record of the learner's attention and emotional state during the case, collected only with the learner's consent and only when started by the learner. Learning analytics transform the record of a session into representations of the reasoning process that can be reviewed by educators and studied by researchers. Each component is used across all modules, so that, for example, the gaze of a learner can be related to the monitor, the ECG or the patient within the same session.

## Spoken interaction

Clinical communication is conducted predominantly in speech, and the reading of a written transcript differs from listening to a patient. Spoken interaction is therefore provided as an alternative to text for the patient and for the other clinical roles. Speech is recognised in the learner's browser, in the language of the case rather than the language of the interface, so that a case authored in German is conducted in German whatever the learner's interface settings. In the turn-based mode, each utterance is started and ended explicitly; in the hands-free mode, a turn is ended by a pause, the microphone is reopened after each reply, and the speaker can be interrupted, which allows conversation to proceed at a natural pace. In voice mode the written transcript is hidden by default, so that the learner listens rather than reads, although the full conversation is recorded in either case.

Replies are synthesised as speech by voice engines hosted on the institution's server (Kokoro and Piper) or by cloud services (OpenAI and Google). A voice is assigned to each role, which allows the patient, the nurse, the consultant and a relative to be distinguished by voice as well as by content. A configured voice is used exactly as configured: when it cannot be produced, the failure is reported rather than replaced by a different voice. Every case can also be conducted in text, so that spoken interaction remains an addition and not a requirement.

## Embodied avatars

The patient and the other roles are represented by animated three-dimensional heads, with lip movement synchronised to the synthesised speech. When the optional camera component is enabled, the gaze of the avatar is directed toward the learner, and during alarms toward the monitor. Embodiment provides a nonverbal presence in the encounter and allows the patient to be addressed as a person rather than as a text interface.

<figure class="shot"><img src="assets/room-3d.jpg" alt="Rohy embodied virtual patient beside the vital-signs monitor" loading="lazy"><figcaption><strong>An embodied patient.</strong> The patient is represented by an animated head that speaks the replies, beside the live monitor.</figcaption></figure>

## Gaze and affect sensing

Gaze and affect sensing (the Oyon component) is optional, and no data are collected automatically. Sensing is enabled only after the learner has given explicit consent, and capture begins only when the learner starts it; it can be stopped by the learner at any time. Without consent, nothing is recorded. The component is intended exclusively for research and formative reflection, and may be used for research only when the researchers have obtained the required ethical approval and the permission of the participants. It is not intended for grading or for any consequential decision about a learner. The learner can withdraw consent at any time and can delete all sensing data stored under the learner's account without the involvement of staff; the erasure of other personal data is carried out by an administrator on request.

<div class="callout">

**Privacy by architecture.** All inference from the camera is performed in the learner's browser. Raw camera frames and facial landmarks never leave the device, and raw frames are rejected by the server. Only aggregate observations over time windows (ten seconds by default) are retained, and only for sessions in which consent has been given.

</div>

For each window, the following are estimated: the distribution of eight facial expressions of emotion (anger, contempt, disgust, fear, happiness, neutrality, sadness and surprise), valence and arousal, attention and engagement, and the point of gaze on the screen. Gaze is related to areas of interest such as the patient's face, the conversation, the ECG trace and the vital signs, which allows the allocation of visual attention to be examined in relation to the clinical events of the case, for example where a learner was looking when an alarm was raised. Rough estimates of heart rate and breathing rate from the camera image require a separate consent; these are labelled as estimates for learning feedback only and not as physiological measurements. Each window carries a confidence value and the proportion of time in which no face was detected, so that unreliable windows can be excluded before conclusions are drawn.

<figure class="shot"><img src="assets/affect-analytics.jpg" alt="Rohy affect analytics with emotion co-occurrence map, emotion heat strip and valence-arousal plane" loading="lazy"><figcaption><strong>Affect analytics.</strong> The co-occurrence of eight facial expressions, their distribution over the course of a session, and the position of each window on the plane of valence and arousal.</figcaption></figure>

<figure class="shot"><img src="assets/gaze-analytics.jpg" alt="Rohy gaze analytics with screen zones and gaze maps by screen" loading="lazy"><figcaption><strong>Gaze analytics.</strong> The share of gaze per screen zone, gaze centroids per time window, and separate gaze maps for the patient, examination, laboratory, radiology and debriefing screens.</figcaption></figure>

The aggregated observations are presented by learner, by case and by session, and can be compared between learners and groups.

## Learning analytics

Every action taken during a session is recorded as an event with its time, room, case and learner: questions asked, examinations performed, investigations ordered and viewed, treatments given, alarms raised and acknowledged, and movements between rooms. The record of a session is thereby a sequence of reasoning steps, which allows the process of clinical reasoning to be analysed and not only its outcome.

Transition network analysis is used as the principal representation of this process. Events are first grouped into clinically meaningful states, among them communicating, examining, assessing, investigating, treating, monitoring and reflecting. A network is then constructed in which the nodes are these states and the edges are the transitions between them, weighted by their frequency. Weak edges are pruned so that the dominant course through a case is visible, centrality measures identify the states through which most paths pass, and state frequencies describe how often each state occurred. Networks can be built for a class, for a single learner or for a single session, which allows the course taken by an individual to be compared with that of the class and the point at which it diverged to be identified.

<figure class="shot"><img src="assets/tna-clusters.jpg" alt="Rohy learning analytics with transition networks and clusters of learners" loading="lazy"><figcaption><strong>Process analysis.</strong> Transition networks and clusters of learners describe the different courses taken through a case.</figcaption></figure>

Further views are provided for activity over time, frequent patterns, process maps, clusters of learners with similar sequences, attention, affect and gaze, and for comparison between sessions and groups. The analytics are descriptive: no automated assessment is performed and no grade is assigned, and a frequent transition is interpreted against the intended course of the case. Session data can be exported for analysis in external software.
