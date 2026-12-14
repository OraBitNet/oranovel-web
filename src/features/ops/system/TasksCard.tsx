"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { DataTable } from "@/components/admin/DataTable";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer";
import { JsonViewer } from "@/components/arc/json-viewer/json-viewer";
import { Select } from "@/components/arc/select/select";
import { SlotText } from "@/components/arc/slot-text/slot-text";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/arc/tabs/tabs";
import type { DataColumn } from "@/components/admin/DataTable";
import { useAuth } from "@/lib/auth/AuthProvider";
import { opsApi } from "@/lib/api";
import type { ActiveTask, QueueSchedule, TaskRun } from "@/lib/api/types";
import { useAppToast } from "@/lib/toast/app-toast";

import { CardState, InfoCard } from "./CardState";
import { QUEUE_REFRESH_MS, formatQueueTime, useQueueStats } from "../useQueueStats";
import { TASK_STATE_META, formatDuration, formatTime } from "./shared";

const STATUS_OPTIONS = [
  { value: "", label: "全部状态" },
  { value: "running", label: "执行中" },
  { value: "success", label: "成功" },
  { value: "failure", label: "失败" },
];

/**
 * Background tasks: what is running now, what ran before, and the queue it all
 * passes through.
 *
 * Four tabs because the four views answer different questions and each needs
 * the full width: the history table pages through a database table, while the
 * queue and scheduler tabs are live snapshots.
 */
export function TasksCard() {
  const [tab, setTab] = useState("active");

  return (
    <InfoCard title="后台任务" description="正在运行与已经运行过的任务，以及它们经过的队列。">
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="任务视图">
          <TabsTrigger value="active">活动任务</TabsTrigger>
          <TabsTrigger value="history">执行历史</TabsTrigger>
          <TabsTrigger value="queues">队列</TabsTrigger>
          <TabsTrigger value="schedules">调度器</TabsTrigger>
        </TabsList>
        <TabsContent value="active">
          <ActiveTasksPanel />
        </TabsContent>
        <TabsContent value="history">
          <TaskHistoryPanel />
        </TabsContent>
        <TabsContent value="queues">
          <QueuesSnapshotPanel />
        </TabsContent>
        <TabsContent value="schedules">
          <SchedulesPanel />
        </TabsContent>
      </Tabs>
    </InfoCard>
  );
}

/* ------------------------------------------------------------ active tasks */

const ACTIVE_COLUMNS: DataColumn<ActiveTask>[] = [
  { key: "type", label: "任务", render: (_v, row) => <span className="mono">{row.type}</span> },
  {
    key: "state",
    label: "状态",
    width: 100,
    render: (_v, row) => {
      const meta = TASK_STATE_META[row.state] ?? TASK_STATE_META.pending;
      return <Badge tone={meta.tone} dot>{meta.label}</Badge>;
    },
  },
  { key: "queue", label: "队列", width: 110, render: (_v, row) => <span className="mono muted">{row.queue || "默认"}</span> },
  {
    key: "retried",
    label: "重试",
    width: 90,
    numeric: true,
    render: (_v, row) => <span className="num">{row.retried} / {row.max_retry}</span>,
  },
  {
    key: "process_at",
    label: "计划执行",
    width: 190,
    render: (_v, row) => (
      <span className="num muted">
        {row.process_at && !row.process_at.startsWith("0001") ? formatTime(row.process_at) : "立即"}
      </span>
    ),
  },
  {
    key: "last_error",
    label: "最近错误",
    render: (_v, row) =>
      row.last_error ? (
        <span style={{ color: "var(--danger)", fontSize: "var(--text-xs)" }}>{row.last_error}</span>
      ) : (
        <span className="muted">无</span>
      ),
  },
];

