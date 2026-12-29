/**
 * js/a11y.js — the Accessibility Lab.
 * Pressing the header button outlines the page's structure (landmarks, labels, live regions;
 * css/a11y.css) and opens a panel listing the decisions behind it, with a "Motion off" switch
 * that stops every animation on the page (spinning records, tonearm, eq bars, gatefold unfold).
 */
import { $, el, isModalOpen } from './utils.js';

const FEATURES = [
    ['Landmarks & headings', 'Header, main, and a named section for every part of the record (Tracklist, Discography, Hidden track, Personnel, Booking), so a screen reader can jump straight to one. One h1: the name on the cover.'],
    ['Works without JavaScript', 'Every track, its liner notes and every full case are plain HTML. Track links go to their notes; “Open the gatefold” goes to the case’s own page (/a1/ …). JavaScript only adds the player, the selector and the spread.'],
    ['Sound is opt-in, and never the only cue', 'Nothing plays until you turn sound on or press Play. Every sound has a visual twin: the player names the key and lights each of the chord’s notes as it sounds, the eq bars step with the beat, the score lights each note as it plays, and the end of a side is written in the player. Built with Deaf users of ASL Guide in mind.'],
    ['Keyboard', 'Tab reaches everything; a skip link comes first. ↑ ↓ move through the tracklist; ← → turn the gatefold’s pages; Esc closes it and focus goes back to where you were. ⌘K / Ctrl K opens search.'],
    ['Live regions', 'Track changes, the recognised letter and what you’ve spelled are announced politely, after the current sentence, never interrupting it.'],
    ['Motion', 'Follows your system’s Reduce Motion setting live: records stop spinning, the tonearm parks, the eq bars step instead of animating. Or switch motion off below, just for this site.'],
    ['Contrast & touch', 'Body text is over 14 : 1 on both themes; links and accents meet WCAG AA. Every control is at least 44 px tall.'],
    ['The camera demo', 'Runs entirely in your browser: nothing is uploaded. It stops when you switch tabs, and every result is shown as text, not only drawn.'],
];
const LEGEND = [
    ['#1E9E8B', 'solid', 'Landmark or named region'],
    ['#D2421B', 'dashed', 'aria-label (what a screen reader says)'],
    ['#C68A00', 'dotted', 'Live region (announced as it changes)'],
];
const MOTION_KEY = 'record-motion';

export function initA11yLab() {
    const btn = $('#a11y-lab-btn'), panel = $('#a11y-panel');
    if (!btn || !panel) return;
    build(panel);
    panel.inert = true;

    function set(on) {
        document.body.classList.toggle('a11y-lab', on);
        btn.setAttribute('aria-pressed', String(on));
        panel.classList.toggle('open', on);
        panel.setAttribute('aria-hidden', String(!on));
        panel.inert = !on;
    }
    btn.addEventListener('click', () => {
        const on = !document.body.classList.contains('a11y-lab');
        set(on);
        if (on) panel.querySelector('h2').focus();
    });
    panel.querySelector('.a11y-close').addEventListener('click', () => { set(false); btn.focus(); });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !isModalOpen() && document.body.classList.contains('a11y-lab')) {
            const inside = panel.contains(document.activeElement);
            set(false);
            if (inside) btn.focus();
        }
    });

    // Motion off: remembered on this device
    const sw = panel.querySelector('#motion-off');
    const apply = off => {
        document.documentElement.classList.toggle('no-motion', off);
        sw.setAttribute('aria-pressed', String(off));
        sw.textContent = off ? 'Motion is off · turn on' : 'Turn motion off';
        document.dispatchEvent(new Event('record:motion'));
    };
    sw.addEventListener('click', () => {
        const off = !document.documentElement.classList.contains('no-motion');
        try { localStorage.setItem(MOTION_KEY, off ? 'off' : 'on'); } catch (_) {}
        apply(off);
    });
    let saved = null;
    try { saved = localStorage.getItem(MOTION_KEY); } catch (_) {}
    apply(saved === 'off');
}

function build(panel) {
    const top = el('div', 'a11y-top');
    const head = el('div');
    head.append(el('p', 'mono kick', 'ACCESSIBILITY LAB'));
    const h = el('h2', 'disp', 'How this page is built');
    h.tabIndex = -1;
    head.append(h);
    const close = el('button', 'ghost mono a11y-close', 'Close ✕');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close the Accessibility Lab');
    top.append(head, close);

    const legend = el('ul', 'a11y-legend');
    LEGEND.forEach(([c, style, label]) => {
        const li = el('li'), sw = el('i');
        sw.style.border = `2px ${style} ${c}`;
        sw.setAttribute('aria-hidden', 'true');
        li.append(sw, document.createTextNode(label));
        legend.append(li);
    });

    const motion = el('div', 'a11y-motion');
    motion.append(el('p', '', 'Stop the spinning records, the tonearm and every other animation on this site.'));
    const sw = el('button', 'ghost mono', 'Turn motion off');
    sw.type = 'button'; sw.id = 'motion-off';
    sw.setAttribute('aria-pressed', 'false');
    motion.append(sw);

    const list = el('ul', 'a11y-feats');
    FEATURES.forEach(([t, n]) => {
        const li = el('li');
        li.append(el('h3', '', t), el('p', '', n));
        list.append(li);
    });
    panel.append(top, legend, motion, list);
}
