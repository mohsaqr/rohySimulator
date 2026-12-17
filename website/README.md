# website/

Static public website for Rohy. Five pages are hand-written and need no build
step. `help.html` and everything under `docs/` are generated. No dependencies
beyond a Google Fonts `<link>` for Inter, plus `marked` (already in the
repository root `node_modules`) for the two generators.

## Pages

| Page | Purpose |
|---|---|
| `index.html` | Overview: hero, CRETIC context, the rooms at a glance (one miniature per room card), care team, physiology, analytics, Oyon, authoring, governance, install, author. The full-screen pictures come from `assets/screenshots/`; the Oyon live-signal and gaze panels are older pictures under `assets/`, since the dev database holds no gaze windows and the live panel needs a camera. |
| `screenshots.html` | **Generated.** Fifteen sections, each with a short paragraph and two or three real screenshots with captions, from sign-in to debrief. The selection and every caption live in `build-screenshots.mjs`; the pictures come from `assets/screenshots/`, which `screenshot-shots.mjs` fills (it records more scenes than the page shows, so a different selection needs no re-shoot). |
| `rooms.html` | Every room in depth with a screenshot each, shown inside a browser-window frame (`.mock-bar` in `site.css`); the "On this page" row is a strip of tinted miniatures from `assets/screenshots/mini/`. The Pathology picture is the older `assets/pathology-slide.jpg`: the starter slide archive holds no measurable slide, so no local case can open the room (see HANDOFF). Five core rooms (Patient, Examination, Laboratory, Radiology, Consultant) and four plugin rooms (Bedside, 12-lead ECG, Pathology, PACS), in navigator order, plus navigation between rooms. The room list follows `RoomNavigator.jsx` and the plugin manifests, as the root README does. |
| `whats-new.html` | What changed from v1.0.0 to Rohy 3.1: a "Since 3.0 beta" card grid summarising the changelog from 3.0.0-beta.17 to 3.1.13, then the platform, teaching and research themes and a release arc. |
| `help.html` | **Generated.** The repository `README.md` rendered into the site shell: status, requirements, install, the rooms, features, screenshots, architecture, configuration, testing, documentation, development, roles, author, licence. This is the *public site's* help page. The application has its own **Help & Support** drawer (`src/help/`, 18 role-gated articles linking into the VitePress docs at `/rohy/docs/`); the two are separate surfaces and neither generates the other. |
| `about.html` | The author: photo, background, research context, licence, and profile links (saqr.me, UEF, Scholar, ORCID, ResearchGate, Scopus, Semantic Scholar, GitHub, LinkedIn, X). |
| `sitemap.xml`, `robots.txt` | **Generated** by `build-sitemap.mjs`: every page under its canonical URL, and a robots file pointing at the sitemap. |
| `favicon.svg` | The site icon, linked from every page. |
| `docs/**/*.html` | **Generated.** Every Markdown document in the repository rendered into the site shell: the files under `docs/`, plus `CHANGELOG.md` as `docs/changelog.html` and `LICENSE` followed by `LICENSE-ROHY` as `docs/license.html`. The output mirrors the source layout, so `docs/trainee/rooms.md` becomes `docs/trainee/rooms.html`. |

Shared files:

| File | Purpose |
|---|---|
| `site.css` | The one stylesheet. Header, footer, hero, pillar rows, cards, timeline, install grid, lightbox, and the `.md-body` rules the Help page uses. |
| `site.js` | Smooth in-page scrolling, reveal-on-scroll, screenshot lightbox. |
| `build-docs.mjs` | Generates `docs/**` from `../docs/**`, `../CHANGELOG.md` and `../LICENSE`. Exports the page shell, the Markdown pipeline and the slug function. |
| `build-help.mjs` | Generates `help.html` from `../README.md`, through the shell that `build-docs.mjs` exports. |
| `build-sitemap.mjs` | Writes `sitemap.xml` and `robots.txt`, and fails the build when a page lacks a title, a meta description, a canonical link or JSON-LD, when a canonical differs from `canonicalUrl()`, when two pages share a title, a description or a canonical, or when a footer names a licence version other than the one `scripts/licenses.manifest.mjs` pins. |
| `build-screenshots.mjs` | Generates `screenshots.html` from `assets/screenshots/shots.json` and the PNGs beside it, through the same shell. Refuses a manifest entry whose picture is missing. |
| `screenshot-shots.mjs` | Takes the pictures: one Chromium against a running dev server (`npm run dev`), signed in as the seeded admin, driving every surface and saving `assets/screenshots/<scene>.webp` (PNG when `cwebp` is missing), a 480 px miniature in `assets/screenshots/mini/`, and `shots.json`. The admin's floating Diag pill is hidden in every picture. The seeded case needs an ECG record for the 12-lead ECG scenes; the record used for the pictures was built with `create_case_document()` from `src/components/ecg/caseDocument.js` and saved under `config.ecg` of case 1. `ONLY=a,b` limits the scenes, `PROBE=1` also dumps each scene's accessibility tree. Run it against the seeded dev database only — it starts a session, places orders and edits a case. |
| `export-gaze-screens.mjs` | Copies one miniature per room stamp from `assets/screenshots/mini/` into `public/gaze-screens/<room>.webp` (`npm run website:gaze-screens`), the pictures the Analytics → Gaze tab draws its per-screen maps over (`src/components/oyon/gazeScreens.js`). Run it after a re-shoot so the app's pictures match the release. |

