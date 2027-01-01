"use client";

import Image from "next/image";
import Link from "next/link";

import { ActivityHeatmap } from "@/components/uiora/activity-heatmap/activity-heatmap";
import { MetricCard } from "@/components/uiora/metric-card/metric-card";
import { Progress } from "@/components/uiora/progress/progress";
import { decodeReadingMetadata } from "@/lib/api/site";
import type { ReadingItem } from "@/lib/api/site";
import type { AccountOverview } from "@/lib/api/account";
import {
  durationText,
  fillActivityDays,
  progressPercent,
} from "@/lib/me-format";
import { mediaUrl } from "@/lib/site";
import styles from "./overview.module.css";

/** 热力图固定看一年；与 account.ts 里请求的 days=365 保持一致。 */
const HEATMAP_DAYS = 365;

/**
 * 总览 Tab：资产四格、阅读统计、阅读热力图、继续阅读。
 *
 * 资产用 MetricCard 而不是 UsageMeter：UsageMeter 表达「固定额度与占用比例」
 * （存储配额那种），而书币没有总额度，MetricCard 的 label/value/context 三行
 * 结构才说得准。稿费为 0 时也照常渲染这一格，让四格的列数不随数据跳动。
 *
 * `todayDate` 由页面在服务端算好传进来：热力图的右边缘必须落在「今天」，
 * 不能落在用户最后一条阅读记录那天，否则标题写的「过去 365 天」是假话。
 */
export function OverviewTab({
  overview,
  todayDate,
}: {
  overview: AccountOverview;
  /** YYYY-MM-DD，服务端时区。 */
  todayDate: string;
}) {
  const { wallet, activity, reading } = overview;
  const stats = activity.stats;
  const days = fillActivityDays(activity.days, HEATMAP_DAYS, todayDate);

  // 继续阅读只取最近一条：它是「接着读」的入口，不是列表（列表在书架 Tab）。
  const latest = reading.find((item) => decodeReadingMetadata(item.metadata)?.href);

  return (
    <div className={styles.body}>
      <section aria-labelledby="assets-title" className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 id="assets-title" className={styles.sectionTitle}>
            我的资产
          </h2>
          <Link href="/recharge" className={styles.quietLink}>
            充值书币
          </Link>
        </div>
        <div className={styles.assets}>
          <MetricCard label="真金书币" value={wallet.coins_paid} context="付费获得，长期有效" />
          <MetricCard label="赠币" value={wallet.coins_bonus} context="活动与补偿获得" />
          <MetricCard label="积分" value={wallet.points} context="用于等级与权益" />
          {/* 稿费在账本里是最小单位（分），要除以 100 才是元。书币与积分
              本身就是整数，不能除（后端注释明确说过这一点）。
              MetricCard 只接受整数 value，所以这里先四舍五入到元。 */}
          <MetricCard
            label="可提现稿费"
            value={Math.round(wallet.royalty_cash / 100)}
            suffix=" 元"
            context="来自作品收益"
          />
        </div>
      </section>

      <section aria-labelledby="reading-title" className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 id="reading-title" className={styles.sectionTitle}>
            阅读统计
          </h2>
          <span className={styles.sectionNote}>累计数据</span>
        </div>
        <div className={styles.stats}>
          <MetricCard
            label="读过章节"
            value={stats.total_chapters}
            context={`来自 ${stats.total_books} 部作品`}
          />
          <MetricCard
            label="累计时长"
            value={Math.round(stats.total_seconds / 60)}
            suffix=" 分钟"
            context={durationText(stats.total_seconds)}
          />
          <MetricCard
            label="连续阅读"
            value={stats.current_streak}
            suffix=" 天"
            context={`近 30 天有 ${stats.active_days} 天在读`}
          />
        </div>
      </section>

      <section aria-labelledby="heat-title" className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 id="heat-title" className={styles.sectionTitle}>
            近一年阅读
          </h2>
          <span className={styles.sectionNote}>每格一天，颜色越深读得越久</span>
        </div>
        <div className={styles.heatCard}>
          {days.length > 0 ? (
            <ActivityHeatmap
              days={days}
              label="近一年阅读时长"
              period="过去 365 天"
              unit={{ one: "分钟", other: "分钟" }}
            />
          ) : (
            <p className={styles.emptyNote}>还没有阅读记录，读过一本书后这里会出现阅读节奏。</p>
          )}
        </div>
      </section>

      <section aria-labelledby="continue-title" className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 id="continue-title" className={styles.sectionTitle}>
            继续阅读
          </h2>
          <Link href="/books" className={styles.quietLink}>
            去书库
          </Link>
        </div>
        {latest ? (
          <ContinueReading item={latest} />
        ) : (
          <p className={styles.emptyNote}>还没有阅读记录，从书库挑一本开始吧。</p>
        )}
      </section>
    </div>
  );
}

/** 继续阅读横条：封面 + 标题 + 进度。整块是一条链接。 */
function ContinueReading({ item }: { item: ReadingItem }) {
  const meta = decodeReadingMetadata(item.metadata);
  if (!meta) return null;
  const cover = mediaUrl(meta.cover_url);
  const percent = progressPercent(item.progress_percent);

  return (
    <Link href={meta.href} className={styles.readingCard}>
      <span className={styles.readingCover}>
        {cover ? (
          <Image src={cover} alt={`${meta.title} 封面`} fill sizes="96px" className={styles.readingImage} />
        ) : (
          <span className={styles.readingFallback} aria-hidden="true">
            {meta.title.slice(0, 2)}
          </span>
        )}
      </span>
      <span className={styles.readingBody}>
        <span className={styles.readingTitle}>{meta.title || "继续阅读"}</span>
        <span className={styles.readingMeta}>
          {[meta.author_name, item.progress_label].filter(Boolean).join(" · ")}
        </span>
        {/* showValue 让 uiora 自己渲染百分比数字（tabular、到位时打勾），
            标签只说明这一行是什么，不重复数字。 */}
        <Progress value={percent} label="阅读进度" showValue />
      </span>
    </Link>
  );
}
