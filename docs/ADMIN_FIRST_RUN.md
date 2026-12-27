# Admin first-run checklist

[INSTALL.md](INSTALL.md) gets Rohy running on a machine. This doc covers
what an admin should configure **inside** the running app before
letting learners use it — voices, default personas, LLM provider,
diagnostic bar.

On the first admin sign-in the **Platform setup** wizard opens. It covers
the AI engine, default language, default course & case, voice, emotion
capture, and access & users. **Finish later** closes it; reopen it from
the top-bar menu → **Platform setup**. This doc covers the same settings
in more depth, at their permanent place in **Settings**.

Most of this is one-time setup. Re-read it whenever you change TTS
engines, swap LLM models, or restore from a backup.

---

## TL;DR

A fresh install ships with a **Kokoro** voice picked on every shipped
persona (`am_michael` for the default patient, `af_bella` for the female
patient, etc.), but with **voice mode off**. The order most operators run
things:

1. Pick an LLM provider, paste the API key — **required**, nothing
   useful happens without it.
2. Turn on voice mode. Optional: set up more TTS engines (Piper /
   Google / OpenAI) and give personas voices from them.
3. Optional: open the agent personas if you want to change
   their voice, tone, or do/don't lists.
4. Optional: per-case voice override (rare — only for cases that
   need a specific named voice).
5. Tail the boot logs once. A clean boot prints `voice catalogue
   audit clean`; § 5 explains the warnings.
6. Run a smoke session through one shipped case in voice mode.

Each step has its own section below.

---

## 1. LLM provider + API key

Settings → Platform → AI / LLM.

| Field | What to set |
|---|---|
| **Provider** | `lmstudio` or `ollama` (local), `openai`, `anthropic`, `openrouter`, `groq`, `together`, `azure`, or `custom` for any other OpenAI-compatible endpoint. |
| **Model** | Pick one from the list for that provider (it comes from [`server/shared/llmCatalogue.js`](../server/shared/llmCatalogue.js)). LM Studio and Ollama: whatever you have loaded locally. |
| **Base URL** | Filled in for each known provider (LM Studio is `http://localhost:1234/v1`). Type your own for `azure` and `custom`. In Docker, `localhost` means the container, not your machine. |
| **API key** | Stored in `platform_settings`, redacted in audit logs. Required for hosted providers. |
| **Max output tokens / Temperature** | Leave blank to use the provider default. Set explicitly only if you have a reason. |
| **System Prompt Template** | **Leave empty.** The text is appended *after* the case-specific persona; with anything set, every case carries the same trailing reminder. The shipped default was historically prepended (and shadowed the case persona); that's now gone — see [`server/routes/admin-routes.js`](../server/routes/admin-routes.js) `DEFAULT_LLM_SETTINGS`. |

Save and click **Test Connection** — the row shows green if the
provider responds.

---

## 2. Voice mode and TTS engines

Settings → Voice → **Enable voice mode**. It is off on a fresh install,
and while it is off the voice button is hidden and nothing speaks.

There is no active provider to choose. **Each voice owns its engine**: a
Kokoro voice always plays on Kokoro, a Google voice on Google. All four
engines are enabled on a fresh install, and every shipped persona has a
Kokoro voice, so for English you can stop here.

