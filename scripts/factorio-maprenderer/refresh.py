#!/opt/homebrew/bin/python3
"""Extract a read-only latest-save copy; validate, then publish atomically."""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import fcntl
import hashlib
import json
import os
import shutil
import subprocess
import uuid
from prepare import prepare

root = Path(os.environ.get('FACTORIO_MAP_ROOT', '/Volumes/External2TB/factorio-maprenderer')).resolve()
server = Path('/Volumes/External2TB/factorio-server')
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

import sys
with (root / 'refresh.lock').open('w') as lock:
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print('Another refresh is running; skipped.')
        sys.exit(75)
    version = uuid.uuid4().hex
    run = root / 'runs' / version
    run.mkdir(parents=True)
    saves = (server / 'data/saves').resolve()
    requested = os.environ.get('FACTORIO_MAP_SOURCE')
    source = Path(requested).resolve() if requested else max(saves.glob('*.zip'), key=lambda p: p.stat().st_mtime_ns)
    if source.parent != saves or source.suffix != '.zip' or not source.is_file():
        raise RuntimeError('Invalid source save; previous map retained.')
    fingerprint = sha(source)
    snapshot = run / 'latest.zip'
    shutil.copy2(source, snapshot)
    if sha(snapshot) != fingerprint or sha(source) != fingerprint:
        raise RuntimeError('Save changed during copy; previous map retained.')
    snapshot.chmod(0o444)
    protected = [server / 'data/mods/mod-list.json', server / 'config/config.ini', server / 'server-settings.json']
    before = {str(path): sha(path) for path in protected}
    output = run / 'map'
    command = [str(root / 'dotnet/dotnet'), str(root / 'build/FactorioMapRenderer.dll'), str(snapshot),
        '--game', '/Volumes/External2TB/SteamLibrary/steamapps/common/Factorio/factorio.app/Contents',
        '--game-data', str(root / 'source/gamedata'), '--cache', str(root / 'cache'),
        '--output', str(output), '--max-zoom', '8']
    env = dict(os.environ, SteamAppId='427520', SteamGameId='427520', DOTNET_CLI_TELEMETRY_OPTOUT='1')
    with (root / 'refresh-render.log').open('w') as log:
        subprocess.run(command, cwd=root / 'source', env=env, stdout=log, stderr=subprocess.STDOUT, check=True)
    if sha(snapshot) != fingerprint or any(sha(Path(path)) != value for path, value in before.items()):
        raise RuntimeError('Integrity check failed; previous map retained.')
    release = root / 'releases' / version
    data = prepare(output, release, version)
    manifest = {'source': str(source), 'source_sha256': fingerprint, 'protected_hashes': before,
        'release': str(release), 'game_version': data.get('gameVersion'),
        'generated_at': datetime.now(ZoneInfo('Asia/Seoul')).isoformat()}
    link = root / ('published-' + version)
    link.symlink_to(release, target_is_directory=True)
    os.replace(link, root / 'published')
    (root / 'generation.json').write_text(json.dumps(manifest, indent=2))
    # Only managed generations and scratch runs are removed, after successful publication.
    for parent in ('releases', 'runs'):
        for old in (root / parent).iterdir():
            if old.is_dir() and not old.is_symlink() and len(old.name) == 32 and all(c in '0123456789abcdef' for c in old.name) and old.name != version:
                shutil.rmtree(old)
    # The read-only copy and duplicate scratch output are no longer needed.
    shutil.rmtree(run)
    print('Published:', release)
