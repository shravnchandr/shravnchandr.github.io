/**
 * js/reveal.js — make a scroll target visible before anything scrolls to it.
 *
 * Deeper content lives in per-card <details> drawers (role details, the full case,
 * Architecture Trace, the pipeline replay, research contributions), and the #work
 * filter chips can hide a case study. A link to something inside either would land
 * on nothing, so every path that scrolls to a target (in-page links, deep links in
 * main.js, ⌘K search) calls ensureVisible() first: it resets the filter and opens
 * the drawers around the target (or the target itself, if it is a drawer, e.g. #demo).
 */

import { announce } from './utils.js';

/**
 * Returns true if anything changed (a drawer opened, the filter reset, or the card's
 * reveal finished): the hashchange handler then scrolls again.
 */
export function ensureVisible(target) {
    if (!target) return false;
    let changed = false;
    const card = target.closest('#work .v2-case');
    if (card && card.hidden) { applyWorkFilter('all', { quiet: true }); changed = true; }
    for (let d = target.closest('details'); d; d = d.parentElement?.closest('details')) {
        if (!d.open) { d.open = true; changed = true; }
    }
    // A role (/#role-bosch-ml, a search result) opens its own "More about this role" drawer
    const roleDrawer = target.matches('.v2-tl-item') && target.querySelector('details');
    if (roleDrawer && !roleDrawer.open) { roleDrawer.open = true; changed = true; }
    // A card that hasn't scrolled into view yet is still offset by its reveal animation;
    // finish the reveal instantly, so the scroll lands on the card's final position
    // (otherwise it ends ~36px high, under the nav)
    const reveal = target.closest('.animate-on-scroll');
    if (reveal && !reveal.classList.contains('show')) {
        reveal.style.transition = 'none';
        reveal.classList.add('show');
        void reveal.offsetWidth;
        reveal.style.transition = '';
        changed = true;   // the card moved: a scroll that already happened must re-settle
    }
    return changed;
}

/* ── Case-study filter chips (#work, single-select) ── */
function applyWorkFilter(id, { quiet = false } = {}) {
    const btns  = document.querySelectorAll('#work [data-work-filter]');
    const cases = document.querySelectorAll('#work .v2-case');
    btns.forEach(b => {
        const on = b.dataset.workFilter === id;
        b.setAttribute('aria-pressed', String(on));
        b.classList.toggle('is-active', on);
    });
    let label = '';
    cases.forEach(c => {
        const show = id === 'all' || c.id === id;
        c.hidden = !show;
        if (show) {
            c.classList.add('show');
            if (id !== 'all') label = c.querySelector('.v2-card-h3')?.textContent.split(':')[0].trim();
        }
    });
    if (!quiet) announce(id === 'all' ? 'Showing all 3 case studies' : `Showing ${label} case study`);
}

export function initReveal() {
    // Delegated, so it covers partials that load after the hero (local mode)
    document.addEventListener('click', e => {
        const filter = e.target.closest('[data-work-filter]');
        if (filter) {
            applyWorkFilter(filter.dataset.workFilter);
            return;
        }
        // In-page links: open the target's drawers first, then let the browser's own
        // fragment navigation scroll to it (the layout is already updated)
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const a = e.target.closest('a[href^="#"]');
        if (!a || a.getAttribute('href').length < 2) return;
        let target = null;
        try { target = document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1))); } catch (_) {}
        ensureVisible(target);
    });

    // Print the whole page: open every drawer, and close the ones that were closed afterwards
    let opened = [];
    window.addEventListener('beforeprint', () => {
        opened = [...document.querySelectorAll('details:not([open])')];
        opened.forEach(d => { d.open = true; });
    });
    window.addEventListener('afterprint', () => {
        opened.forEach(d => { d.open = false; });
        opened = [];
    });
}
