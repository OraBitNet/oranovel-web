"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import type { BadgeTone } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer";
import { Input } from "@/components/arc/input/input";
import { Select } from "@/components/arc/select/select";
import { Textarea } from "@/components/arc/textarea/textarea";
import { contractsApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { ContractGrantRow } from "@/lib/api/types";

const PAGE_SIZE = 20;

const STATUS_TONE: Record<string, BadgeTone> = {
  pending: "warning",
  active: "success",
  revoked: "neutral",
  expired: "neutral",
};

const STATUS_LABEL: Record<string, string> = {
  pending: "待审核",
  active: "生效中",
  revoked: "已撤销",
  expired: "已到期",
};

const STATUS_OPTIONS = [
  { value: "all", label: "全部状态" },
  { value: "pending", label: "待审核" },
  { value: "active", label: "生效中" },
  { value: "revoked", label: "已撤销" },
  { value: "expired", label: "已到期" },
];

function text(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

function timeOf(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("zh-CN", { hour12: false });
}

function shareText(bp: number | null): string {
  if (bp === null || bp === 0) return "继承主合同";
  const percent = bp / 100;
  return `${Number.isInteger(percent) ? percent : percent.toFixed(1)}%`;
}

function scopeText(scope: string | null): string {
  if (scope === "exclusive") return "独家";
  if (scope === "non_exclusive") return "非独家";
  return "—";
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
    <div style={{ padding: "var(--space-4)" }}>
      <Alert tone="danger" title="加载失败">
        <span className="row">
          <span>{message}</span>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            重试
          </Button>
        </span>
      </Alert>
    </div>
  );
}

/**
 * 作品授权单审核。
 *
 * 授权单按作品逐本生效；通过即写回作品的签约角标与 novel_book_events。
 * 撤销只允许在后台做：作者侧只能撤回待审核的授权单。
 */
export default function ContractGrantsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ContractGrantRow | null>(null);
  const shown = useDrawerItem(selected);
  const [note, setNote] = useState("");
  const [actionError, setActionError] = useState("");

  const list = useQuery({
    queryKey: ["contract-grants", { status, keyword, page }],
    queryFn: () =>
      contractsApi.listGrants({
        status: status === "all" ? undefined : status,
        keyword: keyword.trim() || undefined,
        page,
        page_size: PAGE_SIZE,
      }),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["contract-grants"] });

  const review = useMutation({
    mutationFn: (vars: { id: number; approve: boolean; note: string }) =>
      contractsApi.reviewGrant(vars.id, vars.approve, vars.note),
    onSuccess: () => {
      setActionError("");
      setSelected(null);
      setNote("");
      void refresh();
    },
    onError: (err) => setActionError(apiErrorMessage(err)),
  });

  const revoke = useMutation({
    mutationFn: (vars: { id: number; note: string }) => contractsApi.revokeGrant(vars.id, vars.note),
    onSuccess: () => {
      setActionError("");
      setSelected(null);
      setNote("");
      void refresh();
    },
    onError: (err) => setActionError(apiErrorMessage(err)),
  });

  function openDrawer(row: ContractGrantRow) {
    setSelected(row);
    setNote("");
    setActionError("");
  }

  const rows = list.data?.data?.items ?? [];

  const columns: DataColumn<ContractGrantRow>[] = [
    {
      key: "book_title",
      label: "作品",
      render: (_value, row) => (
        <span className="stack" style={{ gap: 0 }}>
          <span>{row.book_title || `作品 #${row.book_id}`}</span>
          <span style={{ color: "var(--text-muted)" }}>#{row.book_id}</span>
        </span>
      ),
    },
    {
      key: "book_author_name",
      label: "作者",
      render: (_value, row) => (
        <span className="stack" style={{ gap: 0 }}>
          <span>{row.book_author_name || "—"}</span>
          <span style={{ color: "var(--text-muted)" }}>#{row.book_author_id}</span>
        </span>
      ),
    },
    {
      key: "contract_uuid",
      label: "合同",
      render: (_value, row) =>
        row.origin === "legacy" ? (
          <Badge tone="neutral">历史签约</Badge>
        ) : (
          <span className="mono">{text(row.contract_uuid)}</span>
        ),
    },
    {
      key: "scope",
      label: "授权",
      width: 140,
      render: (_value, row) => (
        <span className="stack" style={{ gap: 0 }}>
          <span>{scopeText(row.scope)}</span>
          <span style={{ color: "var(--text-muted)" }}>{shareText(row.revenue_share_bp)}</span>
        </span>
      ),
    },
    {
      key: "status",
      label: "状态",
      width: 110,
      render: (_value, row) => (
        <Badge tone={STATUS_TONE[row.status] ?? "neutral"}>{STATUS_LABEL[row.status] ?? row.status}</Badge>
      ),
    },
    {
      key: "effective_at",
      label: "生效时间",
      width: 170,
      render: (_value, row) => (
        <span style={{ color: "var(--text-muted)" }}>{timeOf(row.effective_at)}</span>
      ),
    },
    {
      key: "actions",
      label: "操作",
      sortable: false,
      width: 100,
      render: (_value, row) => (
        <Button variant="secondary" size="sm" onClick={() => openDrawer(row)}>
          {row.status === "pending" ? "审核" : row.status === "active" ? "管理" : "查看"}
        </Button>
      ),
    },
  ];

  const canReview = shown?.status === "pending";
  const canRevoke = shown?.status === "active";

  return (
    <>
      <PageHeader
        title="作品授权"
        description="按作品审核授权单。通过后作品获得签约角标，并写入作品事件日志。"
      />

      <div className="toolbar">
        <div style={{ width: 180 }}>
          <Select
            label="状态"
            hideLabel
            value={status}
            options={STATUS_OPTIONS}
            onValueChange={(next) => {
              setStatus(next);
              setPage(1);
            }}
          />
        </div>
        <Input
          label="搜索"
          hideLabel
          placeholder="作品标题、作者或合同编号"
          value={keyword}
          onChange={(event) => {
            setKeyword(event.target.value);
            setPage(1);
          }}
        />
        <div style={{ alignSelf: "flex-end" }}>
          <Button variant="secondary" onClick={() => list.refetch()} loading={list.isFetching}>
            刷新
          </Button>
        </div>
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey="id"
        caption="作品授权单"
        loading={list.isLoading}
        emptyTitle="暂无授权单"
        emptyDescription="作者在主合同生效后按作品提交授权申请，这里会出现待审核记录。"
        page={page}
        pageSize={PAGE_SIZE}
        total={list.data?.data?.total}
        onPageChange={setPage}
        error={
          list.isError ? (
            <LoadError message={apiErrorMessage(list.error)} onRetry={() => list.refetch()} />
          ) : undefined
        }
      />

      <Drawer
        open={selected !== null}
        onOpenChange={(open) => {
          if (open) return;
          setSelected(null);
          setNote("");
          setActionError("");
        }}
      >
        <DrawerContent
          title="作品授权单"
          description={shown ? `${shown.book_title || `作品 #${shown.book_id}`} · ${STATUS_LABEL[shown.status] ?? shown.status}` : undefined}
        >
          {shown ? (
            <div className="stack">
              <div className="form-group">
                <DetailRow label="作品" value={`${shown.book_title || "—"} (#${shown.book_id})`} />
                <DetailRow
                  label="作者"
                  value={`${shown.book_author_name || "—"} (#${shown.book_author_id})`}
                />
                <DetailRow
                  label="来源"
                  value={shown.origin === "legacy" ? "历史签约（无合同）" : `合同 ${shown.contract_uuid}`}
                />
                <DetailRow label="授权范围" value={scopeText(shown.scope)} />
                <DetailRow label="分成比例" value={shareText(shown.revenue_share_bp)} />
                <DetailRow
                  label="买断金额"
                  value={shown.buyout_minor ? `¥${(shown.buyout_minor / 100).toFixed(2)}` : "—"}
                />
                <DetailRow
                  label="状态"
                  value={
                    <Badge tone={STATUS_TONE[shown.status] ?? "neutral"}>
                      {STATUS_LABEL[shown.status] ?? shown.status}
                    </Badge>
                  }
                />
                <DetailRow label="生效时间" value={timeOf(shown.effective_at)} />
                <DetailRow label="到期时间" value={timeOf(shown.expires_at)} />
                <DetailRow label="撤销时间" value={timeOf(shown.revoked_at)} />
                <DetailRow label="审核备注" value={text(shown.review_note)} />
                <DetailRow label="提交时间" value={timeOf(shown.created_at)} />
              </div>

              {canReview || canRevoke ? (
                <section className="form-section" style={{ marginBottom: 0 }}>
                  <h2>{canReview ? "审核授权" : "撤销授权"}</h2>
                  <p className="form-section-desc">
                    {canReview
                      ? "通过后作品立即获得签约角标；驳回请填写原因，作者可重新提交。"
                      : "撤销后作品失去签约角标，分成与结算同步失效。此操作会写入作品事件日志。"}
                  </p>
                  <div className="stack">
                    <Textarea
                      label={canReview ? "审核备注" : "撤销原因"}
                      description={
                        canReview ? "可选，驳回时会作为原因展示给作者。" : "建议填写，会记录在授权单上。"
                      }
                      rows={3}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                    {actionError ? (
                      <Alert tone="danger" title={canReview ? "审核失败" : "撤销失败"}>
                        {actionError}
                      </Alert>
                    ) : null}
                    <div className="row" style={{ justifyContent: "flex-end", gap: "var(--space-3)" }}>
                      {canReview ? (
                        <>
                          <ConfirmMorph
                            label="驳回"
                            prompt={`确认驳回作品「${shown.book_title || shown.book_id}」的授权申请？`}
                            confirmLabel="确认驳回"
                            cancelLabel="取消"
                            pendingLabel="正在驳回"
                            doneLabel="已驳回"
                            errorLabel="驳回失败"
                            tone="danger"
                            disabled={!note.trim()}
                            onConfirm={() =>
                              review
                                .mutateAsync({ id: shown.id, approve: false, note: note.trim() })
                                .then(() => undefined)
                            }
                          />
                          <Button
                            onClick={() => review.mutate({ id: shown.id, approve: true, note: note.trim() })}
                            loading={review.isPending}
                          >
                            通过并生效
                          </Button>
                        </>
                      ) : (
                        <ConfirmMorph
                          label="撤销授权"
                          prompt={`确认撤销作品「${shown.book_title || shown.book_id}」的授权？`}
                          confirmLabel="确认撤销"
                          cancelLabel="取消"
                          pendingLabel="正在撤销"
                          doneLabel="已撤销"
                          errorLabel="撤销失败"
                          tone="danger"
                          onConfirm={() =>
                            revoke.mutateAsync({ id: shown.id, note: note.trim() }).then(() => undefined)
                          }
                        />
                      )}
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