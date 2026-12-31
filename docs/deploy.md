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

`--test` deploys to `45.137.70.179` (`ssh root@45.137.70.179`), where everything runs in one Docker Compose: the backend, PostgreSQL 16, HTTPS (Caddy) and TURN for calls (coturn). A bare server with Docker is enough: the first deploy creates `/opt/chat/.env` with random secrets, the database, the certificate and the containers. Files: `tools/deploy/docker/` and `tools/deploy/remote-docker.sh`.

- Each deploy builds an image `chat-server:<time>`; `chat-server:current` is the running one. A rollback goes back to the previous image, so packages and Prisma return with it. The last 5 are kept.
- A deploy takes about a minute; when `package.json` changed, two to three, because the packages image (`Dockerfile.packages`) is built again.
- `--db-push` first saves the database to `/opt/chat/.deploy/db-<time>.sql.gz`. A rollback still leaves the schema new.
- Open ports: `80` and `443` (Caddy), `3478` TCP and UDP and `49160-49400` UDP (TURN). The backend itself listens only on `127.0.0.1:4000`.
- Calls need no settings of their own: apps ask `/calls/ice` for the TURN address and a password valid for one day, made from `TURN_SECRET` in `.env`.
- Keys (`SMTP_*`, Google, Firebase, anything new) are never typed on the server. Write them into `apps/server/.env.production` on this computer and deploy: they go to `/opt/chat/.env.keys` over SSH. When only a key changed, the deploy just restarts, and puts the old keys back if the server does not start.
- What belongs to the server itself (database password, `JWT_SECRET`, `TURN_SECRET`, addresses) it makes on the first deploy, in `/opt/chat/.env`.
- The Telegram bridge needs `TELEGRAM_API_ID`, `TELEGRAM_API_HASH` (my.telegram.org) and `TELEGRAM_SESSION_KEY` (64 hex characters); without all three it is hidden in the apps. Never change `TELEGRAM_SESSION_KEY`: the linked accounts stop opening. Never run two servers on copies of one database: Telegram ends a session used from two places.
- `.env.production` is not in git and the repository is public: keep a copy in a password manager, or the keys are lost with this computer.
- By hand: `cd /opt/chat && docker compose ps`, `docker compose logs -n 100 server`.
- The server also runs someone else's bot, `obunabol-bot`. Do not touch it, and do not run `docker system prune`.

To move production to Docker, its database and `uploads/` have to be copied over first; then set `docker: true` for `prod` in `deploy.mjs`.

## Deploying Desktop & Android Updates

`.\deploy_all.cmd "<VERSION>" "<short notes>"` builds both apps and uploads them to `/opt/chat/updates` on the Docker server (`45.137.70.179`). It stops with an error when an upload fails. The checklist is in `.agents/rules/client-update-deploy.md`.

To let versions up to 2.3.77 update themselves, the same files would have to be on the old server too, if it ever answers again: `/opt/chat/server/updates/` on `84.247.170.241`.

### ChatFix.exe

For people whose app cannot reach its server any more: a small program to send them. It finds the ChatDesktop on their computer, downloads the newest version from the server and puts it in the same place under the same name, so there is no second copy and `ChatData` stays. It holds no version of its own and need not be rebuilt for a release.

```
cd apps/wails-desktop
go build -trimpath -ldflags "-s -w" -o build/bin/ChatFix.exe ./cmd/chat-fix
```

An exe can also be dropped onto it, to update exactly that one.

## Shared VPS Warnings (CRITICAL)

`84.247.170.241` hosts other unrelated services (`socialboost`, `funky_chat`, `lightspeed`, `trading-bot`, `amnezia-awg`, etc.):

- **Do NOT** overwrite `/etc/turnserver.conf` blindly (`coturn` is already running for `funky.chat` on `3478`/`5349`). Append/coordinate carefully if modifying TURN users.
- **Do NOT** modify existing Nginx sites (e.g. `/etc/nginx/sites-available/socialboost`) or unrelated Docker containers / systemd units.
- **Ports:** Keep `4000` (Node) and `5432` (PostgreSQL) bound internally; expose HTTP/HTTPS via Nginx on `80`/`443` (and `3478`/`5349` + `49152:65535/udp` for WebRTC TURN).
- **DNS:** `/etc/systemd/resolved.conf.d/dns.conf` configures `1.1.1.1` / `8.8.8.8` because the provider's default resolver timed out.

## Domain & Client Configuration

Apps connect to `https://chatdesktop.duckdns.org`, a free DuckDNS name (account: GitHub `abaddona74-glitch`). The address is set in:
- `apps/wails-desktop/internal/serveraddr/serveraddr.go` (`BuiltIn`: updater and activity monitor)
- `apps/wails-desktop/frontend/.env` and `.env.production` (`VITE_API_URL`: desktop and Android)
- `apps/web/.env.production` (`VITE_API_URL`)
- `tools/deploy/deploy.mjs` (`domain`)

Versions up to 2.3.77 know only `https://chat-app.84-247-170-241.sslip.io`, which cannot leave its IP.

### When the server moves

1. Copy the database, `uploads/`, `updates/` and `.env` to the new server and deploy there; the keys go along by themselves.
2. Change the IP on duckdns.org. The apps need no update.

If the DuckDNS name itself is lost, write the new address into `server.json` in the repository root and push it to `main`. An app whose server does not answer reads it from GitHub, checks that a chat server answers there, and moves over by itself. So `server.json` decides where everyone connects: keep the repository's write access tight.
