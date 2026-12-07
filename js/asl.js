/**
 * asl.js — SVG-based ASL fingerspell animation (A–Z + 0–9, random cycle).
 *
 * Ported from the design prototype (option2-v2.jsx).
 * Uses a procedural 21-landmark hand skeleton; no webcam or MediaPipe required.
 * DOM updates use textContent / setAttribute — no innerHTML anywhere.
 */

import { renderTop3, updateLetterDisplay, prefersReducedMotion } from './utils.js';

// ── Hand geometry constants ──────────────────────────────────
const WRIST = [50, 112];
const MCP = {
    thumb:  [36, 104],
    index:  [40, 96],
    middle: [48, 95],
    ring:   [56, 96],
    pinky:  [64, 98],
};

function chain(base, dir, lens) {
    const pts = [base];
    let [x, y] = base;
    for (const l of lens) { x += dir[0] * l; y += dir[1] * l; pts.push([x, y]); }
    return pts;
}

function finger(base, state) {
    switch (state) {
        case 'ext':  return chain(base, [0,-1],      [10,8,7]);
        case 'extL': return chain(base, [-0.15,-1],  [10,8,7]);
        case 'extR': return chain(base, [0.15,-1],   [10,8,7]);
        case 'side': return chain(base, [-1,0],      [10,8,7]);
        case 'bent': {
            const j1   = chain(base, [0,-1], [8]);
            const rest = chain(j1[1], [0.6, 0.3], [6,5]);
            return [base, j1[1], rest[1], rest[2]];
        }
        default: // curl
            return [base,[base[0],base[1]-5],[base[0]+2,base[1]-2],[base[0]+3,base[1]+2]];
    }
}

function thumb(state) {
    const b = MCP.thumb;
    switch (state) {
        case 'up':     return chain(b, [-0.2,-1], [7,6,5]);
        case 'side':   return chain(b, [-1,-0.1], [7,6,5]);
        case 'side2':  return chain(b, [-1, 0.1], [7,6,5]);
        case 'across': return [b,[b[0]+4,b[1]-2],[b[0]+10,b[1]-3],[b[0]+16,b[1]-3]];
        case 'tuck':   return [b,[b[0]+3,b[1]-3],[b[0]+8, b[1]-4],[b[0]+12,b[1]-2]];
        default: // curl
            return [b,[b[0]+2,b[1]-3],[b[0]+5,b[1]-2],[b[0]+7,b[1]+1]];
    }
}

function buildPose(t, idx, mid, rng, pnk) {
    const th = thumb(t);
    const i  = finger(MCP.index,  idx);
    const m  = finger(MCP.middle, mid);
    const r  = finger(MCP.ring,   rng);
    const p  = finger(MCP.pinky,  pnk);
    return [
        WRIST,
        th[0],th[1],th[2],th[3],
        i[0], i[1], i[2], i[3],
        m[0], m[1], m[2], m[3],
        r[0], r[1], r[2], r[3],
        p[0], p[1], p[2], p[3],
    ];
}

// ── Sign dictionary (A-Z + 0-9) ─────────────────────────────
/**
 * @typedef {[string, string, string, string, string]} FingerSpec
 * Each entry is [thumbState, indexState, middleState, ringState, pinkyState].
 * Thumb states: 'up' | 'side' | 'side2' | 'across' | 'tuck' | 'curl'
 * Finger states: 'ext' | 'extL' | 'extR' | 'side' | 'bent' | 'curl'
 */
