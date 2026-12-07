/**
 * js/webcam.js — Live webcam ASL classifier.
 *
 * The same recognition as the ASL Guide app: MediaPipe Tasks HandLandmarker
 * (@mediapipe/tasks-vision, same version and settings as the app) and ASL Guide's
 * fingerspelling classifier (63 → 256 → 128 → 36, A–Z and 0–9; 84% on people it
 * never saw). Both load from CDN / js/asl_model.js only when "Try live" is clicked.
 * js/asl_model.js is packed from the app's TF.js model by dev/import_asl_model.py;
 * the three dense layers run here on Float32Arrays, so no TensorFlow.js.
 * Input: worldLandmarks (21 × {x,y,z} in metres) → StandardScaler → MLP.
 *
 * Draws live landmarks on the existing #asl-svg via drawHandPose(), updates
 * the shared prediction panel, and feeds committed signs into an in-card
 * fingerspell buffer (Space / Delete / Clear are buttons: the model has no
 * gesture for them).
 *
 * Public API:
 *   initWebcam()   — wires #webcam-toggle button
 *   toggleWebcam() — starts or stops the webcam (used by lazy loader in main.js)
 */

import { pauseASL, resumeASL, drawHandPose, hideHandPose } from './asl.js';
import { updateLetterDisplay, renderTop3, clearEl } from './utils.js';

// Pinned to the ASL Guide app's versions, so landmarks match what the model was tested on
const MP_TASKS_VERSION  = '0.10.32';
const MP_TASKS_BUNDLE   = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_TASKS_VERSION}/vision_bundle.mjs`;
const MP_TASKS_WASM     = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_TASKS_VERSION}/wasm`;
const MP_HAND_MODEL     = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const MODEL_SRC         = './js/asl_model.js';
const SCRIPT_TIMEOUT_MS = 15000;

const CAM_WIDTH         = 640;
const CAM_HEIGHT        = 480;
const SVG_W             = 100;    // #asl-svg viewBox width
const SVG_H             = 125;    // #asl-svg viewBox height
const STABLE_FRAMES     = 8;      // consecutive frames before a letter commits
const ANNOUNCE_MIN_CONF = 0.6;
const MAX_BUFFER_LEN    = 48;

// Easter egg: fingerspell H then I to the live camera → a "next stop" message.
const SECRET            = ['H', 'I'];
const SECRET_WINDOW_MS  = 6000;

const BTN_STATE_LOADING = 'loading';
const BTN_STATE_ACTIVE  = 'active';
const BTN_STATE_IDLE    = 'idle';

const CLS_BTN_ACTIVE    = 'v2-webcam-btn--active';
const CLS_VIDEO_ACTIVE  = 'v2-webcam-video--active';

// Decoded Float32Array model views + reusable inference buffers (sized from the model)
let _model = null;
let _scaled, _h1, _h2, _logits, _probs;
const _top3   = [
    { key: '', conf: 0 },
    { key: '', conf: 0 },
    { key: '', conf: 0 },
];

