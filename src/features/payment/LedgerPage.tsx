"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { paymentApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { LedgerAccount } from "@/lib/api/types";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog";
import { Input } from "@/components/arc/input/input";
import { MoneyInput } from "@/components/arc/money-input/money-input";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import { Skeleton } from "@/components/arc/skeleton/skeleton";

type Tab = "accounts" | "ledger" | "reconcile";

const TABS = [
  { value: "accounts", label: "账户" },
  { value: "ledger", label: "流水" },
  { value: "reconcile", label: "对账" },
];

const DIRECTION_OPTIONS = [
  { value: "credit", label: "入账" },
  { value: "debit", label: "出账" },
];

function yuan(minor: unknown): string {
  if (typeof minor !== "number" || !Number.isFinite(minor)) return "—";
  return `¥${(minor / 100).toFixed(2)}`;
}

function timeOf(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("zh-CN", { hour12: false });
}

function text(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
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

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="form-row">
      <span className="form-row-label">{label}</span>
      <span style={{ textAlign: "right", overflowWrap: "anywhere" }}>{value}</span>
    </div>
  );
}

export default function LedgerPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("accounts");
  const [keywordDraft, setKeywordDraft] = useState("");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);

  const [adjustTarget, setAdjustTarget] = useState<LedgerAccount | null>(null);
  const [direction, setDirection] = useState("credit");
  const [amount, setAmount] = useState<number | null>(null);
  const [memo, setMemo] = useState("");
  const [adjustError, setAdjustError] = useState("");

  const accounts = useQuery({
    queryKey: ["ledger-accounts", { keyword, page }],
    queryFn: () =>
      paymentApi.listAccounts({ asset: "balance", keyword, page, page_size: 20 }),
    enabled: tab === "accounts",
  });

  const bonusAccounts = useQuery({
    queryKey: ["ledger-accounts-bonus"],
    queryFn: () => paymentApi.listAccounts({ asset: "coins_bonus", page: 1, page_size: 100 }),
    enabled: tab === "accounts",
  });

  const ledger = useQuery({
    queryKey: ["ledger-entries", { keyword, page }],
    queryFn: () => paymentApi.listLedger({ keyword, page, page_size: 20 }),
    enabled: tab === "ledger",
  });

  const reconcile = useMutation({ mutationFn: () => paymentApi.reconcile() });

  const adjust = useMutation({
    mutationFn: (vars: { userId: number; deltaMinor: number; remark: string }) =>
      paymentApi.adjustAsset(vars.userId, {
        asset: "balance",
        delta_minor: vars.deltaMinor,
        remark: vars.remark,
      }),
    onSuccess: () => {
      setAdjustError("");
      void queryClient.invalidateQueries({ queryKey: ["ledger-accounts"] });
      void queryClient.invalidateQueries({ queryKey: ["ledger-accounts-bonus"] });
    },
    onError: (err) => setAdjustError(apiErrorMessage(err)),
  });

  function applyKeyword() {
    setKeyword(keywordDraft.trim());
    setPage(1);
    void (tab === "accounts" ? accounts.refetch() : ledger.refetch());
  }

  function openAdjust(row: LedgerAccount) {
    setAdjustTarget(row);
    setDirection("credit");
    setAmount(null);
    setMemo("");
    setAdjustError("");
  }

  const bonusByUser = new Map<number, number>();
  for (const row of bonusAccounts.data?.data?.items ?? []) {
    bonusByUser.set(Number(row.user_id), Number(row.balance_minor ?? 0));
  }

  const accountRows = accounts.data?.data?.items ?? [];

  const accountColumns: DataColumn<LedgerAccount>[] = [
    {
      key: "user_id",
      label: "用户 ID",
      numeric: true,
      render: (_value, row) => String(row.user_id),
    },
    {
      key: "username",
      label: "用户名",
      render: (_value, row) => text(row.username ?? row.display_name),
    },
    {
      key: "balance_minor",
      label: "余额",
      numeric: true,
      render: (_value, row) => yuan(row.balance_minor),
    },
    {
      key: "bonus",
      label: "赠币",
      numeric: true,
      render: (_value, row) => {
        const bonus = bonusByUser.get(Number(row.user_id));
        return bonus === undefined ? "—" : yuan(bonus);
      },
    },
    {
      key: "actions",
      label: "操作",
      width: 96,
      render: (_value, row) => (
        <Button variant="secondary" size="sm" onClick={() => openAdjust(row)}>
          调账
        </Button>
      ),
    },
  ];

  const ledgerRows = (ledger.data?.data?.items ?? []) as Array<Record<string, unknown>>;

  /**
   * `/admin/assets/ledger` lists ledger transactions, not entries. The
   * per-account detail (direction, amount) lives in the transaction metadata
   * when the caller recorded it, so the columns read from there and fall back
   * to the transaction's own fields otherwise.
   */
  function metaOf(row: Record<string, unknown>): Record<string, unknown> {
    const meta = row.metadata;
    return meta && typeof meta === "object" ? (meta as Record<string, unknown>) : {};
  }

  function ledgerAccount(row: Record<string, unknown>): string {
    const meta = metaOf(row);
    const userId = meta.user_id ?? row.user_id;
    if (userId !== undefined && userId !== null && userId !== "") return `用户 ${userId}`;
    return text(row.ref_key ?? row.operation_key);
  }

  function ledgerDelta(row: Record<string, unknown>): number | null {
    const meta = metaOf(row);
    for (const key of ["delta_minor", "net_minor", "gross_minor", "amount_minor"]) {
      const value = meta[key];
      if (typeof value === "number" && Number.isFinite(value)) return value;
    }
    return null;
  }

  const ledgerColumns: DataColumn<Record<string, unknown>>[] = [
    {
      key: "created_at",
      label: "时间",
      render: (_value, row) => timeOf(row.created_at),
    },
    {
      key: "account",
      label: "账户",
      render: (_value, row) => ledgerAccount(row),
    },
    {
      key: "direction",
      label: "方向",
      render: (_value, row) => {
        const delta = ledgerDelta(row);
        if (delta === null) return <span className="muted">—</span>;
        return delta < 0 ? <Badge tone="neutral">出账</Badge> : <Badge tone="success">入账</Badge>;
      },
    },
    {
      key: "amount",
      label: "金额",
      numeric: true,
      render: (_value, row) => {
        const delta = ledgerDelta(row);
        return delta === null ? "—" : yuan(Math.abs(delta));
      },
    },
    {
      key: "memo",
      label: "备注",
      render: (_value, row) => text(row.reason),
    },
  ];

  const summary = reconcile.data?.data as
    | {
        differences?: number;
        items?: Array<{
          user_id?: number;
          asset?: string;
          balance_minor?: number;
          last_after?: number;
        }>;
      }
    | undefined;

  const deltaMinor = amount === null ? 0 : direction === "debit" ? -amount : amount;

  return (
    <>
      <PageHeader title="账本" description="查看账户余额、资金流水与对账结果。" />

      <div className="toolbar">
        <SegmentedControl
          label="账本视图"
          options={TABS}
          value={tab}
          onValueChange={(next) => {
            setTab(next as Tab);
            setPage(1);
          }}
        />
        {tab !== "reconcile" ? (
          <>
            <div style={{ width: 240 }}>
              <Input
                label="关键词"
                hideLabel
                placeholder={tab === "accounts" ? "用户名 / 昵称" : "操作键 / 关联键"}
                value={keywordDraft}
                onChange={(event) => setKeywordDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") applyKeyword();
                }}
              />
            </div>
            <div style={{ alignSelf: "flex-end" }}>
              <Button
                variant="secondary"
                onClick={applyKeyword}
                loading={tab === "accounts" ? accounts.isFetching : ledger.isFetching}
              >
                刷新
              </Button>
            </div>
          </>
        ) : null}
      </div>

      {tab === "accounts" ? (
        <DataTable
          rows={accountRows}
          columns={accountColumns}
          rowKey={(row) => String(row.user_id)}
          caption="账户余额"
          loading={accounts.isLoading}
          error={
            accounts.isError ? (
              <LoadError message={apiErrorMessage(accounts.error)} onRetry={() => accounts.refetch()} />
            ) : undefined
          }
          emptyTitle="暂无账户"
          emptyDescription="用户产生余额后会出现这里。"
          page={page}
          pageSize={20}
          total={accounts.data?.data?.total}
          onPageChange={setPage}
        />
      ) : null}

      {tab === "ledger" ? (
        <DataTable
          rows={ledgerRows}
          columns={ledgerColumns}
          rowKey={(row) => String(row.id)}
          caption="资金流水"
          loading={ledger.isLoading}
          error={
            ledger.isError ? (
              <LoadError message={apiErrorMessage(ledger.error)} onRetry={() => ledger.refetch()} />
            ) : undefined
          }
          emptyTitle="暂无流水"
          emptyDescription="账本记账后，交易会出现在这里。"
          page={page}
          pageSize={20}
          total={ledger.data?.data?.total}
          onPageChange={setPage}
        />
      ) : null}

      {tab === "reconcile" ? (
        <div className="stack">
          <p className="muted" style={{ margin: 0 }}>
            对账检查每个账户的余额是否等于该资产最后一条分录快照；有差异说明账本记账出了问题。
          </p>
          <div>
            <Button onClick={() => reconcile.mutate()} loading={reconcile.isPending}>
              执行对账
            </Button>
          </div>

          {reconcile.isPending ? <Skeleton lines={4} label="正在对账" /> : null}

          {reconcile.isError ? (
            <LoadError message={apiErrorMessage(reconcile.error)} onRetry={() => reconcile.mutate()} />
          ) : null}

          {summary && !reconcile.isPending ? (
            <div className="form-group">
              <DetailRow label="差异账户数" value={<span className="num">{summary.differences ?? 0}</span>} />
              {(summary.items ?? []).map((item, index) => (
                <DetailRow
                  key={`${item.user_id ?? index}-${item.asset ?? ""}`}
                  label={`用户 ${item.user_id ?? "—"} · ${item.asset ?? "—"}`}
                  value={
                    <span className="num">
                      账户 {yuan(item.balance_minor)} / 快照 {yuan(item.last_after)}
                    </span>
                  }
                />
              ))}
              {(summary.items ?? []).length === 0 ? (
                <DetailRow label="结果" value="账实一致，没有差异。" />
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <Dialog
        open={adjustTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setAdjustTarget(null);
            setAdjustError("");
          }
        }}
      >
        <DialogContent
          title="调整余额"
          description={
            adjustTarget
              ? `用户 ${adjustTarget.user_id}${adjustTarget.username ? ` · ${adjustTarget.username}` : ""}`
              : undefined
          }
        >
          <div className="stack">
            <Select
              label="方向"
              options={DIRECTION_OPTIONS}
              value={direction}
              onValueChange={setDirection}
            />
            <MoneyInput
              label="金额"
              currency="CNY"
              currencies={["CNY"]}
              locale="zh-CN"
              quickAdd={[]}
              step={100}
              value={amount}
              onValueChange={(next) => setAmount(next)}
            />
            <Input
              label="备注"
              placeholder="写明调整原因"
              value={memo}
              onChange={(event) => setMemo(event.target.value)}
            />
            {adjustError ? (
              <Alert tone="danger" title="调整失败">
                {adjustError}
              </Alert>
            ) : null}
            <p className="muted" style={{ margin: 0, fontSize: "var(--text-sm)" }}>
              将{direction === "debit" ? "扣减" : "增加"} {yuan(Math.abs(deltaMinor))}
              ，提交后立即生效。
            </p>
            <div>
              <ConfirmMorph
                label={direction === "debit" ? "确认出账" : "确认入账"}
                prompt={
                  adjustTarget
                    ? `确认对用户 ${adjustTarget.user_id} ${direction === "debit" ? "扣减" : "增加"} ${yuan(Math.abs(deltaMinor))}？`
                    : "确认提交这次调整？"
                }
                confirmLabel="提交"
                cancelLabel="取消"
                pendingLabel="正在提交"
                doneLabel="已调整"
                errorLabel="调整失败"
                tone={direction === "debit" ? "danger" : "neutral"}
                disabled={!adjustTarget || deltaMinor === 0 || !memo.trim()}
                onConfirm={() =>
                  adjust
                    .mutateAsync({
                      userId: Number(adjustTarget?.user_id ?? 0),
                      deltaMinor,
                      remark: memo.trim(),
                    })
                    .then(() => undefined)
                }
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
