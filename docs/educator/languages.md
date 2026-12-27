---
description: "Rohy runs in eight languages. Each virtual patient case has its own dialogue language, so the AI patient, speech recognition and default voice follow the case, while every learner chooses their own interface language."
---

# Languages & multilingual cases

Rohy ships with eight languages: English, German (Deutsch), Spanish
(Español), French (Français), Italian (Italiano), Finnish (Suomi), Swedish
(Svenska) and Kazakh (Қазақша, in Cyrillic script). Two separate settings
decide which language a learner sees and hears:

- **The interface language** belongs to the learner. Each user picks it in
  **My Profile → Language**, and it is stored per user.
- **The case language** belongs to the case. The author picks it in the case
  editor (**Case language**) when the case is created. It is locked after
  that, and the case code shows it (for example `IT-0042`).

## What each setting controls

| Surface | Follows | Behaviour |
|---|---|---|
| Patient and agent dialogue | Case language | The AI patient and the other agents always reply in the case language, whatever language the learner types in. The server reads the language from the stored case and adds the directive to every LLM request. |
| Speech-to-text | Case language | The microphone listens in the case language. An English case uses the platform's speech-recognition setting. |
| Text-to-speech | Case language | The configured voice plays as configured; it is never swapped for another. If it cannot speak the case language, the session shows a one-time warning, and admins also see it in the diagnostic bar. OpenAI voices are multilingual and follow the text. A character with no configured voice uses the case language's default voice. |
| Interface | Interface language | Learner screens, the case editor and most settings panels are translated. The analytics dashboards are still English. |
| Dates & numbers | Interface language | Formatted per language (a Finnish interface shows `8.7.2026` and decimal commas). |

Every case has a case language. A case left at the default is English, and
cases created before the setting existed were set to English. Changing the
interface language never changes how a case behaves.

## Authoring cases for multilingual courses

- **Pick the case language for the learners who will run the case.** An
  English case speaks English to an Italian student, even when the student
  uses the Italian interface. For a course taught in two languages, create
  one case per language.
- **Write the case text in the case language.** The patient replies in the
  case language whatever the text is written in, but names, history and
  cultural details read more naturally when they match.
- **Case content stays as authored.** Chief complaints, exam findings, lab
  values, scenario text, and drug/lab names render exactly as you wrote them,
  with no machine translation. Lab and drug nomenclature (LOINC/RxNorm) is
  international practice and stays standard by design.
- **Voices:** for a case that is not in English, pick a per-character voice
  that speaks the case language in the case editor (Piper voice packs per
  language can be installed server-side) or a Google voice. OpenAI voices end
  on 6 January 2027, so do not pick one for a new case.

## For translators / maintainers

UI strings live in `src/locales/<lang>/*.json` (English is canonical).
Machine-first translations are produced with `npm run i18n:translate` (uses
the pinned clinical glossary in `scripts/i18n-glossary.json`); native-speaker
review is the release gate per language. Reviewers work from XLIFF files
(`npm run i18n:status`, `npm run i18n:xliff:export`, `npm run
i18n:xliff:import`; see [Translation review (XLIFF)](/integrator/i18n-review)).
Adding a whole new language is a data change: one entry in
`server/shared/languages.js` plus a `src/locales/<code>/` folder. See
`docs/design/i18n-plan.md`.
