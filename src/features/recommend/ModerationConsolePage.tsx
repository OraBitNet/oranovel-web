"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/admin/PageHeader";
import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Dialog, DialogContent } from "@/components/uiora/dialog/dialog";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { HoldToConfirm } from "@/components/uiora/hold-to-confirm/hold-to-confirm";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { Textarea } from "@/components/uiora/textarea/textarea";
import { moderationApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";

interface TaskRow {
  id: number;
  target_type?: string;
  target_id?: number;
  author_id?: number;
  title_snapshot?: string;
  content_snapshot?: string;
  diff_snapshot?: string;
  l1_hit_words?: string[];
  ai_risk_level?: string;
  ai_reason?: string;
  risky_snippets?: string[];
  visibility_mode?: string;
  status?: string;
  created_at?: string;
  [key: string]: unknown;
}

const TARGET_LABEL: Record<string, string> = {
  para_comment: "段评",
  forum_reply: "论坛回复",
  novel_chapter: "章节",
  book_review: "书评",
  comment: "评论",
};

const STATUS_META: Record<string, { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  pending: { label: "待审核", tone: "warning" },
  approved: { label: "已通过", tone: "success" },
  rejected: { label: "已驳回", tone: "danger" },
};

const RISK_META: Record<string, { label: string; tone: "danger" | "warning" | "neutral" }> = {
  high: { label: "高风险", tone: "danger" },
  medium: { label: "中风险", tone: "warning" },
  low: { label: "低风险", tone: "neutral" },
};

function formatTime(value: string | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", { hour12: false });
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd
      style={{
        display: "inline-grid",
        placeItems: "center",
        minWidth: "1.4em",
        padding: "0.1em 0.4em",
        border: "1px solid var(--border)",
        borderRadius: "0.375rem",
        background: "var(--surface-muted)",
        color: "var(--text-secondary)",
        fontFamily: "inherit",
        fontSize: "var(--text-xs)",
        lineHeight: 1.4,
      }}
    >
      {children}
    </kbd>
  );
}

