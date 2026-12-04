"""Prepare the upstream 0.0.28 viewer without changing the renderer or saves."""
from pathlib import Path
import hashlib
import re

def prepare(output: Path):
    html_path = output/'index.html'
    html = html_path.read_text()
    data_match = re.search(r'"encoded_path":"(d-[0-9a-f]+)"', html)
    if not data_match:
        raise ValueError('Unsupported Mapshot data path')
    # Upstream IDs can repeat when only rendering quality changes. Use the
    # unique render directory as the version, so CDN keys never reuse old tiles.
    version = 'd-'+hashlib.sha256(str(output.resolve()).encode()).hexdigest()[:16]
    if data_match[1] != version:
        (output/data_match[1]).rename(output/version)
        html = html.replace(data_match[0], '"encoded_path":"'+version+'"')
    match = re.search(r'src="\./(viewer-[0-9a-f]+\.js)"', html)
    if not match:
        raise ValueError('Unsupported Mapshot viewer HTML')
    script = (output/match[1]).read_text()
    old = 'maxZoom:e.zoom_max+4'
    new = 'maxZoom:e.zoom_max,updateWhenZooming:!1,updateWhenIdle:!0,keepBuffer:4'
    if old in script:
        if script.count(old) != 1:
            raise ValueError('Unsupported Mapshot zoom configuration')
        script = script.replace(old, new)
    elif new not in script:
        raise ValueError('Unsupported Mapshot viewer version')
    name = 'viewer-'+hashlib.sha256(script.encode()).hexdigest()[:16]+'.js'
    (output/name).write_text(script)
    html = html.replace(match[1], name).replace('>Loading...</div>', '></div>')
    html_path.write_text(html)
