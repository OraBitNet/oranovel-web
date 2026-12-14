import { Suspense } from "react";
import { AdminProviders } from "@/components/admin/admin-providers";
import LoginPage from "@/features/auth/LoginPage";

// 登录页与向导是公开的：它们同样需要 QueryClient（安装状态查询、登录请求），
// 但不经过 RequireAuth 与侧栏。
//
// 必须包一层 Suspense：LoginPage 读 useSearchParams()（next/username 回填），
// App Router 在静态生成阶段会要求它处于 suspense 边界内。
export default function Page() {
  return (
    <AdminProviders>
      <Suspense fallback={<p className="login-page muted">正在载入…</p>}>
        <LoginPage />
      </Suspense>
    </AdminProviders>
  );
}
