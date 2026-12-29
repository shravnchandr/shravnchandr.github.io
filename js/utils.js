/**
 * js/utils.js — small shared helpers: DOM, motion, scrolling, toasts, modal behaviour.
 */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ── Motion: the OS setting, or the Accessibility Lab's "Motion off" (html.no-motion) ── */
const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
export const motionOff = () => reduceMQ.matches || document.documentElement.classList.contains('no-motion');
export function onMotionChange(fn) {
    reduceMQ.addEventListener('change', fn);
    document.addEventListener('record:motion', fn);
}
export const smooth = () => (motionOff() ? 'auto' : 'smooth');
export function scrollToEl(target, block = 'start') {
    target?.scrollIntoView({ behavior: smooth(), block });
}
/** True on the one-column layout (≤ 900px), where liner notes sit below the tracklist. */
export const narrow = () => matchMedia('(max-width: 900px)').matches;

export function el(tag, cls = '', text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
}
export function clearEl(node) { while (node.firstChild) node.removeChild(node.firstChild); }

/* ── Toast: short confirmations, announced politely ── */
let _toast = null, _toastTimer = 0;
export function showToast(message, ms = 2600) {
    if (!_toast) {
        _toast = el('p', 'toast');
        _toast.setAttribute('role', 'status');
        _toast.hidden = true;
    }
    // A modal <dialog> sits in the top layer and makes the page behind it inert, so a toast
    // for something inside it has to live inside it to be seen and announced
    const host = document.querySelector('dialog[open]') || document.body;
    if (_toast.parentNode !== host) host.appendChild(_toast);
    _toast.textContent = message;
    _toast.hidden = false;
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => { _toast.hidden = true; }, ms);
}

export async function copyText(text) {
    try {
        // A clipboard call that never settles (an unanswered permission prompt) falls back too
        await Promise.race([navigator.clipboard.writeText(text), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 1500))]);
        return true;
    } catch (_) {
        const ta = el('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (__) {}
        ta.remove();
        return ok;
    }
}

/* ── Modal behaviour for overlays that aren't <dialog> (search), after the W3C APG pattern:
      the rest of the page is inert while open, Tab stays inside, Escape closes, focus returns. ── */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
let _openModal = null;

/** True while the search overlay or the gatefold is open. */
export function isModalOpen() {
    return _openModal !== null || Boolean(document.querySelector('dialog[open]'));
}

export function createModal(overlay, openClass) {
    let returnFocus = null, inerted = [];
    const isOpen = () => _openModal === overlay;

    function open(focusEl) {
        if (_openModal) return;
        _openModal = overlay;
        returnFocus = document.activeElement;
        document.body.classList.add('locked');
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
        if (!document.querySelector('dialog[open]')) document.body.classList.remove('locked');
        inerted.forEach(c => { c.inert = false; });
        inerted = [];
        overlay.classList.remove(openClass);
        overlay.setAttribute('aria-hidden', 'true');
        overlay.inert = true;
        if (returnFocus?.isConnected) returnFocus.focus();
        returnFocus = null;
    }

    overlay.inert = true;
    document.addEventListener('keydown', e => {
        if (isOpen() && e.key === 'Escape') { e.preventDefault(); close(); }
    });
    overlay.addEventListener('keydown', e => {
        if (!isOpen() || e.key !== 'Tab') return;
        const items = [...overlay.querySelectorAll(FOCUSABLE)].filter(n => n.offsetParent !== null);
        if (!items.length) { e.preventDefault(); return; }
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    return { open, close, isOpen };
}
