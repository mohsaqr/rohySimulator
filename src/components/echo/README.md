# Vendored copy of `echoyon` (do not edit)

This folder is a byte-identical copy of the `src/` of Echoyon (`~/Github/Echoyon`), the
ultrasound picture of the heart. `.vendor.json` records where it comes from, and
`tests/server/vendored-packages.test.js` fails when the folder differs from its stamp.

- Change it in Echoyon, run its tests, then `npm run vendor -- echo echo-styles` here.
- Rohy's side is `src/plugins/echo/`, copied from Echoyon's `rohy/`. Echoyon's
  `INTEGRATION.md` lists the steps.
- `LICENSE-EchoSim` and `NOTICE.md` belong to the copy and must stay in it: part of the heart
  model is based on EchoSim (MIT, Copyright (c) 2026 Lasker Daemon).
- Rohy owns two files here: this one and `portability.test.js`.
- The stylesheet is a second copy, `src/components/echo-styles/`.