export default function ModerationConsolePage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const queue = useQuery({
    queryKey: ["moderation-tasks"],
    queryFn: () => moderationApi.listTasks({ status: "pending", page: 1, page_size: 50 }),
  });

  // 固定引用，避免下游 useMemo 每次渲染都失效。
  const tasks = useMemo(
    () => (queue.data?.data.items ?? []) as unknown as TaskRow[],
    [queue.data],
  );

  // Keep a selection as the queue changes: fall back to the first task.
  const activeId = useMemo(() => {
    if (selectedId !== null && tasks.some((task) => task.id === selectedId)) return selectedId;
    return tasks[0]?.id ?? null;
  }, [selectedId, tasks]);

  const detail = useQuery({
    queryKey: ["moderation-task", activeId],
    queryFn: () => moderationApi.getTask(activeId ?? 0),
    enabled: activeId !== null,
  });

  const task = (detail.data?.data ?? null) as unknown as TaskRow | null;

  const review = useMutation({
    mutationFn: ({ id, action, note }: { id: number; action: string; note?: string }) =>
      moderationApi.reviewTask(id, { action, note: note ?? "" }),
    onSuccess: (_data, variables) => {
      const index = tasks.findIndex((item) => item.id === variables.id);
      const next = tasks[index + 1] ?? tasks[index - 1] ?? null;
      setSelectedId(next ? next.id : null);
      setNotice(
        variables.action === "approve"
          ? "已通过"
          : variables.action === "reject"
            ? "已驳回"
            : "已封禁",
      );
      void queryClient.invalidateQueries({ queryKey: ["moderation-tasks"] });
      void queryClient.invalidateQueries({ queryKey: ["moderation-task"] });
    },
  });

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function move(delta: number) {
    if (!tasks.length) return;
    const index = tasks.findIndex((item) => item.id === activeId);
    const next = tasks[Math.min(Math.max(index + delta, 0), tasks.length - 1)];
    if (next) setSelectedId(next.id);
  }

  function approve() {
    if (activeId === null) return;
    review.mutate({ id: activeId, action: "approve" });
  }

  function reject() {
    if (activeId === null) return;
    setRejecting(true);
  }

  function ban() {
    if (activeId === null) return;
    review.mutate({ id: activeId, action: "ban", note: reason || "审核台封禁" });
  }

  // J/K move, A approves, R opens reject. Skip while typing or with a dialog open.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.closest("input, textarea, select, [contenteditable='true']") || target.isContentEditable)) return;
      if (rejecting) return;
      switch (event.key.toLowerCase()) {
        case "j":
          event.preventDefault();
          move(1);
          break;
        case "k":
          event.preventDefault();
          move(-1);
          break;
        case "a":
          event.preventDefault();
          approve();
          break;
        case "r":
          event.preventDefault();
          reject();
          break;
        default:
          break;
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const columnsHint = (
    <span className="row muted" style={{ fontSize: "var(--text-xs)" }}>
      <Kbd>J</Kbd>
      <Kbd>K</Kbd> 切换
      <Kbd>A</Kbd> 通过
      <Kbd>R</Kbd> 驳回
    </span>
  );

  return (
    <>
      <PageHeader
        title="极速审核台"
        description="逐条审核待处理内容。"
        actions={
          <span className="row" style={{ gap: "var(--space-3)" }}>
            {columnsHint}
            <Button variant="ghost" size="sm" onClick={() => queue.refetch()}>
              刷新
            </Button>
          </span>
        }
      />

      {notice ? (
        <div style={{ marginBottom: "var(--space-4)" }}>
          <Alert tone="success" title={notice} />
        </div>
      ) : null}
      {review.isError ? (
        <div style={{ marginBottom: "var(--space-4)" }}>
          <Alert tone="danger" title="处理失败" onDismiss={() => review.reset()}>
            {apiErrorMessage(review.error)}
          </Alert>
        </div>
      ) : null}

      <div className="split">
        <section aria-label="待审核队列">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: "var(--space-3)" }}>
            <h2 style={{ fontSize: "var(--text-lg)" }}>待审核</h2>
            <Badge tone="neutral">{queue.data?.data.total ?? 0} 条</Badge>
          </div>

          {queue.isLoading ? (
            <Skeleton lines={6} label="正在载入队列" />
          ) : queue.isError ? (
            <Alert tone="danger" title="无法读取审核队列">
              <span className="row">
                <span>{apiErrorMessage(queue.error)}</span>
                <Button variant="secondary" size="sm" onClick={() => queue.refetch()}>
                  重试
                </Button>
              </span>
            </Alert>
          ) : tasks.length === 0 ? (
            <div className="data-card">
              <EmptyState title="队列已清空" description="当前没有待审核的内容，稍后再来。" />
            </div>
          ) : (
            <ul
              style={{
                listStyle: "none",
                margin: 0,
                padding: 0,
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-2)",
                maxHeight: "32rem",
                overflowY: "auto",
              }}
            >
              {tasks.map((item) => {
                const selected = item.id === activeId;
                const status = STATUS_META[String(item.status)] ?? STATUS_META.pending;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      aria-current={selected ? "true" : undefined}
                      style={{
                        display: "block",
                        width: "100%",
                        padding: "var(--space-3) var(--space-4)",
                        border: "1px solid var(--border)",
                        borderRadius: "var(--radius-control)",
                        background: selected ? "var(--accent-subtle)" : "var(--surface)",
                        color: "inherit",
                        font: "inherit",
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      <span className="row" style={{ justifyContent: "space-between", gap: "var(--space-3)" }}>
                        <span className="row" style={{ gap: "var(--space-2)", minWidth: 0 }}>
                          <Badge tone="neutral">{TARGET_LABEL[String(item.target_type)] ?? String(item.target_type ?? "内容")}</Badge>
                          <span
                            style={{
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              fontSize: "var(--text-sm)",
                            }}
                          >
                            {item.title_snapshot || item.ai_reason || `任务 #${item.id}`}
                          </span>
                        </span>
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </span>
                      <span
                        className="muted num"
                        style={{ display: "block", marginTop: "var(--space-1)", fontSize: "var(--text-xs)" }}
                      >
                        {formatTime(item.created_at)}
                        {item.ai_risk_level ? ` · ${RISK_META[item.ai_risk_level]?.label ?? item.ai_risk_level}` : ""}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-label="审核详情">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: "var(--space-3)" }}>
            <h2 style={{ fontSize: "var(--text-lg)" }}>详情</h2>
            {task ? <Badge tone="neutral">#{task.id}</Badge> : null}
          </div>

          {activeId === null ? (
            <div className="data-card">
              <EmptyState title="没有选中的任务" description="从左侧队列选择一条内容开始审核。" />
            </div>
          ) : detail.isLoading ? (
            <Skeleton lines={8} label="正在载入详情" />
          ) : detail.isError ? (
            <Alert tone="danger" title="无法读取详情">
              <span className="row">
                <span>{apiErrorMessage(detail.error)}</span>
                <Button variant="secondary" size="sm" onClick={() => detail.refetch()}>
                  重试
                </Button>
              </span>
            </Alert>
          ) : task ? (
            <div className="stack">
              <div
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-surface)",
                  background: "var(--surface)",
                  overflow: "hidden",
                }}
              >
                <div style={{ padding: "var(--space-4) var(--space-5)", borderBottom: "1px solid var(--border-subtle)" }}>
                  <div className="row" style={{ flexWrap: "wrap", gap: "var(--space-2)" }}>
                    <Badge tone="neutral">{TARGET_LABEL[String(task.target_type)] ?? String(task.target_type ?? "内容")}</Badge>
                    {task.ai_risk_level ? (
                      <Badge tone={RISK_META[task.ai_risk_level]?.tone ?? "neutral"}>
                        {RISK_META[task.ai_risk_level]?.label ?? task.ai_risk_level}
                      </Badge>
                    ) : null}
                    {task.status ? (
                      <Badge tone={(STATUS_META[task.status] ?? STATUS_META.pending).tone}>
                        {(STATUS_META[task.status] ?? STATUS_META.pending).label}
                      </Badge>
                    ) : null}
                    <span className="muted num" style={{ fontSize: "var(--text-xs)" }}>
                      {formatTime(task.created_at)}
                    </span>
                  </div>
                  {task.title_snapshot ? (
                    <h3 style={{ marginTop: "var(--space-3)", fontSize: "var(--text-base)" }}>{task.title_snapshot}</h3>
                  ) : null}
                </div>

                <div style={{ padding: "var(--space-5)" }}>
                  <p
                    style={{
                      margin: 0,
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                      fontSize: "var(--text-sm)",
                      lineHeight: 1.7,
                    }}
                  >
                    {task.content_snapshot || "（没有正文快照）"}
                  </p>
                </div>

                {(task.l1_hit_words?.length || task.ai_reason || task.risky_snippets?.length) ? (
                  <div
                    style={{
                      padding: "var(--space-4) var(--space-5)",
                      borderTop: "1px solid var(--border-subtle)",
                      background: "var(--surface-muted)",
                    }}
                  >
                    <div className="stack" style={{ gap: "var(--space-2)" }}>
                      {task.l1_hit_words?.length ? (
                        <div className="row" style={{ flexWrap: "wrap", gap: "var(--space-2)" }}>
                          <span className="muted" style={{ fontSize: "var(--text-xs)" }}>命中词</span>
                          {task.l1_hit_words.map((word) => (
                            <Badge key={word} tone="warning">{word}</Badge>
                          ))}
                        </div>
                      ) : null}
                      {task.ai_reason ? (
                        <p className="muted" style={{ margin: 0, fontSize: "var(--text-sm)" }}>
                          {task.ai_reason}
                        </p>
                      ) : null}
                      {task.risky_snippets?.length ? (
                        <ul style={{ margin: 0, paddingLeft: "1.2em", fontSize: "var(--text-sm)" }}>
                          {task.risky_snippets.map((snippet, index) => (
                            <li key={index}>{snippet}</li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="row" style={{ flexWrap: "wrap", gap: "var(--space-2)" }}>
                <Button onClick={approve} loading={review.isPending && review.variables?.action === "approve"}>
                  通过
                </Button>
                <Button variant="secondary" onClick={reject}>
                  驳回
                </Button>
                <HoldToConfirm
                  label="按住封禁"
                  confirmedLabel="已封禁"
                  duration={1400}
                  tone="danger"
                  onConfirm={ban}
                  disabled={review.isPending}
                />
              </div>
            </div>
          ) : null}
        </section>
      </div>

      <Dialog open={rejecting} onOpenChange={setRejecting}>
        <DialogContent title="驳回内容" description="填写原因，作者会在通知中看到。" >
          <div className="stack">
            <Textarea
              label="驳回原因"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              placeholder="例如：包含广告引流信息"
            />
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <Button variant="ghost" onClick={() => setRejecting(false)}>
                取消
              </Button>
              <Button
                variant="secondary"
                loading={review.isPending && review.variables?.action === "reject"}
                disabled={!reason.trim()}
                onClick={() => {
                  if (activeId === null) return;
                  review.mutate(
                    { id: activeId, action: "reject", note: reason.trim() },
                    { onSuccess: () => { setRejecting(false); setReason(""); } },
                  );
                }}
              >
                驳回
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
