---
out: scenarios.html
key: scenarios
title: "Evolving, gamified clinical scenarios: stability, instability and crisis"
description: "Evolving clinical scenarios in Rohy: a virtual patient passes through stages of stability, instability and crisis while vital signs change, alarms are raised and treatment alters the readings."
lead: "In a high-fidelity evolving scenario, the condition of a virtual patient changes while the encounter is in progress. The patient may fluctuate, pass through stages of stability and instability, and at times be in crisis."
---

Rohy offers a high-fidelity, gamified, escape room-like clinical simulation experience in which learners must recognise and manage a virtual patient whose condition evolves under time pressure. As the scenario unfolds, vital signs change, alarms are triggered, investigation results are delayed, and treatment effects can be observed in real time. Much like an escape room, learners must solve a sequence of clinical challenges, gather the right information, prioritise decisions and deliver appropriate treatment before time runs out. Additionally, Rohy incorporates emotional analytics to capture and understand students' emotional reactions and interactions during the simulation, enabling their learning experiences to be better scaffolded and supported. Developed as part of the CRETIC project, Rohy aims to make clinical reasoning more engaging, interactive and emotionally responsive while safely replicating the urgency, complexity and decision-making demands of real emergency care.

## What is an evolving clinical scenario?

The condition of a patient is seldom fixed. It may fluctuate, improve, or evolve naturally through stages of stability and instability, and it may at times reach a crisis. In Rohy, a *scenario* is a planned course of such changes in heart rate, blood pressure, breathing, oxygen saturation and cardiac rhythm, attached to a simulated case. The condition of the patient then depends on the time that has elapsed and on the treatment given.

Such scenarios are relevant to teaching because a change in condition must be recognised from a trend and not from a single reading. A stable period may precede instability, and a crisis may follow or resolve. History taking, examination, investigation and treatment compete for the same limited time, and when a decision is delayed, the next assessment is made in a patient whose condition has moved on. The recognition of instability, prioritisation under time pressure and the consequences of delay can therefore be practised without risk to a patient.

## The CRETIC project

