"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { AppToastProvider } from "@/lib/toast/app-toast";

/**
 * 公开站的 client boundary。
 *
 * 公开页面本身是 Server Component，但 uiora 组件与 TanStack Query 必须跑在
 * 浏览器里。这一层提供 QueryClient 与全局提示上下文。
 *
 * QueryClient 用 useState 持有而不是模块级单例：模块级实例在开发态热更新与
 * 并发请求下会串数据。
 */
export function SiteProviders({ children }: { children: ReactNode }) {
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
      <AppToastProvider>{children}</AppToastProvider>
    </QueryClientProvider>
  );
}
