import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, appendFile, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { build } from "esbuild";

async function load(entry) {
  const result = await build({
    entryPoints: [entry], bundle: true, platform: "node", format: "esm", write: false,
  });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`);
}

const { summarizeOperations } = await load("lib/factorio-log.ts");
const { createFactorioLogStream } = await load("lib/factorio-chat-stream.ts");

test("save timing supports current and previous Factorio log formats", () => {
  for (const start of [
    "  16.855 Info AppManager.cpp:424: Saving game as /Volumes/External2TB/factorio-server/data/saves/_autosave1.zip",
    "  16.855 Info MainLoop.cpp:447: Saving map as /Volumes/External2TB/factorio-server/data/saves/_autosave1.zip",
    "16.855 Info AsyncScenarioSaver.cpp: Saving to _autosave1 (blocking).",
  ]) {
    assert.deepEqual(summarizeOperations([
      start, "  17.375 Info AppManagerStates.cpp:2131: Saving finished",
    ], [{ name: "_autosave1.zip", modified: "2026-12-04T00:00:00Z" }]).lastSave,
    { modified: "2026-12-04T00:00:00Z", durationMs: 520 });
  }
});

test("incomplete saves and chat messages do not produce completed save metrics", () => {
  assert.equal(summarizeOperations([
    "  16.855 Info AppManager.cpp:424: Saving game as world.zip",
    "2026-12-04 09:00:00 [CHAT] user: 17.375 Saving finished",
  ], null).lastSave, null);
});

test("SSE observes log writes in the configured server root", async () => {
  const root = await mkdtemp(join(tmpdir(), "factorio-log-"));
  const previous = process.env.FACTORIO_SERVER_DIR;
  const abort = new AbortController();
  let reader;
  try {
    await mkdir(join(root, "logs"));
    const path = join(root, "logs/factorio-server.log");
    await writeFile(path, "initial\n");
    process.env.FACTORIO_SERVER_DIR = root;
    let loads = 0;
    const stream = createFactorioLogStream(
      lines => lines.filter(line => line && !line.includes("RCON")),
      lines => { loads++; return lines; },
    );
    reader = stream(new Request("http://localhost/", { signal: abort.signal })).body.getReader();
    const nextData = async () => {
      const deadline = setTimeout(() => abort.abort(), 4000);
      try {
        while (true) {
          const result = await reader.read();
          assert.equal(result.done, false, "stream ended before log update");
          const text = new TextDecoder().decode(result.value);
          const data = /^data: (.+)$/m.exec(text);
          if (data) return JSON.parse(data[1]);
        }
      } finally { clearTimeout(deadline); }
    };
    assert.deepEqual(await nextData(), ["initial"]);
    await appendFile(path, "RCON connection\n");
    await delay(500);
    assert.equal(loads, 1, "unrelated log writes must not reload status");
    await appendFile(path, "new log event\n");
    assert.deepEqual(await nextData(), ["initial", "new log event"]);
    await rename(path, `${path}.previous`);
    await writeFile(path, "server restarted\n");
    assert.deepEqual(await nextData(), ["server restarted"]);
  } finally {
    abort.abort();
    await reader?.cancel();
    if (previous === undefined) delete process.env.FACTORIO_SERVER_DIR;
    else process.env.FACTORIO_SERVER_DIR = previous;
    await rm(root, { recursive: true, force: true });
  }
});
