"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight, List, Settings2 } from "lucide-react";

import styles from "./reader.module.css";

/**
 * 手机端底部操作条。
 *
 * 触屏读者的拇指够不到顶部工具条，因此把四个高频动作下沉到底部：
 * 上一章 / 目录 / 设置 / 下一章。桌面由 CSS 隐藏 —— 同一屏不出现两套翻页入口。
 */
export function ReaderDock({
  prevHref,
  nextHref,
  onOpenToc,
  onOpenSettings,
}: {
  prevHref: string | null;
  nextHref: string | null;
  onOpenToc: () => void;
  onOpenSettings: () => void;
}) {
  return (
    <nav className={styles.dock} aria-label="阅读操作">
      {prevHref ? (
        <Link href={prevHref} className={styles.dockItem} aria-label="上一章">
          <ChevronLeft size={18} strokeWidth={1.75} />
          <span>上一章</span>
        </Link>
      ) : (
        <span className={styles.dockItem} data-disabled aria-hidden="true">
          <ChevronLeft size={18} strokeWidth={1.75} />
          <span>上一章</span>
        </span>
      )}

      <button type="button" className={styles.dockItem} onClick={onOpenToc}>
        <List size={17} strokeWidth={1.75} />
        <span>目录</span>
      </button>

      <button type="button" className={styles.dockItem} onClick={onOpenSettings}>
        <Settings2 size={17} strokeWidth={1.75} />
        <span>设置</span>
      </button>

      {nextHref ? (
        <Link href={nextHref} className={styles.dockItem} aria-label="下一章">
          <ChevronRight size={18} strokeWidth={1.75} />
          <span>下一章</span>
        </Link>
      ) : (
        <span className={styles.dockItem} data-disabled aria-hidden="true">
          <ChevronRight size={18} strokeWidth={1.75} />
          <span>下一章</span>
        </span>
      )}
    </nav>
  );
}
