"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { Avatar } from "@/components/uiora/avatar/avatar";
import { Button } from "@/components/uiora/button/button";
import { mediaUrl } from "@/lib/site";
import type { SessionUser } from "@/lib/api/site";
import styles from "./settings.module.css";

/**
 * 设置页外壳：左栏是身份与分区导航，右栏是当前分区。
 *
 * 分区是真实路由而不是页内 Tab：每个分区都能直接打开、能被浏览器记住，
 * 也不需要靠 JS 状态判断「现在在哪一段」。导航用 Link + aria-current，
 * 读屏与浏览器历史都按原生链接处理。
 */
const SECTIONS = [
  { href: "/settings/profile", label: "个人资料" },
  { href: "/settings/security", label: "账号安全" },
  { href: "/settings/connections", label: "登录与绑定" },
  { href: "/settings/reading", label: "阅读偏好" },
  { href: "/settings/notifications", label: "通知" },
] as const;

export function SettingsShell({ user, children }: { user: SessionUser; children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const name = user.display_name || user.username;

  return (
    <div className={styles.page}>
      <aside className={styles.aside}>
        <div className={styles.identity}>
          <Avatar name={name} src={mediaUrl(user.avatar_url)} size="md" />
          <div className={styles.identityText}>
            <h1 className={styles.title}>设置</h1>
            <p className={styles.handle}>@{user.username}</p>
          </div>
        </div>

        <nav className={styles.nav} aria-label="设置分区">
          {SECTIONS.map((section) => {
            const active = pathname === section.href;
            return (
              <Button
                key={section.href}
                asChild
                variant={active ? "secondary" : "ghost"}
                size="sm"
                className={styles.navLink}
              >
                <Link href={section.href} aria-current={active ? "page" : undefined}>
                  {section.label}
                </Link>
              </Button>
            );
          })}
        </nav>
      </aside>

      <div className={styles.content}>{children}</div>
    </div>
  );
}

export default SettingsShell;
