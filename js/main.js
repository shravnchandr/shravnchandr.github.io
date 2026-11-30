/**
 * js/main.js — ES module entry point.
 * Imports core concerns from js/* and lazy-loads search.js and webcam.js on
 * first interaction to keep initial boot lean.
 */

import { initTheme }    from './theme.js';
import { initNav, initActiveNav } from './nav.js';
import { initScroll, initSectionScroll } from './scroll.js';
import { initASL, spellSequence } from './asl.js';
import { initDemo }     from './demo.js';
import { initA11yLab }  from './a11y.js';
import { initHeroDemoPlacement } from './layout.js';
import { initPace, ensureVisible } from './pace.js';
import { markSectionsReady, isModalOpen } from './utils.js';

let _searchMod = null;
async function openSearch() {
    if (!_searchMod) {
        _searchMod = await import('./search.js');
        _searchMod.initSearch();
    }
    _searchMod.toggleSearch();
}

function initLazySearch() {
    const trigger = document.getElementById('search-trigger');
    const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
    if (trigger) {
        const kbd = trigger.querySelector('kbd');
        if (kbd) kbd.textContent = isMac ? '⌘K' : 'Ctrl K';
        trigger.setAttribute('aria-label', `Search portfolio (${isMac ? '⌘K' : 'Ctrl+K'})`);
        trigger.addEventListener('click', () => {
            if (!isModalOpen()) openSearch();
        });
    }

    document.addEventListener('keydown', e => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            if (_searchMod?.isSearchOpen()) _searchMod.closeSearch();
            else if (!isModalOpen()) openSearch();
        }
    });
}

function initLazyWebcam() {
    const btn = document.getElementById('webcam-toggle');
    if (!btn) return;
    if (!navigator.mediaDevices?.getUserMedia) {
        btn.closest('.v2-webcam-cta')?.remove();
        return;
    }
    let webcamMod = null;
    btn.addEventListener('click', async () => {
        if (!webcamMod) {
            btn.disabled = true;
            const lbl = btn.querySelector('.v2-webcam-label');
            if (lbl) lbl.textContent = 'Loading…';
            try {
                webcamMod = await import('./webcam.js');
            } catch (err) {
                console.error('[main] Failed to load webcam module:', err);
                btn.disabled = false;
                if (lbl) lbl.textContent = 'Try live';
                return;
            }
        }
        webcamMod.toggleWebcam();
    });
}

function initSpellInput() {
    const form  = document.getElementById('asl-spell-form');
    const input = document.getElementById('asl-spell-input');
    if (!form || !input) return;
    form.addEventListener('submit', e => {
        e.preventDefault();
        const letters = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').split('');
        if (!letters.length) return;
        const ok = spellSequence(letters);
        if (ok) {
            input.value = '';
            input.placeholder = `Signing "${letters.join('')}"…`;
            setTimeout(() => { input.placeholder = 'Spell a word (e.g. HI, UBC)'; }, 2500);
        }
    });
}

function initCopyButtons() {
    const live = document.getElementById('copy-status');
    function announce(msg) {
        if (!live) return;
        live.textContent = '';
        requestAnimationFrame(() => { live.textContent = msg; });
    }

    async function copyText(text, btn, labelEl, doneText) {
        try {
            await navigator.clipboard.writeText(text);
        } catch (_) {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); } catch (__) {}
            ta.remove();
        }
        const orig = labelEl ? labelEl.textContent : null;
        if (labelEl) labelEl.textContent = doneText;
        btn.classList.add('is-copied');
        announce(doneText);
        clearTimeout(btn._copyTimer);
        btn._copyTimer = setTimeout(() => {
            if (labelEl && orig !== null) labelEl.textContent = orig;
            btn.classList.remove('is-copied');
        }, 2000);
    }

    document.querySelectorAll('[data-copy-text]').forEach(btn => {
        btn.addEventListener('click', () => {
            const label = btn.querySelector('[data-copy-label]');
            copyText(btn.dataset.copyText, btn, label, 'Copied');
        });
    });

    document.querySelectorAll('[data-copy-hash]').forEach(btn => {
        btn.addEventListener('click', () => {
            const hash = btn.dataset.copyHash;
            const url = `${location.origin}${location.pathname}#${hash}`;
            const label = btn.querySelector('[data-copy-label]');
            copyText(url, btn, label, 'Link copied');
        });
    });
}

