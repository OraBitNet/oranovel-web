"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { ArcProvider } from "@/components/arc/lib/arc-provider";
import { AppToastProvider } from "@/lib/toast/app-toast";

/**
 * 公开站的 client boundary。
 *
 * 公开页面本身是 Server Component，但 Arc 组件与 TanStack Query 必须跑在
 * 浏览器里。这一层只负责两件事：把 Arc 的 <a>/<img> 换成 next/link 与
 * next/image（Arc 的链接与图片都经 ArcProvider 走），以及提供 QueryClient。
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
    <ArcProvider link={Link} image={Image}>
      <QueryClientProvider client={queryClient}>
        <AppToastProvider>{children}</AppToastProvider>
      </QueryClientProvider>
    </ArcProvider>
  );
}
