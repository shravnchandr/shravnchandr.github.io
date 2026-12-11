# CLAUDE.md

This file provides guidance to Claude Code when working with code in this repository.

## Project Overview

Personal portfolio website for Shravan Chandra, Machine Learning Engineer (Production ML & Applied GenAI). Single-page application: hero with hiring snapshot, three-project overview, experience line map, three case studies (the ASL Guide one holds the pipeline replay), research, stack, contact (with a "Now" line). One page for every reader: short by default, with per-card drawers (`<details>`) for depth.

**Deployment target:** GitHub Pages (`shravnchandr.github.io`), auto-deploys on push to `master`.

---

## Running Locally

```bash
# Use a local server — direct file:// access breaks ES modules (CORS) and fetch()
python3 -m http.server
# Visit http://localhost:8000 — sections load from html/*.html at runtime, so edit and refresh

# Preview exactly what's deployed (sections written into index.html):
python3 dev/build.py && python3 -m http.server -d _site
```

---

## Architecture

**Fully static site** — no framework or package manager. You edit `html/*.html` partials and refresh; the only build is `dev/build.py` (standard-library Python), which the deploy workflow runs to write the partials into `index.html` (so the served page is static HTML) and to bundle the CSS into one content-hashed file.

The site uses an **NYC Subway signage** design (after the 1970 NYCTA Graphics Standards Manual): black station signs with a thin white rule, Helvetica, coloured route bullets, and a line map for the career. See *CSS Design System* below for the rules. All styles are under `css/`, all HTML fragments in `html/`, all JS in `js/`. The old `script.js` (single-file) has been replaced by ES modules.

### File Map

```
Root keeps only what must live there: the pages, files crawlers/browsers request
by fixed name, and the public résumé URL (already shared — never move it).

index.html                  # Shell: head, icon sprite, skeleton screens, persistent UI
404.html                    # Service-notice 404 page (GitHub Pages serves it for missing paths)
robots.txt · sitemap.xml    # Crawl rules + URL index
favicon.ico · favicon.svg · apple-touch-icon.png   # Icons (crawlers request /favicon.ico directly)
Shravan_Chandra_Resume.pdf  # Downloadable résumé — public URL, keep at root (built from resumes/resume.tex; keeps the phone number on purpose)
resumes/                    # Résumé sources, one per role type: resume.tex (master: ML Engineer / Applied Scientist), resume-genai-engineer.tex, resume-data-scientist.tex; resume-full.tex holds the longer bullets; ats/ has a keyword-match check against Greenhouse postings; submitted applications move to applied/<company-role>/ with their cover letter; .latexmkrc sends build files to .build/ — gitignored, local only

assets/img/
  memoji-128.jpg            # Logo avatar (nav, 404, social card, LinkedIn thumbnails)
  social-card.jpg           # 1200×630 link-preview card (og:image / twitter:image); source dev/social-card.html
  link_preview.jpg          # Square headshot, 800px (JSON-LD image; source photo for the card)

js/
  loader.js                 # Plain <script>: fetches html/*.html fragments in parallel, sets __sectionsReady
  main.js                   # ES module entry point — imports the other js/* modules and boots the app
  asl_model.js              # ASL Guide's classifier (A–Z, 0–9) + StandardScaler packed as Float32 base64 by dev/import_asl_model.py (window.ASL_MODEL_PACKED, row-major [out][in]); loaded lazily by webcam.js
  utils.js                  # Shared helpers: el(), makeOverlay(), makeTop3Row(), updateLetterDisplay(), showToast(), audioContextNow()
  theme.js                  # Theme toggle; follows OS by default (localStorage 'theme-v2' = explicit choice)
  nav.js                    # Mobile hamburger + active-section highlight + logo Easter egg
  scroll.js                 # Scroll-reveal, CountUp, back-to-top, smooth scroll
  asl.js                    # Procedural SVG ASL hand; random cycle + spellSequence() override
  demo.js                   # Scripted concept replay (HELLO WORLD → prototype grammar pass → output); pausable
  a11y.js                   # Accessibility Lab toggle + side panel (ARIA overlays)
  search.js                 # ⌘K semantic search overlay — keyword index, keyboard nav
  webcam.js                 # Live webcam ASL classifier: MediaPipe Tasks HandLandmarker + ASL Guide's MLP (same as the app)
  music.js                  # "Side B" Easter egg: spell MUSIC → A–G play their notes (Web Audio; lazy-loaded)
  layout.js                 # Moves the hero's ASL demo card below the project overview on single-column layouts
  reveal.js                 # ensureVisible(): opens the drawers around a scroll target + resets the #work case filter; filter chips; opens every drawer for print

.github/workflows/pages.yml # Build (dev/build.py) + deploy to GitHub Pages on push to master

html/                       # Section partials — the source; written into index.html at deploy time
  nav.html                  # <nav>: logo (memoji avatar + "Shravan Chandra"), links with section bullets, search, theme, a11y btn, "Contact" button (.v2-hire-btn)
  hero.html                 # Hero: headline, hiring board, ASL card (with #asl-motion-btn: Pause/Play for the hand, Try live, the "Spell a word" box) + a two-sentence caption
  impact.html               # At a glance: 3 project tiles (result + one-line ownership) linking to the case studies, + #overview-demo-slot  (01 · AT A GLANCE)
  story.html                # Experience line map (UBC now → Bosch roles → Goldman) + earlier education  (02 · EXPERIENCE)
  work.html                 # 3 case studies: maintenance, Valfred, ASL Guide (+ Architecture Trace and the pipeline replay drawer, #demo)  (03 · SELECTED WORK)
  research.html             # Research & Publications: sign-recognition research (#research-sign, with its own line of stations in a drawer), IEEE ICCAR paper, Retinopathy  (04 · RESEARCH · PUBLICATIONS)
  stack.html                # 5-column skills grid  (05 · STACK)
  contact.html              # One large "Next Stop" sign: h2, CTA buttons, the "Now" line (#now), accessibility line  (06 · NEXT STOP)

css/
  main.css                  # @import entry point (local); bundled into css/site.<hash>.css on deploy
  variables.css             # All design tokens: page palette (dark + light), sign colours, route colours (--r-*)
  base.css                  # body/reset rules, focus ring, .v2-section, section-header signs, .v2-modal-overlay, .v2-panel-close, FOUC guard, toast
  signage.css               # Route bullets (.v2-bullet[data-r]), .v2-sign, .v2-line-card, .v2-legend, .v2-card-badge, .v2-access
  skeleton.css              # Shimmer screens for nav/hero/impact/below-fold (visibility override trick)
  nav.css                   # .v2-nav sticky + mobile responsive
  hero.css                  # Hero layout, hiring board, ASL card + caption, wavy underline SVG
  impact.css                # At-a-glance project tiles
  demo.css                  # Pipeline replay (in the ASL Guide case's #demo drawer): webcam panel, pipeline panel, log
  story.css                 # Experience line map (stripes + stations), earlier education
  cards.css                 # .v2-panel-chrome, buttons (.v2-btn-*), case-study facts + summary + drawers, key-result rows, Architecture Trace, #work filter chips
  research.css              # Research section: featured card, the research line (.v2-research-line), bullet list
  stack.css                 # 5-col route tiles, one per skill category
  contact.css               # Contact sign, its buttons and the "Now" row
  a11y.css                  # Accessibility Lab toggle btn, side panel, ARIA highlight overlays
  search.css                # ⌘K overlay, modal, results list, nav trigger btn
  webcam.css                # Webcam video overlay, toggle button (.v2-webcam-*), status dot
  animations.css            # Spring keyframes, [data-m3-press], [data-hover-lift],
                            #   .animate-in, .stagger-2–5 — LOADED LAST

dev/
  build.py                  # Writes the html/ partials into index.html and bundles the CSS → _site/ (run by the deploy workflow)
  social-card.html          # Source of assets/img/social-card.jpg
  import_asl_model.py       # Packs ASL Guide's TF.js classifier into js/asl_model.js (re-run when the app's model changes)
  export_model.py           # Old PyTorch → JSON export for the previous 28-class model (gitignored, unused)
  linkedin-banner.html      # LinkedIn banner source (gitignored)
```

