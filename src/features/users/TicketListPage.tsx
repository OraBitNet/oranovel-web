"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { usersApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { TicketRow } from "@/lib/api/types";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import type { BadgeTone } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer";
import { Select } from "@/components/arc/select/select";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { Textarea } from "@/components/arc/textarea/textarea";

interface TicketStatus {
  status_key: string;
  name: string;
  is_closed?: boolean;
}

interface TicketReply {
  id: number;
  author_type?: string;
  content?: string;
  created_at?: string;
}

function text(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

function timeOf(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("zh-CN", { hour12: false });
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
    <div className="form-row form-row-stack">
      <div>
        <p className="form-row-label">{label}</p>
        <p style={{ margin: "var(--space-1) 0 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{value}</p>
      </div>
    </div>
  );
}

export default function TicketListPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("todo");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<TicketRow | null>(null);
  const shown = useDrawerItem(selected);
  const selectedId = shown ? Number(shown.id) : 0;

  const [replyText, setReplyText] = useState("");
  const [nextStatus, setNextStatus] = useState("");
  const [actionError, setActionError] = useState("");

  const tickets = useQuery({
    queryKey: ["tickets", { status, page }],
    queryFn: () => usersApi.listTickets({ status, page, page_size: 20 }),
  });

  const statusDict = useQuery({
    queryKey: ["ticket-statuses"],
    queryFn: () => usersApi.ticketStatuses(),
  });

  const detail = useQuery({
    queryKey: ["ticket", selectedId],
    queryFn: () => usersApi.getTicket(selectedId),
    enabled: selectedId > 0,
  });

  const reply = useMutation({
    mutationFn: (vars: { id: number; content: string }) =>
      usersApi.replyTicket(vars.id, { content: vars.content }),
    onSuccess: (_data, vars) => {
      setActionError("");
      setReplyText("");
      void queryClient.invalidateQueries({ queryKey: ["tickets"] });
      void queryClient.invalidateQueries({ queryKey: ["ticket", vars.id] });
    },
    onError: (err) => setActionError(apiErrorMessage(err)),
  });

  const changeStatus = useMutation({
    mutationFn: (vars: { id: number; status: string }) =>
      usersApi.setTicketStatus(vars.id, { status: vars.status, note: "" }),
    onSuccess: (_data, vars) => {
      setActionError("");
      void queryClient.invalidateQueries({ queryKey: ["tickets"] });
      void queryClient.invalidateQueries({ queryKey: ["ticket", vars.id] });
    },
    onError: (err) => setActionError(apiErrorMessage(err)),
  });

  function openDrawer(row: TicketRow) {
    setSelected(row);
    setReplyText("");
    setNextStatus(row.status);
    setActionError("");
  }

  const rows = tickets.data?.data?.items ?? [];

  const rawStatuses = statusDict.data?.data as
    | { statuses?: unknown; items?: unknown }
    | undefined;
  const statusList: TicketStatus[] = Array.isArray(rawStatuses?.items)
    ? (rawStatuses.items as TicketStatus[])
    : Array.isArray(rawStatuses?.statuses)
      ? (rawStatuses.statuses as unknown[]).map((key) => ({ status_key: String(key), name: String(key) }))
      : [];

  function statusName(key: unknown): string {
    const found = statusList.find((item) => item.status_key === key);
    return found ? found.name : text(key);
  }

  function statusTone(key: unknown): BadgeTone {
    const found = statusList.find((item) => item.status_key === key);
    if (found?.is_closed) return "neutral";
    if (key === "pending" || key === "user_replied") return "warning";
    if (key === "admin_replied") return "success";
    return "info";
  }

  const columns: DataColumn<TicketRow>[] = [
    {
      key: "user_id",
      label: "用户 ID",
      numeric: true,
      render: (_value, row) => String(row.user_id),
    },
    {
      key: "title",
      label: "主题",
      render: (_value, row) => (
        <span
          style={{
            display: "inline-block",
            maxWidth: "24rem",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            verticalAlign: "bottom",
          }}
          title={row.subject ? String(row.subject) : undefined}
        >
          {text(row.subject ?? row.title)}
        </span>
      ),
    },
    {
      key: "status",
      label: "状态",
      render: (_value, row) => <Badge tone={statusTone(row.status)}>{statusName(row.status)}</Badge>,
    },
    {
      key: "created_at",
      label: "创建时间",
      render: (_value, row) => timeOf(row.created_at),
    },
    {
      key: "actions",
      label: "操作",
      width: 96,
      render: (_value, row) => (
        <Button variant="secondary" size="sm" onClick={() => openDrawer(row)}>
          打开
        </Button>
      ),
    },
  ];

  const detailData = detail.data?.data as
    | { ticket?: TicketRow; replies?: TicketReply[]; notes?: Array<{ id: number; content?: string }> }
    | undefined;
  const ticket = detailData?.ticket;
  const replies = detailData?.replies ?? [];

  const statusOptions = statusList.map((item) => ({ value: item.status_key, label: item.name }));

  return (
    <>
      <PageHeader title="工单" description="回复用户工单并流转状态。" />

      <div className="toolbar">
        <div style={{ width: 180 }}>
          <Select
            label="状态"
            hideLabel
            value={status || "all"}
            options={[
              { value: "todo", label: "待办" },
              { value: "all", label: "全部状态" },
              ...statusOptions,
            ]}
            onValueChange={(next) => {
              setStatus(next === "all" ? "" : next);
              setPage(1);
            }}
          />
        </div>
        <div style={{ alignSelf: "flex-end" }}>
          <Button variant="secondary" onClick={() => tickets.refetch()} loading={tickets.isFetching}>
            刷新
          </Button>
        </div>
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => String(row.id)}
        caption="工单列表"
        loading={tickets.isLoading}
        error={
          tickets.isError ? (
            <LoadError message={apiErrorMessage(tickets.error)} onRetry={() => tickets.refetch()} />
          ) : undefined
        }
        emptyTitle="暂无工单"
        emptyDescription="用户提交工单后会出现在这里。"
        page={page}
        pageSize={20}
        total={tickets.data?.data?.total}
        onPageChange={setPage}
      />

      <Drawer
        open={selected !== null}
        onOpenChange={(open) => {
          if (open) return;
          setSelected(null);
          setActionError("");
        }}
      >
        <DrawerContent
          title={ticket ? String(ticket.title ?? ticket.subject ?? "工单详情") : "工单详情"}
          description={
            shown
              ? `${text(shown.ticket_number)} · 用户 ${shown.user_id} · ${statusName(shown.status)}`
              : undefined
          }
        >
          {detail.isLoading ? (
            <div className="stack">
              <Skeleton lines={6} label="正在载入工单" />
            </div>
          ) : detail.isError ? (
            <LoadError message={apiErrorMessage(detail.error)} onRetry={() => detail.refetch()} />
          ) : ticket ? (
            <div className="stack">
              <div className="form-group">
                <DetailRow label="用户描述" value={text(ticket.content)} />
                <DetailRow label="工单号" value={<span className="mono">{text(ticket.ticket_number)}</span>} />
                <DetailRow label="提交时间" value={timeOf(ticket.created_at)} />
                <DetailRow label="关联订单" value={text(ticket.order_number)} />
              </div>

              <section className="form-section" style={{ marginBottom: 0 }}>
                <h2>对话</h2>
                {replies.length ? (
                  <div className="form-group">
                    {replies.map((item) => (
                      <DetailRow
                        key={item.id}
                        label={`${item.author_type === "admin" ? "客服" : "用户"} · ${timeOf(item.created_at)}`}
                        value={text(item.content)}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="muted" style={{ margin: 0 }}>
                    暂无回复。
                  </p>
                )}
              </section>

              <section className="form-section" style={{ marginBottom: 0 }}>
                <h2>回复</h2>
                <div className="stack">
                  <Textarea
                    label="回复内容"
                    rows={3}
                    placeholder="写给用户的回复"
                    value={replyText}
                    onChange={(event) => setReplyText(event.target.value)}
                  />
                  {actionError ? (
                    <Alert tone="danger" title="操作失败">
                      {actionError}
                    </Alert>
                  ) : null}
                  <div className="row" style={{ justifyContent: "flex-end" }}>
                    <Button
                      onClick={() => reply.mutate({ id: Number(ticket.id), content: replyText.trim() })}
                      loading={reply.isPending}
                      disabled={!replyText.trim()}
                    >
                      回复
                    </Button>
                  </div>
                </div>
              </section>

              <section className="form-section" style={{ marginBottom: 0 }}>
                <h2>状态</h2>
                <div className="stack">
                  <Select
                    label="工单状态"
                    options={statusOptions}
                    value={nextStatus || ticket.status}
                    onValueChange={setNextStatus}
                  />
                  <div className="row" style={{ justifyContent: "flex-end" }}>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        changeStatus.mutate({ id: Number(ticket.id), status: nextStatus || String(ticket.status) })
                      }
                      loading={changeStatus.isPending}
                      disabled={!nextStatus || nextStatus === ticket.status}
                    >
                      更新状态
                    </Button>
                  </div>
                </div>
              </section>
            </div>
          ) : null}
        </DrawerContent>
      </Drawer>
    </>
  );
}
