import { watch, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function onlineCount(reply) {
  const match = /^Online players \((\d+)\):/m.exec(reply);
  if (!match) throw new Error('Cannot establish online player count; refusing to render.');
  return Number(match[1]);
}

export function watchJoins(logPath, abort) {
  let offset = readFileSync(logPath).length;
  let pending = '';
  const watcher = watch(logPath, (event) => {
    if (event === 'rename') return abort('Server log replaced during rendering.');
    try {
      const data = readFileSync(logPath);
      if (data.length < offset) return abort('Server log truncated during rendering.');
      pending += data.subarray(offset).toString('utf8');
      offset = data.length;
      const lines = pending.split('\n');
      pending = lines.pop();
      if (lines.some(line => /\[JOIN\]|processed PlayerJoinGame/.test(line))) abort('Player joined; rendering cancelled.');
    } catch (error) { abort(error.message); }
  });
  watcher.on('error', error => abort(error.message));
  return watcher;
}

export async function main() {
  const root = '/Volumes/External2TB/factorio-mapshot';
  const server = '/Volumes/External2TB/factorio-server';
  const date = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Seoul', year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const statePath = join(root, 'nightly-state.json');
  if (existsSync(statePath) && JSON.parse(readFileSync(statePath, 'utf8')).date === date) {
    console.log('Skipped: already generated today (Asia/Seoul).'); return;
  }
  let child;
  let cancelled = false;
  const watcher = watchJoins(join(server, 'logs/factorio-server.log'), reason => {
    cancelled = true;
    console.log(reason);
    if (child?.pid) {
      try { process.kill(-child.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
    }
  });
  try {
    const reply = execFileSync('/opt/homebrew/bin/python3', [join(server,'rcon.py'),join(server,'config/rcon-password'),'/players online'], {encoding:'utf8',timeout:15000});
    const count = onlineCount(reply);
    if (count || cancelled || process.argv.includes('--check')) {
      console.log(count ? `Skipped: ${count} player(s) online.` : 'Preflight passed: no players online. No render requested.'); return;
    }
    child = spawn('/opt/homebrew/bin/python3', [join(root,'refresh.py')], {cwd:root,detached:true,stdio:'inherit'});
    const code = await new Promise((resolve,reject) => { child.once('error',reject);child.once('exit',resolve); });
    if (cancelled) { console.log('Previous published map preserved.'); return; }
    if (code !== 0) throw new Error(`Mapshot generation failed (exit ${code}).`);
    const temporary = statePath+'.tmp';
    writeFileSync(temporary, JSON.stringify({date,completedAt:new Date().toISOString()}));
    renameSync(temporary,statePath);
    console.log('Daily map generated and old generated images removed.');
  } finally { watcher.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error => {console.error(error.message);process.exitCode=1;});
