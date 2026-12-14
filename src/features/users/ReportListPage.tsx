"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { usersApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { ReportRow } from "@/lib/api/types";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import type { BadgeTone } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer";
import { Select } from "@/components/arc/select/select";
import { Textarea } from "@/components/arc/textarea/textarea";

const STATUS_OPTIONS = [
  { value: "pending", label: "待处理" },
  { value: "all", label: "全部状态" },
  { value: "processing", label: "处理中" },
  { value: "resolved", label: "已处理" },
  { value: "rejected", label: "已驳回" },
];

const TARGET_OPTIONS = [
  { value: "all", label: "全部对象" },
  { value: "article", label: "文章" },
  { value: "comment", label: "评论" },
  { value: "user", label: "用户" },
  { value: "forum_topic", label: "论坛主题" },
  { value: "forum_reply", label: "论坛回复" },
];

const RESULT_OPTIONS = [
  { value: "processing", label: "处理中" },
  { value: "resolved", label: "已处理（认定违规）" },
  { value: "rejected", label: "驳回举报" },
];

const STATUS_META: Record<string, { label: string; tone: BadgeTone }> = {
  pending: { label: "待处理", tone: "warning" },
  processing: { label: "处理中", tone: "info" },
  resolved: { label: "已处理", tone: "success" },
  rejected: { label: "已驳回", tone: "neutral" },
};

const TARGET_LABEL: Record<string, string> = {
  article: "文章",
  comment: "评论",
  user: "用户",
  forum_topic: "论坛主题",
  forum_reply: "论坛回复",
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

function targetLabel(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return TARGET_LABEL[String(value)] ?? String(value);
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

function canProcess(status: unknown): boolean {
  return status !== "resolved" && status !== "rejected";
}

export default function ReportListPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("pending");
  const [targetType, setTargetType] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ReportRow | null>(null);
  const shown = useDrawerItem(selected);
  const [result, setResult] = useState("processing");
  const [note, setNote] = useState("");
  const [processError, setProcessError] = useState("");

  const reports = useQuery({
    queryKey: ["reports", { status, targetType, page }],
    queryFn: () => usersApi.listReports({ status, target_type: targetType, page, page_size: 20 }),
  });

  const process = useMutation({
    mutationFn: (vars: { id: number; status: string; note: string }) =>
      usersApi.processReport(vars.id, { status: vars.status, note: vars.note }),
    onSuccess: () => {
      setProcessError("");
      setSelected(null);
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
    onError: (err) => setProcessError(apiErrorMessage(err)),
  });

  function openDrawer(row: ReportRow) {
    setSelected(row);
    setResult("processing");
    setNote("");
    setProcessError("");
  }

  const rows = reports.data?.data?.items ?? [];

  const columns: DataColumn<ReportRow>[] = [
    {
      key: "target_type",
      label: "目标类型",
      render: (_value, row) => targetLabel(row.target_type),
    },
    {
      key: "target_id",
      label: "目标 ID",
      numeric: true,
      render: (_value, row) => text(row.target_id),
    },
    {
      key: "reason",
      label: "理由",
      render: (_value, row) => (
        <span
          style={{
            display: "inline-block",
            maxWidth: "22rem",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            verticalAlign: "bottom",
          }}
          title={row.reason ? String(row.reason) : undefined}
        >
          {text(row.reason)}
        </span>
      ),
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

  return (
    <>
      <PageHeader title="举报处理" description="跟进、认定违规或驳回用户举报。" />

      <div className="toolbar">
        <div style={{ width: 170 }}>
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
        <div style={{ width: 180 }}>
          <Select
            label="目标类型"
            hideLabel
            value={targetType || "all"}
            options={TARGET_OPTIONS}
            onValueChange={(next) => {
              setTargetType(next === "all" ? "" : next);
              setPage(1);
            }}
          />
        </div>
        <div style={{ alignSelf: "flex-end" }}>
          <Button variant="secondary" onClick={() => reports.refetch()} loading={reports.isFetching}>
            刷新
          </Button>
        </div>
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => String(row.id)}
        caption="举报列表"
        loading={reports.isLoading}
        error={
          reports.isError ? (
            <LoadError message={apiErrorMessage(reports.error)} onRetry={() => reports.refetch()} />
          ) : undefined
        }
        emptyTitle="暂无举报"
        emptyDescription="用户提交举报后会出现在这里。"
        page={page}
        pageSize={20}
        total={reports.data?.data?.total}
        onPageChange={setPage}
      />

      <Drawer
        open={selected !== null}
        onOpenChange={(open) => {
          if (open) return;
          setSelected(null);
          setProcessError("");
        }}
      >
        <DrawerContent
          title="举报详情"
          description={
            shown ? `${targetLabel(shown.target_type)} #${shown.target_id ?? "—"} · ${statusMeta(shown.status).label}` : undefined
          }
        >
          {shown ? (
            <div className="stack">
              <div className="form-group">
                <DetailRow label="举报 ID" value={String(shown.id)} />
                <DetailRow label="举报人" value={String(shown.reporter_id ?? "—")} />
                <DetailRow label="目标" value={`${targetLabel(shown.target_type)} #${shown.target_id ?? "—"}`} />
                <DetailRow label="分类" value={text(shown.category)} />
                <DetailRow label="理由" value={text(shown.reason)} />
                <DetailRow
                  label="状态"
                  value={
                    <Badge tone={statusMeta(shown.status).tone}>
                      {statusMeta(shown.status).label}
                    </Badge>
                  }
                />
                <DetailRow label="提交时间" value={timeOf(shown.created_at)} />
              </div>

              {canProcess(shown.status) ? (
                <section className="form-section" style={{ marginBottom: 0 }}>
                  <h2>处理</h2>
                  <div className="stack">
                    <Select
                      label="处理结果"
                      options={RESULT_OPTIONS}
                      value={result}
                      onValueChange={setResult}
                    />
                    <Textarea
                      label="处理备注"
                      description="可选，记录处理依据。"
                      rows={3}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                    {processError ? (
                      <Alert tone="danger" title="提交失败">
                        {processError}
                      </Alert>
                    ) : null}
                    <div className="row" style={{ justifyContent: "flex-end" }}>
                      <Button
                        onClick={() =>
                          process.mutate({ id: Number(shown.id), status: result, note: note.trim() })
                        }
                        loading={process.isPending}
                      >
                        提交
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
