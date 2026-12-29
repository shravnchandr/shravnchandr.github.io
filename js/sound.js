/**
 * js/sound.js — everything audible, synthesized with the Web Audio API (no audio files).
 *
 * Sound is off until the visitor turns it on (the header button) or presses Play (an explicit
 * request for sound). Every sound has a visual equivalent elsewhere on the page.
 *
 * - tone()/chord(): single notes, for track selection and the fingerspelled score
 * - music: the mini player's soundtrack, one continuous arpeggio that changes chord with the
 *   track (close voice-leading, a crossfading pad, light reverb, a gentle compressor)
 * - cue: three sparse effects: side flip, gatefold paper slide, needle drop
 * - media: Media Session (lock screen / media keys) while a side plays, where supported
 */
import { $ } from './utils.js';

export const STEP = 0.3;                 // seconds per eighth note (100 bpm)
export const BAR = 8;                    // eighths per bar
const BAR_ = BAR;
export const FREQ = { C: 261.63, D: 293.66, E: 329.63, F: 349.23, G: 392.0, A: 440.0, B: 493.88 };
let ctx = null;
let sound = false;
const listeners = new Set();

export const soundOn = () => sound;
export const onSoundChange = fn => listeners.add(fn);

/** Turn sound on or off. Call from inside a click, so the browser lets audio start. */
export function setSound(on) {
    sound = on;
    if (sound && !ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) ctx = new AC();
    }
    ctx?.resume?.();
    const btn = $('#sound');
    if (btn) {
        btn.setAttribute('aria-pressed', String(sound));
        btn.textContent = sound ? 'Sound on' : 'Sound off';
    }
    if (!sound) music.cut();
    listeners.forEach(fn => fn(sound));
}

