"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ActionButton } from "@/components/uiora/action-button/action-button";
import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { DataTable } from "@/components/admin/DataTable";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/uiora/drawer/drawer";
import { LineChart } from "@/components/uiora/line-chart/line-chart";
import type { DataColumn } from "@/components/admin/DataTable";
import type { LineChartDatum } from "@/components/uiora/line-chart/line-chart";
import { opsApi } from "@/lib/api";
import type { ActiveTask, QueueInfo } from "@/lib/api/types";
import { useAppToast } from "@/lib/toast/app-toast";

import { QUEUE_STATS_KEY, QUEUE_TASK_STATE_META, formatQueueTime, useQueueHistory } from "../../useQueueStats";

/** 一次下钻最多展示/处置多少条：与后端 ArchiveBatchMax 对齐。 */
const TASK_PAGE_SIZE = 50;

/**
 * 队列趋势：最近 4 小时的 pending / active 曲线。
 *
 * 数据来自 worker 每分钟落一次的 Redis 快照（ops.QueueHistoryPoint）。
 * 放在任务列表上方：先看走势再决定动手，顺序与排障思路一致。
 */
function QueueTrend({ queue }: { queue: string }) {
  const history = useQueueHistory(queue);
  const points = history.data?.data.points ?? [];
  const data: LineChartDatum[] = points.map((p) => {
    const date = new Date(p.ts * 1000);
    return {
      key: String(p.ts),
      label: date.toLocaleString("zh-CN", { hour12: false }),
      axisLabel: date.toLocaleTimeString("zh-CN", {
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
      }),
      values: { pending: p.pending, active: p.active },
    };
  });

  return (
    <div className="ops-chart-card">
      <LineChart
        label={`队列 ${queue} 负载趋势`}
        data={data}
        series={[
          { key: "pending", label: "排队中" },
          { key: "active", label: "执行中" },
        ]}
        height={160}
        loading={history.isLoading}
        emptyLabel="暂无历史数据"
        categoryLabel="时间"
      />
    </div>
  );
}

/**
 * 队列下钻：这个队列里「还没结束」的任务，以及能做的最小处置。
 *
 * 只读页面能告诉你卡在哪，处置才能让队列重新流动。所有写操作都要求
 * ops.tasks.manage：值班看板与值班长动手是两种授权。
 *
 * 删除的确认不弹模态，而是在表格上方就地展开一条确认带：这是一个前景动作，
 * 就地确认比叠在抽屉上的第二层浮层更稳，也不会打断正在看的列表。
 */
