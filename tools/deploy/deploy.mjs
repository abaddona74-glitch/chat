// Deploys the backend with one command. See docs/deploy.md; the server halves are remote.sh and remote-docker.sh.
import { execFileSync, execSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const server = path.join(root, "apps/server");

const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);

const TARGETS = {
  prod: {
    host: "root@84.247.170.241",
    dir: "/opt/chat/server",
    docker: false,
    outside: "https://chat-app.84-247-170-241.sslip.io/health"
  },
  /** Everything in Docker: the backend, PostgreSQL, HTTPS and TURN. */
  test: {
    host: "root@45.137.70.179",
    dir: "/opt/chat",
    docker: true,
    domain: "chatdesktop.duckdns.org",
    outside: "https://chatdesktop.duckdns.org/health"
  }
};
const target = has("--test") ? TARGETS.test : TARGETS.prod;
const DOCKER = target.docker;
const HOST = process.env.CHAT_DEPLOY_HOST || target.host;
const DIR = process.env.CHAT_DEPLOY_DIR || target.dir;
const HEALTH = process.env.CHAT_DEPLOY_HEALTH || "http://127.0.0.1:4000/health";
const OUTSIDE = process.env.CHAT_DEPLOY_PUBLIC || target.outside;
/** Tests put another program in place of ssh, its parts divided by "|". */
const [SSH, ...SSH_ARGS] = (process.env.CHAT_DEPLOY_SSH || "ssh").split("|");

const HELP = `Backendni serverga chiqarish:

  .\\deploy_server.cmd --dry-run   build va tekshiruv; serverga umuman ulanmaydi
  .\\deploy_server.cmd --check     serverga ulanib solishtiradi, hech narsani o'zgartirmaydi
  .\\deploy_server.cmd             deploy; health o'tmasa o'zi oldingi versiyaga qaytadi
  .\\deploy_server.cmd --db-push   deploy + baza sxemasini yangilash
  .\\deploy_server.cmd --rollback  oldingi versiyaga qo'lda qaytish

  --test          production o'rniga sinov serveri (Docker); boshqa parametrlar bilan birga ishlaydi
  --allow-dirty   apps/server da commit qilinmagan o'zgarish bo'lsa ham davom etadi`;

const known = ["--dry-run", "--check", "--db-push", "--rollback", "--test", "--allow-dirty", "--help"];
function fail(message, code = 1) {
  console.error(`\n[XATO] ${message}`);
  process.exit(code);
}

const unknown = args.find((arg) => !known.includes(arg));
if (unknown) {
  console.log(HELP);
  fail(`Noma'lum parametr: ${unknown}`);
}
if (has("--help")) {
  console.log(HELP);
  process.exit(0);
}
const modes = ["--dry-run", "--check", "--rollback"].filter(has);
if (modes.length > 1) fail(`${modes.join(" va ")} birga ishlatilmaydi.`);
if (has("--db-push") && modes.length) fail(`--db-push va ${modes[0]} birga ishlatilmaydi.`);
const mode = modes[0]?.slice(2) ?? "deploy";

// The build must not slow down whatever else runs on this computer.
try {
  os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
} catch {
  // Only a courtesy.
}

const git = (...params) => execFileSync("git", params, { cwd: root, encoding: "utf8" }).trim();
const tar = process.platform === "win32" ? path.join(process.env.SystemRoot, "System32/tar.exe") : "tar";
const stage = fs.mkdtempSync(path.join(os.tmpdir(), "chat-deploy-"));
process.on("exit", () => fs.rmSync(stage, { recursive: true, force: true }));

function filesIn(dir) {
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .sort();
}

/** Everything sent is text, and goes with Linux line endings: bash does not read the Windows ones. */
function put(from, to) {
  fs.mkdirSync(path.dirname(path.join(stage, to)), { recursive: true });
  fs.writeFileSync(path.join(stage, to), fs.readFileSync(from, "utf8").replaceAll("\r\n", "\n"));
}

function describeSource() {
  const commit = git("rev-parse", "--short", "HEAD");
  const branch = git("branch", "--show-current") || "(branch yo'q)";
  const dirty = git("status", "--porcelain", "--", "apps/server");
  console.log(`Versiya: ${commit} (${branch}) ${git("log", "-1", "--format=%s")}`);
  if (dirty) {
    console.log(`Commit qilinmagan o'zgarishlar:\n${dirty.replace(/^/gm, "  ")}`);
    if (mode === "deploy" && !has("--allow-dirty")) {
      fail("apps/server da commit qilinmagan o'zgarish bor. Commit qiling yoki --allow-dirty bering.");
    }
  }
  return { commit, branch, dirty: Boolean(dirty), builtAt: new Date().toISOString() };
}

