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
| **OpenAI** | Cloud | Six fixed voices (`alloy`, `echo`, `fable`, `nova`, `onyx`, `shimmer`). | An OpenAI key; reuses the platform LLM key when the LLM provider is OpenAI. |

A fresh install ships with every engine enabled. Kokoro works with no
configuration; the shipped personas carry Kokoro voices, so audio works
immediately after the LLM is configured.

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
| `default voice unplayable` | A per-language default voice needs an engine that is not usable, or does not speak that language. | Pick another default for that language. |

## Rate and pitch

Platform-wide **Speech rate** (0.5×–1.5×) and **Pitch** (semitones; `0` is
neutral; applied by Google only) defaults are set on this tab. Personas and
cases can override them. Endpoints for the TTS surface are in the
[proxy API reference](/reference/api/proxy).
