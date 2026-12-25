#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

env_file=${SUBBOOST_ENV_FILE:-.env.docker}
if [[ ! -f "$env_file" ]]; then
  echo "找不到 $env_file。首次使用请运行 scripts/docker-deploy.sh init" >&2
  exit 1
fi

# 这些值必须与备份的环境文件一致，避免继承宿主机上其他项目的配置。
unset POSTGRES_DB POSTGRES_USER POSTGRES_PASSWORD DATABASE_URL ENCRYPTION_KEY JWT_SECRET CRON_SECRET
unset LOCAL_SETUP_TOKEN TRUST_PROXY_HEADERS APP_URL SUBBOOST_PORT SUBBOOST_BIND_ADDRESS
exec docker compose -p "${SUBBOOST_PROJECT:-subboost-fork}" --env-file "$env_file" \
  -f local/docker-compose.image.yml "$@"
