#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

env_file=${SUBBOOST_ENV_FILE:-.env.docker}
compose=./scripts/docker-compose.sh
if (( $# > 1 )); then
  echo '用法: scripts/docker-deploy.sh [init|up|pull|check]' >&2
  exit 2
fi

check_ready() {
  "$compose" exec -T app node -e '
    fetch("http://"+process.env.HOSTNAME+":3000/api/health/ready", {signal: AbortSignal.timeout(2000)})
      .then(async r => { if (!r.ok || !(await r.json()).ok) process.exitCode = 1 })
      .catch(() => { process.exitCode = 1 })
  '
}

case "${1:-up}" in
  check) check_ready; exit 0 ;;
  init)
    umask 077
    if [[ -e "$env_file" || -L "$env_file" ]]; then
      echo "$env_file 已存在，保留原文件和密钥。" >&2
      exit 1
    fi
    image=subboost:local
    if [[ -n ${SUBBOOST_FORK:-} ]]; then
      repo=${SUBBOOST_FORK,,}
      if [[ ! $repo =~ ^[a-z0-9][a-z0-9-]*/[a-z0-9_.-]+$ || $repo == subboost/subboost ]]; then
        echo '请将 SUBBOOST_FORK 设置为自己的 GitHub 账户/仓库。' >&2
        exit 1
      fi
      image=ghcr.io/$repo:latest
    fi
    password=$(openssl rand -hex 18)
    encryption=$(openssl rand -hex 32)
    jwt=$(openssl rand -hex 32)
    cron=$(openssl rand -hex 32)
    setup=$(openssl rand -hex 32)
    set -C
    cat > "$env_file" <<EOF
SUBBOOST_IMAGE=$image
POSTGRES_DB=subboost
POSTGRES_USER=subboost
POSTGRES_PASSWORD=$password
DATABASE_URL=postgresql://subboost:$password@db:5432/subboost?schema=public
ENCRYPTION_KEY=$encryption
JWT_SECRET=$jwt
CRON_SECRET=$cron
LOCAL_SETUP_TOKEN=$setup
TRUST_PROXY_HEADERS=false
SUBBOOST_BIND_ADDRESS=127.0.0.1
SUBBOOST_PORT=3000
APP_URL=http://127.0.0.1:3000
EOF
    echo "已创建 $env_file。请核对镜像、端口和 APP_URL，并妥善保管此文件。"
    exit 0
    ;;
  up) ;;
  pull) "$compose" pull app ;;
  *)
    echo '用法: scripts/docker-deploy.sh [init|up|pull|check]' >&2
    exit 2
    ;;
esac

"$compose" up -d --wait --wait-timeout 120 db
"$compose" up -d --no-deps --pull never app
# 启动时先执行数据库迁移，等应用能够查询 PostgreSQL 后再启动定时任务。
for ((attempt=1; attempt<=60; attempt++)); do
  if check_ready 2>/dev/null; then
    "$compose" up -d --no-deps cron
    echo "SubBoost 已就绪，应用端口映射如下"
    "$compose" port app 3000
    exit 0
  fi
  sleep 2
done
echo '应用未就绪，请运行 scripts/docker-compose.sh logs --tail=100 app db 检查。' >&2
exit 1
