/**
 * js/search.js — ⌘K / Ctrl K search across the record: tracks and full cases, roles,
 * the hidden track, personnel, booking and the résumé. Keyword scoring, no network.
 * Lazy-loaded by js/main.js on first use; the overlay is built on first open.
 */
import { $, el, clearEl, createModal, isModalOpen, scrollToEl, narrow } from './utils.js';
import { track, chooseTrack, sideTracks } from './tracks.js';
import { STEP, BAR } from './sound.js';
import { open as openGate } from './gatefold.js';
import { start as play } from './player.js';

const STOP = new Set(['is','in','at','to','for','of','or','and','the','my','me','i','a','an','was','be','been','by','on','with','from','into','as','up','it','its','did','do','how','what','show','give','find','tell','help','us','using','used','built','led','had','has','have','made']);

// code: shown in the result's badge (A1 … for tracks, a short tag otherwise)
const T = 'track', R = 'role', M = 'more';
// Counted from the tracklist (search loads after it), so adding a track can't leave this behind
function playSub() {
    const n = sideTracks('A').length, secs = Math.round(n * STEP * BAR * 4 / 10) * 10;
    return `The mini player, with sound · ${n} tracks, about ${secs} seconds`;
}
const RAW = [
    { type: T, code: 'A1', label: 'Predictive maintenance', sub: 'Full case · autoencoder anomaly detection · €300K+ a year', go: { gate: 'a1' },
      tokens: 'predictive maintenance autoencoder anomaly detection telemetry sensor databricks pyspark spark 40tb 40 savings 300k testing cycles production months ecu ecus endurance precision recall 97 99 bosch ml' },
    { type: T, code: 'A2', label: 'Valfred', sub: 'Full case · multi-agent GenAI data assistant · ~81% within three tries', go: { gate: 'a2' },
      tokens: 'valfred genai generative llm agent agents multiagent multi gpt gpt4o openai design doc sql text2sql nlq natural language query querying vector embedding embeddings schema retrieval rag self healing mlflow unity catalog databricks leepa webdvp 81 65 assistant 500 bosch ai' },
    { type: T, code: 'A3', label: '40 TB telemetry pipeline', sub: 'Liner notes · half the processing time and compute', go: { track: 'a3' },
      tokens: 'pipeline telemetry 40tb 40 databricks pyspark spark broadcast joins query optimisation optimization compute data infrastructure batch bosch' },
    { type: T, code: 'A4', label: 'Circuit-board cost estimates', sub: 'Liner notes · 60–90 minutes → 5–10, 30% less error', go: { track: 'a4' },
      tokens: 'circuit board pcb cost estimate estimates estimation price pricing components excel flask python regex matching quoted tool software developer automation hardware bosch 30 2021 2023' },
    { type: T, code: 'A5', label: 'Goldman Sachs', sub: 'Liner notes · trade bookings 65% faster', go: { track: 'a5' },
      tokens: 'goldman sachs gs junior analyst intern internship finance banking financial trade trading booking bookings verification forms copy compare field 65 faster automation 2021' },
    { type: T, code: 'B1', label: 'ASL Guide', sub: 'Full case · learn ASL: recognition, translation, practice · 84% on unseen signers', go: { gate: 'b1' },
      tokens: 'asl guide sign language fingerspell fingerspelling tensorflow tfjs mediapipe fastapi react redis docker postgresql postgres pwa spaced repetition sm2 gemini flash lite translation grammar cloud run deploy evaluation 31 84 91 36 accessibility accessible deaf unseen signers leak retrained app live ai' },
    { type: T, code: 'B2', label: 'Signer-independent recognition', sub: 'Full case · 53% → 73% for Deaf signers the model never saw', go: { gate: 'b2' },
      tokens: 'signer independent generalization generalisation unseen deaf isolated continuous phrases ctc conformer graph gcn 73 84 wlasl popsign kaggle 250 folds cross validation audit data contract onnx fp16 int8 quantization pytorch mediapipe landmarks research 2024 2026 ai accessible' },
    { type: T, code: 'B3', label: 'A Skip Is Not a No', sub: 'Full case · music discovery: 38% more loved artists, 2.5× for smaller ones', go: { gate: 'b3' },
      tokens: 'skip skips skipped music discovery recommender recommendation recommendations recommender systems yandex yambda listening logs artists smaller artists fairness popularity bias loved discoveries ranking xgboost als knn pytorch polars preregistered pre registered 38 2.5 140891 research' },
    { type: T, code: 'B4', label: 'IEEE ICCAR 2022', sub: 'Liner notes · 90%+ on 15 sign phrases, in real time', go: { track: 'b4' },
      tokens: 'ieee iccar 2022 paper publication published conference xgboost mediapipe dynamic sign language recognition 90 15 phrases capstone pes' },
    { type: T, code: 'B5', label: 'Retinopathy classifier', sub: 'Liner notes · 0.96 kappa · Grad-CAM', go: { track: 'b5' },
      tokens: 'retinopathy diabetic fundus kappa 0.96 96 resnet resnet50 transfer learning gradcam grad cam score interpretability explainability healthcare medical eye aptos eyepacks eyepacs 92.95 vision cnn' },
    { type: R, code: 'UBC', label: 'Master of Data Science · UBC', sub: 'Vancouver · Aug 2026 – Jun 2027 · now', go: { role: 'ubc' },
      tokens: 'ubc british columbia university masters master mds data science degree graduate 2026 2027 vancouver canada current now education school' },
    { type: R, code: 'SR', label: 'Senior ML Engineer · Bosch', sub: 'Production ML, applied GenAI, data infrastructure · 2025–26', go: { role: 'sr' },
      tokens: 'bosch senior machine learning engineer ml 2025 2026 mentor mentoring mentored interns onboarding architecture india germany china initiatives experience career job role genai ai' },
    { type: R, code: 'ML', label: 'ML Engineer · Bosch', sub: 'Failure prediction, drift detection, TF → PyTorch · 2023–24', go: { role: 'mle' },
      tokens: 'bosch ml machine learning engineer 2023 2024 elastic net xgboost autosar recall 0.92 failure prediction drift detection distribution shift precision 98 99.8 retraining migration tensorflow pytorch azure gpu power bi dashboards ecu experience career job role' },
    { type: R, code: 'SW', label: 'Software Developer · Bosch', sub: 'Automation tools, GUIs, analysis pipelines · 2021–23', go: { role: 'dev' },
      tokens: 'bosch software developer 2021 2023 automation tools gui guis 45 manual analysis pcb circuit board cost estimate 30 sensor forecasting gps visualisation visualization flask experience career job role' },
    { type: R, code: 'GS', label: 'Junior Analyst (Intern) · Goldman Sachs', sub: 'Bengaluru · remote · Jan – Jul 2021', go: { role: 'gs' },
      tokens: 'goldman sachs junior analyst intern internship 2021 finance experience career job role' },
    { type: R, code: 'PES', label: 'BTech, Electrical & Electronics · PES University', sub: '2017–2021', go: { role: 'pes' },
      tokens: 'pes university btech degree electrical electronics eee 2017 2021 undergraduate college bengaluru bangalore education school' },
    { type: M, code: 'LIVE', label: 'Hidden track · try ASL Guide live', sub: 'Fingerspell to your camera, in the page · nothing uploaded', go: { hash: '#bonus' },
      tokens: 'hidden bonus live demo try camera webcam fingerspell fingerspelling spell score notes staff melody' },
    { type: M, code: 'CR', label: 'Personnel · 38 tools', sub: 'PyTorch · LangGraph · PySpark · Databricks · Kubernetes · Cloud Run · Python', go: { hash: '#personnel' },
      tokens: 'polars personnel stack skills tools tech technologies languages credits pytorch tensorflow scikit sklearn xgboost transformers opencv mediapipe tfjs onnx nltk gemini gpt langgraph langchain rag prompt agents evaluation chroma pyspark databricks azure mlflow unity docker kubernetes k8s cloud run git fastapi postgresql redis flask python javascript typescript sql r' },
    { type: M, code: '@', label: 'Booking · contact', sub: 'Email, LinkedIn, GitHub · ML Engineer and Data Scientist roles', go: { hash: '#booking' },
      tokens: 'booking contact email mail reach hire hiring linkedin github message connect vancouver relocate relocation remote roles next record' },
    { type: M, code: 'APP', label: 'ASL Guide · the live app', sub: 'Recognition, translation and practice · opens in a new tab', go: { href: 'https://asl-app-673053352013.us-central1.run.app' },
      tokens: 'asl guide live app website cloud run try use launch demo deployed' },
    { type: M, code: 'GIT', label: 'Code on GitHub', sub: 'ASL Guide and the sign-language recognition research · opens in a new tab', go: { href: 'https://github.com/shravnchandr' },
      tokens: 'github code repo repository repositories source open asl app sign language translation research' },
    { type: M, code: 'DOI', label: 'IEEE ICCAR 2022 paper', sub: 'Dynamic sign-language recognition · opens in a new tab', go: { href: 'https://doi.org/10.1109/ICCAR55106.2022.9782661' },
      tokens: 'ieee iccar 2022 paper publication published doi article conference' },
    { type: M, code: 'PDF', label: 'Résumé (PDF)', sub: 'One page · opens in a new tab', go: { href: 'Shravan_Chandra_Resume.pdf' },
      tokens: 'resume cv pdf download curriculum vitae' },
    { type: M, code: '▶︎', label: 'Play Side A', sub: playSub(), go: { play: 'A' },
      tokens: 'play music sound listen audio song songs side player record vinyl' },
];
// Each entry is also found by its code (a1, ubc, pdf …)
const INDEX = RAW.map(x => ({ ...x, tokens: [...new Set([...x.tokens.split(' '), x.code.toLowerCase()])] }));
const FALLBACK = ['A1', 'A2', 'B1', 'PDF', '@'];
const TIPS = ['autoencoder anomaly detection', 'Databricks PySpark', 'unseen Deaf signers', 'spaced repetition', 'Goldman', 'Kubernetes'];

