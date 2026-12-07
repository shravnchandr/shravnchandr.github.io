/**
 * js/search.js — Portfolio semantic search (keyword-based).
 *
 * Lazy-loaded by js/main.js on first ⌘K / Ctrl+K or #search-trigger click.
 * Builds the overlay DOM lazily on first open.
 * Tokenises the query and scores against a deduplicated index of projects,
 * research, experience, education, stack, and now.
 */

import { el as _el, makeOverlay, clearEl, createModal, isModalOpen, scrollToEl, sectionsReady, icon, showToast, audioContextNow } from './utils.js';
import { ensureVisible } from './reveal.js';

/* ── Stop words (filtered before matching) ─────────────────────────── */
const _STOP = new Set([
    'is','in','at','to','for','of','or','and','the','my','me','i','a','an',
    'was','be','been','by','on','with','from','into','as','up','it','its',
    'did','do','how','what','show','give','find','tell','help','us',
    'using','used','built','led','had','has','have','made',
]);

/* ── Search index ──────────────────────────────────────────────────── */
const RAW_INDEX = [
    {
        type:  'project',
        id:    'asl-guide',
        label: 'ASL Guide',
        sub:   'Live · Gemini · TF.js · MediaPipe · FastAPI · Cloud Run',
        route: ['A', 'yellow'],
        tokens: [
            'project','work','case','study','studies','portfolio',
            'asl','guide','sign','language','fingerspell','fingerspelling',
            'tensorflow','tfjs','mediapipe','fastapi','react','redis',
            'docker','postgresql','postgres',
            'pwa','service','worker','offline','progressive',
            'spaced','repetition','sm2','sm','duolingo',
            'gemini','google','geminiflash','flashlite','knowledge','base',
            'live','cloud','run','cloudrun','neon','deploy','deployed','evaluation','eval','31','fallback','beta',
            'ci','cd','continuous','deployment','github','actions','question','questions','facial','eyebrows',
            'grammar','rules','classifier','recognition','prediction','inference',
            'camera','live','browser','landmark','landmarks','21',
            '84','91','36','11','accessibility','unseen','signers','leak','retrained',
            'production','platform','learning','dictionary','kl','divergence',
            'llm','llms','large','model','models','genai','generative','ai',
            'generation','prompt','prompting',
        ],
        target: '#case-asl-guide',
    },
    {
        type:  'project',
        id:    'case-maintenance',
        label: 'Predictive Maintenance · Bosch',
        sub:   'Autoencoder anomaly detection · 40+ TB telemetry · est. €300K+ annualized savings',
        route: ['M', 'blue'],
        tokens: [
            'project','work','case','study','studies','portfolio',
            'predictive','maintenance','autoencoder','anomaly','detection',
            'telemetry','sensor','databricks','pyspark','spark','40tb','40',
            'savings','300k','testing','cycles','production','months',
        ],
        target: '#case-maintenance',
    },
    {
        type:  'project',
        id:    'case-valfred',
        label: 'Valfred: GenAI Data Assistant',
        sub:   'Multi-agent · schema retrieval · self-healing SQL · Databricks',
        route: ['G', 'purple'],
        tokens: [
            'project','work','case','study','studies','portfolio',
            'valfred','genai','generative','llm','agent','agents','multiagent','multi',
            'gpt','gpt4o','openai','design','doc',
            'sql','text2sql','nlq','natural','language','query','querying',
            'vector','schema','retrieval','rag','self','healing',
            'mlflow','unity','catalog','databricks','leepa','webdvp','81','65',
            'assistant',
        ],
        target: '#case-valfred',
    },
    {
        type:  'project',
        id:    'retinopathy',
        label: 'Diabetic Retinopathy Classifier',
        sub:   'ResNet50 · fastai · Grad-CAM · Healthcare · 0.96 quadratic weighted kappa',
        route: ['R', 'teal'],
        tokens: [
            'project','research','paper','publication',
            'retinopathy','diabetic','fundus','kappa','0.96','96',
            'resnet','resnet50','fastai','pytorch','gradcam','grad','cam','interpretability','explainability',
            'clinical','healthcare','medical','health','eye','disease','diagnosis',
            'keras','opencv','cnn','convolution','convolutional',
            'vision','computer','cv','imaging','classification','lesion',
            'kaggle','dataset','benchmark','92.95',
        ],
        target: '#research-retinopathy',
    },
    {
        type:  'project',
        id:    'sign-recognition',
        label: 'Signer-Independent Sign Recognition',
        sub:   'Toward continuous signing · 73.2% on 11 unseen Deaf signers · data-pipeline audit',
        route: ['A', 'yellow'],
        tokens: [
            'project','research','paper','publication',
            'signer','independent','generalization','generalisation','unseen','deaf',
            'isolated','continuous','phrases','ctc','conformer','landmarkconformer','graph','graphconformer','gcn','73.2','73','84.0','84',
            'google','aslsigns','wlasl','popsign','citizen','kaggle','250',
            'folds','cross','validation','ensemble','adabn','batchnorm','calibration',
            'audit','pipeline','contract','frozen','preregistered','criteria',
            'onnx','fp16','int8','quantization','browser','device','pytorch','mediapipe','landmark','landmarks',
            'asl','sign','language','recognition','2024','2026',
        ],
        target: '#research-sign',
    },
    {
        type:  'project',
        id:    'iccar',
        label: 'IEEE ICCAR 2022 Publication',
        sub:   'MediaPipe · XGBoost · Dynamic Sign Language · Published',
        route: ['A', 'yellow'],
        tokens: [
            'project','research','paper','publication',
            'ieee','iccar','2022','published','doi',
            'xgboost','mediapipe','dynamic','static',
            'sign','language','recognition',
            '90','15','phrases','gesture',
            'computer','vision','cv',
        ],
        target: '#research-iccar',
    },
    {
        type:  'story',
        id:    'bosch-sr',
        label: 'Senior ML Engineer · Bosch',
        sub:   'Anomaly detection · Multi-agent GenAI · Databricks · PySpark · Mentoring',
        route: ['M', 'blue'],
        tokens: [
            'experience','career','job','role','employment',
            'bosch','senior','2025','2026','valfred',
            'databricks','pyspark','spark','partition','telemetry','ingestion','ingest',
            'tb','40tb','40','high','frequency','sensor',
            'autoencoder','anomaly','detection',
            'predictive','maintenance','pipeline','production',
            'cycles','testing','saving','savings',
            '300k','300','months',
            'spoc','automation','initiatives','india','germany','china',
            'mentor','mentoring','mentored','interns','internship','onboarding',
            'machine','learning','engineer','infrastructure',
            'mlops','genai','generative','ai','llm','ml',
            'multi','agent','agents','assistant','orchestrated',
            'natural','language','nlq','query','querying','sql',
            'vector','schema','retrieval','self','healing',
            'mlflow','unity','catalog','leepa','webdvp','81','65',
        ],
        target: '#role-bosch-sr',
    },
    {
        type:  'story',
        id:    'bosch-ml',
        label: 'ML Engineer · Bosch',
        sub:   'TF 1.x → PyTorch · training time roughly halved · KL divergence drift · Power BI',
        route: ['M', 'blue'],
        tokens: [
            'experience','career','job','role','employment',
            'bosch','ml','2023','2024',
            'elastic','net','regression','autosar','dem','debounce','recall','0.92','92',
            'failure','predictive','early','warning','30','seconds',
            'migration','tf','tf1','tf1x','tensorflow','pytorch',
            'halved','faster','training','train','speed','throughput',
            'azure','gpu','cloud','multi','distributed','ddp','distributeddataparallel','dataloader','loading',
            'drift','detection','kl','divergence','distribution','hypothesis','testing',
            'online','shift','sensor','sensors','precision','99.8','98',
            'retraining','retrain','debugging','decline',
            'dashboard','dashboards','powerbi','power','bi',
            'ecu','ecus','100','engineering','teams',
            'machine','learning','engineer',
        ],
        target: '#role-bosch-ml',
    },
    {
        type:  'story',
        id:    'bosch-swe',
        label: 'Software Developer · Bosch',
        sub:   'Automation Tools · Flask · PCB Pricing · Automotive Test Data',
        route: ['S', 'green'],
        tokens: [
            'experience','career','job','role','employment',
            'bosch','software','developer','2021','2023',
            'automation','automated','tools','gui','guis',
            '45','manual','data','analysis','analysts','engineers','25',
            'pcb','pricing','accuracy','30','processing','time','90',
            'flask','apps','application','automotive',
            'test','visualization','visualize',
        ],
        target: '#role-bosch-swe',
    },
    {
        type:  'story',
        id:    'goldman',
        label: 'Goldman Sachs · Junior Analyst (Intern)',
        sub:   'Trade Booking Automation · Finance · Python · 65% faster',
        route: ['S', 'green'],
        tokens: [
            'experience','career','job','role','employment',
            'goldman','sachs','gs',
            'junior','analyst','finance','banking','financial','bank',
            'trade','trading','booking','verification','bookings',
            '65','faster','automated','automation',
            'python','script','2021',
        ],
        target: '#role-goldman',
    },
    {
        type:  'story',
        id:    'education',
        label: 'PES University · BTech EEE',
        sub:   'Electrical & Electronics · 2017–2021',
        route: ['R', 'teal'],
        tokens: [
            'education','school',
            'pes','university','btech','degree',
            'electrical','electronics','eee',
            '2017','2021','graduation','undergraduate','college',
            'bengaluru','bangalore',
        ],
        target: '#education',
    },
    {
        type:  'story',
        id:    'education-ubc',
        label: 'University of British Columbia · MDS',
        sub:   'Master of Data Science · Vancouver, Canada · 2026–2027',
        route: ['M', 'blue'],
        tokens: [
            'education','school',
            'ubc','british','columbia','university','masters','mds',
            'data','science','degree','grad','graduate',
            '2026','2027','vancouver','canada','current','now',
        ],
        target: '#role-ubc',
    },
    {
        type:  'more',
        id:    'stack',
        label: 'Stack · 37 Tools & Languages',
        sub:   'PyTorch · LangGraph · PySpark · Databricks · Kubernetes · Cloud Run · Docker · Python',
        route: ['S', 'green'],
        tokens: [
            'stack','skills','tools','tech','technologies','languages',
            'pytorch','tensorflow','keras','scikit','sklearn','transformers','opencv','mediapipe','tfjs','onnx','nltk',
            'langgraph','langchain','rag','prompt','agents','chroma',
            'pyspark','databricks','pandas','azure','powerbi','mlflow',
            'docker','kubernetes','k8s','cloud','run','cloudrun','gcp','git','fastapi','postgresql','postgres','redis','flask','jupyter',
            'python','javascript','js','typescript','ts','sql','html','css',
        ],
        target: '#stack',
    },
    {
        type:  'more',
        id:    'now',
        label: 'Now · on the contact sign',
        sub:   'Testing a 250-sign model on-device in ASL Guide · reading Chip Huyen',
        route: ['6', 'grey'],
        tokens: [
            'now','currently','reading','book','chip','huyen','designing','systems',
            'phrase','device','unseen','signs','mode',
        ],
        target: '#now',
    },
    {
        type:  'more',
        id:    'demo',
        label: 'Pipeline Replay · ASL Guide case study',
        sub:   'HELLO WORLD signed, recognised and passed through a prototype grammar step',
        route: ['A', 'yellow'],
        tokens: [
            'demo','live','replay','pipeline','concept','hello','world','grammar','try','webcam','camera',
        ],
        target: '#demo',
    },
    {
        type:  'more',
        id:    'contact',
        label: 'Contact · Next Stop',
        sub:   'Email, LinkedIn and GitHub · ML Engineer or Data Scientist roles',
        route: ['6', 'grey'],
        tokens: [
            'contact','email','mail','reach','hire','hiring','linkedin','github','message','connect','next','stop',
            'open','source','oss','repos','repositories','remote','relocate','relocation',
        ],
        target: '#contact',
    },
    {
        type:  'more',
        id:    'resume',
        label: 'Résumé (PDF)',
        sub:   'One page · opens in a new tab',
        icon:  'file-arrow-down',
        tokens: [
            'resume','cv','pdf','download','curriculum','vitae',
        ],
        href:  'Shravan_Chandra_Resume.pdf',
    },
    {
        // Hidden: only these words find it, and it's never a fallback stop. Picking it
        // toggles Side B (js/music.js), the same as spelling MUSIC in the hero
        type:  'more',
        id:    'side-b',
        label: 'Side B',
        sub:   'On the subway A–G are routes; in music they’re notes',
        route: ['B', 'orange'],
        tokens: [
            'music','musical','jam','busker','buskers','sound','melody','chime','doors',
        ],
        action: 'side-b',
    },
];

