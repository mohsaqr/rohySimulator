---
out: whats-new.html
key: whats-new
title: "Changes in Rohy 3.1"
description: "Changes to simulated consultations, case design, recording of learner activity and installation in Rohy 3.1, with a history of earlier releases."
lead: "Rohy 3.1 was released on 1 November 2026. The changes described here include updates through December 2026."
---

## Clinical encounters

In the built-in cases, the diagnosis is withheld from the simulated patient. It must be inferred from the history, examination and investigations. A pathologist, cardiologist, radiologist or laboratory specialist can be consulted by telephone or in writing from any room.

In the optional hands-free mode, a pause ends a spoken turn and the patient can be interrupted. The language of conversation and speech recognition is determined by the case. The interface is available in English, German, Spanish, Italian, Finnish, Swedish, French and Kazakh.

## Case design and teaching

The available rooms and the information available to each simulated role are specified by the case author. Physical examination can be conducted at the three-dimensional bedside, in the examination room or omitted. Access to the expected diagnosis and management is disabled by default.

Lessons can be withheld until an attempt has been made. Questionnaires and tests can be attached to a case. Earlier versions can be restored, and cases can be exchanged between installations with their media and course materials.

## Research data

The timing of typing and measurements of spoken turns can be examined alongside other events in the session. Speech recordings are discarded after measurement. The sequence of activities can be studied by [transition network analysis](components.html#learning-analytics).

Camera-based sensing must be enabled for the course by the educator. Consent and initiation by the learner are required. Estimates of heart rate and breathing are disabled by default and require separate consent. Recorded sensing data can be deleted by the learner.

## Installation and documentation

[Installation](docs/INSTALL.html) was tested on a single computer, on a Linux server, with Docker and at sites without internet access. Two security audits were conducted, the second by nine independent reviewers. Regression tests were added for the reported findings. In a load test with 30 learners, 96,390 requests were served without an error.

The [documentation](docs/index.html) was checked against the implementation. A summary of the [licence and permitted uses](docs/licence.html) was added.

## Earlier releases

**April 2026, version 1.0.** The first public release provided written interviews, a patient monitor, a case editor and accounts for several institutions on one server. Sessions were preserved across page reloads.

**May 2026, version 2.0.** Speech, animated patients, additional simulated roles and separate rooms were introduced. Actions were recorded for subsequent review. Camera-based estimates of affect were added.

**May to July 2026, versions 2.3 to 2.8.** Courses, classes, enrolment codes, completion reports, lessons and surveys were added. Gaze could be analysed by room. With consent, a patient's responses could be adapted to the learner's apparent affect.

**July to September 2026, version 2.9.** Workstations for radiology, pathology and twelve-lead electrocardiography were added. The session record was made available to the discussant.

**September to October 2026, version 3.0.** The three-dimensional bedside, on-call telephone and case packages were introduced. The available rooms and information supplied to each role could be specified for each case.

The [changelog](https://github.com/mohsaqr/rohySimulator/blob/main/CHANGELOG.md) records individual changes by release.
