import { spawn } from "node:child_process";
import { openSync, closeSync } from "node:fs";
import { join } from "node:path";
import { reserveFactorioOperation } from "./factorio-switch";
import { chatStreamHeaders } from "./factorio-chat-stream";

type Job = {
  state: "idle" | "running" | "succeeded" | "skipped" | "failed";
  message: string;
  startedAt?: string;
};
let job: Job = { state: "idle", message: "접속자가 없을 때 현재 상태를 저장하고 지도를 생성합니다." };
const listeners = new Set<(job: Job) => void>();
function update(next: Job) {
  job = next;
  for (const listener of listeners) listener(job);
}

function stream(request: Request) {
  const encoder = new TextEncoder();
  let cleanup = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (snapshot: Job) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(snapshot)}\n\n`));
      const close = () => { cleanup(); controller.close(); };
      const heartbeat = setInterval(() => controller.enqueue(encoder.encode(": keepalive\n\n")), 15000);
      const deadline = setTimeout(close, 45000);
      cleanup = () => {
        clearInterval(heartbeat);
        clearTimeout(deadline);
        listeners.delete(send);
        request.signal.removeEventListener("abort", close);
      };
      listeners.add(send);
      request.signal.addEventListener("abort", close, { once: true });
      send(job);
      if (request.signal.aborted) close();
    },
    cancel() { cleanup(); },
  });
  return new Response(body, { headers: chatStreamHeaders });
}

export async function factorioMapGeneration(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (request.method === "GET")
    return new URL(request.url).searchParams.get("stream") === "1"
      ? stream(request)
      : Response.json(job, { headers });
  const input = await request.json();
  if (input?.action !== "generate")
    return Response.json({ error: "invalid_action" }, { status: 400, headers });
  const release = job.state === "running" ? null : reserveFactorioOperation();
  if (!release)
    return Response.json({ error: "busy" }, { status: 409, headers });
  const startedAt = new Date().toISOString();
  update({ state: "running", message: "접속자를 확인하고 현재 저장본으로 지도를 생성하고 있습니다.", startedAt });
  try {
    const root = process.env.FACTORIO_MAP_ROOT ?? "/Volumes/External2TB/factorio-maprenderer";
    const log = openSync(join(root, "manual.log"), "a", 0o600);
    let child;
    try {
      child = spawn(process.execPath, [join(root, "nightly.mjs"), "--manual"], {
        cwd: root, stdio: ["ignore", "pipe", log],
      });
    } finally { closeSync(log); }
    let output = "";
    child.stdout!.on("data", (data: Buffer) => { output = (output + data.toString()).slice(-65536); });
    let finished = false;
    const finish = (code: number | null) => {
      if (finished) return;
      finished = true;
      let result: Job = { state: "failed", message: "지도 생성에 실패했습니다. 기존 지도를 유지합니다.", startedAt };
      const payload = output.split("\n").findLast(line => line.startsWith("MAP_RESULT "));
      if (payload) {
        try {
          const parsed = JSON.parse(payload.slice(11));
          if (["succeeded", "skipped", "failed"].includes(parsed.state) && typeof parsed.message === "string")
            result = { state: code === 0 ? parsed.state : "failed", message: parsed.message, startedAt };
        } catch { /* Invalid worker output remains an explicit failure. */ }
      }
      release();
      update(result);
    };
    child.once("error", () => finish(null));
    child.once("close", finish);
    return Response.json(job, { status: 202, headers });
  } catch {
    release();
    update({ state: "failed", message: "지도 생성기를 실행하지 못했습니다.", startedAt });
    return Response.json(job, { status: 503, headers });
  }
}
