# Shravan Chandra — Portfolio

Machine Learning Engineer · Production ML, Applied GenAI, Accessible AI.
Former Senior ML Engineer at Bosch; Master of Data Science at UBC (June 2027).

**Live:** [shravnchandr.github.io](https://shravnchandr.github.io)

---

## What's on the site

The site is a record, SC-2027: the work laid out as an album sleeve.

- **Cover** — the sleeve, the disc and a tonearm, with a "featuring the hits" sticker on the shrink-wrap (A1's and B1's results, each linking to its track). **Play Side A** turns sound on and plays the tracks in order, with a mini player (pause, next, previous) that also shows on the lock screen through Media Session
- **Tracklist** — Side A (industry: predictive maintenance, Valfred, the 40 TB telemetry pipeline, circuit-board cost estimates, Goldman Sachs) and Side B (research and accessible AI: ASL Guide, signer-independent recognition, A Skip Is Not a No (music discovery), IEEE ICCAR 2022, a retinopathy classifier). Each track has liner notes with its result and key decision. Track lengths are honest reading times
- **Gatefold** — the full case for A1, A2, B1, B2 and B3, with timed chapters and a reading-progress line. Each also has its own **single** page (`/a1/`, `/a2/`, `/b1/`, `/b2/`, `/b3/`) with its own link-preview image, for sharing
- **Discography** — experience, newest first. Each role's artwork means something (a hand for UBC, a flagged anomaly for Senior MLE …), and each role links to the tracks it's featured on
- **Hidden track** — an ink drawing of "I love you" in ASL beside the heading, and the same fingerspelling model as ASL Guide (A–Z and 0–9; 84% on people it never saw) reads your camera entirely in the browser: MediaPipe hand landmarks → 63 values → a small MLP, no TensorFlow.js; nothing is uploaded. Letters A–G are written on a staff as notes and play when sound is on
- **Personnel** — the skills as album credits: tools used on a track are bold and link to it
- **Back cover** — contact (email, LinkedIn, GitHub, résumé) beside a black-and-white photo, and the liner credits
- The menu uses plain words (Projects · Experience · Try it live · Skills · Contact); the record names stay as the section titles
- ⌘K search across tracks, roles, the hidden track and the résumé
- An Accessibility Lab that outlines the page's ARIA structure, plus a motion-off switch (reduced motion is honoured too)
- Two themes, **Sleeve** (light) and **Vinyl** (dark), that follow the OS until you choose
- A 404, "Track not found", that links guessable addresses (`/resume`, `/projects`, `/asl` …) to the right place. Old subway-era links (`#case-valfred`, `#story` …) still land on their new sections

Nothing makes a sound until you press Play or turn sound on. All of it, music included, is synthesised with Web Audio.

## Design

A 12-inch sleeve in a modernist print style: paper and ink, three shapes (red circle, blue circle, gold bar), Archivo Black for display, Newsreader for reading, IBM Plex Mono for labels. Red marks Side A, blue Side B, gold the current thing (the playing track, the chapter you're on).

## How it's built

Fully static — no framework, no package manager; the only build is a small standard-library Python script.

- Sections live in `html/*.html`. On deploy, `dev/build.py` writes them into `index.html`, so the live page is complete HTML that any reader or crawler can read; locally, `js/loader.js` fetches them at runtime, so you edit and refresh with no build. Without JavaScript every track and its notes show, and the gatefold links go to the single pages
- `dev/build.py` also makes the single pages from the gatefold's cases in `html/overlays.html`, using `html/single.html` as the template
- `js/main.js` is the ES-module entry point; styles are `css/*`, imported by `css/main.css`
- `js/asl_model.js` holds ASL Guide's classifier weights, packed by `dev/import_asl_model.py` and loaded only when the camera is started
- The music is one continuous arpeggio that changes chord on the beat (100 bpm, four bars a track), through a reverb and compressor; side flips, the gatefold and the needle drop have short cues. No audio files
- Adding a project: follow `dev/ADDING-A-TRACK.md`; the build stops if the tracklist and the counts elsewhere disagree
- Link-preview images (`assets/img/og/`) and the icons are drawn in `dev/cards.html` and rendered by `python3 dev/make_cards.py` (needs Chrome). Re-run it after changing a case's title or results
- On deploy the CSS is bundled into one file and every JS module is named by a hash of its contents, so a deploy never mixes new HTML with cached files

## Running locally

```bash
python3 -m http.server   # ES modules and fetch() need a server (file:// won't work)
# open http://localhost:8000

python3 dev/build.py && python3 -m http.server -d _site   # preview the deployed (built) page
```

## Deployment

Push to `master` → a GitHub Action builds (`dev/build.py`) and deploys to GitHub Pages (about a minute). Images live in `assets/img/`; the root keeps only files that must be there (pages, icons, robots/sitemap, the public résumé PDF).

---

*Designed and built by Shravan Chandra.*