export function tone(f, at = 0, dur = 1.6, lvl = 0.12, dest = null) {
    if (!sound || !ctx) return;
    const t0 = ctx.currentTime + at, g = ctx.createGain(), o = ctx.createOscillator(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1800;
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(lvl, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(lp).connect(g).connect(dest || ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
}

/* ── The two sides' voices ──
   Side A (industry): a crisp electric piano, a bell-like FM attack plus a short high "tine".
   Side B (research): a soft, slow-attack tone for richer seventh chords.
   ?mix=classic plays the earlier single voice (triangle notes, bare triads) for comparison. */
export const CLASSIC = new URLSearchParams(location.search).get('mix') === 'classic';
function epiano(f, at = 0, dur = 1.4, lvl = 0.1, dest = null) {
    if (!sound || !ctx) return;
    const t0 = ctx.currentTime + at, out = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 4200;
    out.connect(lp).connect(dest || ctx.destination);
    // Body: a sine carrier, frequency-modulated 1 : 1 with a fast-falling index (bright, then round)
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), idx = ctx.createGain(), g = ctx.createGain();
    car.type = 'sine'; car.frequency.value = f;
    mod.type = 'sine'; mod.frequency.value = f;
    idx.gain.setValueAtTime(f * 1.4, t0); idx.gain.exponentialRampToValueAtTime(f * 0.06, t0 + 0.45);
    mod.connect(idx).connect(car.frequency);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(lvl, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(lvl * 0.4, t0 + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    car.connect(g).connect(out);
    // Tine: the short metallic ping at the start of each note
    const tine = ctx.createOscillator(), tg = ctx.createGain();
    tine.type = 'sine'; tine.frequency.value = Math.min(f * 7, 7000);
    tg.gain.setValueAtTime(0.0001, t0); tg.gain.exponentialRampToValueAtTime(lvl * 0.22, t0 + 0.003); tg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
    tine.connect(tg).connect(out);
    [car, mod, tine].forEach(o => { o.start(t0); o.stop(t0 + dur + 0.05); });
}
function soft(f, at = 0, dur = 2.4, lvl = 0.1, dest = null) {
    if (!sound || !ctx) return;
    const t0 = ctx.currentTime + at, g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1500;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(lvl, t0 + 0.06);   // a gentle swell in
    g.gain.exponentialRampToValueAtTime(lvl * 0.5, t0 + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    lp.connect(g).connect(dest || ctx.destination);
    const a = ctx.createOscillator(), b = ctx.createOscillator(), bg = ctx.createGain();
    a.type = 'sine'; a.frequency.value = f;
    b.type = 'triangle'; b.frequency.value = f; b.detune.value = 5; bg.gain.value = 0.45;
    a.connect(lp); b.connect(bg).connect(lp);
    [a, b].forEach(o => { o.start(t0); o.stop(t0 + dur + 0.05); });
}
// Per side: voice, note length and level, how the bass sits, pad level, reverb, chord colour
const STYLE = {
    A: { voice: epiano, dur: 1.3, lvl: 0.95, bass: [STEP * 3, STEP * 2], pad: 0.014, wet: 0.2, sevenths: false },
    B: { voice: soft, dur: 2.4, lvl: 1.35, bass: [STEP * BAR_ * 0.95, STEP * 4], pad: 0.012, wet: 0.36, sevenths: true },
    classic: { voice: tone, dur: 1.5, lvl: 1, bass: [STEP * BAR_ * 0.95, STEP * 4], pad: 0.022, wet: 0.28, sevenths: false },
};
const SEVENTH = { C: 'B', D: 'C', E: 'D', F: 'E', G: 'F', A: 'G', B: 'A' };   // the diatonic 7th (key of C / A minor)
const styleFor = side => (CLASSIC ? STYLE.classic : STYLE[side] || STYLE.A);
/** A chord on its own (choosing a track, opening a case), in that side's voice: a quick strum, low to high */
export function chord(c, side = 'A') {
    if (!c) return;
    const st = styleFor(side), notes = st.sevenths ? [...c, SEVENTH[c[0]]] : c;
    const root = FREQ[c[0]];
    notes.forEach((n, i) => {
        let f = FREQ[n];
        while (i && f < root) f *= 2;     // stack the chord upwards from its root
        st.voice(f, i * (st.sevenths ? 0.08 : 0.05), st.sevenths ? 2.2 : 1.5, (st.sevenths ? 0.1 : 0.12) * st.lvl / (notes.length / 3));
    });
}
/** What the player shows: "C major", "A minor 7" (Side B adds sevenths) */
export function chordLabel(c, side) {
    if (!styleFor(side).sevenths) return keyName(c);
    const semis = Math.round(12 * Math.log2(FREQ[SEVENTH[c[0]]] * 2 / FREQ[c[0]])) % 12;   // 11 = major 7th, 10 = minor 7th
    const name = keyName(c);
    return semis === 11 ? `${name} 7` : name.endsWith('minor') ? `${name} 7` : `${c[0]} 7`;   // Fmaj7, Am7, G7
}

/** "C major", "A minor": the key shown in the player, so the music is never sound-only */
export function keyName(c) {
    const r = FREQ[c[0]], t = FREQ[c[1]] < r ? FREQ[c[1]] * 2 : FREQ[c[1]];
    return `${c[0]} ${Math.round(12 * Math.log2(t / r)) === 3 ? 'minor' : 'major'}`;
}

/* ── Track music ──────────────────────────────────────────────────────
   Not separate loops: a single arpeggio keeps the same beat, so a track change is a chord
   change inside the music. Each chord tone sits in the octave nearest E4, so notes move a step
   or two between chords; a quiet sine pad holds the chord and crossfades into the next one;
   a change lands on the next eighth note and restarts the bar. */
const near = (f, c = 330) => [f / 2, f, f * 2].reduce((a, b) => (Math.abs(Math.log2(b / c)) < Math.abs(Math.log2(a / c)) ? b : a));
let eqHook = () => {}, noteHook = () => {};
export const onBeat = fn => { eqHook = fn; };
/** Called as each arpeggio note sounds: (index of the chord tone, low to high; the chord's note names) */
export const onNote = fn => { noteHook = fn; };
// Which chord tone each eighth note plays (see voicing): triads, and four-note sevenths
const ARP3 = [0, 1, 2, 1, 0, 1, 2, 0], ARP4 = [0, 1, 2, 3, 2, 1, 2, 0];

// Under the gatefold: about -9 dB, so the held pad and its reverb sit back too (the filter alone
// only softens the bright notes; the pad is already low)
const DUCK = 0.35;

export const music = {
    timer: 0, next: 0, step: 0, wall: 0, vstep: 0, voice: null, pending: null, bus: null, pad: null, out: null, comp: null,
    duckF: null, duckG: null, ducked: false, wet: null,
    chain() {                            // master → (dry + reverb) → compressor → output, built once
        if (this.out) return this.out;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -20; comp.ratio.value = 3;
        comp.connect(media.sink());
        this.comp = comp;
        const master = ctx.createGain(); master.gain.value = 0.9;
        // "Listening room": while a full case is open the music sits back (quieter, darker)
        const duckF = ctx.createBiquadFilter(); duckF.type = 'lowpass'; duckF.frequency.value = this.ducked ? 650 : 18000;
        const duckG = ctx.createGain(); duckG.gain.value = this.ducked ? DUCK : 1;
        master.connect(duckF).connect(duckG).connect(comp);
        this.duckF = duckF; this.duckG = duckG;
        const len = ctx.sampleRate * 2.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
            const d = ir.getChannelData(ch);
            for (let k = 0; k < len; k++) d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / len, 3);
        }
        const verb = ctx.createConvolver(); verb.buffer = ir;
        const wet = ctx.createGain(); wet.gain.value = this.voice ? this.voice.style.wet : 0.28;
        duckG.connect(verb).connect(wet).connect(comp);
        this.wet = wet;
        return (this.out = master);
    },
    voicing(c, side) {
        const style = styleFor(side);
        const notes = style.sevenths ? [...c, SEVENTH[c[0]]] : c;
        const tones = notes.map(n => ({ n, f: near(FREQ[n]) })).sort((x, y) => x.f - y.f);
        const f = tones.map(t => t.f), idx = f.length === 4 ? ARP4 : ARP3;
        let bass = FREQ[c[0]];
        while (bass >= 175) bass /= 2;
        while (bass < 87) bass *= 2;
        return { side, style, bass, idx, arp: idx.map((i, k) => (k === 7 ? f[0] * 2 : f[i])), pad: f, names: tones.map(t => t.n) };
    },
    /** Duck under the gatefold (on) or open back up (off), smoothly */
    duck(on) {
        this.ducked = on;
        if (!ctx || !this.duckF) return;
        const t = ctx.currentTime;
        this.duckF.frequency.setTargetAtTime(on ? 650 : 18000, t, 0.35);
        this.duckG.gain.setTargetAtTime(on ? DUCK : 1, t, 0.35);
    },
    /** Start, or move to a new chord without stopping */
    play(c, side = 'A') {
        if (this.timer) { this.pending = { c, side }; return; }
        this.voice = this.voicing(c, side); this.pending = null;
        this.step = 0; this.wall = performance.now() + 100;
        this.timer = setInterval(() => this.pump(), 50);
        this.pump();
    },
    padTo(v, t) {
        if (this.pad) { const o = this.pad; o.g.gain.setTargetAtTime(0.0001, t, 0.7); o.osc.forEach(x => x.stop(t + 5)); }
        const g = ctx.createGain(), lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 900;
        g.gain.setValueAtTime(0.0001, t); g.gain.setTargetAtTime(v.style.pad, t, 0.6);
        const osc = [];
        v.pad.forEach(f => [-4, 4].forEach(cents => {
            const o = ctx.createOscillator();
            o.type = 'sine'; o.frequency.value = f; o.detune.value = cents;
            o.connect(lp); o.start(t); osc.push(o);
        }));
        lp.connect(g).connect(this.bus);
        this.pad = { g, osc };
    },
    pump() {
        if (sound && ctx) {
            const now = ctx.currentTime;
            if (!this.bus) {                 // (re)entering sound: fade the whole thing in
                this.bus = ctx.createGain();
                this.bus.gain.setValueAtTime(0.0001, now);
                this.bus.gain.setTargetAtTime(1, now, 0.4);
                this.bus.connect(this.chain());
                this.pad = null; this.next = now + 0.08; this.step = 0;
                this.padTo(this.voice, this.next);
            }
            // Back from a throttled background tab: skip the missed beats instead of playing them all at once
            if (this.next < now - STEP) this.next = now + 0.05;
            while (this.next < now + 0.2) {
                if (this.pending) {
                    const was = this.voice?.side;
                    this.voice = this.voicing(this.pending.c, this.pending.side); this.pending = null; this.step = 0;
                    this.padTo(this.voice, this.next);
                    if (this.wet && was !== this.voice.side) this.wet.gain.setTargetAtTime(this.voice.style.wet, this.next, 0.8);
                }
                const k = this.step % BAR, at = this.next - now, v = this.voice, st = v.style, h = 0.9 + Math.random() * 0.2;
                st.voice(v.arp[k], at, st.dur, (k === 0 ? 0.05 : k === 4 ? 0.042 : 0.032) * st.lvl * h, this.bus);
                if (k === 0) tone(v.bass, at, st.bass[0], 0.05, this.bus);
                if (k === 4) tone(v.bass, at, st.bass[1], 0.028, this.bus);
                setTimeout(() => noteHook(v.idx[k], v.names), Math.max(0, at * 1000));   // its visual twin, on time
                this.next += STEP; this.step++;
            }
        } else if (this.pending) {
            this.voice = this.voicing(this.pending.c, this.pending.side); this.pending = null;
        }
        const wall = performance.now();
        if (wall - this.wall > STEP * 2000) this.wall = wall;      // same after throttling: no burst of beats
        if (wall >= this.wall) { this.wall += STEP * 1000; eqHook(++this.vstep); }
    },
    cut(tc = 0.05) {                     // fade everything out (tc = time constant, s), then drop it
        if (this.bus && ctx) {
            const b = this.bus, t = ctx.currentTime, pad = this.pad;
            b.gain.cancelScheduledValues(t); b.gain.setValueAtTime(b.gain.value, t); b.gain.setTargetAtTime(0.0001, t, tc);
            setTimeout(() => { pad?.osc.forEach(o => { try { o.stop(); } catch (_) {} }); b.disconnect(); }, tc * 7000 + 200);
        }
        this.bus = null; this.pad = null;
    },
    stop(tc) { clearInterval(this.timer); this.timer = 0; this.pending = null; this.cut(tc); },
};

/* ── Cues: at most three, sound on only, each short and quiet ── */
let _noise = null;
function noise() {
    if (_noise) return _noise;
    const len = ctx.sampleRate, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return (_noise = b);
}
function burst(at, dur, { type = 'bandpass', f0 = 1000, f1 = f0, q = 0.8, lvl = 0.05 } = {}) {
    const t = ctx.currentTime + at, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(lvl, t + Math.min(0.08, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
}
function thump(at, f0 = 72, f1 = 38, lvl = 0.22, dur = 0.28) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(lvl, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.05);
}
export const cue = {
    /** Turning the record over: a soft low thump with a little handling noise */
    flip() {
        if (!sound || !ctx) return;
        burst(0, 0.12, { type: 'lowpass', f0: 900, lvl: 0.03 });
        thump(0.05);
    },
    /** The gatefold opening: paper sliding, a rising band of noise */
    slide() {
        if (!sound || !ctx) return;
        burst(0, 0.5, { f0: 500, f1: 2600, q: 0.7, lvl: 0.045 });
    },
    /** The run-out groove: the needle's click, once a turn (33⅓ rpm = every 1.8 s) */
    tick() {
        if (!sound || !ctx) return;
        thump(0, 90, 50, 0.07, 0.08);
        burst(0, 0.03, { type: 'highpass', f0: 2500, lvl: 0.025 });
    },
    /** Dropping the needle: a soft thump, then a few crackles */
    needle() {
        if (!sound || !ctx) return;
        thump(0, 60, 34, 0.18, 0.2);
        for (let i = 0; i < 10; i++) burst(0.08 + Math.random() * 0.6, 0.012, { type: 'highpass', f0: 3000, lvl: 0.02 + Math.random() * 0.03 });
        burst(0.05, 0.7, { type: 'highpass', f0: 4000, lvl: 0.006 });
    },
};

/* ── Media Session: lock-screen and media-key controls while a side plays ──
   Browsers show them only for a playing media element, so the music is routed into an <audio>
   element through a MediaStream. If that can't start, the music goes straight to the speakers. */
export const media = {
    el: null, dest: null, handlers: null, failed: false,
    supported: () => 'mediaSession' in navigator && typeof (window.AudioContext || window.webkitAudioContext)?.prototype?.createMediaStreamDestination === 'function',
    sink() {
        if (!this.supported() || this.failed) return ctx.destination;
        if (!this.dest) {
            this.dest = ctx.createMediaStreamDestination();
            this.el = new Audio();
            this.el.srcObject = this.dest.stream;
        }
        return this.dest;
    },
    /** Call inside the Play click: starts the element (a user gesture) and registers controls */
    start(handlers) {
        if (!this.supported() || this.failed) return;
        this.handlers = handlers;
        if (!ctx) return;
        this.sink();
        this.el.play().catch(() => {
            // Couldn't play the element: route the music straight to the speakers instead
            this.failed = true;
            music.chainFallback();
        });
        const ms = navigator.mediaSession;
        const set = (a, fn) => { try { ms.setActionHandler(a, fn); } catch (_) {} };
        set('play', () => handlers.play());
        set('pause', () => handlers.pause());
        set('previoustrack', () => handlers.prev());
        set('nexttrack', () => handlers.next());
        set('stop', () => handlers.stop());
    },
    update({ title, side, playing }) {
        if (!this.supported()) return;
        const ms = navigator.mediaSession;
        try {
            ms.metadata = new MediaMetadata({
                title,
                artist: 'Shravan Chandra',
                album: `SC-2027 · Side ${side}`,
                artwork: [{ src: new URL('assets/img/og/cover-512.png', document.baseURI).href, sizes: '512x512', type: 'image/png' }],
            });
        } catch (_) {}
        ms.playbackState = playing ? 'playing' : 'paused';
        if (this.el && !this.failed) {
            if (playing && this.el.paused) this.el.play().catch(() => {});
            else if (!playing && !this.el.paused) this.el.pause();
        }
    },
    end() {
        if (!this.supported()) return;
        const ms = navigator.mediaSession;
        ms.playbackState = 'none';
        ms.metadata = null;
        ['play', 'pause', 'previoustrack', 'nexttrack', 'stop'].forEach(a => { try { ms.setActionHandler(a, null); } catch (_) {} });
        this.el?.pause();
    },
};

// The chain was built on media.sink(); if the element can't play, move its output to the speakers
music.chainFallback = function () {
    if (!this.comp) return;
    this.comp.disconnect();
    this.comp.connect(ctx.destination);
};

export function initSound(onEnable) {
    $('#sound')?.addEventListener('click', () => {
        setSound(!sound);
        if (sound) onEnable?.();
    });
}
