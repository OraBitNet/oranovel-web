import type { ComponentStatus } from "@/lib/api/types";

/** Status pill metadata shared by the component and module cards. */
export const STATUS_META: Record<ComponentStatus, { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  healthy: { label: "正常", tone: "success" },
  degraded: { label: "降级", tone: "warning" },
  unhealthy: { label: "异常", tone: "danger" },
  disabled: { label: "已停用", tone: "neutral" },
  unknown: { label: "未知", tone: "neutral" },
};

export const TASK_STATE_META: Record<string, { label: string; tone: "success" | "warning" | "danger" | "neutral" | "info" }> = {
  active: { label: "执行中", tone: "info" },
  pending: { label: "排队中", tone: "neutral" },
  scheduled: { label: "已排期", tone: "neutral" },
  retry: { label: "重试中", tone: "warning" },
  running: { label: "执行中", tone: "info" },
  success: { label: "成功", tone: "success" },
  failure: { label: "失败", tone: "danger" },
};

export function formatTime(value: string | null | undefined): string {
  if (!value) return "无记录";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", { hour12: false });
}

export function formatUptime(seconds: number | undefined): string {
  const value = Math.floor(Number(seconds ?? 0));
  if (!value || value < 0) return "刚刚启动";
  const days = Math.floor(value / 86_400);
  const hours = Math.floor((value % 86_400) / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  if (days > 0) return `${days} 天 ${hours} 小时`;
  if (hours > 0) return `${hours} 小时 ${minutes} 分`;
  return `${minutes} 分`;
}

/** Milliseconds into a short human duration for task runs. */
export function formatDuration(ms: number | undefined): string {
  const value = Number(ms ?? 0);
  if (!value) return "不到 1 毫秒";
  if (value < 1000) return `${value} 毫秒`;
  if (value < 60_000) return `${(value / 1000).toFixed(1)} 秒`;
  const minutes = Math.floor(value / 60_000);
  const seconds = Math.round((value % 60_000) / 1000);
  return `${minutes} 分 ${seconds} 秒`;
}
