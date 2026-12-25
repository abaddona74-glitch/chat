# CLAUDE.md

Guidance for Claude Code (and other AI coding agents) working in this repository.

## Project Overview

Telegram-style chat monorepo (`npm` workspaces) containing:

- `apps/server` — Express + Socket.IO + Prisma (PostgreSQL) backend (`src/index.ts`, `src/socket.ts`, `src/config/env.ts`, `src/routes/*`, `src/lib/*`, `prisma/schema.prisma`)
- `apps/web` — React + Vite web client
- `apps/wails-desktop` — Go (Wails v2) desktop app (`main.go`, `app.go`, `updater.go`) + `frontend/` (React + Vite + Capacitor Android app)

**Desktop stack is Go + Wails only.** Do not write Rust, suggest Tauri, or create a Tauri app (a Tauri experiment was removed). All desktop work goes into `apps/wails-desktop`.

## Common Commands

```bash
# Development
npm run dev:server
npm run dev:web
cd apps/wails-desktop && wails dev

# Build server (compiles TypeScript + copies src/monitor.html -> dist/monitor.html)
npm run build -w apps/server

# Build web client
npm run build -w apps/web

# Prisma (run inside apps/server or with -w apps/server)
npm run prisma:generate -w apps/server
npm run prisma:push -w apps/server

# Desktop & Android release builds
cd apps/wails-desktop
node update_version.js "<NEW_VERSION>" "<Short summary>"
wails build -devtools -clean
cd frontend && npm run android:apk:win
```

## Token Economy

Keep context small; every token read is paid again on each later turn.

- **Find code with graphify first.** Before Grep/Glob over the repo, run `.\graphify.cmd query "<question>"` (or `path "<A>" "<B>"` / `explain "<concept>"`). Open only the files it points to. Read `graphify-out/GRAPH_REPORT.md` only for broad architecture reviews. After editing source files, run `.\graphify.cmd update .`.
- **Read narrowly.** For large files (e.g. `App.tsx`, `socket.ts`), Grep for the symbol first, then Read with `offset`/`limit` around it. Don't re-read a file you just edited.
- **Never scan these folders** (large, generated or unrelated to the app): `node_modules/`, `.venv/`, `whisper_studio/`, `data/`, `data_backup/`, `data_real/`, `graphify-out/cache/`, `dist/`, `build/`, `__pycache__/`. Always scope searches to `apps/<name>/src` when possible.
- **Trim command output.** Pipe long output through `head`/`tail` or filters (`journalctl -n 50`, `git log --oneline -10`, `git diff --stat` before full diffs).
- **Answer briefly.** Short answers, no recaps of what was just done, no restating code back. Show only changed snippets.
- **No subagents** unless the user asks; do searches inline.

## Deploy & Production Server

Server, deploy, release, Nginx/TURN and domain details live in `docs/deploy.md`. **Read it before any server or release work.**

- Production host `84.247.170.241` is a **shared VPS**: never overwrite `/etc/turnserver.conf`, other Nginx sites, or unrelated containers/systemd units.
- Backend runs as `systemd` unit `chat-server` (not PM2), directory `/opt/chat/server`.

## Repo Rules & Tooling

- **Secrets:** Never commit `.env`, `.env.production`, `env-backup.zip`, Firebase service account JSONs, or SSH private keys (`id_rsa`, `id_ed25519`, `*.pem`, `*.key`) to git.
- **UI & Deploy Rules:** Follow `.agents/rules/icon.md` and `.agents/rules/client-update-deploy.md`.
