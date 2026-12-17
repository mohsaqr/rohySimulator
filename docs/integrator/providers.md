# Adding a TTS / LLM provider

Rohy already ships four TTS providers (Kokoro, Piper, OpenAI, Google) behind
`POST /api/tts`, and several LLM providers behind `POST /api/proxy/llm`.
This page describes the real contract for adding another, using
`server/services/kokoroTts.js` as the reference TTS implementation.

The endpoint shapes are in the generated [API reference](/reference/api/);
TTS terminology is in the [glossary](/reference/glossary).

## The TTS provider contract

A provider is a module under `server/services/` that exposes async functions.
Mirror `kokoroTts.js`. Two shapes matter, and `proxy-routes.js` dynamically
`import()`s your module on demand:

### 1. A non-streaming WAV synthesizer

Returns a single `Buffer` containing a complete WAV (header + PCM):

```js
import { buildWavHeader, float32ToInt16Buffer } from './wav.js';

export async function synthesizeMyproviderWav({ text, voice, speed }) {
  // ... call your engine ...
  const pcm = float32ToInt16Buffer(audioFloat32);   // int16 LE
  return Buffer.concat([buildWavHeader(pcm.length, sampleRate), pcm]);
}
```

### 2. An async-iterator streaming synthesizer

This is the load-bearing part. Yield **per-sentence** chunks so the client
can start playing sentence one while the rest synthesize. Each yielded
object is exactly `{ sampleRate: number, pcm: Buffer }` where `pcm` is
int16 little-endian:

```js
export async function* synthesizeMyproviderStream({ text, voice, speed }) {
  for await (const chunk of myEngine.stream(text, { voice, speed })) {
    yield {
      sampleRate: chunk.sampling_rate,
      pcm: float32ToInt16Buffer(chunk.audio),
    };
  }
}
```

The route layer feeds this generator into the PCM stream pipe that emits the
`application/x-rohy-pcm-stream` response. Kokoro's own implementation is the
worked example — note it builds and explicitly `close()`s the splitter
itself, because the upstream library's string overload never closes its
internal splitter and the iterator would await forever (dropped last
sentence + hung "fails to end"). If your engine has the same shape, close
your stream deterministically.

### 3. A voice-list function and a voice validator

```js
export function listMyproviderVoices() {
  return [{
    filename: 'mv_amy',
    displayName: 'Amy',
    language: 'en',
    gender: 'female',          // MUST be lowercase
    traits: '',
    sampleRate: 24000,
  }];
}

export async function isMyproviderVoice(name) {
  return typeof name === 'string' && /* known? */ true;
}
```

::: danger
`gender` **must be lowercase**. Every other provider emits lowercase and
`proxy-routes.js` compares against lowercase. Kokoro shipped Title-Case
(`"Female"`) and every voice silently fell through the gender check and
re-routed to a hardcoded `af_bella` / `am_michael` pair until it was
normalized in `listKokoroVoices`. Do not repeat this.
:::

### Singleton + failure containment (for local-model providers)

`kokoroTts.js` lazy-loads a ~330 MB model once and reuses the instance.
Copy its failure model: a fatal load error (truncated ONNX, OOM, missing
files) sets a "disabled until restart" flag so every subsequent request
rejects fast instead of re-triggering an 80 MB re-download — and so an
ORT-WASM crash on a corrupt model can't take the whole Node process down.
Transient errors do not set the flag (next call retries). Expose a
`xDisabledReason()` hook so a healthcheck can surface it. Cloud providers
skip this and just need an API-key / quota error path.

## Register the engine

Rohy has no platform engine setting: **the voice owns its engine**. The
engine is derived from the voice id by exact catalogue membership
(`deriveVoiceProvider` in `server/services/ttsProviders.js`), so a new
engine must have a catalogue that is disjoint from the others. Steps:

1. Add your provider id to `TTS_PROVIDERS` in
   `server/shared/voiceIdentity.js` (currently
   `['kokoro', 'google', 'openai', 'piper']`). The client imports the same
   list, and the enable toggle (`tts_provider_enabled_<id>`) follows from it.
2. In `server/services/ttsProviders.js`, add a `case` to
   `providerHasVoice()` that `import()`s your `isMyproviderVoice`, add the
   id to the probe list in `deriveVoiceProvider()`, and add a `case` to the
   capability check behind `getProviderStatus()` that returns
   `{ capable, reason }` (binary installed, key set, and so on).
   `tests/server/voiceIdentity.disjointness.test.js` enforces that no voice
   id belongs to two catalogues.
3. In `server/routes/proxy-routes.js`, add an `if (plan.provider ===
   'myprovider')` branch to `synthesizeToResponse()` that dynamically
   imports your module, honors the same `rate` → `speed` clamp the other
   providers use, and either pipes `synthesizeMyproviderStream(...)` when
   the client asks for streaming (`?stream=1` or `Accept:
   application/x-rohy-pcm-stream`) or returns `synthesizeMyproviderWav(...)`
   as `audio/wav` with `Cache-Control: no-store`. Add a per-million-character
   rate to `TTS_COST_PER_M_CHARS`.

Rules the route already enforces — don't reinvent:

- The runtime `POST /api/tts` route ignores any `provider` in the body or
  query. It derives the engine from the voice. A configured voice is
  literal: if its engine is unknown, disabled, unkeyed or not installed, the
  route returns **400** `invalid_voice`. There is **no fallback voice** on
  the server.
- `POST /api/tts/preview` (admin-only) is the **only** path that honors a
  `provider` override on the body/query, so admins can audition a voice.
- The synthesis queue (429 `tts_busy` when full), the budget reservation
  (`reserveBudget` keyed `tts-<provider>`, 429 when over budget) and the
  per-user usage row all run **before** `synthesizeToResponse()`. Keep your
  branch inside it.

## LLM providers

LLM dispatch is also in `proxy-routes.js`, under `POST /api/proxy/llm`. The
contract differs from TTS: it resolves provider/model/endpoint/key with a
strict **agent > session > platform** precedence, emits SSE deltas on the
streaming branch, and records token usage + cost against
`llm_model_pricing`. To add a vendor, register it in
`server/shared/llmCatalogue.js` (`LLM_PROVIDERS`, its models in
`LLM_MODELS`, prices in `LLM_MODEL_PRICING`; never hardcode a provider or
model id anywhere else), then extend the `provider === '...'`
request-builder branch in `proxy-routes.js` if it is not OpenAI-compatible
(the branch already special-cases `anthropic`). Reuse the existing
precedence resolution and budget calls rather than parallel logic.

## UI surface

`src/components/settings/VoiceSettingsTab.jsx` renders one status card per
entry in `TTS_PROVIDERS`; add your engine's label and blurb to its
`ENGINE_INFO` map. The card's test button calls `POST /api/tts/preview`; it
does **not** touch the runtime path.

::: warning
Voice resolution, lipsync morphs, and the discussant voice path are covered
by the 2026-05-06 regression lock (per-case patient voice leaking into the
discussant). Adding a provider must not loosen it — run the e2e suite. See
[Contributing & tests](/integrator/contributing).
:::