function ActiveTasksPanel() {
  const query = useQuery({
    queryKey: ["ops-system-active-tasks"],
    queryFn: () => opsApi.activeTasks({ limit: 50 }),
    refetchInterval: 10_000,
  });

  const data = query.data?.data;
  const items = data?.items ?? [];
  const counts = data?.counts ?? {};
  const summary = [
    counts.active ? `${counts.active} 执行中` : "",
    counts.pending ? `${counts.pending} 排队` : "",
    counts.retry ? `${counts.retry} 重试` : "",
    counts.scheduled ? `${counts.scheduled} 已排期` : "",
  ].filter(Boolean);

  return (
    <CardState
      loading={query.isLoading}
      error={query.error}
      onRetry={() => query.refetch()}
      title="无法读取活动任务"
    >
      <div className="stack">
        <div className="toolbar">
          <Button variant="secondary" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
            刷新
          </Button>
          <span className="toolbar-spacer" />
          <span className="ops-count" aria-live="polite">
            <SlotText value={items.length ? `共 ${summary.join("，")}` : "当前没有排队或执行中的任务"} align="end" />
          </span>
        </div>

        {data && !data.available ? (
          <Alert tone="warning" title="任务队列不可用">
            {data.reason ?? "没有连接到 Asynq 队列。"}
          </Alert>
        ) : null}

        {data?.truncated ? (
          <Alert tone="info" title="列表已截断">
            每个状态最多显示 50 条，完整数量见上方统计。
          </Alert>
        ) : null}

        <DataTable
          rows={items as unknown as Record<string, unknown>[]}
          columns={ACTIVE_COLUMNS as unknown as DataColumn<Record<string, unknown>>[]}
          rowKey={(row) => `${(row as unknown as ActiveTask).queue}-${(row as unknown as ActiveTask).id}`}
          caption="活动任务"
          emptyTitle="没有活动中的任务"
          emptyDescription="队列空闲时这里为空；worker 启动后定时任务会按排期出现。"
        />
      </div>
    </CardState>
  );
}

/* ----------------------------------------------------------------- history */

