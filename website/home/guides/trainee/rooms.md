---
description: "Clinical tasks, availability of rooms, notifications of results and preservation of the session across room changes."
---

# Clinical rooms

A room is a view of the current case associated with a clinical task. All cases begin in **Patient**. The other available rooms are determined by the case author.

## Bedside

The [bedside view](/trainee/room-3d) provides a three-dimensional representation of the patient. The conversation and monitor are shared with **Patient**. When **Bedside** is used for physical examination, it replaces **Examination**. Selecting a body region opens the available techniques.

## Plugin rooms

Additional rooms are supplied by extensions to the simulator. The **12-lead ECG** room is available for electrocardiograms, **Pathology** for slides and photographs, and **PACS** for radiological images. Their availability depends on the material supplied with the case and the studies requested.

## Moving between rooms

The navigation bar at the bottom of the screen lists the available rooms. The current room is underlined. Moving between rooms preserves all findings and orders. A visit to **Consultant** leaves the scenario running.

## The results badge

The number of unread results is displayed beside **Laboratory** or **Radiology**. It is updated approximately every ten seconds. Opening a [result](/trainee/investigations) removes it from the count.

## Session record

The room, case and clinical activity are restored when the page is reloaded. A session ends when **End & Debrief** is confirmed, a different case is loaded or the instructor ends the session.
