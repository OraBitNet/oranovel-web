"use client";

import type { ReactNode } from "react";

import { AdminProviders } from "@/components/admin/admin-providers";
import { AdminShell } from "@/components/admin/AdminShell";
import { RequireAuth } from "@/lib/auth/RequireAuth";

/**
 * 需要登录的后台外壳：Providers → 鉴权门 → 侧栏。
 *
 * 顺序有讲究：QueryClient 必须在 RequireAuth 之外，否则会话恢复过程中的
 * 请求没有缓存容器；RequireAuth 又必须在 AdminShell 之外，避免未登录时
 * 先渲染出侧栏再跳走。
 */
export default function PanelLayout({ children }: { children: ReactNode }) {
  return (
    <AdminProviders>
      <RequireAuth>
        <AdminShell>{children}</AdminShell>
      </RequireAuth>
    </AdminProviders>
  );
}
