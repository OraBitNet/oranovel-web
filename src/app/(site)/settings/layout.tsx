import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getAccountUser } from "@/lib/api/account";
import { SettingsShell } from "@/components/site/settings/settings-shell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "设置",
  robots: { index: false, follow: false },
};

/**
 * 账号设置外壳。
 *
 * 会话检查放在布局：五个分区都不存在匿名可看的版本，未登录直接跳登录页
 * 并带回跳地址。用户数据同样在布局取一次，左栏的身份卡与分区页面共用
 * 同一个 cache 结果。
 */
export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const user = await getAccountUser();
  if (!user) {
    redirect(`/sign?next=${encodeURIComponent("/settings/profile")}`);
  }

  return <SettingsShell user={user}>{children}</SettingsShell>;
}
