/**
 * js/theme.js — Sleeve (light) / Vinyl (dark).
 * The theme is applied before first paint by the inline script in index.html; this wires the
 * button, remembers the choice, and follows the OS until the visitor picks one.
 */
import { $ } from './utils.js';

const KEY = 'record-theme';
const root = document.documentElement;

function paint() {
    // Names the current theme, like the sound button names the current sound state
    const vinyl = root.dataset.theme === 'vinyl';
    const lbl = $('#themeLbl'), btn = $('#theme');
    if (lbl) lbl.textContent = vinyl ? 'Vinyl' : 'Sleeve';
    // The phone's browser bar matches the page, also when the choice differs from the OS
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
        m.content = vinyl ? '#141416' : '#EFE7D6';
        m.removeAttribute('media');
    });
    btn?.setAttribute('aria-label', vinyl ? 'Theme: Vinyl (dark). Switch to Sleeve (light)' : 'Theme: Sleeve (light). Switch to Vinyl (dark)');
    btn?.setAttribute('title', vinyl ? 'Theme: Vinyl (dark) · click for Sleeve' : 'Theme: Sleeve (light) · click for Vinyl');
}

export function initTheme() {
    $('#theme')?.addEventListener('click', () => {
        const next = root.dataset.theme === 'vinyl' ? 'sleeve' : 'vinyl';
        root.dataset.theme = next;
        try { localStorage.setItem(KEY, next); } catch (_) {}
        paint();
    });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
        let saved = null;
        try { saved = localStorage.getItem(KEY); } catch (_) {}
        if (saved) return;
        root.dataset.theme = e.matches ? 'vinyl' : 'sleeve';
        paint();
    });
    paint();
}
