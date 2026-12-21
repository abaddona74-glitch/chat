/**
 * The usta: takes jobs from Cardinal, lets Claude repair the code in a copy, checks it and tells the result.
 * It also looks at the server from outside, since a dead server can't tell about itself.
 * Start: node tools/usta/usta.mjs   Settings: usta.local.json, made by setup.mjs
 */
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { whyNotClaude } from "./claude.mjs";
import { gameOn } from "./game.mjs";
import { work } from "./job.mjs";
import { notify } from "./notify.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(fs.readFileSync(process.env.USTA_CONFIG ?? path.join(here, "usta.local.json"), "utf8"));
const POLL_MS = config.pollMs ?? 10_000;
const ALIVE_MS = config.aliveMs ?? 30_000;
const CLAUDE_CHECK_MS = 10 * 60_000;
const GAME_MS = config.gameMs ?? 60_000;
const OUTAGE_MS = config.outageMs ?? 3 * 60_000;

// Started without a window, so this file is where its words can be read.
const LOG = path.join(config.work, "usta.log");
fs.mkdirSync(config.work, { recursive: true });
if (fs.existsSync(LOG) && fs.statSync(LOG).size > 1_000_000) fs.renameSync(LOG, `${LOG}.old`);
const log = (...words) => {
  const line = `${new Date().toLocaleString("ru-RU")} ${words.join(" ")}`;
  console.log(line);
  fs.appendFileSync(LOG, `${line}\n`);
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Whatever it starts gets this too, so a game keeps the processor.
os.setPriority(os.constants.priority.PRIORITY_LOW);

// Two of them would work in the same copy. The port is only a lock: nobody is answered.
await new Promise((resolve) => {
  net.createServer((socket) => socket.destroy()).once("error", () => {
    console.log("Usta allaqachon ishlab turibdi.");
    process.exit(0);
  }).listen(config.lockPort ?? 47655, "127.0.0.1", resolve);
});

async function ask(route, body) {
  const response = await fetch(`${config.server}/worker${route}`, {
    method: "POST",
    headers: { authorization: `Bearer ${config.token}`, "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(20_000)
  });
  if (!response.ok) throw Object.assign(new Error(`${route}: ${response.status}`), { status: response.status });
  return response.json();
}

/** A result is worth many minutes of work, so a short break of the network must not lose it. */
async function send(route, body) {
  for (let i = 0; ; i++) {
    try {
      return await ask(route, body);
    } catch (error) {
      if (i >= 60 || (error.status >= 400 && error.status < 500)) throw error;
      await wait(POLL_MS);
    }
  }
}

async function doJob(job) {
  log(`vazifa ${job.id} boshlandi`);
  const stop = new AbortController();
  const alive = setInterval(async () => {
    const answer = await ask(`/jobs/${job.id}/alive`).catch(() => null);
    if (answer && !answer.wanted) stop.abort(new Error("Ish bekor qilindi."));
  }, ALIVE_MS);
  let result;
  try {
    result = await work(config, job, stop.signal, log);
  } catch (error) {
    log(`vazifa ${job.id}:`, error.message);
    result = { ok: false, summary: `Usta ishni tugata olmadi: ${error.message}`.slice(0, 2000), checks: "", diff: "", branch: null };
  } finally {
    clearInterval(alive);
  }
  if (stop.signal.aborted) return log(`vazifa ${job.id} bekor qilindi`);
  await send(`/jobs/${job.id}/result`, result);
  log(`vazifa ${job.id}: ${result.ok ? "tuzatildi" : "tuzatilmadi"}`);
}

const online = () => fetch(config.internetCheck ?? "https://www.gstatic.com/generate_204", { signal: AbortSignal.timeout(8000) }).then(() => true, () => false);

let note = null;
let checkedAt = 0;
let downSince = 0;
let warned = false;
let outageMinutes;
let game = null;
let gameAt = 0;
log("usta ishga tushdi");
for (;;) {
  try {
    if (Date.now() - checkedAt > (note ? 60_000 : CLAUDE_CHECK_MS)) {
      const before = note;
      note = await whyNotClaude(config);
      checkedAt = Date.now();
      if (note && note !== before) log(note);
    }
    if (downSince && warned) outageMinutes = Math.max(1, Math.round((Date.now() - downSince) / 60_000));
    if (game && Date.now() - gameAt >= GAME_MS) [game, gameAt] = [await gameOn(config), Date.now()];
    const gameNote = game && "kompyuterda to'liq ekranli o'yin yoki video ochiq, yopilgach boshlaydi.";
    // Only looks first: whether a game is on is worth finding out when there is something to do.
    let { job, waiting } = await ask("/next", { note: note ?? gameNote, outageMinutes, peek: true });
    if (warned) notify("Server yana ishlayapti", `${outageMinutes} daqiqa javob bermadi.`);
    [downSince, warned, outageMinutes] = [0, false, undefined];
    if (waiting && !note && !game) {
      [game, gameAt] = [await gameOn(config), Date.now()];
      if (game) log(`to'liq ekranda ${game}, vazifa kutadi`);
      else ({ job } = await ask("/next", {}));
    }
    if (job) {
      await doJob(job);
      continue;
    }
  } catch (error) {
    // A server that says "no" is alive: a wrong token or an older version.
    if (error.status && error.status < 500) {
      log("server qabul qilmadi:", error.message);
      downSince = 0;
      await wait(60_000);
      continue;
    }
    downSince ||= Date.now();
    if (!warned && Date.now() - downSince >= OUTAGE_MS) {
      if (await online()) {
        warned = true;
        log("server javob bermayapti:", error.message);
        notify("Server javob bermayapti", "Chat serveri bir necha daqiqadan beri o'chiq.");
      } else {
        // No internet here; nothing is known about the server.
        downSince = 0;
      }
    }
  }
  await wait(POLL_MS);
}
