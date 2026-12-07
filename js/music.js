/**
 * js/music.js — "Side B": an opt-in sound Easter egg.
 *
 * On the subway, A–G are routes; in music they're the seven natural notes (and the
 * blue A C E is an A-minor triad). Spelling MUSIC in the hero's "Spell a word" box
 * turns sound on for this visit; spelling it again turns it off. While it's on, every
 * A–G the hand shows plays its note: words typed into the box, and letters you
 * fingerspell yourself in "Try live".
 *
 * Turning it off plays the subway's door-closing chime (CHIME below).
 *
 * Nothing plays until the visitor asks: this module is only imported when MUSIC is
 * typed (or Side B is picked in ⌘K), and the AudioContext is created inside that
 * gesture. The choice is kept for this tab only (sessionStorage 'side-b'), so a reload
 * or the 404 page's "Board the next train" button remembers it; after a reload, sound
 * resumes on the visitor's next click or key press. Pure Web Audio, no files.
 * Letters arrive as `asl:sign` events on window, from asl.js (spelled sequences) and
 * webcam.js (steady live letters).
 */

import { audioContextNow } from './utils.js';

// Octave 4, C up to B, so a word's melody follows its letters
const NOTES = { C: 261.63, D: 293.66, E: 329.63, F: 349.23, G: 392.0, A: 440.0, B: 493.88 };

// R142/R160 door chime: a descending major third, C♯5 → A4, in the R160's softer,
// marimba-like tone. Tune by ear: change these and listen. (404.html has a copy.)
export const CHIME = { hi: 554.37, lo: 440.0, gap: 0.42 };
const KEY = 'side-b';

let ctx = null;
let bus = null;   // where notes connect: low-pass → master gain → speakers
let on  = false;

/** If the context is still suspended, start it on the next click or key press. */
function wakeLater() {
    if (!ctx || ctx.state !== 'suspended') return;
    const wake = () => {
        ctx.resume?.();
        ['pointerdown', 'keydown'].forEach(ev => window.removeEventListener(ev, wake, true));
    };
    ['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, wake, true));
}

function setup(pre = null) {
    if (ctx) { pre?.close?.(); return; }   // already running: the spare one isn't needed
    ctx = pre || audioContextNow();
    if (!ctx) return;
    // A soft low-pass and a quiet master: warm, electric-piano-ish, never loud
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;
    const master = ctx.createGain();
    master.gain.value = 0.22;
    lp.connect(master).connect(ctx.destination);
    bus = lp;
}

const PIANO   = [[1, 1], [2, 0.28], [3.98, 0.06]];   // sine, quieter octave, a touch of bell
const MARIMBA = [[1, 1], [4, 0.22], [9.9, 0.04]];    // a marimba bar's strong 4th partial

/** One note: quick attack, exponential decay. */
function tone(freq, at = 0, dur = 1.6, level = 0.5, partials = PIANO) {
    if (!ctx) return;
    const t0 = ctx.currentTime + at;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(level, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    env.connect(bus);
    partials.forEach(([mult, gain]) => {
        const osc = ctx.createOscillator();
        const g   = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq * mult;
        g.gain.value = gain;
        osc.connect(g).connect(env);
        osc.start(t0);
        osc.stop(t0 + dur + 0.05);
    });
}

export function playNote(letter) {
    const f = NOTES[String(letter).toUpperCase()];
    if (on && f) tone(f);
}

function doorChime() {
    tone(CHIME.hi, 0, 0.9, 0.45, MARIMBA);
    tone(CHIME.lo, CHIME.gap, 1.2, 0.45, MARIMBA);
}

function remember(state) {
    try {
        if (state) sessionStorage.setItem(KEY, '1');
        else sessionStorage.removeItem(KEY);
    } catch (_) {}
}

/**
 * Toggle sound. Call from a user gesture, passing audioContextNow()'s result if the
 * module was imported asynchronously. Returns the new state.
 * On: the blue line as a chord (A3 C4 E4, A minor), rising. Off: the doors close.
 */
export function toggleMusic(pre = null) {
    setup(pre);
    if (!ctx) return false;
    ctx.resume?.();
    wakeLater();
    on = !on;
    remember(on);
    if (on) [NOTES.A / 2, NOTES.C, NOTES.E].forEach((f, i) => tone(f, i * 0.11, 1.4, 0.35));
    else doorChime();
    return on;
}

/**
 * Side B was on earlier in this tab: turn it back on silently. Browsers only start
 * audio after a gesture, so the context is created on the next click or key press.
 */
export function restoreMusic() {
    on = true;
    const wake = () => {
        setup();
        ctx?.resume?.();
        ['pointerdown', 'keydown'].forEach(ev => window.removeEventListener(ev, wake, true));
    };
    ['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, wake, true));
}
export function isMusicOn() { return on; }

window.addEventListener('asl:sign', e => playNote(e.detail?.key));