function TaskHistoryPanel() {
  const { has } = useAuth();
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const canManage = has("ops.tasks.read");

  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<TaskRun | null>(null);
  const pageSize = 20;

  const query = useQuery({
    queryKey: ["ops-system-task-runs", { status, type, page }],
    queryFn: () =>
      opsApi.taskRuns({
        status,
        type,
        page,
        page_size: pageSize,
      }),
  });

  const payload = query.data?.data;
  const rows = payload?.page.items ?? [];
  const total = payload?.page.total ?? 0;
  const typeOptions = useMemo(
    () => [{ value: "", label: "全部类型" }, ...(payload?.types ?? []).map((t) => ({ value: t, label: t }))],
    [payload?.types],
  );

  const columns: DataColumn<TaskRun>[] = [
    { key: "type", label: "任务", render: (_v, row) => <span className="mono">{row.type}</span> },
    {
      key: "status",
      label: "状态",
      width: 100,
      render: (_v, row) => {
        const meta = TASK_STATE_META[row.status] ?? TASK_STATE_META.pending;
        return <Badge tone={meta.tone} dot>{meta.label}</Badge>;
      },
    },
    { key: "attempt", label: "尝试", width: 80, numeric: true, render: (_v, row) => <span className="num">{row.attempt + 1}</span> },
    {
      key: "duration_ms",
      label: "耗时",
      width: 120,
      render: (_v, row) => <span className="num">{row.status === "running" ? "进行中" : formatDuration(row.duration_ms)}</span>,
    },
    { key: "host", label: "执行主机", width: 160, render: (_v, row) => <span className="mono muted">{row.host || "未知主机"}</span> },
    { key: "started_at", label: "开始时间", width: 190, render: (_v, row) => <span className="num muted">{formatTime(row.started_at)}</span> },
    {
      key: "error",
      label: "错误",
      render: (_v, row) =>
        row.error ? (
          <button
            type="button"
            className="log-message"
            onClick={() => setSelected(row)}
            style={{ color: "var(--danger)" }}
          >
            <span className="log-message-text">{row.error}</span>
          </button>
        ) : (
          <span className="muted">无</span>
        ),
    },
  ];

  const resetPage = (fn: () => void) => {
    fn();
    setPage(1);
  };

  return (
    <div className="stack">
      <div className="toolbar">
        <Select label="任务类型" hideLabel options={typeOptions} value={type} onValueChange={(v) => resetPage(() => setType(v))} placeholder="全部类型" />
        <Select label="执行状态" hideLabel options={STATUS_OPTIONS} value={status} onValueChange={(v) => resetPage(() => setStatus(v))} placeholder="全部状态" />
        <span className="toolbar-spacer" />
        {canManage ? (
          <ConfirmMorph
            label="清理历史"
            prompt={`删除符合当前筛选的 ${total} 条已完成记录？`}
            confirmLabel="清理"
            pendingLabel="清理中"
            doneLabel="已清理"
            tone="danger"
            onConfirm={async () => {
              const res = await opsApi.cleanupTaskRuns({ status, type });
              toast.success(
                res.message || "任务历史已清理",
                `删除 ${res.data.deleted} 条记录，执行中的任务不受影响。`,
              );
              setPage(1);
              await queryClient.invalidateQueries({ queryKey: ["ops-system-task-runs"] });
            }}
          />
        ) : null}
      </div>

      <CardState
        loading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        title="无法读取任务历史"
      >
        <DataTable
          rows={rows as unknown as Record<string, unknown>[]}
          columns={columns as unknown as DataColumn<Record<string, unknown>>[]}
          rowKey={(row) => String((row as unknown as TaskRun).id)}
          caption="任务执行历史"
          emptyTitle="还没有执行记录"
          emptyDescription="worker 运行第一个任务后，历史会按类型与状态保留在这里。"
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={setPage}
        />
      </CardState>

      <TaskRunDrawer selected={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

/** The row is shown at once; its event log arrives from the Redis ring. */
function TaskRunDrawer({ selected, onClose }: { selected: TaskRun | null; onClose: () => void }) {
  const row = useDrawerItem(selected);

  return (
    <Drawer open={selected !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DrawerContent title="任务执行详情" description={row ? row.type : undefined} side="right">
        {row ? (
          <div className="stack">
            <div className="form-group">
              <div className="form-row">
                <span className="form-row-label">状态</span>
                <span>
                  <Badge tone={TASK_STATE_META[row.status]?.tone ?? "neutral"} dot>
                    {TASK_STATE_META[row.status]?.label ?? row.status}
                  </Badge>
                </span>
              </div>
              <div className="form-row">
                <span className="form-row-label">任务 ID</span>
                <span className="mono">{row.task_id || "未记录"}</span>
              </div>
              <div className="form-row">
                <span className="form-row-label">队列</span>
                <span className="mono muted">{row.queue || "默认"}</span>
              </div>
              <div className="form-row">
                <span className="form-row-label">第几次尝试</span>
                <span className="num">{row.attempt + 1}</span>
              </div>
              <div className="form-row">
                <span className="form-row-label">耗时</span>
                <span className="num">{row.status === "running" ? "进行中" : formatDuration(row.duration_ms)}</span>
              </div>
              <div className="form-row">
                <span className="form-row-label">开始时间</span>
                <span className="num">{formatTime(row.started_at)}</span>
              </div>
              <div className="form-row">
                <span className="form-row-label">结束时间</span>
                <span className="num">{formatTime(row.finished_at)}</span>
              </div>
              <div className="form-row">
                <span className="form-row-label">执行主机</span>
                <span className="mono muted">{row.host || "未知主机"}</span>
              </div>
            </div>

            {row.error ? (
              <div>
                <h3 style={{ marginBottom: "var(--space-2)", fontSize: "var(--text-sm)" }}>错误</h3>
                <JsonViewer data={{ error: row.error }} label="任务错误" defaultExpandDepth={1} />
              </div>
            ) : null}
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}

/* ------------------------------------------------------------------ queues */

function QueuesSnapshotPanel() {
  const query = useQueueStats();
  const data = query.data?.data;

  return (
    <CardState
      loading={query.isLoading}
      error={query.error}
      onRetry={() => query.refetch()}
      title="无法读取队列状态"
    >
      {data && !data.available ? (
        <Alert tone="warning" title="队列不可用">
          {data.reason ?? "未连接 Asynq。"}
        </Alert>
      ) : data ? (
        <div className="stack">
          <div className="form-group">
            {data.queues.length === 0 ? (
              <div className="form-row"><span className="muted">还没有队列。</span></div>
            ) : (
              data.queues.map((q) => (
                <div className="form-row" key={q.queue}>
                  <span>
                    <span className="form-row-label mono">{q.queue}</span>
                    <span className="form-row-help">
                      {/* completed 不展示：Asynq 只在任务配置 Retention 时才保留
                          completed 记录，本项目恒为 0；归档（失败留档）才有信息量。 */}
                      待处理 {q.pending} · 执行中 {q.active} · 重试 {q.retry} · 归档 {q.archived}
                    </span>
                  </span>
                  <span className="row" style={{ justifyContent: "flex-end", gap: "var(--space-3)" }}>
                    <span className="num muted" style={{ fontSize: "var(--text-xs)" }}>今日失败 {q.failed}</span>
                    {q.paused ? <Badge tone="warning">已暂停</Badge> : null}
                    <Badge tone={q.backlog ? "warning" : "neutral"}>{q.backlog ? "积压" : "正常"}</Badge>
                  </span>
                </div>
              ))
            )}
          </div>
          <div className="muted" style={{ fontSize: "var(--text-xs)" }}>
            共 {data.queues.length} 个队列，{data.workers.length} 个 worker 进程，并发占用 {data.total_active} / {data.worker_capacity}。
            快照时间 {formatQueueTime(data.collected_at)}，每 {QUEUE_REFRESH_MS / 1000} 秒刷新。
          </div>
        </div>
      ) : null}
    </CardState>
  );
}

/* --------------------------------------------------------------- schedules */

const SCHEDULE_COLUMNS: DataColumn<QueueSchedule>[] = [
  { key: "task", label: "任务", render: (_v, row) => <span className="mono">{row.task}</span> },
  { key: "spec", label: "周期", width: 160, render: (_v, row) => <span className="mono muted">{row.spec || "无"}</span> },
  { key: "prev", label: "上次运行", width: 190, render: (_v, row) => <span className="num muted">{formatQueueTime(row.prev)}</span> },
  { key: "next", label: "下次运行", width: 190, render: (_v, row) => <span className="num">{formatQueueTime(row.next)}</span> },
];

function SchedulesPanel() {
  const query = useQueueStats();
  const data = query.data?.data;
  const schedules = data?.schedules ?? [];
  const workersDown = Boolean(data?.available) && (data?.workers?.length ?? 0) === 0;

  return (
    <CardState
      loading={query.isLoading}
      error={query.error}
      onRetry={() => query.refetch()}
      title="无法读取调度器"
    >
      <DataTable
        rows={schedules as unknown as Record<string, unknown>[]}
        columns={SCHEDULE_COLUMNS as unknown as DataColumn<Record<string, unknown>>[]}
        rowKey={(row) => (row as unknown as QueueSchedule).id || (row as unknown as QueueSchedule).task}
        caption="周期任务调度"
        emptyTitle={workersDown ? "worker 未运行，暂无调度" : "没有调度条目"}
        emptyDescription={
          workersDown
            ? "调度条目由 worker 进程写入 Redis。worker 不在时这里必定为空，不代表没有配置周期性任务。"
            : "worker 在运行但没有注册周期性任务。"
        }
      />
    </CardState>
  );
}
