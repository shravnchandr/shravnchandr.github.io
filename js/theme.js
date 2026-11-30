/**
 * theme.js — theme toggle that follows the OS setting by default.
 *
 * The initial theme is applied by an inline script at the top of <body>
 * (index.html) so there is no flash; this module wires the toggle and keeps
 * following the OS while the visitor hasn't made their own choice.
 *
 * The two themes are named after the MTA's maps: dark is the "Late Nights" map
 * (crescent moon), light is the daytime map. The button shows the current map's
 * symbol; its label says what clicking does.
 *
 * localStorage key 'theme-v2': 'light' | 'dark' | absent (= follow the OS).
 * Choosing the theme the OS already uses clears the key, so the page goes
 * back to following the system.
 */

import { icon, showToast } from './utils.js';

const KEY = 'theme-v2';

export function initTheme() {
    const btn  = document.getElementById('theme-toggle');
    const body = document.body;
    const mq   = window.matchMedia('(prefers-color-scheme: light)');

    // localStorage throws SecurityError in private-browsing / strict-CSP
    // environments; treat that as "no saved choice".
    const saved = () => { try { return localStorage.getItem(KEY); } catch (_) { return null; } };

    function apply(light) {
        body.classList.toggle('light-theme', light);
        if (btn) {
            btn.replaceChildren(icon(light ? 'sun' : 'moon'));
            const label = light ? 'Daytime map. Switch to the Late Nights map (dark)'
                                : 'Late Nights map. Switch to the daytime map (light)';
            btn.setAttribute('aria-label', label);
            btn.title = light ? 'Daytime map · switch to Late Nights' : 'Late Nights map · switch to daytime';
        }
    }

    apply(body.classList.contains('light-theme'));

    mq.addEventListener('change', e => { if (!saved()) apply(e.matches); });

    btn?.addEventListener('click', () => {
        const light = !body.classList.contains('light-theme');
        apply(light);
        showToast(light ? 'Now showing: the daytime map' : 'Now showing: Late Nights');
        try {
            if (light === mq.matches) localStorage.removeItem(KEY);
            else localStorage.setItem(KEY, light ? 'light' : 'dark');
        } catch (_) {}
    });
}
