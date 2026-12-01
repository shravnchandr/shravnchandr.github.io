/**
 * js/pace.js — "Choose your service": how deep the page goes.
 *
 *   quick   → Express · 30 s   recruiter scan
 *   manager → Local · 3 min    hiring manager (default)
 *   full    → All stops · 10 min, the whole page (no data-pace attribute)
 *
 * The inline script in index.html's <head> sets html[data-pace] before first paint
 * from ?pace= or sessionStorage. Only JavaScript ever sets it, so readers without JS
 * (ATS scrapers, AI summarisers, print) always get every section. css/pace.css holds
 * the visibility rules, all inside @media screen.
 *
 * Also here: the case-study filter chips in #work (single-select), because a link
 * to a filtered-out case has to reset them, the same way a link to a hidden section
 * upgrades the pace. Everything that scrolls to a target (in-page links, deep links in
 * main.js, ⌘K search) goes through ensureVisible() first.
 */

import { showToast, announce, sectionsReady } from './utils.js';

const VALID = ['quick', 'manager', 'full'];
const NAME  = { quick: 'Express', manager: 'Local', full: 'All stops' };
const TIME  = { quick: '30 sec', manager: '3 min', full: '10 min' };
const CAPTION = {
    quick:   'Express · 30 sec: hiring facts, three results, the career line and contact.',
    manager: 'Local · 3 min: ownership, measured results and core stack.',
    full:    'All stops · 10 min: role essays, architecture, research and the live demo.',
};

// Hidden at Local and Express → only All stops shows them
const FULL_ONLY = '#demo, #now, .v2-case-more, .v2-arch-trace, .v2-fact--deep, .v2-tl-bullets, ' +
                  '#work .v2-code-block, .v2-research-line, .v2-research-contribs-sm, #research .v2-card-desc, ' +
                  '#research .v2-research-stack > :not(#research-sign) .v2-tech-tags';
// Hidden at Express only
const LOCAL_UP  = '#work, #research, #stack, #education, .v2-hero-right, #overview-demo-slot, ' +
                  '#story .v2-legend';

const root = document.documentElement;

export function currentPace() {
    return VALID.includes(root.dataset.pace) ? root.dataset.pace : 'full';
}

/** The pace a target needs to be visible, or null if it's visible already. */
function neededPace(target) {
    const cur = currentPace();
    if (cur === 'full' || !target) return null;
    if (target.closest(FULL_ONLY)) return 'full';
    // An experience role (.v2-tl-item) is visible at every pace, so it never forces a switch;
    // its "More about this role" drawer is All stops only and simply stays closed below that
    if (cur === 'quick' && target.closest(LOCAL_UP)) return 'manager';
    return null;
}

/** For other UI (search): the service a target opens in, or null if it's visible now. */
export function paceFor(target) {
    const need = neededPace(target);
    return need ? { pace: need, name: NAME[need], time: TIME[need] } : null;
}

/* ── Scroll anchoring: keep the reader's place when sections above them open or close ── */
const NAV_OFFSET = 100;
function findAnchor(control) {
    if (control && control.getClientRects().length &&
        getComputedStyle(control).position !== 'fixed' && !control.closest('[data-pace-only], .v2-pace-float')) {
        return control;
    }
    const blocks = document.querySelectorAll('main section, .v2-case, .v2-tl-item, .v2-panel-chrome');
    let best = null;
    for (const el of blocks) {
        const r = el.getBoundingClientRect();
        if (r.height && r.top <= NAV_OFFSET && r.bottom > NAV_OFFSET) best = el;   // deepest one at the reading line
    }
    return best;
}

/* ── Applying a pace ── */
function render(pace) {
    if (pace === 'full') delete root.dataset.pace;
    else root.dataset.pace = pace;

    document.querySelectorAll('[data-pace-set]').forEach(b => {
        b.setAttribute('aria-pressed', String(b.dataset.paceSet === pace));
    });
    const cap = document.getElementById('pace-caption');
    if (cap) cap.textContent = CAPTION[pace];
    syncNavTitles();
    syncFloat();
}