/** @type {Object<string, FingerSpec>} */
const SPEC = {
    A:['up','curl','curl','curl','curl'],   B:['across','ext','ext','ext','ext'],
    C:['side','bent','bent','bent','bent'], D:['tuck','ext','curl','curl','curl'],
    E:['tuck','curl','curl','curl','curl'], F:['tuck','curl','ext','ext','ext'],
    G:['side','side','curl','curl','curl'], H:['tuck','ext','ext','curl','curl'],
    I:['curl','curl','curl','curl','ext'],  J:['curl','curl','curl','curl','ext'],
    K:['up','ext','extR','curl','curl'],    L:['side','ext','curl','curl','curl'],
    M:['tuck','curl','curl','curl','curl'], N:['tuck','curl','curl','curl','curl'],
    O:['curl','bent','bent','bent','bent'], P:['side','ext','extR','curl','curl'],
    Q:['side2','side','curl','curl','curl'],R:['tuck','extL','extR','curl','curl'],
    S:['across','curl','curl','curl','curl'],T:['tuck','curl','curl','curl','curl'],
    U:['tuck','ext','ext','curl','curl'],   V:['tuck','extL','extR','curl','curl'],
    W:['tuck','ext','ext','ext','curl'],    X:['curl','bent','curl','curl','curl'],
    Y:['side','curl','curl','curl','ext'],  Z:['curl','ext','curl','curl','curl'],
    '0':['curl','bent','bent','bent','bent'],'1':['curl','ext','curl','curl','curl'],
    '2':['curl','extL','extR','curl','curl'],'3':['up','ext','ext','curl','curl'],
    '4':['across','ext','ext','ext','ext'], '5':['side','ext','ext','ext','ext'],
    '6':['tuck','ext','ext','ext','curl'],  '7':['tuck','ext','ext','curl','ext'],
    '8':['tuck','ext','curl','ext','ext'],  '9':['tuck','curl','ext','ext','ext'],
};

const SIGNS = Object.fromEntries(
    Object.entries(SPEC).map(([k, s]) => [k, buildPose(...s)])
);
const KEYS = Object.keys(SIGNS);

const CONNECTIONS = [
    [0,1],[1,2],[2,3],[3,4],
    [0,5],[5,6],[6,7],[7,8],
    [5,9],[9,10],[10,11],[11,12],
    [9,13],[13,14],[14,15],[15,16],
    [13,17],[0,17],[17,18],[18,19],[19,20],
];

const ALTS = {
    A:['S','T'],B:['4','5'],C:['O','G'],D:['1','Z'],E:['S','O'],F:['9','R'],
    G:['Q','L'],H:['U','V'],I:['J','Y'],J:['I','Y'],K:['V','P'],L:['G','1'],
    M:['N','T'],N:['M','T'],O:['C','0'],P:['K','H'],Q:['G','P'],R:['U','V'],
    S:['A','T'],T:['N','M'],U:['V','H'],V:['U','2'],W:['6','3'],X:['D','1'],
    Y:['I','J'],Z:['D','1'],'0':['O','C'],'1':['D','Z'],'2':['V','H'],
    '3':['W','6'],'4':['B','5'],'5':['4','B'],'6':['W','F'],'7':['8','9'],
    '8':['7','9'],'9':['F','8'],
};

// ── Animation helpers ────────────────────────────────────────
const _morphBuf = Array.from({ length: 21 }, () => [0, 0]);
function lerp(a, b, t) {
    for (let i = 0; i < 21; i++) {
        _morphBuf[i][0] = a[i][0] + (b[i][0] - a[i][0]) * t;
        _morphBuf[i][1] = a[i][1] + (b[i][1] - a[i][1]) * t;
    }
    return _morphBuf;
}
const easeIO = t => t < 0.5 ? 2*t*t : 1 - Math.pow(-2*t+2,2)/2;

function pickNext(cur) {
    let k = KEYS[Math.floor(Math.random() * KEYS.length)];
    let guard = 0;
    while (k === cur && ++guard < 8) k = KEYS[Math.floor(Math.random() * KEYS.length)];
    return k;
}

// ── SVG element factory ──────────────────────────────────────
const NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
}

// ── Webcam override — set by initASL(), called by webcam.js ─
let _pauseFn  = null;
let _resumeFn = null;
let _drawFn   = null;
let _hideFn   = null;

/** Pause the random-cycle RAF (call before activating webcam). */
export function pauseASL() { if (_pauseFn) _pauseFn(); }

