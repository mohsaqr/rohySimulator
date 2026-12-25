# First-week checklist

This is the order to bring a fresh Rohy install into service. Steps 1–3 are
required before anyone can run a useful session; the rest harden and
populate the platform for a class.

On the first admin sign-in the **Platform setup** wizard opens and covers the
AI engine, default language, default case, voice, emotion capture and access.
You can leave it with **Finish later** and reopen it from the top-bar menu →
**Platform setup**. The steps below reach the same settings, and more.

Work top to bottom. Each step says where it lives in the app and what
"done" looks like.

## 1. Set the LLM provider and key (required)

Open **Settings → Platform → AI / LLM** (the **LLM Configuration** panel).

1. Pick a **Provider**. The catalogue in `server/shared/llmCatalogue.js`
   offers `lmstudio`, `ollama`, `openai`, `anthropic`, `openrouter`, `groq`,
   `together`, `azure` and `custom` (any OpenAI-compatible endpoint).
2. Set the **Model** for that provider.
3. Check the **Base URL**. It is filled in for each known provider (LM Studio
   uses `http://localhost:1234/v1`); type your own for `azure` and `custom`.
   In Docker, `localhost` means the container, not your machine.
4. Paste the **API key**. It is stored in `platform_settings` and redacted
   in audit logs.
5. Leave **System Prompt Template** empty unless you have a specific
   reason: any text here is appended to every case persona.
6. Click **Save**, then **Test Connection**. The row turns green when the
   provider responds.

Nothing useful happens until this is done. The exact key names are in the
[Config &amp; environment reference](/reference/config/).

## 2. Turn on voice mode

Voice mode is **off** on a fresh install. Turn it on in the wizard's **Voice**
step, or with **Enable voice mode** in **Settings → Voice**. Every TTS engine
is enabled and every shipped persona already has a Kokoro voice, so nothing
else is needed for English. The first reply is slow: the server downloads the
Kokoro model (~330 MB) once. Each voice plays on its own engine; to enable engines or add
keys, see [Voice / TTS providers](/admin/voice-providers).

Tail the boot log once. A clean boot prints:

```text
voice catalogue audit clean
```

It also warns `no default voice for language` for each language without a
platform default voice. That matters only if you teach in that language. A
`stale case_voice values detected` or `default voice unplayable` line names a
voice that cannot play: fix it before opening to a class. The audit reasons are documented in
[Voice / TTS providers](/admin/voice-providers).

## 3. Create the admin and educator accounts

You are signed in as the first admin: the account from `ROHY_ADMIN_USERNAME` and
`ROHY_ADMIN_PASSWORD`, or else the first account registered. Create the people who will run classes:

1. Open **Settings → Users**.
2. Create one account per teacher with the **educator** role (surfaced in
   the UI as **Teacher**).
3. Hand each teacher their credentials out of band.

Full instructions, the rank model, and batch import are in
[Users &amp; roles (RBAC)](/admin/users-roles).

## 4. Set platform defaults

Open **Settings → Platform** and review:

- **Rate Limits &amp; Quotas** under **AI / LLM**.
- **User field configuration** under **Users**: which profile fields are
  required at sign-up.

Notification routing is per user, under **Settings → Notifications** (see
[Platform settings](/admin/platform-settings)).

## 5. Review the clinical catalogue

The platform ships with a seeded lab and medication catalogue. Review and
extend it in **Settings → Lab Database** and **Settings → Medications**. The
two surfaces (`/api/master` vs `/api/catalogue`) and the scope model are
explained in [Lab &amp; medication editors](/admin/catalogue-editors).

## 6. Smoke a real session

Sign in as a student, start a shipped case, enter voice mode, and ask the
patient three questions. If the patient answers in character and the voice
plays, the platform is configured. Use the diagnostic bar
(**Diag** pill, bottom-right; admins only) to inspect the
assembled prompt if anything is off.

## 7. Hand off to teachers

Teachers create classes, attach cases, and invite students with join
codes. That workflow lives in the educator guide. Multi-tenant
deployments should also read [Multi-tenant operations](/admin/multi-tenant)
before onboarding a second organization.

## Re-run this when

- You change TTS engines or the LLM provider.
- You restore from a backup.
- You stand up a new tenant.
