#!/usr/bin/env python3
"""Render the link-preview cards and icons from dev/cards.html with headless Chrome.

    python3 dev/make_cards.py        # writes assets/img/og/*.png, apple-touch-icon.png, favicon.ico

Re-run after changing a case's title, subtitle or results in html/overlays.html, so its
single's preview (/a1/ …) matches. Needs Google Chrome (set CHROME=/path/to/chrome if it
isn't in the usual place). Standard library only. Outputs are committed; the build doesn't run this.
"""
import http.server
import os
import re
import shutil
import socketserver
import struct
import subprocess
import sys
import tempfile
import threading
from functools import partial
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OG = ROOT / 'assets' / 'img' / 'og'
CHROME = os.environ.get('CHROME') or next(
    (p for p in ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
                 shutil.which('google-chrome') or '', shutil.which('chromium') or ''] if p and Path(p).exists()), None)

# (query, width, height, output)
CARDS = [('card=record', 1200, 630, OG / 'record.png')]
CARDS += [(f'card={c}', 1200, 630, OG / f'{c}.png') for c in re.findall(r'<article class="case" id="case-([ab]\d)"', (ROOT / 'html' / 'overlays.html').read_text())]
CARDS += [('card=cover', 512, 512, OG / 'cover-512.png'),
          ('card=icon&s=180', 180, 180, ROOT / 'apple-touch-icon.png')]


def shoot(port, query, w, h, out):
    out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([CHROME, '--headless=new', '--hide-scrollbars', f'--window-size={w},{h}',
                    '--virtual-time-budget=6000', f'--screenshot={out}',
                    f'http://127.0.0.1:{port}/dev/cards.html?{query}'],
                   check=True, capture_output=True)
    if out.is_relative_to(ROOT):
        print('wrote', out.relative_to(ROOT))


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def ico_from_png(png_path, ico_path, size):
    """A one-image .ico that wraps a PNG (supported by every current browser)."""
    data = png_path.read_bytes()
    header = struct.pack('<HHH', 0, 1, 1)
    entry = struct.pack('<BBBBHHII', size % 256, size % 256, 0, 0, 1, 32, len(data), 6 + 16)
    ico_path.write_bytes(header + entry + data)
    print('wrote', ico_path.relative_to(ROOT))


def main():
    if not CHROME:
        sys.exit('make_cards: Chrome not found (set CHROME=/path/to/chrome)')
    handler = partial(Quiet, directory=str(ROOT))
    with socketserver.TCPServer(('127.0.0.1', 0), handler) as httpd:
        port = httpd.server_address[1]
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        for query, w, h, out in CARDS:
            shoot(port, query, w, h, out)
        with tempfile.TemporaryDirectory() as tmp:
            png = Path(tmp) / 'icon48.png'
            shoot(port, 'card=icon&s=48&bg=transparent', 48, 48, png)
            ico_from_png(png, ROOT / 'favicon.ico', 48)
        httpd.shutdown()


if __name__ == '__main__':
    main()
