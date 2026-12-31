# The rooms

The simulator is organised into **rooms**. They are peers, so none is
"deeper" than another, and moving between them keeps your work.

The Patient, Examination, Laboratory, Radiology and Consultant rooms are part
of every install. The others are plugin rooms. Each case decides which rooms
it offers: the Patient room is always there, and your instructor can switch
any other room off for a case.

## The rooms

| Room | Bottom-bar label | What it is for | Type | When it appears |
|---|---|---|---|---|
| Patient | **Patient** · chat | Talk to the patient and take the history | Core | Always |
| Bedside | **Bedside** · immersive patient view | Stand at the bed with the same patient in 3D, speak to them out loud, examine them | Plugin | When the case chooses it in place of Examination |
| Examination | **Examination** · physical exam | Perform a physical examination on a body map | Core | Unless the case uses Bedside or switches it off |
| Laboratory | **Laboratory** · investigations | Order blood and other lab tests, read results | Core | Unless the case switches it off |
| Radiology | **Radiology** · imaging & tests | Order imaging studies, read reports | Core | Unless the case switches it off |
| 12-lead ECG | **12-lead ECG** · interpretation | Read and interpret a 12-lead ECG | Plugin | When the case carries a recording |
| Echo | **Echo** · heart ultrasound | Look at the beating heart by ultrasound, move the probe, use Doppler | Plugin | When the case has an echo study |
| Pathology | **Pathology** · slides | Read histology slides | Plugin | When the case carries slides or specimen photographs |
| PACS | **PACS** · workstation | Read imaging studies on a viewer | Plugin | When the case carries imaging, or you have ordered a study |
| Consultant | **Consultant** · debrief | Reflect and review after the case ends | Core | Unless the case switches it off |

The bottom bar lists them in this order.

The **Patient** room is where every case starts, and where the patient
monitor and the **Treatments** controls live.

## Bedside

**Bedside** is the same patient, seen from the bedside. It is drawn over
the Patient room, so the monitor keeps running underneath and the
conversation is the same one: a question you type in the chat is answered at
the bedside, and a question you speak at the bedside appears in the chat
transcript. Clicking a body region opens an examination wheel, and the
findings count exactly like Examination-room findings.

A case has one examination room: either **Examination** or **Bedside**,
never both. When a case uses Bedside, the Examination button is absent.

See [Bedside](/trainee/room-3d) for the full walkthrough.

## Plugin rooms

Bedside, 12-lead ECG, Echo, Pathology and PACS are plugin rooms. The 12-lead
ECG, Echo, Pathology and PACS rooms appear in the bottom bar only when the case you are
running includes that material. A case built around an ECG shows the
**12-lead ECG** room; a case with no slides leaves **Pathology** out of the
bar. Bedside appears only when the case chooses it as its examination room.

So a missing **PACS**, **Pathology**, **Echo** or **12-lead ECG** button means the
current case has nothing for that room to show. A missing core room, such as
**Laboratory**, means the case has that room switched off.

::: tip A missing room is a case detail
A room you saw in one case and miss in the next is a property of the case,
so there is nothing to report and nothing to fix. Ask your instructor if you
expected a study or a slide that the case does not carry.
:::

- [Bedside](/trainee/room-3d)
- [Reading imaging in PACS](/trainee/imaging-reading-room)
- [Pathology slides](/trainee/pathology)
- [12-lead ECG](/trainee/ecg)
- [Echocardiography](/trainee/echo)

## Moving between rooms

A navigation bar sits along the bottom of the screen on every in-session
surface. It appears once your session has started.

1. Click any room button in the bottom bar to go there.
2. The current room is highlighted with its own accent colour and an
   underline.

Switching rooms keeps your session running and keeps everything you have
done. You can go to the Laboratory, come back to the Patient, examine them,
then check Radiology, in any order and as many times as you like.

::: tip Visiting the Consultant keeps the case open
Clicking **Consultant** in the bottom bar navigates there and leaves the case
running. The patient's timeline keeps advancing and you can navigate straight
back. Ending the case is a separate action: **End & Debrief** on the patient
screen. See [Debrief](/trainee/debrief).
:::

## The results badge

When a lab or imaging result becomes ready and you have not yet looked at
it, a small count badge appears on the **Laboratory** or **Radiology**
button in the bottom bar. It updates roughly every ten seconds, so you can
keep working in another room and still notice when results land. It clears
once you open the result. See
[Ordering labs & imaging](/trainee/investigations).

## What stays with you

Your session is tied to the case you loaded, and it follows you between
rooms. If you refresh the page or close and reopen the tab, the simulator
brings you back to the **same room** you were in, with the same case and the
same progress. A session ends when you click **End & Debrief**, load a
different case, or your instructor ends it.

## Next steps

- [Bedside](/trainee/room-3d)
- [Taking a history](/trainee/history)
- [Physical examination](/trainee/examination)
- [Ordering labs & imaging](/trainee/investigations)
