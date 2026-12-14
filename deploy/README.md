# oranovel-web 部署

此 Compose 只运行核心 `web` 服务。API, TLS 和反向代理均由外部服务提供。

完整变量清单, 代码默认值和构建期说明见 [`ENV.md`](ENV.md)。最小生产模板见 [`.env.example`](.env.example)。

## 1. 外部依赖

启动前准备:

- Docker Engine 24+
- Docker Compose v2
- 已经可访问的 OraNovel API
- 外部 OpenResty, Nginx, Caddy 或 1Panel 反向代理

浏览器和 Server Component 默认访问同一个 API 公网域名。这样构建期和运行期都不依赖跨 Compose 的容器名称或网络。

## 2. 最小启动

```bash
cd deploy
cp .env.example .env
vim .env
```

修改四个地址:

```ini
SITE_URL=https://oranovel.example.com
API_INTERNAL_URL=https://api.oranovel.example.com
NEXT_PUBLIC_API_BASE=https://api.oranovel.example.com/api/v1
NEXT_PUBLIC_MEDIA_BASE=https://api.oranovel.example.com
```

`API_INTERNAL_URL` 不带 `/api/v1`。`NEXT_PUBLIC_API_BASE` 必须带 `/api/v1`。

先确认 API 可达:

```bash
curl -i https://api.oranovel.example.com/api/v1/user/ping
```

再启动 Web:

```bash
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 web
```

## 3. 反向代理

Web 仅发布到宿主机回环地址:

```text
127.0.0.1:3000
```

1Panel 或宿主机上的 OpenResty 应代理到:

```text
http://127.0.0.1:3000
```

TLS, 域名和安全响应头由外部反向代理管理。Compose 不再启动 Caddy。

## 4. 验证

验证容器中的配置:

```bash
docker compose exec web node -e "console.log(process.env.API_INTERNAL_URL)"
```

验证 Web 容器可以访问 API:

```bash
docker compose exec web node -e "fetch(process.env.API_INTERNAL_URL + '/api/v1/user/ping').then(async r => console.log(r.status, await r.text())).catch(e => { console.error(e); process.exit(1) })"
```

验证公网站点:

```bash
curl -i https://oranovel.example.com
```

## 5. 构建说明

`NEXT_PUBLIC_*` 会在 `next build` 时写入浏览器 bundle。修改这些变量后必须重新构建镜像:

```bash
docker compose up -d --build --force-recreate web
```

`API_INTERNAL_URL` 由构建期预渲染和运行期 Server Component 使用。推荐填写稳定的公网 API 地址, 不要填写自动生成的容器实例名。

## 6. 必须匹配的 API 设置

API 端至少应满足:

```ini
ORANOVEL_CORS_ORIGINS=https://oranovel.example.com
ORANOVEL_COOKIE_DOMAIN=.oranovel.example.com
ORANOVEL_COOKIE_SECURE=true
ORANOVEL_COOKIE_SAMESITE=lax
```

前端和 API 使用不同注册域时才需要 `SameSite=none`, 且必须保持 `Secure=true`。
