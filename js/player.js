/**
 * js/player.js — the mini player: "plays" a side, one track every four bars (9.6 s), while the
 * visitor scrolls freely. Pressing Play turns sound on; the music changes chord with the track.
 * Visual equivalents: progress line, the track's key in the player, the chord's notes lit as they
 * play, eq bars on the track, and a spinning record (not when motion is reduced).
 * At the end of a side the needle rides the run-out groove (a click a turn) and offers the flip.
 */
import { $, $$, motionOff, onMotionChange, scrollToEl, narrow } from './utils.js';
import { state, track, sideTracks, select, setSide, repaint, setTrackClickHandler, setSideClickHandler } from './tracks.js';
import { music, cue, setSound, soundOn, onSoundChange, chordLabel, STEP, BAR, onBeat, onNote, media } from './sound.js';
import { placeArm } from './tonearm.js';

const TRACK_MS = STEP * BAR * 4 * 1000;   // four bars, so tracks change on a downbeat
const player = { paused: false, t0: 0, elapsed: 0, raf: 0, timer: 0, runout: false, tick: 0, end: 0, pipsFor: null };
const RUNOUT_MS = 12000;                  // how long the run-out groove turns before the player closes
const other = s => (s === 'A' ? 'B' : 'A');

function paint() {
    const p = $('#player'), on = state.playing;
    if (!p) return;
    const list = sideTracks(state.side), pos = list.findIndex(t => t.id === state.id);
    p.hidden = !on;
    document.body.classList.toggle('has-player', on);
    const spinning = on && (!player.paused || player.runout) && !motionOff();
    p.classList.toggle('spinning', spinning);
    p.classList.toggle('runout', on && player.runout);
    $('#disc')?.classList.toggle('spin', spinning);
    const playA = $('#playA');
    if (playA) playA.textContent = on && state.side === 'A' ? 'Stop ■' : 'Play Side A →';
    const playSide = $('#playSide');
    if (playSide) playSide.textContent = on ? '■ Stop' : '▶︎ Play this side';
    if (!on) return;
    const t = track(state.id), flip = $('#plFlip');
    $('#plLabel').classList.toggle('b', state.side === 'B');
    flip.hidden = !player.runout;
    if (player.runout) {
        $('#plK').textContent = `END OF SIDE ${state.side} · RUN-OUT GROOVE`;
        $('#plT').textContent = `Flip to Side ${other(state.side)} to keep listening`;
        flip.textContent = `Flip to Side ${other(state.side)} ↻`;
        media.update({ title: `End of Side ${state.side}`, side: state.side, playing: false });
        return;
    }
    $('#plK').textContent = `SIDE ${state.side} · ${String(pos + 1).padStart(2, '0')} / ${String(list.length).padStart(2, '0')} · ${player.paused ? 'PAUSED' : '♪ ' + chordLabel(t.chord, t.side).toUpperCase()}`;
    $('#plT').textContent = t.title;
    pips(list);
    $('#plPause').setAttribute('aria-label', player.paused ? 'Play' : 'Pause');
    $('#plPauseIco').innerHTML = player.paused ? '<path d="M4 2l10 6-10 6z" fill="currentColor"/>' : '<path d="M4 2h3v12H4zM9 2h3v12H9z" fill="currentColor"/>';
    $('#plNext').disabled = pos >= list.length - 1;
    media.update({ title: t.title, side: state.side, playing: !player.paused });
}

/** One button per track on the side: jump straight to it */
function pips(list) {
    const box = $('#plPips');
    if (!box) return;
    if (player.pipsFor !== state.side) {
        player.pipsFor = state.side;
        box.textContent = '';
        list.forEach((t, i) => {
            const b = document.createElement('button');
            b.type = 'button'; b.textContent = String(i + 1).padStart(2, '0'); b.dataset.id = t.id;
            b.setAttribute('aria-label', `Track ${i + 1}: ${t.title}`);
            b.addEventListener('click', () => goTrack(t.id));
            box.append(b);
        });
    }
    [...box.children].forEach(b => b.setAttribute('aria-current', String(b.dataset.id === state.id)));
}
function dots(lit = -1, names = null) {
    const d = $('#plDots');
    if (!d) return;
    if (names && d.children.length !== names.length) d.innerHTML = names.map(() => '<i></i>').join('');   // triad or seventh
    [...d.children].forEach((n, i) => {
        if (names && n.textContent !== names[i]) n.textContent = names[i];
        n.classList.toggle('on', i === lit);
    });
}

/** While a full case is open the side doesn't move on; the reader sets the pace */
export function hold(on) { player.held = on; }
/** Turning to another case moves the music to that track (and side), if it's playing */
export function follow(id) { if (state.playing && track(id)) goTrack(id); }

function goTrack(id) {
    if (player.runout) { leaveRunout(); run(); }   // picked a track from the run-out groove
    select(id, { announce: false });         // no chord stab: the music moves to the new chord
    player.elapsed = 0; player.t0 = performance.now(); bar(0);
    if (!player.paused) music.play(track(id).chord, track(id).side);
    repaint(); paint();
}

/* Track changes run on a timer, so a side keeps moving in a background tab or from the lock
   screen (animation frames stop there). Animation frames only draw the progress line. */
