"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { AppToastProvider } from "@/lib/toast/app-toast";
import { AuthProvider } from "@/lib/auth/AuthProvider";

/**
 * 管理端的 client boundary。
 *
 * 之所以整段都在 client：uiora 组件、TanStack Query 与 AuthProvider 都依赖
 * 浏览器 API（localStorage / window），而公开页是纯 Server Component，
 * 两者共享同一个根布局，只能在 /admin 这一层划出边界。
 *
 * QueryClient 放在 component state 里而不是模块作用域：模块级单例在
 * Next 的开发态热更新与多请求复用下会串数据，React 官方也要求每次
 * 渲染树拥有独立的 client。
 */
export function AdminProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: false },
          mutations: { retry: 0 },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AppToastProvider>
        <AuthProvider>{children}</AuthProvider>
      </AppToastProvider>
    </QueryClientProvider>
  );
}
