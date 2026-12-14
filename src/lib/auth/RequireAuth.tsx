"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

import { useAuth } from "./AuthProvider";

/**
 * 管理端鉴权门。
 *
 * 会话恢复（静默刷新）由 AuthProvider 完成；这里只做三件事：
 * 等待恢复完成、未登录跳登录页、已登录放行。
 * next 参数用完整路径，登录后可以直接回到原页面。
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading || user) return;
    // 会话恢复（refresh Cookie → /auth/me）在 AuthProvider 里进行；只有它
    // 明确失败后 user 才会保持 null。此时才跳登录，next 记下当前页。
    // 登录页本身不需要被再"跳"一次，否则 next 会层层嵌套。
    if (pathname?.startsWith("/admin/login")) return;
    router.replace(`/admin/login?next=${encodeURIComponent(pathname || "/admin")}`);
  }, [loading, user, router, pathname]);

  if (loading) {
    return (
      <div className="login-page">
        <p className="muted">正在载入…</p>
      </div>
    );
  }
  if (!user) {
    // 跳转发生在 effect 中；这一帧先渲染同样的占位，避免闪现未授权内容。
    return (
      <div className="login-page">
        <p className="muted">正在跳转到登录页…</p>
      </div>
    );
  }
  return <>{children}</>;
}