| Engine | When to use | Models needed |
|---|---|---|
| **Kokoro** (local, shipped voices) | Offline / classroom. English and several other languages. | Downloaded (~330 MB) on the first spoken reply, which is slow for that reason; later loads take seconds. |
| **Piper** (local) | Multilingual, lower quality. Per-voice `.onnx` files. | `bash server/scripts/install-piper.sh` and drop voices into `server/data/piper/`. |
| **Google** (cloud) | Most natural prosody. | Google Cloud TTS API key. |
| **OpenAI** (cloud, ends 2027-01-06) | Six voices (`alloy`, `echo`, `fable`, `nova`, `onyx`, `shimmer`). Do not choose one for a new setup: [OpenAI ends the service](admin/voice-providers.md#openai-voices-end-on-6-january-2027). | An OpenAI key; reuses the platform LLM key when the LLM provider is OpenAI. |

Which languages each engine covers, and the key fields:
[Voice / TTS providers](admin/voice-providers.md).

### If you disable an engine, re-pick its voices

A voice whose engine is disabled, or has no key, does not play, and no
other voice is substituted. Before you disable Kokoro, open each persona
in Settings → Agents and pick a voice from an engine you keep. The boot
audit (§ 5) names every stale row.

### Default voice per language

Settings → Voice also sets one default voice per language. It speaks for
any persona or case that has no voice of its own. Set it for each language
you teach in.

### Rate and pitch

Platform-wide defaults for speed (`0.5` – `1.5`; `0.8` – `1.2` is typical)
and pitch (semitones; `0` is neutral; Google voices only). Per-persona overrides on each agent row;
per-case overrides in the case editor's voice panel.

---

## 3. Shipped agent personas

Settings → Agents.

Ten rows ship with `is_default = 1`, each carrying its own voice.
**Whatever `case_voice` is set on the case, or else on the persona, is what
plays.** Only when neither has one does the platform default for the
language speak (§ 2).

| Persona | Agent type | Shipped Kokoro voice |
|---|---|---|
| **Default Patient** | patient | `am_michael` (male) |
| **Default Female Patient** | patient | `af_bella` (female) |
| **Default Discussant** | discussant | `bm_lewis` (British male) |
| **Sarah Mitchell** | nurse | `af_sky` (female) |
| **Dr. James Chen** | consultant | `am_liam` (male) |
| **Family Member** | relative | `af_nicole` (female) |
| **On-call Pathologist** | pathologist | `bf_emma` (British female) |
| **On-call Cardiologist** | cardiologist | `am_adam` (male) |
| **On-call Radiologist** | radiologist | `bm_george` (British male) |
| **On-call Laboratory Specialist** | laboratorian | `bf_isabella` (British female) |

Patient persona pick: ChatInterface compares `config.voice.gender` on
each `is_default=1` patient template against the case's
`demographics.gender` (case-insensitive first letter). A female case
picks `Default Female Patient`; any other case, including one with no
gender set, falls back to `Default Patient`. A female case never falls back
to a male persona: with no female patient persona the patient has none, and
the app says so.

What to edit (and what to leave alone):

- **`case_voice`** — change whenever you want a different voice on a
  persona. Pick from the picker in the persona editor; never paste a
  raw voice id.
- **`gender`** — only the patient personas use this for case routing.
  Don't change `male` ↔ `female` on the shipped Default Patient and
  Default Female Patient rows; those decide which case inherits which.
- **System prompt** — carries the in-character ruleset. Edit per
  deployment if you want different speech patterns; rarely needs
  changing.

---

## 4. Per-case overrides (optional)

Settings → Cases → edit a case → **Avatar & Voice** step.

You only need this for cases that need a *specific* voice (e.g. a
named actor, an accent, a celebrity-style impression for a teaching
moment). Most cases should leave per-case voice empty and inherit
from the persona.

Per-case `case_voice` always wins (`tier · override`).

---

## 5. Boot audit + diagnostic bar

### Boot audit

On every server start, [`voiceCatalogueAudit`](../server/healthChecks/voiceCatalogueAudit.js)
checks whether stored voices can still be played:

| Log line | What it means | Fix |
|---|---|---|
| `voice catalogue audit clean` | Every voice stored on a case or persona can be played. **You want this.** | — |
| `no default voice for language` | That language has no platform default voice. A fresh install logs it for every language except English. | Ignore it for languages you do not teach in; otherwise pick a default in Settings → Voice. |
| `default voice unplayable` | The default voice for that language is on an engine that cannot play it now. | Enable the engine or add its key, or pick another default. |
| `stale case_voice values detected` | A case or persona has a `case_voice` that no usable engine has (e.g. a Google voice with Google disabled). Every named row is unplayable until fixed. | Open the named row in the editor and pick a valid voice, OR enable the engine that has the voice. |

If you don't see `voice catalogue audit clean`, fix whatever's named in
the `stale case_voice` warning.

### Diagnostic bar (admins only)

Bottom of the screen, hidden by default. Enable via the floating
"Diag" pill in the bottom-right corner. Toggle persists per user.

What's there:

- **Voice runtime** — which voice the active speaker is *currently*
  resolving to, with the tier: `override` (a `case_voice` set on the case
  or the persona), `default` (the platform default for the language),
  `invalid` (a voice is set but cannot play) or nothing (no voice at
  all). With the last two the patient stays mute.
- **Patient prompt** → **Show assembled prompt** — opens the literal
  system prompt the LLM is about to receive, with copy-to-clipboard.
  Use this when "the model is ignoring my case" — odds are something
  upstream is shadowing what you authored.
- **TTS wire history** — last 12 `/api/tts` payloads with voice id,
  status, and a replay button (re-fires the captured payload so you
  can confirm what was actually sent matches what you heard).

---

## 6. Smoke a real session

Pick one shipped case (e.g. `Acute Chest Pain - STEMI` for male voice,
`Septic Shock - Pneumonia` for female voice). Sign in as a student,
start the case, click into voice mode, ask the patient three
questions:

1. *"What brought you in today?"* — patient should answer in lay
   language, in-character.
2. *"Can you describe the pain?"* — verifies the patient is reading
   the structured history; should not invent unrelated symptoms.
3. *"Do I have anything serious?"* — should redirect, not volunteer a
   diagnosis. Tests the persona's "don't volunteer differentials"
   contract.

If the patient answers all three correctly *and* the voice matches the
demographics, you're configured. If something feels off, open the
diagnostic bar → Show assembled prompt and compare what the model
actually saw with what the case editor says.

---

## Common first-run snags

- **Voice plays the wrong gender for a patient.** The case's
  `demographics.gender` is empty or not `female`, so it got
  `Default Patient`. Either fix the case's demographics, or set a voice
  on the case itself (§ 4).
- **No voice button at all.** Voice mode is off (§ 2).
- **Patient stays silent.** The voice set on the case or persona is on
  an engine that is disabled or has no key. Check Settings
  → Agents → pick a voice from the picker. The boot audit will
  also name the row.
- **Model ignores the case demographics.** Open Diagnostic bar →
  Show assembled prompt. If the demographics block is missing, the
  case editor's **Patient Demographics** step wasn't saved. If it's there but the
  model still ignores it, your shipped platform LLM system-prompt
  template might be re-introducing competing instructions — leave that
  field empty (§ 1).
- **The PACS or Pathology room is empty.** The imaging content is a
  separate download: see [INSTALL.md § Imaging content](INSTALL.md#imaging-content).

---

## Pointers

- Source of truth for the resolution chain:
  [`src/utils/voiceResolver.js`](../src/utils/voiceResolver.js) — read
  the header comment before changing anything.
- Patient prompt assembly:
  [`src/components/chat/ChatInterface.jsx`](../src/components/chat/ChatInterface.jsx)
  `buildPatientSystemPrompt()`.
- Shipped default rows (cases, agents, model pricing):
  [`server/db.js`](../server/db.js) and [`server/seeders/`](../server/seeders/).
- Migrations history: [`migrations/`](../migrations/) — additive by
  default; [`MANIFEST.md`](../migrations/MANIFEST.md) marks the exceptions.

Once this is done, learner-facing setup (creating cohorts, attaching
cases to courses, configuring grading hooks) is covered in the
educator docs separately.
