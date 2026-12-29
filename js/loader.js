/**
 * loader.js — local-only fragment injector.
 *
 * Each section lives in html/<name>.html. With `python3 -m http.server`, this fetches them
 * into index.html's <div id="frag-…"> placeholders, so a section can be edited and refreshed
 * with no build. dev/build.py writes the sections in for deployment and drops this script.
 *
 * Exposes window.__fragments.all (every fragment settled) for js/main.js.
 */

const FRAGMENTS = [
    { id: 'frag-header',      src: 'html/header.html' },
    { id: 'frag-cover',       src: 'html/cover.html' },
    { id: 'frag-tracks',      src: 'html/tracks.html' },
    { id: 'frag-discography', src: 'html/discography.html' },
    { id: 'frag-bonus',       src: 'html/bonus.html' },
    { id: 'frag-personnel',   src: 'html/personnel.html' },
    { id: 'frag-back',        src: 'html/back.html' },
    { id: 'frag-overlays',    src: 'html/overlays.html' },
];

async function loadFragment({ id, src }) {
    const placeholder = document.getElementById(id);
    if (!placeholder) return;
    try {
        const res = await fetch(src);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        placeholder.outerHTML = await res.text();
    } catch (err) {
        console.error(`[loader] ${src}:`, err);
        placeholder.textContent = `Failed to load ${src}. Serve the repo (python3 -m http.server) and refresh.`;
    }
}

if (FRAGMENTS.some(f => document.getElementById(f.id))) {
    window.__fragments = { all: Promise.all(FRAGMENTS.map(loadFragment)) };
} else {
    window.__fragments = { all: Promise.resolve() };
}
