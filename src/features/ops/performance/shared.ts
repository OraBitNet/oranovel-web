import type { BadgeProps } from "@/components/uiora/badge/badge";

export const RANGE_OPTIONS = [
  { value: "5m", label: "5 分钟" },
  { value: "15m", label: "15 分钟" },
  { value: "1h", label: "1 小时" },
  { value: "6h", label: "6 小时" },
  { value: "24h", label: "24 小时" },
];

export const RANGE_MINUTES: Record<string, number> = {
  "5m": 5,
  "15m": 15,
  "1h": 60,
  "6h": 360,
  "24h": 1440,
};

/** Which history fields a metric group plots. */
export type MetricGroup = "throughput" | "latency" | "resources" | "queue";

export const METRIC_GROUPS: { value: MetricGroup; label: string }[] = [
  { value: "throughput", label: "吞吐" },
  { value: "latency", label: "延迟" },
  { value: "resources", label: "资源" },
  { value: "queue", label: "队列" },
];

export function formatClock(ts: number): string {
  const date = new Date(ts * 1000);
  return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

export function formatUptime(sec: number): string {
  if (!sec || sec < 0) return "刚刚启动";
  const days = Math.floor(sec / 86_400);
  const hours = Math.floor((sec % 86_400) / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  if (days > 0) return `${days} 天 ${hours} 小时`;
  if (hours > 0) return `${hours} 小时 ${minutes} 分`;
  return `${minutes} 分`;
}

export function formatMB(value: number | undefined): string {
  const mb = Number(value ?? 0);
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`;
}

export function formatNumber(value: number | undefined): string {
  return Number(value ?? 0).toLocaleString("zh-CN");
}

/** HTTP method tag colours: read, write, and destructive each read at a glance. */
export const METHOD_COLOR: Record<string, BadgeProps["color"]> = {
  GET: "sky",
  HEAD: "sky",
  OPTIONS: "sky",
  POST: "teal",
  PUT: "amber",
  PATCH: "amber",
  DELETE: "rose",
};
