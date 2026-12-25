# Oyon emotion analytics

**Oyon** is the optional, browser-only emotion-capture add-on. When it is
enabled and a student has consented, Rohy records *aggregated* emotion
signals during a run and surfaces them to you as analytics. Educators and
admins open the analysis views from the top-bar **Analytics & admin** menu:
**Emotion Analytics** and **Oyon Dashboard**. Admins also read the stored
windows in **Settings → Logs → Oyon data**, described below.

## On-device and aggregated

::: warning
Emotion inference runs **in the student's browser**. What leaves the device
is numbers: aggregated windows (ten seconds by default) and, since Rohy 3.1.5,
the individual numeric samples behind each window. Raw camera frames and
facial landmarks stay in the browser, and the server hard-rejects raw frames.
Treat the data as a coarse-grained engagement signal a learner agreed to
share.
:::

Oyon data appears once the add-on is enabled for the tenant and the student
has opted in. A disabled add-on shows a clear disabled message in place of
analytics.

## The Oyon data views

**Settings → Logs → Oyon data** has four views, switched with the pills at
the top:

- **Windows**: the stream of aggregated emotion windows.
- **Gaze**: the gaze record of the same windows.
- **Students**: per-student rollups.
- **Cases**: rollups by case.

## Filtering

The filter bar narrows by user, case, session and date range, and re-queries
the server. It loads at most the 1,000 most recent matching windows. The
**Windows** view adds a dominant-emotion multi-select and the quality
filters **minimum confidence** and **maximum missing-face ratio**, so you can
discard low-confidence and face-not-detected windows.

## Reading it responsibly

- This is **aggregated affect over time**. It reads at the scale of stretches
  of a run, so use it to spot where a class struggled or disengaged, then look
  at what they were doing then in [reporting](/educator/reporting).
- Low confidence or a high missing-face ratio marks the signal for that window
  as unreliable. Filter those out before drawing conclusions.
- Use it for formative reflection and debrief. Keep it out of grading,
  ranking and any consequential decision about a student. Consent and the
  on-device aggregation boundary are mandatory.

## Reference

- API: [oyon endpoints](/reference/api/oyon)
- Glossary: [Oyon](/reference/glossary)
- Behaviour analytics: [TNA analytics](/educator/tna)
