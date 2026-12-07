/**
 * js/utils.js — Shared DOM utility functions.
 *
 * Kept intentionally small. Only add helpers that appear 2+ times
 * across modules. No side effects, no imports.
 */

// Resolved by js/main.js once section-dependent features (tabs etc.) are wired,
// so early callers (e.g. search, which initialises with the nav) can defer to it.
let _markSectionsReady;
export const sectionsReady = new Promise(r => { _markSectionsReady = r; });
export function markSectionsReady() { _markSectionsReady(); }

/** True when the user has asked the OS for reduced motion. */
export function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Smooth scroll unless the user prefers reduced motion. */
export function scrollToEl(target, block = 'start') {
    target?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block });
}

/** Announce a message to screen readers through the page's #copy-status live region. */
export function announce(message) {
    const sr = document.getElementById('copy-status');
    if (!sr) return;
    sr.textContent = '';
    requestAnimationFrame(() => { sr.textContent = message; });
}

/**
 * Brief "service announcement": a small black sign near the top of the screen.
 * The visual toast is aria-hidden; screen readers hear it through #copy-status.
 */
let _toastTimer = 0;
export function showToast(message, duration = 2400) {
    announce(message);
    let toast = document.getElementById('v2-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'v2-toast';
        toast.className = 'v2-toast v2-sign';
        toast.setAttribute('aria-hidden', 'true');
        document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => toast.classList.remove('is-visible'), duration);
}

/**
 * Create a DOM element with an optional className.
 * Avoids repeating document.createElement + el.className in every module.
 *
 * @param {string} tag       HTML tag name
 * @param {string} [cls='']  className string (space-separated)
 * @returns {HTMLElement}
 */
export function el(tag, cls = '') {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    return e;
}

/**
 * Create a modal overlay div with standard ARIA attributes.
 * Used by search.js for its overlay:
 * a full-screen backdrop + role="dialog" + aria-hidden="true" on init.
 *
 * @param {string} extraClass   Additional class to add alongside v2-modal-overlay
 * @param {string} ariaLabel    Value for aria-label on the dialog
 * @returns {HTMLElement}
 */
