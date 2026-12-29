/**
 * js/bonus.js — the hidden track's take (what's been spelled) and the score.
 * Fingerspelled A–G are written on a treble staff (octave 4, as they sound); a space adds a
 * bar line. The camera code (js/live.js) loads only when the camera is started.
 * No camera handy? "Hear CABBAGE" (or /?spell=CABBAGE) fills the take as if signed.
 */
import { $, $$, copyText, showToast } from './utils.js';
import { FREQ, tone, cue, setSound, soundOn } from './sound.js';

const STAFF_Y = { C: 90, D: 84, E: 78, F: 72, G: 66, A: 60, B: 54 };   // lines at 30…78, 12 apart
const MAX_NOTES = 19, MAX_BUF = 40;
let buffer = '', replaying = false, live = null, timers = [];

const setBuffer = b => { cancelReplay(); buffer = b.slice(-MAX_BUF); render(); };

export function pushLetter(k) {
    setBuffer(buffer + k);
    if (FREQ[k]) tone(FREQ[k], 0, 1.4, 0.18);   // the letter's own pulse means sound is never the only cue
}

function items() {
    const out = [];
    for (const ch of buffer) {
        if (FREQ[ch]) out.push(ch);
        else if (ch === ' ' && out.length && out[out.length - 1] !== '|') out.push('|');
    }
    const last = out.slice(-MAX_NOTES);
    while (last[0] === '|') last.shift();   // never a bar line straight after the clef
    return last;
}

function render() {
    $('#buf').textContent = buffer;
    const its = items(), notes = its.filter(x => x !== '|');
    let svg = '';
    [30, 42, 54, 66, 78].forEach(y => { svg += `<line x1="0" x2="1000" y1="${y}" y2="${y}" stroke="currentColor" stroke-width="1.2"/>`; });
    svg += '<line x1="999" x2="999" y1="30" y2="78" stroke="currentColor" stroke-width="2"/>';
    svg += `<text x="6" y="88" font-size="80" fill="currentColor" font-family="'Noto Music','Apple Symbols','Segoe UI Symbol',serif">𝄞</text>`;
    let x = 96, n = 0;
    its.forEach(it => {
        if (it === '|') { svg += `<line x1="${x - 8}" x2="${x - 8}" y1="30" y2="78" stroke="currentColor" stroke-width="1.4"/>`; x += 18; return; }
        const y = STAFF_Y[it], up = y > 54;
        svg += `<g class="note" data-n="${n++}" data-key="${it}" fill="currentColor" role="button" tabindex="0" aria-label="${it}: play this note">`;
        if (it === 'C') svg += `<line x1="${x - 13}" x2="${x + 13}" y1="90" y2="90" stroke="currentColor" stroke-width="1.2"/>`;
        svg += `<ellipse cx="${x}" cy="${y}" rx="8" ry="5.8" transform="rotate(-20 ${x} ${y})"/>`;
        svg += up
            ? `<line x1="${x + 7.4}" x2="${x + 7.4}" y1="${y - 2}" y2="${y - 38}" stroke="currentColor" stroke-width="1.6"/>`
            : `<line x1="${x - 7.4}" x2="${x - 7.4}" y1="${y + 2}" y2="${y + 38}" stroke="currentColor" stroke-width="1.6"/>`;
        svg += `<text x="${x}" y="118" text-anchor="middle">${it}</text></g>`;
        x += 46;
    });
    if (!notes.length) svg += '<text x="110" y="58" font-size="16" font-style="italic" fill="currentColor" opacity=".7" font-family="Newsreader,serif">Fingerspell a word with A–G in it (try C-A-B-B-A-G-E) and it appears here as music.</text>';
    const staff = $('#staff');
    staff.innerHTML = svg;
    staff.setAttribute('aria-label', notes.length ? `A musical staff with ${notes.length} note${notes.length > 1 ? 's' : ''}: ${notes.join(' ')}` : 'An empty musical staff');
    $('#scoreTxt').textContent = notes.length ? `${notes.length} note${notes.length > 1 ? 's' : ''} · ${notes.join(' ')}` : '';
    $('#replay').disabled = !notes.length || replaying;
    const share = $('#shareMelody');
    if (share) share.disabled = !notes.length;
}

/** One note from the staff or the keys: light it and play it (a request for sound) */
function audition(k, node = null) {
    if (!soundOn()) setSound(true);
    if (node) { node.classList.add('on'); setTimeout(() => node.classList.remove('on'), 420); }
    tone(FREQ[k], 0, 0.9, 0.16);
}

function cancelReplay() {
    timers.forEach(clearTimeout); timers = [];
    replaying = false;
}
function replay() {
    const els = $$('#staff .note'), notes = items().filter(x => x !== '|');
    if (!els.length) return;
    if (!soundOn()) setSound(true);           // ▶ is a request for sound, like Play Side A
    cancelReplay();
    replaying = true;
    $('#replay').disabled = true;
    timers = notes.map((k, i) => setTimeout(() => {
        els.forEach(e => e.classList.remove('on'));
        els[i]?.classList.add('on');          // the visual cue, with or without sound
        tone(FREQ[k], 0, 0.9, 0.16);
    }, i * 420));
    timers.push(setTimeout(() => { timers = []; replaying = false; render(); }, notes.length * 420 + 500));
}

export function initBonus() {
    if (!$('#staff')) return;
    $('#replay').addEventListener('click', replay);
    $$('[data-buf]').forEach(b => b.addEventListener('click', () => {
        const a = b.dataset.buf;
        setBuffer(a === 'space' ? buffer + ' ' : a === 'del' ? buffer.slice(0, -1) : '');
    }));
    $('#sample')?.addEventListener('click', e => { setBuffer(e.currentTarget.dataset.sample); replay(); });

    // Note keys: play the staff without a camera (each key adds its note to the take)
    $$('.keys [data-key]').forEach(b => b.addEventListener('click', () => {
        if (!soundOn()) setSound(true);
        pushLetter(b.dataset.key);
    }));
    // Notes on the staff: click (or Enter / Space) to hear one
    const staff = $('#staff');
    const hit = e => e.target.closest?.('.note');
    staff.addEventListener('click', e => { const n = hit(e); if (n) audition(n.dataset.key, n); });
    staff.addEventListener('keydown', e => {
        const n = hit(e);
        if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); audition(n.dataset.key, n); }
    });
    // Share what you spelled: a link that opens the page with the same take on the staff
    $('#shareMelody')?.addEventListener('click', async () => {
        const url = new URL(location.href);
        url.search = new URLSearchParams({ spell: buffer.trim() }).toString();
        url.hash = 'bonus';
        showToast((await copyText(url.href)) ? `Melody link copied: ${buffer.trim()}` : url.href, 3200);
    });

    const cam = $('#cam');
    if (!navigator.mediaDevices?.getUserMedia) {
        cam.disabled = true;
        cam.textContent = 'Camera not available in this browser';
    } else {
        cam.addEventListener('click', async () => {
            if (!live) {
                cam.disabled = true;
                cam.textContent = 'Loading…';
                try { live = await import('./live.js'); live.onLetter(pushLetter); }
                catch (err) {
                    console.error('[bonus] live.js:', err);
                    $('#status').textContent = 'Couldn’t load the demo. Check your connection and try again.';
                    cam.textContent = 'Drop the needle · start camera';
                    cam.disabled = false;
                    return;
                }
                cam.disabled = false;
            }
            if (!live.isLive()) cue.needle();
            live.toggle();
        });
    }

    const preset = new URLSearchParams(location.search).get('spell');
    if (preset) buffer = preset.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(-MAX_BUF);
    render();
}
