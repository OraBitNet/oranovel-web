"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/admin/PageHeader";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Select } from "@/components/arc/select/select";
import { Textarea } from "@/components/arc/textarea/textarea";
import { novelApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { NovelDeleteRequest } from "@/lib/api/types";

const PAGE_SIZE = 20;

const STATE_OPTIONS = [
  { value: "pending_review", label: "待审核" },
  { value: "", label: "全部申请" },
];

const REVIEW_STATE_LABEL: Record<string, { label: string; tone: "neutral" | "warning" | "success" | "danger" }> = {
  pending_review: { label: "待审核", tone: "warning" },
  "": { label: "冷却中", tone: "neutral" },
};

function row(raw: unknown): NovelDeleteRequest {
  return raw as unknown as NovelDeleteRequest;
}

function formatTime(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", { hour12: false });
}

function daysLeft(value?: string | null): string {
  if (!value) return "—";
  const end = new Date(value).getTime();
  if (Number.isNaN(end)) return value;
  const diff = end - Date.now();
  if (diff <= 0) return "已到期";
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  return days > 0 ? `${days} 天 ${hours} 小时` : `${hours} 小时`;
}

export default function NovelDeleteReviewPage() {
  const queryClient = useQueryClient();
  const [state, setState] = useState("pending_review");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<NovelDeleteRequest | null>(null);
  const drawerRow = useDrawerItem(selected);
  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const list = useQuery({
    queryKey: ["novel-delete-requests", state, page],
    queryFn: () =>
      novelApi.listDeleteRequests({ state, page, page_size: PAGE_SIZE }),
  });

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ["novel-delete-requests"] });
    setSelected(null);
    setRejecting(false);
    setRejectReason("");
  }

  const approve = useMutation({
    mutationFn: (id: number) => novelApi.approveDeleteRequest(id),
    onSuccess: refresh,
  });

  const reject = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      novelApi.rejectDeleteRequest(id, reason),
    onSuccess: refresh,
  });

  const columns: DataColumn<Record<string, unknown>>[] = [
    {
      key: "title",
      label: "作品",
      render: (_value, raw) => (
        <button
          type="button"
          style={{
            padding: 0,
            border: 0,
            background: "none",
            color: "inherit",
            font: "inherit",
            textAlign: "left",
            textDecoration: "underline",
            textUnderlineOffset: "3px",
            cursor: "pointer",
          }}
          onClick={() => {
            setSelected(row(raw));
            setRejecting(false);
            setRejectReason("");
          }}
        >
          {(row(raw)).title}
        </button>
      ),
    },
    { key: "author_name", label: "作者", render: (_value, raw) => row(raw).author_name || String(row(raw).author_id) },
    { key: "reason", label: "原因", render: (_value, raw) => row(raw).reason || "—" },
    {
      key: "locked_at",
      label: "冷却到期",
      render: (_value, raw) => {
        const r = row(raw);
        return <span title={formatTime(r.locked_at)}>{daysLeft(r.locked_at)}</span>;
      },
    },
    {
      key: "delete_review_state",
      label: "状态",
      render: (_value, raw) => {
        const r = row(raw);
        const meta = REVIEW_STATE_LABEL[r.delete_review_state ?? ""] ?? REVIEW_STATE_LABEL[""];
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
  ];

  const rows = (list.data?.data.items ?? []) as NovelDeleteRequest[];
  const total = list.data?.data.total ?? 0;

  return (
    <>
      <PageHeader
        title="作品删除审核"
        description="作者提交的删除申请在冷却到期后进入这里；通过会立即清理并删除，驳回则回到下架。"
      />

      <div className="toolbar">
        <Select
          label="范围"
          hideLabel
          value={state}
          onValueChange={(next) => {
            setState(next);
            setPage(1);
          }}
          options={STATE_OPTIONS}
        />
      </div>

      {approve.isError || reject.isError ? (
        <Alert tone="danger" title="操作失败">
          {apiErrorMessage(approve.error ?? reject.error)}
        </Alert>
      ) : null}

      <DataTable
        rows={rows as unknown as Record<string, unknown>[]}
        columns={columns}
        rowKey="book_id"
        caption="删除申请"
        loading={list.isLoading}
        emptyTitle="没有待审核的删除申请"
        emptyDescription="冷却期内的申请会先显示在这里，到期后再处理。"
        error={list.isError ? <Alert tone="danger" title="加载失败">{apiErrorMessage(list.error)}</Alert> : undefined}
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        onPageChange={setPage}
      />

      <Drawer open={selected !== null} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DrawerContent title="删除申请" description={drawerRow?.title} side="right">
          {drawerRow ? (
            <div className="stack">
              <div className="data-card">
                <div className="stat-row">
                  <span>作者</span>
                  <span>{drawerRow.author_name || drawerRow.author_id}</span>
                </div>
                <div className="stat-row">
                  <span>申请时间</span>
                  <span>{formatTime(drawerRow.requested_at)}</span>
                </div>
                <div className="stat-row">
                  <span>冷却到期</span>
                  <span>{formatTime(drawerRow.locked_at)}</span>
                </div>
                <div className="stat-row">
                  <span>章节数</span>
                  <span>{drawerRow.total_chapters}</span>
                </div>
                <div className="stat-row">
                  <span>原因</span>
                  <span>{drawerRow.reason || "—"}</span>
                </div>
              </div>

              <Alert tone="warning" title="删除后不可恢复">
                通过后会按「设置 → 小说 → 作品删除」中的清理项执行；购买凭证与收益流水永远保留。
              </Alert>

              <div className="row" style={{ justifyContent: "flex-end" }}>
                <Button variant="ghost" onClick={() => setRejecting(true)}>
                  驳回
                </Button>
                <ConfirmMorph
                  label="通过并删除"
                  prompt="确认永久删除？"
                  confirmLabel="确认删除"
                  pendingLabel="清理中"
                  doneLabel="已删除"
                  errorLabel="删除失败"
                  tone="danger"
                  onConfirm={async () => {
                    await approve.mutateAsync(drawerRow.book_id);
                  }}
                />
              </div>

              {rejecting ? (
                <Dialog open onOpenChange={(open) => { if (!open) setRejecting(false); }}>
                  <DialogContent title="驳回删除申请" description="作品将回到「下架」状态，内容不会被清理。">
                    <div className="stack">
                      <Textarea
                        label="驳回原因"
                        rows={3}
                        value={rejectReason}
                        onChange={(event) => setRejectReason(event.target.value)}
                        description="会写进作者可见的操作记录。"
                      />
                      <div className="row" style={{ justifyContent: "flex-end" }}>
                        <Button variant="ghost" onClick={() => setRejecting(false)}>取消</Button>
                        <Button
                          loading={reject.isPending}
                          disabled={!rejectReason.trim()}
                          onClick={() => reject.mutate({ id: drawerRow.book_id, reason: rejectReason.trim() })}
                        >
                          确认驳回
                        </Button>
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
              ) : null}
            </div>
          ) : (
            <EmptyState title="选择一条申请" description="从左侧列表打开一条删除申请查看详情。" />
          )}
        </DrawerContent>
      </Drawer>
    </>
  );
}
