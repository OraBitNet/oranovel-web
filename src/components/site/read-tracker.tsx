"use client";

import { useEffect, useRef } from "react";
import { siteNovelApi } from "@/lib/api/site";

/**
 * 阅读心跳。
 *
 * 每 30 秒上报一次阅读时长与当前进度（万分位），并在页面隐藏时补一次。
 * 它只负责「记录」：写入 Redis 缓冲、由 Worker 批量落库，失败静默 ——
 * 统计缺失不该打断阅读。
 *
 * 计时用 document.hidden 判断可见性：切到别的标签页不算阅读时间，
 * 否则一本书挂一晚上能刷出十小时的「阅读时长」。
 */
export function ReadTracker({
  bookId,
  chapterId,
  wordCount,
}: {
  bookId: number;
  chapterId: number;
  wordCount: number;
}) {
  const active = useRef(0);
  const maxProgress = useRef(0);
  // 当前位置的段落锚点：后端据此在读者重进本章时把正文滚回原处。
  const paraHash = useRef("");

  useEffect(() => {
    active.current = 0;
    maxProgress.current = 0;
    let last = Date.now();

    const tick = () => {
      const now = Date.now();
      const elapsed = Math.round((now - last) / 1000);
      last = now;
      // 心跳间隔上限 60 秒：长时间挂起后的一次调用不该记一整段。
      if (!document.hidden && elapsed > 0 && elapsed <= 60) {
        active.current += elapsed;
      }
    };

    const progress = () => {
      // 段落锚点：取视口中线上方一点的那一段（elementFromPoint 是 O(1)，
      // 比遍历几百个段落做 rect 计算便宜）。工具条吸顶到 112px，取 160。
      const hit = document
        .elementFromPoint(window.innerWidth / 2, 160)
        ?.closest<HTMLElement>("[data-para]");
      if (hit?.dataset.para) paraHash.current = hit.dataset.para;

      const doc = document.documentElement;
      const total = doc.scrollHeight - window.innerHeight;
      if (total <= 0) return;
      const ratio = Math.min(1, Math.max(0, window.scrollY / total));
      maxProgress.current = Math.max(maxProgress.current, Math.round(ratio * 10000));
    };

    const flush = (keepalive = false) => {
      tick();
      const seconds = active.current;
      if (seconds < 5) return;
      active.current = 0;
      // 失败静默：心跳是统计，不打断阅读。
      void siteNovelApi
        .heartbeat(bookId, chapterId, seconds, maxProgress.current, paraHash.current)
        .catch(() => undefined);
      void keepalive;
    };

    const interval = window.setInterval(tick, 15_000);
    const beat = window.setInterval(() => flush(), 30_000);
    const onScroll = () => progress();
    const onVisibility = () => {
      if (document.hidden) flush();
      else last = Date.now();
    };
    const onHide = () => flush(true);

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onHide);

    // 记一次初始进度：读者可能一进来就在页尾。
    progress();

    return () => {
      window.clearInterval(interval);
      window.clearInterval(beat);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onHide);
      flush();
    };
  }, [bookId, chapterId, wordCount]);

  return null;
}