function _decodePackedModel(packed) {
    const bin = atob(packed.b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const f = new Float32Array(bytes.buffer);
    let off = 0;
    const take = n => { const s = f.subarray(off, off + n); off += n; return s; };
    const [d0, d1, d2, d3] = packed.shapes;
    if (!Array.isArray(packed.labels) || packed.labels.length !== d3) throw new Error('ASL model labels missing');
    _scaled = new Float32Array(d0);
    _h1     = new Float32Array(d1);
    _h2     = new Float32Array(d2);
    _logits = new Float32Array(d3);
    _probs  = new Float32Array(d3);
    return {
        dims:   [d0, d1, d2, d3],
        labels: packed.labels,
        mean:  take(d0),
        scale: take(d0),
        w1:    take(d1 * d0),
        b1:    take(d1),
        w2:    take(d2 * d1),
        b2:    take(d2),
        w3:    take(d3 * d2),
        b3:    take(d3),
    };
}

/** Row-major [out][in] Float32 matrix-vector multiply + bias (+ optional ReLU). */
function _dense(input, W, bias, out, inF, outF, relu) {
    for (let j = 0; j < outF; j++) {
        let s = bias[j];
        const row = j * inF;
        for (let i = 0; i < inF; i++) s += input[i] * W[row + i];
        out[j] = relu && s < 0 ? 0 : s;
    }
}

/**
 * Run the MLP on multiHandWorldLandmarks (21 × {x,y,z}).
 * Returns reused top-3 [{key, conf}] array sorted by confidence.
 */
function _classify(worldLandmarks) {
    if (!_model) return null;

    const { mean, scale, w1, b1, w2, b2, w3, b3, dims: [d0, d1, d2, d3], labels } = _model;
    for (let i = 0; i < 21; i++) {
        const lm = worldLandmarks[i];
        const k = i * 3;
        _scaled[k]     = scale[k]     !== 0 ? (lm.x - mean[k])     / scale[k]     : 0;
        _scaled[k + 1] = scale[k + 1] !== 0 ? (lm.y - mean[k + 1]) / scale[k + 1] : 0;
        _scaled[k + 2] = scale[k + 2] !== 0 ? (lm.z - mean[k + 2]) / scale[k + 2] : 0;
    }

    _dense(_scaled, w1, b1, _h1,     d0, d1, true);
    _dense(_h1,     w2, b2, _h2,     d1, d2, true);
    _dense(_h2,     w3, b3, _logits, d2, d3, false);

    // Softmax
    let maxLogit = -Infinity;
    for (let i = 0; i < d3; i++) if (_logits[i] > maxLogit) maxLogit = _logits[i];
    let sum = 0;
    for (let i = 0; i < d3; i++) {
        const e = Math.exp(_logits[i] - maxLogit);
        _probs[i] = e;
        sum += e;
    }
    const invSum = 1 / sum;

    // Allocation-free top-3 selection
    let i0 = -1, i1 = -1, i2 = -1;
    let p0 = -1, p1 = -1, p2 = -1;
    for (let i = 0; i < d3; i++) {
        const p = _probs[i] * invSum;
        if (p > p0) {
            p2 = p1; i2 = i1;
            p1 = p0; i1 = i0;
            p0 = p;  i0 = i;
        } else if (p > p1) {
            p2 = p1; i2 = i1;
            p1 = p;  i1 = i;
        } else if (p > p2) {
            p2 = p;  i2 = i;
        }
    }

    _top3[0].key = labels[i0]; _top3[0].conf = p0;
    _top3[1].key = labels[i1]; _top3[1].conf = p1;
    _top3[2].key = labels[i2]; _top3[2].conf = p2;
    return _top3;
}

let _active      = false;
let _loading     = false;
let _session     = 0;        // bumped on every start/stop; stale async work checks it
let _btn         = null;
let _landmarker  = null;
let _stream      = null;
let _video       = null;
let _rafId       = null;
let _vfcId       = null;
let _resizeObs   = null;
let _interObs    = null;
let _onscreen    = true;
let _lastVidTime = -1;

// Cached DOM references (populated once on start)
let _els = null;
let _cw  = 0;
let _ch  = 0;
const _poseBuf = Array.from({ length: 21 }, () => [0, 0]);

let _prevLetter  = null;
let _handVisible = false;
let _stableKey   = null;
let _stableCount = 0;
let _announced   = null;
let _bufferText  = '';

function _cacheEls() {
    if (_els) return _els;
    _els = {
        letterEl:   document.getElementById('asl-pred-letter'),
        confValEl:  document.getElementById('asl-conf-val'),
        confFillEl: document.getElementById('asl-conf-fill'),
        signingEl:  document.getElementById('asl-signing-label'),
        top3El:     document.getElementById('asl-top3'),
        announceEl: document.getElementById('asl-announce'),
        engineEl:   document.getElementById('asl-meta-engine'),
        latencyEl:  document.getElementById('asl-meta-latency'),
        hintEl:     document.getElementById('webcam-hint'),
        captionEl:  document.querySelector('.v2-asl-caption'),
        bufferBar:  document.getElementById('webcam-buffer-bar'),
        bufferOut:  document.getElementById('webcam-buffer-text'),
        bufferClr:  document.getElementById('webcam-buffer-clear'),
        bufferSpc:  document.getElementById('webcam-buffer-space'),
        bufferDel:  document.getElementById('webcam-buffer-del'),
    };
    _els.bufferClr?.addEventListener('click', () => {
        _bufferText = '';
        _announced = null;
        _renderBuffer();
    });
    // Space and Delete are buttons: the classifier has no gesture for them
    _els.bufferSpc?.addEventListener('click', () => {
        if (_bufferText && !_bufferText.endsWith(' ') && _bufferText.length < MAX_BUFFER_LEN) _bufferText += ' ';
        _announced = null;   // the same letter can follow a space
        _renderBuffer();
    });
    _els.bufferDel?.addEventListener('click', () => {
        _bufferText = _bufferText.slice(0, -1);
        _announced = null;
        _renderBuffer();
    });
    return _els;
}

function _renderBuffer() {
    const { bufferOut, bufferClr, bufferSpc, bufferDel } = _cacheEls();
    if (!bufferOut) return;
    const has = Boolean(_bufferText);
    bufferOut.textContent = has ? _bufferText : 'Hold a sign to spell · try A, B, C, L, V, or H-I';
    bufferOut.classList.toggle('is-empty', !has);
    [bufferSpc, bufferDel, bufferClr].forEach(b => { if (b) b.hidden = !has; });
}

/**
 * Project normalised MediaPipe landmarks (relative to the raw video frame) into
 * #asl-svg user space, reusing _poseBuf with zero per-frame allocations.
 */
function _projectLandmarks(lms) {
    const vw = _video.videoWidth  || CAM_WIDTH;
    const vh = _video.videoHeight || CAM_HEIGHT;
    const cw = _cw;
    const ch = _ch;

    if (!cw || !ch) {
        for (let i = 0; i < 21; i++) {
            _poseBuf[i][0] = (1 - lms[i].x) * SVG_W;
            _poseBuf[i][1] = lms[i].y * SVG_H;
        }
        return _poseBuf;
    }

    const cover = Math.max(cw / vw, ch / vh);
    const dw = vw * cover, dh = vh * cover;
    const ox = (cw - dw) / 2, oy = (ch - dh) / 2;

    const meet = Math.min(cw / SVG_W, ch / SVG_H);
    const invMeet = 1 / meet;
    const sx = (cw - SVG_W * meet) / 2, sy = (ch - SVG_H * meet) / 2;

    for (let i = 0; i < 21; i++) {
        const px = cw - (ox + lms[i].x * dw);   // mirrored, matching scaleX(-1) on video
        const py = oy + lms[i].y * dh;
        _poseBuf[i][0] = (px - sx) * invMeet;
        _poseBuf[i][1] = (py - sy) * invMeet;
    }
    return _poseBuf;
}

function _onResults(results) {
    if (!_active) return;
    if (!results?.landmarks?.length) {
        if (_handVisible) _showNoHand();
        return;
    }
    _handVisible = true;

    const lms      = results.landmarks[0];
    const worldLms = results.worldLandmarks?.[0];

    drawHandPose(_projectLandmarks(lms));

    if (worldLms && _model) {
        const preds = _classify(worldLms);
        if (preds) _updatePanel(preds);
    }
}

function _showNoHand() {
    _handVisible = false;
    _stableKey = null; _stableCount = 0; _announced = null;
    hideHandPose();
    const { letterEl, confValEl, confFillEl, signingEl, top3El } = _cacheEls();
    _prevLetter = updateLetterDisplay(letterEl, '—', _prevLetter);
    if (confValEl)  confValEl.textContent  = '—';
    if (confFillEl) confFillEl.style.width = '0%';
    if (signingEl)  signingEl.textContent  = 'NO HAND DETECTED · LIVE CAM';
    if (top3El)     clearEl(top3El);
}

function _commitSign(key) {
    if (_bufferText.length < MAX_BUFFER_LEN) _bufferText += key;
    _renderBuffer();
}

function _announce(key, conf) {
    // Announce and commit only letters that hold steady
    if (key === _stableKey) _stableCount++;
    else { _stableKey = key; _stableCount = 1; }
    if (_stableCount < STABLE_FRAMES || conf < ANNOUNCE_MIN_CONF || key === _announced) return;
    _announced = key;
    const { announceEl } = _cacheEls();
    if (announceEl) announceEl.textContent = `Detected ${key}`;
    _commitSign(key);
    _checkSecret(key);
    window.dispatchEvent(new CustomEvent('asl:sign', { detail: { key, source: 'live' } }));   // js/music.js
}

// Letters that held steady (the same ones announced), newest last
let _committed = [];
let _secretShown = false;

function _checkSecret(key) {
    const now = performance.now();
    _committed = [..._committed, { key, at: now }].filter(c => now - c.at < SECRET_WINDOW_MS).slice(-SECRET.length);
    if (_secretShown || _committed.map(c => c.key).join('') !== SECRET.join('')) return;
    _secretShown = true;
    _showSecret();
}

function _showSecret() {
    const wrap = document.querySelector('.v2-asl-canvas-wrap');
    if (!wrap || wrap.querySelector('.v2-secret')) return;
    const card = document.createElement('div');
    card.className = 'v2-secret v2-sign';
    card.setAttribute('role', 'status');
    const title = document.createElement('p');
    title.className = 'v2-secret-title';
    title.textContent = 'Next stop: a conversation.';
    const mail = document.createElement('a');
    mail.href = 'mailto:schandra.nyc@gmail.com';
    mail.textContent = 'schandra.nyc@gmail.com';
    const note = document.createElement('p');
    note.className = 'v2-secret-note';
    note.textContent = 'You just signed H-I to a model running in your browser.';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'v2-secret-close';
    close.setAttribute('aria-label', 'Close message');
    close.textContent = '×';
    close.addEventListener('click', () => { card.remove(); wrap.classList.remove('has-secret'); });
    card.append(close, title, mail, note);
    wrap.appendChild(card);
    wrap.classList.add('has-secret');
}

function _updatePanel(preds) {
    const top = preds[0];
    const { letterEl, confValEl, confFillEl, signingEl, top3El } = _cacheEls();

    _prevLetter = updateLetterDisplay(letterEl, top.key, _prevLetter);
    if (confValEl)  confValEl.textContent  = `${(top.conf * 100).toFixed(1)}%`;
    if (confFillEl) confFillEl.style.width = `${top.conf * 100}%`;
    if (signingEl)  signingEl.textContent  = `SIGNING: ${top.key} · LIVE CAM`;
    renderTop3(top3El, preds);
    _announce(top.key, top.conf);
}

function _setMeta(engine, latency) {
    const { engineEl, latencyEl } = _cacheEls();
    if (engineEl)  engineEl.textContent  = engine;
    if (latencyEl) latencyEl.textContent = `latency: ${latency}`;
}

const CAPTION_LIVE = 'Live: your camera, classified in your browser. Nothing is uploaded.';
let _captionDemo = null;   // the demo caption's own nodes (one <span> per sentence), kept to restore
function _setCaption(live) {
    const { captionEl } = _cacheEls();
    if (!captionEl) return;
    if (_captionDemo === null) _captionDemo = [...captionEl.childNodes].map(n => n.cloneNode(true));
    if (live) {
        const line = document.createElement('span');
        line.textContent = CAPTION_LIVE;
        captionEl.replaceChildren(line);
    } else {
        captionEl.replaceChildren(..._captionDemo.map(n => n.cloneNode(true)));
    }
}

function _setHint(text) {
    const { hintEl } = _cacheEls();
    if (hintEl) hintEl.textContent = text;
}

let _lastLatencyAt = 0;
let _warmedUp      = false;

function _cancelFrameLoop() {
    if (_rafId !== null) { cancelAnimationFrame(_rafId); _rafId = null; }
    if (_vfcId !== null && _video?.cancelVideoFrameCallback) {
        _video.cancelVideoFrameCallback(_vfcId);
        _vfcId = null;
    }
}

function _scheduleNextFrame(session) {
    if (session !== _session || !_active || !_onscreen || document.hidden) return;
    if (_video?.requestVideoFrameCallback) {
        _vfcId = _video.requestVideoFrameCallback(() => {
            _vfcId = null;
            _sendFrame(session);
        });
    } else {
        _rafId = requestAnimationFrame(() => {
            _rafId = null;
            _sendFrame(session);
        });
    }
}

async function _sendFrame(session) {
    if (session !== _session || !_active || !_onscreen || document.hidden) return;
    if (_video.readyState >= 2 && _video.currentTime !== _lastVidTime) {
        _lastVidTime = _video.currentTime;
        const t0 = performance.now();
        try {
            _onResults(_landmarker.detectForVideo(_video, t0));
        } catch (err) {
            if (session !== _session) return;
            console.error('[webcam] Hand tracking failed:', err);
            _stop('Hand tracking stopped. Try again');
            return;
        }
        if (session !== _session) return;
        const now = performance.now();
        if (!_warmedUp) _warmedUp = true;
        else if (now - _lastLatencyAt > 500) {
            _lastLatencyAt = now;
            _setMeta('MediaPipe + MLP · in-browser', `${Math.round(now - t0)}ms`);
        }
    }
    _scheduleNextFrame(session);
}

function _cameraErrorMessage(err) {
    switch (err?.name) {
        case 'NotAllowedError':  return 'Camera permission denied';
        case 'NotFoundError':    return 'No camera found';
        case 'NotReadableError': return 'Camera is in use by another app';
        default:                 return 'Couldn’t start the camera. Try again';
    }
}

function _webglAvailable() {
    try {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
        gl?.getExtension('WEBGL_lose_context')?.loseContext();   // free the probe context
        return Boolean(gl);
    } catch (_) {
        return false;
    }
}

// The same HandLandmarker settings as the ASL Guide app (useHandDetection.ts)
async function _ensureLandmarker() {
    if (_landmarker) return;
    const { FilesetResolver, HandLandmarker } = await import(MP_TASKS_BUNDLE);
    const vision = await FilesetResolver.forVisionTasks(MP_TASKS_WASM);
    const make = delegate => HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MP_HAND_MODEL, delegate },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.7,
        minHandPresenceConfidence: 0.7,
        minTrackingConfidence: 0.5,
    });
    try {
        _landmarker = await make(_webglAvailable() ? 'GPU' : 'CPU');
    } catch (err) {
        console.warn('[webcam] GPU hand tracking unavailable, using CPU:', err);
        _landmarker = await make('CPU');
    }
}

