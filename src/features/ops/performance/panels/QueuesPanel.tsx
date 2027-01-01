"use client";

import { useState } from "react";

import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { BarChart } from "@/components/uiora/bar-chart/bar-chart";
import { MetricCard } from "@/components/uiora/metric-card/metric-card";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { useAuth } from "@/lib/auth/AuthProvider";
import type { QueueInfo, QueueSchedule, QueueWorker } from "@/lib/api/types";

import { PanelState } from "../PanelState";
import { formatMB, formatNumber } from "../shared";
import {
  QUEUE_HEALTH_META,
  QUEUE_REFRESH_MS,
  formatQueueLatency,
  formatQueueTime,
  formatWorkerLoad,
  useQueueStats,
} from "../../useQueueStats";
import { QueueTasksDrawer } from "./QueueTasksDrawer";

export function QueuesPanel() {
  const { has } = useAuth();
  const canRead = has("ops.tasks.read");
  const canManage = has("ops.tasks.manage");
  const query = useQueueStats({ enabled: canRead });
  const [selectedQueue, setSelectedQueue] = useState<string | null>(null);

  if (!canRead) {
    return (
      <Alert tone="warning" title="没有查看队列的权限">
        队列明细包含后台任务与进程信息，需要 ops.tasks.read 权限。请联系管理员授权后再试。
      </Alert>
    );
  }

  const data = query.data?.data;
  const queues = data?.queues ?? [];
  const workers = data?.workers ?? [];
  const schedules = data?.schedules ?? [];
  const healthMeta = data?.health ? QUEUE_HEALTH_META[data.health.status] : null;
  const healthReason = data?.health?.reason;
  const capacity = Number(data?.worker_capacity ?? 0);
  const activeTasks = Number(data?.total_active ?? 0);
  const workersDown = Boolean(data?.available) && workers.length === 0;
  const utilization = capacity > 0 ? Math.round((activeTasks / capacity) * 100) : null;

  const chartData = queues.map((q) => ({
    key: q.queue,
    label: q.queue,
    axisLabel: q.queue,
    value: q.pending + q.retry,
  }));

  const queueColumns: DataColumn<QueueInfo>[] = [
    {
      key: "queue",
      label: "队列",
      render: (_v, row) => (
        <span className="row" style={{ gap: "var(--space-2)" }}>
          {/* 队列名即下钻入口：打开抽屉看该队列的任务并处置。 */}
          <button
            type="button"
            className="mono"
            style={{ background: "none", border: 0, padding: 0, cursor: "pointer", color: "inherit" }}
            onClick={() => setSelectedQueue(row.queue)}
            aria-label={`查看队列 ${row.queue} 的任务`}
          >
            {row.queue}
          </button>
          {row.paused ? (
            <Badge tone="warning" size="sm">
              已暂停
            </Badge>
          ) : null}
        </span>
      ),
    },
    {
      key: "pending",
      label: "待处理",
      numeric: true,
      render: (_v, row) => (
        <span className="row" style={{ justifyContent: "flex-end", gap: "var(--space-2)" }}>
          <span className="num">{formatNumber(row.pending)}</span>
          {row.backlog ? (
            <Badge tone="danger" size="sm">
              积压
            </Badge>
          ) : null}
        </span>
      ),
    },
    { key: "active", label: "运行中", numeric: true, render: (_v, row) => <span className="num">{formatNumber(row.active)}</span> },
    { key: "scheduled", label: "定时", numeric: true, render: (_v, row) => <span className="num">{formatNumber(row.scheduled)}</span> },
    { key: "retry", label: "重试", numeric: true, render: (_v, row) => <span className="num">{formatNumber(row.retry)}</span> },
    {
      key: "failed",
      label: "今日失败",
      numeric: true,
      render: (_v, row) =>
        row.failed > 0 ? (
          <span className="num" style={{ color: "var(--danger)" }}>
            {formatNumber(row.failed)}
          </span>
        ) : (
          <span className="num muted">0</span>
        ),
    },
    {
      // 归档是重试耗尽后留下的失败任务。它堆积说明有任务在持续失败，
      // 只清理不观察等于把问题抹掉，所以必须可见。
      key: "archived",
      label: "归档",
      numeric: true,
      render: (_v, row) =>
        row.archived > 0 ? (
          <span className="num" style={{ color: "var(--danger)" }}>
            {formatNumber(row.archived)}
          </span>
        ) : (
          <span className="num muted">0</span>
        ),
    },
    {
      key: "latency_ms",
      label: "延迟",
      numeric: true,
      render: (_v, row) => <span className="num">{formatQueueLatency(row.latency_ms)}</span>,
    },
    {
      // Redis 里的任务与载荷都算在这里；归档任务长期不清时会先在这列显形。
      key: "memory_mb",
      label: "内存",
      numeric: true,
      render: (_v, row) => <span className="num muted">{formatMB(row.memory_mb)}</span>,
    },
  ];

  const workerColumns: DataColumn<QueueWorker>[] = [
    { key: "host", label: "主机", render: (_v, row) => <span className="mono">{row.host || "未知主机"}</span> },
    { key: "pid", label: "PID", numeric: true, render: (_v, row) => <span className="num">{row.pid}</span> },
    {
      key: "active_tasks",
      label: "槽位占用",
      numeric: true,
      render: (_v, row) => <span className="num">{formatWorkerLoad(row.active_tasks, row.concurrency)}</span>,
    },
    {
      key: "queues",
      label: "订阅队列",
      render: (_v, row) => <span className="mono muted">{row.queues.join(", ") || "未订阅"}</span>,
    },
  ];

  const scheduleColumns: DataColumn<QueueSchedule>[] = [
    { key: "task", label: "任务", render: (_v, row) => <span className="mono">{row.task}</span> },
    { key: "spec", label: "周期", render: (_v, row) => <span className="mono muted">{row.spec || "无"}</span> },
    { key: "next", label: "下次", render: (_v, row) => <span className="num">{formatQueueTime(row.next)}</span> },
  ];

  return (
    <PanelState loading={query.isLoading} error={query.error} onRetry={() => query.refetch()}>
      {data && !data.available ? (
        <Alert tone="danger" title="队列不可用">
          {data.reason ?? "未连接 Asynq。"}
        </Alert>
      ) : data ? (
        <div className="ops-panel">
          {/* 一条横幅只说一件事：worker 不在时，诊断横幅与下面那条危险提示会重复，只留更具体的那条。 */}
          {workersDown ? (
            <Alert tone="danger" title="没有运行中的 worker">
              周期性任务不会执行，任务只会在队列里堆积。启动 oranovel worker 后本面板会自动恢复。
            </Alert>
          ) : healthMeta && healthMeta.alert !== "success" ? (
            <Alert tone={healthMeta.alert} title={`队列${healthMeta.label}`}>
              {healthReason || "队列链路存在异常，请检查 worker 进程与 Redis。"}
            </Alert>
          ) : null}

          <div className="stat-row">
            <MetricCard
              label="待处理"
              value={Number(data.total_pending)}
              context={`含重试任务，超过 ${formatNumber(data.backlog_threshold)} 即标为积压`}
            />
            <MetricCard label="今日失败" value={Number(data.total_failed)} context="所有队列当日失败合计，每日重置" />
            <MetricCard
              label="并发占用"
              value={activeTasks}
              context={
                capacity > 0
                  ? `共 ${formatNumber(capacity)} 个槽位${utilization === null ? "" : `，占用 ${utilization}%`}`
                  : "没有可用的 worker 槽位"
              }
            />
            <MetricCard label="Worker" value={workers.length} context={`订阅 ${queues.length} 个队列`} />
            <MetricCard label="调度条目" value={schedules.length} context="周期性任务" />
          </div>

          {chartData.length ? (
            <div className="ops-chart-card">
              <h3>各队列积压</h3>
              <p>
                待处理加重试的任务数，按积压从高到低排列。超过 {formatNumber(data.backlog_threshold)} 即标为积压。
              </p>
              <BarChart
                data={chartData}
                label="队列积压"
                period="当前快照"
                unit="个"
                averageLabel="平均积压"
                valueLabel="积压"
                categoryLabel="队列"
                height={180}
              />
            </div>
          ) : null}

          <DataTable
            rows={queues as unknown as Record<string, unknown>[]}
            columns={queueColumns as unknown as DataColumn<Record<string, unknown>>[]}
            rowKey={(row) => (row as unknown as QueueInfo).queue}
            defaultSort={{ key: "pending", direction: "desc" }}
            caption="队列状态"
            emptyTitle="还没有队列"
            emptyDescription="投递第一个任务后，这里会显示各队列的状态。"
          />

          <DataTable
            rows={workers as unknown as Record<string, unknown>[]}
            columns={workerColumns as unknown as DataColumn<Record<string, unknown>>[]}
            rowKey={(row) =>
              (row as unknown as QueueWorker).id || `${(row as unknown as QueueWorker).host}-${(row as unknown as QueueWorker).pid}`
            }
            caption="Worker 进程"
            emptyTitle="没有运行中的 worker"
            emptyDescription="后台定时任务全部由 worker 进程执行。启动 oranovel worker 后，这里会列出进程与订阅队列。"
          />

          <DataTable
            rows={schedules as unknown as Record<string, unknown>[]}
            columns={scheduleColumns as unknown as DataColumn<Record<string, unknown>>[]}
            rowKey={(row) => (row as unknown as QueueSchedule).id || (row as unknown as QueueSchedule).task}
            caption="调度器"
            emptyTitle={workersDown ? "worker 未运行，暂无调度" : "调度器没有条目"}
            emptyDescription={
              workersDown
                ? "调度条目由 worker 进程启动时注册并写入 Redis。worker 不在时这里必定为空，不代表没有配置周期性任务。"
                : "worker 在运行但没有注册任何周期性任务，检查作业调度表是否为空。"
            }
          />

          <p className="muted" style={{ fontSize: "var(--text-xs)" }}>
            快照时间 {formatQueueTime(data.collected_at)}，每 {QUEUE_REFRESH_MS / 1000} 秒刷新。点击队列名查看该队列的任务。
          </p>

          <QueueTasksDrawer
            queue={queues.find((q) => q.queue === selectedQueue) ?? null}
            onClose={() => setSelectedQueue(null)}
            canManage={canManage}
          />
        </div>
      ) : null}
    </PanelState>
  );
}