Rohy is developed within the [CRETIC project](https://uefconnect.uef.fi/en/cretic-optimizing-clinical-reasoning-in-time-critical-scenarios-a-data-driven-multimodal-approach/), led by [Sonsoles López-Pernas](https://sonsoles.me) and funded by the Research Council of Finland. The project concerns clinical reasoning in time-critical situations, and gamified experiences such as escape rooms are among the forms of learning it introduces.

## How the evolving condition is modelled

A scenario consists of a timeline divided into *stages*. Each stage specifies a time and the state of the patient at that time: vital signs, cardiac rhythm and features of the electrocardiogram (ECG), such as ST-segment elevation, premature ventricular contractions or a wide QRS complex. The supplied scenarios contain four stages each.

Between two stages, heart rate, blood pressure, respiratory rate and oxygen saturation are recalculated every second by linear interpolation, that is, by a constant rate of change from one stage to the next. These signs therefore change together. ST-segment deviation is also changed gradually, whereas rhythm and ectopic beats change when a stage is reached. Temperature and end-tidal carbon dioxide, the concentration of carbon dioxide at the end of expiration, are not interpolated. They take the values of the final stage when it is reached. The course is thus determined by the prepared timeline and is not predicted by a statistical model.

The learner sees the result on the patient monitor as numerical values and moving waveforms. A small random variation is added to the values, so that a trend must be distinguished from ordinary fluctuation. The course continues while the learner works in another room, such as the laboratory. The patient's answers can also reflect the change, because the recorded vital signs are supplied to the simulated conversation.

<figure class="shot"><img src="assets/scenarios/start.jpg" alt="Rohy patient room seven seconds into a case of acute chest pain: the patient describes heavy chest pain, and the monitor reads heart rate 94, oxygen saturation 95%, blood pressure 152/93 and respiratory rate 20" loading="lazy"><figcaption>A case of acute chest pain on arrival. The patient reports the pain in conversation while the monitor shows the readings against which later changes are recognised.</figcaption></figure>

### Alarms during instability and crisis

While the monitor is displayed, an alarm is raised when a vital sign crosses its limit. The default limits are listed below. Different limits can be specified for a case.

| Vital sign | Lower limit | Upper limit |
|---|---:|---:|
| Heart rate (beats per minute) | 50 | 120 |
| Oxygen saturation (%) | 90 | None |
| Systolic pressure (mmHg) | 90 | 180 |
| Diastolic pressure (mmHg) | 50 | 110 |
| Respiratory rate (breaths per minute) | 8 | 30 |
| Temperature (°C) | 36 | 38.5 |
| End-tidal carbon dioxide (mmHg) | 30 | 50 |

More extreme values, such as an oxygen saturation below 85% or a systolic pressure below 70 mmHg, raise a critical alarm. A critical alarm remains until it is acknowledged, even if the value recovers. Alarms can be acknowledged or postponed by the learner. An acknowledged alarm is still listed as abnormal while the value remains outside its limits.

<figure class="shot"><img src="assets/scenarios/late.jpg" alt="Rohy monitor during cardiogenic shock: heart rate 132, oxygen saturation 86%, blood pressure 76/48, respiratory rate 31, ectopic beats on the ECG and five alarm warnings for low saturation, high heart rate, high respiratory rate and low systolic and diastolic pressure" loading="lazy"><figcaption>The same patient about ninety seconds later, after a scenario of cardiogenic shock was started and moved to its second stage. Five alarms have been raised, and each can be acknowledged or postponed.</figcaption></figure>

## Sixteen evolving clinical scenarios

Fifteen of the supplied scenarios lead from a stable or unstable presentation towards a crisis, and one describes recovery. The values in the table are those of the first and last stages, without treatment. Blood pressure is given in mmHg.

| Scenario | Duration | Course |
|---|---:|---|
| Septic shock | 40 min | Heart rate rises from 95 to 145, pressure falls from 110/70 to 60/25 and saturation from 94% to 80%. |
| ST-elevation myocardial infarction (STEMI) | 40 min | Pressure rises from 125/82 to 145/95, then falls to 70/45, with ST elevation and ectopic beats. |
| Hypertensive crisis | 45 min | Pressure rises from 130/85 to 240/150 and heart rate from 75 to 115. |
| Progressive respiratory failure | 30 min | Saturation falls from 93% to 78% as respiratory rate rises from 24 to 38. |
| Recovery after resuscitation | 30 min | Pressure rises from 65/35 to 110/70 and saturation from 75% to 96%. |
| Anaphylactic shock | 10 min | Heart rate rises from 85 to 150, pressure falls from 120/80 to 60/35 and saturation from 98% to 80%. |
| Diabetic ketoacidosis | 45 min | Respiratory rate rises from 22 to 38 and pressure falls from 110/70 to 80/45. |
| Acute ischaemic stroke | 30 min | Pressure rises from 160/95 to 210/120 as heart rate falls from 78 to 58. |
| Pulmonary embolism | 25 min | Saturation falls from 97% to 78%, pressure from 125/80 to 75/45, and heart rate rises from 85 to 145. |
| Upper gastrointestinal bleeding | 40 min | Heart rate rises from 90 to 150 and pressure falls from 120/80 to 70/50, with saturation largely preserved. |
| Exacerbation of chronic obstructive pulmonary disease | 35 min | Saturation falls from 90% to 78%; respiratory rate rises from 22 to 32, then falls to 12 with exhaustion. |
| Severe hypoglycaemia | 15 min | Heart rate rises from 95 to 140; pressure rises to 140/95, then falls to 90/55. |
| Complete heart block | 20 min | Heart rate falls from 75 to 32 and pressure from 125/80 to 70/40, with a wide QRS complex. |
| Atrial fibrillation with rapid ventricular response | 30 min | Heart rate rises from 145 to 180 and pressure falls from 130/85 to 80/50. |
| Opioid overdose | 15 min | Respiratory rate falls from 10 to 2, saturation from 92% to 60% and heart rate from 65 to 45. |
| Acute pulmonary oedema | 35 min | Saturation falls from 94% to 75%; pressure rises from 160/100 to 175/110, then falls to 140/90. |

## Worked example: from instability to crisis in septic shock

The septic shock scenario begins with a heart rate of 95, a blood pressure of 110/70 mmHg, a respiratory rate of 20, an oxygen saturation of 94% and a temperature of 38.5 °C. The temperature lies at its default upper alarm limit, and the other values are within their limits.

At 15 minutes, the heart rate is 115, the pressure 90/50 and the saturation 90%. Pressure and saturation are then at their lower limits, and further alarms can be expected from about this time. Midway, at 20 minutes, the calculated heart rate is 122, the pressure 83/45, the saturation 88% and the respiratory rate 28. At 40 minutes, the heart rate is 145, the pressure 60/25, the respiratory rate 36 and the saturation 80%. The temperature is then 39.8 °C. The trends in heart rate, pressure and saturation are thus visible before their limits are reached, which allows deterioration to be recognised before these alarms are raised.

## How treatment changes the course

Medications, intravenous fluids, oxygen and nursing interventions are ordered and then given. A treatment can have a specified effect on heart rate, blood pressure, respiratory rate, oxygen saturation or temperature. Some treatments, such as antibiotics, have no immediate effect on these signs. The effect develops during an onset period, is maintained and then declines. Oxygen is continuous and retains its effect after onset. For dose-dependent medications, the effect is scaled to the dose, up to twice the reference effect. The effects of simultaneous treatments are added.

The combined effect is added to the values of the scenario at that moment. For example, a 1,000 ml bolus of normal saline raises systolic pressure by up to 15 mmHg and lowers heart rate by up to 10. Its full effect is reached after 10 minutes and maintained until 30 minutes. If the bolus is given at 15 minutes in the septic shock scenario, a systolic pressure of about 85 is displayed at 30 minutes, compared with 70 without treatment. At 40 minutes, the values are about 75 and 60.

<figure class="shot"><img src="assets/scenarios/order.jpg" alt="Rohy order entry with a norepinephrine order form: dose 0.1 mcg/kg/min, intravenous route, and expected effects of heart rate +5 and blood pressure +30/+20 with onset at one minute and peak at three minutes" loading="lazy"><figcaption>An order for norepinephrine during the shock stage. The dose, route and urgency are specified, and the expected effect on the vital signs is stated with its onset and peak.</figcaption></figure>

Treatment does not stop or reverse the timeline. The improvement is observed against an illness that continues to progress, and a temporary response can be distinguished from recovery. When no treatment is given, the prepared course is completed and the values of the final stage are maintained. A course of recovery can be started separately by an administrator.

## Control of an evolving scenario during a session

A scenario can begin automatically when the case is loaded or be started manually. The simulation can be paused by the learner from the monitor, which stops the case clock and the scenario together. The remaining controls are available to administrator accounts only. They allow the scenario to be paused separately, resumed or stopped, and a stage to be selected so that its values are applied at once.

<figure class="shot"><img src="assets/scenarios/controls.jpg" alt="Rohy simulator controls showing the cardiogenic shock scenario with three stages, pump failure begins, shock deepens and response to inotropes and revascularisation, the second stage active, beside the monitor and its alarms" loading="lazy"><figcaption>The stages of the cardiogenic shock scenario as displayed to an administrator, with the second stage active. The scenario can be paused, stopped or moved to another stage from this panel.</figcaption></figure>

Individual vital signs, rhythm and ECG features can also be adjusted manually. A tracked manual change is retained while the rest of the scenario continues. In addition, a new trend can be created during the session by specifying target values for heart rate, saturation and blood pressure and an interval of 1 to 60 minutes. The speed of a running scenario is not adjustable. The pace is set beforehand through the duration.

## Preparing and sharing scenarios

Scenarios are prepared with administrator accounts and attached to a case in the case editor. A supplied scenario can be stretched or compressed to between 5 minutes and 2 hours, with the proportions of its stages preserved. Up to eight alternative courses can be attached to the same patient, for example deterioration and recovery. Alternative courses never start automatically.

New scenarios are written stage by stage. They are stored in a repository, where they can be searched, duplicated, exported and imported, and classified by clinical category and language. A scenario can be kept private or shared with other users of the same institution. Editing a supplied scenario creates a copy, so the original is preserved. The procedure is described in the [guide to scenario timelines](docs/educator/scenarios.html).


## Debriefing and research on the response to instability

The course of a session is recorded with times. The record includes vital signs when they change by a set amount while the monitor is displayed, alarms with the value and limit concerned, the acknowledgement of alarms, and the ordering and administration of treatments. The start of a scenario, its interruption and the selection of a stage are also recorded.

In the debriefing, the sequence of the learner's actions can be made available to the simulated tutor, so that the discussion can address the reasoning behind them. Expected treatments that were not ordered can be reported after the session has ended, if they were specified for the case. For research, intervals such as the time from an alarm to its acknowledgement, or from the first abnormal value to treatment, can be derived from the recorded times. These intervals are not reported as ready-made scores, and their interpretation depends on the design of the case.

The related functions are listed under [features](features.html#scenarios-and-deterioration), and the monitor, laboratory and other parts of the simulator are described under [modules](modules.html). Examples of complete emergency cases are presented in the [walkthrough of acute cases](docs/tutorials/walkthrough-acute-cases.html). Rohy is intended for education and research and is not intended for patient care.
