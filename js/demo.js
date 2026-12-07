/**
 * js/demo.js — Scripted ASL Guide pipeline demo.
 *
 * Plays a scripted H-E-L-L-O W-O-R-L-D sequence: hand landmarks → TF.js
 * classifier → sign buffer (as in ASL Guide) → a prototype grammar pass →
 * spoken output.
 *
 * Fires when the replay (a drawer in the ASL Guide case study) is opened and on screen. Supports Pause/Resume/Replay,
 * single-step advance (#demo-step-btn), and jumping directly to stages 1–3.
 * Safe DOM updates only — no innerHTML anywhere.
 */

import { SIGNS, CONNECTIONS } from './asl.js';
import { clearEl, routeFor } from './utils.js';

const NS = 'http://www.w3.org/2000/svg';

const SCRIPT        = ['H','E','L','L','O',' ','W','O','R','L','D'];
const CORRECTED     = 'Hello, world!';
const STEP_MS       = 680;
const LETTER_POP_MS = 280;
const LAST_STEP     = SCRIPT.length + 2;

export function initDemo() {
    const svg       = document.getElementById('demo-asl-svg');
    const bufferEl  = document.getElementById('demo-buffer');
    const cursorEl  = document.getElementById('demo-cursor');
    const grammarEl = document.getElementById('demo-grammar');
    const outputEl  = document.getElementById('demo-output');
    const logEl     = document.getElementById('demo-log');
    const letterEl  = document.getElementById('demo-sign-letter');
    const latencyEl = document.getElementById('demo-latency');
    const replayBtn = document.getElementById('demo-replay-btn');
    const stepBtn   = document.getElementById('demo-step-btn');

    if (!svg || !bufferEl) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const connLines = CONNECTIONS.map(() => {
        const line = document.createElementNS(NS, 'line');
        line.setAttribute('stroke',         'var(--v2-data)');
        line.setAttribute('stroke-width',   '1.1');
        line.setAttribute('stroke-linecap', 'round');
        line.setAttribute('opacity',        '0.95');
        svg.appendChild(line);
        return line;
    });
    const jointDots = Array.from({ length: 21 }, (_, i) => {
        const c = document.createElementNS(NS, 'circle');
        c.setAttribute('r',            i === 0 ? '2.2' : '1.4');
        c.setAttribute('fill',         'var(--v2-inference)');
        c.setAttribute('stroke',       '#000');
        c.setAttribute('stroke-width', '0.3');
        svg.appendChild(c);
        return c;
    });

    function drawPose(pts) {
        if (!pts) { hidePose(); return; }
        for (let i = 0; i < CONNECTIONS.length; i++) {
            const [a, b] = CONNECTIONS[i];
            connLines[i].setAttribute('x1', pts[a][0]);
            connLines[i].setAttribute('y1', pts[a][1]);
            connLines[i].setAttribute('x2', pts[b][0]);
            connLines[i].setAttribute('y2', pts[b][1]);
        }
        for (let i = 0; i < pts.length; i++) {
            jointDots[i].setAttribute('cx', pts[i][0]);
            jointDots[i].setAttribute('cy', pts[i][1]);
        }
    }

    function hidePose() {
        connLines.forEach(l => {
            l.setAttribute('x1','0'); l.setAttribute('y1','0');
            l.setAttribute('x2','0'); l.setAttribute('y2','0');
        });
        jointDots.forEach(d => { d.setAttribute('cx','0'); d.setAttribute('cy','0'); });
    }

    const LOG_TYPE_CLASS = {
        mediapipe:  'v2-demo-log-mediapipe',
        classifier: 'v2-demo-log-classifier',
        buffer:     'v2-demo-log-buffer',
        grammar:    'v2-demo-log-grammar',
        out:        'v2-demo-log-out',
    };

    let logCount   = 0;
    let _demoTimer = null;

    function addLog(type, msg) {
        const idle = logEl.querySelector('.v2-demo-log-idle');
        if (idle) idle.remove();

        logCount++;
        const line = document.createElement('div');

        const numSpan = document.createElement('span');
        numSpan.className = 'v2-demo-log-num';
        numSpan.textContent = `[${String(logCount).padStart(2,'0')}] `;

        const typeSpan = document.createElement('span');
        typeSpan.className = LOG_TYPE_CLASS[type] || '';
        typeSpan.textContent = `${type} `;

        const msgSpan = document.createElement('span');
        msgSpan.textContent = msg;

        line.append(numSpan, typeSpan, msgSpan);
        logEl.appendChild(line);

        while (logEl.children.length > 6) logEl.removeChild(logEl.firstChild);
    }

    function reset() {
        clearTimeout(_demoTimer);
        _demoTimer = null;
        logCount = 0;
        clearEl(logEl);
        const idle = document.createElement('div');
        idle.className = 'v2-demo-log-idle';
        idle.textContent = '$ waiting for input…';
        logEl.appendChild(idle);

        clearEl(bufferEl);
        bufferEl.appendChild(cursorEl);
        cursorEl.classList.remove('hidden');

        grammarEl.className = 'v2-demo-grammar-box';
        clearEl(grammarEl);
        const waiting = document.createElement('span');
        waiting.className = 'v2-demo-waiting';
        waiting.textContent = 'waiting for buffer…';
        grammarEl.appendChild(waiting);

        outputEl.className = 'v2-demo-output-box';
        clearEl(outputEl);
        const empty = document.createElement('span');
        empty.className = 'v2-demo-output-empty';
        empty.textContent = '\u00a0';
        outputEl.appendChild(empty);

        letterEl.textContent = '';
        letterEl.className = 'v2-demo-sign-letter';
        latencyEl.textContent = '12ms';

        hidePose();
    }

    let step  = 1;
    let state = 'idle';   // idle | running | paused | done
    const replayText = replayBtn?.querySelector('.v2-demo-replay-text');
    const replayIcon = replayBtn?.querySelector('svg.icon');

    function setState(next) {
        state = next;
        if (replayBtn) {
            const [text, label] = next === 'running' ? ['Pause',  'Pause replay']
                                : next === 'paused'  ? ['Resume', 'Resume replay']
                                :                      ['Replay', 'Replay demo'];
            if (replayText) replayText.textContent = text;
            if (replayIcon) replayIcon.style.display = (next === 'running' || next === 'paused') ? 'none' : '';
            replayBtn.setAttribute('aria-label', label);
        }
        if (stepBtn) {
            stepBtn.disabled = next === 'running';
            stepBtn.setAttribute('aria-label', next === 'done' ? 'Restart and step' : 'Advance one step');
        }
    }

    function schedule() { _demoTimer = setTimeout(tick, STEP_MS); }

    function tick() {
        renderStep(step, true);
        step++;
        if (step <= LAST_STEP) schedule();
        else setState('done');
    }

    function jumpTo(targetStep) {
        clearTimeout(_demoTimer);
        _demoTimer = null;
        reset();
        const clamped = Math.max(1, Math.min(targetStep, LAST_STEP));
        // Batch intermediate steps without forcing layout reflows or redundant SVG draws
        for (let s = 1; s < clamped; s++) renderStep(s, false);
        renderStep(clamped, false);
        // Ensure final visible pose & letter correspond to the last letter signed up to clamped
        let lastSign = null;
        for (let s = Math.min(clamped, SCRIPT.length); s >= 1; s--) {
            if (SCRIPT[s - 1] !== ' ') { lastSign = SCRIPT[s - 1]; break; }
        }
        if (lastSign && SIGNS[lastSign]) {
            drawPose(SIGNS[lastSign]);
            letterEl.textContent = lastSign;
            letterEl.className = 'v2-demo-sign-letter';
            letterEl.dataset.r = routeFor(lastSign);
            latencyEl.textContent = `${15 + Math.floor(Math.abs(Math.sin(clamped)) * 5)}ms`;
        }
        step = clamped + 1;
        setState(clamped >= LAST_STEP ? 'done' : 'paused');
    }

    function finish() { jumpTo(LAST_STEP); }

    function run() {
        reset();
        step = 1;
        if (motionQuery.matches) { finish(); return; }
        setState('running');
        tick();   // start immediately on step 1 ('H') without a blank 680ms delay
    }

    function renderStep(s, animate) {
        const ch   = SCRIPT[s - 1];
        const sign = (ch && ch !== ' ') ? ch : null;

        if (animate && sign && SIGNS[sign]) {
            drawPose(SIGNS[sign]);
            letterEl.textContent = sign;
            letterEl.className = 'v2-demo-sign-letter';
            letterEl.dataset.r = routeFor(sign);
            if (!motionQuery.matches) {
                void letterEl.offsetWidth;
                letterEl.classList.add('pop');
            }
            latencyEl.textContent = `${15 + Math.floor(Math.abs(Math.sin(s)) * 5)}ms`;
        }

        if (s >= 1 && s <= SCRIPT.length) {
            const c    = SCRIPT[s - 1];
            const span = document.createElement('span');
            span.textContent = c === ' ' ? '·' : c;
            span.style.color = c === ' ' ? 'var(--v2-text-muted)' : 'var(--v2-text)';
            if (animate && !motionQuery.matches) {
                span.style.animation = `pop ${LETTER_POP_MS}ms var(--spring-bounce)`;
            }
            bufferEl.insertBefore(span, cursorEl);
        }

        if (s === 1) addLog('mediapipe',  'hand detected · 21 landmarks');
        if (s === 3) addLog('classifier', `tf.js → "${SCRIPT[s - 1]}" · 96.2%`);
        if (s === 6) addLog('buffer',     'word complete: "HELLO"');
        if (s === SCRIPT.length) addLog('buffer', 'word complete: "WORLD"');

        if (s === SCRIPT.length + 1) {
            addLog('grammar', 'grammar pass · prototype');

            grammarEl.className = 'v2-demo-grammar-box active';
            clearEl(grammarEl);

            const correcting = document.createElement('span');
            correcting.style.color = 'var(--v2-neural)';
            correcting.textContent = '▸ capitalize · add punctuation · ASL→English reorder';
            const blinkDot = document.createElement('span');
            blinkDot.style.color = 'var(--v2-data)';
            if (animate && !motionQuery.matches) blinkDot.style.animation = 'blink 0.8s step-end infinite';
            blinkDot.textContent = '_';
            grammarEl.append(correcting, blinkDot);

            cursorEl.classList.add('hidden');
        }

        if (s === SCRIPT.length + 2) {
            addLog('out', `"${CORRECTED}"`);

            grammarEl.className = 'v2-demo-grammar-box';
            clearEl(grammarEl);
            const doneSpan = document.createElement('span');
            doneSpan.style.color = 'var(--v2-data)';
            doneSpan.textContent = '✓ 3 rules applied · 11 available';
            grammarEl.appendChild(doneSpan);

            outputEl.className = 'v2-demo-output-box done';
            clearEl(outputEl);
            const emojiSpan = document.createElement('span');
            emojiSpan.textContent = '🔊';
            emojiSpan.setAttribute('aria-hidden', 'true');
            emojiSpan.style.fontSize = '18px';
            const textSpan = document.createElement('span');
            textSpan.textContent = CORRECTED;
            outputEl.append(emojiSpan, textSpan);
        }
    }

    replayBtn?.addEventListener('click', () => {
        if (state === 'running') {
            clearTimeout(_demoTimer);
            _demoTimer = null;
            setState('paused');
        } else if (state === 'paused') {
            setState('running');
            schedule();
        } else {
            run();
        }
    });

    stepBtn?.addEventListener('click', () => {
        if (state === 'running') return;
        if (state === 'done' || state === 'idle') {
            reset();
            step = 1;
        }
        renderStep(step, true);
        step++;
        setState(step > LAST_STEP ? 'done' : 'paused');
    });

    // Clickable stage stops (1: Sign buffer, 2: Grammar pass, 3: Spoken output)
    document.querySelectorAll('[data-demo-stage]').forEach(btn => {
        btn.addEventListener('click', () => {
            const stage = Number(btn.dataset.demoStage);
            if (stage === 1) jumpTo(SCRIPT.length);
            else if (stage === 2) jumpTo(SCRIPT.length + 1);
            else if (stage === 3) jumpTo(LAST_STEP);
        });
    });

    motionQuery.addEventListener('change', e => {
        if (e.matches && (state === 'running' || state === 'paused')) finish();
    });

    // The replay sits in a collapsed <details> in the ASL Guide case study: a closed
    // drawer has no box, so the card first intersects when the reader opens it
    const card = svg.closest('.v2-demo-card');
    if (!card) return;
    const io = new IntersectionObserver(entries => {
        if (entries[0].isIntersecting) { io.disconnect(); run(); }
    }, { threshold: 0.25 });
    io.observe(card);
}
