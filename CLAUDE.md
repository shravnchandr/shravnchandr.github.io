# CLAUDE.md

Guidance for Claude Code in this repository: the portfolio of Shravan Chandra, Machine Learning
Engineer, live at https://shravnchandr.github.io/ (GitHub Pages, deployed on every push to `master`).

## What the site is

A record, SC-2027: the work laid out as an album sleeve. Cover (sleeve, disc, tonearm, a hype sticker) → Tracklist
(Side A industry, Side B research; each track has liner notes, and FULL CASE tracks open a gatefold)
→ Discography (experience) → Hidden track (live fingerspelling on the camera, written as a score)
→ Personnel (skills as credits) → Back cover (contact, with a photo). The menu uses plain words
(Projects · Experience · Try it live · Skills · Contact); the record names stay as the section titles. Plus ⌘K search, an Accessibility Lab with a
motion-off switch, two themes (Sleeve light, Vinyl dark), a "Track not found" 404, and single
pages for each full case (`/a1/` …).

## Content rules

- **Facts come only from the résumé (`resumes/`) or a project's own repo.** Never invent a number,
  a tool or a "key decision". Keep the honest caveats ("on people it never saw", "estimated",
  "in beta", "what it doesn't show").
- **Privacy:** never put the résumé's phone number on the site. The email appears only on the back
  cover and in the JSON-LD. Never send personal details to outside services.
- **No availability, start-date or work-eligibility lines** (mentor feedback, Dec 2026).
- Side A tracks are internal work: each carries "INTERNAL WORK · NO PUBLIC CODE · DESCRIBED AT A
  PUBLIC-SAFE LEVEL".
- The GitHub profile (`dev/shravnchandr/`) and the LinkedIn cards (`LinkedIn/thumbnails/`) mirror
  the site. Change the site first, then them.

## Adding or changing a track

Follow `dev/ADDING-A-TRACK.md`. `dev/build.py` runs `check_record()` first and stops if the counts
written into the copy (cover and its hype sticker, back cover, side minutes, hidden-track number, Personnel totals,
search entries, sitemap, preview cards) disagree with the tracklist.

## Running and building

```bash
python3 -m http.server                                   # local: js/loader.js fetches html/*.html
python3 dev/build.py && python3 -m http.server -d _site  # the deployed page
python3 dev/make_cards.py                                # link-preview cards + icons (needs Chrome)
```

`dev/build.py` (standard library only): checks the record, inlines every `html/*.html` section into
`index.html`, bundles `css/main.css`'s imports into `css/site.<hash>.css`, content-hashes every
`js/*.js` (rewriting relative imports, in dependency order), builds the single pages from the
`<article class="case">` blocks in `html/overlays.html` with `html/single.html`, and writes `_site/`.
It fails on an import cycle or a module that still imports an unhashed name: write `import('./x.js')`
only in code, never in a comment, because the build finds imports with a regex.

`.github/workflows/pages.yml` runs the build, checks the result is static, and deploys `_site/`.

## Files

```
index.html · 404.html · app/index.html (→ the ASL Guide app) · sitemap.xml · robots.txt · icons · Shravan_Chandra_Resume.pdf
html/   header · cover · tracks · discography · bonus · personnel · back · overlays (gatefold, player, lab) · single (template)
css/    main.css imports variables, base, header, cover, tracks, player, gatefold, sections, bonus, search, a11y
js/     main (entry, deep links, legacy subway addresses) · tracks · player · sound · gatefold · tonearm
        bonus (score) · live (camera, lazy) · asl_model (weights, lazy) · search (lazy) · a11y · theme · utils · loader (local only)
assets/img/og/   preview cards, from dev/cards.html
assets/img/me.jpg   the back-cover photo: 720px, black and white, cropped on the face from me.png (the original, not deployed)
dev/    build.py · make_cards.py · cards.html · import_asl_model.py · ADDING-A-TRACK.md · linkedin-banner.html · shravnchandr/ (GitHub profile repo)
```

## Design

Paper and ink with three shapes (red circle, blue circle, gold bar). Archivo Black (display),
Newsreader (text), IBM Plex Mono (labels). Red = Side A, blue = Side B, gold = the current thing.
Tokens in `css/variables.css`; `[data-theme="vinyl"]` swaps paper and ink. Breakpoints 900 / 560 px;
`narrow()` in `js/utils.js` matches 900. Motion follows the OS and `html.no-motion`.

## Sound

Everything is synthesised in `js/sound.js` (no audio files) and stays off until the visitor turns
it on or presses Play. Each track is one chord (`data-chord`); the player plays four bars of it (9.6 s).
Side A uses an electric piano, Side B a soft voice with sevenths; `?mix=classic` plays the earlier
sound. The music ducks under the gatefold, and holds the current track while a case is open.
Every sound has a visual twin (key name, lit chord notes, eq bars, the score).

## Testing

No test suite: build, then drive the built page in headless Chrome through an iframe harness in
`_site/_t.html` (deleted afterwards), and check for script errors. Audio, the lock screen and a real
camera can't be checked headless.