let overlay = null, input = null, results = null, note = null, active = -1, modal = null;

export const isSearchOpen = () => Boolean(modal?.isOpen());
export function toggleSearch() {
    if (!overlay) build();
    if (modal.isOpen()) modal.close();
    else if (!isModalOpen()) openSearch();
}

function build() {
    overlay = el('div', 'srch-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Search the record');
    overlay.setAttribute('aria-hidden', 'true');
    const box = el('div', 'srch-modal');
    const row = el('div', 'srch-row');
    row.innerHTML = '<svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.8" cy="6.8" r="5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m10.5 10.5 4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    input = el('input', 'srch-input');
    Object.assign(input, { type: 'text', placeholder: 'Search the record… try “drift”, “Kubernetes” or “Goldman”', autocomplete: 'off', spellcheck: false });
    input.setAttribute('aria-label', 'Search query');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-controls', 'srch-list');
    const esc = el('button', 'srch-esc', 'Esc');
    esc.type = 'button';
    esc.setAttribute('aria-label', 'Close search');
    esc.addEventListener('click', () => modal.close());
    row.append(input, esc);
    // Messages ("nothing matches") sit outside the listbox, which holds only options and groups
    note = el('p', 'srch-empty');
    note.hidden = true;
    note.setAttribute('role', 'status');
    results = el('div', 'srch-results');
    results.id = 'srch-list';
    results.setAttribute('role', 'listbox');
    results.setAttribute('aria-label', 'Results');
    // The mouse moves the same highlight as the arrow keys, so only one row is ever marked
    results.addEventListener('mousemove', e => {
        const o = e.target.closest('.srch-item');
        if (!o) return;
        const i = [...results.querySelectorAll('.srch-item')].indexOf(o);
        if (i !== active) setActive(i, false);
    });
    const foot = el('div', 'srch-foot', '↑↓ move · ↵ open · esc close');
    foot.setAttribute('aria-hidden', 'true');
    const list = el('div', 'srch-body');
    list.append(note, results);
    box.append(row, list, foot);
    overlay.append(box);
    document.body.append(overlay);
    modal = createModal(overlay, 'open');
    overlay.addEventListener('click', e => { if (e.target === overlay) modal.close(); });
    input.addEventListener('input', onInput);
    input.addEventListener('keydown', onKey);
}

