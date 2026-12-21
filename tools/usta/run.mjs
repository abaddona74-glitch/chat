import { spawn } from "node:child_process";

/** Only what programs need to start. Tokens and keys of this computer stay out of everything the usta runs. */
const KEEP = [
  "PATH", "PATHEXT", "SYSTEMROOT", "SYSTEMDRIVE", "COMSPEC", "WINDIR", "TEMP", "TMP", "HOME", "USERPROFILE", "APPDATA",
  "LOCALAPPDATA", "PROGRAMFILES", "PROGRAMDATA", "NUMBER_OF_PROCESSORS", "GOPATH", "GOCACHE", "GOMODCACHE"
];
export const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => KEEP.includes(name.toUpperCase())));

export function killTree(child) {
  if (child.exitCode !== null || !child.pid) return;
  if (process.platform === "win32") spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], { windowsHide: true, stdio: "ignore" });
  else child.kill("SIGKILL");
}

/** Runs a program without a window and gives its output; never throws. */
export function run(command, args, { cwd, env, input, timeout = 5 * 60_000, signal, maxOutput = 2_000_000 } = {}) {
  return new Promise((resolve) => {
    let out = "";
    let err = "";
    let stopped = false;
    const child = spawn(command, args, { cwd, env: { ...cleanEnv, ...env }, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    const stop = () => {
      stopped = true;
      killTree(child);
    };
    const timer = setTimeout(stop, timeout);
    signal?.addEventListener("abort", stop, { once: true });
    const done = (code) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
      resolve({ ok: code === 0 && !stopped, stopped, out, all: `${out}\n${err}`.trim() });
    };
    child.stdout.setEncoding("utf8").on("data", (d) => (out = (out + d).slice(-maxOutput)));
    child.stderr.setEncoding("utf8").on("data", (d) => (err = (err + d).slice(-200_000)));
    child.on("error", (error) => {
      err += error.message;
      done(1);
    });
    child.on("close", done);
    child.stdin.on("error", () => undefined);
    child.stdin.end(input ?? "");
  });
}
