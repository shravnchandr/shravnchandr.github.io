#!/usr/bin/env python3
"""Build the deployed site: index.html with every html/*.html section written in.

The repo's index.html keeps empty <div id="frag-…"> placeholders, and js/loader.js
fills them at runtime — that's what you get locally with `python3 -m http.server`,
so editing a partial and refreshing still works with no build. For deployment,
this script:
  1. Inlines every html/*.html partial into index.html (fully static HTML).
  2. Strips js/loader.js from the built page (main.js defaults to resolved).
  3. Bundles & minifies css/main.css @imports (excluding skeleton.css) into one
     content-hashed file: css/site.<hash>.css.
  4. Content-hashes js/*.js modules (rewriting internal relative imports) and
     adds <link rel="modulepreload"> for eager modules.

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
EXCLUDE = {'.git', '.github', '_site', 'dev', 'html', 'LinkedIn', 'README.md',
           'CLAUDE.md', '.gitignore', 'resumes', 'NYC Maps', '.DS_Store'}

# Modules loaded eagerly by js/main.js (preloaded in <head> to flatten the waterfall)
EAGER_MODULES = {'theme.js', 'nav.js', 'scroll.js', 'asl.js', 'demo.js',
                 'a11y.js', 'layout.js', 'reveal.js', 'utils.js'}


def fragments():
    """The section list, read from js/loader.js so there's one source of truth."""
    src = (ROOT / 'js' / 'loader.js').read_text()
    pairs = re.findall(r"id:\s*'(frag-[a-z0-9-]+)',\s*src:\s*'(html/[a-z0-9_-]+\.html)'", src)
    if not pairs:
        sys.exit('build: no FRAGMENTS found in js/loader.js')
    return pairs


def replace_placeholder(page, frag_id, html):
    """Replace <div id="frag-…">…</div> (skeleton included) with the section HTML."""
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
    """css/main.css's @imports (minus skeleton.css), concatenated and minified."""
    main_css = (ROOT / 'css' / 'main.css').read_text()
    names = re.findall(r"@import\s+'([^'?]+)'\s*;", main_css)
    if not names:
        sys.exit('build: no @import found in css/main.css')
    # Built index.html has no skeleton placeholders, so skeleton.css is dead in prod
    prod_names = [n for n in names if n != 'skeleton.css']
    raw = '\n'.join((ROOT / 'css' / name).read_text() for name in prod_names)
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
    dep_re = re.compile(r"""(?:from\s+|import\s*\(\s*|['"]\./js/)(['"]?)\.\/([a-z0-9_-]+\.js)\1""")
    model_re = re.compile(r"""(['"])\.\/js\/(asl_model\.js)\1""")

    deps = {}
    for name, src in sources.items():
        found = set(m.group(2) for m in dep_re.finditer(src))
        found |= set(m.group(2) for m in model_re.finditer(src))
        deps[name] = {d for d in found if d in sources and d != name}

    # Topological sort (leaves first) so parent hashes reflect rewritten child hashes
    order, visited = [], set()

    def visit(n):
        if n in visited:
            return
        visited.add(n)
        for d in sorted(deps[n]):
            visit(d)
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

    return hashed


def main():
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
            shutil.copytree(item, dest, ignore=shutil.ignore_patterns('.DS_Store'))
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
    (OUT / '.nojekyll').write_text('')   # serve files as-is (no Jekyll processing)
    print(f'build: wrote {OUT.relative_to(ROOT)}/ — {len(frags)} sections inlined, '
          f'CSS bundled as css/{bundle_name} ({len(bundle_css)} B), {len(hashed_js)} JS modules hashed')


if __name__ == '__main__':
    main()