/** Resume the random-cycle RAF (call after stopping webcam). */
export function resumeASL() { if (_resumeFn) _resumeFn(); }

/**
 * Draw an arbitrary 21-point pose on the hero SVG.
 * Used by webcam.js to render live MediaPipe landmarks.
 * @param {Array<[number,number]>} pose  21 [x,y] pairs in SVG coords
 */
export function drawHandPose(pose) { if (_drawFn) _drawFn(pose); }

/** Hide the hand skeleton (e.g. webcam lost the hand). */
export function hideHandPose() { if (_hideFn) _hideFn(); }

// ── Sequence override (logo Easter egg + type-to-sign) ───────
// Set by spellSequence(); consumed by tick() on next frame.
let _seqQueue   = null;   // array of keys to display in order
let _seqIdx     = 0;      // index of next key to load as nxtKey
let _seqActive  = false;  // true while the sequence is playing
let _onSeqDone  = null;   // optional callback on completion
let _canSpellFn = null;   // wired inside initASL

/**
 * Hijacks the ASL animation to spell out a sequence of keys
 * at 2× speed, then returns to the normal random cycle.
 * Returns true if the sequence was accepted.
 */
export function spellSequence(letters, onDone) {
    const valid = letters.map(c => String(c).toUpperCase()).filter(c => c in SIGNS);
    if (!valid.length || _seqActive || _seqQueue) return false;
    if (_canSpellFn && !_canSpellFn()) return false;
    _seqQueue  = valid;
    _seqIdx    = 0;
    _onSeqDone = onDone || null;
    return true;
}

export { SIGNS, CONNECTIONS };

/** Each letter a spelled sequence shows, as an `asl:sign` event (js/music.js plays A–G when sound is on). */
function emitSign(key) {
    window.dispatchEvent(new CustomEvent('asl:sign', { detail: { key, source: 'spell' } }));
}

