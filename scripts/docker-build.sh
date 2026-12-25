#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ ${1:-} == --export && $# == 1 ]]; then
  rev=$(git rev-parse --verify HEAD)
  origin=$(git remote get-url origin)
  repo=${origin#git@github.com:}
  repo=${repo#https://github.com/}
  repo=${repo%.git}
  [[ $repo =~ ^[a-zA-Z0-9][a-zA-Z0-9-]*/[a-zA-Z0-9_.-]+$ && ${repo,,} != subboost/subboost ]] ||
    { echo 'origin 必须指向 GitHub 上的 fork。' >&2; exit 1; }
  tag=subboost-fork:sha-$rev
  echo "仅构建已提交的 HEAD 版本 $rev，未提交的修改不会打包。"
  git -c core.autocrlf=false archive "$rev" | docker build -f local/Dockerfile \
    --label "org.opencontainers.image.source=https://github.com/$repo" \
    --label "org.opencontainers.image.revision=$rev" --build-arg "APP_BUILD_SHA=$rev" -t "$tag" -
  mkdir -p data/images
  archive=data/images/subboost-${rev:0:12}.tar.gz
  tmp=$(mktemp "$archive.XXXXXXXX")
  trap 'rm -f -- "$tmp"' EXIT
  docker save "$tag" | gzip -1 > "$tmp"
  mv -T -- "$tmp" "$archive"
  sha256sum "$archive"
  exit 0
fi

if (( $# > 1 )) || [[ ${1:-} == -* ]]; then
  echo '用法: scripts/docker-build.sh [镜像名:标签|--export]' >&2
  exit 2
fi

exec docker build -f local/Dockerfile -t "${1:-subboost:local}" .
