#!/usr/bin/env bash
# The server half of `deploy_server.cmd`. deploy.mjs sends it along with the build; do not run it by hand.
#
#   remote.sh check    <stage>   only looks and tells what a deploy would do
#   remote.sh deploy   <stage>   prepares next to the running version, swaps, restarts, checks, rolls back on failure
#   remote.sh rollback <stage>   puts the previous version back
#
# It touches only dist/, prisma/, package.json, package-lock.json and node_modules/ of the app,
# and its own .deploy/ folder. Never .env, uploads/ or updates/, nor anything outside the app.
#
# Exit codes: 0 done, 1 stopped with the running version untouched, 3 the schema change needs --db-push,
#             10 failed and rolled back, 11 failed and the old version does not answer either.
set -Eeuo pipefail
umask 022
export LC_ALL=C CHECKPOINT_DISABLE=1 PRISMA_HIDE_UPDATE_MESSAGE=1

MODE=$1
STAGE=$(cd "$2" && pwd)
APP=${APP_DIR:-/opt/chat/server}
SERVICE=${SERVICE:-chat-server}
HEALTH_URL=${HEALTH_URL:-http://127.0.0.1:4000/health}
HEALTH_SECONDS=${HEALTH_SECONDS:-60}
DB_PUSH=${DB_PUSH:-0}
KEEP=5

DEPLOY="$APP/.deploy"
BACKUP=""
SWAPPED=0
PUSHED=0

say() { printf '%s\n' "$*"; }
die() { say "[XATO] $*"; exit 1; }

finish() {
  local code=$?
  trap - EXIT INT TERM
  set +e
  if [ "$SWAPPED" = 1 ]; then
    say ""
    say "[!] Yangi versiya ishlamadi. Oxirgi loglar:"
    journalctl -u "$SERVICE" --since "@$RESTARTED" -n 30 --no-pager -o cat 2>/dev/null | sed 's/^/    /'
    say "[!] Oldingi versiyaga qaytarilmoqda..."
    if restore "$BACKUP" && restart_service && healthy; then
      say "[!] QAYTARILDI: oldingi versiya yana ishlayapti. Yangi versiya chiqmadi."
      code=10
    else
      say "[XATO] Oldingi versiya ham javob bermayapti! Server qo'lda tekshirilsin:"
      say "       systemctl status $SERVICE; journalctl -u $SERVICE -n 100 --no-pager"
      say "       Ishlamagan versiya: $DEPLOY/failed"
      code=11
    fi
    [ "$PUSHED" = 1 ] && say "[!] Diqqat: baza sxemasi YANGI holida qoldi, u kod bilan birga qaytmaydi."
  fi
  rm -rf -- "$STAGE"
  exit "$code"
}
trap finish EXIT
trap 'exit 130' INT TERM
trap 'say "[XATO] Kutilmagan xato: remote.sh, $LINENO-qator" >&2' ERR

# ── What differs ──

# Line endings are ignored: earlier files came from Windows.
tree_hashes() {
  [ -d "$1" ] || return 0
  (cd "$1" && find . -type f -print0 | sort -z | while IFS= read -r -d '' f; do
    printf '%s %s\n' "$f" "$(tr -d '\r' <"$f" | sha256sum | cut -d' ' -f1)"
  done)
}

changed_files() {
  { diff <(tree_hashes "$APP/$1") <(tree_hashes "$STAGE/$1") || true; } | sed -n 's/^[<>] \.\/\(.*\) [0-9a-f]*$/\1/p' | sort -u
}

same_text() { [ -f "$1" ] && [ -f "$2" ] && cmp -s <(tr -d '\r' <"$1") <(tr -d '\r' <"$2"); }

# Prints the packages that were added, removed, given another version or are not installed.
changed_packages() {
  node -e '
    const fs = require("fs");
    const [oldFile, newFile, modules] = process.argv.slice(1);
    const read = (file) => {
      const p = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
      return { ...p.dependencies, ...p.devDependencies, ...(p.overrides && { overrides: JSON.stringify(p.overrides) }) };
    };
    const a = read(oldFile), b = read(newFile);
    for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (a[name] !== b[name]) console.log(`${name}: ${a[name] ?? "yoq"} -> ${b[name] ?? "olib tashlandi"}`);
      else if (name !== "overrides" && !fs.existsSync(`${modules}/${name}`)) console.log(`${name}: ornatilmagan`);
    }' "$APP/package.json" "$STAGE/package.json" "$APP/node_modules"
}

