# 从源码或 GHCR 部署 SubBoost

本指南适用于这个 fork。在 Linux 或 WSL 的仓库根目录运行命令，需要 Bash、Docker Engine 和支持 `up --wait` 的 Docker Compose 插件。首次创建环境文件还需要 OpenSSL。Windows 上可在 WSL 中使用 Docker Desktop 提供的 Docker 命令。

[源码构建](../scripts/docker-build.sh)使用 [local/Dockerfile](../local/Dockerfile)。无论镜像来自本机还是 GHCR，[部署脚本](../scripts/docker-deploy.sh)都使用 [local/docker-compose.image.yml](../local/docker-compose.image.yml)，由同一项目管理 PostgreSQL、应用和定时任务。上游的 `local/scripts/install.sh` 默认拉取上游镜像。

**已有 `subboost-preview` 容器和 `.env.docker-preview` 的环境，直接看[更新已有预览](#更新已有预览)。** 首次初始化适用于空项目。更换项目名会切到另一套数据卷，重新生成加密密钥会导致原订阅无法解密。

## 首次从源码启动

```bash
docker compose version
./scripts/docker-deploy.sh init
./scripts/docker-build.sh
./scripts/docker-deploy.sh up
```

1. `init` 在仓库根目录创建权限为 `600` 的 `.env.docker`，随机生成数据库密码、加密密钥、登录和定时任务密钥、首次设置令牌。已有文件会保留，命令以非零状态退出。已有数据库请先找回配套环境文件。
2. 构建脚本默认生成 `subboost:local`，无需在宿主机安装 Node.js。也可以运行 `./scripts/docker-build.sh subboost:custom`，再把环境文件的 `SUBBOOST_IMAGE` 改为 `subboost:custom`。
3. `up` 使用已有应用镜像，依次等待数据库健康、应用启动并通过 `/api/health/ready` 检查，再启动定时任务。应用容器启动时自动执行 Prisma 迁移。
4. 首次创建管理员时，在可信设备上打开 `.env.docker`，将 `http://127.0.0.1:3000/login#setup-token=<令牌>` 中的 `<令牌>` 替换为 `LOCAL_SETUP_TOKEN` 的值，再用浏览器打开完整链接。如果调整过 `APP_URL`，同步替换链接开头的地址。请勿分享初始化链接。创建管理员后使用[普通登录页](http://127.0.0.1:3000/login)。

### 环境与端口

| 设置 | 默认值 | 说明 |
| --- | --- | --- |
| `SUBBOOST_PROJECT` | `subboost-fork` | 在终端设置，控制 Compose 项目及卷名 |
| `SUBBOOST_ENV_FILE` | `.env.docker` | 在终端设置，使用绝对路径或相对仓库根目录的路径 |
| `SUBBOOST_IMAGE` | `subboost:local` | 在环境文件中填写完整镜像名和标签。终端同名变量优先 |
| `SUBBOOST_BIND_ADDRESS` | `127.0.0.1` | 默认仅监听本机 |
| `SUBBOOST_PORT` | `3000` | 宿主机端口，容器内部始终为 3000 |
| `APP_URL` | `http://127.0.0.1:3000` | 客户端实际使用的访问地址，决定生成的订阅链接 |

修改端口时同步调整 `APP_URL`。经 HTTPS 反向代理对外提供服务时，填写外部完整地址，代理转发到本机端口。仅在受信任的代理清洗并重写转发头时开启 `TRUST_PROXY_HEADERS`。数据库、密钥和绑定参数以环境文件为准，脚本不会执行文件中的 shell 命令。请将环境文件保存在根目录受忽略的 `.env.*` 路径或仓库外。

## 从 GHCR 拉取

[CI 工作流](../.github/workflows/ci.yml)在 GitHub fork 的 `main` 收到推送或手动运行 CI 时，先执行现有检查，再发布 Linux AMD64 和 ARM64 镜像。拉取请求只运行检查。首次使用时在 fork 的 Actions 页面启用工作流，确认仓库允许写入 Packages。发布作业使用 GitHub 提供的令牌。

镜像名为小写的 `ghcr.io/<账户>/<仓库>`，标签为 `latest` 和 `sha-<完整提交 SHA>`。确认 CI 中的 `publish-fork-image` 成功后再拉取。服务器需要本仓库的 `scripts/docker-*.sh` 和 `local/docker-compose.image.yml`，保持目录结构即可。第一次部署先执行 `./scripts/docker-deploy.sh init`，然后编辑 `.env.docker`，例如这个 fork 对应的镜像为

```dotenv
SUBBOOST_IMAGE=ghcr.io/zhang-hong-yang/subboost:latest
```

私有镜像按 [GitHub 容器仓库说明](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)登录，使用具有读取包权限的凭据。凭据交给 Docker 保管，无需写入 SubBoost 环境文件。

```bash
# 仅私有镜像需要这一步，按提示输入凭据
docker login ghcr.io
./scripts/docker-deploy.sh pull
```

`pull` 先拉取配置中的应用镜像，成功后执行部署。镜像发布不会自动重启服务器。生产环境建议记录可回退的完整提交标签。

## 更新与日常操作

在同一个项目、同一份环境文件下操作。更新前备份数据库和密钥，确认命令成功后再继续。升级可能执行数据库迁移。

```bash
./scripts/docker-backup.sh
```

**源码部署**在工作区干净时使用下列命令。使用自定义镜像标签时，构建命令需要带上同一标签。

```bash
git pull --ff-only && ./scripts/docker-build.sh && ./scripts/docker-deploy.sh up
```

**GHCR 部署**确认环境文件中的镜像标签，执行 `./scripts/docker-deploy.sh pull`。只调整环境参数时执行 `./scripts/docker-deploy.sh up`。

[Compose 入口](../scripts/docker-compose.sh)自动选择与部署一致的项目和环境文件。下列命令分别用于查看状态、查看日志、核对配置和检查默认端口。

```bash
./scripts/docker-compose.sh ps
./scripts/docker-compose.sh logs --tail=100 app db cron
./scripts/docker-compose.sh config --quiet
curl -fsS http://127.0.0.1:3000/api/health/ready
```

健康接口应返回 `{"ok":true,"database":"ready"}`。端口被占用时调整环境文件中的端口和访问地址。若提示找不到应用镜像，请先构建对应标签或选择 `pull`。若迁移失败，保留原卷和备份并查阅应用日志。停止服务可用 `./scripts/docker-compose.sh stop`。请勿使用 `down -v` 清理正式项目，它会删除数据库卷。

## 备份与恢复

[备份脚本](../scripts/docker-backup.sh)从当前项目运行中的 `db` 执行 `pg_dump -Fc`，再用 `pg_restore` 读完整个归档。验证成功后在 `data/backups/<项目名>/<UTC 时间>-<随机后缀>/` 保存以下文件。

- `database.dump` 保存 PostgreSQL 数据。
- `config.env` 保存对应的环境文件，包括 `ENCRYPTION_KEY`。文件包含明文密钥，备份目录权限为 `700`，两个文件权限为 `600`。请加密保存到其他设备。脚本不会自动清理旧备份。

备份不包含镜像或源码。另行记录构建提交和镜像标签。恢复前准备好对应版本的镜像。若使用外部数据库，这个脚本只备份 Compose 的 `db`，需单独备份实际使用的数据库。

### 恢复到独立项目

在新的 Bash 终端操作。选一个从未使用的项目名和空闲端口，先启动空数据库，再导入并启动应用。示例使用本机 13001 端口。原环境的绑定地址、端口和访问地址只在副本中修改。首次检查前留意定时任务可能按备份内的计划刷新订阅。

```bash
set -e
backup='data/backups/subboost-fork/替换为实际备份目录名'
export SUBBOOST_PROJECT="subboost-restore-$(date -u +%Y%m%d%H%M%S)"
export SUBBOOST_ENV_FILE=".env.$SUBBOOST_PROJECT"
unset SUBBOOST_IMAGE
test -s "$backup/database.dump"
test ! -e "$SUBBOOST_ENV_FILE"
install -m 600 "$backup/config.env" "$SUBBOOST_ENV_FILE"
sed -i 's/^SUBBOOST_PORT=.*/SUBBOOST_PORT=13001/;s/^SUBBOOST_BIND_ADDRESS=.*/SUBBOOST_BIND_ADDRESS=127.0.0.1/;s|^APP_URL=.*|APP_URL=http://127.0.0.1:13001|' "$SUBBOOST_ENV_FILE"
./scripts/docker-compose.sh up -d --wait --wait-timeout 120 db
./scripts/docker-compose.sh exec -T db sh -ec \
  'pg_restore --single-transaction --exit-on-error --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  < "$backup/database.dump"
./scripts/docker-deploy.sh up
curl -fsS http://127.0.0.1:13001/api/health/ready
```

确认能够登录、查看订阅和获取 YAML 后再决定是否切换。若出现解密错误，先核对备份配套的环境文件。退出这个终端即可结束临时环境变量的作用。

## 更新已有预览

本节仅适用于之前用 [源码 Compose](../local/docker-compose.yml) 启动的 `subboost-preview` 项目。原先的 `.env.docker-preview` 没有提交到仓库。请沿用同一份环境文件和项目名，保留现有数据库。下列命令先备份，再仅更新应用容器。`SUBBOOST_IMAGE` 供备份脚本解析镜像版 Compose 文件使用，不会拉取镜像。恢复这类备份时还需在环境文件副本中添加 `SUBBOOST_IMAGE=subboost-preview-app:latest`，并确保该镜像在本机可用。

```bash
set -e
SUBBOOST_PROJECT=subboost-preview SUBBOOST_ENV_FILE=.env.docker-preview \
  SUBBOOST_IMAGE=subboost-preview-app:latest ./scripts/docker-backup.sh

preview=(docker compose -p subboost-preview --env-file .env.docker-preview -f local/docker-compose.yml)
"${preview[@]}" build app
"${preview[@]}" up -d --no-deps --no-build app
"${preview[@]}" ps
```

若预览使用 13000 端口，可从 [本机预览](http://127.0.0.1:13000/) 进入。
