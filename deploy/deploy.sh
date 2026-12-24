#!/usr/bin/env bash
# Деплой бота «Огонёк» на VPS (Ubuntu/Debian). Запускать из Git Bash / Linux / macOS.
# Использование: bash deploy/deploy.sh root@IP [путь_к_ssh_ключу]
set -euo pipefail

HOST="${1:-}"
KEY="${2:-}"
if [ -z "$HOST" ]; then
  echo "Использование: bash deploy/deploy.sh root@IP [путь_к_ssh_ключу]"
  exit 1
fi

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
REMOTE=/opt/ogonek-bot

SSH_OPTS=(-o StrictHostKeyChecking=accept-new)
SCP_OPTS=(-o StrictHostKeyChecking=accept-new)
if [ -n "$KEY" ]; then
  SSH_OPTS+=(-i "$KEY")
  SCP_OPTS+=(-i "$KEY")
fi
rsh() { ssh "${SSH_OPTS[@]}" "$HOST" "$@"; }
rscp() { scp "${SCP_OPTS[@]}" "$@"; }

echo "== 1/6. Копия базы и архив кода =="
node deploy/backup-db.mjs
tar -czf deploy-out/code.tar.gz \
  --exclude=node_modules --exclude=.env --exclude='club.db*' \
  --exclude=bot.log --exclude=dist --exclude=deploy-out \
  src package.json package-lock.json .env.example README.md deploy .gitignore

echo "== 2/6. Загрузка на $HOST =="
rsh "mkdir -p $REMOTE"
rscp deploy-out/code.tar.gz "$HOST:$REMOTE/"
if [ -f .env ]; then rscp .env "$HOST:$REMOTE/.env"; fi
rscp deploy-out/club.db "$HOST:$REMOTE/club.db.new"

echo "== 3/6. Node.js 22+ на сервере (если ещё нет) =="
rsh 'if ! command -v node >/dev/null 2>&1 || [ "$(node -p "process.versions.node.split(\".\")[0]")" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y nodejs
fi
node --version'

echo "== 4/6. Распаковка, база, зависимости =="
rsh "cd $REMOTE && tar -xzf code.tar.gz && rm -f code.tar.gz && \
  if [ -f club.db ]; then rm -f club.db.new; else mv club.db.new club.db; fi && \
  (id ogonek >/dev/null 2>&1 || useradd -r -s /usr/sbin/nologin ogonek) && \
  npm ci --omit=dev --no-audit --no-fund && chown -R ogonek:ogonek $REMOTE"

echo "== 5/6. systemd-сервис =="
rscp deploy/ogonek-bot.service "$HOST:/etc/systemd/system/ogonek-bot.service"
rsh 'systemctl daemon-reload && systemctl enable ogonek-bot >/dev/null && systemctl restart ogonek-bot && sleep 3 && systemctl is-active --quiet ogonek-bot && systemctl status ogonek-bot --no-pager -n 0 | head -6 || { journalctl -u ogonek-bot -n 30 --no-pager; exit 1; }'

echo "== 6/6. Останавливаю локального бота, чтобы не было двух polling =="
if command -v powershell.exe >/dev/null 2>&1; then
  powershell.exe -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"name='node.exe'\" | Where-Object { \$_.CommandLine -match 'src[\\\\/]index\.js' } | ForEach-Object { Stop-Process -Id \$_.ProcessId -Force }" || true
elif command -v pkill >/dev/null 2>&1; then
  pkill -f 'node src/index.js' || true
fi

echo
echo "Готово. Бот работает на $HOST как сервис ogonek-bot."
echo "Лог: ssh $HOST 'journalctl -u ogonek-bot -f'"
