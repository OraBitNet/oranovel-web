"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";

import { paymentApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { WithdrawalRow } from "@/lib/api/types";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import type { BadgeTone } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer";
import { HoldToConfirm } from "@/components/arc/hold-to-confirm/hold-to-confirm";
import { Select } from "@/components/arc/select/select";
import { Textarea } from "@/components/arc/textarea/textarea";

const STATUS_OPTIONS = [
  { value: "all", label: "全部状态" },
  { value: "pending", label: "待审核" },
  { value: "processing", label: "处理中" },
  { value: "completed", label: "已完成" },
  { value: "rejected", label: "已驳回" },
];

const STATUS_META: Record<string, { label: string; tone: BadgeTone }> = {
  pending: { label: "待审核", tone: "warning" },
  processing: { label: "处理中", tone: "info" },
  completed: { label: "已完成", tone: "success" },
  rejected: { label: "已驳回", tone: "neutral" },
};

function yuanFromText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return `¥${String(value)}`;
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

function sourceLabel(source: unknown): string {
  if (source === "commission") return "佣金";
  if (source === "balance") return "余额";
  return source ? String(source) : "—";
}

function canProcess(status: unknown): boolean {
  return status === "pending" || status === "processing";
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

export default function WithdrawalListPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<WithdrawalRow | null>(null);
  const shown = useDrawerItem(selected);
  const [note, setNote] = useState("");
  const [actionError, setActionError] = useState("");
  const [approved, setApproved] = useState(false);

  const withdrawals = useQuery({
    queryKey: ["withdrawals", { status, page }],
    queryFn: () => paymentApi.listWithdrawals({ status, page, page_size: 20 }),
  });

  const changeStatus = useMutation({
    mutationFn: (vars: { id: number; status: string; note: string }) =>
      paymentApi.setWithdrawalStatus(vars.id, { status: vars.status, note: vars.note }),
    onSuccess: () => {
      setActionError("");
      void queryClient.invalidateQueries({ queryKey: ["withdrawals"] });
    },
    onError: (err) => setActionError(apiErrorMessage(err)),
  });

  /**
   * Approving moves the money for good. The state machine only allows
   * pending → processing → completed, so a pending request is advanced twice.
   */
  async function approve(row: WithdrawalRow) {
    const id = Number(row.id);
    const trimmed = note.trim();
    try {
      if (row.status === "pending") {
        await changeStatus.mutateAsync({ id, status: "processing", note: trimmed });
      }
      await changeStatus.mutateAsync({ id, status: "completed", note: trimmed });
      setApproved(true);
      setSelected(null);
    } catch {
      // The mutation's onError already surfaced the message next to the actions.
    }
  }

  function openDrawer(row: WithdrawalRow) {
    setSelected(row);
    setNote("");
    setActionError("");
    setApproved(false);
  }

  function closeDrawer(open: boolean) {
    if (open) return;
    setSelected(null);
    setNote("");
    setActionError("");
  }

  const rows = withdrawals.data?.data?.items ?? [];

  const columns: DataColumn<WithdrawalRow>[] = [
    {
      key: "user_id",
      label: "用户 ID",
      numeric: true,
      render: (_value, row) => String(row.user_id),
    },
    {
      key: "amount",
      label: "金额",
      numeric: true,
      render: (_value, row) => yuanFromText(row.gross ?? row.amount_text),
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
      label: "申请时间",
      render: (_value, row) => timeOf(row.created_at),
    },
    {
      key: "actions",
      label: "操作",
      width: 96,
      render: (_value, row) => (
        <Button variant="secondary" size="sm" onClick={() => openDrawer(row)}>
          {canProcess(row.status) ? "处理" : "查看"}
        </Button>
      ),
    },
  ];

  const accountInfo = shown?.account_info;
  const accountEntries =
    accountInfo && typeof accountInfo === "object"
      ? Object.entries(accountInfo as Record<string, unknown>).filter(([key]) => key !== "request_hash")
      : [];

  return (
    <>
      <PageHeader title="提现审核" description="审批提现申请，通过即打款，驳回会把金额退回原来源。" />

      <div className="toolbar">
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
          <Button variant="secondary" onClick={() => withdrawals.refetch()} loading={withdrawals.isFetching}>
            刷新
          </Button>
        </div>
      </div>

      {approved ? (
        <div style={{ marginBottom: "var(--space-4)" }}>
          <Alert tone="success" title="提现已通过" onDismiss={() => setApproved(false)}>
            申请已标记为已完成，请确认打款已经到账。
          </Alert>
        </div>
      ) : null}

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => String(row.id)}
        caption="提现申请"
        loading={withdrawals.isLoading}
        error={
          withdrawals.isError ? (
            <LoadError
              message={apiErrorMessage(withdrawals.error)}
              onRetry={() => withdrawals.refetch()}
            />
          ) : undefined
        }
        emptyTitle="暂无提现申请"
        emptyDescription="用户提交提现后会出现在这里。"
        page={page}
        pageSize={20}
        total={withdrawals.data?.data?.total}
        onPageChange={setPage}
      />

      <Drawer open={selected !== null} onOpenChange={closeDrawer}>
        <DrawerContent
          title="提现详情"
          description={
            shown
              ? `用户 ${shown.user_id} · ${sourceLabel(shown.source)} · ${statusMeta(shown.status).label}`
              : undefined
          }
        >
          {shown ? (
            <div className="stack">
              <div className="form-group">
                <DetailRow
                  label="提现单号"
                  value={<span className="mono">{String(shown.withdrawal_number ?? "—")}</span>}
                />
                <DetailRow label="用户 ID" value={String(shown.user_id)} />
                <DetailRow label="来源" value={sourceLabel(shown.source)} />
                <DetailRow label="方式" value={shown.method ? String(shown.method) : "—"} />
                <DetailRow label="申请金额" value={yuanFromText(shown.gross)} />
                <DetailRow label="手续费" value={yuanFromText(shown.fee)} />
                <DetailRow label="到账金额" value={yuanFromText(shown.net)} />
                <DetailRow
                  label="状态"
                  value={
                    <Badge tone={statusMeta(shown.status).tone}>
                      {statusMeta(shown.status).label}
                    </Badge>
                  }
                />
                <DetailRow label="申请时间" value={timeOf(shown.created_at)} />
                <DetailRow label="处理时间" value={timeOf(shown.processed_at)} />
              </div>

              {accountEntries.length ? (
                <section className="form-section" style={{ marginBottom: 0 }}>
                  <h2>收款信息</h2>
                  <div className="form-group">
                    {accountEntries.map(([key, value]) => (
                      <DetailRow key={key} label={key} value={String(value)} />
                    ))}
                  </div>
                </section>
              ) : null}

              {shown.note ? <p className="muted">备注：{String(shown.note)}</p> : null}

              {canProcess(shown.status) ? (
                <section className="form-section" style={{ marginBottom: 0 }}>
                  <h2>处理</h2>
                  <p className="form-section-desc">
                    通过会立即完成打款并记账，不可撤销；驳回会把金额退回用户原账户。
                  </p>
                  <div className="stack">
                    <Textarea
                      label="处理备注"
                      description="可选，会记录在提现单上并展示给用户。"
                      rows={3}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                    {actionError ? (
                      <Alert tone="danger" title="操作失败">
                        {actionError}
                      </Alert>
                    ) : null}
                    <div className="row" style={{ flexWrap: "wrap", gap: "var(--space-3)" }}>
                      <HoldToConfirm
                        label="按住通过"
                        confirmedLabel="已通过"
                        tone="accent"
                        icon={<Check strokeWidth={1.75} />}
                        duration={1200}
                        disabled={changeStatus.isPending}
                        onConfirm={() => void approve(shown)}
                      />
                      <ConfirmMorph
                        label="驳回"
                        prompt={`确认驳回用户 ${shown.user_id} 的提现 ${yuanFromText(shown.gross)}？`}
                        confirmLabel="确认驳回"
                        cancelLabel="取消"
                        pendingLabel="正在驳回"
                        doneLabel="已驳回"
                        errorLabel="驳回失败"
                        tone="danger"
                        disabled={changeStatus.isPending}
                        onConfirm={() =>
                          changeStatus
                            .mutateAsync({
                              id: Number(shown.id),
                              status: "rejected",
                              note: note.trim(),
                            })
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
