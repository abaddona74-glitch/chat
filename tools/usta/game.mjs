import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { run } from "./run.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "game.ps1");
const AGAIN_MS = 60_000;

/** The program that fills the screen, or null. When it can't be told, work goes on. */
export async function gameOn(config) {
  // Tests say it by a file.
  if (config.gameFile) return fs.existsSync(config.gameFile) ? "sinov" : null;
  if (process.platform !== "win32") return null;
  const { ok, out } = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", SCRIPT], { timeout: 30_000 });
  const ignored = config.notGames ?? [];
  return (ok && out.split(/\r?\n/).map((l) => l.trim()).find((name) => name && !ignored.includes(name))) || null;
}

/** Waits until nothing fills the screen. */
export async function untilQuiet(config, signal, log) {
  for (let told = false; ; told = true) {
    signal.throwIfAborted();
    const game = await gameOn(config);
    if (!game) return;
    if (!told) log(`to'liq ekranda ${game}, tekshiruv kutadi`);
    const until = Date.now() + (config.gameMs ?? AGAIN_MS);
    while (Date.now() < until && !signal.aborted) await new Promise((r) => setTimeout(r, 500));
  }
}