function openSearch() { input.value = ''; tips(); setActive(-1); modal.open(input); }

function onInput() {
    const q = input.value.trim();
    setActive(-1);
    if (!q) return tips();
    render(query(q), q);
}
function onKey(e) {
    const items = results.querySelectorAll('.srch-item');
    if (!items.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(Math.min(active + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(Math.max(active - 1, 0)); }
    else if (e.key === 'Enter') {
        if (active < 0 && !note.hidden) return;   // don't jump to a fallback
        e.preventDefault();
        items[Math.max(active, 0)].click();
    }
}
function setActive(i, scroll = true) {
    active = i;
    const items = results.querySelectorAll('.srch-item');
    items.forEach((n, k) => { n.classList.toggle('active', k === i); n.setAttribute('aria-selected', String(k === i)); });
    if (i >= 0 && items[i]) { input.setAttribute('aria-activedescendant', items[i].id); if (scroll) items[i].scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
}

function words(raw) {
    return raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[€$£]/g, '').replace(/[+%,!?]/g, ' ')
        .split(/[\s\-/]+/)
        .map(w => w.replace(/(^\.+|\.+$)/g, '').replace(/[^a-z0-9.]/g, ''))
        .filter(w => w && !STOP.has(w));       // one letter only ever matches exactly (r, c …)
}
let marks = [];                               // the query's words, bolded where they appear in a result
function query(raw) {
    const words_ = words(raw);
    marks = words_.filter(w => w.length >= 2);
    if (!words_.length) return [];
    return INDEX.map(item => {
        let score = 0;
        words_.forEach(w => {
            const sing = w.length >= 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
            item.tokens.forEach(t => {
                if (t === w || t === sing) score += t.length >= 5 ? 5 : t.length >= 3 ? 3 : 2;
                else if (w.length >= 3 && t.startsWith(w)) score += 2;
                else if (w.length >= 3 && t.includes(w)) score += 1;
            });
        });
        return { item, score };
    }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 8).map(x => x.item);
}

let seq = 0;
function group(label, opts) {
    const g = el('div', 'srch-group');
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', label);
    const h = el('div', 'srch-hdr', label);
    h.setAttribute('aria-hidden', 'true');
    g.append(h, ...opts);
    results.append(g);
}
function render(hits, q) {
    clearEl(results); seq = 0;
    note.hidden = Boolean(hits.length);
    if (!hits.length) {
        note.textContent = `Nothing on this record matches “${q}”. Try one of these:`;
        group('Suggestions', FALLBACK.map(c => option(INDEX.find(i => i.code === c))));
        return;
    }
    [[T, 'Tracks'], [R, 'Discography'], [M, 'More']].forEach(([type, label]) => {
        const g = hits.filter(h => h.type === type);
        if (g.length) group(label, g.map(option));
    });
}
function option(item) {
    const o = el('div', 'srch-item');
    o.id = `srch-opt-${seq++}`;
    o.setAttribute('role', 'option');
    o.setAttribute('aria-selected', 'false');
    if (item.tip) {                          // a suggested search: fills the box
        o.classList.add('tip');
        o.append(el('span', 'srch-code', '→'), el('div', 'srch-label', item.tip));
        o.firstChild.setAttribute('aria-hidden', 'true');
        o.addEventListener('mousedown', e => e.preventDefault());
        o.addEventListener('click', () => { input.value = item.tip; onInput(); input.focus(); });
        return o;
    }
    const side = item.type === T ? item.code[0].toLowerCase() : '';
    const badge = el('span', `srch-code${side ? ' ' + side : ''}`, item.code);
    badge.setAttribute('aria-hidden', 'true');
    const body = el('div');
    body.append(mark(el('div', 'srch-label'), item.label), mark(el('div', 'srch-sub'), item.sub));
    o.append(badge, body);
    o.addEventListener('mousedown', e => e.preventDefault());
    o.addEventListener('click', () => { modal.close(); go(item.go); });
    return o;
}
/** Text with the query's words in <b> (built as nodes, never as HTML) */
function mark(node, text) {
    if (!marks.length) { node.textContent = text; return node; }
    const esc = marks.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp(`(${esc.join('|')})`, 'gi');
    text.split(re).forEach((part, i) => node.append(i % 2 ? el('b', 'srch-hit', part) : document.createTextNode(part)));
    return node;
}

// Suggested searches are options too, so ↑ ↓ and Enter work on them as the footer says
function tips() {
    clearEl(results); seq = 0; marks = [];
    note.hidden = true;
    group('Suggested searches', TIPS.map(q => option({ tip: q })));
}

function go(g) {
    if (g.gate) return openGate(g.gate);
    if (g.track) {
        chooseTrack(g.track);                // like a click: a playing side follows along
        scrollToEl(narrow() ? track(g.track).notes : $('#tracks'));
        return track(g.track).link.focus({ preventScroll: true });
    }
    if (g.role) {
        const li = document.getElementById(`role-${g.role}`);
        const d = li?.querySelector('details');
        if (d) d.open = true;
        scrollToEl(li);
        return;
    }
    if (g.href) return window.open(g.href, '_blank', 'noopener');
    if (g.play) return play(g.play, true);
    scrollToEl(document.querySelector(g.hash));
}