Every page carries the same header navigation (Overview · Rooms · What's new ·
Docs · Help · Install · About the author · GitHub) and the same footer (Pages ·
Project · Docs), so each page reaches every other page. In-page anchors live in
a labelled "On this page" row under each hero. The header holds page links
only.

The header and footer for `help.html` and for every page under `docs/` come
from one `shell()` function in `build-docs.mjs`. Editing the chrome on the
hand-written pages means editing that function in the same change, so the two
copies agree.

## Regenerate the generated pages

`help.html` and everything under `docs/` are generated. Edit the Markdown, then
run this from the repository root:

```bash
npm run website:build
```

That runs the generators in order:

```bash
node website/build-docs.mjs         # docs/**, from ../docs, ../CHANGELOG.md, ../LICENSE, ../LICENSE-ROHY
node website/build-help.mjs         # help.html, from ../README.md
node website/build-screenshots.mjs  # screenshots.html, from assets/screenshots/shots.json
node website/build-sitemap.mjs      # sitemap.xml + robots.txt, and the search-metadata check
```

The screenshots themselves are not rebuilt by `website:build`; they come
from `npm run website:shots` against a running dev server, and are committed
with the manifest so the page builds without one.

Order matters. `build-docs.mjs` writes the pages that a README link into
`docs/` resolves to, and `build-help.mjs` points at a rendered page when the
file is there and at GitHub when it is absent.

`website/docs/**` is generated output. Edit the Markdown under `docs/` in the
repository root and re-run the build; a hand edit inside `website/docs/` is
overwritten on the next run. The same holds for `help.html`.

### What `build-docs.mjs` does

| Step | Behaviour |
|---|---|
| Layout | Mirrors the source tree. `docs/trainee/rooms.md` becomes `website/docs/trainee/rooms.html`. A directory with no `index.md` gets a generated index listing its pages. |
| Relative paths | `site.css`, `site.js`, `assets/` and every site page are addressed relative to the output file's depth, so the tree works from `file://`, from GitHub Pages, and from any sub-path. |
| Links | A VitePress clean URL (`/trainee/rooms`) and a `.md` link both resolve to the rendered page. A path outside the rendered set becomes a GitHub blob or tree link. Absolute URLs and `mailto:` are left alone. The build fails and lists any rewritten target that has no file. |
| Frontmatter | Stripped. `title` becomes the page title when it is present, otherwise the first H1 does. |
| Containers | `::: tip`, `::: info`, `::: warning` and `::: danger` become `<aside class="callout callout-KIND">`; `::: details` becomes a `<details>` block. |
| Raw tokens | A `<token>` in prose that names no HTML element is escaped so the browser prints it. The build log names the tokens per file. |
| Sidebar | Read from `themeConfig.sidebar` in `../docs/.vitepress/config.mjs`. Rendered pages absent from that tree land in an "Other documents" group. `docs/index.html` shows the same tree as cards. |
| Headings | H2, H3 and H4 carry slug ids from the same function the "On this page" row uses. A heading whose GitHub slug differs from its VitePress slug also carries the GitHub spelling as an alias anchor, so both spellings of a cross-page link land. |
| Tables | Wrapped in an `overflow-x: auto` container, so a wide table scrolls inside itself and the page does not. |
| Determinism | File lists are sorted and nothing carries a timestamp, so two runs over an unchanged source tree produce byte-identical files. | `build-help.mjs` is
deterministic, so an unchanged README produces a byte-identical file. It
converts the README with `marked`, rewrites `docs/images/screens/<name>.jpg`
image sources to `assets/<name>.jpg`, rewrites repository-relative links to
`https://github.com/mohsaqr/rohySimulator/blob/main/<path>`, strips the
`website/` prefix from links to sibling pages, leaves absolute URLs alone,
gives every H2 a slug id, builds the "On this page" pill row from those
headings, and wraps each table in an `overflow-x: auto` container. A README
image with no matching file in `assets/` stops the build.

## Search metadata

The site's public address is one constant, `BASE_URL` in `build-docs.mjs`
(`https://mohsaqr.github.io/rohySimulator/`). Every page carries, from that
constant:

- a unique `<title>` and meta description,
- `<link rel="canonical">` with the absolute URL (`canonicalUrl(path)`; an
  `index.html` is addressed by its directory),
- Open Graph (`og:site_name`, `og:url`, absolute `og:image`) and a
  `summary_large_image` Twitter card,
- the favicon,
- a JSON-LD graph: a `WebPage` and a `BreadcrumbList` on every page; on
  `index.html` also the `WebSite`, the `SoftwareApplication` and the
  `FAQPage` that mirrors the visible FAQ; on `about.html` a `ProfilePage` and
  the author's `Person`.

