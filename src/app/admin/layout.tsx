import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: { default: "OraBit 后台", template: "%s · OraBit 后台" },
  robots: { index: false, follow: false },
};

/**
 * 在首帧之前把主题写到 <html>：uiora 的暗色变量挂在 :root[data-theme="dark"]，
 * 若等到 hydration 后再设置，暗色用户会看到一次白闪。
 *
 * 这是一段内联脚本，必须在 head 中同步执行，因此不能用组件状态。
 */
const THEME_BOOTSTRAP = `(function(){try{var t=localStorage.getItem("oranovel.admin.theme");document.documentElement.setAttribute("data-theme",t==="dark"?"dark":"light");}catch(e){document.documentElement.setAttribute("data-theme","light");}document.documentElement.setAttribute("data-accent","neutral");})();`;

/**
 * 管理端根布局。
 *
 * 这一层只做三件事：加载 uiora 的设计令牌与后台外壳样式、预置主题、
 * 把后台排除在抓取之外。Providers 与外壳在 (panel) 分组里，
 * 登录页与安装向导因此不带侧栏，也不必等鉴权完成。
 */
export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return (
    <div className="admin-root">
      <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      {children}
    </div>
  );
}
