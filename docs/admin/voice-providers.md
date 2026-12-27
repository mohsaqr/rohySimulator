# Voice / TTS providers

Use this page to enable text-to-speech engines, supply their keys, and set
the per-language default voices. The controls are in **Settings → Voice** and require the **admin** role.

There is no platform engine to switch. **Each voice owns its engine**: the
engine is derived from the voice id by exact catalogue membership, so a
Kokoro voice always plays on Kokoro and a Google voice always plays on
Google. Per-character voices are picked in the case editor (the patient
voice) and in **Settings → Agents** (each agent persona).

## The four engines

| Engine | Type | Use when | What it needs |
|---|---|---|---|
| **Kokoro** | Local, in-process | Offline / classroom. Expressive. Voice packs cover English, Spanish, French, Italian, Hindi, Japanese, Portuguese and Chinese. | Bundled. ~3 s model load on the first synthesis after a restart. |
| **Piper** | Local subprocess | Fast, more robotic. The free way to cover German, Finnish and Swedish. | Install Piper with `server/scripts/install-piper.sh` and put `.onnx` voices in `server/data/piper/`. |
| **Google** | Cloud | Most natural prosody. | Google Cloud TTS API key. |
| **OpenAI** | Cloud, **ends 2027-01-06** | Six fixed voices (`alloy`, `echo`, `fable`, `nova`, `onyx`, `shimmer`). See [below](#openai-voices-end-on-6-january-2027). | An OpenAI key; reuses the platform LLM key when the LLM provider is OpenAI. |

A fresh install ships with every engine enabled. Kokoro works with no
configuration; the shipped personas carry Kokoro voices, so audio works
immediately after the LLM is configured.

## OpenAI voices end on 6 January 2027

OpenAI [shuts down](https://developers.openai.com/api/docs/deprecations) every
model behind its speech endpoint on that date. Its replacement runs only on
the Realtime API, and OpenAI states that it may not say the text word for word,
so Rohy does not use it for patient speech.

- **Until then** OpenAI voices play as before. The OpenAI card in
  **Settings → Voice** shows the date and lists every case, persona, agent in a
  case and default voice that uses one. The server log names the same voices at
  every start (`voices on an engine that is shutting down`).
- **From that date** the engine shows as retired, its voices cannot be picked,
  and a character that still has one is silent with a message naming the voice.

Pick another voice for each entry on the list before the date. Rohy does not
choose one for you, because a configured voice is never substituted. If OpenAI
moves the date, set `ROHY_OPENAI_TTS_END_DATE` (`YYYY-MM-DD`) and restart.

## Enable or disable an engine

1. Open **Settings → Voice**.
2. Under **Configured voice providers**, each engine has a status card and
   an **enabled** checkbox. The card shows "✓ ready" or the reason it
   cannot play (for example "piper binary not installed" or "no API key").
3. Click **Save voice settings**.

::: danger A configured voice is never substituted
If a case or persona names a voice whose engine is disabled, missing its
key, or unavailable, that character goes silent with an error. Rohy does not
swap in another voice. To fix it, re-enable the engine or re-pick the voice
in the case editor or under **Settings → Agents**.
:::

## Provider keys

Keys are stored in `platform_settings` and redacted in audit logs. The
exact environment-variable names (`GOOGLE_TTS_API_KEY`, `OPENAI_API_KEY`,
and related signing material) are listed in the
[Config &amp; environment reference](/reference/config/). Keep a key out of
commits, logs and support bundles.

OpenAI TTS reuses the platform LLM key when the LLM provider is OpenAI. If
your LLM key belongs to a different provider, enter an **OpenAI TTS API key**
before using OpenAI voices.

## Default voices and the boot audit

**Default voices (platform-wide)** holds one voice per app language. A
default speaks only for a character that has **no** voice configured. It
never replaces a configured voice. A language with no default stays silent
with an error rather than using a wrong-language voice.

On every server start the voice-catalogue audit checks each stored persona
and case voice against the engine that owns it, and logs:

| Log line | Meaning | Fix |
|---|---|---|
| `voice catalogue audit clean` | Every stored voice has a usable engine. This is the healthy state. | None. |
| `stale case_voice values detected` | A case or persona stores a voice that is in no catalogue, or whose engine is not usable here. Those characters fail loudly until fixed. | Re-pick the voice in **Settings → Agents** (persona) or the case editor (case), or restore its engine. |
| `voices on an engine that is shutting down` | These voices play today and go silent on the date in the entry. | Pick another voice for each before that date. |
| `default voice unplayable` | A per-language default voice needs an engine that is not usable, or does not speak that language. | Pick another default for that language. |

## Rate and pitch

Platform-wide **Speech rate** (0.5×–1.5×) and **Pitch** (semitones; `0` is
neutral; applied by Google only) defaults are set on this tab. Personas and
cases can override them. Endpoints for the TTS surface are in the
[proxy API reference](/reference/api/proxy).
