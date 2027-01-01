"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import Link from "next/link";

import { Badge } from "@/components/uiora/badge/badge";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { SegmentedControl } from "@/components/uiora/segmented-control/segmented-control";
import type { ShelfItem } from "@/lib/api/site";
import { mediaUrl, statusLabel, statusTone } from "@/lib/site";
import styles from "./shelf.module.css";

/**
 * 书架 Tab。
 *
 * 筛选用 SegmentedControl 而不是 Tabs：全部 / 有更新 / 追更中是同一份书架数据
 * 的三个视图，这正是 segmented-control 的定义；Tabs 换的是整块面板，用在这里
 * 会让筛选看起来像导航。
 */

const FILTERS = [
  { value: "all", label: "全部" },
  { value: "unread", label: "有更新" },
  { value: "subscribed", label: "追更中" },
] as const;

type Filter = (typeof FILTERS)[number]["value"];

const isFilter = (value: string): value is Filter => FILTERS.some((f) => f.value === value);

export function ShelfTab({ items }: { items: ShelfItem[] }) {
  const [filter, setFilter] = useState<Filter>("all");

  const shown = useMemo(() => {
    if (filter === "unread") return items.filter((item) => item.has_unread_update);
    if (filter === "subscribed") return items.filter((item) => item.auto_subscribe);
    return items;
  }, [filter, items]);

  if (items.length === 0) {
    return (
      <EmptyState
        title="书架还是空的"
        description="在书库或书籍详情页把想读的书加入书架，之后可以从这里接着读。"
        action={
          <Link href="/books" className={styles.quietLink}>
            去书库
          </Link>
        }
      />
    );
  }

  return (
    <div className={styles.body}>
      <div className={styles.toolbar}>
        <SegmentedControl
          label="书架筛选"
          options={FILTERS.map((f) => ({ value: f.value, label: f.label }))}
          value={filter}
          onValueChange={(value) => setFilter(isFilter(value) ? value : "all")}
        />
        <span className={styles.count}>{shown.length} 部</span>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          title="没有符合条件的书"
          description="换个筛选条件，或者去书库找些新书。"
          action={
            <button type="button" className={styles.quietLink} onClick={() => setFilter("all")}>
              看全部书架
            </button>
          }
        />
      ) : (
        <ul className={styles.rows}>
          {shown.map((item) => (
            <li key={item.book_id}>
              <ShelfRow item={item} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** 一行一本书：封面 + 标题 + 进度，整行是一条链接。 */
function ShelfRow({ item }: { item: ShelfItem }) {
  const href = item.last_chapter_id
    ? `/books/${item.book_id}/chapters/${item.last_chapter_id}`
    : `/books/${item.book_id}`;
  const progress =
    item.last_chapter_no > 0 ? `读到第 ${item.last_chapter_no} 章` : `共 ${item.total_chapters} 章`;
  // 后端给的是相对路径（/uploads/...），要补上媒体域。
  const cover = mediaUrl(item.cover_url);

  return (
    <Link href={href} className={styles.row}>
      <span className={styles.cover}>
        {cover ? (
          <Image
            src={cover}
            alt={`${item.title} 封面`}
            fill
            sizes="40px"
            className={styles.coverImage}
          />
        ) : (
          <span className={styles.coverFallback} aria-hidden="true">
            {item.title.slice(0, 2)}
          </span>
        )}
      </span>
      <span className={styles.main}>
        <span className={styles.title}>{item.title}</span>
        <span className={styles.meta}>
          <Badge tone={statusTone(item.status)} size="sm">
            {statusLabel(item.status)}
          </Badge>
          <span>{progress}</span>
        </span>
      </span>
      <span className={styles.badges}>
        {item.has_unread_update ? (
          <Badge tone="info" size="sm">
            有更新
          </Badge>
        ) : null}
        {item.auto_subscribe ? (
          <Badge tone="neutral" size="sm" outline>
            自动订阅
          </Badge>
        ) : null}
      </span>
    </Link>
  );
}
