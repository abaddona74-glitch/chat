#!/usr/bin/env bash
# The server half of `deploy_server.cmd` where the backend runs in Docker. deploy.mjs sends it along with the build.
#
#   remote.sh check    <stage>   only looks and tells what a deploy would do
#   remote.sh deploy   <stage>   builds an image, switches to it, checks, goes back on failure; the first one installs everything
#   remote.sh rollback <stage>   goes back to the previous version
#
# It touches only the containers of the "chat" project, the images "chat-server" and "chat-server-packages", and its own folder.
# .env.keys comes from the developer's computer each time. An existing .env, uploads/, updates/ and the database volume are kept.
#
# Exit codes are those of remote.sh: 0 done, 1 stopped, 3 needs --db-push, 10 rolled back, 11 the old version is down too.
set -Eeuo pipefail
umask 022
export LC_ALL=C

MODE=$1
STAGE=$(cd "$2" && pwd)
APP=${APP_DIR:-/opt/chat}
HEALTH_URL=${HEALTH_URL:-http://127.0.0.1:4000/health}
HEALTH_SECONDS=${HEALTH_SECONDS:-60}
DB_PUSH=${DB_PUSH:-0}
# Used only to write the first .env.
DOMAIN=${DOMAIN:-}
KEEP=5

DEPLOY="$APP/.deploy"
RELEASES="$DEPLOY/releases"
TAG=""
OLD=""
SWITCHED=0
PUSHED=0

say() { printf '%s\n' "$*"; }
die() { say "[XATO] $*"; exit 1; }

# Compose of the running version, and of the one being deployed.
compose() { (cd "$APP" && docker compose --progress quiet "$@"); }
compose_new() { (cd "$APP" && CHAT_TAG="${TAG:-current}" docker compose --progress quiet -f "$STAGE/compose.yml" --project-directory "$APP" "$@"); }

healthy() {
  local end=$((SECONDS + HEALTH_SECONDS)) good=0 was="" now
  while [ $SECONDS -lt $end ]; do
    sleep 1
    # Five answers in a row from one start: a version that keeps crashing may answer once in between.
    now=$(docker inspect -f '{{.State.Status}} {{.State.StartedAt}}' "$(compose ps -aq server)" 2>/dev/null || true)
    if [[ $now == running* ]] && [ "$now" = "$was" ] && curl -fsS -m 3 -o /dev/null "$HEALTH_URL" 2>/dev/null; then
      good=$((good + 1))
      [ $good -ge 5 ] && return 0
    else
      good=0
    fi
    was=$now
  done
  return 1
}

# The keys that came with this deploy; the ones before are kept until it is known to work.
put_keys() {
  [ -f "$STAGE/keys.env" ] || return 0
  if [ -f "$APP/.env.keys" ]; then cp -p "$APP/.env.keys" "$DEPLOY/keys.before"; else : >"$DEPLOY/keys.before"; fi
  install -m 600 "$STAGE/keys.env" "$APP/.env.keys"
}

put_keys_back() {
  if [ -f "$DEPLOY/keys.before" ]; then mv -f "$DEPLOY/keys.before" "$APP/.env.keys"; fi
}

# Makes a kept release the running one.
switch_to() {
  cp "$RELEASES/$1/compose.yml" "$APP/compose.yml" &&
    docker tag "chat-server:$1" chat-server:current &&
    printf '%s\n' "$1" >"$DEPLOY/current" &&
    compose up -d --quiet-pull 2>&1
}

forget() {
  docker rmi "chat-server:$1" >/dev/null 2>&1 || true
  rm -rf -- "${RELEASES:?}/$1" "$DEPLOY/db-$1.sql.gz"
}

finish() {
  local code=$?
  trap - EXIT INT TERM
  set +e
  if [ "$SWITCHED" = 1 ]; then
    say ""
    say "[!] Yangi versiya ishlamadi. Oxirgi loglar:"
    compose logs --no-log-prefix -n 30 server 2>&1 | sed 's/^/    /'
    if [ -z "$OLD" ]; then
      say "[XATO] Bu birinchi versiya edi, qaytadigan joy yo'q. Tuzatib, qayta deploy qiling."
      compose stop server >/dev/null 2>&1
      rm -f -- "$DEPLOY/current"
      code=11
    else
      say "[!] Oldingi versiyaga qaytarilmoqda..."
      put_keys_back
      if switch_to "$OLD" && healthy; then
        say "[!] QAYTARILDI: oldingi versiya yana ishlayapti. Yangi versiya chiqmadi."
        code=10
      else
        say "[XATO] Oldingi versiya ham javob bermayapti! Qo'lda tekshirilsin: cd $APP && docker compose logs -n 100 server"
        code=11
      fi
    fi
    if [ "$PUSHED" = 1 ]; then
      say "[!] Diqqat: baza sxemasi YANGI holida qoldi, u kod bilan birga qaytmaydi."
      if [ -f "$DEPLOY/db-$TAG.sql.gz" ]; then
        mv "$DEPLOY/db-$TAG.sql.gz" "$DEPLOY/db-before-failed.sql.gz"
        say "    O'zgarishdan oldingi nusxasi: $DEPLOY/db-before-failed.sql.gz"
      fi
    fi
  fi
  # Whatever did not become the running version is not kept.
  if [ -n "$TAG" ] && [ "$(cat "$DEPLOY/current" 2>/dev/null)" != "$TAG" ]; then forget "$TAG"; fi
  if [ -n "$TAG" ]; then docker image prune -f --filter label=app=chat-server >/dev/null 2>&1; fi
  rm -rf -- "$STAGE"
  exit "$code"
}
trap finish EXIT
trap 'exit 130' INT TERM
trap 'say "[XATO] Kutilmagan xato: remote-docker.sh, $LINENO-qator" >&2' ERR

for tool in docker curl flock openssl; do command -v "$tool" >/dev/null || die "Serverda $tool topilmadi."; done
docker compose version >/dev/null 2>&1 || die "Serverda docker compose topilmadi."

if [ "$MODE" != check ]; then
  exec 9>"$DEPLOY/lock"
  flock -n 9 || die "Hozir boshqa deploy ketyapti."
  # Only now, so that a refused deploy does not wipe the log of the running one.
  if [ -f "$STAGE.log" ]; then ln -f "$STAGE.log" "$DEPLOY/last.log"; fi
  # What a lost connection or a reboot left behind.
  find "$DEPLOY" -mindepth 1 -maxdepth 1 -name 'in.*' -mmin +60 -exec rm -rf -- {} +
fi
OLD=$(cat "$DEPLOY/current" 2>/dev/null || true)

if [ "$MODE" = rollback ]; then
  PREVIOUS=$(ls "$RELEASES" 2>/dev/null | sort -r | awk -v now="$OLD" '$0 < now' | head -1)
  [ -n "$PREVIOUS" ] || die "Qaytish uchun oldingi versiya saqlanmagan."
  say "[1/2] Qaytarilmoqda: $PREVIOUS"
  switch_to "$PREVIOUS"
  say "[2/2] Tekshirilmoqda: $HEALTH_URL"
  if ! healthy; then
    say "[XATO] Qaytarilgan versiya javob bermayapti: cd $APP && docker compose logs -n 100 server"
    exit 11
  fi
  forget "$OLD"
  say "[OK] Oldingi versiya ishlayapti. Baza sxemasi o'zgarmadi."
  exit 0
fi

for item in dist/index.js dist/monitor.html package.json prisma/schema.prisma release.json Dockerfile Dockerfile.packages compose.yml; do
  [ -f "$STAGE/$item" ] || die "Paketda $item yo'q."
done

# ── What differs ──

hashes() { (cd "$1" && find . -type f ! -name remote.sh ! -name release.json ! -name keys.env -print0 | sort -z | xargs -0 sha256sum); }

say "[1/5] Serverdagi versiya bilan solishtirilmoqda"
if [ -n "$OLD" ]; then
  CHANGED=$({ diff <(hashes "$RELEASES/$OLD") <(hashes "$STAGE") || true; } | sed -n 's/^[<>] [0-9a-f]*  \.\///p' | sort -u)
  if [ -n "$CHANGED" ]; then printf '%s\n' "$CHANGED" | head -40 | sed 's/^/    /'; fi
  KEYS=0
  if [ -f "$STAGE/keys.env" ] && ! cmp -s "$STAGE/keys.env" "$APP/.env.keys"; then KEYS=1; say "    kalitlar (.env.keys)"; fi
  if [ -z "$CHANGED" ] && [ "$DB_PUSH" = 0 ] && [ $KEYS = 1 ] && [ "$MODE" = deploy ]; then
    say "[2/2] Faqat kalitlar o'zgargan: yangilab, qayta ishga tushirilmoqda"
    put_keys
    if compose up -d && healthy; then
      rm -f -- "$DEPLOY/keys.before"
      say "[OK] Yangi kalitlar bilan ishlayapti."
      exit 0
    fi
    say "[!] Yangi kalitlar bilan ishlamadi. Oxirgi loglar:"
    compose logs --no-log-prefix -n 20 server 2>&1 | sed 's/^/    /'
    put_keys_back
    if compose up -d && healthy; then say "[!] QAYTARILDI: oldingi kalitlar bilan yana ishlayapti."; exit 10; fi
    say "[XATO] Oldingi kalitlar bilan ham javob bermayapti: cd $APP && docker compose logs -n 100 server"
    exit 11
  fi
  if [ -z "$CHANGED" ] && [ "$DB_PUSH" = 0 ] && [ $KEYS = 0 ]; then
    say "[OK] Serverda shu versiya turibdi. Hech narsa o'zgartirilmadi."
    exit 0
  fi
elif [ "$MODE" = check ]; then
  say "[OK] Bu serverda chat hali yo'q. Birinchi deploy hammasini o'rnatadi: baza, .env va server."
  exit 0
else
  say "  Birinchi o'rnatish"
fi

# ── The image ──

if [ "$MODE" = deploy ]; then
  if [ ! -f "$APP/.env" ]; then
    password=$(openssl rand -hex 24)
    (umask 077 && cat >"$APP/.env" <<ENV
POSTGRES_PASSWORD=$password
DATABASE_URL=postgresql://chat:$password@db:5432/chat_app?schema=public
JWT_SECRET=$(openssl rand -hex 32)
PORT=4000
DOMAIN=$DOMAIN
COMPOSE_PROFILES=${DOMAIN:+public}
CLIENT_URL=${DOMAIN:+https://$DOMAIN,}http://localhost:5173
PUBLIC_BASE_URL=$([ -n "$DOMAIN" ] && echo "https://$DOMAIN" || echo http://localhost:4000)
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_FROM=no-reply@chat.local
UPLOAD_DIR=uploads
ENV
    )
    say "  $APP/.env yaratildi."
  fi
  if ! grep -q '^TURN_SECRET=' "$APP/.env"; then printf 'TURN_SECRET=%s\n' "$(openssl rand -hex 32)" >>"$APP/.env"; fi
  mkdir -p "$APP/uploads" "$APP/updates" "$RELEASES"
  chown 1000:1000 "$APP/uploads" "$APP/updates"

  TAG=$(date -u +%Y%m%d-%H%M%S)
  say "[2/5] Image yig'ilmoqda: chat-server:$TAG (ishlab turgan serverga tegilmaydi)"
  mkdir "$RELEASES/$TAG"
  (cd "$STAGE" && cp -r dist prisma package.json Dockerfile Dockerfile.packages compose.yml release.json "$RELEASES/$TAG/")
  # Not left to the build cache: Docker drops that along with a version that is thrown away.
  PACKAGES="chat-server-packages:$(cat "$STAGE/Dockerfile.packages" "$STAGE/package.json" | sha256sum | cut -c1-12)"
  if ! docker image inspect "$PACKAGES" >/dev/null 2>&1; then say "  Paketlar o'rnatilmoqda (package.json o'zgargan, 1-2 daqiqa)"; fi
  { docker image inspect "$PACKAGES" >/dev/null 2>&1 ||
    docker build --force-rm -t "$PACKAGES" -f "$RELEASES/$TAG/Dockerfile.packages" "$RELEASES/$TAG"; } >"$STAGE/build.log" 2>&1 &&
    docker build --force-rm --build-arg "PACKAGES=$PACKAGES" -t "chat-server:$TAG" "$RELEASES/$TAG" >"$STAGE/build.log" 2>&1 || {
    tail -30 "$STAGE/build.log" | sed 's/^/    /'
    die "Image yig'ilmadi. Ishlab turgan versiyaga tegilmadi."
  }
else
  say "[2/5] Yangi image yig'ilardi"
fi

# ── The database ──

say "[3/5] Baza sxemasi solishtirilmoqda"
if [ "$MODE" = deploy ]; then compose_new up -d --wait --quiet-pull db >"$STAGE/db.log" 2>&1 || { cat "$STAGE/db.log"; die "Baza ishga tushmadi."; }; fi

prisma() { compose_new run --rm --no-deps -T -v "$STAGE/prisma:/new:ro" server node_modules/.bin/prisma "$@" </dev/null; }
psql_count() { compose_new exec -T db psql -U chat -d chat_app -Atc "select count(*) from information_schema.tables where table_schema='public'" </dev/null; }

DIFF=0
SQL=$(prisma migrate diff --from-schema-datasource /new/schema.prisma --to-schema-datamodel /new/schema.prisma --script --exit-code 2>"$STAGE/diff.err") || DIFF=$?
if [ $DIFF = 0 ]; then
  say "  Baza sxemaga mos."
elif [ $DIFF = 2 ]; then
  TABLES=$(psql_count)
  DROPS=$(printf '%s\n' "$SQL" | grep -w DROP | grep -vE 'DROP (NOT NULL|DEFAULT)' || true)
  if [ "$TABLES" = 0 ]; then
    say "  Baza bo'sh, jadvallar yaratiladi."
  else
    say "  Baza sxemadan farq qiladi. Kerakli SQL:"
    printf '%s\n' "$SQL" | sed 's/^/    /'
    if [ -n "$DROPS" ]; then say "  DIQQAT: bu SQL bazadan nimanidir o'chiradi."; fi
  fi
  SCHEMA=1; if [ -n "$OLD" ] && cmp -s "$RELEASES/$OLD/prisma/schema.prisma" "$STAGE/prisma/schema.prisma"; then SCHEMA=0; fi
  if [ "$MODE" = check ]; then
    if [ $SCHEMA = 1 ]; then say "  Deploy uchun --db-push kerak bo'ladi."; fi
  elif [ -n "$DROPS" ] && { [ "$DB_PUSH" = 1 ] || [ $SCHEMA = 1 ]; }; then
    die "O'chiradigan o'zgarish avtomatik qilinmaydi. SQL'ni ko'rib, bazada qo'lda bajaring, keyin qayta deploy qiling."
  elif [ "$DB_PUSH" = 1 ] || [ "$TABLES" = 0 ]; then
    if [ "$TABLES" != 0 ]; then
      (umask 077 && compose_new exec -T db pg_dump -U chat chat_app </dev/null | gzip >"$DEPLOY/db-$TAG.sql.gz") || die "Bazadan nusxa olib bo'lmadi."
      say "  Bazadan nusxa olindi: $DEPLOY/db-$TAG.sql.gz"
    fi
    prisma db push --skip-generate --schema /new/schema.prisma >"$STAGE/push.log" 2>&1 || { cat "$STAGE/push.log"; die "prisma db push bajarilmadi. Ishlab turgan versiyaga tegilmadi."; }
    say "  Baza yangilandi."
    PUSHED=1
  elif [ $SCHEMA = 1 ]; then
    say "[TO'XTADI] Bu versiya bazani o'zgartirishni talab qiladi. Serverda hech narsa o'zgarmadi."
    say "           SQL to'g'ri bo'lsa, --db-push bilan qayta ishga tushiring."
    exit 3
  else
    say "  Sxema fayli o'zgarmagan, shuning uchun deploy davom etadi."
  fi
else
  tail -8 "$STAGE/diff.err" | sed 's/^/    /'
  [ "$MODE" = check ] || die "Bazani solishtirib bo'lmadi. Ishlab turgan versiyaga tegilmadi."
fi

if [ "$MODE" = check ]; then
  say "[4/5] Yangi versiyaga o'tilardi"
  say "[5/5] $HEALTH_URL tekshirilardi"
  say "[OK] Bu faqat ko'rish edi. Serverda hech narsa o'zgartirilmadi."
  exit 0
fi

# ── The switch ──

say "[4/5] Yangi versiyaga o'tilmoqda"
SWITCHED=1
put_keys
switch_to "$TAG" >"$STAGE/up.log" || { cat "$STAGE/up.log"; exit 10; }
say "[5/5] Tekshirilmoqda: $HEALTH_URL"
healthy || exit 10
SWITCHED=0
rm -f -- "$DEPLOY/keys.before"

ls "$RELEASES" | sort -r | tail -n +$((KEEP + 1)) | while IFS= read -r old; do forget "$old"; done
docker images chat-server-packages --format '{{.Repository}}:{{.Tag}}' | { grep -vxF "$PACKAGES" || true; } | xargs -r docker rmi >/dev/null 2>&1 || true
say "[OK] Yangi versiya ishlayapti: $TAG"