function build() {
  console.log("\n== Build (npm run build -w apps/server)");
  try {
    execSync("npm run build -w apps/server", { cwd: root, stdio: "inherit" });
  } catch {
    fail("Build o'tmadi. Sxema o'zgargan bo'lsa, avval: npm run prisma:generate -w apps/server");
  }
  console.log("== Prisma sxemasi tekshirilmoqda");
  const check = spawnSync(process.execPath, [path.join(root, "node_modules/prisma/build/index.js"), "validate"], {
    cwd: server,
    encoding: "utf8",
    // Validation wants an address, but connects nowhere.
    env: { ...process.env, DATABASE_URL: "postgresql://check:check@localhost/check", CHECKPOINT_DISABLE: "1" }
  });
  if (check.status !== 0) fail(`Prisma sxemasi noto'g'ri:\n${check.stderr || check.stdout}`);
}

/** Only what is named here leaves this computer: no .env, uploads/, updates/ or node_modules/. */
function pack(release) {
  const skipped = [];
  for (const file of filesIn(path.join(server, "dist"))) {
    // tsc leaves the output of deleted sources behind.
    const source = path.join(server, "src", file);
    if (fs.existsSync(source) || fs.existsSync(source.replace(/\.js$/, ".ts"))) put(path.join(server, "dist", file), `dist/${file}`);
    else skipped.push(file);
  }
  if (skipped.length) console.log(`Eskirgan fayllar qo'shilmadi: ${skipped.join(", ")}`);
  for (const file of git("ls-files", "-co", "--exclude-standard", "--", "apps/server/prisma").split("\n").filter(Boolean)) {
    if (fs.existsSync(path.join(root, file))) put(path.join(root, file), file.replace("apps/server/", ""));
  }
  put(path.join(server, "package.json"), "package.json");
  if (DOCKER) for (const file of ["Dockerfile", "Dockerfile.packages", "compose.yml"]) put(path.join(root, "tools/deploy/docker", file), file);
  fs.writeFileSync(path.join(stage, "release.json"), `${JSON.stringify(release, null, 2)}\n`);

  const files = filesIn(stage);
  for (const needed of ["dist/index.js", "dist/monitor.html", "prisma/schema.prisma", "package.json"]) {
    if (!files.includes(needed)) fail(`Paketda ${needed} yo'q.`);
  }
  const secret = files.find((file) => /(^|\/)\.env|\.(pem|key|p12|jks)$|firebase.*\.json$|id_(rsa|ed25519)/i.test(file));
  if (secret) fail(`Paketga maxfiy fayl tushib qoldi: ${secret}`);
}

/** What each server has of its own and makes by itself. The rest of .env.production goes along with every deploy. */
const SERVER_OWN = /^(POSTGRES_PASSWORD|DATABASE_URL|JWT_SECRET|TURN_SECRET|PORT|DOMAIN|COMPOSE_PROFILES|CLIENT_URL|PUBLIC_BASE_URL|UPLOAD_DIR)$/;