// Entries that serve more than one line show them all, as on the page (a transfer pill)
const LINES = {
    'asl-guide':     [['A', 'yellow'], ['G', 'purple']],
    'bosch-sr':      [['M', 'blue'], ['G', 'purple'], ['D', 'orange']],
    'bosch-ml':      [['M', 'blue'], ['D', 'orange']],
    'bosch-swe':     [['D', 'orange'], ['S', 'green']],
    'education-ubc': [['M', 'blue'], ['G', 'purple'], ['D', 'orange']],
};

// Deduplicate tokens per item at module init so no token can double-count scores
const INDEX = RAW_INDEX.map(item => ({ ...item, tokens: [...new Set(item.tokens)] }));

/* ── State ─────────────────────────────────────────────────────────── */
let _overlay = null;
let _input   = null;
let _results = null;
let _active  = -1;
let _modal   = null;
let _inited  = false;

export function initSearch() {
    _inited = true;
}

export function isSearchOpen() {
    return Boolean(_modal?.isOpen());
}

export function toggleSearch() {
    if (!_inited) initSearch();
    if (!_overlay) _buildOverlay();
    if (_modal.isOpen()) _close();
    else if (!isModalOpen()) _open();
}

export function closeSearch() {
    if (_modal?.isOpen()) _close();
}