# Runs from the app folder, so that Prisma reads the address of the database from its .env.
prisma() { (cd "$APP" && "$MODULES/.bin/prisma" "$@"); }

# ── The service ──

healthy() {
  local end=$((SECONDS + HEALTH_SECONDS)) good=0 pid="" now
  while [ $SECONDS -lt $end ]; do
    sleep 1
    now=$(systemctl show -p MainPID --value "$SERVICE")
    # Five answers in a row from one process: a version that keeps crashing may answer once in between.
    if [ "$now" != 0 ] && [ "$now" = "$pid" ] && systemctl is-active --quiet "$SERVICE" &&
      curl -fsS -m 3 -o /dev/null "$HEALTH_URL" 2>/dev/null; then
      good=$((good + 1))
      [ $good -ge 5 ] && return 0
    else
      good=0
    fi
    pid=$now
  done
  return 1
}

restart_service() {
  RESTARTED=$(date +%s)
  systemctl reset-failed "$SERVICE" 2>/dev/null || true
  systemctl restart "$SERVICE" || true
}

# ── Swapping ──

# The manifest says what each item was before: "old" is kept in the backup, "new" did not exist.
swap_in() {
  local item
  mkdir -p "$BACKUP"
  for item in "${ITEMS[@]}"; do
    [ -e "$APP/$item" ] && echo "old $item" || echo "new $item"
  done >"$BACKUP/manifest"
  if [ -f "$DEPLOY/current.json" ]; then cp "$DEPLOY/current.json" "$BACKUP/release.json"; fi
  SWAPPED=1
  for item in "${ITEMS[@]}"; do
    if [ -e "$APP/$item" ]; then mv -T "$APP/$item" "$BACKUP/$item"; fi
    mv -T "$STAGE/$item" "$APP/$item"
  done
}

# Works from any point where swap_in may have stopped.
restore() {
  local from=$1 was item
  [ -f "$from/manifest" ] || return 1
  rm -rf -- "$DEPLOY/failed"
  mkdir -p "$DEPLOY/failed"
  while read -r was item; do
    if [ "$was" = old ] && [ ! -e "$from/$item" ]; then continue; fi
    if [ -e "$APP/$item" ]; then mv -T "$APP/$item" "$DEPLOY/failed/$item" || return 1; fi
    if [ "$was" = old ]; then mv -T "$from/$item" "$APP/$item" || return 1; fi
  done <"$from/manifest"
  if [ -f "$from/release.json" ]; then cp "$from/release.json" "$DEPLOY/current.json"; else rm -f -- "$DEPLOY/current.json"; fi
  rm -rf -- "$from"
}

backups() { find "$DEPLOY/backups" -mindepth 1 -maxdepth 1 -type d 2>/dev/null | sort -r; }

# ── Is this the server we think it is? ──

[ -d "$APP" ] || die "$APP papkasi yo'q."
[ -f "$APP/.env" ] || die "$APP/.env yo'q."
[ -f "$APP/dist/index.js" ] || die "$APP/dist/index.js yo'q."
for tool in node npm curl flock systemctl; do command -v "$tool" >/dev/null || die "Serverda $tool topilmadi."; done
WORKDIR=$(systemctl show -p WorkingDirectory --value "$SERVICE")
[ "$(realpath -m "${WORKDIR:-/}")" = "$(realpath "$APP")" ] ||
  die "$SERVICE xizmati $APP dan emas, '${WORKDIR:-?}' dan ishlaydi."

if [ "$MODE" != check ]; then
  exec 9>"$DEPLOY/lock"
  flock -n 9 || die "Hozir boshqa deploy ketyapti."
  # Only now, so that a refused deploy does not wipe the log of the running one.
  if [ -f "$STAGE.log" ]; then ln -f "$STAGE.log" "$DEPLOY/last.log"; fi
  # What a lost connection or a reboot left behind.
  find "$DEPLOY" -mindepth 1 -maxdepth 1 -name 'in.*' -mmin +60 -exec rm -rf -- {} +
