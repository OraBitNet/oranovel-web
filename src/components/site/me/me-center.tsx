"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";

import { Avatar } from "@/components/uiora/avatar/avatar";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/uiora/tabs/tabs";
import { siteAuthApi } from "@/lib/api/site";
import { mediaUrl } from "@/lib/site";
import type { AccountOverview } from "@/lib/api/account";
import { InviteTab } from "./invite-tab";
import { OverviewTab } from "./overview-tab";
import { ShelfTab } from "./shelf-tab";
import styles from "./me-center.module.css";

/**
 * 「我的」页外壳：身份卡 + 三个 Tab。
 *
 * 身份卡常驻在 Tab 之外：它回答「我是谁」，不管当前在看哪个面板都成立。
 * 三个面板是同一个账号的对等方面，所以用 uiora 的 Tabs（它本就是为「同一对象
 * 的对等面板」设计的），而不是拆成三个路由或一屏平铺。
 *
 * 通知与设置不在 Tab 里：它们是可深链、可收藏的独立页面（/messages 与
 * /settings），身份卡上保留两个入口链接。
 *
 * Tab 状态只放 useState，不写回 URL：本页是 force-dynamic，
 * router.replace('/me?tab=…') 会让 Next 重新渲染这个 Server Component，
 * 也就是重跑一遍 getAccountOverview() 的全部请求，切一次 Tab 打九个请求。
 * /me 又是 robots.txt 里 disallow 的私有页，没有深链与分享需求。
 */

const TABS = [
  { value: "overview", label: "总览" },
  { value: "shelf", label: "书架" },
  { value: "invite", label: "邀请" },
] as const;

type TabValue = (typeof TABS)[number]["value"];

const isTab = (value: string): value is TabValue =>
  TABS.some((item) => item.value === value);

export function MeCenter({
  overview,
  todayDate,
  initialTab,
  siteBase,
}: {
  overview: AccountOverview;
  /** YYYY-MM-DD，服务端时区。热力图的右边缘用它，不用本机的今天。 */
  todayDate: string;
  /** 来自 `?tab=`，只作为首屏初值；非法值回落到总览。 */
  initialTab: string;
  /** 站点对外地址。后端未配置 site_url 时用来补齐邀请链接的相对路径。 */
  siteBase: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabValue>(isTab(initialTab) ? initialTab : "overview");

  const logout = useMutation({
    mutationFn: () => siteAuthApi.logout(),
    // 退出后回首页。失败也照样走：会话可能已经失效，留在原页面只会让用户
    // 反复点一个没反应的按钮。
    onSuccess: () => {
      router.push("/");
      router.refresh();
    },
    onError: () => {
      router.push("/");
      router.refresh();
    },
  });

  const { user, member, unread } = overview;
  const name = user.display_name || user.username;
  const isMember = member?.is_member ?? false;
  const level = member?.level ?? 0;
  const expiresAt = member?.snapshot?.expires_at ?? null;

  return (
    <div className={styles.page}>
      <section className={styles.identity} aria-label="账号信息">
        <Avatar name={name} src={mediaUrl(user.avatar_url)} size="xl" />
        <div className={styles.identityMain}>
          <div className={styles.nameRow}>
            <h1 className={styles.name}>{name}</h1>
            {isMember ? (
              <Badge tone="info" size="sm">
                会员 Lv.{level}
              </Badge>
            ) : (
              <Badge tone="neutral" size="sm">
                普通读者
              </Badge>
            )}
          </div>
          <p className={styles.handle}>@{user.username}</p>
          {user.bio ? <p className={styles.bio}>{user.bio}</p> : null}
          {isMember && expiresAt ? (
            <p className={styles.metaRow}>会员有效期至 {expiresAt.slice(0, 10)}</p>
          ) : null}
        </div>
        <div className={styles.identityActions}>
          {/* 全页唯一的主操作是充值，其余入口一律 secondary 或 ghost：
              uiora 规则「一个界面一个 primary button」。 */}
          <Link href="/recharge" className={styles.primaryLink}>
            充值书币
          </Link>
          <Link href="/messages" className={styles.quietLink}>
            消息{unread > 0 ? `（${unread}）` : ""}
          </Link>
          <Link href="/settings/profile" className={styles.quietLink}>
            设置
          </Link>
          {isMember ? (
            <Link href="/vip" className={styles.quietLink}>
              会员权益
            </Link>
          ) : (
            <Link href="/vip" className={styles.quietLink}>
              开通会员
            </Link>
          )}
          <Link href="/studio" className={styles.quietLink}>
            创作台
          </Link>
          <Link href={`/u/${encodeURIComponent(user.username)}`} className={styles.quietLink}>
            我的主页
          </Link>
          <Button variant="ghost" size="sm" loading={logout.isPending} onClick={() => logout.mutate()}>
            退出登录
          </Button>
        </div>
      </section>

      <Tabs value={tab} onValueChange={(value) => setTab(value as TabValue)}>
        <TabsList aria-label="用户中心分区">
          {TABS.map((item) => (
            <TabsTrigger key={item.value} value={item.value}>
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview">
          <OverviewTab overview={overview} todayDate={todayDate} />
        </TabsContent>
        <TabsContent value="shelf">
          <ShelfTab items={overview.shelf} />
        </TabsContent>
        <TabsContent value="invite">
          <InviteTab referral={overview.referral} siteBase={siteBase} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default MeCenter;
