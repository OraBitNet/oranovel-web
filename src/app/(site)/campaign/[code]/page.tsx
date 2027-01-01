import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { Badge } from "@/components/uiora/badge/badge";
import { Progress } from "@/components/uiora/progress/progress";
import { CheckinButton, ClaimButton } from "@/features/campaign/CampaignActions";
import { getUser } from "@/lib/api/server";
import type {
  SiteCampaignNode,
  SiteCampaignReward,
  SiteCampaignUIBlock,
  SiteCampaignView,
} from "@/lib/api/site";
import { mediaUrl, siteUrl } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";
import cStyles from "@/features/campaign/campaign.module.css";

type Params = { params: Promise<{ code: string }> };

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

const STATUS_META: Record<
  SiteCampaignNode["status"],
  { label: string; tone: "neutral" | "success" | "info" | "warning" | "danger" }
> = {
  in_progress: { label: "进行中", tone: "neutral" },
  claimable: { label: "可领取", tone: "info" },
  claimed: { label: "已领取", tone: "success" },
  grant_pending: { label: "发放中", tone: "warning" },
};

/** 只取日期部分（YYYY-MM-DD）。 */
function dateText(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function nodeMetric(node: SiteCampaignNode): string {
  const metric = node.meta?.metric;
  return typeof metric === "string" && metric ? metric : "";
}

/** 某个指标下的最大档位目标，用于 progress 区块的整体进度条。 */
function maxTarget(view: SiteCampaignView, metric: string): number {
  const targets = view.nodes
    .filter((n) => !metric || !nodeMetric(n) || nodeMetric(n) === metric)
    .map((n) => n.target)
    .filter((t) => t > 0);
  return targets.length ? Math.max(...targets) : 0;
}

/** 把指标数值转成可读文本：秒数按分钟，签到天数按天，其余原样。 */
function metricValueText(value: number, metric: string, unit?: string): string {
  const isSeconds =
    metric === "read_seconds" || metric.includes("second") || metric.endsWith("_seconds");
  if (isSeconds) {
    const minutes = Math.round(value / 60);
    return unit ? `${minutes} ${unit}` : `${minutes} 分钟`;
  }
  if (metric === "checkin_days") return `${Math.round(value)} 天`;
  return unit ? `${Math.round(value)} ${unit}` : String(Math.round(value));
}

function rewardText(reward: SiteCampaignReward): string {
  let base: string;
  switch (reward.type) {
    case "bonus_coins":
      base = reward.coins ? `${reward.coins} 书币` : "书币奖励";
      break;
    case "coupon":
      base = "优惠券";
      break;
    case "exposure_quota":
      base = reward.quota ? `曝光配额 ×${reward.quota}` : "曝光配额";
      break;
    case "badge":
      base = "徽章";
      break;
    default:
      base = reward.type || "奖励";
  }
  if (reward.type === "bonus_coins" && reward.expire_days && reward.expire_days > 0) {
    return `${base}（${reward.expire_days} 天有效）`;
  }
  return base;
}

/**
 * 区块列表：优先用 `ui_config.blocks`；运营未配置时给「进度 + 档位」的
 * 通用详情，保证详情页任何活动都能参与，而不是一片空白。
 */
function resolveBlocks(view: SiteCampaignView): SiteCampaignUIBlock[] {
  const blocks = view.campaign.ui_config?.blocks;
  if (Array.isArray(blocks) && blocks.length > 0) return blocks;
  const metric = view.nodes.map(nodeMetric).find(Boolean) ?? "";
  return [
    { type: "progress", title: "活动进度", metric },
    { type: "tier_list", title: "奖励档位" },
  ];
}

/* -------------------------------------------------------------- 区块组件 */

function BannerBlock({ block }: { block: SiteCampaignUIBlock }) {
  const image = mediaUrl(block.image);
  return (
    <div className={cStyles.banner}>
      {image ? (
        // 运营配置的图片可能是任意外链，用原生 img，避免 next/image 域名白名单限制。
        // eslint-disable-next-line @next/next/no-img-element
        <img className={cStyles.bannerImage} src={image} alt={block.title ?? "活动"} />
      ) : null}
      <div className={cStyles.bannerBody}>
        {block.title ? <h2 className={cStyles.bannerTitle}>{block.title}</h2> : null}
        {block.subtitle ? <p className={cStyles.muted}>{block.subtitle}</p> : null}
        {block.link ? (
          <Link href={block.link} className={cStyles.bannerLink}>
            了解详情
          </Link>
        ) : null}
      </div>
    </div>
  );
}

function ProgressBlock({ block, view }: { block: SiteCampaignUIBlock; view: SiteCampaignView }) {
  const metric = block.metric || view.nodes.map(nodeMetric).find(Boolean) || "read_seconds";
  const current = view.progress[metric] ?? 0;
  const target = maxTarget(view, metric) || current || 1;
  const label = block.label ?? block.title ?? "活动进度";
  return (
    <div className={cStyles.block}>
      <div className={cStyles.progressMeta}>
        <span>{label}</span>
        <span>
          {metricValueText(current, metric, block.unit)} / {metricValueText(target, metric, block.unit)}
        </span>
      </div>
      <Progress value={current} max={target} showValue />
    </div>
  );
}

function TierListBlock({ block, view }: { block: SiteCampaignUIBlock; view: SiteCampaignView }) {
  return (
    <div className={cStyles.block}>
      <h2 className={cStyles.blockTitle}>{block.title ?? "奖励档位"}</h2>
      {view.nodes.length === 0 ? (
        <p className={cStyles.muted}>暂无可领取的档位。</p>
      ) : (
        <div className={cStyles.nodes}>
          {view.nodes.map((node) => {
            const metric = nodeMetric(node);
            const status = STATUS_META[node.status] ?? { label: node.status, tone: "neutral" as const };
            return (
              <div key={node.key} className={cStyles.node}>
                <div className={cStyles.nodeMain}>
                  <div className={cStyles.nodeHead}>
                    <span className={cStyles.nodeTarget}>
                      {metricValueText(node.target, metric)}
                    </span>
                    <Badge tone={status.tone} size="sm">
                      {status.label}
                    </Badge>
                  </div>
                  <Progress value={node.progress} max={node.target > 0 ? node.target : 1} showValue />
                  <p className={cStyles.nodeReward}>奖励：{rewardText(node.reward)}</p>
                </div>
                <div className={cStyles.nodeAction}>
                  <ClaimButton code={view.campaign.code} nodeKey={node.key} status={node.status} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function RulesBlock({ block }: { block: SiteCampaignUIBlock }) {
  const text = block.markdown ?? block.text ?? "";
  const paragraphs = text
    .split(/\n+/)
    .map((line) => line.replace(/^\s*#{1,6}\s*/, "").trim())
    .filter(Boolean);
  return (
    <div className={cStyles.block}>
      <h2 className={cStyles.blockTitle}>{block.title ?? "活动规则"}</h2>
      <div className={cStyles.rules}>
        {paragraphs.length > 0 ? (
          paragraphs.map((line, i) => <p key={i}>{line}</p>)
        ) : (
          <p>暂无规则说明。</p>
        )}
      </div>
    </div>
  );
}

function CheckinCalendarBlock({ block, code }: { block: SiteCampaignUIBlock; code: string }) {
  const now = new Date();
  let year = now.getFullYear();
  let monthIndex = now.getMonth();
  if (block.month && /^\d{4}-\d{2}$/.test(block.month)) {
    const [y, m] = block.month.split("-").map(Number);
    year = y;
    monthIndex = m - 1;
  }
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() === monthIndex;
  const weekdays = ["日", "一", "二", "三", "四", "五", "六"];

  const cells: ReactNode[] = [];
  for (let i = 0; i < firstWeekday; i += 1) {
    cells.push(<span key={`empty-${i}`} className={cStyles.dayEmpty} aria-hidden="true" />);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const isToday = isCurrentMonth && now.getDate() === day;
    cells.push(
      <span key={day} className={cStyles.day} data-today={isToday ? "" : undefined}>
        {day}
      </span>,
    );
  }

  return (
    <div className={cStyles.block}>
      <h2 className={cStyles.blockTitle}>{block.title ?? "每日签到"}</h2>
      <div className={cStyles.calendar}>
        <div className={cStyles.calendarGrid}>
          {weekdays.map((wd) => (
            <span key={wd} className={cStyles.weekday}>
              {wd}
            </span>
          ))}
          {cells}
        </div>
        <CheckinButton code={code} />
      </div>
    </div>
  );
}

function LeaderboardBlock({ block }: { block: SiteCampaignUIBlock }) {
  return (
    <div className={cStyles.block}>
      <h2 className={cStyles.blockTitle}>{block.title ?? "活动榜单"}</h2>
      <p className={cStyles.muted}>
        完整榜单请前往<Link href="/leaderboards">排行榜</Link>查看。
      </p>
    </div>
  );
}

function renderBlock(block: SiteCampaignUIBlock, view: SiteCampaignView): ReactNode {
  switch (block.type) {
    case "banner":
      return <BannerBlock block={block} />;
    case "progress":
      return <ProgressBlock block={block} view={view} />;
    case "tier_list":
      return <TierListBlock block={block} view={view} />;
    case "rules":
      return <RulesBlock block={block} />;
    case "checkin_calendar":
      return <CheckinCalendarBlock block={block} code={view.campaign.code} />;
    case "leaderboard":
      return <LeaderboardBlock block={block} />;
    default:
      return null;
  }
}

/* ------------------------------------------------------------------- 页面 */

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { code } = await params;
  const view = await getUser<SiteCampaignView>(
    `/user/campaigns/${encodeURIComponent(code)}`,
  ).catch(() => null);
  const title = view?.campaign?.title;
  return {
    title: title ?? "活动",
    description: title ? `${title}：参与活动，完成任务领取奖励。` : "参与站内活动，领取奖励。",
    alternates: { canonical: `${siteUrl()}/campaign/${encodeURIComponent(code)}` },
  };
}

export default async function CampaignDetailPage({ params }: Params) {
  const { code } = await params;
  // 详情要带登录态与个人进度，用 getUser（转发 Cookie、no-store）；404 渲染 notFound。
  const view = await getUser<SiteCampaignView>(
    `/user/campaigns/${encodeURIComponent(code)}`,
  ).catch(() => null);
  if (!view) notFound();

  const campaign = view.campaign;
  const blocks = resolveBlocks(view);
  const range = [dateText(campaign.start_at), dateText(campaign.end_at)].filter(Boolean).join(" – ");

  return (
    <>
      <div className={cStyles.head}>
        <div className={cStyles.headStack}>
          <h1 className={styles.pageTitle}>{campaign.title}</h1>
          <div className={cStyles.headMeta}>
            <Badge tone="info" size="sm">
              {typeLabel(campaign.campaign_type)}
            </Badge>
            {range ? <span>{range}</span> : null}
          </div>
        </div>
        <Link href="/campaign" className={styles.muted}>
          ← 返回活动中心
        </Link>
      </div>

      <div className={cStyles.blocks}>
        {blocks.map((block, index) => (
          <section key={`${block.type}-${index}`}>{renderBlock(block, view)}</section>
        ))}
      </div>
    </>
  );
}
