/**
 * js/main.js — ES module entry point. Waits for the sections (fetched by js/loader.js locally;
 * already in the page when built), then wires each part of the record. Search loads on first use.
 */
import { $, copyText, isModalOpen, scrollToEl, narrow } from './utils.js';
import { initTheme } from './theme.js';
import { initSound, chord } from './sound.js';
import { initTracks, initTrackLinks, select, setSide, track, state } from './tracks.js';
import { initPlayer } from './player.js';
import { initTonearm } from './tonearm.js';
import { initGatefold } from './gatefold.js';
import { initBonus } from './bonus.js';
import { initA11yLab } from './a11y.js';

/* ── Search: ⌘K / Ctrl K, loaded on first use ── */
let searchMod = null;
async function toggleSearch() {
    searchMod = searchMod || await import('./search.js');
    searchMod.toggleSearch();
}
function initSearchTrigger() {
    const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
    const trigger = $('#search-trigger');
    if (trigger) {
        trigger.querySelector('kbd').textContent = isMac ? '⌘K' : 'Ctrl K';
        trigger.setAttribute('aria-label', `Search the record (${isMac ? '⌘K' : 'Ctrl+K'})`);
        trigger.addEventListener('click', () => { if (!isModalOpen()) toggleSearch(); });
    }
    document.addEventListener('keydown', e => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            if (searchMod?.isSearchOpen() || !isModalOpen()) toggleSearch();
        }
    });
}

/* ── Back cover: copy email, the year ── */
function initBack() {
    const y = $('#year');
    if (y) y.textContent = new Date().getFullYear();
    const btn = $('#copyMail');
    let timer = 0;
    btn?.addEventListener('click', async () => {
        const addr = btn.dataset.copy, msg = $('#copied');
        msg.textContent = (await copyText(addr)) ? `✓ Copied ${addr}` : `${addr} (select and copy)`;
        clearTimeout(timer);
        timer = setTimeout(() => { msg.textContent = ''; }, 3000);
    });
}

/* ── Deep links ──
   #notes-a1 selects that track; #role-sr opens that role's liner notes. Addresses from the
   previous (subway) version of the site, still on LinkedIn and résumés, land on their new home. */
const LEGACY = {
    'case-maintenance': '#a1', 'case-valfred': '#a2', 'case-asl-guide': '#b1', 'research-sign': '#b2',
    'research-iccar': '#notes-b4', 'research-retinopathy': '#notes-b5',
    overview: '#tracks', work: '#tracks', research: '#tracks', story: '#discography', education: '#role-pes',
    'role-bosch-sr': '#role-sr', 'role-bosch-ml': '#role-mle', 'role-bosch-swe': '#role-dev', 'role-goldman': '#role-gs',
    stack: '#personnel', contact: '#booking', now: '#booking', demo: '#bonus', 'main-content': '#main',
};
function fromHash() {
    const raw = decodeURIComponent(location.hash.slice(1));
    let h = raw.toLowerCase(), moved = h !== raw;   // the browser only scrolls to an exact id
    if (LEGACY[h]) {
        history.replaceState(null, '', LEGACY[h]); h = LEGACY[h].slice(1); moved = true;
        if (/^[ab]\d$/.test(h)) return dispatchEvent(new HashChangeEvent('hashchange'));   // the gatefold opens it
    }
    // #side-a / #side-b: turn the record over, then show the tracklist
    const side = h.match(/^side-([ab])$/);
    if (side) {
        setSide(side[1].toUpperCase(), null, { audible: false });
        requestAnimationFrame(() => scrollToEl($('#tracks')));
        return;
    }
    const m = h.match(/^notes-([ab]\d)$/);
    if (m && track(m[1])) {
        select(m[1]);
        requestAnimationFrame(() => scrollToEl(narrow() ? track(m[1]).notes : $('#tracks')));
        return;
    }
    const role = h.match(/^role-(\w+)$/) && document.getElementById(h);
    if (role) {
        const d = role.querySelector('details');
        if (d) d.open = true;
        requestAnimationFrame(() => role.scrollIntoView({ block: 'start' }));
        return;
    }
    // Any other section (including old addresses rewritten above, or a different case: #Tracks)
    const target = h && !/^[ab]\d$/.test(h) && document.getElementById(h);
    if (target && moved) requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
}

/* ── Phone nav: a fade on the edge that still has links past it ── */
function initNavEdge() {
    const links = $('.links');
    if (!links) return;
    const mark = () => {
        const more = links.scrollWidth - links.clientWidth;
        links.classList.toggle('more-r', more > 2 && links.scrollLeft < more - 2);
        links.classList.toggle('more-l', links.scrollLeft > 2);
    };
    links.addEventListener('scroll', mark, { passive: true });
    addEventListener('resize', mark);
    mark();
}

function init() {
    initTheme();
    initSound(() => { if (!state.playing) chord(track(state.id)?.chord, state.side); });   // no stab over the music
    initTracks();
    initTrackLinks();
    initPlayer();
    initTonearm();
    initGatefold();
    initBonus();
    initA11yLab();
    initSearchTrigger();
    initBack();
    initNavEdge();
    fromHash();
    addEventListener('hashchange', fromHash);
    // On a very slow connection the inline fallback may have dropped html.js; everything works now
    document.documentElement.classList.add('js');
    window.__recordReady = true;
}

(window.__fragments?.all || Promise.resolve()).then(init);
