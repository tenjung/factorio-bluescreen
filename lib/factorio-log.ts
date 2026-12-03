import { join } from "node:path";

export function factorioLogPath(root = process.env.FACTORIO_SERVER_DIR) {
  if (!root) throw new Error("Missing dedicated server directory");
  return join(root, "logs/factorio-server.log");
}

export const connectionError =
  /(?:connection (?:request )?(?:timed out|rejected)|(?:failed|unable) to (?:connect|establish connection)|disconnecting.*(?:timeout|timed out)|\b(?:version|mod) mismatch\b)/i;

export function summarizeOperations(
  lines: string[],
  saves: { name: string; modified: string }[] | null,
) {
  let started: { name: string; seconds: number } | undefined;
  let lastSave: { modified: string | null; durationMs: number | null } | null =
    null;
  let connectionErrors = 0;
  for (const line of lines) {
    if (line.includes("[CHAT]")) continue;
    if (line.includes("Starting RCON interface")) {
      started = undefined;
      connectionErrors = 0;
    }
    if (connectionError.test(line)) connectionErrors++;
    const save = /^\s*(\d+\.\d+) .*Saving (?:to |game as |map as )(.+?)(?: \([^)]*\))?\.?$/.exec(line);
    if (save) started = { name: save[2], seconds: Number(save[1]) };
    const done = /^\s*(\d+\.\d+) .*Saving finished\s*$/.exec(line);
    if (!done || !started) continue;
    const elapsed = Number(done[1]) - started.seconds;
    const name = started.name.split("/").at(-1) ?? "";
    const zip = name.endsWith(".zip") ? name : `${name}.zip`;
    lastSave = {
      modified: saves?.find((file) => file.name === zip)?.modified ?? null,
      durationMs: elapsed >= 0 ? Math.round(elapsed * 1000) : null,
    };
    started = undefined;
  }
  return { lastSave, connectionErrors };
}
