# Notice

Part of Echoyon is based on **EchoSim**, a browser echocardiography simulator.

- Project: EchoSim, commit `e237e10`
- Author, as stated in its licence: Lasker Daemon
- Licence: MIT, `Copyright (c) 2026 Lasker Daemon`. The full text is in `LICENSE-EchoSim`
  and must stay with these files.

## Files based on EchoSim

| Echoyon | EchoSim | What was changed |
| --- | --- | --- |
| `src/engine/anatomy.js` | `js/anatomy.js` | continuous right-ventricular load, tamponade bow and dilatation; several territories at once; atria that follow a weak or short beat; structures that cannot matter near a point are left out, with identical results (`src/engine/cull/`, switched by `setCulling`) |
| `src/engine/cardiac-model.js` | `js/cardiac-model.js` | drawing fitted to the case; fluid by depth; swing by degree of tamponade; weak, short and absent beats; fibrillation; aortic opening drawn to the valve area; valves and chordae too far from a point to matter are left out, with identical results (`src/engine/cull/`) |
| `src/engine/hemodynamics.js` | `js/hemodynamics.js` | circulation mixed from several findings and solved for a stated ejection fraction and volume, with a faster search; valve lesions between grades; valve readings; beat events kept in order at every rate; solved state as plain data |
| `src/engine/echo.js` | `js/echo.js` | speckle seed; a switch that leaves Doppler out; Doppler settings independent of the case; canvas supplied by the caller; picture buffer of a chosen size; a second way of forming the picture (`src/engine/picture/`), used when realism is above 0; march records and kept points for it; interface strength split from `_specular` |
| `src/engine/views.js` | `js/views.js` | transthoracic views only |
| `src/engine/electrophysiology.js` | `js/electrophysiology.js` | none |
| `src/engine/mathutils.js` | `js/mathutils.js` | none |
| `src/engine/scenarios.js` | `js/scenarios.js` | labels and teaching text removed |
| `src/engine/sdf.js` | `js/sdf.js` | none |
| `src/probe.js` | `js/main.js` | only the functions that place and move the probe |

EchoSim's page, course, report, feedback form and 3D panel are not part of Echoyon.
`upstream/` holds the unchanged EchoSim source; the tests compare against it.

Every other file in this repository belongs to the owner of Echoyon, who has not yet
chosen a licence for it.
