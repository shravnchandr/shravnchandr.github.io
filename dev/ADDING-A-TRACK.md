# Adding a track to the record

A new project is a new track. Work through this list. `python3 dev/build.py` checks the counts
marked **(checked)** and stops with a list of whatever is out of step.

## 1. Decide where it goes

- **Side.** A is industry, B is research and accessible AI. Keep it to four to six tracks a side. When
  a side outgrows that, take a track off (the discography and résumé still have it) before
  making the side longer.
- **Position.** The first and last tracks on a side carry the most weight.
- **Renumbering breaks links.** Putting a track mid-side renumbers the ones after it, and
  `#notes-b3`, `/b3/` and the "B3" codes already appear on LinkedIn, on the GitHub profile and in
  résumés. If you renumber, add the old addresses to `LEGACY` in `js/main.js`. Adding the track
  at the end of a side avoids this.

## 2. Choose its chord

Each track is one chord (`data-chord` on its `<li>`). The player plays four bars of it, about 10 seconds.

- Side A today: C, F, G, Am. Good additions: **Dm** (`D F A`) or **Em** (`E G B`).
- Side B today: Am, Dm, Em, F (played with sevenths). Good additions: **G** (`G B D`) or **C** (`C E G`).
- End each side on a chord that feels like an ending: C on A; F or Am on B.
- Repeating a chord is fine. **Don't use B (`B D F`):** the player would label it "B minor".

## 3. The tracklist (`html/tracks.html`)

- A row: `id="trk-b5"`, `href="#notes-b5"`, `data-track="b5"`, the number, title, one-line result
  (the `tr` span) and length. Numbers run 01, 02, … with no gaps **(checked)**.
- **Length** is reading time in whole minutes: the full case if there is one, otherwise the
  liner notes. Compare with the existing tracks.
- Liner notes: an `<article class="notes" id="notes-b5" data-track="b5">` like the others: kicker,
  title, credit, body, producer's note, one headline metric **(checked)**.
- Side label: `SIDE B · … · N MIN` is the sum of the side's lengths **(checked)**.
- If it's on Side B, the hidden track's number moves up one **(checked)**.

## 4. The counts elsewhere on the page

- `html/cover.html`: "Side B · …, N tracks" **(checked)**. The hype sticker quotes A1's and B1's result lines word for word **(checked)**; change it only if a new track should be the side's hit.
- `html/back.html`: the liner credits, "Side B · N tracks" **(checked)**.
- `html/bonus.html`: the kicker "SIDE B · 0N · HIDDEN TRACK" **(checked)**.
- Search's "Play Side A" line counts its own tracks; no edit needed.

## 5. Links to it

- `js/search.js`: an entry with `code: 'B5'`, a label, a sub-line with the result, `go: { track: 'b5' }`
  (or `{ gate: 'b5' }` for a full case), and search words, including the tools and the numbers **(checked)**.
- `html/personnel.html`: add the code to each tool the project names. A new tool changes its
  section's count, the "N tools in 5 sections" line and search's "Personnel · N tools" **(checked)**.
- `html/discography.html`: "Featured on" for the role it belongs to, if any.
- Every `data-track` / `data-open` must name a real track **(checked)**.

## 6. If it gets a full case

- `html/overlays.html`: an `<article class="case" id="case-b5" data-track="b5" data-title="…" data-sub="…">`
  in album order, with its chapters and reading-time stamps. The build makes `/b5/` from it.
- The liner notes get the `Open the gatefold · full case →` link with `data-open="b5"` **(checked)**.
- `python3 dev/make_cards.py`: makes `assets/img/og/b5.png` (needs Chrome) **(checked)**.
- `sitemap.xml`: add `https://shravnchandr.github.io/b5/` **(checked)**.
- `404.html`: add a route (and its words to `WORDS`) for the addresses people might guess.

## 7. Outside the site

- `README.md`: the tracklist summary under "What's on the site".
- GitHub profile (`dev/shravnchandr/`): add the track to `TRACKS` and its tools to `STACK` in
  `github/build_profile.py`. The counts, minutes, hidden-track number and chips follow from those.
  Add its section to `README.md`, and update the tracklist and personnel `alt` text there. Then run
  `python3 github/build_profile.py`.
- `LinkedIn/thumbnails/`, if it's worth a featured card.
- Résumé, if it belongs there.

## 8. Check

```bash
python3 dev/build.py && python3 -m http.server -d _site
```

Play the side through once, to hear the new chord and see the run-out at the end.
