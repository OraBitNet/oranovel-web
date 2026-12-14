import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { getUser, type Page } from "./server";
import type {
  NotificationItem,
  ReadingActivity,
  ReadingItem,
  ReferralStats,
  SessionUser,
  ShelfItem,
  MyMembership,
  WalletBalance,
} from "./site";

/**
 * 账号中心的聚合读取。
 *
 * 「我的」页需要多个端点，但它们共享同一个会话 Cookie，所以在这里并发
 * 拉取后合成一个视图：页面只拿一次数据，失败的部分降级成空值而不是让
 * 整页 500。
 *
 * 新增端点时注意：每一项都必须是「坏了也能缺省」的。任何一项抛错就中断
 * Promise.all，整个 /me 会打不开——那是把一个辅助区域的故障放大成整页故障。
 */
export interface AccountOverview {
  user: SessionUser;
  wallet: WalletBalance;
  shelf: ShelfItem[];
  notifications: NotificationItem[];
  member: MyMembership | null;
  /** 最近阅读足迹，供「继续阅读」使用。 */
  reading: ReadingItem[];
  /** 阅读热力图与统计。 */
  activity: ReadingActivity;
  unread: number;
  /** 推广数据；功能关闭或接口失败时为 null，前端显示未开启。 */
  referral: ReferralStats | null;
}

const EMPTY_WALLET: WalletBalance = { coins_paid: 0, coins_bonus: 0, points: 0, royalty_cash: 0 };

const EMPTY_ACTIVITY: ReadingActivity = {
  days: [],
  stats: {
    total_chapters: 0,
    total_books: 0,
    total_seconds: 0,
    last30_seconds: 0,
    active_days: 0,
    current_streak: 0,
  },
};

/**
 * 当前登录用户。
 *
 * 设置页的布局与分区页面都要读它，用 React 的 cache 合并成一次请求：
 * 同一轮渲染里第二次调用直接拿结果，不会多发一次 /user/me。
 */
export const getAccountUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  if (!jar.has("oranovel_session")) return null;
  const me = await getUser<{ user: SessionUser }>("/user/me").catch(() => null);
  return me?.user ?? null;
});

export async function getAccountOverview(): Promise<AccountOverview | null> {
  const jar = await cookies();
  if (!jar.has("oranovel_session")) return null;

  const [me, wallet, shelf, notices, member, reading, activity, badge, referral] = await Promise.all([
    getUser<{ user: SessionUser }>("/user/me").catch(() => null),
    getUser<WalletBalance>("/user/me/wallet").catch(() => null),
    getUser<{ items: ShelfItem[] }>("/user/me/bookshelf").catch(() => null),
    getUser<Page<NotificationItem>>("/user/me/notifications?page=1&page_size=20").catch(() => null),
    getUser<MyMembership>("/user/me/vip").catch(() => null),
    getUser<{ items: ReadingItem[] }>("/user/me/continue-reading?limit=6").catch(() => null),
    getUser<ReadingActivity>("/user/me/reading-activity?days=365").catch(() => null),
    getUser<{ unread: number }>("/user/me/notifications/badge").catch(() => null),
    // 推广功能在后台可以整组关掉，那时这个端点返回 403，走 catch 降级成 null。
    getUser<ReferralStats>("/user/me/referral").catch(() => null),
  ]);

  if (!me?.user) return null;
  return {
    user: me.user,
    wallet: wallet ?? EMPTY_WALLET,
    shelf: shelf?.items ?? [],
    notifications: notices?.items ?? [],
    member,
    reading: reading?.items ?? [],
    activity: activity ?? EMPTY_ACTIVITY,
    unread: badge?.unread ?? 0,
    referral,
  };
}
