---
out: architecture.html
key: architecture
title: "Architecture of Rohy"
description: "The components of Rohy, the AI virtual patient simulator, and the reason for each: clinical rooms, the simulator, AI characters, speech, case authoring, the classroom, the record of a session and its analysis."
lead: "Rohy is divided into components, each of which answers for one part of a simulated clinical encounter. The components are shown in one figure, and the reason for each is given below."
---

## Organisation of a session

A session is the work of one learner on one clinical case. The case is presented in rooms, one for each clinical activity: the history is taken in the patient room, the patient is examined in the examination room, and investigations are requested in the laboratory and in radiology. Three components serve every room. The simulator maintains the condition of the patient, the agents are the AI characters that speak for the patient and for the other clinical roles, and the voice component allows the encounter to be conducted in speech.

Three further components stand beside the session. A case is written in case authoring, it is given to a group of learners through the classroom, and the learner's expression of emotion and direction of gaze can be estimated by Oyon, an optional component that requires consent. Beneath the session, every action is entered in the logs, the logs are examined through two analytics dashboards, and the platform provides what all components share, such as accounts and languages.

<figure class="wide"><a href="assets/architecture/rohy-architecture.html" target="_blank" rel="noopener"><img src="assets/rohy-architecture.png" alt="Diagram of the components of Rohy. Nine rooms, the simulator, the agents and the voice component lie inside a session. Case authoring, the classroom and Oyon stand beside it. The logs, two analytics dashboards and the platform lie beneath it." loading="lazy"></a><figcaption><strong>The components of Rohy and the parts within each.</strong> Thick arrows run between components and thin arrows within one. A heavy border marks the part that does the central work of its component. In the <a href="assets/architecture/rohy-architecture.html" target="_blank" rel="noopener">navigable figure</a>, each component can be opened to read what it and its parts are for, and three requests can be followed through the system step by step.</figcaption></figure>

## Three decisions behind the design

A virtual patient is a computer simulation of a clinical encounter in which information is gathered and decisions are taken by the learner. When the patient is played by a large language model, any question can be asked in the learner's own words. Three properties of a scripted case are lost in the same step: the patient said only what the author intended, the clinical condition was consistent, and the actions of the learner could be enumerated. Each of these properties is restored in Rohy by a separate component.

Language is separated from the condition of the patient. The language model speaks for the characters of a case and decides nothing about the patient's body. The vital signs are supplied by the simulator, which follows the scenario, that is, the course of the illness written by the author, and they are told to the characters as facts. What the patient says can therefore agree with what the monitor shows.

The knowledge of each character is bounded. For each character the author decides how much of the case is known, from nothing beyond what the learner tells it to the whole chart, and decides separately whether the diagnosis is known. A consultant can thus be allowed to read the results without being told the answer. Limiting what a character knows is more dependable than instructing it to keep a secret.

The session is treated as evidence. Every action is recorded with the room, the time and the vital signs of the patient at that moment, because an action can be interpreted only against the condition in which it was taken. Oxygen given at a saturation of 85% and at 97% is the same action and a different decision.

## Components and the reason for each

The session is composed of the rooms and of the three components that serve them.

| Component | What it provides, and why it is separate |
|---|---|
| Rooms | The patient room, examination, laboratory, radiology and a debrief room. Clinical work consists of distinct activities, each with its own instruments. A room for each allows the location of the learner, and the order of the visits, to be observed as part of the process. |
| Specialist rooms | A three-dimensional bedside, a 12-lead ECG, a pathology slide viewer and a workstation for medical images. Specialised viewers are not required by every case, and are therefore added only to the cases that need them. |
| Simulator | The vital signs over time, determined by the scenario and by the treatments given, with a monitor and its alarms. The condition of the patient has to be consistent and open to inspection by the author, and decisions are given visible consequences. |
| Agents | The characters of a case: the patient, a nurse, a consultant, a relative, specialists on call and a debrief tutor. Free conversation requires a language model, and a language model requires limits, which are set for each character by the author. |
| Voice, sound and avatars | Recognition of the learner's speech, a voice and a talking avatar for each character, subtitles, alarms, and heart and lung sounds. History taking is a spoken skill, and auscultation and alarms are heard and not read. |

The remaining components surround the session: they supply the case, place it in a course, and keep and analyse the record.

| Component | What it provides, and why it is separate |
|---|---|
| Case authoring | A guided sequence in which the patient, the scenario, the findings, the results and the characters are written. The case is the unit of teaching and of exchange between institutions. A learner works on the case as it was when the session started, so that a later correction alters neither the session nor the meaning of its record. |
| Classroom | Courses joined with a code, the assignment of cases, lessons, questionnaires and class reports. A simulation is used within a course, and access, sequence and oversight belong to the teacher and not to the case. |
| Oyon (optional) | Estimates of the expression of emotion and of the direction of gaze from the camera, after consent. Affect and attention are part of the learning process, yet video is sensitive: the camera image is not stored, and only the measurements derived from it are kept. |
| Logs | A record of every action with its room, its time and the vital signs of the patient. One record serves the debrief, the analytics and accountability. |
| Platform analytics | The recorded actions examined as sequences: frequencies, time on task, transition networks, recurring patterns and groups of similar sessions. The order of actions and the transitions between them are not visible in an outcome score. |
| Real-time analytics | The measurements of emotion and gaze over the course of a session. Continuously measured signals differ from discrete actions in grain and in method, and are therefore analysed apart. |
| Platform | Accounts, roles and institutions, the languages of the interface and the protection of data. Concerns shared by every component are settled once. |

## Relations between the components

Four relations carry most of the design. The current vital signs are reported by the simulator to the agents, which allows the patient and the nurse to speak in agreement with the monitor. Language is conditioned on the condition of the patient and never the reverse.

The results of laboratory tests and imaging become available only after their turnaround time, that is, the interval between an order and its result. Waiting and the setting of priorities are part of clinical reasoning, and they can be practised only if a result cannot be read at once.

The same findings are presented in the examination room and at the three-dimensional bedside. The fidelity of the presentation can thereby be changed without the case being rewritten.

The record of the encounter is supplied by the logs to the tutor of the debrief room. Debriefing is a guided reflection on a simulated experience. By default the tutor is therefore unavailable until the case has ended, and the learner's decisions are questioned without being graded.

## Limits of the design

The simulator follows rules written by the author. A treatment has a set effect over time, and neither pharmacokinetics nor interactions between treatments are represented. This suffices for the recognition of a deteriorating patient and for the response to it, and it is not a model of human physiology.

Bounding the knowledge of a character governs what can be disclosed and not the quality of what is said. A reply may still be clinically inaccurate or out of character. The analytics describe the process of a session and are not measures of competence, and estimates of emotion and gaze from a camera require interpretation in context. The classroom has no synchronous mode: the activity of a class can be followed by the teacher, but a session cannot be entered or directed while it runs. The architecture is a description of a design and is not evidence that learning is improved.

The rooms are described in the [room guide](rooms.html), speech, avatars and analytics under [components](components.html), and the full list of functions under [features](features.html).
