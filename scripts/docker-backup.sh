#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."

if (( $# )); then
  echo '用法: scripts/docker-backup.sh' >&2
  exit 2
fi
compose=./scripts/docker-compose.sh
"$compose" config --quiet
backups=data/backups/${SUBBOOST_PROJECT:-subboost-fork}
mkdir -p "$backups"
stage=$(mktemp -d "$backups/.partial-XXXXXXXX")
trap 'rm -f -- "$stage/database.dump" "$stage/config.env"; rmdir -- "$stage"' EXIT

"$compose" exec -T db sh -ec 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$stage/database.dump"
# 读完整个归档，目录检查无法发现所有截断错误。
"$compose" exec -T db pg_restore --file=/dev/null < "$stage/database.dump"
cp -- "${SUBBOOST_ENV_FILE:-.env.docker}" "$stage/config.env"
chmod 600 "$stage/config.env"
destination="$backups/$(date -u +%Y%m%dT%H%M%SZ)-${stage##*.partial-}"
mv -- "$stage" "$destination"
trap - EXIT
echo "备份已验证并保存到 $destination。config.env 包含解密密钥，请与数据库备份一起安全保管。"
