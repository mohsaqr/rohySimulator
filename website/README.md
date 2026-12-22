# Rohy website

The website is served under `/rohy/` on saqr.me. Run `npm run website:build`
from the repository root. The generated top-level HTML, sitemap and robots
file are tracked. The VitePress output in `website/docs/` is generated for
each deployment and ignored by Git.

## Sources and build order

| Output | Source |
| --- | --- |
| `docs/` | VitePress builds the repository's `docs/` with `ROHY_SITE_BUILD=1`. The public introductions in `home/guides/` use matching paths. |
| `help.html` | `build-help.mjs` renders the project README from Quick start onwards and resolves links against the built documentation. |
| `screenshots.html` | `build-screenshots.mjs` selects images from `assets/screenshots/shots.json` and supplies descriptions and captions. |
| Features, modules, components, rooms, changes and about | `build-articles.mjs` renders `articles/*.md`. Frontmatter supplies the filename, navigation key, title, description, introduction and optional social image and alt text. |
| `index.html` | `build-home.mjs` combines `home/overview.md` and the FAQ. Visible questions and structured data share the same source. |
| `sitemap.xml` and `robots.txt` | `build-sitemap.mjs` checks titles, descriptions, canonical addresses and the article licence and structured data. |
| Address checks | `check-links.mjs` checks local files and fragments, including generated documentation. Host assets and external links are outside this check. |

## Shared layout

The static generators call `shell()` in `site-shell.mjs`. The VitePress theme
in `docs/.vitepress/theme/` uses the same `navigation.mjs` and `site.css`.
The application builds its own documentation without `ROHY_SITE_BUILD`.
Run `npm run docs:check` to check the application build and generated reference.

The host provides `/assets/tokens.css`, Geist fonts and `/assets/site.js`.
The header, footer, search dialog and their styles are copied from saqr.me by
`node website/theme/sync-saqrme.mjs`. Regenerate the fragments when the host
changes. A standalone file preview lacks the host assets and the project path.

For the LAN preview, serve the built directory at `/rohy/` with the host's
assets at `/assets/`. Exclude `*.mjs`, `README.md`, `home/`, `articles/`
and `.DS_Store`. Check the navigation, guide sidebar, local search and figure
viewer on desktop and phone layouts.

For saqr.me, copy the built directory to `/srv/www/saqr.me/rohy/` with the same
exclusions. Keep `theme/`: the pages load `theme/saqrme-chrome.css`. Copy the
assets first and the HTML second, so that no page asks for a file that is not
there yet; Cloudflare caches a 404 for four hours. saqr.me's own Publish never
touches this folder (`OTHER_APPS` in saqrme-next `src/legacy.js`).

## Editing text and figures

Use descriptive titles, define terms on first use and explain the educational
purpose before the controls. Keep the prose impersonal. Put figures beside
the relevant discussion in the reading order. Include alternative text
describing the image and a caption explaining its relevance.

The article viewer in `site.js` opens figures marked `class="shot"` with a
pointer, Enter or Space. Escape closes the dialog. Portraits are excluded.

The capture script `screenshot-shots.mjs` drives a running development server.
Use a seeded development database because the script starts sessions, places
orders and edits a case. `ONLY=a,b` selects scenes and `PROBE=1` also records
accessibility trees. The script writes full-size images, miniatures and a
manifest. `npm run website:gaze-screens` exports room miniatures for the
application's gaze maps after a new capture.
