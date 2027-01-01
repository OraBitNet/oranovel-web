"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { LayoutDashboard, PenLine, Settings, UserRound } from "lucide-react";

import { UserMenu } from "@/components/uiora/user-menu/user-menu";
import { siteAuthApi } from "@/lib/api/site";
import { mediaUrl } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";

/**
 * 公开站顶栏的账号菜单。
 *
 * 会话是 HttpOnly Cookie，服务端布局只能判断「有没有登录」，拿不到昵称与
 * 头像。所以这里在客户端补一次 `/user/me`：只有登录用户才会挂载这个组件，
 * 匿名访问不会多发任何请求。
 *
 * 主题切换关掉：公开站没有明暗主题机制，挂了也是死控件。
 */
export function SiteUserMenu() {
  const router = useRouter();

  const me = useQuery({
    queryKey: ["site-me"],
    queryFn: () => siteAuthApi.me(),
    staleTime: 60_000,
    retry: false,
  });

  const logout = useMutation({ mutationFn: () => siteAuthApi.logout() });

  // 会话过期或接口异常时退回成两个纯链接：顶栏不该因为一个辅助请求而空掉。
  if (me.isError) {
    return (
      <>
        <Link href="/studio" className={styles.quietLink}>
          创作台
        </Link>
        <Link href="/me" className={styles.quietLink}>
          我的
        </Link>
      </>
    );
  }

  if (!me.data) return null;

  const { user } = me.data;
  const name = user.display_name || user.username;

  return (
    <UserMenu
      user={{
        name,
        email: user.email ?? "",
        avatarSrc: mediaUrl(user.avatar_url),
      }}
      // 公开站没有主题切换，也不展示在线状态。
      showTheme={false}
      align="end"
      items={[
        {
          label: "我的中心",
          icon: <LayoutDashboard size={16} strokeWidth={1.75} aria-hidden="true" />,
          onSelect: () => router.push("/me"),
        },
        {
          label: "账号设置",
          icon: <Settings size={16} strokeWidth={1.75} aria-hidden="true" />,
          onSelect: () => router.push("/settings/profile"),
        },
        {
          label: "我的主页",
          icon: <UserRound size={16} strokeWidth={1.75} aria-hidden="true" />,
          onSelect: () => router.push(`/u/${encodeURIComponent(user.username)}`),
        },
        {
          label: "创作台",
          icon: <PenLine size={16} strokeWidth={1.75} aria-hidden="true" />,
          onSelect: () => router.push("/studio"),
        },
      ]}
      onSignOut={async () => {
        // 失败也照样离开：会话可能已经失效，留在原页面只会让用户反复点。
        await logout.mutateAsync().catch(() => undefined);
        router.push("/");
        router.refresh();
      }}
    />
  );
}

export default SiteUserMenu;
