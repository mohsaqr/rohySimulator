Rohy is a virtual patient simulator, that is, an interactive simulation of a clinical encounter in which the learner assumes the role of the clinician responsible for the patient. The simulator is designed for the learning and the study of clinical reasoning: the process by which information is gathered, hypotheses are formed and tested, evidence is interpreted and decisions on management are made. Each encounter is recorded as it unfolds, which allows the same session to serve as a learning activity for the learner, as a source of formative feedback for the educator, and as data for research on how clinical reasoning develops.

Rohy is developed within the [CRETIC project](https://uefconnect.uef.fi/en/cretic-optimizing-clinical-reasoning-in-time-critical-scenarios-a-data-driven-multimodal-approach/) (Optimizing Clinical Reasoning in Time-Critical Scenarios: A Data-Driven Multimodal Approach), led by [Sonsoles López-Pernas](https://sonsoles.me) and funded by the Research Council of Finland. A detailed account of the simulator is provided on the [features page](features.html), its modules are described on the [modules page](modules.html), and the components on which they are built on the [components page](components.html).

<figure class="shot"><img src="assets/patient-room.jpg" alt="Rohy patient room with a virtual patient, the conversation and a vital-signs monitor" loading="lazy"><figcaption><strong>The simulated encounter.</strong> The conversation with the patient takes place beside a monitor on which the vital signs are continuously updated, so that history taking and the observation of clinical status proceed together.</figcaption></figure>

## Rationale

Clinical reasoning is acquired largely through practice with patients. Exposure to acute and time-critical presentations, however, is limited, unevenly distributed between learners and impossible to schedule, and errors in such situations carry risk to patients. Simulation allows these presentations to be encountered deliberately, repeatedly and safely. In many virtual patient formats the dialogue is restricted to predefined questions and the relevant findings are presented in advance. In Rohy the patient is simulated by a language model and responds in open conversation, and no finding is provided before it is sought, so that the diagnosis has to be constructed from evidence gathered by the learner.

## The simulated encounter

A case begins with a patient whose history must be elicited through conversation; the patient responds in lay language and without knowledge of the diagnosis. The patient is examined, investigations are selected and requested, and their results are interpreted from primary material such as electrocardiograms, radiological images and histopathology slides. Management is ordered and takes effect over time. The patient's condition follows a scenario, that is, a predefined course that is altered by the management given, so that untreated patients deteriorate and decisions must be prioritised under time pressure. Nurses, consultants, relatives and on-call specialists can be included, which enables handover, consultation and escalation of care to be practised as part of the same case.

<figure class="shot"><img src="assets/ecg-workstation.jpg" alt="Rohy twelve-lead electrocardiogram interpretation workstation" loading="lazy"><figcaption><strong>Interpretation from primary material.</strong> A twelve-lead electrocardiogram is provided for reading with calipers, rather than accompanied by its report.</figcaption></figure>

The encounter is followed by structured reflection on the case, commonly termed debriefing. The reflection is guided by a discussant to whom the complete record of the session is provided, which allows omissions and the order of decisions to be examined alongside the final diagnosis.

<figure class="shot"><img src="assets/debrief.jpg" alt="Rohy reflective discussion after a simulated case" loading="lazy"><figcaption><strong>Reflection on the case.</strong> The discussion is based on the record of what was asked, examined, ordered and given, and when.</figcaption></figure>

## Use in teaching

Cases are written by educators with a structured editor, which enables each case to be aligned with the intended learning outcomes of a curriculum. Cases can be organised into courses for cohorts of learners, combined with pre- and post-tests, and followed by materials released only after the case has been attempted, so that the encounter precedes instruction. Cases can be delivered in the language of the learners, and the interface is provided in eight languages. Individual sessions and cohort reports are made available to educators for formative feedback, and cases can be exchanged between institutions.

## Use in research

Every action taken during a session is recorded with its time and context. Sessions can therefore be analysed as sequences of reasoning steps rather than as final answers alone, which enables the study of how clinical reasoning unfolds, how it differs between learners and groups, and how it changes with instruction. Optional camera-based measures of attention and affect are never collected automatically: they are enabled only after the learner has given explicit consent, capture begins only when the learner starts it, and the learner can stop it, withdraw consent and delete the recorded data at any time. Their use in research requires ethical approval and the permission of the participants. Camera images are processed in the learner's browser and are neither stored nor transmitted.

<figure class="shot"><img src="assets/tna-clusters.jpg" alt="Rohy learning analytics with transition networks and clusters of learners" loading="lazy"><figcaption><strong>Process analysis of clinical reasoning.</strong> Transition networks and clusters of learners describe how groups of learners move through a case.</figcaption></figure>

## Availability

Rohy is installed on the institution's own server or on a single computer, so that all learner data remain under institutional control. Installation is described in the [installation guide](docs/INSTALL.html). Rohy is provided free of charge for research, teaching, personal learning and non-profit use under the [Carm Research License](docs/licence.html) and the [Rohy Additional Permission](docs/licence.html). A written licence is required for commercial use, integration into another product and rebranding; enquiries are addressed to [saqr@saqr.me](mailto:saqr@saqr.me). All use of Rohy, especially the collection and analysis of camera, gaze, affect and physiological data, requires the consent of the persons concerned, the required permissions, respect for ethics and privacy, and compliance with applicable law.

Rohy is primarily conceptualized and developed by Mohammed Saqr, Professor of Computer Science at the University of Eastern Finland, and co-developed by [Sonsoles López-Pernas](https://sonsoles.me), Academy Fellow at the University of Eastern Finland.

## Further reading

[Features](features.html) · [Modules](modules.html) · [Components](components.html) · [Source code on GitHub](https://github.com/mohsaqr/rohySimulator) · [Documentation](docs/index.html) · [Blog: Rohy, a virtual patient simulator](https://saqr.me/blog/2026/rohy-virtual-patient-simulator/) · [Blog: high-fidelity simulation and multimodal analytics](https://saqr.me/blog/2026/rohy-high-fidelity-simulation-multimodal-analytics/)
