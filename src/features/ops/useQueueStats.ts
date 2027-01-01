"use client";

import { useQuery } from "@tanstack/react-query";

import type { AlertTone } from "@/components/uiora/alert/alert";
import type { BadgeTone } from "@/components/uiora/badge/badge";
import { opsApi } from "@/lib/api";
import type { QueueHealthStatus } from "@/lib/api/types";

/**
 * 队列快照的唯一取数入口。
 *
 * 性能页的「队列」明细与系统信息页的队列/调度器两张卡用的是同一份数据，
 * 此前各自声明 queryKey 与轮询间隔，一次切页会打三遍同一个端点，且三处
 * 可能显示不同时刻的快照。集中到这里后，TanStack Query 天然合并并发请求。
 */
export const QUEUE_STATS_KEY = ["ops-queue-stats"] as const;
export const QUEUE_REFRESH_MS = 30_000;

export function useQueueStats({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: QUEUE_STATS_KEY,
    queryFn: () => opsApi.queueStats(),
    refetchInterval: QUEUE_REFRESH_MS,
    // 权限不足的调用方不该先吃一个 403 再显示错误：直接不发请求。
    enabled,
  });
}

/**
 * 单队列历史趋势的取数入口。
 *
 * 后端每分钟落一个点、最多保留 24 小时；抽屉里默认看最近 4 小时（240 点）。
 * 历史粒度是分钟级，5 分钟刷一次足够，不必与实时快照同样频繁。
 */
export const QUEUE_HISTORY_LIMIT = 240;

export function useQueueHistory(
  queue: string | null | undefined,
  { enabled = true }: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: ["ops-queue-history", queue],
    queryFn: () => opsApi.queueHistory(queue as string, QUEUE_HISTORY_LIMIT),
    enabled: enabled && Boolean(queue),
    refetchInterval: 5 * 60_000,
  });
}

/** 后端给出的健康三档如何呈现：文案与语义色都由这里决定，避免各处自写。 */
export const QUEUE_HEALTH_META: Record<
  QueueHealthStatus,
  { label: string; alert: AlertTone; badge: BadgeTone }
> = {
  healthy: { label: "正常", alert: "success", badge: "success" },
  degraded: { label: "降级", alert: "warning", badge: "warning" },
  unhealthy: { label: "异常", alert: "danger", badge: "danger" },
};

/**
 * 时间字段的展示。
 *
 * Go 的 time.Time 零值会序列化成 "0001-01-01T00:00:00Z"，它是个真值字符串，
 * 直接渲染会得到「0001/1/1 08:00:00」。调度器条目在从未运行过时正是零值，
 * 所以这里按年份兜底，而不是按空字符串判断。
 */
export function formatQueueTime(value: string | null | undefined): string {
  if (!value) return "无记录";
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.getFullYear() <= 1) return "无记录";
  return date.toLocaleString("zh-CN", { hour12: false });
}

/**
 * 队列延迟：Asynq 用「最老的待处理任务」计算它，没有待处理任务时恒为 0。
 * 此时显示 0 会让人以为是毫秒级，实际是「没有样本」，所以给出明确说法。
 */
export function formatQueueLatency(ms: number | undefined): string {
  const value = Number(ms ?? 0);
  if (!Number.isFinite(value) || value <= 0) return "无样本";
  return `${value.toFixed(1)} ms`;
}

/** worker 槽位占用：active / concurrency，容量未知时只报告在跑的数量。 */
export function formatWorkerLoad(active: number, concurrency: number): string {
  if (concurrency <= 0) return String(active);
  return `${active} / ${concurrency}`;
}

/**
 * 队列里「尚未结束」的四种状态。
 *
 * 与系统页的任务历史状态不是同一组：这里没有 success/failure（那属于历史），
 * 所以单独定义而不是复用，避免两边为了对齐而互相将就。
 */
export const QUEUE_TASK_STATE_META: Record<string, { label: string; tone: BadgeTone }> = {
  active: { label: "执行中", tone: "info" },
  pending: { label: "排队中", tone: "neutral" },
  retry: { label: "重试中", tone: "warning" },
  scheduled: { label: "已排期", tone: "neutral" },
};
