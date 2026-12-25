#!/usr/bin/env bash
set -euo pipefail
umask 077

caller=$PWD
script=$(realpath -- "$0")
cd "$(dirname "$script")/.."
compose=./scripts/docker-compose.sh
deploy=./scripts/docker-deploy.sh
backup=./scripts/docker-backup.sh
unset SUBBOOST_IMAGE

die() { echo "错误：$*" >&2; exit 1; }

menu() {
  cat <<'HELP'
SubBoost · Fork 管理
  1  运行状态         2  更新镜像
  3  查看日志         4  备份数据
  5  重启应用         6  健康检查
  7  启动服务         8  停止服务
  0  退出

subboost status | logs [app|db|cron] | backup | restart | doctor | up | stop
subboost update                     拉取当前 fork 的 GHCR latest
subboost update /路径/镜像.tar.gz   加载可信的离线镜像包
HELP
}

doctor() {
  "$compose" config --quiet
  local running service
  running=$("$compose" ps --status running --services)
  for service in db app cron; do
    grep -Fxq "$service" <<<"$running" || die "$service 未运行，请用 subboost logs $service 检查。"
  done
  "$deploy" check || die "应用或数据库尚未就绪。"
  echo '应用、数据库就绪，定时任务容器正在运行。'
}

migrations() {
  "$compose" exec -T db sh -ec 'psql -XAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
    -c "SELECT id, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY id"'
}

update() (
  local container old ref env_file repo source archive candidate image revision before after pending=""
  doctor
  container=$("$compose" ps -q app)
  old=$(docker inspect -f '{{.Image}}' "$container")
  ref=$(docker inspect -f '{{.Config.Image}}' "$container")
  env_file=$(realpath -- "${SUBBOOST_ENV_FILE:-.env.docker}")
  grep -Fxq "SUBBOOST_IMAGE=$ref" "$env_file" || die '运行镜像与环境文件不一致，请先核对 SUBBOOST_IMAGE。'
  source=$(docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.source"}}' "$old")
  repo=$(sed -n 's/^SUBBOOST_FORK=//p' "$env_file")
  repo=${repo:-${source#https://github.com/}}
  repo=${repo,,}
  [[ $repo =~ ^[a-z0-9][a-z0-9-]*/[a-z0-9_.-]+$ && $repo != subboost/subboost ]] ||
    die '无法确定 fork 来源，请在环境文件中设置 SUBBOOST_FORK=你的账户/仓库。'

  # pull 和 load 都可能重写当前标签。校验或备份失败时让原标签继续指向运行中的镜像。
  restore_tag() {
    if [[ $(docker image inspect -f '{{.Id}}' "$ref") != "$old" ]]; then
      docker tag "$old" "$ref"
    fi
  }
  trap 'if [[ -n $pending ]]; then rm -f -- "$pending"; fi; restore_tag' EXIT

  if (( $# )); then
    archive=$1
    [[ $archive = /* ]] || archive=$caller/$archive
    [[ -f $archive ]] || die '找不到镜像包。'
    candidate=$(tar -xOf "$archive" manifest.json | python3 -c '
import json,sys
entry, = json.load(sys.stdin)
tag, = entry["RepoTags"]
print(tag)
') || die '需要 docker save 导出的单镜像包。'
    [[ $candidate =~ ^subboost-fork:sha-[a-f0-9]{40}$ ]] || die '离线镜像标签不符合 fork 导出格式。'
    docker load -i "$archive"
  else
    candidate=ghcr.io/$repo:latest
    docker pull "$candidate" || die '拉取失败，现有服务照常运行。也可以使用 subboost update 镜像包路径。'
  fi
  image=$(docker image inspect -f '{{.Id}}' "$candidate")
  source=$(docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.source"}}' "$image")
  revision=$(docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$image")
  [[ ${source,,} == "https://github.com/$repo" && $revision =~ ^[a-f0-9]{40}$ ]] ||
    die '镜像来源或提交号校验失败，未切换服务。'
  [[ $(docker image inspect -f '{{.Os}}/{{.Architecture}}' "$image") == \
     "$(docker image inspect -f '{{.Os}}/{{.Architecture}}' "$old")" ]] ||
    die '镜像平台与当前服务不一致。'
  if (( $# )); then
    [[ $candidate == "subboost-fork:sha-$revision" ]] || die '离线镜像标签与提交号不一致。'
  else
    candidate=ghcr.io/$repo:sha-$revision
    docker tag "$image" "$candidate"
  fi
  if [[ $image == "$old" ]]; then
    echo "当前已运行 $revision，无需更新。"
    trap - EXIT
    return
  fi

  # 保留原环境文件及其软链接，只有新服务就绪后才切换持久配置。
  pending=$(mktemp "$env_file.update.XXXXXXXX")
  awk -v image="$candidate" '/^SUBBOOST_IMAGE=/{ $0="SUBBOOST_IMAGE="image; n++ } {print} END{exit n!=1}' \
    "$env_file" > "$pending"
  SUBBOOST_ENV_FILE="$pending" "$compose" config --quiet
  before=$(migrations)
  [[ -n $before ]] || die '未找到迁移记录，已取消更新。'
  "$backup"
  "$compose" stop cron
  if SUBBOOST_IMAGE="$candidate" "$deploy" up && mv -T -- "$pending" "$env_file"; then
    trap - EXIT
    echo "已更新至 $revision。"
    return
  fi

  "$compose" stop cron app
  if after=$(migrations) && [[ $before == "$after" ]]; then
    restore_tag
    "$deploy" up || die '旧版未能恢复，请检查日志和更新前的备份。'
    die '更新失败，已恢复旧镜像。'
  fi
  die '迁移记录已变化或无法确认。应用与定时任务已停止，请核对更新前的备份，避免旧版写入新数据库。'
)

cmd=${1:-menu}
if (( $# )); then shift; fi
case "$cmd" in
  help|-h|--help) menu; exit 0 ;;
  menu)
    menu
    [[ -t 0 ]] || exit 0
    read -rp '请选择操作 [0] ' choice
    case "$choice" in
      1) cmd=status ;;
      2)
        read -rp '输入离线镜像包路径，或输入 ghcr 拉取最新版。直接回车取消 ' target
        [[ -n $target ]] || exit 0
        cmd=update
        if [[ $target != ghcr ]]; then set -- "$target"; fi ;;
      3) cmd=logs ;;
      4) cmd=backup ;;
      5) cmd=restart ;;
      6) cmd=doctor ;;
      7) cmd=up ;;
      8) read -rp '确认停止整个服务？[y/N] ' answer; [[ $answer == y ]] || exit 0; cmd=stop ;;
      0|'') exit 0 ;;
      *) die '无效选项。' ;;
    esac ;;
esac

if (( $# > 1 )) || [[ $# == 1 && $cmd != update && $cmd != logs ]]; then die '参数错误，请运行 subboost help。'; fi
case "$cmd" in
  update|backup|up|start|restart|stop)
    exec 9<.
    flock -n 9 || die '已有管理操作正在执行。' ;;
esac
case "$cmd" in
  status) echo "SubBoost Fork · $PWD"; "$compose" ps -a ;;
  logs)
    [[ ${1:-app} =~ ^(app|db|cron)$ ]] || die '日志服务名应为 app、db 或 cron。'
    "$compose" logs -f --tail=100 "$@" ;;
  doctor) doctor ;;
  backup) "$backup" ;;
  up|start) "$deploy" up ;;
  restart) "$compose" stop cron app; "$deploy" up ;;
  stop) "$compose" stop ;;
  update) update "$@" ;;
  *) die '未知命令，请运行 subboost help。' ;;
esac
