import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { MessagesView } from "@/components/site/messages/messages-view";
import { getUser, type Page } from "@/lib/api/server";
import type { NotificationItem } from "@/lib/api/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "消息",
  robots: { index: false, follow: false },
};

/**
 * 消息页。
 *
 * 通知从「我的」页的 Tab 独立出来：消息有自己的地址，可以收藏、可以从
 * 其它页面直接跳回来。数据在服务端取，未登录时跳登录页并带回跳地址。
 */
export default async function MessagesPage() {
  const jar = await cookies();
  if (!jar.has("oranovel_session")) {
    redirect(`/sign?next=${encodeURIComponent("/messages")}`);
  }

  const [list, badge] = await Promise.all([
    getUser<Page<NotificationItem>>("/user/me/notifications?page=1&page_size=30").catch(() => null),
    getUser<{ unread: number }>("/user/me/notifications/badge").catch(() => null),
  ]);

  return <MessagesView items={list?.items ?? []} unread={badge?.unread ?? 0} />;
}
