/** Once: makes the usta's settings and its own database user, who can reach nothing but the test database. */
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const file = path.join(here, "usta.local.json");
if (fs.existsSync(file)) {
  console.log("Sozlama bor:", file);
  process.exit(0);
}
const need = createRequire(path.join(repo, "apps/server/package.json"));
const own = need("dotenv").parse(fs.readFileSync(path.join(repo, "apps/server/.env"))).DATABASE_URL;
const { PrismaClient } = need("@prisma/client");
const base = new URL(own);
if (!["localhost", "127.0.0.1"].includes(base.hostname)) throw new Error("Baza shu kompyuterda bo'lishi kerak.");
const password = randomBytes(24).toString("hex");
const db = new PrismaClient({ datasources: { db: { url: own } } });
const has = async (sql) => (await db.$queryRawUnsafe(sql)).length > 0;
await db.$executeRawUnsafe(
  `${(await has("SELECT 1 FROM pg_roles WHERE rolname = 'chat_usta'")) ? "ALTER" : "CREATE"} ROLE chat_usta LOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB PASSWORD '${password}'`
);
if (!(await has("SELECT 1 FROM pg_database WHERE datname = 'chat_usta'"))) await db.$executeRawUnsafe("CREATE DATABASE chat_usta OWNER chat_usta");
await db.$disconnect();

const test = new URL(own);
Object.assign(test, { username: "chat_usta", password, pathname: "/chat_usta" });
const claude = ["D:/npm-global/node_modules/@anthropic-ai/claude-code/bin/claude.exe"];
fs.writeFileSync(
  file,
  JSON.stringify(
    {
      server: "https://chat-app.84-247-170-241.sslip.io",
      token: randomBytes(32).toString("hex"),
      repo,
      work: "D:/usta",
      database: test.href,
      claude,
      model: "sonnet",
      maxBudgetUsd: 3
    },
    null,
    2
  ),
  { mode: 0o600 }
);
console.log("Sozlama yozildi:", file);
