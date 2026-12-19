---
out: whats-new.html
key: whats-new
title: "What is new in Rohy 3.1 · release history of the virtual patient simulator"
description: "The changes in Rohy 3.1 for learners, educators, researchers and institutions, and the development of the virtual patient simulator since its first public release in April 2026."
eyebrow: "Release history"
headline: "What is new in Rohy 3.1"
lead: "Rohy 3.1 was released on 1 November 2026 and updated through December 2026. The changes are summarised by the users whom they concern, followed by an outline of the development of the simulator since its first public release."
---

## Changes in Rohy 3.1

### For learners

The interface is provided in eight languages: English, German, Spanish, Italian, Finnish, Swedish, French and Kazakh. The language of a case determines the language of the patient, of the other simulated roles and of speech recognition.

A telephone is available in every room, through which a pathologist, a cardiologist, a radiologist or a laboratory specialist can be consulted by voice or in writing. The specialists answer as colleagues would and leave the diagnosis to the learner.

Conversation by speech can be conducted without pressing a button: a short pause ends the learner's turn, and the patient can be interrupted. This mode is a preference of the learner and is off by default.

The built-in cases no longer disclose the diagnosis to the simulated patient, so that the diagnosis is reached by the learner rather than volunteered by the patient.

### For educators

The rooms of each case are chosen by its author. A room that has been switched off is hidden from the learner and is also refused by the server. For each case one form of examination is chosen: the examination room, the three-dimensional bedside, or none.

What each simulated role knows about the case is set per case: nothing, a handover, a summary, the history or the complete record. Access to the expected diagnosis and management is a separate setting, which is off by default.

Cases can be exchanged between installations as packages that contain the case, its media and, where required, its course. Course lessons can remain closed until the case has been attempted, and questionnaires, including tests before and after the case, can be attached to a case. Earlier versions of a case are kept and can be restored.

### For researchers

Typing and speech are recorded as analysable signals: the process of writing, and measurements of each spoken turn. Both can be analysed with the other events of a session by transition network analysis.

Camera-based sensing is enabled for a course by its teacher, and is used only after the learner has given consent and started it. Measures of heart rate and breathing are a separate preference that is off by default. Of speech, only measurements are stored and the recording is discarded. Learners can delete their own recorded data.

### For institutions

Two security audits were conducted, the second by nine independent reviewers, and every finding was corrected with a test that prevents its return. In a load test with 30 learners, 96,390 requests were served without an error.

Installation is described for a single computer, a Linux server, Docker and sites without internet access, and each path was tested. A published Docker image permits installation within minutes. The installers generate the first administrator's password, and an installation outside Docker accepts connections only from the server itself until it is configured otherwise.

### Documentation and website

About sixty pages of the documentation were checked against the code and corrected, and a plain-language summary of the licence was added. The website was rewritten as one site, in one layout, that holds the description of the simulator, its features, modules, components and rooms, an explained gallery of screenshots, and the complete documentation for learners, educators, administrators and developers.

### Licence

Rohy is distributed under the Carm Research License v1.5 with the Rohy Additional Permission. Non-commercial hosting and the addition of cases, content and modules are free; modification of the core code requires prior notification; commercial use, integration into another product and rebranding require a written licence. All use requires consent, the required permissions and compliance with applicable law. The terms are given in full on the [licence page](docs/licence.html).

## Development since the first release

**Version 1.0 (April 2026).** A virtual patient interviewed in writing, a basic monitor, a single room, sessions preserved across reloading, a case editor, and accounts for several institutions on one server.

**Version 2.0 (May 2026).** Speech and animated patients; further simulated roles, namely a nurse, a consultant, a family member and a discussant for the reflection after the case; separate rooms for the parts of clinical work; the physiological monitor; the recording of every action; and camera-based measures of affect.

**Versions 2.3 to 2.5 (May to July 2026).** Courses and classes managed by teachers, with enrolment codes, rosters and completion reports; the documentation; and measures of gaze, analysed by room.

**Versions 2.7 and 2.8 (July 2026).** A patient that can respond to the apparent affect of the learner, optional and dependent on consent; lessons and surveys within courses; six interface languages; and control of registration.

**Version 2.9 (July to September 2026).** Instruments for reading clinical media: a reading room for radiological images, a viewer for pathology slides and a twelve-lead electrocardiogram workstation. The discussant began to receive the complete record of the encounter.

**Version 3.0 (September to October 2026).** The three-dimensional bedside, French and Kazakh, the on-call telephone, the knowledge setting for each role, the choice of rooms per case, case packages, and the two security audits.

**Version 3.1 (November to December 2026).** Conversation without a button, cases that leave the diagnosis to the learner, tested installation, the revised documentation and website, and the present licence.

Every change is listed in the [changelog](https://github.com/mohsaqr/rohySimulator/blob/main/CHANGELOG.md) and on the [releases page](https://github.com/mohsaqr/rohySimulator/releases).