/* ── Overlay DOM (built lazily on first open) ──────────────────────── */
function _buildOverlay() {
    _overlay = makeOverlay('v2-search-overlay', 'Portfolio search');

    const modal = _el('div', 'v2-search-modal');

    const row  = _el('div', 'v2-search-row');
    const ico  = icon('magnifying-glass', 'v2-search-icon');

    _input = _el('input', 'v2-search-input');
    _input.type        = 'text';
    _input.placeholder = 'Search portfolio… try "autoencoder", "drift", "Kubernetes", or "Goldman"';
    _input.setAttribute('autocomplete', 'off');
    _input.setAttribute('spellcheck',   'false');
    _input.setAttribute('aria-label',   'Search query');
    _input.setAttribute('role',              'combobox');
    _input.setAttribute('aria-autocomplete', 'list');
    _input.setAttribute('aria-expanded',     'true');
    _input.setAttribute('aria-controls',     'search-results-list');

    const esc  = _el('button', 'v2-search-esc');
    esc.type = 'button';
    esc.setAttribute('aria-label', 'Close search');
    esc.textContent = 'ESC';
    esc.addEventListener('click', _close);

    row.append(ico, _input, esc);
    modal.appendChild(row);

    _results = _el('div', 'v2-search-results');
    _results.setAttribute('role', 'listbox');
    _results.id = 'search-results-list';
    _results.setAttribute('aria-label', 'Search results');
    modal.appendChild(_results);

    const footer = _el('div', 'v2-search-footer');
    footer.setAttribute('aria-hidden', 'true');
    footer.textContent = '↑↓ navigate · ↵ open · esc close';
    modal.appendChild(footer);

    _overlay.appendChild(modal);
    document.body.appendChild(_overlay);
    _modal = createModal(_overlay, 'v2-search-overlay--open');

    _overlay.addEventListener('click', e => { if (e.target === _overlay) _close(); });
    _input.addEventListener('input',   _onInput);
    _input.addEventListener('keydown', _onKeyDown);
}

