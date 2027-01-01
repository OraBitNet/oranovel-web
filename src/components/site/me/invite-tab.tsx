"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { CopyButton } from "@/components/uiora/copy-button/copy-button";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { MetricCard } from "@/components/uiora/metric-card/metric-card";
import { Pagination } from "@/components/uiora/pagination/pagination";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { SortableDataTable, type DataColumn } from "@/components/uiora/sortable-data-table/sortable-data-table";
import { siteAccountApi, type CommissionRow, type ReferralStats } from "@/lib/api/site";
import { timeText } from "@/lib/site";
import styles from "./invite.module.css";

/** 佣金明细每页条数。 */
const PAGE_SIZE = 20;

/** 佣金状态的中文标签。未知状态原样显示，至少不会变成空白。 */
const STATUS_LABEL: Record<string, string> = {
  pending: "待入账",
  credited: "已入账",
  canceled: "已取消",
  cancelled: "已取消",
  failed: "失败",
};

/**
 * 邀请 Tab：推广码、收益概览、佣金明细。
 *
 * 佣金比例（后台可配的 ratio_user / ratio_vip1 / ratio_vip2）不在界面上写死：
 * 前端没有读设置的端点，写死一个数字会在后台改配置后变成谎话。这里只说明
 * 规则，具体比例以结算为准。
 */
export function InviteTab({ referral, siteBase }: { referral: ReferralStats | null; siteBase: string }) {
  // 推广功能在后台可以整组关掉，那时 /user/me/referral 返回 403，
  // getAccountOverview 把它降级成 null。
  if (!referral) {
    return (
      <EmptyState
        title="推广功能未开启"
        description="站点还没有开放推广，开启后可以在这里看到邀请链接与佣金。"
      />
    );
  }

  // 后端配好站地址时给的是绝对地址；没配（本地开发）时是 /sign?...，
  // 用站点地址补齐，否则复制出去的链接别人打不开。
  const link = referral.link.startsWith("/") ? `${siteBase}${referral.link}` : referral.link;

  return (
    <div className={styles.body}>
      <div className={styles.top}>
        <section aria-labelledby="invite-link-title" className={styles.section}>
          <div className={styles.sectionHead}>
            <h2 id="invite-link-title" className={styles.sectionTitle}>
              我的邀请链接
            </h2>
            <span className={styles.note}>邀请码 {referral.code}</span>
          </div>
          <div className={styles.linkRow}>
            <code className={styles.link}>{link}</code>
            <CopyButton value={link} label="复制邀请链接" />
          </div>
          <p className={styles.note}>
            好友通过这个链接注册并消费后，佣金会记到你的账户。具体比例以结算为准。
          </p>
        </section>

        <section aria-labelledby="invite-stats-title" className={styles.section}>
          <div className={styles.sectionHead}>
            <h2 id="invite-stats-title" className={styles.sectionTitle}>
              邀请数据
            </h2>
          </div>
          <div className={styles.stats}>
            <MetricCard
              label="已邀请"
              value={referral.invited}
              suffix=" 人"
              context="通过你的链接注册的好友"
            />
            <MetricCard
              label="累计佣金"
              value={yuan(referral.commission_total)}
              suffix=" 元"
              context="含已提现与未提现"
            />
            <MetricCard
              label="可提现佣金"
              value={yuan(referral.commission_pool)}
              suffix=" 元"
              context="佣金账户当前余额"
            />
          </div>
        </section>
      </div>

      <CommissionTable />
    </div>
  );
}

/**
 * 佣金明细。
 *
 * 自己取数而不是从页面 props 拿：这一块要分页，而 /me 是服务端一次渲染的，
 * 翻页只该重新请求这一块，不该重跑整个 getAccountOverview()。
 */
function CommissionTable() {
  const [page, setPage] = useState(1);

  const list = useQuery({
    queryKey: ["commissions", page],
    queryFn: () => siteAccountApi.commissions(page, PAGE_SIZE),
  });

  const rows = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const columns: DataColumn<CommissionRow>[] = [
    {
      key: "created_at",
      label: "时间",
      sortable: true,
      render: (value) => timeText(String(value)),
    },
    { key: "order_number", label: "订单号" },
    {
      key: "original_amount_minor",
      label: "佣金",
      numeric: true,
      render: (value) => `¥${(Number(value) / 100).toFixed(2)}`,
    },
    {
      key: "status",
      label: "状态",
      render: (value) => STATUS_LABEL[String(value)] ?? String(value),
    },
  ];

  return (
    <section aria-labelledby="commission-title" className={styles.section}>
      <div className={styles.sectionHead}>
        <h2 id="commission-title" className={styles.sectionTitle}>
          佣金明细
        </h2>
        {total > 0 ? <span className={styles.note}>共 {total} 条</span> : null}
      </div>

      {list.isPending ? (
        <Skeleton lines={4} label="正在载入佣金明细" />
      ) : list.isError ? (
        <p className={styles.note}>佣金明细暂时读不到，稍后重试。</p>
      ) : rows.length === 0 ? (
        <EmptyState title="还没有佣金" description="有好友通过你的链接消费后，这里会出现明细。" />
      ) : (
        <>
          <div className={styles.tableScroll}>
            <SortableDataTable
              rows={rows}
              columns={columns}
              rowKey="id"
              caption="佣金明细"
              itemName={{ one: "条佣金", other: "条佣金" }}
            />
          </div>
          {pageCount > 1 ? (
            <Pagination page={page} pageCount={pageCount} onPageChange={setPage} label="佣金明细分页" />
          ) : null}
        </>
      )}
    </section>
  );
}

/** 后端给的是十进制字符串（如 "12.34"），转成数字给 MetricCard。 */
function yuan(text: string): number {
  const n = Number(text);
  return Number.isFinite(n) ? n : 0;
}
