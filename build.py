"""Rebuild the offline MORPHOTAXIS game from its four source files.

Usage: python build.py [--check]
No third-party packages, network access or assets are required.
"""
from pathlib import Path
import argparse
import re

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / 'experiments' / 'organisms.html'
DEST = ROOT / 'index.html'
SCRIPTS = {
    'organism-world.js': ROOT / 'experiments' / 'organism-world.js',
    '../visual.js': ROOT / 'visual.js',
    'organism-visual.js': ROOT / 'experiments' / 'organism-visual.js',
}

def build():
    seen = []
    def inline(match):
        name = match[1]
        if name not in SCRIPTS or name in seen:
            raise ValueError(f'Unexpected script: {name}')
        seen.append(name)
        source = SCRIPTS[name].read_text(encoding='utf-8')
        if re.search(r'</script', source, re.I):
            raise ValueError(f'Unsafe script boundary: {name}')
        return '<script>' + source + '</script>'
    html = re.sub(r'<script src="([^"]+)"></script>', inline, SOURCE.read_text(encoding='utf-8'))
    if seen != list(SCRIPTS) or re.search(r'<script[^>]*src=', html, re.I):
        raise ValueError('Incomplete build')
    return html.encode('utf-8')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    output = build()
    if args.check:
        if not DEST.is_file() or DEST.read_bytes() != output:
            raise SystemExit('index.html is stale; run python build.py')
        print('PASS publication matches sources')
    else:
        DEST.write_bytes(output)
        print(f'Built {DEST.name}: {len(output)} bytes')
