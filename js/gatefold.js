/**
 * js/gatefold.js — the full cases, opened as a two-page spread in a <dialog>.
 *
 * Each case is static HTML (html/overlays.html) with its own chapter list (reading-time
 * stamps). Deep links #a1 … open it; "Share link" shares or copies the case's single page
 * (/a1/ …), which dev/build.py builds from the same HTML. Without JS, "Open the gatefold" goes there.
 * Opening adds a history entry, so Back closes the spread.
 */
import { $, $$, copyText, showToast, motionOff } from './utils.js';
import { state, track, select } from './tracks.js';
import { chord, cue, music } from './sound.js';
import { hold, follow } from './player.js';

const gate = () => $('#gate');
let cases = [], current = null, opener = null, pushed = false, isOpen = false, goTo = null;
let scroller = null, progBar = null, onLink = null, queued = false;

export function initGatefold() {
    const g = gate();
    if (!g || typeof g.showModal !== 'function') return;   // very old browsers keep the /a1/ links
    cases = $$('.case', g).map(el => {
        const links = $$('.chapters a', el);
        return {
            id: el.dataset.track, el, title: el.dataset.title, bar: $('.chapters', el), links,
            secs: links.map(a => document.getElementById(a.getAttribute('href').slice(1))),
        };
    });
    cases.forEach(c => { c.el.hidden = true; });
    scroller = $('#gate-scroll'); progBar = $('#gate-prog');

    document.addEventListener('click', e => {
        const a = e.target.closest('[data-open]');
        if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        open(a.dataset.open, a);
    });
    $('#gate-close').addEventListener('click', close);
    g.addEventListener('click', e => { if (e.target === g) close(); });   // the backdrop
    g.addEventListener('keydown', e => {
        if (e.target.closest('input,textarea')) return;
        if (e.key === 'ArrowRight' && !$('#gate-next').disabled) $('#gate-next').click();
        if (e.key === 'ArrowLeft' && !$('#gate-prev').disabled) $('#gate-prev').click();
    });
    g.addEventListener('close', onClose);
    $('#gate-print').addEventListener('click', () => window.print());
    $('#gate-single').addEventListener('click', async e => {
        e.preventDefault();
        const url = new URL(`${current.id}/`, document.baseURI).href;
        if (navigator.share && matchMedia('(pointer: coarse)').matches) {
            try { await navigator.share({ title: `${current.title} · Shravan Chandra`, url }); return; }
            catch (err) { if (err?.name === 'AbortError') return; }   // cancelled: don't copy instead
        }
        showToast((await copyText(url)) ? `Link copied: ${url.replace(/^https?:\/\//, '')}` : url, 3200);
    });

    // Chapters: jump within the spread, and mark the one being read
    scroller.addEventListener('click', e => {
        // A link from a case to the main page (../#bonus, for the single pages): close and go there
        const out = e.target.closest('.case a[href^="../#"]');
        if (out && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
            e.preventDefault();
            goTo = document.getElementById(out.getAttribute('href').slice(4));
            close();
            return;
        }
        const a = e.target.closest('.chapters a');
        if (!a) return;
        e.preventDefault();
        const target = document.getElementById(a.getAttribute('href').slice(1));
        target?.scrollIntoView({ behavior: motionOff() ? 'auto' : 'smooth', block: 'start' });
    });
    scroller.addEventListener('scroll', () => {
        if (!queued) { queued = true; requestAnimationFrame(progress); }
    }, { passive: true });

    addEventListener('hashchange', fromHash);
    fromHash();
}

function fill(c, first) {
    current = c; onLink = null;
    cases.forEach(x => { x.el.hidden = x !== c; });
    const t = track(c.id);
    $('#gate-where').textContent = `GATEFOLD · SIDE ${t.side} · TRACK ${String(t.idx + 1).padStart(2, '0')} · ${t.title}`;
    $('#gate-single').href = `${c.id}/`;
    const i = cases.indexOf(c), prev = cases[i - 1], next = cases[i + 1];
    $('#gate-count').textContent = `FULL CASE ${i + 1} OF ${cases.length}`;
    const p = $('#gate-prev'), n = $('#gate-next');
    p.disabled = !prev; n.disabled = !next;
    p.textContent = prev ? `← ${prev.id.toUpperCase()} · ${prev.title}` : '← Previous';
    n.textContent = next ? `${next.id.toUpperCase()} · ${next.title} →` : 'Next →';
    p.onclick = () => prev && show(prev);
    n.onclick = () => next && show(next);
    scroller.scrollTop = 0;
    progress();
    // The sleeve unfolds once, on opening; moving between cases is a lighter page turn
    const g = gate(), cls = first ? 'opening' : 'turning';
    g.classList.remove('opening', 'turning'); void g.offsetWidth; g.classList.add(cls);
}

