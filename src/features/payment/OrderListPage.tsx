"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { paymentApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { OrderRow } from "@/lib/api/types";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import type { BadgeTone } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { CopyButton } from "@/components/arc/copy-button/copy-button";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer";
import { Input } from "@/components/arc/input/input";
import { Select } from "@/components/arc/select/select";
import { Skeleton } from "@/components/arc/skeleton/skeleton";

const STATUS_OPTIONS = [
  { value: "all", label: "全部状态" },
  { value: "pending", label: "待支付" },
  { value: "paid", label: "已支付" },
  { value: "refunded", label: "已退款" },
  { value: "closed", label: "已关闭" },
];

const STATUS_META: Record<string, { label: string; tone: BadgeTone }> = {
  pending: { label: "待支付", tone: "warning" },
  paid: { label: "已支付", tone: "success" },
  refunded: { label: "已退款", tone: "neutral" },
  closed: { label: "已关闭", tone: "neutral" },
};

function orderNumber(row: OrderRow): string {
  const value = row.order_number ?? row.number;
  return value === undefined || value === null ? "" : String(value);
}

function yuan(minor: unknown): string {
  if (typeof minor !== "number" || !Number.isFinite(minor)) return "—";
  return `¥${(minor / 100).toFixed(2)}`;
}

function amountOf(row: OrderRow): string {
  if (typeof row.amount_minor === "number") return yuan(row.amount_minor);
  const text = row.amount_text ?? row.amount;
  return typeof text === "string" && text ? `¥${text}` : "—";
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

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="form-row">
      <span className="form-row-label">{label}</span>
      <span style={{ textAlign: "right", overflowWrap: "anywhere" }}>{value}</span>
    </div>
  );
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

