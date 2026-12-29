#!/usr/bin/env python3
"""Build the deployed site: index.html with every html/*.html section written in.

The repo's index.html keeps empty <div id="frag-…"> placeholders, and js/loader.js
fills them at runtime — that's what you get locally with `python3 -m http.server`,
so editing a partial and refreshing still works with no build. For deployment,
this script:
  1. Inlines every html/*.html partial into index.html (fully static HTML).
  2. Strips js/loader.js from the built page (main.js defaults to resolved).
  3. Bundles & minifies css/main.css @imports into one
     content-hashed file: css/site.<hash>.css.
  4. Content-hashes js/*.js modules (rewriting internal relative imports) and
     adds <link rel="modulepreload"> for eager modules.
  0. Checks the record's counts agree with the tracklist (check_record).
  5. Builds a "single" page for each full case in html/overlays.html (/a1/, /a2/,
     /b1/, /b2/) from html/single.html, each with its own link-preview image
     (assets/img/og/<id>.png, made by dev/make_cards.py), so a shared case link
     shows that case.

    python3 dev/build.py              # writes _site/
    python3 -m http.server -d _site   # preview the built site

Run by .github/workflows/pages.yml on every push to master. Standard library only.
"""
import hashlib
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / '_site'

# Not deployed: sources, docs, local-only material
EXCLUDE = {'.git', '.github', '_site', 'dev', 'html', 'LinkedIn', 'README.md', '_t.html',
           'CLAUDE.md', '.gitignore', 'resumes', '.DS_Store'}

# Modules loaded eagerly by js/main.js (preloaded in <head> to flatten the waterfall)
EAGER_MODULES = {'main.js', 'utils.js', 'theme.js', 'sound.js', 'tracks.js', 'player.js',
                 'tonearm.js', 'gatefold.js', 'bonus.js', 'a11y.js'}

SITE = 'https://shravnchandr.github.io'


def fragments():
    """The section list, read from js/loader.js so there's one source of truth."""
    src = (ROOT / 'js' / 'loader.js').read_text()
    pairs = re.findall(r"id:\s*'(frag-[a-z0-9-]+)',\s*src:\s*'(html/[a-z0-9_-]+\.html)'", src)
    if not pairs:
        sys.exit('build: no FRAGMENTS found in js/loader.js')
    return pairs


def replace_placeholder(page, frag_id, html):
    """Replace <div id="frag-…">…</div> with the section HTML."""
    start = page.find(f'<div id="{frag_id}">')
    if start < 0:
        sys.exit(f'build: placeholder #{frag_id} not found in index.html')
    # Walk nested <div>s while skipping HTML comments so commented tags don't skew depth
    depth = 0
    for tok in re.finditer(r'<!--[\s\S]*?-->|<div\b|</div>', page[start:]):
        val = tok.group()
        if val.startswith('<!--'):
            continue
        depth += 1 if val != '</div>' else -1
        if depth == 0:
            end = start + tok.end()
            return page[:start] + html.strip() + page[end:]
    sys.exit(f'build: unbalanced <div> in placeholder #{frag_id}')


