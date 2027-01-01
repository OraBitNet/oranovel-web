"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";

import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { siteAccountApi } from "@/lib/api/site";
import type { NotificationItem } from "@/lib/api/site";
import { timeText } from "@/lib/site";
import styles from "./messages.module.css";

/**
 * 消息页。
 *
 * 从「我的」页的通知 Tab 独立成页：消息有自己的地址，可以收藏、可以从
 * 站内信跳回来。列表仍是常驻区域，不用 uiora 的 NotificationCenter——
 * 那是为顶栏铃铛设计的浮层面板。
 *
 * 「全部已读」是前台操作，结果就地反馈（未读徽标与按钮一起消失），不弹 toast。
 */
export function MessagesView({ items, unread }: { items: NotificationItem[]; unread: number }) {
  const router = useRouter();

  const markRead = useMutation({
    mutationFn: () => siteAccountApi.markNotificationsRead(),
    onSuccess: () => router.refresh(),
  });

  return (
    <div className={styles.body}>
      <div className={styles.head}>
        <h1 className={styles.title}>消息</h1>
        <div className={styles.headActions}>
          {unread > 0 ? (
            <>
              <Badge tone="info" size="sm">
                {unread} 条未读
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                loading={markRead.isPending}
                onClick={() => markRead.mutate()}
              >
                全部已读
              </Button>
            </>
          ) : (
            <span className={styles.note}>都已读</span>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState title="没有新通知" description="追更有更新、回复被点赞时，消息会出现在这里。" />
      ) : (
        <ul className={styles.rows}>
          {items.map((item) => (
            <li key={item.ID}>
              <MessageRow item={item} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** 一条通知。未读状态除了圆点，还靠标题颜色区分，不单靠颜色传达。 */
function MessageRow({ item }: { item: NotificationItem }) {
  const time = timeText(item.CreatedAt);
  const read = item.IsRead ? "" : undefined;
  const body = (
    <>
      {item.IsRead ? null : <span className={styles.dot} aria-hidden="true" />}
      <span className={styles.main}>
        <span className={styles.itemTitle}>{item.Title}</span>
        {item.Body ? <span className={styles.itemBody}>{item.Body}</span> : null}
      </span>
      {time ? <span className={styles.time}>{time}</span> : null}
    </>
  );

  // 站内链接用 Link（走客户端导航）；没有目标时就只是一行文字。
  if (item.TargetURL) {
    return (
      <Link href={item.TargetURL} className={styles.row} data-read={read}>
        {body}
      </Link>
    );
  }
  return (
    <div className={styles.row} data-read={read}>
      {body}
    </div>
  );
}

export default MessagesView;
