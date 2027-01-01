# oranovel-web

Next.js 16 App Router 前端。公开站是 Server Component，管理端是客户端应用。

## 边界

- 不直连数据库、不 import Go 代码；所有数据走 `/api/v1`。
- 公开页必须是 Server Component，并实现 `generateMetadata`。
- 客户端组件取数用 TanStack Query，不手写 `useEffect` + `fetch`。
- uiora 组件在 `src/components/uiora/`，只按文档的 props 使用，不改造内部结构。

## 路由

- `src/app/(site)/` 公开站（首页 / 书库 / 书籍详情 / 章节 / 用户主页 / 搜索）
- `src/app/admin/login`、`admin/setup` 公开
- `src/app/admin/(panel)/` 需要登录；46 个页面由 `npm run gen:admin` 从
  `src/lib/admin/sections.ts` 生成，**不要手改生成物**。

## 取数

- 服务端：`src/lib/api/server.ts` → `API_INTERNAL_URL`（内网）。
- 浏览器：`src/lib/api/client.ts` → `NEXT_PUBLIC_API_BASE`，`credentials: "include"`。
- 带用户态的请求必须 `no-store`；章节页 `force-dynamic`。

## 认证

- access token 只放内存；刷新靠 HttpOnly Cookie `oranovel_admin_refresh`。
- 会话恢复：`AuthProvider` 启动时调 `authApi.me()`，401 时 client 自动 refresh 重试一次。
- 登录/刷新/登出三个端点不做 401 重试（避免密码错误触发循环）。

## 提示与 Toast

- 统一入口 `useAppToast()`（`src/lib/toast/app-toast.tsx`），业务组件不再直接 import `useToastStack`。
- 成功文案来自后端 `envelope.message`；只有纯客户端动作（复制、音频播放）才允许本地文案。
- 错误一律走 `apiErrorMessage` / `toast.apiError`，不写局部 `errorText` / `errorMessage`。
- toast 不作为前台动作的唯一反馈：按钮 loading、`ActionButton`、`ConfirmMorph` 的就地确认优先；toast 只补充控件装不下的信息（数量、耗时、请求 ID）。
- 无法就地展示进度的长操作（清理、合成、批量重算）用 `toast.promise`，同一 id 从 loading 变形为结果。
- 时长、去重窗口、并发上限由 `AppToastProvider` 统一，调用方不传 `duration`。

## 命令

```bash
npm run dev        # http://localhost:3000
npm run typecheck
npm run lint       # 基线：0 error / 0 warning
npm run build
npm run gen:admin  # 改过 sections.ts 之后
```
