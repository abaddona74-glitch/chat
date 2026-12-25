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

One command, from PowerShell in the repository root:

```powershell
.\deploy_server.cmd
```

| Command | What it does |
|---|---|
| `.\deploy_server.cmd --dry-run` | Builds, validates and lists the steps. Never connects to the server. |
| `.\deploy_server.cmd --check` | Connects and shows what differs (files, packages, database SQL). Changes nothing. |
| `.\deploy_server.cmd` | Deploys. |
| `.\deploy_server.cmd --db-push` | Deploys and applies the schema change to the database. |
| `.\deploy_server.cmd --rollback` | Puts the previous version back. |
| `... --test` | Any of the above on the test server instead of production. |

It refuses to deploy uncommitted changes in `apps/server`; `--allow-dirty` overrides that. It deploys the current branch, whichever that is.

What a production deploy does (`tools/deploy/deploy.mjs` here, `tools/deploy/remote.sh` on the server):

1. Builds locally and sends `dist/`, `prisma/` and `package.json` over one SSH connection.
2. Compares them with the running version and stops if nothing changed.
3. Only if packages changed: `npm install`. Only if packages or `schema.prisma` changed: `prisma generate`. Both run in a copy of `node_modules` (Linux binaries), while the old version keeps serving.
4. Compares the database with the schema. If the schema changed and the database lacks something, it prints the SQL and stops; `--db-push` continues. SQL that drops something is never run automatically: review it, apply it by hand, then deploy again.
5. Swaps the files, restarts `chat-server` and waits for five answers in a row from `http://127.0.0.1:4000/health`.
6. If they do not come within 60 seconds, prints the last log lines, puts the old version back and checks it.

It never touches `.env`, `uploads/`, `updates/`, Nginx, TURN or other services. New static assets for `uploads/` and new `.env` values still go to the server by hand, before the deploy.

**Rollback does not cover the database.** After `--db-push`, a rollback returns the code, packages and Prisma files, but the schema stays new. So keep schema changes additive (new tables, nullable columns or columns with a default), which the old code can live with. Before a risky change, take a `pg_dump` of `chat_app` first.

On the server, `/opt/chat/server/.deploy/` holds the last 5 versions (`backups/`), the version that failed last (`failed/`), the log (`last.log`) and the running commit (`current.json`). If the connection drops midway, the deploy finishes or rolls back by itself; read `last.log`.

Exit codes: `0` done, `1` stopped with the running version untouched, `3` needs `--db-push`, `10` failed and rolled back, `11` the old version does not answer either, `255` no SSH connection.

`CHAT_DEPLOY_HOST` and `CHAT_DEPLOY_DIR` point it at another server. Do not use `apps/server/deploy.sh` and `package-for-deploy.sh`: they are for the old PM2 server.

### Docker: the test server

`--test` deploys to `45.137.70.179` (`ssh root@45.137.70.179`), where the backend and PostgreSQL 16 run in Docker Compose. A bare server with Docker is enough: the first deploy creates `/opt/chat/.env` with random secrets, the database and the containers. Files: `tools/deploy/docker/` and `tools/deploy/remote-docker.sh`.

- Each deploy builds an image `chat-server:<time>`; `chat-server:current` is the running one. A rollback goes back to the previous image, so packages and Prisma return with it. The last 5 are kept.
- A deploy takes about a minute; when `package.json` changed, two to three, because the packages image (`Dockerfile.packages`) is built again.
- `--db-push` first saves the database to `/opt/chat/.deploy/db-<time>.sql.gz`. A rollback still leaves the schema new.
- The backend listens only on `127.0.0.1:4000` of the server. For outside access it needs Nginx and a domain, and real `CLIENT_URL`, `PUBLIC_BASE_URL` and `SMTP_*` in `.env` (then `docker compose up -d`).
- By hand: `cd /opt/chat && docker compose ps`, `docker compose logs -n 100 server`.
- The server also runs someone else's bot, `obunabol-bot`. Do not touch it, and do not run `docker system prune`.

To move production to Docker, its database and `uploads/` have to be copied over first; then set `docker: true` for `prod` in `deploy.mjs`.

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

Clients point to `https://chat-app.84-247-170-241.sslip.io` (also `PUBLIC_BASE_URL` in `apps/server/.env.production`). `mytelegramchat.ddns.net` is the earlier domain: it still resolves to the same server and is still listed in `CLIENT_URL` there. The address is set in:
- `apps/wails-desktop/updater.go` (`UpdateURL`) and `monitor_bindings.go` (`defaultServerURL`)
- `apps/wails-desktop/frontend/.env` and `.env.production` (`VITE_API_URL`)
- `apps/web/.env.production` (`VITE_API_URL`)
- The ICE servers in `apps/wails-desktop/frontend/src/lib/webrtc.ts` and `apps/web/src/App.tsx`

The `sslip.io` name contains the IP, so if the IP changes, the name changes too: update all the places above, Nginx and the SSL certificate, and rebuild the clients.