def minify_css(css):
    """Strip comments and safe whitespace without breaking calc() or quoted strings."""
    tokens = re.findall(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|/\*[\s\S]*?\*/|[^"\'/]+|/', css)
    out = []
    for tok in tokens:
        if tok.startswith('/*'):
            continue
        if tok.startswith(('"', "'")):
            out.append(tok)
        else:
            s = re.sub(r'\s+', ' ', tok)
            s = re.sub(r'\s*([{};,])\s*', r'\1', s)
            s = re.sub(r':\s+', ':', s)
            s = s.replace(';}', '}')
            out.append(s)
    return ''.join(out).strip()


def css_bundle():
    """css/main.css's @imports, concatenated and minified."""
    main_css = (ROOT / 'css' / 'main.css').read_text()
    names = re.findall(r"@import\s+'([^'?]+)'\s*;", main_css)
    if not names:
        sys.exit('build: no @import found in css/main.css')
    raw = '\n'.join((ROOT / 'css' / name).read_text() for name in names)
    if '@import' in raw:
        sys.exit('build: nested @import in a bundled stylesheet')
    css = minify_css(raw)
    digest = hashlib.sha256(css.encode()).hexdigest()[:10]
    return f'site.{digest}.css', css


def hash_js_modules(js_dir):
    """Content-hash js/*.js files in dependency order, rewriting relative imports."""
    (js_dir / 'loader.js').unlink(missing_ok=True)
    sources = {p.name: p.read_text() for p in sorted(js_dir.glob('*.js'))}

    # Find internal js dependencies per file (static imports, dynamic import(), MODEL_SRC)
    dep_re = re.compile(r"""(?:from\s+|import\s*\(\s*)(['"])\./([a-z0-9_-]+\.js)\1""")
    model_re = re.compile(r"""(['"])\.\/js\/(asl_model\.js)\1""")

    deps = {}
    for name, src in sources.items():
        found = set(m.group(2) for m in dep_re.finditer(src))
        found |= set(m.group(2) for m in model_re.finditer(src))
        deps[name] = {d for d in found if d in sources and d != name}

    # Topological sort (leaves first) so parent hashes reflect rewritten child hashes
    order, visited, path = [], set(), []

    def visit(n):
        if n in path:   # a loop can't be hashed: one file would keep asking for the other's old name
            sys.exit('build: import cycle ' + ' -> '.join(path[path.index(n):] + [n]))
        if n in visited:
            return
        visited.add(n)
        path.append(n)
        for d in sorted(deps[n]):
            visit(d)
        path.pop()
        order.append(n)

    for n in sorted(sources):
        visit(n)

    hashed = {}
    for name in order:
        src = sources[name]
        for dep, new_dep in hashed.items():
            src = src.replace(f"'./{dep}'", f"'./{new_dep}'")
            src = src.replace(f'"./{dep}"', f'"./{new_dep}"')
            src = src.replace(f"'./js/{dep}'", f"'./js/{new_dep}'")
            src = src.replace(f'"./js/{dep}"', f'"./js/{new_dep}"')
        digest = hashlib.sha256(src.encode()).hexdigest()[:10]
        stem = name[:-3]
        new_name = f'{stem}.{digest}.js'
        hashed[name] = new_name
        (js_dir / name).unlink()
        (js_dir / new_name).write_text(src)

    # Every internal import must now point at a hashed file
    for new_name in hashed.values():
        left = dep_re.findall((js_dir / new_name).read_text())
        stale = [d for _, d in left if d in sources]
        if stale:
            sys.exit(f'build: {new_name} still imports unhashed {stale}')
    return hashed


def check_record():
    """The counts written into the copy must match the tracklist (see dev/ADDING-A-TRACK.md)."""
    html = {p.stem: p.read_text() for p in (ROOT / 'html').glob('*.html')}
    tl = html['tracks']
    rows = re.findall(r'<a class="trk" id="trk-([ab]\d)"[^>]*>.*?<span class="len mono">(\d+) min</span>', tl)
    problems = []
    sides = {s: [(i, int(m)) for i, m in rows if i[0] == s] for s in 'ab'}
    ids = [i for i, _ in rows]
    for s, tracks in sides.items():
        want = [f'{s}{k}' for k in range(1, len(tracks) + 1)]
        if [i for i, _ in tracks] != want:
            problems.append(f'side {s.upper()} is numbered {[i for i, _ in tracks]}, expected {want}')
        n, mins = len(tracks), sum(m for _, m in tracks)
        lbl = re.search(rf'<p class="side-lbl mono">SIDE {s.upper()} · .*? (\d+) MIN', tl)
        if not lbl or int(lbl.group(1)) != mins:
            problems.append(f'tracks.html: Side {s.upper()} label should say {mins} MIN (the sum of its track lengths)')
        for page, pat in (('cover', rf'Side {s.upper()} · [^<,]*, (\d+) tracks'),
                          ('back', rf'<dt>Side {s.upper()}</dt><dd>(\d+) tracks')):
            m = re.search(pat, html[page])
            if not m or int(m.group(1)) != n:
                problems.append(f'{page}.html: Side {s.upper()} should say {n} tracks')
    # The cover's hype sticker quotes each hit as its track's result line has it
    for tid, num, words in re.findall(r'<a class="[ab]" href="#notes-([ab]\d)" data-track="\1"><b class="disp">([^<]+)</b><span>([^<]+)</span>', html['cover']):
        tr = re.search(rf'id="trk-{tid}".*?<span class="tr">([^<]+)</span>', tl)
        if not tr or f'{num} {words}' not in tr.group(1):
            problems.append(f'cover.html: the sticker\'s "{num} {words}" should match {tid.upper()}\'s result line on the tracklist')
    # The hidden track comes straight after Side B's last track
    hid = f'{len(sides["b"]) + 1:02d}'
    if not re.search(rf'class="hidden-track"><a [^>]*><span class="n mono">{hid}</span>', tl):
        problems.append(f'tracks.html: the hidden track should be numbered {hid}')
    if f'SIDE B · {hid} · HIDDEN TRACK' not in html['bonus']:
        problems.append(f'bonus.html: the kicker should read SIDE B · {hid} · HIDDEN TRACK')
    # Personnel: each section's count, the total, and search's "Personnel · N tools"
    secs = re.findall(r'<h3>[^<]*<span>(\d+)</span></h3>\s*<p>(.*?)</p></section>', html['personnel'], re.S)
    tools = 0
    for want, body in secs:
        have = body.count('<span class="tool')
        tools += have
        if have != int(want):
            problems.append(f'personnel.html: a section says {want} tools but lists {have}')
    if f'<p class="intro">{tools} tools in {len(secs)} sections.</p>' not in html['personnel']:
        problems.append(f'personnel.html: the intro should say {tools} tools in {len(secs)} sections')
    if f"Personnel · {tools} tools" not in (ROOT / 'js' / 'search.js').read_text():
        problems.append(f'js/search.js: the Personnel entry should say {tools} tools')
    # Every track has liner notes and a search entry; every link to a track points at a real one
    search = (ROOT / 'js' / 'search.js').read_text()
    for i in ids:
        if f'id="notes-{i}"' not in tl:
            problems.append(f'tracks.html: {i.upper()} has no liner notes (id="notes-{i}")')
        if f"code: '{i.upper()}'" not in search:
            problems.append(f'js/search.js: no search entry for {i.upper()}')
    for page, src in html.items():
        for ref in sorted(set(re.findall(r'data-(?:track|open)="([ab]\d)"', src)) - set(ids)):
            problems.append(f'{page}.html links to {ref.upper()}, which isn\'t on the tracklist')
    # Each full case: on the tracklist, opened from its notes, with a preview card and a sitemap entry
    sitemap = (ROOT / 'sitemap.xml').read_text()
    for cid in re.findall(r'<article class="case" id="case-([ab]\d)"', html['overlays']):
        if f'data-open="{cid}"' not in tl:
            problems.append(f'{cid.upper()} has a full case but its liner notes have no "Open the gatefold" link')
        if not (ROOT / 'assets' / 'img' / 'og' / f'{cid}.png').exists():
            problems.append(f'no preview card assets/img/og/{cid}.png (run python3 dev/make_cards.py)')
        if f'{SITE}/{cid}/' not in sitemap:
            problems.append(f'sitemap.xml: add {SITE}/{cid}/')
    if problems:
        sys.exit('build: the record is out of step:\n  - ' + '\n  - '.join(problems))


def singles(bundle_name):
    """One page per full case, from the gatefold's <article class="case"> blocks."""
    src = (ROOT / 'html' / 'overlays.html').read_text()
    tpl = (ROOT / 'html' / 'single.html').read_text()
    arts = re.findall(r'(<article class="case" id="case-([a-z]\d)"[^>]*>.*?</article>)', src, re.S)
    if not arts:
        sys.exit('build: no cases found in html/overlays.html')
    meta = []
    for html, cid in arts:
        # On its own page the case title is the page's one <h1> (it's an <h2> inside the gatefold)
        html = re.sub(r'<h2([^>]*)>(.*?)</h2>', r'<h1\1>\2</h1>', html, count=1, flags=re.S)
        # Taken from HTML attributes, so already escaped for both text and attributes
        title = re.search(r'data-title="([^"]*)"', html).group(1)
        sub = re.search(r'data-sub="([^"]*)"', html).group(1)
        meta.append((cid, title, sub, html))
    for i, (cid, title, sub, html) in enumerate(meta):
        prev = meta[i - 1] if i > 0 else None
        nxt = meta[i + 1] if i + 1 < len(meta) else None
        link = lambda m, arrow_left: (
            f'<a class="ghost mono" href="../{m[0]}/">{"← " if arrow_left else ""}{m[0].upper()} · {m[1]}{"" if arrow_left else " →"}</a>'
            if m else '<span></span>')
        page = (tpl.replace('{{id}}', cid)
                   .replace('{{title}}', title)
                   .replace('{{sub}}', sub)
                   .replace('{{css}}', bundle_name)
                   .replace('{{site}}', SITE)
                   .replace('{{prev}}', link(prev, True))
                   .replace('{{next}}', link(nxt, False))
                   .replace('{{case}}', html))
        if '{{' in page:
            sys.exit(f'build: unfilled placeholder in single page {cid}')
        (OUT / cid).mkdir()
        (OUT / cid / 'index.html').write_text(page)
    return [m[0] for m in meta]


def main():
    check_record()
    frags = fragments()
    page = (ROOT / 'index.html').read_text()
    for frag_id, src in frags:
        page = replace_placeholder(page, frag_id, (ROOT / src).read_text())
    if 'id="frag-' in page:
        sys.exit('build: a placeholder was left unfilled')

    bundle_name, bundle_css = css_bundle()
    link = '<link rel="stylesheet" href="css/main.css">'
    if page.count(link) != 1:
        sys.exit('build: stylesheet link not found in index.html')
    page = page.replace(link, f'<link rel="stylesheet" href="css/{bundle_name}">')

    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    for item in ROOT.iterdir():
        if item.name in EXCLUDE:
            continue
        dest = OUT / item.name
        if item.is_dir():
            shutil.copytree(item, dest, ignore=shutil.ignore_patterns('.DS_Store', 'me.png'))   # me.png: the original photo; the page uses me.jpg
        else:
            shutil.copy2(item, dest)

    for sheet in (OUT / 'css').glob('*.css'):   # only the bundle is served
        sheet.unlink()
    (OUT / 'css' / bundle_name).write_text(bundle_css)

    hashed_js = hash_js_modules(OUT / 'js')

    # Drop loader.js (unneeded in static HTML) and point main.js at its hashed file
    page = re.sub(r'\s*<script src="js/loader\.js"></script>', '', page)
    main_tag = '<script type="module" src="js/main.js"></script>'
    if page.count(main_tag) != 1:
        sys.exit('build: main.js module script tag not found in index.html')
    page = page.replace(main_tag, f'<script type="module" src="js/{hashed_js["main.js"]}"></script>')

    # Preload eager ES modules to eliminate the 2-level module waterfall
    preloads = '\n    '.join(
        f'<link rel="modulepreload" href="js/{hashed_js[m]}">'
        for m in sorted(EAGER_MODULES) if m in hashed_js
    )
    page = page.replace('</head>', f'    {preloads}\n</head>', 1)

    (OUT / 'index.html').write_text(page)
    built = singles(bundle_name)
    (OUT / '.nojekyll').write_text('')   # serve files as-is (no Jekyll processing)
    print(f'build: wrote {OUT.relative_to(ROOT)}/ — {len(frags)} sections inlined, '
          f'CSS bundled as css/{bundle_name} ({len(bundle_css)} B), {len(hashed_js)} JS modules hashed, '
          f'singles: {", ".join("/" + c + "/" for c in built)}')


if __name__ == '__main__':
    main()