function _onInput() {
    const q = _input.value.trim();
    _setActive(-1);
    if (!q) { _showTips(); return; }
    _renderResults(_query(q), q);
}

function _onKeyDown(e) {
    const items = _results.querySelectorAll('.v2-search-item');
    if (!items.length) return;

    if (e.key === 'ArrowDown') {
        e.preventDefault();
        _setActive(Math.min(_active + 1, items.length - 1));
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        _setActive(Math.max(_active - 1, 0));
    } else if (e.key === 'Enter') {
        // Nothing highlighted yet: Enter opens the top match (not a fallback suggestion
        // shown under "No station matches")
        if (_active < 0 && _results.querySelector('.v2-search-empty')) return;
        e.preventDefault();
        items[Math.max(_active, 0)].click();
    }
}

function _setActive(idx) {
    _active = idx;
    const items = _results.querySelectorAll('.v2-search-item');
    items.forEach((el, i) => {
        el.classList.toggle('v2-search-item--active', i === idx);
        el.setAttribute('aria-selected', String(i === idx));
    });
    if (idx >= 0 && items[idx]) {
        _input.setAttribute('aria-activedescendant', items[idx].id);
        items[idx].scrollIntoView({ block: 'nearest' });
    } else {
        _input.removeAttribute('aria-activedescendant');
    }
}