function show(c, first = false) {
    fill(c, first);
    if (!first) history.replaceState(history.state, '', '#' + c.id);
    // Keep the tracklist in step, so closing returns to the right liner notes
    if (state.id !== c.id) { if (state.playing) follow(c.id); else select(c.id); }   // the music follows the case
}

export function open(id, from = null) {
    const c = cases.find(x => x.id === String(id).toLowerCase());
    if (!c) return;
    const g = gate(), first = !g.open;
    if (first) {
        opener = from || document.activeElement;
        if (location.hash.toLowerCase() !== '#' + c.id) { history.pushState({ gate: true }, '', '#' + c.id); pushed = true; }
        else pushed = false;                  // arrived on #a1 itself: closing just clears the hash
        g.showModal();
        isOpen = true;
        document.body.classList.add('locked', 'gate-open');
        cue.slide();
        music.duck(true);                     // the music sits back while you read
        hold(true);                           // and stays on this track instead of running to the end of the side
    }
    show(c, first);
    if (!state.playing) chord(track(c.id).chord, track(c.id).side);
    $('#gate-close').focus();
}

// Closing by button or Back tidies up straight away; Esc (the dialog's own close) via its event
export function close() { if (gate()?.open) gate().close(); onClose(); }

const visible = n => n && n.isConnected && n.getClientRects().length > 0;

function onClose() {
    if (!isOpen) return;                      // runs once per opening
    isOpen = false;
    document.body.classList.remove('locked', 'gate-open');
    music.duck(false);
    hold(false);
    // Leaving for a place on the page ("Try the model live ↓"): focus and scroll there, once
    // stepping Back over the case's history entry has restored the page
    const dest = goTo; goTo = null;
    const arrive = () => setTimeout(() => dest.scrollIntoView({ behavior: motionOff() ? 'auto' : 'smooth', block: 'start' }), 0);
    if (pushed) {                             // leave the entry we added
        pushed = false;
        if (dest) { addEventListener('popstate', arrive, { once: true }); setTimeout(arrive, 300); }   // in case popstate is late
        history.back();
    }
    else {
        if (/^#[ab]\d$/i.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
        if (dest) arrive();
    }
    if (dest) {
        dest.setAttribute('tabindex', '-1');
        dest.focus({ preventScroll: true });
        current = null; opener = null;
        return;
    }
    // Focus goes back where it came from, or the nearest visible place for this case
    const t = track(current?.id);
    const back = [opener, t?.notes?.querySelector('[data-open]'), t?.link].find(visible);
    if (back) back.focus();
    else { const h = $('#tracks h2'); h?.setAttribute('tabindex', '-1'); h?.focus(); }
    current = null; opener = null;
}

function progress() {
    queued = false;
    if (!current) return;
    const s = scroller, max = s.scrollHeight - s.clientHeight;
    progBar.style.transform = `scaleX(${max > 0 ? s.scrollTop / max : 1})`;
    // The chapter being read: the last one whose heading has passed the chapter bar
    const { links, secs, bar } = current;
    const edge = bar.getBoundingClientRect().bottom + 24;
    let on = links[0];
    secs.forEach((sec, i) => { if (sec && sec.getBoundingClientRect().top <= edge) on = links[i]; });
    if (max > 0 && s.scrollTop >= max - 2) on = links[links.length - 1];
    if (on === onLink) return;
    onLink = on;
    links.forEach(a => {
        a.classList.toggle('on', a === on);
        if (a === on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    if (on) keepInView(on);
}

/** Scroll the chapter bar sideways so the current chapter stays visible */
function keepInView(a) {
    const ol = a.closest('ol'), r = a.getBoundingClientRect(), box = ol.getBoundingClientRect();
    if (r.left < box.left) ol.scrollLeft -= box.left - r.left + 16;
    else if (r.right > box.right) ol.scrollLeft += r.right - box.right + 16;
}

function fromHash() {
    const h = location.hash.slice(1).toLowerCase();
    if (/^[ab]\d$/.test(h) && cases.some(c => c.id === h)) open(h);
    else if (gate()?.open) {
        // Back from #a1, or a link inside a case to the page (Try the model live ↓): close, then go there
        pushed = false; close();
        const target = h && document.getElementById(h);
        if (target) requestAnimationFrame(() => target.scrollIntoView({ behavior: motionOff() ? 'auto' : 'smooth', block: 'start' }));
    }
}