fi

if [ "$MODE" = rollback ]; then
  BACKUP=$(backups | head -1)
  [ -n "$BACKUP" ] || die "Qaytish uchun oldingi versiya saqlanmagan."
  say "[1/2] Qaytarilmoqda: $(basename "$BACKUP")"
  restore "$BACKUP" || die "Fayllarni qaytarib bo'lmadi. $BACKUP va $DEPLOY/failed ni tekshiring."
  restart_service
  say "[2/2] Tekshirilmoqda: $HEALTH_URL"
  if ! healthy; then
    say "[XATO] Qaytarilgan versiya javob bermayapti: journalctl -u $SERVICE -n 100 --no-pager"
    exit 11
  fi
  say "[OK] Oldingi versiya ishlayapti. Baza sxemasi o'zgarmadi."
  exit 0
fi

# ── What has to be done ──

for item in dist/index.js dist/monitor.html package.json prisma/schema.prisma release.json; do
  [ -f "$STAGE/$item" ] || die "Paketda $item yo'q."
done

say "[1/5] Serverdagi versiya bilan solishtirilmoqda"
CODE=$(changed_files dist)
PRISMA_FILES=$(changed_files prisma)
PACKAGES=$(changed_packages)
SCHEMA=0; same_text "$APP/prisma/schema.prisma" "$STAGE/prisma/schema.prisma" || SCHEMA=1
MODULES="$APP/node_modules"
NEED_MODULES=0; if [ -n "$PACKAGES" ] || [ $SCHEMA = 1 ]; then NEED_MODULES=1; fi

list() { if [ -n "$2" ]; then say "  $1:"; printf '%s\n' "$2" | head -40 | sed 's/^/    /'; else say "  $1: o'zgarmagan"; fi; }
list "Kod (dist)" "$CODE"
list "prisma/" "$PRISMA_FILES"
list "Paketlar" "$PACKAGES"

if [ -z "$CODE$PRISMA_FILES$PACKAGES" ] && same_text "$APP/package.json" "$STAGE/package.json" && [ "$DB_PUSH" = 0 ]; then
  say "[OK] Serverda shu versiya turibdi. Hech narsa o'zgartirilmadi."
  exit 0
fi

if [ $NEED_MODULES = 1 ]; then
  if [ ! -d "$MODULES" ] || [ -L "$MODULES" ]; then die "$MODULES oddiy papka emas yoki yo'q. Avval qo'lda tekshiring."; fi
  NEED_KB=$(($(du -sk "$MODULES" | cut -f1) * 2))
  FREE_KB=$(df -Pk "$APP" | awk 'NR==2 {print $4}')
  [ "$FREE_KB" -gt "$NEED_KB" ] || die "Diskda joy kam: $((NEED_KB / 1024)) MB kerak, $((FREE_KB / 1024)) MB bor."
fi

# ── Packages and the Prisma client, next to the running version ──

if [ "$MODE" = check ]; then
  say "[2/5] Paketlar: $([ -n "$PACKAGES" ] && echo "npm install kerak" || echo "kerak emas"); prisma generate: $([ $NEED_MODULES = 1 ] && echo kerak || echo "kerak emas")"
elif [ $NEED_MODULES = 1 ]; then
  say "[2/5] Paketlar yangi versiya yonida tayyorlanmoqda (ishlab turgan serverga tegilmaydi)"
  cp -a "$MODULES" "$STAGE/node_modules"
  if [ -n "$PACKAGES" ]; then
    if [ -f "$APP/package-lock.json" ]; then cp "$APP/package-lock.json" "$STAGE/"; fi
    (cd "$STAGE" && npm install --include=dev --no-audit --no-fund --loglevel=error) || die "npm install bajarilmadi. Eski versiya ishlab turibdi."
  fi
  (cd "$STAGE" && node_modules/.bin/prisma generate --no-hints --schema prisma/schema.prisma) ||
    die "prisma generate bajarilmadi. Eski versiya ishlab turibdi."
  MODULES="$STAGE/node_modules"