/* ── Query engine ──────────────────────────────────────────────────── */
function _query(raw) {
    // Keep decimal numbers intact (e.g. "95.5", "0.92", "8.5") while splitting words on whitespace/hyphens/slashes
    const words = raw.toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')   // résumé → resume
        .replace(/[€$£]/g, '')
        .replace(/[+%,!?]/g, ' ')
        .split(/[\s\-\/]+/)
        .map(w => w.replace(/(^\.+|\.+$)/g, '').replace(/[^a-z0-9.]/g, ''))
        .filter(w => w.length >= 2 && !_STOP.has(w));

    if (!words.length) return [];

    return INDEX
        .map(item => {
            let score = 0;
            words.forEach(w => {
                const sing = _singular(w);
                item.tokens.forEach(t => {
                    if (t === w || t === sing) {
                        score += t.length >= 5 ? 5 : t.length >= 3 ? 3 : 1;
                    } else if (w.length >= 3 && t.startsWith(w)) {
                        score += 2;
                    } else if (w.length >= 3 && t.includes(w)) {
                        score += 1;
                    }
                });
            });
            return { item, score };
        })
        .filter(({ score }) => score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 8)
        .map(({ item }) => item);
}

function _singular(w) {
    return w.length >= 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
}

/* ── Rendering ─────────────────────────────────────────────────────── */
function _renderResults(hits, query) {
    clearEl(_results);
    _optSeq = 0;

    if (!hits.length) {
        // A small service notice, with the stops most people are after
        const empty = _el('div', 'v2-search-empty');
        const head  = _el('div', 'v2-search-empty-head');
        const warn  = _el('span', 'v2-search-warn');
        warn.setAttribute('aria-hidden', 'true');
        warn.textContent = '!';
        const msg = _el('span');
        msg.textContent = `No station matches “${query}”`;
        head.append(warn, msg);
        const alt = _el('div', 'v2-search-empty-alt');
        alt.textContent = 'Try one of these instead:';
        empty.append(head, alt);
        _results.appendChild(empty);
        ['case-maintenance', 'case-valfred', 'asl-guide', 'resume', 'contact']
            .forEach(id => _results.appendChild(_option(INDEX.find(i => i.id === id), optCounter())));
        return;
    }

    let optIdx = 0;
    const groups = { project: [], story: [], more: [] };
    hits.forEach(h => groups[h.type].push(h));

    [
        ['project', 'Projects & Research'],
        ['story',   'Experience & Education'],
        ['more',    'More stops'],
    ].forEach(([type, label]) => {
        if (!groups[type].length) return;

        const hdr = _el('div', 'v2-search-group-hdr');
        hdr.textContent = label;
        _results.appendChild(hdr);

        groups[type].forEach(item => {
            _results.appendChild(_option(item, optIdx++));
        });
    });
}

