# oranovel-web 环境变量参考

本文记录 Web 的构建期和运行期环境变量及代码默认值。最小生产配置见 [`.env.example`](.env.example)。

## 读取规则

- `NEXT_PUBLIC_*` 会进入浏览器 bundle。不得在这些变量中保存密钥。
- 修改 `NEXT_PUBLIC_*` 后必须重新构建镜像。
- `API_INTERNAL_URL` 和 `SITE_URL` 同时用于 `next build` 和运行期 Server Component。
- Compose 通过 `build.args` 将公开地址传入构建阶段, 并通过 `env_file` 将 `.env` 注入运行容器。
- 表格中的“空”表示没有显式值。

## 站点和 API

| 变量 | 代码默认值 | 作用域 | 生产要求 | 说明 |
|---|---|---|---|---|
| `SITE_URL` | `NEXT_PUBLIC_SITE_URL`, 再回落到 `http://localhost:3000` | 构建期和服务端 | 必填 | canonical, Open Graph, sitemap 和 JSON-LD 使用的站点地址 |
| `API_INTERNAL_URL` | `http://localhost:8080` | 构建期和服务端 | 必填 | Server Component 使用的 API 根地址。不要附加 `/api/v1` |
| `NEXT_PUBLIC_API_BASE` | `http://localhost:8080/api/v1` | 构建期和浏览器 | 必填 | 浏览器 API 前缀。必须包含 `/api/v1` |
| `NEXT_PUBLIC_MEDIA_BASE` | `http://localhost:8080` | 构建期和浏览器 | 必填 | 封面和公开上传文件的地址前缀 |
| `NEXT_PUBLIC_SITE_URL` | 空 | 服务端 fallback 和浏览器 | 可选 | `SITE_URL` 的兼容 fallback。生产部署优先设置 `SITE_URL` |
| `ORANOVEL_TZ` | `Asia/Shanghai` | Compose | 可选 | Compose 将其映射为容器的 `TZ` |

当前最小部署推荐让 `API_INTERNAL_URL` 使用稳定的 API 公网地址:

```ini
API_INTERNAL_URL=https://api.oranovel.example.com
```

不要使用 Compose 自动生成的容器实例名。例如 `oranovel-api-1`。

## 镜像固定运行值

生产 Dockerfile 内置以下值。通常不需要写入 `.env`。Docker 运行时仍可显式覆盖它们。

| 变量 | 镜像默认值 | 说明 |
|---|---|---|
| `NODE_ENV` | `production` | Node 运行模式 |
| `NEXT_TELEMETRY_DISABLED` | `1` | 关闭 Next.js 遥测 |
| `PORT` | `3000` | Next standalone 监听端口。Compose 固定映射宿主机 `127.0.0.1:3000` |
| `HOSTNAME` | `0.0.0.0` | 容器内监听地址 |
| `TZ` | `ORANOVEL_TZ`, 默认 `Asia/Shanghai` | 容器时区 |

如果覆盖 `PORT`, 还必须同步修改 Compose 端口映射和 Docker 健康检查。默认部署不建议覆盖。

## Dockerfile 构建参数

| 参数 | Dockerfile 默认值 | Compose 来源 | 说明 |
|---|---|---|---|
| `NODE_VERSION` | `22` | 未暴露 | Node 基础镜像版本 |
| `API_INTERNAL_URL` | `http://localhost:8080` | `${API_INTERNAL_URL}` | 构建期 Server Component API 根地址 |
| `NEXT_PUBLIC_API_BASE` | `http://localhost:8080/api/v1` | `${NEXT_PUBLIC_API_BASE}` | 写入浏览器 bundle 的 API 前缀 |
| `NEXT_PUBLIC_MEDIA_BASE` | `http://localhost:8080` | `${NEXT_PUBLIC_MEDIA_BASE}` | 写入浏览器 bundle 的媒体前缀 |
| `SITE_URL` | `http://localhost:3000` | `${SITE_URL}` | 构建期站点地址 |

虽然 Dockerfile 提供开发默认值, 但 Compose 中这四个地址由 `.env` 插值。生产部署必须在 `.env` 中显式填写, 避免空值覆盖 Dockerfile 默认值。

## 最小生产配置

```ini
SITE_URL=https://oranovel.example.com
API_INTERNAL_URL=https://api.oranovel.example.com
NEXT_PUBLIC_API_BASE=https://api.oranovel.example.com/api/v1
NEXT_PUBLIC_MEDIA_BASE=https://api.oranovel.example.com
ORANOVEL_TZ=Asia/Shanghai
```

## 本地开发配置

仓库根目录的 [`.env.example`](../.env.example) 提供本地开发值:

```ini
NEXT_PUBLIC_API_BASE=http://localhost:8080/api/v1
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_MEDIA_BASE=http://localhost:8080
API_INTERNAL_URL=http://localhost:8080
SITE_URL=http://localhost:3000
```

复制后使用:

```bash
cp .env.example .env.local
npm run dev
```

## 修改后的生效方式

| 修改项 | 需要重建镜像 | 只需重启容器 |
|---|---|---|
| `NEXT_PUBLIC_API_BASE` | 是 | 否 |
| `NEXT_PUBLIC_MEDIA_BASE` | 是 | 否 |
| `SITE_URL` | 建议 | 仅动态路径可能生效 |
| `API_INTERNAL_URL` | 建议 | 运行期请求会读取新值 |
| `ORANOVEL_TZ` | 否 | 是 |

生产环境统一使用以下命令可避免构建值和运行值不一致:

```bash
docker compose up -d --build --force-recreate web
```