export function makeOverlay(extraClass, ariaLabel) {
    const overlay = el('div', `v2-modal-overlay ${extraClass}`);
    overlay.setAttribute('role',       'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', ariaLabel);
    overlay.setAttribute('aria-hidden', 'true');
    return overlay;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
let _openModal = null;

/** True while any modal created by createModal() is open. */
export function isModalOpen() { return _openModal !== null; }

/**
 * Open/close behaviour for a makeOverlay() dialog, following the W3C APG
 * modal pattern: the rest of the page is made inert while open, Tab is
 * contained inside the dialog, Escape closes it, and focus returns to the
 * element that opened it. Only one modal can be open at a time.
 *
 * @param {HTMLElement} overlay    Element from makeOverlay(), already in the DOM
 * @param {string}      openClass  Class that makes the overlay visible
 * @returns {{open(focusEl?: HTMLElement): void, close(): void, isOpen(): boolean}}
 */
export function createModal(overlay, openClass) {
    let returnFocus = null;
    let inerted = [];
    let previousOverflow = '';
    const isOpen = () => _openModal === overlay;

    function open(focusEl) {
        if (_openModal) return;
        _openModal  = overlay;
        returnFocus = document.activeElement;
        previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        inerted = [...document.body.children].filter(c => c !== overlay && !c.inert);
        inerted.forEach(c => { c.inert = true; });
        overlay.inert = false;
        overlay.classList.add(openClass);
        overlay.setAttribute('aria-hidden', 'false');
        (focusEl || overlay.querySelector(FOCUSABLE))?.focus();
    }

    function close() {
        if (!isOpen()) return;
        _openModal = null;
        document.body.style.overflow = previousOverflow;
        inerted.forEach(c => { c.inert = false; });
        inerted = [];
        overlay.classList.remove(openClass);
        overlay.setAttribute('aria-hidden', 'true');
        overlay.inert = true;
        if (returnFocus?.isConnected) returnFocus.focus();
        returnFocus = null;
    }

    overlay.inert = true;   // closed overlays are out of the tab order
    // Bind Escape on document so it closes even if focus somehow leaves the overlay
    document.addEventListener('keydown', e => {
        if (!isOpen()) return;
        if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    overlay.addEventListener('keydown', e => {
        if (!isOpen() || e.key !== 'Tab') return;
        const items = [...overlay.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent !== null);
        if (!items.length) { e.preventDefault(); return; }
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    return { open, close, isOpen };
}

/**
 * Build a Top-3 prediction row for the ASL panel.
 * Used by both asl.js (procedural animation) and webcam.js (live classifier)
 * to render rank/letter/confidence rows without duplicating DOM logic.
 *
 * @param {number}  rank    1-based rank index
 * @param {string}  letter  Predicted letter or digit
 * @param {number}  pct     Confidence value in [0, 1]
 * @param {boolean} isTop   Whether this is the top prediction (adds 'top' class)
 * @returns {HTMLElement}
 */
export function makeTop3Row(rank, letter, pct, isTop) {
    const row = el('div', isTop ? 'v2-t3-row top' : 'v2-t3-row');

    const idx = el('span', 'v2-t3-idx');
    idx.textContent = `${rank}.`;

    const ltr = el('span', 'v2-t3-letter');
    ltr.textContent = letter;

    const pctEl = el('span', 'v2-t3-pct');
    pctEl.textContent = `${(pct * 100).toFixed(1)}%`;

    row.append(idx, ltr, pctEl);
    return row;
}

/**
 * Render Top-3 rows into a container, reusing existing row nodes so
 * per-frame updates only touch text instead of rebuilding DOM.
 *
 * @param {HTMLElement|null} container
 * @param {Array<{key: string, conf: number}>} rows
 */
export function renderTop3(container, rows) {
    if (!container) return;
    if (container.children.length !== rows.length) {
        clearEl(container);
        rows.forEach((r, i) => container.appendChild(makeTop3Row(i + 1, r.key, r.conf, i === 0)));
        return;
    }
    rows.forEach((r, i) => {
        const row = container.children[i];
        row.children[1].textContent = r.key;
        row.children[2].textContent = `${(r.conf * 100).toFixed(1)}%`;
    });
}

/**
 * Remove all child nodes from a DOM element.
 * Replaces the repeated `while (el.firstChild) el.removeChild(el.firstChild)`
 * idiom used across asl.js, webcam.js, search.js, a11y.js, and demo.js.
 *
 * @param {HTMLElement} element  The element to empty
 */
export function clearEl(element) {
    while (element.firstChild) element.removeChild(element.firstChild);
}

// Fingerspelled letter → the subway route that shares it. Letters with no
// route (H, I, K, O, P, T, U, V, X, Y, 8, 9, 0) get the dark bullet, as on the poster.
const ROUTES = {};
[['ACE', 'blue'], ['BDFM', 'orange'], ['G', 'lime'], ['JZ', 'brown'], ['LS', 'grey'],
 ['NQRW', 'yellow'], ['123', 'red'], ['456', 'green'], ['7', 'purple']]
    .forEach(([keys, r]) => { for (const k of keys) ROUTES[k] = r; });
// The site's own lines win over the real subway's, so the line key holds
// everywhere (M production ML, G GenAI, D data, S software, A accessibility,
// R research). The other letters keep their MTA colours.
Object.assign(ROUTES, { M: 'blue', G: 'purple', D: 'orange', S: 'green', A: 'yellow', R: 'teal' });

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * A UI icon from the inline sprite in index.html (Font Awesome Free 6.7.2 paths):
 * <svg class="icon …" aria-hidden="true"><use href="#i-NAME"/></svg>
 * @param {string} name   symbol name without the "i-" prefix, e.g. 'sun'
 * @param {string} [cls]  extra classes
 */
export function icon(name, cls = '') {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', `icon ${cls}`.trim());
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', `#i-${name}`);
    svg.appendChild(use);
    return svg;
}

/** Point an existing sprite icon at another symbol. */
export function setIcon(svg, name) {
    svg?.querySelector('use')?.setAttribute('href', `#i-${name}`);
}

/** Route colour name for a sign key (used as the element's data-r). */
export function routeFor(key) {
    return ROUTES[key] || 'none';
}

/**
 * Update the ASL prediction letter display with an M3 spring pop animation.
 * The display is a route bullet: its colour follows the letter (routeFor).
 * Multi-character keys (DEL, SPC, —) are marked data-long for a smaller size.
 * Shared between the procedural cycle (asl.js) and the live webcam classifier
 * (webcam.js) to avoid duplicating the reflow-trigger pattern.
 *
 * @param {HTMLElement|null} letterEl  The letter element to update
 * @param {string}           key       The new letter/digit
 * @param {string}           prevKey   The previously displayed key (or null)
 * @returns {string}  The new prevKey value for the caller to store
 */
export function updateLetterDisplay(letterEl, key, prevKey) {
    if (!letterEl) return prevKey;
    if (key !== prevKey) {
        letterEl.textContent = key;
        letterEl.dataset.r = routeFor(key);
        letterEl.toggleAttribute('data-long', key.length > 1);
        letterEl.style.animation = 'none';
        void letterEl.offsetWidth; // force reflow
        letterEl.style.animation = 'm3LetterPop 520ms var(--spring-bounce)';
        return key;
    }
    return prevKey;
}

/**
 * A new, started AudioContext, or null without Web Audio. Call it synchronously inside
 * a click or submit handler, before awaiting the music module's import: Safari (iOS
 * especially) can let the gesture expire while the module loads, and a context created
 * after that starts suspended. Pass the result to toggleMusic().
 */
export function audioContextNow() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const c = new AC();
    c.resume?.();
    return c;
}
