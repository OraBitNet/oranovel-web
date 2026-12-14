"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { paymentApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import type { BadgeTone } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { CopyButton } from "@/components/arc/copy-button/copy-button";
import { Input } from "@/components/arc/input/input";

type CommissionRow = Record<string, unknown>;

const STATUS_META: Record<string, { label: string; tone: BadgeTone }> = {
  credited: { label: "已入账", tone: "success" },
  cancelled: { label: "已取消", tone: "neutral" },
};

function yuan(minor: unknown): string {
  if (typeof minor !== "number" || !Number.isFinite(minor)) return "—";
  return `¥${(minor / 100).toFixed(2)}`;
}

function timeOf(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("zh-CN", { hour12: false });
}

function statusMeta(status: unknown) {
  const key = String(status ?? "");
  return STATUS_META[key] ?? { label: key || "—", tone: "neutral" as BadgeTone };
}

function commissionAmount(row: CommissionRow): number | null {
  const original = row.original_amount_minor;
  if (typeof original !== "number") return null;
  const adjustment = typeof row.adjustment_total_minor === "number" ? row.adjustment_total_minor : 0;
  return original + adjustment;
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Alert tone="danger" title="加载失败">
      <span className="row">
        <span>{message}</span>
        <Button variant="secondary" size="sm" onClick={onRetry}>
          重试
        </Button>
      </span>
    </Alert>
  );
}

export default function CommissionListPage() {
  const [keywordDraft, setKeywordDraft] = useState("");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);

  const commissions = useQuery({
    queryKey: ["commissions", { keyword, page }],
    queryFn: () => paymentApi.listCommissions({ keyword, page, page_size: 20 }),
  });

  function applyKeyword() {
    setKeyword(keywordDraft.trim());
    setPage(1);
    void commissions.refetch();
  }

  const rows = (commissions.data?.data?.items ?? []) as CommissionRow[];

  const columns: DataColumn<CommissionRow>[] = [
    {
      key: "promoter_id",
      label: "用户 ID",
      numeric: true,
      render: (_value, row) => String(row.promoter_id ?? "—"),
    },
    {
      key: "order_number",
      label: "来源订单",
      render: (_value, row) => {
        const number = row.order_number ? String(row.order_number) : "";
        if (!number) return "—";
        return (
          <span className="row" style={{ gap: "var(--space-2)" }}>
            <span className="mono">{number}</span>
            <CopyButton value={number} label="复制订单号" iconOnly variant="plain" />
          </span>
        );
      },
    },
    {
      key: "amount",
      label: "金额",
      numeric: true,
      render: (_value, row) => yuan(commissionAmount(row)),
    },
    {
      key: "status",
      label: "状态",
      render: (_value, row) => {
        const meta = statusMeta(row.status);
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
    {
      key: "created_at",
      label: "时间",
      render: (_value, row) => timeOf(row.created_at),
    },
  ];

  return (
    <>
      <PageHeader title="佣金列表" description="推广返佣记录，已入账与已取消。" />

      <div className="toolbar">
        <div style={{ width: 260 }}>
          <Input
            label="用户关键词"
            hideLabel
            placeholder="推广人 ID / 用户名"
            value={keywordDraft}
            onChange={(event) => setKeywordDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") applyKeyword();
            }}
          />
        </div>
        <div style={{ alignSelf: "flex-end" }}>
          <Button variant="secondary" onClick={applyKeyword} loading={commissions.isFetching}>
            刷新
          </Button>
        </div>
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => String(row.id ?? row.idempotency_key ?? "")}
        caption="佣金记录"
        loading={commissions.isLoading}
        error={
          commissions.isError ? (
            <LoadError message={apiErrorMessage(commissions.error)} onRetry={() => commissions.refetch()} />
          ) : undefined
        }
        emptyTitle="暂无佣金记录"
        emptyDescription="推广产生返佣后会出现在这里。"
        page={page}
        pageSize={20}
        total={commissions.data?.data?.total}
        onPageChange={setPage}
      />
    </>
  );
}