let _optSeq = 0;
function optCounter() { return _optSeq++; }

/** One result row: its line bullet(s), label and sub-line. */
function _option(item, idx) {
    const el = _el('div', 'v2-search-item');
    el.id = `search-opt-${idx}`;
    el.setAttribute('role', 'option');
    el.setAttribute('aria-selected', 'false');

    let mark;
    const lines = LINES[item.id];
    if (item.icon) {
        mark = _el('span', 'v2-search-item-ico v2-search-item-file');
        mark.appendChild(icon(item.icon));
    } else if (lines) {
        mark = _el('span', 'v2-transfer v2-search-item-ico');
        lines.forEach(([letter, r]) => {
            const b = _el('span', 'v2-bullet');
            b.textContent = letter;
            b.dataset.r = r;
            mark.appendChild(b);
        });
    } else {
        mark = _el('span', 'v2-bullet v2-search-item-ico');
        mark.textContent = item.route[0];
        mark.dataset.r   = item.route[1];
    }
    mark.setAttribute('aria-hidden', 'true');

    const body = _el('div', 'v2-search-item-body');
    const lbl  = _el('div', 'v2-search-item-label');
    lbl.textContent = item.id === 'side-b' ? `Side B · turn sound ${_sideBOn() ? 'off' : 'on'}` : item.label;
    const sub  = _el('div', 'v2-search-item-sub');
    sub.textContent = item.sub;
    body.append(lbl, sub);
    const col = _el('span', 'v2-search-item-mark');   // fixed column, so labels line up
    col.appendChild(mark);
    el.append(col, body);

    el.addEventListener('click', () => {
        _close();
        if (item.action === 'side-b') _toggleSideB();
        else if (item.href) window.open(item.href, '_blank', 'noopener');
        else _reveal(item.target);
    });
    el.addEventListener('mousedown', e => e.preventDefault());
    return el;
}

function _showTips() {
    clearEl(_results);

    const tip = _el('div', 'v2-search-tip');
    const hdr = _el('div', 'v2-search-group-hdr');
    hdr.textContent = 'Suggested searches';
    tip.appendChild(hdr);

    const queries = [
        'autoencoder anomaly detection',
        'Databricks PySpark 40TB',
        'signer-independent sign recognition',
        'spaced repetition',
        'trade booking Goldman',
        'Kubernetes TypeScript',
    ];
    queries.forEach(q => {
        const btn = _el('button', 'v2-search-tip-btn');
        btn.type = 'button';
        btn.append(icon('nycta-arrow', 'v2-search-tip-arrow'), document.createTextNode(q));
        btn.addEventListener('click', () => {
            _input.value = q;
            _onInput();
            _input.focus();
        });
        tip.appendChild(btn);
    });
    _results.appendChild(tip);
}

/* ── Open / close ──────────────────────────────────────────────────── */
function _open() {
    _input.value = '';
    _showTips();
    _setActive(-1);
    _modal.open(_input);
}

function _close() {
    _modal.close();
}

/* ── Helpers ───────────────────────────────────────────────────────── */
function _sideBOn() {
    try { return sessionStorage.getItem('side-b') === '1'; } catch (_) { return false; }
}

/** Runs inside the click (a user gesture), so the browser lets audio start. */
async function _toggleSideB() {
    const pre = audioContextNow();   // before the await, while the click still counts as a gesture
    const { toggleMusic } = await import('./music.js');
    const on = toggleMusic(pre);
    showToast(on ? 'Side B: sound on. A–G play their notes (search “music” again to stop)'
                 : 'Side B: sound off. Stand clear of the closing doors', 4000);
}

async function _reveal(selector) {
    await sectionsReady;
    const target = document.querySelector(selector);
    if (!target) return;
    ensureVisible(target);   // opens a drawer around the target (e.g. the replay), resets the case filter
    // A role opens its own "More about this role" drawer: that's what the search matched
    const details = target.matches('.v2-tl-item') && target.querySelector('details');
    if (details) details.open = true;
    scrollToEl(target);
}
