---
out: components.html
key: components
title: "Components of Rohy"
description: "Speech, animated avatars, optional gaze and affect estimation, and the analysis of clinical activity in Rohy."
lead: "A component provides a function shared by several clinical modules. Speech and animated avatars are used during the encounter. Recorded activity is used for reflection and research."
---

## Spoken interaction

Listening to a patient's account can be practised with the written transcript hidden. Speech is recognised in the browser in the language of the case. A case written in German, for example, is conducted in German regardless of the interface language.

In turn-based conversation, the beginning and end of each utterance are indicated by the learner. In hands-free mode, a pause ends a turn. The microphone is reopened after each reply, and the speaker can be interrupted. A transcript is retained in both modes. Cases can also be conducted entirely in writing.

Speech is synthesised locally by Kokoro or Piper, or through services provided by OpenAI or Google. A voice is assigned to each role so that speakers can be distinguished. If the selected voice is unavailable, the failure is reported.

## Embodied avatars

An avatar is a visual representation of a simulated participant. The patient and other roles are represented by animated three-dimensional heads. Lip movements are synchronised with speech. When camera-based interaction is enabled, the avatar's gaze can be directed towards the learner and, during alarms, towards the monitor.

<figure class="shot"><img src="assets/room-3d.jpg" alt="Rohy embodied virtual patient beside the vital-signs monitor" loading="lazy"><figcaption>The patient's replies are spoken by the avatar while vital signs are displayed on the monitor.</figcaption></figure>

## Gaze and affect sensing

Oyon is an optional component used to estimate gaze and affect from camera images. Gaze describes the direction of visual attention. Affect is described in terms of valence, from unpleasant to pleasant, and arousal, from low to high activation. Estimates based on facial expression require interpretation in context.

Capture begins only after explicit consent has been given and the learner has started it. It can be stopped at any time. Consent can be withdrawn and the sensing data deleted by the learner. Research use requires ethical approval and the permission of participants. These data are intended for research and formative reflection and are excluded from grading and other consequential decisions.

Images are processed in the browser. Camera frames and facial landmarks remain on the device. What is retained is numeric: observations aggregated over time windows of ten seconds by default, together with the individual samples from which each window was computed. A confidence value and the proportion of time without a detected face are supplied for each window.

<figure class="shot"><img src="assets/affect-analytics.jpg" alt="Rohy affect analytics with emotion co-occurrence map, emotion heat strip and valence-arousal plane" loading="lazy"><figcaption>The distribution of eight facial expressions is shown over time. Each observation window is also represented by its estimated valence and arousal.</figcaption></figure>

Gaze can be related to areas of the screen and to events in the case. For example, the estimated location of gaze at the onset of an alarm can be examined. Estimates of heart rate and breathing rate require separate consent and are labelled for learning feedback only.

<figure class="shot"><img src="assets/gaze-analytics.jpg" alt="Rohy gaze analytics with screen zones and gaze maps by screen" loading="lazy"><figcaption>The distribution of gaze is summarised for each room. Observations can be compared across learners, cases and sessions.</figcaption></figure>

## Learning analytics

Learning analytics is the analysis of recorded activity to study learning. In Rohy, an event is a dated action associated with a learner, case and room. Requesting an investigation and opening its result are recorded as separate events.

In transition network analysis, events are grouped into activities such as examination, investigation and treatment. Each activity is represented by a node. A connection between nodes represents a transition from one activity to the next. Its weight indicates how often that transition occurred.

<figure class="shot"><img src="assets/tna-clusters.jpg" alt="Rohy learning analytics with transition networks and clusters of learners" loading="lazy"><figcaption>Sessions with similar sequences of activity can be grouped into clusters and compared using their transition networks.</figcaption></figure>

Networks can be constructed for an individual session, a learner or a class. Timelines, process maps and recurring sequences provide additional views of the recorded activity. The results are descriptive. Their interpretation depends on the learning objectives of the case. No grade is assigned by the analysis. Session data can be exported for further study.