else
  say "[2/5] Paketlar va Prisma client: kerak emas"
fi

# ── The database ──

say "[3/5] Baza sxemasi solishtirilmoqda (faqat o'qiydi)"
NEW_SCHEMA="$STAGE/prisma/schema.prisma"
DIFF=0
SQL=$(prisma migrate diff --from-schema-datasource "$NEW_SCHEMA" --to-schema-datamodel "$NEW_SCHEMA" --script --exit-code 2>"$STAGE/diff.err") || DIFF=$?
if [ $DIFF = 0 ]; then
  say "  Baza sxemaga mos."
elif [ $DIFF = 2 ]; then
  say "  Baza sxemadan farq qiladi. Kerakli SQL:"
  printf '%s\n' "$SQL" | sed 's/^/    /'
  DROPS=$(printf '%s\n' "$SQL" | grep -w DROP | grep -vE 'DROP (NOT NULL|DEFAULT)' || true)
  if [ -n "$DROPS" ]; then say "  DIQQAT: bu SQL bazadan nimanidir o'chiradi."; fi
  if [ "$MODE" = check ]; then
    if [ $SCHEMA = 1 ]; then say "  Deploy uchun --db-push kerak bo'ladi."; fi
  elif [ -n "$DROPS" ] && { [ "$DB_PUSH" = 1 ] || [ $SCHEMA = 1 ]; }; then
    die "O'chiradigan o'zgarish avtomatik qilinmaydi. SQL'ni ko'rib, bazada qo'lda bajaring, keyin qayta deploy qiling."
  elif [ "$DB_PUSH" = 1 ]; then
    say "  prisma db push..."
    prisma db push --skip-generate --schema "$NEW_SCHEMA" || die "prisma db push bajarilmadi. Eski versiya ishlab turibdi."
    PUSHED=1
  elif [ $SCHEMA = 1 ]; then
    say "[TO'XTADI] Bu versiya bazani o'zgartirishni talab qiladi. Serverda hech narsa o'zgarmadi."
    say "           SQL to'g'ri bo'lsa, --db-push bilan qayta ishga tushiring."
    exit 3
  else
    say "  Sxema fayli o'zgarmagan, shuning uchun deploy davom etadi."
  fi
else
  tail -5 "$STAGE/diff.err" | sed 's/^/    /'
  if [ "$MODE" = check ] || [ $SCHEMA = 0 ]; then say "  [!] Bazani solishtirib bo'lmadi."; else die "Bazani solishtirib bo'lmadi. Eski versiya ishlab turibdi."; fi
fi

if [ "$MODE" = check ]; then
  say "[4/5] Almashtirib, $SERVICE qayta ishga tushirilardi"
  say "[5/5] $HEALTH_URL tekshirilardi"
  say "[OK] Bu faqat ko'rish edi. Serverda hech narsa o'zgartirilmadi."
  exit 0
fi

# ── The swap ──

ITEMS=(dist prisma package.json)
if [ $NEED_MODULES = 1 ]; then
  ITEMS+=(node_modules)
  if [ -f "$STAGE/package-lock.json" ]; then ITEMS+=(package-lock.json); fi
fi
for item in "${ITEMS[@]}"; do chown -R --reference="$APP/dist" "$STAGE/$item"; done

BACKUP="$DEPLOY/backups/$(date -u +%Y%m%d-%H%M%S)"
say "[4/5] Almashtirilmoqda va $SERVICE qayta ishga tushirilmoqda"
RESTARTED=$(date +%s)
swap_in
cp "$STAGE/release.json" "$DEPLOY/current.json"
restart_service

say "[5/5] Tekshirilmoqda: $HEALTH_URL"
healthy || exit 10
SWAPPED=0

backups | tail -n +$((KEEP + 1)) | while IFS= read -r old; do rm -rf -- "$old"; done
rm -rf -- "$DEPLOY/failed"
say "[OK] Yangi versiya ishlayapti. Oldingisi saqlandi: $(basename "$BACKUP")"
