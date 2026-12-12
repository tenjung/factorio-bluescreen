import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, writeFile, rm, appendFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { onlineCount, watchJoins, saveCompletion } from '../scripts/factorio-maprenderer/nightly.mjs';

async function load(entry) {
  const result = await build({entryPoints:[entry], bundle:true, platform:'node', format:'esm', write:false});
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
}
const {factorioMapGeneration} = await load('lib/factorio-map-generation.ts');
const url = 'http://localhost/api/server-status?view=map-generation';
const post = action => factorioMapGeneration(new Request(url, {method:'POST', body:JSON.stringify({action})}));

test('unknown player counts fail closed; known online players are counted', () => {
  assert.equal(onlineCount('Online players (0):'),0);
  assert.equal(onlineCount('Online players (2):\nAlice\nBob'),2);
  assert.throws(()=>onlineCount('RCON unavailable'));
});

test('joining cancels rendering using file events without player polling', async () => {
  const dir = await mkdtemp(join(tmpdir(),'map-join-'));
  const path = join(dir,'server.log');
  await writeFile(path,'initial\n');
  let watcher;
  const deadline = AbortSignal.timeout(3000);
  try {
    const joined = new Promise((resolve,reject)=>{
      deadline.addEventListener('abort',()=>reject(new Error('event missing')), {once:true});
      watcher = watchJoins(path,resolve);
    });
    await appendFile(path,'2026-12-12 21:00:00 [JOIN] test joined the game\n');
    assert.match(await joined,/Player joined/);
  } finally { watcher?.close(); await rm(dir,{recursive:true,force:true}); }
});

test('background job rejects duplicates and delivers completion through SSE', async () => {
  const dir = await mkdtemp(join(tmpdir(),'map-worker-'));
  const previous = process.env.FACTORIO_MAP_ROOT;
  process.env.FACTORIO_MAP_ROOT = dir;
  let reader;
  try {
    await writeFile(join(dir,'nightly.mjs'), `setTimeout(()=>console.log('MAP_RESULT '+JSON.stringify({state:'succeeded',message:'test complete'})),300);`);
    assert.equal((await post('invalid')).status,400);
    assert.equal((await post('generate')).status,202);
    assert.equal((await post('generate')).status,409);
    const stream = await factorioMapGeneration(new Request(url+'&stream=1'));
    reader = stream.body.getReader();
    assert.match(new TextDecoder().decode((await reader.read()).value),/"state":"running"/);
    assert.match(new TextDecoder().decode((await reader.read()).value),/"state":"succeeded"/);
    const result = await (await factorioMapGeneration(new Request(url))).json();
    assert.equal(result.message,'test complete');
  } finally {
    await reader?.cancel();
    if(previous===undefined) delete process.env.FACTORIO_MAP_ROOT; else process.env.FACTORIO_MAP_ROOT=previous;
    await rm(dir,{recursive:true,force:true});
  }
});

test('admin authentication rejects map generation before starting work', async () => {
  const api = await load('app/api/server-status/route.ts');
  const previous = process.env.FACTORIO_SETTINGS_PASSWORD;
  process.env.FACTORIO_SETTINGS_PASSWORD='test-private-password';
  try {
    const request = new Request(url,{method:'POST',headers:{'origin':'http://localhost','host':'localhost','content-type':'application/json'},body:JSON.stringify({action:'generate'})});
    assert.equal((await api.POST(request)).status,401);
    const previousVercel=process.env.VERCEL_ENV;
    try { process.env.VERCEL_ENV='production'; assert.equal((await api.POST(request)).status,405); }
    finally { if(previousVercel===undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV=previousVercel; }
  } finally { if(previous===undefined) delete process.env.FACTORIO_SETTINGS_PASSWORD; else process.env.FACTORIO_SETTINGS_PASSWORD=previous; }
});


test('manual render requires the requested save to start and finish, ignoring chat and other saves', () => {
  const saved=saveCompletion('web-map-test');
  assert.equal(saved(['  1.000 Info AppManagerStates.cpp: Saving finished']),false);
  assert.equal(saved(['2026-12-12 [CHAT] player: 1.001 Saving game as /saves/web-map-test.zip']),false);
  assert.equal(saved(['  2.000 Info AppManager.cpp: Saving game as /saves/_autosave1.zip','  2.100 Info AppManagerStates.cpp: Saving finished']),false);
  assert.equal(saved(['  3.000 Info AppManager.cpp: Saving game as /saves/web-map-test.zip']),false);
  assert.equal(saved(['  3.100 Info AppManagerStates.cpp: Saving finished']),true);
});
