import Link from "next/link";

import { Badge } from "@/components/uiora/badge/badge";
import styles from "./announcement-bar.module.css";

/**
 * 导航栏下方的站点公告条。
 *
 * 数据源是已发布公告快照（§5.6）：`kind=announcement`，由服务端在站点
 * layout 取好传进来。列表接口已按 `is_pinned DESC` 排序，所以置顶项
 * 自然排在最前；这里不筛掉非置顶项，只给置顶的加一个标记——公告条
 * 的作用是让人看见近期通知，而不是只有被置顶的那几条才算公告。
 *
 * 旧版走 `global.announcement` 设置里的短句轮播，但前台从未消费那个
 * 配置，是一个「后台能配、前台不显示」的死开关，已随本次改造退役。
 *
 * 没有 "use client"：公告条是纯展示，正文与链接都随页面一起服务端渲染。
 * Badge 本身是客户端组件，但只是静态标签，不影响取数与首屏内容。
 */
export interface AnnouncementItem {
  slug: string;
  title: string;
  excerpt: string;
  is_pinned: boolean;
}

export function AnnouncementBar({ items }: { items: AnnouncementItem[] }) {
  if (items.length === 0) return null;

  return (
    <section className={styles.bar} aria-label="站点公告">
      <ul className={styles.list}>
        {items.map((item) => (
          <li key={item.slug} className={styles.item}>
            <Badge tone="info" size="sm">
              公告
            </Badge>
            {item.is_pinned ? (
              <Badge tone="warning" size="sm">
                置顶
              </Badge>
            ) : null}
            <Link className={styles.link} href={`/p/${encodeURIComponent(item.slug)}`}>
              {item.title}
            </Link>
            {item.excerpt ? <span className={styles.excerpt}>{item.excerpt}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