export function QueueTasksDrawer({
  queue,
  onClose,
  canManage,
}: {
  queue: QueueInfo | null;
  onClose: () => void;
  canManage: boolean;
}) {
  const row = useDrawerItem(queue);
  const name = row?.queue;
  const queryClient = useQueryClient();
  const toast = useAppToast();
  const [pendingDelete, setPendingDelete] = useState<ActiveTask | null>(null);

  const tasks = useQuery({
    queryKey: ["ops-queue-tasks", name],
    queryFn: () => opsApi.activeTasks({ queue: name, limit: TASK_PAGE_SIZE }),
    // 用 queue（实时 prop）而不是 name（关闭后仍保留的上一条）：抽屉关掉后必须停止轮询。
    enabled: queue !== null && Boolean(name),
    refetchInterval: 10_000,
  });

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: QUEUE_STATS_KEY });
    void queryClient.invalidateQueries({ queryKey: ["ops-queue-tasks", name] });
  };

  const rowAction = useMutation({
    mutationFn: ({ kind, task }: { kind: "retry" | "delete"; task: ActiveTask }) =>
      kind === "retry"
        ? opsApi.retryQueueTask(task.queue, task.id)
        : opsApi.deleteQueueTask(task.queue, task.id),
    onSuccess: (_res, { kind, task }) => {
      toast.success(kind === "retry" ? "任务已重新入队" : "任务已删除", `${task.type} · ${task.id}`);
      setPendingDelete(null);
      refreshAll();
    },
    onError: (error) => toast.apiError(error),
  });

  const taskColumns: DataColumn<ActiveTask>[] = [
    {
      key: "state",
      label: "状态",
      render: (_v, t) => {
        const meta = QUEUE_TASK_STATE_META[t.state];
        return meta ? (
          <Badge tone={meta.tone} dot>
            {meta.label}
          </Badge>
        ) : (
          <Badge tone="neutral">{t.state}</Badge>
        );
      },
    },
    {
      key: "type",
      label: "任务",
      render: (_v, t) => (
        <span className="stack" style={{ gap: "var(--space-1)" }}>
          <span className="mono">{t.type}</span>
          {t.last_error ? (
            <span style={{ color: "var(--danger)", fontSize: "var(--text-xs)" }}>{t.last_error}</span>
          ) : null}
        </span>
      ),
    },
    {
      key: "retried",
      label: "重试",
      numeric: true,
      render: (_v, t) => <span className="num">{`${t.retried} / ${t.max_retry}`}</span>,
    },
    {
      key: "process_at",
      label: "计划执行",
      render: (_v, t) => (
        <span className="num muted">{t.state === "active" ? "执行中" : formatQueueTime(t.process_at)}</span>
      ),
    },
    {
      key: "actions",
      label: "操作",
      render: (_v, t) =>
        canManage ? (
          <span className="row" style={{ gap: "var(--space-1)" }}>
            <Button
              variant="ghost"
              size="sm"
              loading={rowAction.isPending && rowAction.variables?.task.id === t.id && rowAction.variables.kind === "retry"}
              onClick={() => rowAction.mutate({ kind: "retry", task: t })}
            >
              重试
            </Button>
            <Button variant="danger" size="sm" onClick={() => setPendingDelete(t)}>
              删除
            </Button>
          </span>
        ) : (
          <span className="muted">只读</span>
        ),
    },
  ];

  return (
    <Drawer
      open={queue !== null}
      onOpenChange={(open) => {
        if (!open) {
          setPendingDelete(null);
          onClose();
        }
      }}
    >
      <DrawerContent
        title={row ? `队列 ${row.queue}` : "队列"}
        description={row?.paused ? "已暂停，任务不会被消费" : undefined}
        side="right"
      >
        {row ? (
          <div className="stack">
            {row.paused ? (
              <Alert tone="warning" title="队列已暂停">
                新任务仍会入队，但在恢复之前不会有任何任务被消费。恢复后积压会按顺序消化。
              </Alert>
            ) : null}
            {!canManage ? (
              <Alert tone="info" title="只读查看">
                处置任务需要 ops.tasks.manage 权限。当前可以查看队列里排队与执行中的任务。
              </Alert>
            ) : null}

            {canManage ? (
              <div className="toolbar">
                <ActionButton
                  label={row.paused ? "恢复队列" : "暂停队列"}
                  pendingLabel="处理中"
                  successLabel={row.paused ? "已恢复" : "已暂停"}
                  onAction={async () => {
                    const res = row.paused
                      ? await opsApi.resumeQueue(row.queue)
                      : await opsApi.pauseQueue(row.queue);
                    toast.success(res.message || "队列状态已更新", `队列 ${row.queue}`);
                    refreshAll();
                  }}
                  onActionError={(error) => toast.apiError(error)}
                />
                <ActionButton
                  label="重试归档"
                  pendingLabel="重试中"
                  successLabel="已重试"
                  onAction={async () => {
                    const res = await opsApi.retryArchivedTasks(row.queue, TASK_PAGE_SIZE);
                    const { processed, failed } = res.data;
                    toast.success(
                      `重试 ${processed} 条归档任务`,
                      failed > 0 ? `另有 ${failed} 条未处理成功，可再次尝试。` : "已全部放回待处理队列。",
                    );
                    refreshAll();
                  }}
                  onActionError={(error) => toast.apiError(error)}
                />
                <ConfirmMorph
                  label="清理归档"
                  prompt={`删除最多 ${TASK_PAGE_SIZE} 条归档任务？`}
                  confirmLabel="删除"
                  pendingLabel="删除中"
                  doneLabel="已删除"
                  tone="danger"
                  onConfirm={async () => {
                    const res = await opsApi.purgeArchivedTasks(row.queue, TASK_PAGE_SIZE);
                    const { processed, failed } = res.data;
                    toast.success(
                      `删除 ${processed} 条归档任务`,
                      failed > 0 ? `另有 ${failed} 条未删除成功。` : "归档是失败任务的最后留档，确认问题已定位再清理。",
                    );
                    refreshAll();
                  }}
                />
              </div>
            ) : null}

            {pendingDelete ? (
              <div className="ops-chart-card">
                <div className="row" style={{ justifyContent: "space-between", gap: "var(--space-3)" }}>
                  <span className="stack" style={{ gap: "var(--space-1)" }}>
                    <span>删除这条任务？</span>
                    <span className="mono muted" style={{ fontSize: "var(--text-xs)" }}>
                      {pendingDelete.type} · {pendingDelete.id}
                    </span>
                  </span>
                  <span className="row" style={{ gap: "var(--space-2)" }}>
                    <Button variant="secondary" size="sm" onClick={() => setPendingDelete(null)}>
                      取消
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      loading={rowAction.isPending && rowAction.variables?.kind === "delete"}
                      onClick={() => rowAction.mutate({ kind: "delete", task: pendingDelete })}
                    >
                      删除
                    </Button>
                  </span>
                </div>
                <p className="muted" style={{ fontSize: "var(--text-xs)", marginTop: "var(--space-2)" }}>
                  任务会从队列里直接移除，不会执行也不会留下归档。定时的周期任务下个周期仍会自动入队。
                </p>
              </div>
            ) : null}

            {tasks.data?.data && !tasks.data.data.available ? (
              <Alert tone="warning" title="队列不可用">
                {tasks.data.data.reason ?? "未连接 Asynq。"}
              </Alert>
            ) : null}

            {tasks.data?.data?.truncated ? (
              <Alert tone="info" title="列表已截断">
                每个状态最多显示 {TASK_PAGE_SIZE} 条，处置同样按 {TASK_PAGE_SIZE} 条一批进行。
              </Alert>
            ) : null}

            <QueueTrend queue={row.queue} />

            <DataTable
              rows={(tasks.data?.data.items ?? []) as unknown as Record<string, unknown>[]}
              columns={taskColumns as unknown as DataColumn<Record<string, unknown>>[]}
              rowKey={(t) => (t as unknown as ActiveTask).id}
              loading={tasks.isLoading}
              caption={`队列 ${row.queue} 的活动任务`}
              emptyTitle={row.paused ? "队列已暂停，没有待处理任务" : "这个队列现在是空的"}
              emptyDescription={
                row.paused
                  ? "恢复队列后，新任务会立即开始消费。"
                  : "没有排队、执行中、重试或定时中的任务。"
              }
            />
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