function _attachObservers(session) {
    if (!_video) return;
    _cw = _video.clientWidth;
    _ch = _video.clientHeight;
    if (typeof ResizeObserver !== 'undefined') {
        _resizeObs = new ResizeObserver(entries => {
            const rect = entries[0]?.contentRect;
            if (rect) { _cw = rect.width; _ch = rect.height; }
        });
        _resizeObs.observe(_video);
    }
    _interObs = new IntersectionObserver(entries => {
        _onscreen = entries[0].isIntersecting;
        if (_onscreen) _scheduleNextFrame(session);
        else _cancelFrameLoop();
    });
    _interObs.observe(_video);
}

function _detachObservers() {
    _resizeObs?.disconnect(); _resizeObs = null;
    _interObs?.disconnect();  _interObs  = null;
}

document.addEventListener('visibilitychange', () => {
    if (!_active) return;
    if (document.hidden) _cancelFrameLoop();
    else _scheduleNextFrame(_session);
});

async function _start() {
    if (_loading) return;
    _loading = true;
    const session = ++_session;
    _setBtnState(_btn, BTN_STATE_LOADING);
    _setHint('Loading model…');
    let stream = null;
    let userMessage = 'Couldn’t start the camera. Try again';

    try {
        userMessage = 'Couldn’t load the classifier. Try again';
        await Promise.all([_loadScript(MODEL_SRC), _ensureLandmarker()]);
        if (!_model) {
            if (!window.ASL_MODEL_PACKED) throw new Error('ASL_MODEL_PACKED missing');
            _model = _decodePackedModel(window.ASL_MODEL_PACKED);
        }
        if (session !== _session) return;

        _setHint('Waiting for camera…');
        try {
            stream = await navigator.mediaDevices.getUserMedia({
                video: { width: CAM_WIDTH, height: CAM_HEIGHT, facingMode: 'user' },
            });
        } catch (err) {
            userMessage = _cameraErrorMessage(err);
            throw err;
        }
        if (session !== _session) { stream.getTracks().forEach(t => t.stop()); return; }

        userMessage = 'Couldn’t start the camera. Try again';
        _video = document.getElementById('webcam-video');
        if (!_video) throw new Error('#webcam-video missing');
        _stream = stream;
        _video.srcObject = stream;
        await _video.play();
        if (session !== _session) return;

        stream.getVideoTracks().forEach(t => t.addEventListener('ended', () => {
            if (session === _session) _stop('Camera disconnected');
        }));

        _video.classList.add(CLS_VIDEO_ACTIVE);
        _active = true;
        _loading = false;
        _handVisible = true;
        _announced = null;
        _onscreen = true;
        _lastVidTime = -1;
        _bufferText = '';

        const { bufferBar } = _cacheEls();
        if (bufferBar) bufferBar.hidden = false;
        _renderBuffer();

        pauseASL();
        _showNoHand();
        _setMeta('MediaPipe + MLP · in-browser', '—');
        _setHint('psst: try signing H-I');
        _setCaption(true);
        _setBtnState(_btn, BTN_STATE_ACTIVE);
        _attachObservers(session);
        _scheduleNextFrame(session);
    } catch (err) {
        if (session !== _session) return;
        console.error('[webcam] Failed to start:', err);
        if (stream && stream !== _stream) stream.getTracks().forEach(t => t.stop());
        _stop(userMessage);
    } finally {
        if (session === _session) _loading = false;
    }
}