function initStoryRouteFilter() {
    const legend   = document.querySelector('#story .v2-legend');
    const timeline = document.querySelector('#story .v2-timeline');
    const edu      = document.getElementById('education');
    if (!legend || !timeline) return;

    const buttons = [...legend.querySelectorAll('button[data-route]')];
    if (!buttons.length) return;
    const stops = [...timeline.querySelectorAll('.v2-tl-item')];
    let activeRoute = null;

    function apply(route) {
        activeRoute = activeRoute === route ? null : route;
        timeline.classList.toggle('is-filtered', activeRoute !== null);
        buttons.forEach(b => {
            const on = b.dataset.route === activeRoute;
            b.setAttribute('aria-pressed', String(on));
            b.classList.toggle('is-active', on);
        });
        stops.forEach(stop => {
            const routes = (stop.dataset.routes || '').split(' ');
            const match = !activeRoute || routes.includes(activeRoute);
            stop.classList.toggle('is-dimmed', !match);
        });
        if (edu) {
            const eduRoutes = (edu.dataset.routes || '').split(' ');
            edu.classList.toggle('is-dimmed', Boolean(activeRoute && !eduRoutes.includes(activeRoute)));
        }
    }

    buttons.forEach(btn => btn.addEventListener('click', () => apply(btn.dataset.route)));
}

function initCore() {
    const yearEl = document.getElementById('year');
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    // Console note — for the engineer who opens DevTools
    console.log(
        '%c S %c Shravan Chandra · Machine Learning Engineer\n\n' +
        '%cHow this page works:\n' +
        '  · plain HTML partials, written into the page by a small Python build; no framework or bundler\n' +
        '  · the ASL classifier (“Try live”) is a small MLP running in your browser: MediaPipe landmarks → softmax\n' +
        '  · the design is a subway signage system: route bullets, line map, one CSS token file\n\n' +
        'Source: github.com/shravnchandr/shravnchandr.github.io · Say hi: schandra.nyc@gmail.com',
        'background:#6d6e71;color:#fff;border-radius:50%;padding:2px 7px;font-weight:700',
        'color:inherit;font-weight:700;font-size:13px',
        'color:inherit;font-size:12px;line-height:1.6'
    );

    initTheme();
    initPace();   // the service selector is in the hero, and scrollToHash relies on it
    initNav();
    initScroll();
    initASL();
    initA11yLab();
    initLazySearch();
    initLazyWebcam();
    initSpellInput();
}

// Deep links (/#work, links from the 404 page or LinkedIn): jump once sections
// are in — unless the visitor has already started scrolling.
const SCROLL_KEYS = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ']);
let _userScrolled = false;
['wheel', 'touchmove'].forEach(ev =>
    window.addEventListener(ev, () => { _userScrolled = true; }, { once: true, passive: true }));
window.addEventListener('keydown', e => {
    if (SCROLL_KEYS.has(e.key)) _userScrolled = true;
}, { passive: true });

function expandIfTimeline(target) {
    const details = target?.matches('.v2-tl-item') && target.querySelector('details');
    // At Local/Express the drawer is hidden (css/pace.css): scroll to the role, leave it closed
    if (details && details.getClientRects().length) details.open = true;
}

function scrollToHash() {
    if (_userScrolled || location.hash.length < 2) return;
    let target = null;
    try { target = document.querySelector(decodeURIComponent(location.hash)); } catch (_) { return; }
    if (!target) return;
    ensureVisible(target, { notify: false });   // /#now or /#demo opens straight into All stops
    expandIfTimeline(target);
    if (target.matches('.animate-on-scroll') && !target.classList.contains('show')) {
        target.style.transition = 'none';
        target.classList.add('show');
        void target.offsetWidth;
        target.style.transition = '';
    }
    target.scrollIntoView({ behavior: 'instant', block: 'start' });
}

window.addEventListener('hashchange', () => {
    if (location.hash.length < 2) return;
    let target = null;
    try { target = document.querySelector(decodeURIComponent(location.hash)); } catch (_) { return; }
    if (!target) return;
    // A hash typed or pasted by hand never went through the click handler in pace.js
    if (ensureVisible(target)) requestAnimationFrame(() => target.scrollIntoView({ behavior: 'instant', block: 'start' }));
    expandIfTimeline(target);
});

function initSections() {
    initActiveNav();
    initSectionScroll();
    initDemo();
    initHeroDemoPlacement();   // may move the demo card, so scroll after it
    initCopyButtons();
    initStoryRouteFilter();
    markSectionsReady();
    scrollToHash();
    // Late layout shifts (web font swap, images) can push the target off its mark — re-settle
    document.fonts?.ready.then(() => requestAnimationFrame(scrollToHash));
    if (document.readyState === 'complete') requestAnimationFrame(scrollToHash);
    else window.addEventListener('load', () => requestAnimationFrame(scrollToHash), { once: true });
}

// In production (_site/), loader.js is omitted because all fragments are statically inlined.
const frags = window.__fragments || { critical: Promise.resolve(), all: Promise.resolve() };
frags.critical.then(initCore).then(() => frags.all).then(initSections);
