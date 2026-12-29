/**
 * js/tracks.js — the tracklist: one side and one set of liner notes at a time.
 *
 * Reads everything from the static HTML (html/tracks.html): each track is a link to its
 * notes (#notes-a1 …) with its chord in data-chord, so the page reads fine without JS.
 */
import { $, $$, scrollToEl, narrow } from './utils.js';
import { chord, cue } from './sound.js';

export const state = { side: 'A', id: 'a1', playing: false };

/** Every playable track, in album order: { id, side, idx, title, chord, gate, link, notes } */
export const TRACKS = [];
export const track = id => TRACKS.find(t => t.id === id);
export const sideTracks = side => TRACKS.filter(t => t.side === side);

// The player takes over clicks while a side is playing (it moves the music along too)
let clickHandler = id => select(id, { audible: true, announce: true });
export const setTrackClickHandler = fn => { clickHandler = fn; };
/** Choose a track the way a click does (search, Featured on, credits): the player follows */
export const chooseTrack = id => clickHandler(id);

export function initTracks() {
    $$('.trk[data-track]').forEach(link => {
        const li = link.closest('li');
        const id = link.dataset.track;
        const notes = document.getElementById(`notes-${id}`);
        TRACKS.push({
            id, side: id[0].toUpperCase(), idx: +id.slice(1) - 1,
            // The title's own text, without its FULL CASE tag
            title: [...(link.querySelector('.tt')?.childNodes || [])].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim() || id,
            chord: (li.dataset.chord || 'C E G').split(' '),
            gate: Boolean(notes?.querySelector('[data-open]')),
            link, notes,
        });
        link.addEventListener('click', e => {
            e.preventDefault();
            clickHandler(id);
            // One column: the notes are below the list, so bring them into view or the tap seems to do nothing
            if (narrow() && notes) scrollToEl(notes);
        });
    });
    // ↑ ↓ move through every row, the hidden track included
    $$('ol.tracks .trk').forEach(link => link.addEventListener('keydown', e => onArrow(e, link)));

    $$('.sidebtns button').forEach(b => b.addEventListener('click', () => sideClick(b.dataset.side)));
    // "Flip to Side B →" under each side: turn the record over, then start at its first track
    $$('[data-flip]').forEach(b => b.addEventListener('click', () => {
        sideClick(b.dataset.flip);
        sideTracks(b.dataset.flip)[0]?.link.focus({ preventScroll: true });
        scrollToEl($('#tracks'));
    }));
    paint();
}

// Side buttons: the player restarts from the new side's first track if it's playing
let sideClick = s => setSide(s, null, { audible: true });
export const setSideClickHandler = fn => { sideClick = fn; };

function onArrow(e, link) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const links = $$('.trk', link.closest('ol'));
    const n = (links.indexOf(link) + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length;
    const next = links[n];
    if (next.dataset.track) clickHandler(next.dataset.track);   // like a click: a playing side follows
    next.focus();
}

/** Show a track's notes. opts: audible (play its chord), announce (screen readers), scroll */
export function select(id, opts = {}) {
    const t = track(id);
    if (!t) return;
    if (t.side !== state.side) setSide(t.side, id, { audible: false, quiet: true });
    state.id = id;
    paint();
    if (opts.audible && !state.playing) chord(t.chord, t.side);   // never a stab over the music
    if (opts.announce) $('#trackLive').textContent = `Track ${id.toUpperCase()}: ${t.title}`;
    if (opts.scroll) scrollToEl(narrow() ? t.notes : $('#tracks'));
}

export function setSide(s, id = null, opts = {}) {
    const changed = s !== state.side;
    state.side = s;
    $$('.sidebtns button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.side === s)));
    const label = $('#discLabel');
    label?.classList.toggle('b', s === 'B');
    if ($('#discSide')) $('#discSide').textContent = `SIDE ${s}`;
    if (changed && !opts.quiet) cue.flip();
    if (!opts.quiet) select(id || sideTracks(s)[0].id, { audible: opts.audible });
}

function paint() {
    $$('.side').forEach(el => el.classList.toggle('on', el.dataset.side === state.side));
    TRACKS.forEach(t => {
        const on = t.id === state.id;
        t.link.setAttribute('aria-current', String(on));
        if (t.notes) {
            const was = t.notes.classList.contains('on');
            t.notes.classList.toggle('on', on);
            if (on && !was) { t.notes.classList.remove('swap'); void t.notes.offsetWidth; t.notes.classList.add('swap'); }
        }
        // Eq bars on the playing track (decorative; the player names the track)
        const eq = t.link.querySelector('.eq');
        if (on && state.playing && !eq) {
            const s = document.createElement('span');
            s.className = 'eq'; s.setAttribute('aria-hidden', 'true');
            s.innerHTML = '<i></i><i></i><i></i>';
            t.link.querySelector('.tt').appendChild(s);
        } else if ((!on || !state.playing) && eq) eq.remove();
    });
}
export const repaint = paint;

/** Links elsewhere on the page (Featured on, credits, search) that point at a track */
export function initTrackLinks() {
    document.addEventListener('click', e => {
        const a = e.target.closest('a[data-track]:not(.trk)');
        if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        clickHandler(a.dataset.track);
        scrollToEl(narrow() ? track(a.dataset.track)?.notes : $('#tracks'));
        track(a.dataset.track)?.link.focus({ preventScroll: true });
    });
}
