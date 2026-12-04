#!/opt/homebrew/bin/python3
"""Manually render a stable copy of the latest save, then atomically publish it."""
from pathlib import Path
import fcntl, hashlib, json, os, shutil, subprocess, uuid
from datetime import datetime
from zoneinfo import ZoneInfo
from prepare import prepare
root = Path(os.environ.get('MAPSHOT_ROOT', '/Volumes/External2TB/factorio-mapshot')).resolve()
server = Path('/Volumes/External2TB/factorio-server')
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
with (root/'refresh.lock').open('w') as lock:
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    source = max((server/'data/saves').glob('*.zip'), key=lambda p:p.stat().st_mtime_ns)
    fingerprint = sha(source)
    snapshot = root/'data/saves/bluescreen.zip'
    temporary = snapshot.with_suffix(".copying.zip")
    shutil.copy2(source, temporary)
    os.replace(temporary, snapshot)
    if sha(snapshot) != fingerprint or sha(source) != fingerprint:
        raise SystemExit('Save changed during copy; run again after saving finishes.')
    snapshot.chmod(0o444)
    mod_list = server/'data/mods/mod-list.json'
    mod_hash = sha(mod_list)
    shutil.copy2(mod_list, root/'data/mods/mod-list.json')
    run = uuid.uuid4().hex
    prefix = 'runs/'+run+'/'
    env = dict(os.environ, SteamAppId='427520', SteamGameId='427520')
    cmd = [str(root/'mapshot'), 'render', 'bluescreen', '--factorio_binary', str(root/'factorio-render'),
           '--factorio_datadir', str(root/'data'), '--work_dir', str(root/'work'),
           '--factorio_extra_args', '--force-graphics-preset high', '--factorio_verbose',
           '--area', 'player', '--surface', 'nauvis', '--tilemin', '16', '--tilemax', '1024',
           '--resolution', '1024', '--jpgquality', '90', '--minjpgquality', '35', '--prefix', prefix]
    with (root/'render.log').open('w') as log:
        subprocess.run(cmd, env=env, cwd=root, stdout=log, stderr=subprocess.STDOUT, check=True)
    output = root/'data/script-output'/prefix/'bluescreen'
    if not (output/'index.html').is_file() or not list(output.rglob('mapshot.json')) or not list(output.rglob('*.jpg')):
        raise SystemExit('Incomplete render; existing published map preserved.')
    if sha(snapshot) != fingerprint or sha(mod_list) != mod_hash:
        raise SystemExit('Integrity check failed; map not published.')
    prepare(output)
    staged = root/('published-'+run)
    staged.symlink_to(output, target_is_directory=True)
    os.replace(staged, root/'published')
    (root/'source-manifest.json').write_text(json.dumps({'source':str(source),'source_sha256':fingerprint,
      'operational_mod_list_sha256':mod_hash,'render_directory':str(output),
      'generated_at':datetime.now(ZoneInfo('Asia/Seoul')).isoformat()}, indent=2))
    # Delete only our generated image trees, after successful publication.
    runs = root/'data/script-output/runs'
    for old in runs.iterdir():
        if old.is_dir() and not old.is_symlink() and len(old.name) == 32 and all(c in '0123456789abcdef' for c in old.name) and old.name != run:
            shutil.rmtree(old)
    initial = root/'data/script-output/mapshot'
    if initial.is_dir() and not initial.is_symlink():
        shutil.rmtree(initial)
    print('Published:', output)
