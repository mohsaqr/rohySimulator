# Agent personas

An **agent** is an LLM-driven character with its own identity, system prompt,
voice, avatar and behaviour. The simulated patient, the debrief discussant, a
consultant and a nurse are all agents. You edit them in the full-page **Agent
persona editor**, reachable from the **Agents** step of the
[case wizard](/educator/case-wizard) or from **Settings → Agents**.

## Agent types

The editor supports these types:

| Type | Role |
|---|---|
| **Patient** | The simulated patient persona |
| **Discussant** | The case debrief tutor (post-case discussion) |
| **Nurse** | Bedside nursing staff |
| **Consultant** | Specialist physicians |
| **Family member** | Patient family members |
| **Pharmacist** | Pharmacy consultation |
| **Technician** | Lab / radiology technicians |
| **Pathologist** | On-call specialist who discusses the case's pathology |
| **Cardiologist** | On-call specialist who discusses the case's ECGs |
| **Radiologist** | On-call specialist who discusses the case's imaging |
| **Laboratory specialist** | On-call specialist who discusses the case's laboratory results |
| **Other** | Custom agent type |

The four on-call specialists are reached through the on-call phone. Each one
is briefed with the findings of its own room only, never the patient's story
or the diagnosis.

## What you configure

The editor groups every concern on one page:

- **Identity**: name and role title.
- **Avatar**: the 3D head used when this agent speaks.
- **Voice**: the speaking voice (preview it in the editor).
- **System prompt**: the instructions that define who the agent is and how
  it behaves. For a patient this is the case story; for a discussant it is
  how the debrief is run.
- `Dos` / `Don'ts` **and behaviour**: communication style
  (**Professional**, **Educational**, **Emotional**, **Concise**) and
  conversational constraints.
- **LLM override**: leave on **Use Platform Default**, or override the
  provider (**OpenAI**, **Anthropic**, **OpenRouter**, **Custom Endpoint**),
  model, key, temperature and maximum tokens for this persona. The server
  resolves the model in the order agent → session → platform.
- **Patient record access**: checkboxes for History (OBTAINED), Physical
  Exam (EXAMINED), Tests Elicited (ELICITED), Observations (NOTED), Orders
  (ORDERED), Administered, Changes (CHANGED) and Communication (EXPRESSED).
  The choice is saved with the persona, but it does not currently change
  what the agent is told. Use the case's knowledge setting below for that.
- **Context filter**: **Full Context**, **History Only**, **Vitals Only** or
  **Minimal**. This is a legacy setting. It applies only to an agent that has
  no stored knowledge setting. The shipped nurse, consultant, family member,
  discussant and specialist personas all have one.
- **Unlock trigger** (discussant only): **After case ends (debrief)** or
  **Always available**.

## What an agent knows about the case

Set this per case. In the wizard's **Agents** step, edit an agent and use
**What this agent knows about the case**. The server builds the agent's
prompt from it before the conversation starts:

- **Knows**: **Nothing** (the learner must present the case), **A shift
  handover**, **A brief summary**, **The history**, or **The whole chart**.
  The server builds the first two itself, so the learner's browser cannot
  widen them.
- **Also give it the expected diagnosis**: adds the authored diagnosis,
  treatment plan and learning objectives. It is off for every persona by
  default and needs the whole chart.
- **Tell it what the learner has done**: the record of orders, examinations
  and treatments in this session, read from the server.

## Voice precedence

An agent's voice is resolved in this order: the voice set for it on the
case, then the voice on the persona, then the platform's default voice for
the case language. A configured voice is played exactly as configured. If
its engine is unavailable, the agent reports an error and Rohy does not
substitute another voice. A per-case patient voice never reaches the
discussant. If a voice sounds wrong, check the case's voice before the
persona's.

## Defaults

Built-in (`is_default`) personas can be reset to their shipped definition
from the editor. The reset round-trips through a dedicated server endpoint so
the canonical defaults stay the single source of truth. Your custom personas
are unaffected.

## Reference

- API: [agents endpoints](/reference/api/agents)
- Glossary: [Agent / persona, Case snapshot](/reference/glossary)
- Author the case around the persona:
  [case wizard](/educator/case-wizard)
