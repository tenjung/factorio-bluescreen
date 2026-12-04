"""Publish only static map files under an immutable generation URL."""
from pathlib import Path
import json
import re
import shutil

def prepare(output: Path, release: Path, version: str):
    metadata = output / 'map-data.js'
    text = metadata.read_text()
    data = json.loads(text.removeprefix('window.MAP_DATA = ').strip().removesuffix(';'))
    if not data.get('surfaces') or not list(output.rglob('*.png')):
        raise RuntimeError('Incomplete map output; previous map retained.')
    target = release / ('d-' + version)
    shutil.copytree(output, target)
    index = target / 'index.html'
    html = index.read_text()
    # No backend, RCON, update requests or render-status polling on the public map.
    for script in ('render.js', 'source.js', 'server.js', 'update.js'):
        html = re.sub(r'\s*<script src="' + re.escape(script) + r'"></script>', '', html)
    # The viewer fills its window; keep narrow embeds from scrolling sideways.
    html = html.replace('</head>', '<style>html{overflow:hidden}</style></head>', 1)
    index.write_text(html)
    (release / 'index.html').write_text(
        '<!doctype html><meta charset="utf-8"><title>공장 지도</title>'
        '<script>location.replace("./d-' + version + '/index.html"+location.hash)</script>'
        '<a href="./d-' + version + '/index.html">지도 열기</a>')
    return data
