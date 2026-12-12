import { watch, readFileSync, writeFileSync, renameSync, existsSync, appendFileSync } from 'node:fs';
import { spawn, execFile, execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';

export function onlineCount(reply) {
  const match = /^Online players \((\d+)\):/m.exec(reply);
  if (!match) throw new Error('Cannot establish online player count; refusing to render.');
  return Number(match[1]);
}

export function watchJoins(logPath, abort, onLines = () => {}) {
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
      onLines(lines);
    } catch (error) { abort(error.message); }
  });
  watcher.on('error', error => abort(error.message));
  return watcher;
}

export function saveCompletion(name) {
  let saving = false;
  return lines => {
    for (const line of lines) {
      if (/^\s*\d+\.\d+ .*Saving (game|map) as /.test(line) && line.includes(`/${name}.zip`)) saving = true;
      if (saving && /^\s*\d+\.\d+ .*Saving finished/.test(line)) return true;
    }
    return false;
  };
}

export async function main({ manual = false } = {}) {
  const root = '/Volumes/External2TB/factorio-maprenderer';
  const server = '/Volumes/External2TB/factorio-server';
  const date = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Seoul', year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const statePath = join(root, 'nightly-state.json');
  if (!manual && existsSync(statePath) && JSON.parse(readFileSync(statePath, 'utf8')).date === date) {
    console.log('Skipped: already generated today (Asia/Seoul).'); return '오늘 이미 성공한 기록이 있어 건너뜀';
  }
  let child;
  let saveName;
  let isSaved;
  let saveFinished;
  let saveFailed;
  let cancelled = false;
  const watcher = watchJoins(join(server, 'logs/factorio-server.log'), reason => {
    cancelled = true;
    saveFailed?.(new Error(reason));
    console.log(reason);
    if (child?.pid) {
      try { process.kill(-child.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
    }
  }, lines => {
    if (isSaved?.(lines)) saveFinished?.();
  });
  try {
    const reply = execFileSync('/opt/homebrew/bin/python3', [join(server,'rcon.py'),join(server,'config/rcon-password'),'/players online'], {encoding:'utf8',timeout:15000});
    const count = onlineCount(reply);
    if (count || cancelled || process.argv.includes('--check')) {
      if (count) { console.log(`Skipped: ${count} player(s) online.`); return `접속자 ${count}명이라 건너뜀${manual ? '' : ' (당일 재시도 없음)'}`; }
      if (cancelled) { console.log('Skipped: player joined during preflight.'); return '사전 확인 중 접속 감지로 건너뜀'; }
      console.log('Preflight passed: no players online. No render requested.'); return '사전 확인(--check) 통과: 접속자 0명, 렌더링 안 함';
    }
    let source;
    if (manual) {
      saveName = `web-map-${new Date().toISOString().replace(/[:.]/g, '-')}`;
      isSaved = saveCompletion(saveName);
      let timer;
      try {
        const saved = new Promise((resolve, reject) => {
          saveFinished = resolve;
          saveFailed = reject;
          timer = setTimeout(() => reject(new Error('Save completion not observed within 30 seconds.')), 30000);
        });
        await Promise.all([saved, promisify(execFile)('/opt/homebrew/bin/python3',
          [join(server,'rcon.py'), join(server,'config/rcon-password'), `/save ${saveName}`],
          {encoding:'utf8', timeout:15000})]);
        if (cancelled) throw new Error('Player joined while saving; rendering cancelled.');
        source = join(server, 'data/saves', `${saveName}.zip`);
        await promisify(execFile)('/usr/bin/unzip', ['-tq', source], {timeout:10000});
      } finally { clearTimeout(timer); saveFinished = undefined; saveFailed = undefined; }
    }
    if (cancelled) return '사전 확인 중 접속 감지로 건너뜀';
    child = spawn('/opt/homebrew/bin/python3', [join(root,'refresh.py')], {
      cwd:root, detached:true, stdio:'inherit',
      env: {...process.env, ...(source ? {FACTORIO_MAP_SOURCE:source} : {})},
    });
    const code = await new Promise((resolve,reject) => { child.once('error',reject);child.once('exit',resolve); });
    if (cancelled) { console.log('Previous published map preserved.'); return '렌더링 중 접속 감지로 중단, 기존 지도 유지'; }
    if (code === 75) { console.log('Skipped: another refresh is running.'); return '다른 갱신이 실행 중이라 건너뜀'; }
    if (code !== 0) throw new Error(`Map generation failed (exit ${code}).`);
    if (!manual) {
      const temporary = statePath+'.tmp';
      writeFileSync(temporary, JSON.stringify({date,completedAt:new Date().toISOString()}));
      renameSync(temporary,statePath);
    }
    console.log('Daily map generated and old generated images removed.');
    const generation = JSON.parse(readFileSync(join(root, 'generation.json'), 'utf8'));
    return `성공: 새 세대 ${generation.release.split('/').pop()} 게시 (게임 ${generation.game_version}, 원본 ${generation.source.split('/').pop()}), 이전 세대 정리`;
  } finally { watcher.close(); }
}

// Record each run in the repository worklog so later agent sessions (Codex, Claude) see what happened.
export function recordWorklog(result, dir = process.env.FACTORIO_WORKLOG_DIR || '/Volumes/data/Dev/factorio/docs/worklogs', manual = false) {
  const now = new Date();
  const date = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Seoul', year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const time = new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Seoul', hour:'2-digit', minute:'2-digit'}).format(now);
  const file = join(dir, `${date}.md`);
  const head = existsSync(file) ? '' : `# ${date} 작업일지\n`;
  appendFileSync(file, `${head}\n## ${manual ? '웹 수동 지도 생성 (스크립트 자동 기록)' : '새벽 지도 자동 갱신 (launchd 자동 기록)'}\n\n- ${time} KST ${manual ? '웹 지도 생성' : '\`com.factorio.maprenderer-nightly\`'} 실행 결과: ${result}\n- 로그: \`${manual ? '/Volumes/External2TB/factorio-maprenderer/manual.log' : '~/Library/Logs/factorio-maprenderer-nightly.log'}\`. 자동 기록이며 사람·에이전트가 결과를 따로 검증하지 않았다.\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const manual = process.argv.includes('--manual');
  main({manual}).then(result => ({state: result.startsWith('성공:') ? 'succeeded' : 'skipped', message: result}), error => {
    console.error(error.message);
    process.exitCode = 1;
    return {state:'failed', message:'지도 생성에 실패했습니다. 기존 지도를 유지합니다. 서버 로그를 확인하세요.'};
  }).then(result => {
    console.log('MAP_RESULT ' + JSON.stringify(result));
    try { recordWorklog(result.message, undefined, manual); }
    catch (error) { console.error('Worklog write failed:', error.message); process.exitCode = 1; }
  });
}
