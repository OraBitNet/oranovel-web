import type { Metadata } from "next";
import Link from "next/link";

import { Badge } from "@/components/uiora/badge/badge";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { getCached } from "@/lib/api/server";
import type { SiteCampaignView } from "@/lib/api/site";
import { siteUrl } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";
import cStyles from "@/features/campaign/campaign.module.css";

// 活动列表匿名可缓存：60 秒重新生成；发布/下线走 API 侧 revalidateTag("campaign")。
export const revalidate = 60;

/** 活动类型的中文标签；未知类型原样回退到 code。 */
const TYPE_LABEL: Record<string, string> = {
  task: "任务活动",
  checkin: "每日签到",
  writing_contest: "征文活动",
  contest: "征文活动",
  flash_free: "限时免费",
  recharge_promo: "充值促销",
};

function typeLabel(type: string): string {
  return TYPE_LABEL[type] ?? type;
}

/** 只取日期部分（YYYY-MM-DD），活动时间范围用。 */
function dateText(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function generateMetadata(): Metadata {
  return {
    title: "活动中心",
    description: "参与站内活动，完成任务领取书币与奖励。",
    alternates: { canonical: `${siteUrl()}/campaign` },
  };
}

export default async function CampaignListPage() {
  // 后端不可达时 getCached 返回 null，按空数组降级为「暂无活动」而不是 500。
  const views =
    (await getCached<SiteCampaignView[]>("/user/campaigns", {
      revalidate: 60,
      tags: ["campaign"],
    }).catch(() => null)) ?? [];

  return (
    <>
      <div className={styles.pageHead}>
        <div className={styles.stack}>
          <h1 className={styles.pageTitle}>活动中心</h1>
          <p className={styles.secondary}>参与站内活动，完成任务即可领取书币与奖励。</p>
        </div>
      </div>

      {views.length === 0 ? (
        <div className={styles.spaced}>
          <EmptyState
            title="暂无进行中的活动"
            description="新的活动上线后会显示在这里，敬请期待。"
            action={<Link href="/books">去书库看看</Link>}
          />
        </div>
      ) : (
        <div className={cStyles.list}>
          {views.map((view) => {
            const campaign = view.campaign;
            const claimable = view.nodes.filter((n) => n.status === "claimable").length;
            const range = [dateText(campaign.start_at), dateText(campaign.end_at)]
              .filter(Boolean)
              .join(" – ");
            return (
              <Link
                key={campaign.code}
                href={`/campaign/${encodeURIComponent(campaign.code)}`}
                className={cStyles.card}
              >
                <div className={cStyles.cardHead}>
                  <h2 className={cStyles.cardTitle}>{campaign.title}</h2>
                  <Badge tone="info" size="sm">
                    {typeLabel(campaign.campaign_type)}
                  </Badge>
                </div>
                {range ? <p className={cStyles.cardMeta}>{range}</p> : null}
                <p className={cStyles.claimHint} data-active={claimable > 0 ? "" : undefined}>
                  {claimable > 0 ? `${claimable} 个奖励可领取` : "查看活动详情并参与"}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