---

## How the Page Loads

Two modes, same code:

- **Deployed (built):** `dev/build.py` replaces every `<div id="frag-*">` placeholder (skeleton included) with its `html/*.html` partial and writes `_site/index.html`. The page arrives complete — readers that don't run JavaScript (AI summarisers, ATS scrapers, older crawlers) see every section. `js/loader.js` finds no placeholders, skips fetching and resolves `window.__fragments` immediately.
- **Local (source):** the repo's `index.html` keeps the placeholders, so `js/loader.js` fetches the partials at runtime, as below. Edit a partial, refresh, no build.

The section list lives in one place: the `FRAGMENTS` array in `js/loader.js` (the build reads it too).

```
index.html parsed  (local/source mode)
  │
  ├─ js/loader.js (plain <script>, runs immediately)
  │    └─ bootstrap() — fetch html/*.html in parallel (6s timeout per attempt, 3 retries)
  │         └─ each placeholder <div id="frag-*"> replaced by outerHTML of fetched fragment
  │         └─ window.__fragments = { critical, all }  (promises; never reject)
  │         └─ critical (nav + hero) settled → body.classList.remove('loading')  ← FOUC guard
  │
  └─ js/main.js (type="module", deferred by default)
       └─ __fragments.critical → initCore()     (theme, nav, back-to-top, skip link, ASL, a11y, search, webcam)
          __fragments.all      → initSections() (active nav, scroll reveal, CountUp, demo, demo-card placement) → markSectionsReady()
```

In local mode, below-fold placeholders keep showing skeletons until their own fetch settles, so a stalled section never blocks the hero. (The built page has no placeholders or skeletons.)

`body.loading { visibility: hidden }` (in `css/base.css`) prevents any flash while fragments are being fetched.

---

## Page Structure

Sections load in this order (matching `js/loader.js` FRAGMENTS array):