function _stop(message) {
    const wasActive = _active;
    _session++;
    _active = false;
    _loading = false;
    _cancelFrameLoop();
    _detachObservers();
    _prevLetter = null;

    if (_stream) {
        _stream.getTracks().forEach(t => t.stop());
        _stream = null;
    }
    if (_video) {
        _video.srcObject = null;
        _video.classList.remove(CLS_VIDEO_ACTIVE);
    }

    if (wasActive) {
        hideHandPose();
        resumeASL();
    }
    _committed = [];
    _bufferText = '';
    const { bufferBar } = _cacheEls();
    if (bufferBar) bufferBar.hidden = true;
    _setCaption(false);
    document.querySelector('.v2-secret')?.remove();
    document.querySelector('.v2-asl-canvas-wrap')?.classList.remove('has-secret');
    _setMeta('procedural demo cycle', '—');
    _setHint(message || 'ASL Guide’s classifier · A–Z, 0–9 · in-browser');
    if (_btn) _setBtnState(_btn, BTN_STATE_IDLE);
}

function _setBtnState(btn, state) {
    if (!btn) return;
    const labelEl = btn.querySelector('.v2-webcam-label');
    const dotEl   = btn.querySelector('.v2-webcam-dot');

    if (state === BTN_STATE_LOADING) {
        btn.setAttribute('aria-label', 'Loading: webcam ASL classifier');
        btn.disabled = true;
        labelEl.textContent = 'Loading…';
        dotEl.style.background = 'var(--v2-text-muted)';
    } else if (state === BTN_STATE_ACTIVE) {
        btn.setAttribute('aria-label', 'Stop camera');
        btn.disabled = false;
        btn.classList.add(CLS_BTN_ACTIVE);
        labelEl.textContent = 'Stop camera';
        dotEl.style.background = 'var(--v2-inference)';
    } else {
        btn.setAttribute('aria-label', 'Try live: webcam ASL classifier');
        btn.disabled = false;
        btn.classList.remove(CLS_BTN_ACTIVE);
        labelEl.textContent = 'Try live';
        dotEl.style.background = 'var(--v2-data)';
    }
}

