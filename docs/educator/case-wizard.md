# Authoring a case (wizard)

The step-by-step case wizard builds a complete clinical case: patient,
presentation, vitals, labs, imaging, exam findings, treatments and agents.

Open **Settings → Cases**, then create a new case or edit an existing one to
enter the wizard. You can jump between steps freely using the step strip; the
draft auto-saves and shows a last-saved time.

In the app, the **New Case** and **Edit** buttons are shown to admins. An
educator's tab reads **Select Case** and lists the cases to run.

## The steps

The wizard has fourteen steps. The **Plugins** step is hidden when no
installed plugin has an editor. They are, in order:

1. **Demographics**: patient name, age, gender, weight, height/BMI, the
   identity fields the simulated patient uses, and the **Case language**. The
   case language is the language the patient and agents speak and the
   language speech recognition listens in, whatever language the learner's
   interface uses. You choose it when you create the case, and it cannot be
   changed afterwards.
2. **Avatar & Voice**: the patient's 3D head, its framing and its voice. See
   [Agent personas](/educator/agents) for how voice precedence works.
3. **Story**: the case description and the patient's system prompt: who they
   are, their symptoms, history and personality. This is the narrative the
   patient agent speaks from.
4. **Scenario**: the keyframed vitals/state timeline. You can start from a
   built-in or public template. See [Scenario timelines](/educator/scenarios).
5. **Vitals**: the patient's starting vitals (HR, SpO₂, RR, temp, BP,
   EtCO₂). When a scenario is set, its first keyframe defines these; the
   wizard flags when manual vitals differ from the scenario's first frame.
6. **Labs**: the lab results the case exposes when a trainee orders them.
7. **Radiology & diagnostics**: imaging studies and their findings.
8. **Exam**: physical examination findings by system.
9. **Records**: the clinical record: chief complaint, present illness, risk
   factors, differential, management plan and structured history. History
   fields written here mirror into the canonical clinical record the runtime
   reads.
10. **Treatments**: the treatments available for this case and their
    configured effects.
11. **Agents**: the personas attached to the case, such as the patient, the
    discussant and a consultant. Edit a persona from here to open the
    [Agent persona editor](/educator/agents).
12. **Plugins**: material for plugin rooms such as Pathology, the ECG and
    PACS. The step appears only when an installed plugin has an editor.
    For the heart by ultrasound, see [An echo study](#an-echo-study).
13. **Rooms**: which rooms learners get on this case. See
    [Choosing the rooms](#choosing-the-rooms).
14. **Course**: when the course materials open, which lessons wait for the
    case, and the case's questionnaires. See
    [Course materials and questionnaires](/educator/course-and-questionnaires).

::: tip
You do not have to fill every step before saving. Author the demographics,
story and scenario first, run the case yourself, then return to refine labs,
imaging, exam and treatments.
:::

## An echo study

In the **Plugins** step, open **Echo case editor**. You describe the heart, and
a beating preview shows what the learner will see.

1. Switch on **This case has an echo study**. Until it is on, learners do not
   see the Echo room. A normal heart is a study too.
2. Describe the heart: how much the left ventricle ejects, walls that move
   less, fluid around the heart, strain of the right ventricle, valve disease.
   What you leave out is normal. The heart rate and rhythm are set here as
   well; they do not follow the patient monitor.
3. Compare **Set** and **Measured** beside the preview. The second is measured
   in the heart as it is drawn.
4. Choose what the learner may use: whether Doppler is offered, and whether
   the picture quality is fixed.
5. Write the expected findings and your notes under **For the teacher**.
   Learners never receive this part.
6. Wait for **Ready for learners**, choose **Done**, and save the case.

Some findings cannot occur together, for example a high ejection fraction with
half the wall standing still. The editor then says so and the room stays
closed until the heart can be shown.

::: warning Not for a closed-book examination
The picture is drawn in the learner's browser, so the description of the heart
is sent there. No screen shows it, but a learner who opens the browser's
developer tools can read it.
:::

## Choosing the rooms

A case has one examination room. Under **Examination room** in the **Rooms**
step, choose one:

- **Physical examination (default)**: the body-map **Examination** room.
- **3D Bedside**: the immersive 3D room, in place of the Examination room.
  It is offered only when the Bedside package is installed.
- **None**: no examination room on this case.

A case never has both. A case saved before this choice existed, with Bedside
switched on, now has Bedside and no Examination room.

Every other room is on by default, and you can switch any of them off except
**Patient**, where the case is played. A case built around the history and a
set of slides, for example, can keep Patient and Pathology and switch off
everything else.

A room you switch off is hidden and locked for learners:

- It has no tab in the room bar and cannot be entered.
- The server refuses its actions. Lab and imaging orders, examination
  findings and the debrief conversation all answer with an error.
- Anything configured for it is kept. Switching the room back on restores it
  unchanged.

It also changes two things elsewhere:

- **The on-call phone.** The phone is on every case. A specialist whose rooms
  are all off is still listed, but does not answer: the call rings and ends
  with "No answer". The radiologist answers while either Radiology or PACS is
  on.
- **End & Debrief.** With the **Consultant** room off, End & Debrief ends the
  case and opens the case summary. A **Case summary** button then reopens it.

A plugin room such as Pathology also needs material to appear: switching it
on does not show an empty room. A session that is already running keeps the
rooms it started with.

## Quick start with persona defaults

The wizard can pre-fill a worked example (a 62-year-old angina presentation)
across demographics, story, vitals and records. Use it to see how a complete
case is shaped, then edit it into your own scenario.

## Templates

The **Scenario** step offers built-in deterioration/recovery templates plus
any public custom scenarios shared in your tenant. Picking a template seeds
the timeline; you can then edit keyframes. See
[Scenario timelines](/educator/scenarios).

## After authoring

- Assign the case to a class. See [Assigning cases](/educator/assigning-cases).
- A running session freezes the case at start time, so edits you make to a
  case stay out of a session already in progress
  ([Case snapshot in the glossary](/reference/glossary)).

## Reference

- API: [cases endpoints](/reference/api/cases)
- Glossary: [Case, Scenario / timeline, Agent / persona](/reference/glossary)
