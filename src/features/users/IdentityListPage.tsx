"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { usersApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { IdentityRow } from "@/lib/api/types";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import type { BadgeTone } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer";
import { Select } from "@/components/arc/select/select";
import { Textarea } from "@/components/arc/textarea/textarea";

const STATUS_OPTIONS = [
  { value: "todo", label: "待审核" },
  { value: "all", label: "全部状态" },
  { value: "created", label: "已提交" },
  { value: "manual_pending", label: "待人工审核" },
  { value: "verified", label: "已通过" },
  { value: "rejected", label: "已驳回" },
];

const STATUS_META: Record<string, { label: string; tone: BadgeTone }> = {
  created: { label: "已提交", tone: "info" },
  manual_pending: { label: "待人工审核", tone: "warning" },
  verified: { label: "已通过", tone: "success" },
  rejected: { label: "已驳回", tone: "neutral" },
};

function text(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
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

export default function IdentityListPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("todo");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<IdentityRow | null>(null);
  const shown = useDrawerItem(selected);
  const [note, setNote] = useState("");
  const [reviewError, setReviewError] = useState("");

  const applications = useQuery({
    queryKey: ["identity", { status, page }],
    queryFn: () => usersApi.listIdentity({ status, page, page_size: 20 }),
  });

  const review = useMutation({
    mutationFn: (vars: { id: number; approve: boolean; note: string }) =>
      usersApi.reviewIdentity(vars.id, { approve: vars.approve, note: vars.note }),
    onSuccess: () => {
      setReviewError("");
      setSelected(null);
      setNote("");
      void queryClient.invalidateQueries({ queryKey: ["identity"] });
    },
    onError: (err) => setReviewError(apiErrorMessage(err)),
  });

  function openDrawer(row: IdentityRow) {
    setSelected(row);
    setNote("");
    setReviewError("");
  }

  const rows = applications.data?.data?.items ?? [];

  const columns: DataColumn<IdentityRow>[] = [
    {
      key: "user_id",
      label: "用户 ID",
      numeric: true,
      render: (_value, row) => String(row.user_id),
    },
    {
      key: "real_name",
      label: "真实姓名",
      render: (_value, row) => text(row.real_name ?? row.public_name),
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
      label: "提交时间",
      render: (_value, row) => timeOf(row.created_at),
    },
    {
      key: "actions",
      label: "操作",
      width: 96,
      render: (_value, row) => (
        <Button variant="secondary" size="sm" onClick={() => openDrawer(row)}>
          {row.status === "manual_pending" ? "审核" : "查看"}
        </Button>
      ),
    },
  ];

  const canReview = shown?.status === "manual_pending";

  return (
    <>
      <PageHeader title="实名审核" description="审核用户提交的实名认证申请。" />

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
          <Button
            variant="secondary"
            onClick={() => applications.refetch()}
            loading={applications.isFetching}
          >
            刷新
          </Button>
        </div>
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => String(row.id)}
        caption="实名申请"
        loading={applications.isLoading}
        error={
          applications.isError ? (
            <LoadError
              message={apiErrorMessage(applications.error)}
              onRetry={() => applications.refetch()}
            />
          ) : undefined
        }
        emptyTitle="暂无实名申请"
        emptyDescription="用户提交实名认证后会出现在这里。"
        page={page}
        pageSize={20}
        total={applications.data?.data?.total}
        onPageChange={setPage}
      />

      <Drawer
        open={selected !== null}
        onOpenChange={(open) => {
          if (open) return;
          setSelected(null);
          setReviewError("");
        }}
      >
        <DrawerContent
          title="实名申请"
          description={shown ? `用户 ${shown.user_id} · ${statusMeta(shown.status).label}` : undefined}
        >
          {shown ? (
            <div className="stack">
              <div className="form-group">
                <DetailRow label="申请编号" value={<span className="mono">{text(shown.application_uuid)}</span>} />
                <DetailRow label="用户 ID" value={String(shown.user_id)} />
                <DetailRow label="公开名称" value={text(shown.public_name ?? shown.real_name)} />
                <DetailRow label="申请原因" value={text(shown.manual_reason)} />
                <DetailRow
                  label="证明材料"
                  value={
                    Array.isArray(shown.evidence_ids) && shown.evidence_ids.length
                      ? shown.evidence_ids.map(String).join("、")
                      : "—"
                  }
                />
                <DetailRow
                  label="状态"
                  value={
                    <Badge tone={statusMeta(shown.status).tone}>
                      {statusMeta(shown.status).label}
                    </Badge>
                  }
                />
                <DetailRow label="提交时间" value={timeOf(shown.created_at)} />
                <DetailRow label="审核备注" value={text(shown.review_note)} />
                <DetailRow label="处理时间" value={timeOf(shown.completed_at)} />
              </div>

              {canReview ? (
                <section className="form-section" style={{ marginBottom: 0 }}>
                  <h2>审核</h2>
                  <p className="form-section-desc">通过后用户会获得认证标记；驳回建议填写原因。</p>
                  <div className="stack">
                    <Textarea
                      label="审核备注"
                      description="可选，驳回时会作为原因展示。"
                      rows={3}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                    {reviewError ? (
                      <Alert tone="danger" title="审核失败">
                        {reviewError}
                      </Alert>
                    ) : null}
                    <div className="row" style={{ justifyContent: "flex-end", gap: "var(--space-3)" }}>
                      <ConfirmMorph
                        label="驳回"
                        prompt={`确认驳回用户 ${shown.user_id} 的实名申请？`}
                        confirmLabel="确认驳回"
                        cancelLabel="取消"
                        pendingLabel="正在驳回"
                        doneLabel="已驳回"
                        errorLabel="驳回失败"
                        tone="danger"
                        onConfirm={() =>
                          review
                            .mutateAsync({ id: Number(shown.id), approve: false, note: note.trim() })
                            .then(() => undefined)
                        }
                      />
                      <Button
                        onClick={() => review.mutate({ id: Number(shown.id), approve: true, note: note.trim() })}
                        loading={review.isPending}
                      >
                        通过
                      </Button>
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