// One promise per src with timeout. Failed loads drop their <script> and cache entry.
const _scriptLoads = new Map();

function _loadScript(src) {
    if (_scriptLoads.has(src)) return _scriptLoads.get(src);
    const p = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        if (/^https?:/.test(src)) s.crossOrigin = 'anonymous';
        const timer = setTimeout(() => {
            s.remove();
            _scriptLoads.delete(src);
            reject(new Error(`Timed out loading ${src}`));
        }, SCRIPT_TIMEOUT_MS);
        s.onload = () => { clearTimeout(timer); resolve(); };
        s.onerror = () => {
            clearTimeout(timer);
            s.remove();
            _scriptLoads.delete(src);
            reject(new Error(`Could not load ${src}`));
        };
        document.head.appendChild(s);
    });
    _scriptLoads.set(src, p);
    return p;
}

export function toggleWebcam() {
    _btn = _btn || document.getElementById('webcam-toggle');
    if (!_btn) return;
    if (_active) _stop();
    else         _start();
}

export function initWebcam() {
    _btn = document.getElementById('webcam-toggle');
    if (_btn) {
        if (!navigator.mediaDevices?.getUserMedia) {
            _btn.closest('.v2-webcam-cta')?.remove();
        } else {
            _btn.addEventListener('click', toggleWebcam);
        }
    }
}
