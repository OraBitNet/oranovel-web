import Link from "next/link";
import { Badge } from "@/components/uiora/badge/badge";
import type { TocEntry } from "@/lib/api/catalog";
import { accessLabel, accessTone } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";

/**
 * 目录列表。纯展示，链接由服务端拼好 —— 章节页是动态内容，
 * 这里不做任何客户端预取。付费状态用 uiora 的 Badge 表达。
 */
export function TocList({ bookId, items }: { bookId: number; items: TocEntry[] }) {
  if (items.length === 0) {
    return <p className={styles.muted}>暂无章节。</p>;
  }
  const label = (state: string) => accessLabel(state);
  return (
    <ol className={styles.rows}>
      {items.map((entry) => (
        <li key={entry.id}>
          <Link
            href={`/books/${bookId}/chapters/${entry.id}`}
            className={styles.rowLink}
          >
            <span className={`${styles.rank} ${styles.tocNo}`}>{entry.chapter_no}</span>
            <span className={styles.rowTitle}>{entry.title}</span>
            {label(entry.state) ? (
              <Badge tone={accessTone(entry.state)} size="sm">
                {label(entry.state)}
              </Badge>
            ) : null}
          </Link>
        </li>
      ))}
    </ol>
  );
}