Generated pages get all of it from `seoHead()` inside `shell()`. The four
hand-written pages carry the same tags written out; `build-sitemap.mjs` checks
them against `canonicalUrl()` on every build, so a hand edit that drifts fails
`npm run website:build`. A docs page whose title or description would repeat
another page's gains its folder or its name automatically. Changing `BASE_URL`
means updating the absolute URLs in the four hand-written heads in the same
change. The FAQ on `index.html` appears twice, as the visible `<details>` list
and as the `FAQPage` JSON-LD; edit both together.

`robots.txt` is honoured only at the root of a host. Under a project page
(`/rohySimulator/`) submit `sitemap.xml` in Google Search Console directly.

## Writing style

Copy is declarative and states facts. Headlines name what a thing is. Avoid
contrastive framings of the form "X, not Y" and hedges such as "never" or
"rather than"; say what the platform does. The audit used while writing:

```bash
python3 - <<'EOF'
import re, html
for p in ["index.html", "rooms.html", "whats-new.html", "about.html"]:
    s = re.sub(r'<(style|script).*?</\1>', '', open(p).read(), flags=re.S)
    s = re.sub(r'alt="[^"]*"', '', s)
    t = html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', s)))
    for m in re.finditer(r"(,\s*not\b|\bnever\b|\brather than\b|\binstead of\b|n't\b|\bnot\b)", t, re.I):
        print(p, "…", t[max(0, m.start()-60):m.end()+40])
EOF
```

The full scan, with the whole banned list and the `<title>` text included, runs
from the repository root over any set of pages:

```bash
node tmp/verify-docs-style.mjs website/*.html
```

It reports 0 for the hand-written pages and `screenshots.html`. Pages under `website/docs/`
carry the wording of the Markdown they are generated from, so a hit there is
fixed in the Markdown.

## View it

```bash
open website/index.html      # macOS
xdg-open website/index.html  # Linux
```

Or serve it locally:

```bash
python3 -m http.server -d website 8080
# then visit http://localhost:8080
```

## Deploy it

`website/` is hostable anywhere static:

- **GitHub Pages** — `.github/workflows/website-pages.yml` deploys this folder
  (without the `.mjs` generators and this README) on every push to `main` that
  touches `website/**`, and on demand. Set Settings → Pages → Source to
  "GitHub Actions" once. The workflow publishes what is committed, so run
  `npm run website:build` and commit before pushing.
- **Netlify / Vercel** — drag the `website/` folder; no build command.
- **saqr.me** — `scp -r website/* saqr@host:/var/www/rohy-website/` (or
  whatever path the front-door nginx serves).

All paths are relative (`assets/<name>.jpg`, `site.css`, `site.js`), so the
folder is self-contained.

## Update screenshots

The screenshots are the same files as `docs/images/screens/` in the repository
root, copied here so the folder stays self-contained. `room-3d.jpg` is a
capture of the 3.0 bedside room.

If a UI surface changes:

1. Capture the new screenshot at ~2× display resolution.
2. Save with the same filename in `website/assets/` (and in
   `docs/images/screens/` so the README and the site agree).
3. Update the `alt=""` and `<figcaption>` on the matching `<img>` so the
   description stays accurate. The alt text describes what is visible,
   including the numbers on screen.

| File | Surface | Used on |
|---|---|---|
| `patient-room.jpg` | Patient room: avatar, chat, live monitor, latched alarm, room navigator | index hero, rooms |
| `room-3d.jpg` | 3D bedside room with the live monitor, camera wheel and caption | rooms |
| `physical-exam.jpg` | Body map, technique chooser, auscultation point picker, examination log | rooms |
| `laboratory.jpg` | Catalogue, hospital-style report, worklist with Ready and Viewed | rooms |
| `radiology-worklist.jpg` | Imaging catalogue, ready/pending/viewed counters, pending worklist | rooms |
| `radiology-pacs.jpg` | DICOM reading room: dual coronal MRI viewports, series rail, window/level | rooms |
| `ecg-workstation.jpg` | 12-lead ECG workstation with calipers, lead map, retained measurements | rooms |
| `pathology-slide.jpg` | Whole-slide H&E viewer with scale bar, ellipse area, display-only panel | rooms |
| `debrief.jpg` | Case debrief with the discussant listening in voice mode | rooms |
| `tna-clusters.jpg` | Transition network analysis: three clusters, networks, state distributions | index |
| `oyon-signals.jpg` | Live Oyon signals: emotions, gaze heat map, rPPG, head pose, posture | index |
| `affect-analytics.jpg` | Post-session affect: co-occurrence map, heat strip, affect plane, dynamics | index |
| `gaze-analytics.jpg` | Screen zones, gaze centroids, gaze maps by room | index |
| `admin-cases.jpg` | Manage Cases with English, German, Spanish and Italian cases in one course | index |
| `cretic-icon.png` | CRETIC project emblem | index |
| `author.jpg` | Portrait of the author, fetched from saqr.me (`/assets/img/prof_pic.jpg`) | index, about |
