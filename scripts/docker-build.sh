#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if (( $# > 1 )) || [[ ${1:-} == -* ]]; then
  echo '用法: scripts/docker-build.sh [镜像名:标签]' >&2
  exit 2
fi

exec docker build -f local/Dockerfile -t "${1:-subboost:local}" .
