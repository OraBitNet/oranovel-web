"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { ArcProvider } from "@/components/arc/lib/arc-provider";
import { SiteSessionGuard } from "@/lib/auth/site-session-guard";
import { AppToastProvider } from "@/lib/toast/app-toast";
import { SiteFooter, SiteHeader, type NavItem } from "./site-header";
import { ReferralCapture } from "./referral-capture";
import styles from "@/styles/site-shell.module.css";

/**
 * 公开站的 client boundary。
 *
 * Server Component 页面不能挂 Provider，但 Arc 组件与 TanStack Query 都要在
 * 客户端跑，顶栏又要知道当前路径才能标记激活项。于是把外壳做成客户端组件，
 * 页面内容作为 children 从 Server Component 传进来 —— children 仍是服务端
 * 渲染的，只有外壳这一层进入客户端 bundle。
 */
export function SiteShell({
  children,
  nav,
  footerNav,
  legalNav,
  loggedIn,
  noticeBar,
}: {
  children: ReactNode;
  nav: NavItem[];
  footerNav: NavItem[];
  legalNav: NavItem[];
  loggedIn: boolean;
  /** 服务端取数并渲染好的公告条；为空时组件自身不输出任何内容。 */
  noticeBar: ReactNode;
}) {
  const pathname = usePathname() ?? "/";
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: false },
          mutations: { retry: 0 },
        },
      }),
  );

  // 阅读页用更宽的内容列：目录栏 + 正文两栏需要空间，760px 会把侧栏挤掉。
  const reading = /^\/books\/\d+\/chapters\/\d+/.test(pathname);
  // 码字台是工作台：工具条自己贴着顶栏吸顶，稿纸要一路铺到页面底部，所以去掉
  // main 的上内边距，并让整块页脚让位 —— 它只会把稿纸往下推。
  const writing = /^\/studio\/books\/[^/]+\/chapters\//.test(pathname);

  return (
    <ArcProvider link={Link} image={Image}>
      <QueryClientProvider client={queryClient}>
        <AppToastProvider>
          <SiteSessionGuard loggedIn={loggedIn} />
          {/* 推广链接落地归因：只读一次地址栏的 ?ref=，全站生效。 */}
          <ReferralCapture />
          <div
            className={styles.shell}
            data-reading={reading ? "" : undefined}
            data-writing={writing ? "" : undefined}
          >
            <SiteHeader items={nav} pathname={pathname} loggedIn={loggedIn} />
            {noticeBar}
            <main
              className={`${styles.main}${reading ? ` ${styles.mainReader}` : ""}${writing ? ` ${styles.mainWriter}` : ""}`}
            >
              {children}
            </main>
            <SiteFooter items={footerNav} legalNav={legalNav} />
          </div>
        </AppToastProvider>
      </QueryClientProvider>
    </ArcProvider>
  );
}
