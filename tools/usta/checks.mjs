import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { copies } from "./copy.mjs";
import { run } from "./run.mjs";

const node = process.execPath;
const here = path.dirname(fileURLToPath(import.meta.url));

/** Our own CI: the checks for the parts that changed, all of them even when one fails. */
export async function check(config, files, signal) {
  const { ci } = copies(config);
  const server = path.join(ci, "apps/server");
  const desktop = path.join(ci, "apps/wails-desktop");
  const frontend = path.join(desktop, "frontend");
  const touches = (start) => files.some((file) => file.startsWith(start));
  const results = [];
  const step = async (name, command, args, options = {}) => {
    const { ok, all } = await run(command, args, { signal, ...options });
    results.push({ name, ok, log: ok ? "" : all.slice(-4000) });
    return ok;
  };

  if (touches("apps/server/")) {
    fs.rmSync(path.join(server, "dist"), { recursive: true, force: true });
    const built = await step("Server yig'ildi", node, [path.join(ci, "node_modules/typescript/bin/tsc"), "-p", "tsconfig.json"], { cwd: server });
    if (built) {
      fs.copyFileSync(path.join(server, "src/monitor.html"), path.join(server, "dist/monitor.html"));
      await step("Server ishladi", node, [path.join(here, "smoke.mjs"), ci, config.work], { env: { USTA_DATABASE_URL: config.database }, timeout: 3 * 60_000 });
    }
  }
  if (touches("apps/wails-desktop/frontend/")) {
    await step("Ilova tiplari", node, [path.join(frontend, "node_modules/typescript/bin/tsc"), "--noEmit"], { cwd: frontend });
    await step("Ilova yig'ildi", node, [path.join(frontend, "node_modules/vite/bin/vite.js"), "build"], { cwd: frontend });
  }
  if (files.some((file) => file.endsWith(".go"))) {
    const dist = path.join(frontend, "dist");
    fs.mkdirSync(dist, { recursive: true });
    if (!fs.existsSync(path.join(dist, "index.html"))) fs.writeFileSync(path.join(dist, "index.html"), "");
    await step("Go kodi", "go", ["vet", "."], { cwd: desktop });
  }
  return results;
}
