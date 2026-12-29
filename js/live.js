/**
 * js/live.js — live fingerspelling on the visitor's camera, entirely in the page.
 * Loaded by js/bonus.js on the first "Drop the needle".
 *
 * Same pipeline as ASL Guide: MediaPipe HandLandmarker (pinned version) → world landmarks
 * (21 × xyz = 63 values) → StandardScaler → 63→256→128→36 MLP in plain JS (no TF.js).
 * The weights are in js/asl_model.js (packed by dev/import_asl_model.py). Nothing is uploaded.
 */
import { $ } from './utils.js';
import { FREQ } from './sound.js';
// Where a recognised letter goes: set by js/bonus.js (no import back, so the build can hash both)
let pushLetter = () => {};
export const onLetter = fn => { pushLetter = fn; };

const MP_VER = '0.10.32';
const MP_BUNDLE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/vision_bundle.mjs`;
const MP_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/wasm`;
const MP_MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const MODEL_SRC = './js/asl_model.js';
const STABLE = 8, MIN_CONF = 0.6;            // frames a letter must hold, and how sure, to be added
const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];

let model = null, landmarker = null, stream = null, live = false, raf = 0, lastT = -1, run = 0;
let stableKey = null, stableN = 0, committed = null;
let ui = null, scratch = null, shown = {};

export const isLive = () => live;
export function toggle() { return live ? stop() : start(); }

function decode(p) {
    const bin = atob(p.b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const f = new Float32Array(bytes.buffer);
    let off = 0;
    const take = n => { const s = f.subarray(off, off + n); off += n; return s; };
    const [d0, d1, d2, d3] = p.shapes;
    return { d: [d0, d1, d2, d3], labels: p.labels, mean: take(d0), scale: take(d0), w1: take(d1 * d0), b1: take(d1), w2: take(d2 * d1), b2: take(d2), w3: take(d3 * d2), b3: take(d3) };
}
function dense(x, W, b, inF, outF, relu, y) {
    for (let j = 0; j < outF; j++) {
        let s = b[j];
        const r = j * inF;
        for (let i = 0; i < inF; i++) s += x[i] * W[r + i];
        y[j] = relu && s < 0 ? 0 : s;
    }
    return y;
}
function classify(world) {
    const { d: [d0, d1, d2, d3], mean, scale, w1, b1, w2, b2, w3, b3, labels } = model;
    scratch = scratch || { x: new Float32Array(d0), h1: new Float32Array(d1), h2: new Float32Array(d2), z: new Float32Array(d3) };
    const { x, h1, h2, z } = scratch;
    for (let i = 0; i < world.length; i++) {
        const p = world[i], q = i * 3;
        x[q] = scale[q] ? (p.x - mean[q]) / scale[q] : 0;
        x[q + 1] = scale[q + 1] ? (p.y - mean[q + 1]) / scale[q + 1] : 0;
        x[q + 2] = scale[q + 2] ? (p.z - mean[q + 2]) / scale[q + 2] : 0;
    }
    dense(x, w1, b1, d0, d1, true, h1); dense(h1, w2, b2, d1, d2, true, h2); dense(h2, w3, b3, d2, d3, false, z);
    let m = -Infinity, s = 0;
    for (let i = 0; i < d3; i++) if (z[i] > m) m = z[i];
    const best = [];
    for (let i = 0; i < d3; i++) {
        const e = Math.exp(z[i] - m); s += e;
        best.push({ key: labels[i], conf: e });
    }
    best.sort((a, b) => b.conf - a.conf);
    return best.slice(0, 3).map(b => ({ key: b.key, conf: b.conf / s }));
}

const loadScript = src => new Promise((ok, no) => {
    if (window.ASL_MODEL_PACKED) return ok();
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => no(new Error('model script'));
    document.head.append(s);
});
async function ensureLandmarker() {
    if (landmarker) return;
    const { FilesetResolver, HandLandmarker } = await import(MP_BUNDLE);
    const vision = await FilesetResolver.forVisionTasks(MP_WASM);
    const make = delegate => HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MP_MODEL, delegate }, runningMode: 'VIDEO', numHands: 1,
        minHandDetectionConfidence: 0.7, minHandPresenceConfidence: 0.7, minTrackingConfidence: 0.5,
    });
    try { landmarker = await make('GPU'); } catch (_) { landmarker = await make('CPU'); }
}

