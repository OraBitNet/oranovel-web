import type { Metadata } from "next";
import "./globals.css";
import { site, siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: `${site.name} · 在线小说阅读`,
    template: `%s · ${site.name}`,
  },
  description: site.description,
  openGraph: { type: "website", siteName: site.name, locale: "zh_CN" },
};

/**
 * 首帧之前把主题写到 <html>。
 *
 * 放在根 layout 的 <head> 里，而不是某个路由组的 children 里：
 *   - 放进 children，React hydration 时会把它当成普通节点重新渲染，
 *     触发「Encountered a script tag while rendering React component」
 *     与 hydration 文本不一致；
 *   - 只放进某个路由组，其它分组就没有主题（公开站曾经就是白底）。
 *
 * 后台有自己的主题来源（localStorage 里的用户选择），在 admin/layout 里
 * 再覆盖一次；公开站与认证页只跟随系统偏好。
 */
const THEME_BOOTSTRAP = `(function(){try{var t=document.documentElement.dataset.theme;if(!t){var d=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.setAttribute("data-theme",d?"dark":"light");}if(!document.documentElement.dataset.accent){document.documentElement.setAttribute("data-accent","neutral");}}catch(e){document.documentElement.setAttribute("data-theme","light");}})();`;

// 根布局只负责 html/body 与全局样式。前台顶栏页脚在 (site)/layout.tsx，
// 管理端的外壳在 admin 下，两者互不继承，避免后台带上站点的导航。
//
// props 用显式类型而不是 Next 生成的 LayoutProps：后者由 `next build` 写进
// .next/types，干净检出的仓库里并不存在。CI 先跑 typecheck 再 build，
// 用生成类型会让类型检查在没有任何代码错误时失败。
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning：主题引导脚本会在 hydration 前写入
    // data-theme / data-accent，与服务端 HTML 必然不一致，这是有意的。
    <html lang="zh-CN" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      </head>
      <body className="min-h-full bg-[color:var(--background)] text-[color:var(--foreground)]">
        {children}
      </body>
    </html>
  );
}