| # | Fragment | Section id | Description |
|---|---|---|---|
| 1 | nav.html | — | Sticky nav |
| 2 | hero.html | — | Headline + ASL demo card |
| 3 | impact.html | `#overview` | Three project tiles (01 · AT A GLANCE) |
| 4 | story.html | `#story` | Experience line map (02 · EXPERIENCE) |
| 5 | work.html | `#work` | Case studies (03 · SELECTED WORK) |
| 6 | research.html | `#research` | Research & Publications (04 · RESEARCH) |
| 7 | stack.html | `#stack` | Skills grid (05 · STACK) |
| 8 | contact.html | `#contact` | Contact + Now line (06 · NEXT STOP) |

### Hero CTAs
`.v2-split` résumé control (View ↗ | ⬇ download, two rectangles with a seam; excluded from the `[data-m3-press]` scale) + Contact me. The ASL overview tile is a stretched-link card (`.v2-tile--stretch`: the title link's `::after` covers the card, `.v2-tile-live` sits above it), because it has a second action (Try it live).

### Hero hiring snapshot
Under the name, `.v2-hero-routes` lists the specialties as route bullets (M Production ML · G Applied GenAI · A Accessible AI), matching the banner and social card. The name stays on one line from 390px (`clamp(48px, 6vw, 84px)`, `nowrap` above phones).
`<dl class="v2-glance v2-sign">` under the hero, an information board: based in / looking for (target roles) / education (MDS, graduating June 2027): three cells, no more (the route bullets above already name the strengths). Keep it in sync with `contact.html`, the UBC stop in `story.html` and the meta tags.
The caption under the ASL card is two short sentences, one `<span>` per line (`display: block; text-wrap: balance`), so no word sits on a line of its own; keep each sentence to one line at ≥1100px.

### Selected work (`#work`)
`<article class="v2-case">` per case study: `#case-maintenance`, `#case-valfred`, `#case-asl-guide`. Filter chips above them (`.v2-work-filter`, `data-work-filter`, single-select, cases hidden with `hidden`) reuse the `.v2-legend` style; each case ends with `.v2-tech-tags`. (Retinopathy lives in Research as `#research-retinopathy`; the sign-recognition research card is `#research-sign`.)
Each opens with a one-sentence `<p class="v2-case-summary">` (what I owned + the result), then **Key decision** (`<dl class="v2-case-facts">`), key results and tags. Everything else (Problem / What I owned or built / Result / Why… / Limitations / How it's measured, and the "Public-safe overview" diagram) sits in one `<details class="v2-case-more">` ("The full case: …"). The ASL Guide case also ends with two full-width drawers styled as `.v2-arch-trace`: System architecture, and the pipeline replay (`<details id="demo" class="v2-arch-trace v2-case-replay">`; it used to be section 5, and `#demo` still deep-links to it). The `#overview` tiles link here.

### Experience (`#story`)
`<ol class="v2-timeline">` drawn as a line map, with `#role-ubc` (current stop, "Now"), `#role-bosch-sr`, `#role-bosch-ml`, `#role-bosch-swe`, `#role-goldman`. Lines: M Production ML (blue), G Applied GenAI (purple), D Data infrastructure (orange), S Software (green); track columns M 0 · G 1 · D 2 · S 3. The key also lists A Accessible AI & sign language (yellow: ASL Guide, sign-language research) and R Research & coursework (teal `#00a1de`, distinct from S green: retinopathy, PES and the student projects on LinkedIn) — neither has a track column. In Stack, Languages uses a grey **L** (the L train's colour) so it doesn't share Infrastructure's green S. **M is only for production ML**; academic and student work uses R. The same meanings apply to the LinkedIn thumbnails, where a card's badge and its coloured bar always match.
**No availability, start-date or work-eligibility lines anywhere** (hero, hiring board, Now, Contact, meta, social card, search, GitHub profile, résumé) — mentor feedback, Dec 2026: it reads as eager and recruiters ask on forms. The UBC stop and the hiring board's Education cell give the graduation date (June 2027); that is the only timing on the site. Anything more is for recruiter calls and application forms.
Each stop has a `.v2-tl-station` spanning the columns it serves (`--from`/`--to`) and a `.v2-tl-stripe` (`--i`) for each line shared with the **next** stop — update both when roles change. Every role shows its one-line outcome, with the full bullets in `<details class="v2-tl-more">` ("More about this role"). Bullets lead with the result in `<strong>`. `#education` holds earlier education (PES).

### One page, per-card drawers (mentor feedback, Dec 2026)
There are no global reading depths any more (the Express / Local / All stops selector, `js/pace.js`, was removed: Express hid the case studies, and the machinery cost more than it gave). The page is short by default and depth lives in `<details>` on each card: role details (`.v2-tl-more`), the full case (`.v2-case-more`), System architecture and the pipeline replay (`.v2-arch-trace`), and the research contributions + line (`.v2-research-more`). Old `?pace=` links still load the page; the parameter is ignored.
- Drawer content is in the HTML, so crawlers, ATS scrapers and AI summarisers read all of it; Chrome's find-in-page opens a drawer on a match; `js/reveal.js` opens every drawer for printing (`beforeprint`) and closes them again after.
- **`ensureVisible(target)`** (`js/reveal.js`): opens every `<details>` around the target (or the target itself, e.g. `#demo`; a role `.v2-tl-item` opens its own drawer), resets the `#work` filter if it hides the target, and finishes the target card's scroll-reveal instantly (a card still offset by `.animate-on-scroll` would otherwise land ~36px high, under the nav). The delegated click handler runs it for every in-page link; `scrollToHash()`, the `hashchange` handler and search's `_reveal` call it before scrolling. Anything new that can be linked to inside a drawer works without registration.
- Measured at 1440px with every drawer closed: ~1,330 words visible (hero ~200, Work ~390, Research ~260).
- **Toast:** `showToast()` / `announce()` in `utils.js` (styles in `css/base.css`), a black sign; used by the theme toggle and Side B; screen readers hear it via `#copy-status`. Its selectors are `.v2-sign.v2-toast`: `signage.css` loads after `base.css`, and a bare `.v2-toast` loses `position: fixed` to `.v2-sign { position: relative }` (the toast then renders at the bottom of the page).
- **Phones keep each case's Key results** (the Result row that used to repeat them is inside the closed drawer). `.v2-case > * { min-width: 0 }` stops the replay and architecture drawers from stretching a case past a 320px screen; check new wide content with every drawer open at 320px.

### Deep links (`/#work`, `/#case-valfred`, …)
Sections are injected after load, so the browser's own jump to `location.hash` usually misses. `scrollToHash()` in `js/main.js` jumps once sections are ready and again after fonts/load settle (skipped if the visitor has already scrolled), opens a collapsed experience entry, and reveals a scroll-reveal card first so it lands on its final position. Every target has `scroll-margin-top: 88px`.

### Responsive demo placement
On single-column layouts (≤1024px) `js/layout.js` moves `.v2-hero-right` (the ASL demo card) into `#overview-demo-slot`, after the three project tiles, and back when the layout widens; `hero.css` hides it inside the hero at that width so it never flashes there first.

### Easter eggs (opt-in only — nothing triggers on its own or moves the layout; sound only after the visitor spells MUSIC)
- **Fingerspell H-I** in "Try live" (`js/webcam.js`, `SECRET`): two letters that hold steady (the same ones announced to screen readers) within 6s show a small "Next stop: a conversation" sign over the canvas, with the email. The hint "psst: try signing H-I" appears only once the camera runs.
- **404 page** (`404.html`, root): a service notice with the line map back to each section. Self-contained (inline CSS, absolute links) because GitHub Pages serves it for any missing path. A small inline script shows the requested path and, when a segment looks like a known stop (`/resume`, `/cv`, `/projects`, `/asl`, `/contact`, `/github` …, table `STOPS`), an "Alternate service" link straight to it. The main button is "Board the next train" (home).
- **Side B** (`js/music.js`): on the subway A–G are routes, in music they're notes. Spelling **MUSIC** in the hero's "Spell a word" box, or picking the hidden **Side B** result in ⌘K ("music", "jam", "busker", "sound", "chime"…; not "side" or "notes", which other searches use), toggles sound (toast). On plays the blue line as a chord (A3–C4–E4, A minor, rising); off plays the R142/R160 **door-closing chime**, a descending major third C♯5 → A4 in a marimba-like tone (`CHIME` in `music.js`; tune by ear). While on, every A–G the hand shows plays its note (octave 4, soft electric-piano sine, low-passed, quiet), from typed words and from letters fingerspelled in Try live. Letters reach it as `asl:sign` window events (`asl.js` for spelled sequences, `webcam.js` for steady live letters). The module is imported only on that opt-in; the AudioContext is created synchronously in the click or submit handler (`audioContextNow()` in `utils.js`) and passed to `toggleMusic(pre)`, because Safari can expire the gesture while the module loads (a still-suspended context wakes on the next click or key). No audio files. The choice lasts for the tab (`sessionStorage['side-b']`): after a reload `main.js` calls `restoreMusic()`, and audio wakes on the next click or key press. On the 404 page, "Board the next train" plays the same chime (an inline copy of `CHIME`; keep the two in step) before navigating, only if Side B is on; `/music`, `/side-b`, `/busker` and `/jam` reroute to the hero. Hinted only in the console note.
- **Console note** in `js/main.js` for engineers who open DevTools.

### Draft placeholders
`<span class="v2-todo">TODO: …</span>` marks facts still to be supplied (styled as dashed orange chips). `grep -rn v2-todo html/` must return nothing before publishing.

---

## JavaScript Architecture

All modules use ES module syntax (`export function init*()`).

### `js/main.js` (entry point)
```js
import { initTheme }    from './theme.js';
import { initNav }      from './nav.js';
import { initScroll }   from './scroll.js';
import { initASL }      from './asl.js';
import { initDemo }     from './demo.js';
import { initA11yLab }  from './a11y.js';
import { initSearch }   from './search.js';
import { initWebcam }   from './webcam.js';

function initApp() { /* calls all inits + console Easter egg */ }

if (window.__sectionsReady) initApp();
else window.__onSectionsReady = initApp;
```

### `js/utils.js`
Shared DOM/UI helpers imported by `a11y.js`, `search.js`, `asl.js`, `webcam.js`, `scroll.js`, `nav.js`, `demo.js`.

- `el(tag, cls, attrs)` — creates an element, sets className, applies attr key/value pairs
- `makeOverlay(extraClass, ariaLabel)` — builds the standard modal overlay div with `role="dialog"`, `aria-modal`, `aria-hidden`; base styles from `.v2-modal-overlay` in `css/base.css`
- `makeTop3Row(rank, letter, pct, isTop)` — builds a `.v2-t3-row` confidence bar row (label + fill bar)
- `updateLetterDisplay(letterEl, key, prevKey)` — swaps letter text and re-triggers `m3LetterPop` animation via reflow
- `createModal(overlay, openClass)` — APG modal behaviour: inerts the rest of `<body>`, locks page scrolling, traps Tab, Escape closes, restores focus and scrolling; one modal at a time (`isModalOpen()`)
- `renderTop3(container, rows)` — renders Top-3 rows, reusing existing nodes
- `prefersReducedMotion()` / `scrollToEl(el)` — motion-aware helpers
- `clearEl(element)` — removes all child nodes from a DOM element; replaces the repeated `while (el.firstChild) el.removeChild(el.firstChild)` idiom
- `showToast(msg, ms)` / `announce(msg)` — the toast sign, and the screen-reader announcement it also makes
- `audioContextNow()` — a started AudioContext, created synchronously in a click/submit handler before awaiting `import('./music.js')` (Safari can expire the gesture during the import)
- `routeFor(key)` — subway route colour for a sign key (the site's own lines first — M blue, G purple, D orange, S green, A yellow, R teal — then MTA colours for other letters, e.g. C/E blue, N/Q/W yellow, L grey; no route → `none`). `updateLetterDisplay` sets it as `data-r`, so the prediction letter is a route bullet; `demo.js` does the same for its overlay letter

### `js/asl.js`
Exports `initASL`, `SIGNS`, `CONNECTIONS`, `spellSequence`, `pauseASL`, `resumeASL`, `drawHandPose`.

- `SPEC`: 36-entry dict mapping sign keys → `[thumbState, idx, mid, rng, pnk]` finger states (module-internal, not exported)
- `SIGNS`: 36 ASL poses (A–Z + 0–9), each a 21-point array `[[x,y], …]` (procedural rendering geometry built from SPEC via `buildPose`)
- `CONNECTIONS`: 21 MediaPipe-style connection pairs for drawing the skeleton
- `buildPose(thumb, index, middle, ring, pinky)`: composes pose from per-finger states
- State machine: **hold** 1100ms → **morph** 420ms, lerped with `easeIO`
- `updatePanel(key, conf)`: re-triggers `m3LetterPop` CSS animation on letter change
- Single RAF loop, runs only when not paused (webcam), visible (`document.hidden`) and on-screen (IntersectionObserver)
- Reduced motion: SVG infrastructure + `drawHandPose` still built; a static pose is shown instead of the cycle. The preference is watched live (`matchMedia` change), and `#asl-motion-btn` in the card header pauses/plays the cycle (WCAG 2.2.2; hidden when reduced motion is on)
- `spellSequence(letters, onDone?)`: module-level override — sets `_seqQueue`; on the next `tick()` frame the state machine hijacks to the sequence at 2× speed (hold 550ms / morph 280ms) then resumes random cycle. Silently ignored if a sequence is already playing.
- `pauseASL()` / `resumeASL()` / `drawHandPose(pose)` / `hideHandPose()`: refs wired inside `initASL`; called by `webcam.js` to pause the random cycle and draw live MediaPipe landmarks instead.
- Each letter a spelled sequence shows (including the last) is dispatched as a `window` `asl:sign` event (`{key, source: 'spell'}`); `webcam.js` does the same for steady live letters (`source: 'live'`). `js/music.js` listens. The random idle cycle sends nothing.

### `js/nav.js`
- `initMobileMenu`: hamburger toggle, close on link click or outside click. The compact menu only applies under `html.js-nav` (set by the inline script in `<head>`); without JavaScript the links wrap onto their own row and the hamburger stays hidden. Compact menu at ≤1280px (`MOBILE_MQ`, matching `css/nav.css`); nav stays `position: sticky` at every viewport width
- Links: 2 Experience · 3 Work · 4 Research · 5 Stack; `6 Contact` (`.v2-nav-contact`) shows only in the compact menu, since the "Contact" button (`.v2-hire-btn`) covers it on wide screens
- `initActiveNav`: IntersectionObserver highlights the active nav link
- `initLogoEasterEgg`: clicking `.v2-logo` calls `spellSequence(['S','H','R','A','V','A','N'])` and smooth-scrolls to top; `preventDefault` suppresses the `href="/"` reload

### `js/a11y.js`
- `initA11yLab()` — wires `#a11y-lab-btn` (nav) and `#a11y-panel` (persistent aside in index.html)
- `_buildPanel(panel)` — constructs side panel via pure DOM manipulation (no innerHTML): header + close button, colour legend, 6 feature rows
- `setActive(on)` — toggles `body.a11y-lab`, `aria-pressed`, `.v2-a11y-panel--open`, `aria-hidden`; persists to `localStorage` key `a11y-lab`. Closing from the panel's own button returns focus to `#a11y-lab-btn` (the panel goes inert)
- `body.a11y-lab` activates CSS outline overlays in `css/a11y.css`: orange dashes on landmarks, teal on `aria-label` elements, purple on `aria-live` regions

### `js/search.js`
- `initSearch()` — builds the search overlay via DOM, binds `⌘K`/`Ctrl+K`, wires `#search-trigger` in the nav
- `INDEX`: 18 entries (projects/case studies, research, experience, education, Stack, Now, Demo, Contact, Résumé, and the hidden Side B, which toggles `js/music.js` instead of scrolling), each with `tokens[]`, `label`, `sub`, `route` (`[letter, colour]`) and either `target` (a selector) or `href` (the Résumé opens the PDF in a new tab; it shows a file icon, not a bullet). `LINES` lists entries that serve several lines; they render as a `.v2-transfer` pill, as on the page. The UBC entry jumps to `#role-ubc`, PES to `#education`, the IEEE paper to `#research-iccar`. Enter with nothing highlighted opens the top match (but not a fallback suggestion under "No station matches")
- Choosing a result inside a drawer opens it (`ensureVisible`). The input row is a black sign (no route colour); no match shows a small service notice plus five fallback stops
- `_query(raw)` — tokenises query (strips stop words, normalises), scores against `INDEX`:
  - Exact match: `+5` (len ≥ 5), `+3` (len ≥ 3), `+1` (short)
  - Prefix match (query is prefix of token, len ≥ 3): `+2`
  - Substring match (query inside token, len ≥ 3): `+1`
  - A trailing plural `s` is also tried (`projects` → `project`)
  - Every entry carries section words (`project`/`work`, `research`/`paper`, `experience`/`job`, `education`) so category queries return the whole group
  - **No `w.includes(t)` direction** — avoids false positives (e.g. token `"ecu"` inside query `"because"`)
- Results grouped into Projects / Experience & Education; keyboard nav (↑↓ Enter Escape)
- Choosing a `target` entry calls `_reveal(selector)`: waits for `sectionsReady`, expands a collapsed timeline entry, scrolls to the target

### `js/demo.js`
Imports `SIGNS`, `CONNECTIONS` from `./asl.js`.

- Scripted sequence: `H E L L O · W O R L D`
- Updates `#demo-asl-svg`, `#demo-buffer`, `#demo-grammar`, `#demo-output`, `#demo-log`
- Lives in the `#demo` drawer of the ASL Guide case; fires the first time `.v2-demo-card` is on screen (IntersectionObserver, threshold 0.25), which a closed drawer never is, so it plays when the reader opens it
- `#demo-replay-btn` pauses/resumes while the replay plays (WCAG 2.2.2) and replays once it has finished; turning reduced motion on mid-replay jumps to the finished state
- It's a **concept**: recognition matches ASL Guide, but the app's grammar agent runs English → ASL gloss, so the copy calls the grammar pass a prototype
- No innerHTML — all DOM updates via `createElement` / `textContent` / `appendChild`

### `js/webcam.js`
"Try live" runs **the same recognition as the ASL Guide app**, so the card's "84% on new signers · 36 classes" describes what the visitor is actually using:
- **Model:** ASL Guide's fingerspelling classifier (trained in `~/Projects/asl-basics`, shipped in ASL-App `public/models/asl-classifier/`): MLP 63 → 256 → 128 → 36, labels A–Z and 0–9; 84.4% mean over 5 datasets on unseen signers, 91.0% leaving out look-alike handshapes, trained with mirroring (82.1% on simulated left hands). `dev/import_asl_model.py` packs it into `js/asl_model.js` (`window.ASL_MODEL_PACKED = {shapes, labels, b64}`: mean, scale, then each layer's weights row-major `[out][in]` — the TF.js `[in][out]` kernels transposed — and bias). Re-run it whenever the app's model changes. No TensorFlow.js: `_dense()` runs the three layers on Float32Arrays sized from `shapes`; it matches TF.js top-1 on 500/500 inputs (max probability difference 2e-7)
- **Hand tracking:** `@mediapipe/tasks-vision` HandLandmarker, **pinned to the app's version (0.10.32), model file and thresholds** (VIDEO mode, 1 hand, 0.7 / 0.7 / 0.5; GPU delegate with CPU fallback), dynamic-imported from jsDelivr on first click alongside `js/asl_model.js`. Keep these in step with ASL-App `src/hooks/useHandDetection.ts`, because the accuracy was measured on its landmarks
- `_sendFrame` calls `detectForVideo(video, now)` once per new video frame; `_onResults` draws `landmarks[0]` (`drawHandPose`) and classifies `worldLandmarks[0]` → StandardScaler → MLP → softmax → top-3
- Letters that hold steady (`STABLE_FRAMES`, ≥ `ANNOUNCE_MIN_CONF`) are announced and appended to the buffer. The model has no gesture for space or delete, so the buffer bar has **Space / Delete / Clear** buttons (shown once there is text)
- `initWebcam()` wires `#webcam-toggle` and hides it if `getUserMedia` is unavailable

### `js/scroll.js`
- `initScrollReveal`: adds `.show` to `.animate-on-scroll` on intersection (threshold 0.12)
- `initCountUp`: parses `.v2-metric-val` text (e.g. `€300K+`) and counts up on intersection. Nothing uses it at the moment: the overview tiles and the experience line deliberately have no count-up or scroll reveal, so they're complete on first paint for quick scanning
- `initBackToTop`: shows `#back-to-top` after 300px scroll
- `initSkipLink`: in-page links use native fragment navigation (smooth via CSS `scroll-behavior`); the skip link also focuses `<main>`

---

## CSS Design System

### Subway signage rules
Based on the 1970 NYCTA Graphics Standards Manual (Vignelli/Noorda, Unimark). Keep to these when adding anything:
- **Colour = route.** Accent colours appear only on route bullets and lines (`--r-*`); text, numbers and links stay black/white. Cards carry their route via `data-r` on a `.v2-line-card` (6px line on top).
- **Signs are black in both themes** (`.v2-sign`: `--sign-bg`, white text, thin white rule near the top), kept for focal points: the hiring snapshot, the ASL card strips and canvas, earlier education, contact. Section headers are lighter **route strips**: a 6px rule in the section's colour (`data-r` on the header) above the bullet + name. Content cards are `.v2-line-card`.
- **One sans:** the Helvetica stack (`--font-sign`). Sign names are Medium (500), bullets Bold (700), as in the manual. Fira Code (`--font-mono`) only for code, logs and live data.
- **Transfers:** a project where two lines meet shows both bullets in a `.v2-transfer` pill (white, black ring, like a line-map station) in its badge, with `role="img"` and an `aria-label` naming both lines. Used only on ASL Guide (A + G), in its overview tile and case study.
- **Circles are reserved for route bullets**; everything else is a rectangle (`--radius: 4px`). Work in progress is labelled in words ("In progress"), not with a different bullet shape.
- **No gradients, glows or tinted shadows.**
- Sections and their routes: 1 At a Glance (red) · 2 Experience (blue) · 3 Selected Work (orange) · 4 Research (purple) · 5 Stack (green) · 6 Next Stop (grey). (Pipeline Replay and Now were folded into the ASL Guide case and the contact sign; `#demo` and `#now` still resolve.) Nav links carry the same bullets.
- Bullet letters reach ≥4.5:1 on their fill. On the light theme, bullets and lines get a thin outline, because yellow and lime are under 3:1 on white.

Section header markup:
```html
<div class="v2-section-header" data-r="blue">
    <div class="v2-section-name"><span class="v2-bullet" data-r="blue" aria-hidden="true">2</span>Experience</div>
    <div class="v2-section-meta">short summary</div>
</div>
```

### Theme (follows OS by default)
`:root` in `css/variables.css` defines the dark palette; `body.light-theme` overrides it ("the map": a warm paper ground `#f4f1ea`, near-white cards, signs stay black; keep the tint this subtle, as warmer reads as yellowed on warm-shifted screens). With no saved choice the page follows `prefers-color-scheme`; an inline script at the top of `<body>` in `index.html` applies the class before first paint, and `js/theme.js` wires the toggle and live OS changes. Choosing the OS's own theme clears the saved key. The themes are named after the MTA's maps: dark is the **Late Nights** map (crescent icon on the toggle, "Late Nights map" in the footer), light the **daytime** map; the toggle's `aria-label` names the current map and the action, and switching announces it via `showToast`. Theme key in localStorage is `theme-v2` (the old key `theme` drove the legacy dark-theme/light-theme class system — do not reuse it).

### Tokens (in `css/variables.css`)
```css
--v2-bg / --v2-band / --v2-surface / --v2-surface-hi / --v2-surface-hi2 / --v2-border   /* page, alternate section band, cards, insets */
--v2-text / --v2-text-dim / --v2-text-muted                                 /* text; muted ≥4.8:1 everywhere */
--v2-neural / --v2-data / --v2-inference   /* text-safe purple / green / orange, for rare meaningful colour */
--sign-bg / --sign-text / --sign-dim / --sign-rule                           /* signs, same in both themes */
--r-blue … --r-none, each with --r-*-on                                     /* route fills + letter colour */
--font-sign / --font-mono / --radius / --v2-focus
```
`[data-r="blue"]` etc. (in `signage.css`) expose a route as `--c` / `--on` to the element and its children. Components read them with a fallback (`var(--c, …)`) — never set `--c` as a default on a class, or it will beat `[data-r]` on the same element.

### Motion (`css/animations.css`)
- `[data-m3-press]` — spring press-state on buttons (scale 0.94 on active, bounce back)
- `[data-hover-lift]` — cards translateY(-3px) with spring easing on hover
- `m3LetterPop` keyframe — spring-scale pop for the ASL prediction letter on change
- `pop`, `blink` keyframes — used by demo section
- `.animate-in` — fires on page load (hero columns), not scroll-gated
- `.stagger-2` → `transition-delay: 90ms`, `.stagger-3` → 180ms, etc.
- `@media (prefers-reduced-motion: reduce)` — disables all the above

### `body.loading` FOUC guard
`js/loader.js` adds `body.loading` before fetching; `css/base.css` has `body.loading { visibility: hidden }`. Removed once all fragments are injected.

CSS `visibility` is inherited but can be overridden by descendants. `css/skeleton.css` uses this:
```css
body.loading .v2-skeleton { visibility: visible; }
```
This lets skeleton shimmer screens show while the real content stays hidden — no JS required.

### Architecture Trace
The ASL Guide case study (`#case-asl-guide`) contains a `<details class="v2-arch-trace">` as a third child of the grid. `.v2-case .v2-arch-trace` in `css/cards.css` sets `grid-column: 1 / -1` so it spans both columns. Each layer is a line (browser green, API orange, data purple). Styling lives in `css/cards.css`.

### Layout grid
One container for every section, hero included: 1320px max width, 56px gutters (24px ≤1024px, 16px ≤600px) — `.v2-inner` in `base.css`, `.v2-hero-inner` in `hero.css`. The contact sign is a named narrower variant (1000px). Key-result rows are a `max-content | 1fr` grid so values never shrink into their descriptions, stacking ≤400px. Stack: 5 columns above 1320px, 3 down to 701px, 2 down to 520px, then 1; titles reserve two lines (≥520px) so tag rows start level. The list is curated (37 tools, Dec 2026): tools any Python user has (Jupyter, Pandas), HTML/CSS, Power BI and Keras were cut to keep the signal senior; when it changes, update the header's count and the Stack entry in `js/search.js` (label and tokens). Header controls are 44px. On phones (≤768px) the floating résumé button is hidden (the hero has one), and back-to-top shows only while scrolling up and steps aside over the footer (`js/scroll.js`).

### Transition rule
Only `color` is transitioned on `body` and surface elements — never `background` shorthand (it flashes the wrong theme's surface on toggle).

---

## ASL Hand Skeleton

The `SIGNS` dict contains 21-point pose arrays in MediaPipe landmark order:

```
0: wrist
1–4: thumb (CMC → TIP)
5–8: index  (MCP → TIP)
9–12: middle (MCP → TIP)
13–16: ring   (MCP → TIP)
17–20: pinky  (MCP → TIP)
```

Finger states: `ext`, `extL`, `extR`, `side`, `bent`, `curl`
Thumb states: `up`, `side`, `side2`, `across`, `tuck`, `curl`

The SVG viewBox is `0 0 100 125`. WRIST is at `[50, 112]`.

---

## External Dependencies

| Dependency | Used for |
|---|---|
| Font Awesome Free 6.7.2 icons | **Inlined** as an SVG sprite at the top of `<body>` in `index.html` (20 symbols, CC BY 4.0) — no icon font or CDN request. Use `<svg class="icon" aria-hidden="true"><use href="#i-NAME"/></svg>` in HTML, or `icon()` / `setIcon()` from `js/utils.js`. To add one: copy its path from `@fortawesome/fontawesome-free@6.7.2/svgs/` into a new `<symbol id="i-NAME">` |
| Fira Code (Google Fonts) | Code, logs and live data only |
| Helvetica Neue / Helvetica / Arial (system) | All other type — no download |

No npm, no webpack, no React. The build (`dev/build.py`) is standard-library Python.

---

## SEO / Meta

- `<meta name="description">` — plain text for crawlers
- Open Graph + Twitter card tags — for social link unfurls
- JSON-LD `Person` schema — for Google rich results
- `assets/img/social-card.jpg` — 1200×630 link-preview card; regenerate it when the title or availability changes (source: `dev/social-card.html`, screenshot at 1200×630 in Chrome). Export as JPEG: `sips -s format jpeg -s formatOptions 88 card.png --out social-card.jpg`

When updating bio copy, keep all four in sync: hero text, `<meta name="description">`, `og:description`, and JSON-LD `description`.

---

## Deployment

Push to `master` → `.github/workflows/pages.yml` runs `dev/build.py`, checks that no placeholder is left and that the page links the bundled stylesheet, and deploys `_site/` to GitHub Pages (repo Settings → Pages → Source: **GitHub Actions**). About a minute. `_site/` is gitignored — never commit it.

**CSS & JS caching:** nothing to bump. `dev/build.py` concatenates and minifies `css/main.css`'s `@import`s (excluding `skeleton.css`, which is unneeded once sections are inlined) into `css/site.<hash>.css`, strips `js/loader.js`, content-hashes every `js/*.js` module (rewriting internal relative imports), and injects `<link rel="modulepreload">` for eager modules. `search.js`, `webcam.js` and `music.js` are lazy-loaded on first interaction. The build finds dependencies with a regex, so an `import('./x.js')` written inside a **comment** still counts as an import (and can create a cycle that breaks the hashed file names): describe imports in comments without that exact syntax. Source files carry no `?v=` strings (the `?v=` on the favicons and social card are separate, for crawler caches). Keep CSS free of nested `@import` and relative `url()`s that would break when bundled; the build fails on a nested `@import`.

```bash
git add -p          # stage selectively — never commit .env or credentials
git commit -m "feat: your message"
git push origin master
```