export function initASL() {
    const svg        = document.getElementById('asl-svg');
    const letterEl   = document.getElementById('asl-pred-letter');
    const confValEl  = document.getElementById('asl-conf-val');
    const confFillEl = document.getElementById('asl-conf-fill');
    const signingEl  = document.getElementById('asl-signing-label');
    const top3El     = document.getElementById('asl-top3');

    if (!svg) return;

    // Drawing infrastructure is built in every mode — webcam.js draws through it
    // even when the procedural animation is disabled by reduced motion.
    let reducedMotion = prefersReducedMotion();

    for (let i = 0; i <= 10; i++)
        svg.appendChild(svgEl('line',{x1:i*10,y1:0,x2:i*10,y2:125,stroke:'#262626','stroke-width':0.15}));
    for (let i = 0; i <= 13; i++)
        svg.appendChild(svgEl('line',{x1:0,y1:i*10,x2:100,y2:i*10,stroke:'#262626','stroke-width':0.15}));

    const hand = svg.appendChild(svgEl('g', {}));
    const connLines = CONNECTIONS.map(() =>
        hand.appendChild(svgEl('line',{stroke:'#00bfa5','stroke-width':1.1,'stroke-linecap':'round',opacity:0.85}))
    );
    const jointDots = Array.from({length:21},(_,i) =>
        hand.appendChild(svgEl('circle',{r:i===0?2.2:(i%4===0?1.8:1.3),fill:'#ff6319',stroke:'#050505','stroke-width':0.3}))
    );
    const bbox = hand.appendChild(svgEl('rect',{fill:'none',stroke:'#949494','stroke-width':0.4,'stroke-dasharray':'2 2'}));

    const HOLD_MS      = 1100;
    const MORPH_MS     = 420;
    const SEQ_HOLD_MS  = 550;   // 2× speed for Easter egg sequence
    const SEQ_MORPH_MS = 280;
    const CONF_TEXT_MS = 150;   // throttle for the oscillating confidence readout

    let curKey     = KEYS[Math.floor(Math.random() * KEYS.length)];
    let nxtKey     = pickNext(curKey);
    let phase      = 'hold';
    let phaseStart = performance.now();

    // Loop ownership: exactly one RAF chain, running only when nothing blocks it.
    let raf      = null;
    let paused   = false;   // webcam owns the hand
    let userPaused = false; // visitor pressed Pause
    let onscreen = true;

    function canRun() { return !reducedMotion && !paused && !userPaused && onscreen && !document.hidden; }

    function startLoop() {
        if (raf !== null || !canRun()) return;
        phaseStart = performance.now();
        raf = requestAnimationFrame(tick);
    }

    function stopLoop() {
        if (raf !== null) cancelAnimationFrame(raf);
        raf = null;
    }

    function tick(now) {
        raf = null;
        if (!canRun()) return;

        if (_seqQueue && !_seqActive) {
            _seqActive = true;
            curKey     = _seqQueue[0];
            nxtKey     = _seqQueue.length > 1 ? _seqQueue[1] : pickNext(_seqQueue[0]);
            _seqIdx    = 2;
            phase      = 'hold';
            phaseStart = now;
            emitSign(curKey);
        }

        const holdMs  = _seqActive ? SEQ_HOLD_MS  : HOLD_MS;
        const morphMs = _seqActive ? SEQ_MORPH_MS : MORPH_MS;
        const elapsed = now - phaseStart;
        let pose, conf, displayKey;

        if (phase === 'hold') {
            pose       = SIGNS[curKey];
            conf       = 0.92 + Math.sin(now / 400) * 0.05;
            displayKey = curKey;
            if (elapsed > holdMs) { phase = 'morph'; phaseStart = now; }
        } else {
            const t    = Math.min(elapsed / morphMs, 1);
            pose       = lerp(SIGNS[curKey], SIGNS[nxtKey], easeIO(t));
            conf       = 0.55 + t * 0.4;
            displayKey = curKey;
            if (t >= 1) {
                curKey = nxtKey;
                // The k-th letter arrives with _seqIdx = k + 1, so this includes the last one
                // (shown as the sequence ends) but not the random letter after a 1-letter word
                if (_seqActive && _seqIdx <= _seqQueue.length) emitSign(curKey);
                if (_seqActive) {
                    if (_seqIdx < _seqQueue.length) {
                        nxtKey = _seqQueue[_seqIdx++];
                    } else {
                        _seqActive = false;
                        _seqQueue  = null;
                        nxtKey     = pickNext(curKey);
                        if (_onSeqDone) { _onSeqDone(); _onSeqDone = null; }
                    }
                } else {
                    nxtKey = pickNext(curKey);
                }
                phase = 'hold';
                phaseStart = now;
            }
        }

        drawSVG(pose);
        updatePanel(displayKey, conf, now);
        raf = requestAnimationFrame(tick);
    }

    function renderStatic() {
        drawSVG(SIGNS[curKey]);
        updatePanel(curKey, 0.95, performance.now(), true);
    }

    _pauseFn  = () => {
        paused = true;
        _seqQueue = null;
        _seqActive = false;
        _onSeqDone = null;
        stopLoop();
        syncMotionBtn();
    };
    _resumeFn = () => {
        paused = false;
        hand.removeAttribute('visibility');
        _prevLetter = null; _prevTop3Key = null; _lastPose = null; _lastConfAt = -Infinity;
        syncMotionBtn();
        if (reducedMotion) renderStatic();
        else startLoop();
    };
    // Live poses reuse one buffer that webcam.js rewrites in place every frame, so the
    // same-reference skip in drawSVG would freeze the skeleton on the first hand shape:
    // clear it so every live frame draws
    _drawFn   = pose => { hand.removeAttribute('visibility'); _lastPose = null; drawSVG(pose); };
    _hideFn   = () => { hand.setAttribute('visibility', 'hidden'); _lastPose = null; };
    _canSpellFn = () => {
        if (paused || reducedMotion) return false;
        if (userPaused) {
            userPaused = false;
            syncMotionBtn();
            startLoop();
        }
        return true;
    };

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) stopLoop(); else startLoop();
    });

    // Pause the procedural cycle while the hero card is scrolled out of view.
    new IntersectionObserver(entries => {
        onscreen = entries[0].isIntersecting;
        if (onscreen) startLoop(); else stopLoop();
    }).observe(svg);

    let _prevLetter  = null;
    let _prevTop3Key = null;
    let _lastPose    = null;
    let _lastConfAt  = -Infinity;

    // Visitors can stop the cycle (WCAG 2.2.2), and a reduced-motion change applies live
    const motionBtn = document.getElementById('asl-motion-btn');
    function syncMotionBtn() {
        if (!motionBtn) return;
        motionBtn.hidden = reducedMotion || paused;
        motionBtn.textContent = userPaused ? 'Play' : 'Pause';
        motionBtn.setAttribute('aria-label', userPaused ? 'Play hand animation' : 'Pause hand animation');
    }
    motionBtn?.addEventListener('click', () => {
        userPaused = !userPaused;
        if (userPaused) stopLoop(); else startLoop();
        syncMotionBtn();
    });
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', e => {
        reducedMotion = e.matches;
        if (reducedMotion) { stopLoop(); if (!paused) renderStatic(); }
        else { _lastConfAt = -Infinity; startLoop(); }
        syncMotionBtn();
    });
    syncMotionBtn();

    if (reducedMotion) renderStatic();
    else startLoop();

    function drawSVG(pose) {
        // _morphBuf is mutated in place during morphs, so only skip identical static pose refs
        if (pose === _lastPose && pose !== _morphBuf) return;
        _lastPose = pose;

        for (let i = 0; i < CONNECTIONS.length; i++) {
            const [a, b] = CONNECTIONS[i];
            const line = connLines[i];
            line.setAttribute('x1', pose[a][0]);
            line.setAttribute('y1', pose[a][1]);
            line.setAttribute('x2', pose[b][0]);
            line.setAttribute('y2', pose[b][1]);
        }

        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let i = 0; i < pose.length; i++) {
            const cx = pose[i][0], cy = pose[i][1];
            jointDots[i].setAttribute('cx', cx);
            jointDots[i].setAttribute('cy', cy);
            if (cx < minX) minX = cx;
            if (cx > maxX) maxX = cx;
            if (cy < minY) minY = cy;
            if (cy > maxY) maxY = cy;
        }

        const x0 = minX - 4;
        const y0 = minY - 4;
        bbox.setAttribute('x',      x0);
        bbox.setAttribute('y',      y0);
        bbox.setAttribute('width',  maxX - x0 + 8);
        bbox.setAttribute('height', maxY - y0 + 8);
    }

    function updatePanel(key, conf, now, force = false) {
        const keyChanged = key !== _prevLetter;
        _prevLetter = updateLetterDisplay(letterEl, key, _prevLetter);

        // Alternates are re-rolled only when the sign changes, not every frame.
        if (key !== _prevTop3Key) {
            _prevTop3Key = key;
            if (signingEl) signingEl.textContent = `SIGNING: ${key} · ASL FINGERSPELL`;
            const alts = ALTS[key] || ['E','S'];
            renderTop3(top3El, [
                {key,          conf},
                {key: alts[0], conf: 0.04 + Math.random()*0.02},
                {key: alts[1], conf: 0.02 + Math.random()*0.015},
            ]);
        }

        if (force || keyChanged || now - _lastConfAt >= CONF_TEXT_MS) {
            _lastConfAt = now;
            const pct = `${(conf*100).toFixed(1)}%`;
            if (confValEl)  confValEl.textContent  = pct;
            if (confFillEl) confFillEl.style.width = `${conf*100}%`;
            if (top3El?.firstChild) top3El.firstChild.children[2].textContent = pct;
        }
    }
}
