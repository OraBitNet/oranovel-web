import type { Metadata } from "next";
import { Badge } from "@/components/uiora/badge/badge";
import { VipPurchasePanel } from "@/components/site/vip-purchase";
import { getUser } from "@/lib/api/server";
import { siteUrl } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";
import planStyles from "@/components/site/vip.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "会员",
  description: "开通会员，享受全站折扣与专属章节。",
  alternates: { canonical: `${siteUrl()}/vip` },
};

interface Plan {
  id: number;
  level: number;
  name: string;
  price_minor: number;
  original_price_minor: number;
  duration_days: number;
  permanent: boolean;
  tag: string;
  equity_html: string;
  sort: number;
}

interface PlansPayload {
  items: Plan[];
}

export default async function VipPage() {
  // 套餐是公开数据；会话只用来展示当前会员状态。
  const plans = await getUser<PlansPayload>("/user/vip/plans").catch(() => null);
  const mine = await getUser<{ level: number; is_member: boolean }>("/user/me/vip").catch(
    () => null,
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div className={styles.stack}>
          <h1 className={styles.pageTitle}>会员</h1>
          <p className={styles.secondary}>会员可享章节折扣与专属内容。</p>
        </div>
        {mine?.is_member ? (
          <Badge tone="info">当前会员 Lv.{mine.level}</Badge>
        ) : (
          <Badge tone="neutral">尚未开通</Badge>
        )}
      </div>

      {!plans || plans.items.length === 0 ? (
        <p className={`${styles.muted} ${styles.spaced}`}>暂无可购买的会员套餐。</p>
      ) : (
        <div className={`${styles.gridWide} ${styles.grid} ${styles.spaced}`}>
          {plans.items.map((plan) => (
            <article
              key={plan.id}
              className={`${styles.panel} ${planStyles.plan}`}
              data-recommended={plan.tag ? "" : undefined}
            >
              <div className={planStyles.head}>
                <h2 className={planStyles.name}>{plan.name}</h2>
                {plan.tag ? (
                  <Badge tone="info" size="sm">
                    {plan.tag}
                  </Badge>
                ) : null}
              </div>
              <p className={planStyles.price}>
                ¥{(plan.price_minor / 100).toFixed(2)}
                <span className={planStyles.unit}>
                  {plan.permanent ? "永久" : `/ ${plan.duration_days} 天`}
                </span>
              </p>
              {plan.original_price_minor > plan.price_minor ? (
                <p className={styles.muted}>
                  原价 ¥{(plan.original_price_minor / 100).toFixed(2)}
                </p>
              ) : null}
              {plan.equity_html ? (
                // 权益说明由后台富文本维护，后端已做白名单清洗。
                <div
                  className={planStyles.benefits}
                  dangerouslySetInnerHTML={{ __html: plan.equity_html }}
                />
              ) : null}
              <VipPurchasePanel
                planId={plan.id}
                planName={plan.name}
                priceMinor={plan.price_minor}
              />
            </article>
          ))}
        </div>
      )}
    </>
  );
}