export default function OrderListPage() {
  const queryClient = useQueryClient();
  const [keywordDraft, setKeywordDraft] = useState("");
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<OrderRow | null>(null);
  const shown = useDrawerItem(selected);
  const [reason, setReason] = useState("");
  const [refundError, setRefundError] = useState("");

  const selectedNumber = shown ? orderNumber(shown) : "";

  const orders = useQuery({
    queryKey: ["orders", { keyword, status, page }],
    queryFn: () => paymentApi.listOrders({ keyword, status, page, page_size: 20 }),
  });

  const detail = useQuery({
    queryKey: ["order", selectedNumber],
    queryFn: () => paymentApi.getOrder(selectedNumber),
    enabled: Boolean(selectedNumber),
  });

  const refund = useMutation({
    mutationFn: (vars: { number: string; reason: string }) =>
      paymentApi.refundOrder(vars.number, vars.reason),
    onSuccess: (_data, vars) => {
      setRefundError("");
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
      void queryClient.invalidateQueries({ queryKey: ["order", vars.number] });
    },
    onError: (err) => setRefundError(apiErrorMessage(err)),
  });

  function applyKeyword() {
    setKeyword(keywordDraft.trim());
    setPage(1);
    void orders.refetch();
  }

  function openDetail(row: OrderRow) {
    setSelected(row);
    setReason("");
    setRefundError("");
  }

  function closeDrawer(open: boolean) {
    if (open) return;
    setSelected(null);
    setReason("");
    setRefundError("");
  }

  const rows = orders.data?.data?.items ?? [];
  const total = orders.data?.data?.total;

  const columns: DataColumn<OrderRow>[] = [
    {
      key: "order_number",
      label: "订单号",
      render: (_value, row) => (
        <span className="row" style={{ gap: "var(--space-2)" }}>
          <span className="mono">{orderNumber(row)}</span>
          <CopyButton value={orderNumber(row)} label="复制订单号" iconOnly variant="plain" />
        </span>
      ),
    },
    {
      key: "user_id",
      label: "用户 ID",
      numeric: true,
      render: (_value, row) => (row.user_id === undefined ? "—" : String(row.user_id)),
    },
    {
      key: "product_type",
      label: "商品类型",
      render: (_value, row) => (row.product_type ? String(row.product_type) : "—"),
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
      key: "amount_minor",
      label: "金额",
      numeric: true,
      render: (_value, row) => amountOf(row),
    },
    {
      key: "created_at",
      label: "时间",
      render: (_value, row) => timeOf(row.created_at),
    },
    {
      key: "actions",
      label: "操作",
      width: 96,
      render: (_value, row) => (
        <Button variant="secondary" size="sm" onClick={() => openDetail(row)}>
          详情
        </Button>
      ),
    },
  ];

  const current = detail.data?.data?.order;

  return (
    <>
      <PageHeader title="订单列表" description="查询订单、查看详情与处理退款。" />

      <div className="toolbar">
        <div style={{ width: 260 }}>
          <Input
            label="关键词"
            hideLabel
            placeholder="订单号 / 用户 ID"
            value={keywordDraft}
            onChange={(event) => setKeywordDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") applyKeyword();
            }}
          />
        </div>
        <div style={{ width: 180 }}>
          <Select
            label="状态"
            hideLabel
            value={status || "all"}
            options={STATUS_OPTIONS}
            onValueChange={(next) => {
              setStatus(next === "all" ? "" : next);
              setPage(1);
            }}
          />
        </div>
        <div style={{ alignSelf: "flex-end" }}>
          <Button variant="secondary" onClick={applyKeyword} loading={orders.isFetching}>
            刷新
          </Button>
        </div>
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => orderNumber(row)}
        caption="订单列表"
        loading={orders.isLoading}
        error={
          orders.isError ? (
            <LoadError message={apiErrorMessage(orders.error)} onRetry={() => orders.refetch()} />
          ) : undefined
        }
        emptyTitle="还没有订单"
        emptyDescription="订单支付成功后会出现在这里。"
        page={page}
        pageSize={20}
        total={total}
        onPageChange={setPage}
      />

      <Drawer open={selected !== null} onOpenChange={closeDrawer}>
        <DrawerContent title="订单详情" description={selectedNumber || "查看订单的完整信息。"}>
          {detail.isLoading ? (
            <div className="stack">
              <Skeleton lines={6} label="正在载入订单" />
            </div>
          ) : detail.isError ? (
            <LoadError message={apiErrorMessage(detail.error)} onRetry={() => detail.refetch()} />
          ) : current ? (
            <div className="stack">
              <div className="form-group">
                <DetailRow label="订单号" value={<span className="mono">{orderNumber(current)}</span>} />
                <DetailRow label="用户 ID" value={String(current.user_id ?? "—")} />
                <DetailRow
                  label="商品"
                  value={`${current.product_type ?? "—"}${current.product_id ? ` #${current.product_id}` : ""}`}
                />
                <DetailRow label="金额" value={amountOf(current)} />
                <DetailRow
                  label="状态"
                  value={
                    <Badge tone={statusMeta(current.status).tone}>
                      {statusMeta(current.status).label}
                    </Badge>
                  }
                />
                <DetailRow label="支付方式" value={String(current.payment_method ?? "—")} />
                <DetailRow label="网关" value={String(current.gateway ?? "—")} />
                <DetailRow
                  label="交易号"
                  value={<span className="mono">{String(current.transaction_id ?? "—")}</span>}
                />
                <DetailRow label="创建时间" value={timeOf(current.created_at)} />
                <DetailRow label="支付时间" value={timeOf(current.paid_at)} />
                <DetailRow label="退款时间" value={timeOf(current.refunded_at)} />
              </div>

              {current.status === "paid" ? (
                <section className="form-section" style={{ marginBottom: 0 }}>
                  <h2>退款</h2>
                  <p className="form-section-desc">退款会冲正订单并回退用户权益，操作不可撤销。</p>
                  <div className="stack">
                    <Input
                      label="退款原因"
                      placeholder="写给用户的退款说明"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    />
                    {refundError ? (
                      <Alert tone="danger" title="退款失败">
                        {refundError}
                      </Alert>
                    ) : null}
                    <div>
                      <ConfirmMorph
                        label="退款"
                        prompt={`确认退款订单 ${orderNumber(current)}？`}
                        confirmLabel="确认退款"
                        cancelLabel="取消"
                        pendingLabel="正在退款"
                        doneLabel="已退款"
                        errorLabel="退款失败"
                        tone="danger"
                        onConfirm={() =>
                          refund
                            .mutateAsync({ number: orderNumber(current), reason })
                            .then(() => undefined)
                        }
                      />
                    </div>
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}
        </DrawerContent>
      </Drawer>
    </>
  );
}