/** The keys stay out of git: they travel only over SSH. Only their names are shown. */
function packKeys() {
  const file = process.env.CHAT_DEPLOY_KEYS || path.join(server, ".env.production");
  if (!fs.existsSync(file)) return console.log("[!] apps/server/.env.production yo'q: serverdagi kalitlar o'zgarmaydi.");
  const keys = Object.entries(parseEnv(fs.readFileSync(file, "utf8"))).filter(([name, value]) => value && !SERVER_OWN.test(name));
  const odd = keys.find(([, value]) => /['\n]/.test(value));
  if (odd) fail(`.env.production dagi ${odd[0]} da qo'shtirnoq (') yoki yangi qator bor, uni bir qatorga yozing.`);
  fs.writeFileSync(path.join(stage, "keys.env"), keys.map(([name, value]) => `${name}='${value}'\n`).join(""), { mode: 0o600 });
  console.log(`Kalitlar (apps/server/.env.production dan): ${keys.map(([name]) => name).join(", ")}`);
}

function archive() {
  // Beside the staged files, not among them.
  const file = path.join(stage, "package.tgz");
  execFileSync(tar, ["-czf", "package.tgz", ...fs.readdirSync(stage)], { cwd: stage });
  return file;
}

/** One connection carries the archive in and the output back. */
function remote(archiveFile) {
  const env = `APP_DIR='${DIR}' HEALTH_URL='${HEALTH}' DB_PUSH=${has("--db-push") ? 1 : 0} DOMAIN='${target.domain ?? ""}'`;
  const unpack = `tar --no-same-owner --no-same-permissions -xzf - -C "$d"`;
  const command =
    mode === "check"
      ? `set -e; umask 022; d=$(mktemp -d); ${unpack}; ${env} bash "$d/remote.sh" check "$d"`
      : // Apart from the connection: were it lost midway, the server would still finish or roll back.
        `set -e; umask 022; ${DOCKER ? `mkdir -p '${DIR}'; ` : ""}cd '${DIR}'; mkdir -p .deploy; chmod 700 .deploy; d=$(mktemp -d "$PWD/.deploy/in.XXXXXX"); ${unpack}; ` +
        `: >"$d.log"; ` +
        `${env} setsid nohup bash "$d/remote.sh" ${mode} "$d" >>"$d.log" 2>&1 </dev/null & p=$!; ` +
        `tail --pid=$p -n +1 -f "$d.log" 2>/dev/null || true; r=0; wait $p || r=$?; rm -f "$d.log"; exit $r`;
  const options = ["-o", "ConnectTimeout=15", "-o", "ServerAliveInterval=15"];
  // Without a person there is nobody to answer a question about a key.
  if (!process.stdin.isTTY) options.push("-o", "BatchMode=yes");
  const input = fs.openSync(archiveFile, "r");
  const result = spawnSync(SSH, [...SSH_ARGS, ...options, HOST, command], { stdio: [input, "inherit", "inherit"] });
  fs.closeSync(input);
  if (result.error) fail(`ssh ishga tushmadi: ${result.error.message}`);
  return result.status ?? 255;
}

async function checkOutside() {
  console.log(`\n== Tashqaridan tekshirilmoqda: ${OUTSIDE}`);
  try {
    const answer = await fetch(OUTSIDE, { signal: AbortSignal.timeout(15_000) });
    if (answer.ok) return console.log("[OK] Tashqaridan ham javob beryapti.");
    console.log(`[!] Server ichkarida ishlayapti, lekin tashqaridan HTTP ${answer.status} keldi. Nginx'ni tekshiring.`);
  } catch (error) {
    console.log(`[!] Server ichkarida ishlayapti, lekin tashqaridan javob yo'q (${error.cause?.code ?? error.name}).`);
    console.log("    Nginx, firewall yoki shu kompyuterning tarmog'ini tekshiring.");
  }
}

const SYSTEMD_STEPS = `  1. Yangi kod serverdagisi bilan solishtiriladi; farq bo'lmasa shu yerda to'xtaydi
  2. Paketlar o'zgargan bo'lsa npm install, paket yoki sxema o'zgargan bo'lsa prisma generate (ishlab turgan versiya yonida)
  3. Sxema o'zgargan va baza unga mos bo'lmasa SQL ko'rsatiladi va to'xtaydi; faqat --db-push bilan davom etadi
  4. Eski versiya .deploy/backups/ ga olinadi, yangisi qo'yiladi, systemctl restart chat-server
  5. ${HEALTH} tekshiriladi; o'tmasa oldingi versiya qaytariladi

  Tegilmaydi: .env, uploads/, updates/, Nginx, TURN va boshqa xizmatlar`;

const DOCKER_STEPS = `  1. Yangi kod serverdagisi bilan solishtiriladi; farq bo'lmasa shu yerda to'xtaydi
  2. Yangi Docker image yig'iladi; birinchi marta .env ham yaratiladi, kalitlar (pochta, Google) yangilanadi
  3. Baza (PostgreSQL konteyneri) sxema bilan solishtiriladi; o'zgarish faqat --db-push bilan, oldin nusxa olinadi
  4. Yangi image'ga o'tiladi (docker compose up -d)
  5. ${HEALTH} tekshiriladi; o'tmasa oldingi image qaytariladi

  Tegilmaydi: mavjud .env, uploads/, updates/ va boshqa konteynerlar`;

function describePlan(archiveFile) {
  const files = filesIn(stage).filter((file) => file !== "package.tgz");
  const count = (prefix) => files.filter((file) => file.startsWith(prefix)).length;
  const bytes = fs.readFileSync(archiveFile);
  console.log(`
== Paket tayyor: ${(bytes.length / 1024).toFixed(0)} KB, sha256 ${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}
  dist/          ${count("dist/")} ta fayl
  prisma/        ${count("prisma/")} ta fayl
  package.json, release.json (versiya haqida), remote.sh (serverdagi qadamlar)

== Deploy qilinsa, ${HOST}:${DIR} da:
${DOCKER ? DOCKER_STEPS : SYSTEMD_STEPS}

[OK] Dry run: serverga ulanilmadi. Serverdagi farqni ko'rish uchun: .\\deploy_server.cmd ${has("--test") ? "--test " : ""}--check`);
}

put(path.join(root, "tools/deploy", DOCKER ? "remote-docker.sh" : "remote.sh"), "remote.sh");
if (mode !== "rollback") {
  const release = describeSource();
  build();
  pack(release);
  if (DOCKER) packKeys();
}
const archiveFile = archive();

if (mode === "dry-run") {
  describePlan(archiveFile);
  process.exit(0);
}

console.log(`\n== Server: ${HOST}:${DIR}`);
const code = remote(archiveFile);
if (code === 255) {
  fail(`Server bilan aloqa yo'q yoki uzildi. Uzilgan bo'lsa ham, boshlangan deploy serverda o'zi yakunlanadi: ${DIR}/.deploy/last.log`, 255);
}
if (code === 0 && mode !== "check" && OUTSIDE) await checkOutside();
process.exitCode = code;
