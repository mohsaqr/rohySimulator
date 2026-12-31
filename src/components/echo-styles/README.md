# Vendored copy of Echoyon's `styles/` (do not edit)

`package.css` is the stylesheet of the echo screen and its editor. Every selector lies under
`.echo-screen` or `.echo-editor`, so it changes nothing else in Rohy. `src/plugins/echo/`
imports it.

Change it in Echoyon, then `npm run vendor -- echo-styles`. Only this file is Rohy's.