function advance() {
    if (!state.playing || player.paused) return;
    player.elapsed = performance.now() - player.t0;
    if (player.elapsed < TRACK_MS) return;
    if (player.held) { player.t0 = performance.now(); player.elapsed = 0; return; }   // reading a case: this track again
    const list = sideTracks(state.side), pos = list.findIndex(t => t.id === state.id);
    if (pos < list.length - 1) goTrack(list[pos + 1].id);
    else runout();
}
/** End of the side: the music fades, the record keeps turning, the needle clicks once a turn */
function runout() {
    halt();
    player.runout = true;
    music.stop(1.2); dots();
    bar(1);
    clearInterval(player.tick); clearTimeout(player.end);
    setTimeout(() => { if (player.runout) { cue.tick(); player.tick = setInterval(cue.tick, 1800); } }, 1400);
    player.end = setTimeout(() => stop(), RUNOUT_MS);
    paint(); placeArm();
}
function leaveRunout() {
    player.runout = false;
    clearInterval(player.tick); clearTimeout(player.end);
}
function bar(f) { $('#plBar').style.transform = `scaleX(${Math.min(1, Math.max(0, f))})`; }
function draw() {
    player.raf = 0;
    if (!state.playing || player.paused) return;
    bar((performance.now() - player.t0) / TRACK_MS);
    player.raf = requestAnimationFrame(draw);
}
function run() {
    clearInterval(player.timer); cancelAnimationFrame(player.raf);
    player.timer = setInterval(advance, 200);
    player.raf = requestAnimationFrame(draw);
}
function halt() { clearInterval(player.timer); cancelAnimationFrame(player.raf); player.timer = player.raf = 0; }

const flipNow = () => { start(other(state.side)); $('#plPause')?.focus(); };
const controls = {
    play: () => (player.runout ? flipNow() : player.paused && togglePause()),
    pause: () => { if (player.runout) stop(); else if (!player.paused) togglePause(); },
    next: () => (player.runout ? flipNow() : next()),
    prev, stop: () => stop(),
};

export function start(side, scroll = false) {
    if (!soundOn()) setSound(true);           // pressing Play is an explicit request for sound
    if (!state.playing) cue.needle();         // dropping the needle on the record
    leaveRunout();
    if (state.side !== side) setSide(side, null, { audible: false });
    state.playing = true; player.paused = false;
    media.start(controls);
    goTrack(sideTracks(side)[0].id);
    run();
    placeArm();
    if (scroll) requestAnimationFrame(() => scrollToEl($('#tracks')));
}

export function stop(fade = 0.25) {
    state.playing = false;
    leaveRunout();
    halt(); dots();
    music.stop(typeof fade === 'number' ? fade : 0.25);
    media.end();
    bar(0);
    repaint(); paint(); placeArm();
}

function togglePause() {
    player.paused = !player.paused;
    if (!player.paused) {
        if (!soundOn()) setSound(true);      // resuming is a request for sound, like Play
        player.t0 = performance.now() - player.elapsed; music.play(track(state.id).chord, state.side); run();
    } else { player.elapsed = performance.now() - player.t0; music.stop(0.25); halt(); dots(); }
    paint();
}
function next() {
    if (player.runout) return flipNow();
    const l = sideTracks(state.side), p = l.findIndex(t => t.id === state.id);
    if (p < l.length - 1) goTrack(l[p + 1].id);
}
function prev() {
    if (!player.paused) player.elapsed = performance.now() - player.t0;
    const l = sideTracks(state.side), p = l.findIndex(t => t.id === state.id);
    goTrack(player.elapsed > 2500 || p === 0 ? state.id : l[p - 1].id);   // like a real player: restart first
}

export function initPlayer() {
    const playA = () => (state.playing && state.side === 'A' ? stop() : start('A', true));
    $('#playA')?.addEventListener('click', playA);
    // The cover's record: a click drops or lifts the needle (the Play button does the same, for keyboards)
    $('#disc')?.addEventListener('click', playA);
    $('#plFlip')?.addEventListener('click', flipNow);
    $('#playSide')?.addEventListener('click', () => (state.playing ? stop() : start(state.side)));
    $('#plStop')?.addEventListener('click', () => stop());
    $('#plPause')?.addEventListener('click', togglePause);
    $('#plNext')?.addEventListener('click', next);
    $('#plPrev')?.addEventListener('click', prev);
    $('#plNotes')?.addEventListener('click', () => {
        const t = track(state.id);
        scrollToEl(narrow() ? t.notes : $('#tracks'));
        t.link.focus({ preventScroll: true });
    });

    // While playing, choosing a track or a side moves the music along
    setTrackClickHandler(id => {
        if (state.playing && track(id).side === state.side) goTrack(id);
        else if (state.playing) { start(track(id).side); goTrack(id); }
        else select(id, { audible: true, announce: true });
    });
    setSideClickHandler(s => (state.playing ? start(s) : setSide(s, null, { audible: true })));

    // With motion reduced the eq bars don't animate; step them with the beat instead
    onBeat(n => {
        if (!motionOff()) return;
        $$('.trk .eq i').forEach((b, j) => { b.style.height = [4, 14, 9, 12, 6, 11][(n + j * 2) % 6] + 'px'; });
    });
    // The chord's three notes light as each one sounds
    onNote((i, names) => { if (state.playing && !player.paused && !player.runout) dots(i, names); });
    onMotionChange(() => { paint(); placeArm(); });
    // Turning sound off while a side plays pauses it (no silent "playing" state on the lock screen)
    onSoundChange(on => {
        if (on || !state.playing) return;
        if (player.runout) stop();
        else if (!player.paused) togglePause();
    });
}
