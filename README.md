# oranovel-web

OraBit 小说平台的前端：Next.js 16 App Router + TypeScript + Tailwind CSS。

- 后端：[oranovel-api](ssh://git@git.orabit.net:222/Orabit/oranovel-api.git)（Go JSON API）
- 公开页面（首页 / 书库 / 书籍详情 / 章节 / 用户主页）使用 **Server Components** 渲染，保证首屏 HTML 带完整内容与结构化数据。
- 管理后台（`/admin`）是从旧 Vite SPA 合并进来的客户端应用，用 App Router 真实路径 + TanStack Query。

## 目录结构

```
src/app/(site)/          公开站（Server Components，带顶栏页脚）
src/app/admin/           管理端
  layout.tsx             uiora 令牌 + 主题预引导 + noindex
  login/  setup/         公开（带 Providers，无侧栏）
  (panel)/               Providers → RequireAuth → AdminShell，下面 46 个页面
src/components/uiora/      uiora（上游源码，勿手改内部结构）
src/components/site/     公开站组件
src/components/admin/    后台外壳与 Providers
src/features/            后台 46 个业务页面（"use client"）
src/lib/api/client.ts    浏览器端取数（直连 API 子域，credentials: include）
src/lib/api/server.ts    服务端取数（内网直连，cookie 透传）
scripts/gen-admin-routes.mjs  由 sections.ts 生成 (panel) 下的路由薄壳
```

## 管理端

- 路由表唯一来源：`src/lib/admin/sections.ts`。增删页面后跑 `npm run gen:admin`，
  会重新生成 `src/app/admin/(panel)/**/page.tsx`（生成物提交进仓库）。
- 鉴权：`AdminProviders`（QueryClient）→ `RequireAuth`（会话恢复 + 跳登录）→ `AdminShell`。
- access token 只在内存；刷新页面时用 HttpOnly 的 `oranovel_admin_refresh` Cookie
  静默换新，因此刷新后不会掉线。
- 后台样式来自 uiora 的 `foundation.css`（在 `src/styles/globals.css` 里 @import），
  主题在首帧前由内联脚本写入 `<html data-theme>`，暗色模式不闪白。

## 检查

```bash
npm run typecheck
npm run lint        # 0 error / 0 warning 是当前基线
npm run build
```

## 开发

```bash
npm install
cp .env.example .env.local
npm run dev        # http://localhost:3000
```

后端单独启动。PostgreSQL 与 Redis 由外部服务提供, 连接地址通过 API 环境变量配置:

```bash
cd ../oranovel-api
go run ./cmd/oranovel migrate
go run ./cmd/oranovel serve
```

## 环境变量

最小生产模板见 `deploy/.env.example`, 完整变量清单和代码默认值见 `deploy/ENV.md`。

| 变量 | 作用域 | 说明 |
|---|---|---|
| `NEXT_PUBLIC_API_BASE` | 浏览器 | 客户端直连的 API 前缀，如 `https://api.example.com/api/v1` |
| `NEXT_PUBLIC_MEDIA_BASE` | 浏览器 | 封面等公开媒体的前缀 |
| `NEXT_PUBLIC_SITE_URL` | 浏览器 | 站点地址 |
| `API_INTERNAL_URL` | 服务端 | Server Component 取数的内网地址（如 `http://api:8080`） |
| `SITE_URL` | 服务端 | canonical / sitemap / JSON-LD 使用 |

服务端变量不要加 `NEXT_PUBLIC_` 前缀，否则会被打进浏览器 bundle。

## 取数约定

- Server Component 用 `src/lib/api/server.ts`：匿名数据 `next: { revalidate, tags }`，
  带登录态（cookie 透传）的请求一律 `cache: "no-store"`。
- 章节正文永远动态渲染：是否返回全文由后端付费墙判定，任何共享缓存都会泄漏付费内容。
- 客户端组件用 TanStack Query，直连 `NEXT_PUBLIC_API_BASE` 并 `credentials: "include"`。

## 目录

```
src/app/                 路由（公开页是 Server Component）
src/components/site/     公开页组件
src/lib/api/server.ts    服务端 fetch（信封解包、cookie 透传）
src/lib/api/catalog.ts   公开读接口的类型与调用
```

## 许可

MIT