/**
 * User-initiated (or deep-link-initiated) change. Persists for the tab, keeps the
 * reader's place and announces the new service. Returns true if the pace changed.
 */
export function setPace(pace, { notify = true, control = null } = {}) {
    if (!VALID.includes(pace)) pace = 'manager';
    try { sessionStorage.setItem('pace', pace); } catch (_) {}
    // A shared ?pace= link would win again on reload, so keep the URL in step
    const url = new URL(location.href);
    if (url.searchParams.has('pace')) {
        url.searchParams.set('pace', pace);
        history.replaceState(history.state, '', url);
    }
    if (pace === currentPace()) { render(pace); return false; }

    const anchor = findAnchor(control);
    const before = anchor?.getBoundingClientRect().top;
    render(pace);

    // Newly shown scroll-reveal cards must not stay invisible
    document.querySelectorAll('.animate-on-scroll').forEach(el => el.classList.add('show'));
    window.dispatchEvent(new Event('resize'));   // layout.js re-places the demo card

    if (anchor && anchor.getClientRects().length) {
        const delta = anchor.getBoundingClientRect().top - before;
        if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'instant' });
    }
    if (notify) showToast(`Now running: ${NAME[pace]} service`);
    return true;
}

/**
 * Make a scroll target visible: reset the case filter if it hides it, and upgrade the
 * pace if the target is hidden at the current one. Returns true if the pace changed.
 */
export function ensureVisible(target, opts = {}) {
    if (!target) return false;
    const card = target.closest('#work .v2-case');
    if (card && card.hidden) resetWorkFilter({ quiet: true });
    const need = neededPace(target);
    return need ? setPace(need, opts) : false;
}

/* ── Nav: links to sections hidden at this pace say where they'll take you ── */
function syncNavTitles() {
    document.querySelectorAll('.v2-nav-links a[href^="#"]').forEach(a => {
        const target = document.getElementById(a.getAttribute('href').slice(1));
        const need = neededPace(target);
        if (need) a.title = `Opens in ${NAME[need]} (${TIME[need]})`;
        else a.removeAttribute('title');
    });
}

/* ── Floating service switch: appears once the hero is behind you ── */
function syncFloat() {
    const bar = document.getElementById('pace-float');
    if (!bar) return;
    const threshold = currentPace() === 'quick' ? 260 : 420;
    // Step aside once the footer is on screen, so it never covers "End of the line"
    const footer = document.querySelector('body > footer');
    const overFooter = footer && footer.getBoundingClientRect().top < window.innerHeight - 8;
    bar.hidden = (window.scrollY || 0) <= threshold || Boolean(overFooter);
}

/* ── Case-study filter chips (#work) ── */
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
function resetWorkFilter(opts) { applyWorkFilter('all', opts); }

/* ── Wiring ── */
export function initPace() {
    render(currentPace());

    // Delegated, so it covers partials that load after the hero (local mode) and the float bar
    document.addEventListener('click', e => {
        const set = e.target.closest('[data-pace-set]');
        if (set) {
            setPace(set.dataset.paceSet, { control: set, notify: Boolean(set.closest('#pace-float')) });
            return;
        }
        const expand = e.target.closest('[data-pace-expand]');
        if (expand) {
            setPace(expand.dataset.paceExpand || 'full', { control: expand });
            return;
        }
        const filter = e.target.closest('[data-work-filter]');
        if (filter) {
            applyWorkFilter(filter.dataset.workFilter);
            return;
        }
        // In-page links to hidden targets: show the target first, then let the
        // browser's own fragment navigation scroll to it (layout is already updated)
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const a = e.target.closest('a[href^="#"]');
        if (!a || a.getAttribute('href').length < 2) return;
        let target = null;
        try { target = document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1))); } catch (_) {}
        ensureVisible(target);
    });

    let tick = false;
    window.addEventListener('scroll', () => {
        if (tick) return;
        tick = true;
        requestAnimationFrame(() => { syncFloat(); tick = false; });
    }, { passive: true });

    // Nav titles depend on the below-fold sections, which may arrive after the nav
    sectionsReady.then(syncNavTitles);
}
