/** scroll.js — scroll-reveal animations + back-to-top + skip link */

import { prefersReducedMotion } from './utils.js';

const BACK_TO_TOP_SCROLL_PX  = 300;   // scroll depth at which the back-to-top button appears

/** Persistent UI (index.html) — safe to run before section fragments land. */
export function initScroll() {
    initBackToTop();
    initSkipLink();
}

/** Section-dependent behaviour — run once every fragment has settled. */
export function initSectionScroll() {
    initScrollReveal();
}

function initScrollReveal() {
    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('show');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.12, rootMargin: '0px 0px -50px 0px' });

    document.querySelectorAll('.animate-on-scroll').forEach(el => observer.observe(el));
    window.__revealReady = true;   // tells the <head> fallback the reveal is running
}

function initBackToTop() {
    const btn = document.getElementById('back-to-top');
    if (!btn) return;
    let _ticking = false;
    let _lastY = window.scrollY;
    // Phones: only while scrolling up — when you'd reach for it — so it never
    // sits on top of the text you're reading on the way down
    const phone = window.matchMedia('(max-width: 768px)');

    function syncVisibility() {
        const y = window.scrollY;
        const pastTop = y > BACK_TO_TOP_SCROLL_PX;
        const up = y < _lastY - 4;
        const down = y > _lastY + 4;
        if (!phone.matches) btn.classList.toggle('visible', pastTop);
        else if (!pastTop || down) btn.classList.remove('visible');
        else if (up) btn.classList.add('visible');
        if (up || down) _lastY = y;
    }

    window.addEventListener('scroll', () => {
        if (_ticking) return;
        _ticking = true;
        requestAnimationFrame(() => {
            syncVisibility();
            _ticking = false;
        });
    }, { passive: true });

    phone.addEventListener('change', () => {
        const pastTop = window.scrollY > BACK_TO_TOP_SCROLL_PX;
        btn.classList.toggle('visible', !phone.matches && pastTop);
    });

    btn.addEventListener('click', () =>
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' }));

    // Phones: step aside while the footer is on screen, so the button never sits on its text
    // (css/base.css hides .back-to-top.over-footer at ≤768px)
    const footer = document.querySelector('footer');
    if (footer) {
        new IntersectionObserver(([entry]) => btn.classList.toggle('over-footer', entry.isIntersecting))
            .observe(footer);
    }
}

// In-page links use native fragment navigation (smooth via `scroll-behavior` in
// base.css), which keeps the URL hash in sync. The skip link additionally moves
// keyboard focus into <main> so the next Tab lands past the navigation.
function initSkipLink() {
    const link = document.querySelector('.skip-link');
    const main = document.getElementById('main-content');
    if (!link || !main) return;

    if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
    link.addEventListener('click', () => main.focus({ preventScroll: true }));
}