// Elements looked up once; text written only when it changes (live regions re-announce on every write)
function els() {
    if (!ui) ui = { status: $('#status'), letter: $('#letter'), conf: $('#conf'), confTxt: $('#confTxt'), hold: $('#hold'), holdTxt: $('#holdTxt'), top3: $('#top3'), video: $('#video'), canvas: $('#overlay') };
    return ui;
}
function put(key, node, text) { if (shown[key] !== text) { shown[key] = text; node.textContent = text; } }
const status = t => put('status', els().status, t);
let rows = null;
function top3(p) {
    const box = els().top3;
    if (!rows) {
        box.innerHTML = [0, 1, 2].map(i => `<span></span><i class="${i ? '' : 'first'}"></i><span></span>`).join('');
        const c = [...box.children];
        rows = [0, 1, 2].map(i => ({ k: c[i * 3], bar: c[i * 3 + 1], pct: c[i * 3 + 2] }));
    }
    p.forEach((x, i) => {
        rows[i].k.textContent = x.key;
        rows[i].bar.style.width = Math.max(2, x.conf * 100) + '%';
        rows[i].pct.textContent = (x.conf * 100).toFixed(0) + '%';
    });
}
function commit(k) {
    pushLetter(k);
    const L = els().letter;
    L.classList.remove('hit'); void L.offsetWidth; L.classList.add('hit');
    setTimeout(() => L.classList.remove('hit'), 160);
}
function draw(lms) {
    const c = els().canvas, g = c.getContext('2d'), dpr = devicePixelRatio || 1;
    const w = c.clientWidth, h = c.clientHeight, cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }   // only when the size changes
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    if (!lms) return;
    const v = els().video, vw = v.videoWidth || 640, vh = v.videoHeight || 480;
    const sc = Math.max(w / vw, h / vh), ox = (w - vw * sc) / 2, oy = (h - vh * sc) / 2;   // object-fit: cover
    const X = i => ox + lms[i].x * vw * sc, Y = i => oy + lms[i].y * vh * sc;
    g.strokeStyle = '#E9B23C'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath();
    for (const [a, b] of BONES) { g.moveTo(X(a), Y(a)); g.lineTo(X(b), Y(b)); }
    g.stroke();
    g.fillStyle = '#EFE7D6';
    g.beginPath();
    for (let i = 0; i < lms.length; i++) { g.moveTo(X(i) + 4, Y(i)); g.arc(X(i), Y(i), 4, 0, 7); }
    g.fill();
}
/** The hold meter: how long the current letter has been steady (full = it's added) */
function hold(f, text) {
    const u = els();
    u.hold.style.transform = `scaleX(${f})`;
    put('hold', u.holdTxt, text);
}
function loop() {
    if (!live) return;
    const u = els(), v = u.video;
    if (v.readyState >= 2 && v.currentTime !== lastT) {
        lastT = v.currentTime;
        const r = landmarker.detectForVideo(v, performance.now());
        if (r.worldLandmarks?.length) {
            draw(r.landmarks[0]);
            const p = classify(r.worldLandmarks[0]), top = p[0];
            put('letter', u.letter, top.key);
            u.conf.style.width = (top.conf * 100).toFixed(0) + '%';
            u.confTxt.textContent = (top.conf * 100).toFixed(1) + '%' + (FREQ[top.key] ? ` · note ${top.key}4` : '');
            top3(p);
            // A letter counts steady frames only while the model is sure enough, so it can
            // still be added when confidence climbs late; the same letter twice needs a break
            if (top.conf < MIN_CONF) { stableKey = top.key; stableN = 0; }
            else if (top.key === stableKey) stableN++;
            else { stableKey = top.key; stableN = 1; }
            if (stableN >= STABLE && top.key !== committed) { committed = top.key; commit(top.key); }
            if (top.key === committed) hold(1, `${top.key} added · for a double letter, lower your hand, then sign it again`);
            else hold(Math.min(1, stableN / STABLE), top.conf < MIN_CONF ? 'Not sure yet · hold the sign clearly' : `Hold ${top.key} steady…`);
            status('Live · your camera, classified in this page. Nothing is uploaded.');
        } else {
            draw(null); committed = null; stableKey = null; stableN = 0;
            hold(0, 'Waiting for a hand');
            status('No hand in view. Hold one hand up, palm to the camera.');
        }
    }
    raf = requestAnimationFrame(loop);
}

async function start() {
    const btn = $('#cam'), me = ++run;
    // Switched tabs while loading: don't start the camera in the background
    const cancelled = () => me !== run || document.hidden;
    btn.disabled = true; btn.textContent = 'Loading model…';
    status('Loading hand tracking and the classifier…');
    try {
        await Promise.all([loadScript(MODEL_SRC), ensureLandmarker()]);
        model = model || decode(window.ASL_MODEL_PACKED);
        if (cancelled()) throw new DOMException('Tab hidden while loading', 'AbortError');
        status('Waiting for camera permission…');
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' } });
        if (cancelled()) throw new DOMException('Tab hidden while starting', 'AbortError');
        const v = $('#video');
        v.srcObject = stream;
        await v.play();
        if (cancelled()) throw new DOMException('Tab hidden while starting', 'AbortError');
        live = true; lastT = -1; stableKey = null; stableN = 0; committed = null;
        hold(0, 'Waiting for a hand');
        $('#stage').classList.add('live'); $('#deck').classList.add('live');
        btn.textContent = 'Lift the needle · stop camera';
        loop();
    } catch (err) {
        // Never leave the camera on after a failed start
        stream?.getTracks().forEach(t => t.stop()); stream = null;
        $('#video').srcObject = null;
        if (err.name !== 'AbortError') console.error('[live]', err);
        const msg = { NotAllowedError: 'Camera permission denied.', NotFoundError: 'No camera found.', NotReadableError: 'Camera is in use by another app.', AbortError: 'Paused while the tab was hidden. Start again when you’re back.' }[err.name]
            || 'Couldn’t start. Check your connection and try again.';
        status(msg);
        btn.textContent = 'Drop the needle · start camera';
    } finally { btn.disabled = false; }
}
function stop() {
    live = false; cancelAnimationFrame(raf);
    stream?.getTracks().forEach(t => t.stop()); stream = null;
    $('#video').srcObject = null;
    $('#stage').classList.remove('live'); $('#deck').classList.remove('live');
    draw(null);
    $('#cam').textContent = 'Drop the needle · start camera';
    status('Camera off.');
}
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    if (live) stop();
    else run++;                              // still loading: cancel that start
});
top3([{ key: '–', conf: 0 }, { key: '–', conf: 0 }, { key: '–', conf: 0 }]);
