"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Search } from "lucide-react";

import { Avatar } from "@/components/uiora/avatar/avatar";
import { Kbd } from "@/components/uiora/kbd/kbd";
import { mediaUrl } from "@/lib/site";
import type { SessionUser } from "@/lib/api/site";
import { SettingsCommand } from "./settings-command";
import {
  SETTINGS_FOCUS_EVENT,
  SETTINGS_FOCUS_STORAGE_KEY,
  SETTINGS_SECTIONS,
} from "./settings-sections";
import styles from "./settings.module.css";

export function SettingsShell({
  user,
  children,
}: {
  user: SessionUser;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const reduceMotion = useReducedMotion() ?? false;
  const [commandOpen, setCommandOpen] = useState(false);
  const name = user.display_name || user.username;

  useEffect(() => {
    function reveal(id: string) {
      if (!id) return;
      window.requestAnimationFrame(() => {
        const target = document.getElementById(id);
        if (!target) return;
        target.scrollIntoView({
          block: "center",
          behavior: reduceMotion ? "auto" : "smooth",
        });
        const focusable = target.matches(
          'input:not([type="hidden"]), textarea, select, button, a[href], [role="slider"], [role="switch"], [tabindex="0"]',
        )
          ? target
          : target.querySelector<HTMLElement>(
              'input:not([type="hidden"]), textarea, select, button, a[href], [role="slider"], [role="switch"], [tabindex="0"]',
            );
        focusable?.focus({ preventScroll: true });
        target.setAttribute("data-settings-target", "");
        window.setTimeout(() => {
          target.removeAttribute("data-settings-target");
        }, 1500);
      });
    }

    const pending = window.sessionStorage.getItem(SETTINGS_FOCUS_STORAGE_KEY);
    if (pending) {
      window.sessionStorage.removeItem(SETTINGS_FOCUS_STORAGE_KEY);
      reveal(pending);
    }

    function onFocusSetting(event: Event) {
      reveal((event as CustomEvent<string>).detail);
    }

    window.addEventListener(SETTINGS_FOCUS_EVENT, onFocusSetting);
    return () => window.removeEventListener(SETTINGS_FOCUS_EVENT, onFocusSetting);
  }, [pathname, reduceMotion]);

  return (
    <section className={styles.root} aria-labelledby="settings-title">
      <div className={styles.frame}>
        <header className={styles.header}>
          <div className={styles.headerTitle}>
            <h1 id="settings-title">设置</h1>
            <p>管理账号、安全、阅读与通知偏好</p>
          </div>

          <button
            type="button"
            className={styles.commandTrigger}
            aria-haspopup="dialog"
            aria-expanded={commandOpen}
            onClick={() => setCommandOpen(true)}
          >
            <Search size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>搜索设置</span>
            <Kbd
              keys="mod+k"
              size="sm"
              listen
              onTrigger={() => setCommandOpen(true)}
            />
          </button>

          <Link href="/me" className={styles.headerAvatar} aria-label="打开个人主页">
            <Avatar name={name} src={mediaUrl(user.avatar_url)} size="sm" />
          </Link>
        </header>

        <div className={styles.body}>
          <aside className={styles.aside}>
            <nav aria-label="设置分区">
              <ul className={styles.navList}>
                {SETTINGS_SECTIONS.map((section) => {
                  const active = pathname === section.href;
                  const Icon = section.icon;
                  return (
                    <li key={section.href}>
                      <Link
                        href={section.href}
                        className={styles.navItem}
                        title={section.description}
                        aria-current={active ? "page" : undefined}
                      >
                        {active ? (
                          <motion.span
                            className={styles.navHighlight}
                            layoutId="settings-nav-highlight"
                            aria-hidden="true"
                            transition={
                              reduceMotion
                                ? { duration: 0 }
                                : { type: "spring", visualDuration: 0.3, bounce: 0.08 }
                            }
                          />
                        ) : null}
                        <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                        <span className={styles.navLabel}>{section.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className={styles.account}>
              <Avatar name={name} src={mediaUrl(user.avatar_url)} size="md" />
              <span>
                <strong>{name}</strong>
                <small>@{user.username}</small>
              </span>
            </div>
          </aside>

          <div className={styles.content}>{children}</div>
        </div>
      </div>

      <SettingsCommand open={commandOpen} onOpenChange={setCommandOpen} />
    </section>
  );
}

export default SettingsShell;
