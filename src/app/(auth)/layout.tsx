import type { Metadata } from "next";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import "@/styles/globals.css";

import { readInstallStatus, shouldRedirectToInstall } from "@/lib/api/install-status";
import { SiteProviders } from "@/components/site/site-providers";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * 登录 / 注册的布局。
 *
 * 刻意不套 (site) 的 SiteShell：登录页占满一屏、不显示站点头尾，
 * 也不该因为「是否登录」而改变外观。这里仍要引入 uiora 的设计令牌
 * （styles/globals.css 里 @import 了 foundation.css）。(site) 与 admin
 * 各自引入，认证路由组是独立的一支，漏了它 uiora 组件的间距与圆角会全部失效。
 *
 * 页面本身仍是 Server Component：内容在服务端渲染好再传进来，
 * 只有 SiteProviders 这一层进入客户端 bundle。
 *
 * 未安装时同样跳到安装向导：这个路由组不继承 (site) 的布局，而登录、注册、
 * 找回密码在站点还没装好时都用不了（没有账号可登录），让用户撞到一个
 * 必然失败的表单没有意义。
 */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const installStatus = await readInstallStatus();
  if (shouldRedirectToInstall(installStatus)) {
    redirect("/admin/setup");
  }

  return <SiteProviders>{children}</SiteProviders>;
}
