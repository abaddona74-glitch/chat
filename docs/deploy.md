# Production Server & Deploy

Moved out of `CLAUDE.md` so it is not loaded into every agent session. Read this file before any server, deploy, release, Nginx, TURN or domain work.

## Production Server (`84.247.170.241`)

The backend was migrated from the old server (`maxava` / `45.63.119.229`) to `84.247.170.241`.

- **SSH:** `ssh root@84.247.170.241` (uses `~/.ssh/new_vps_rsa` via `~/.ssh/config`)
- **OS & Runtime:** Ubuntu 24.04 LTS, Node.js v22, PostgreSQL 16 (`chat_app` database), Nginx reverse proxy
- **Server Directory:** `/opt/chat/server` (`dist/`, `prisma/`, `uploads/`, `updates/`, `.env`, `package.json`)
- **Process Manager:** `systemd` (`chat-server.service`), **not** PM2:
  ```bash
  systemctl status chat-server
  systemctl restart chat-server
  journalctl -u chat-server -n 100 --no-pager
  curl -fsS http://127.0.0.1:4000/health
  ```

## Deploying Backend Changes

Because `apps/server` uses native Linux binaries (`sharp`, `@prisma/client`) and `src/monitor.html` is copied during build:

1. Build locally: `npm run build -w apps/server`
2. Sync `apps/server/dist/`, `package.json`, `prisma/`, and any new static assets (`uploads/`) to `/opt/chat/server/` on `84.247.170.241`
3. On server if dependencies or Prisma schema changed:
   ```bash
   cd /opt/chat/server
   npm install --no-audit --no-fund
   npx prisma generate
   npx prisma db push
   ```
4. Restart service: `systemctl restart chat-server`

## Deploying Desktop & Android Updates

See `.agents/rules/client-update-deploy.md` for the full release checklist, **noting the updated server host and path**:
- Target host: `84.247.170.241` (instead of `maxava`)
- Target path: `/opt/chat/server/updates/` (instead of `/opt/chat/apps/server/updates/`)
- Desktop artifacts: `/opt/chat/server/updates/ChatDesktop.exe`, `version.json`, and `history/<VERSION>/`
- Android artifacts: upload **both** `ChatMobile.apk` (`/update/android/download` serves this filename) and `chat-android.apk`, plus `version.json` into `/opt/chat/server/updates/android/`

## Shared VPS Warnings (CRITICAL)

`84.247.170.241` hosts other unrelated services (`socialboost`, `funky_chat`, `lightspeed`, `trading-bot`, `amnezia-awg`, etc.):

- **Do NOT** overwrite `/etc/turnserver.conf` blindly (`coturn` is already running for `funky.chat` on `3478`/`5349`). Append/coordinate carefully if modifying TURN users.
- **Do NOT** modify existing Nginx sites (e.g. `/etc/nginx/sites-available/socialboost`) or unrelated Docker containers / systemd units.
- **Ports:** Keep `4000` (Node) and `5432` (PostgreSQL) bound internally; expose HTTP/HTTPS via Nginx on `80`/`443` (and `3478`/`5349` + `49152:65535/udp` for WebRTC TURN).
- **DNS:** `/etc/systemd/resolved.conf.d/dns.conf` configures `1.1.1.1` / `8.8.8.8` because the provider's default resolver timed out.

## Domain & Client Configuration

Clients currently point to `https://mytelegramchat.ddns.net`:
- `apps/wails-desktop/updater.go` (`UpdateURL`)
- `apps/wails-desktop/frontend/.env` and `.env.production` (`VITE_API_URL`)
- `apps/web/.env.production` (`VITE_API_URL`)
- `WEBRTC_ICE_SERVERS` in `apps/wails-desktop/frontend/src/App.tsx` and `apps/web/src/App.tsx`

If the IP changes while keeping `mytelegramchat.ddns.net`, only DNS + Nginx + SSL on the server need updating (no client rebuild required). If the domain name changes, update all four locations above and rebuild clients.
