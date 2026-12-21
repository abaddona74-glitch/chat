import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { run } from "./run.mjs";

/**
 * Two copies of the project, away from the one the administrator works in:
 * "edit" is plain files, all that Claude sees; "ci" is a git clone with its packages, where the change is checked.
 * Claude never touches what the checks run with: git settings, packages, build scripts.
 */
export const copies = (config) => ({ edit: path.join(config.work, "edit"), ci: path.join(config.work, "ci") });

/** What a repair may change. The updater decides what gets installed on people's computers, so it is left out. */
const ALLOWED = [/^apps\/server\/src\//, /^apps\/wails-desktop\/frontend\/src\//, /^apps\/wails-desktop\/(?!updater\.go$)[\w-]+\.go$/];

async function must(step, promise) {
  const result = await promise;
  if (!result.ok) throw new Error(`${step}: ${result.all.slice(-500)}`);
  return result.out;
}

const node = process.execPath;
const npm = path.join(path.dirname(node), "node_modules/npm/bin/npm-cli.js");
const git = (cwd, args) => run("git", ["-c", "core.hooksPath=/dev/null", "-c", "core.autocrlf=false", ...args], { cwd });

const hashOf = (files) => createHash("sha256").update(files.map((f) => fs.readFileSync(f)).join("\n")).digest("hex");

/** Installs or generates only when what it depends on has changed. */
async function whenChanged(ci, name, files, work) {
  const stamp = path.join(ci, "..", `${name}.stamp`);
  const hash = hashOf(files.map((f) => path.join(ci, f)));
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, "utf8") === hash) return;
  await work();
  fs.writeFileSync(stamp, hash);
}

/** Both copies as the main branch is now. */
export async function prepare(config, jobId) {
  const { edit, ci } = copies(config);
  fs.mkdirSync(config.work, { recursive: true });
  if (!fs.existsSync(path.join(ci, ".git"))) await must("Nusxa olinmadi", run("git", ["clone", "--quiet", "--no-checkout", config.repo, ci], { timeout: 10 * 60_000 }));
  await must("Yangi kod olinmadi", git(ci, ["fetch", "--quiet", "origin", "main"]));
  await must("Kod ochilmadi", git(ci, ["checkout", "--quiet", "--force", "-B", `usta/${jobId}`, "origin/main"]));
  await must("Nusxa tozalanmadi", git(ci, ["clean", "-ffdxq", "-e", "node_modules"]));

  const install = (cwd) => must("Paketlar o'rnatilmadi", run(node, [npm, "ci", "--no-audit", "--no-fund"], { cwd, timeout: 15 * 60_000 }));
  await whenChanged(ci, "packages", ["package-lock.json"], () => install(ci));
  await whenChanged(ci, "frontend", ["apps/wails-desktop/frontend/package-lock.json"], () => install(path.join(ci, "apps/wails-desktop/frontend")));
  await whenChanged(ci, "prisma", ["package-lock.json", "apps/server/prisma/schema.prisma"], () =>
    must("Prisma tayyorlanmadi", run(node, [path.join(ci, "node_modules/prisma/build/index.js"), "generate"], { cwd: path.join(ci, "apps/server") }))
  );

  fs.rmSync(edit, { recursive: true, force: true });
  fs.mkdirSync(edit);
  await must("Claude uchun nusxa olinmadi", git(ci, ["--work-tree", edit, "checkout", "--quiet", "--force", "origin/main", "--", "."]));
}

/** Brings what Claude changed into the "ci" copy. Returns the changed files and those it had no right to change. */
export async function collect(config) {
  const { edit, ci } = copies(config);
  await must("O'zgarishlar olinmadi", git(ci, ["--work-tree", edit, "add", "--all", "--force", "--", "."]));
  const files = (await must("O'zgarishlar olinmadi", git(ci, ["diff", "--cached", "--name-only", "--no-renames", "-z", "origin/main"]))).split("\0").filter(Boolean);
  const forbidden = files.filter((file) => !ALLOWED.some((rule) => rule.test(file)));
  if (!forbidden.length) {
    await must("O'zgarishlar ko'chirilmadi", git(ci, ["checkout-index", "--all", "--force"]));
    // Files Claude deleted are still in the tree of "ci".
    await must("O'zgarishlar ko'chirilmadi", git(ci, ["clean", "-ffdq", "-e", "node_modules"]));
  }
  return { files, forbidden };
}

export const diffOf = async (config) => (await must("Farq olinmadi", git(copies(config).ci, ["diff", "--cached", "origin/main"]))).slice(0, 190_000);

/** Keeps the repair as a branch of the administrator's own repository. Nothing leaves the computer. */
export async function keep(config, jobId, summary) {
  const { ci } = copies(config);
  const branch = `usta/${jobId}`;
  const who = ["-c", "user.name=Usta", "-c", "user.email=usta@chat.invalid"];
  await must("Commit qilinmadi", git(ci, [...who, "commit", "--quiet", "--no-verify", "-m", `fix: usta, vazifa ${jobId}`, "-m", summary.slice(0, 1500)]));
  await must("Branch saqlanmadi", git(ci, ["push", "--quiet", "--force", "origin", `HEAD:refs/heads/${branch}`]));
  return branch;
}
