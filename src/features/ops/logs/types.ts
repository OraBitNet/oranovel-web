export const LOG_CATEGORIES = [
  { value: "operation", label: "操作" },
  { value: "security", label: "安全" },
  { value: "system", label: "系统" },
  { value: "task", label: "任务" },
  { value: "financial", label: "资金" },
] as const;

export type LogCategory = (typeof LOG_CATEGORIES)[number]["value"];

export const CATEGORY_OPTIONS = [
  { value: "", label: "全部分类" },
  ...LOG_CATEGORIES.map((c) => ({ value: c.value, label: c.label })),
];

export const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  LOG_CATEGORIES.map((c) => [c.value, c.label]),
);

/** Categorical colours for the category tag (not a status, so not a tone). */
export const CATEGORY_COLOR: Record<string, "teal" | "sky" | "orchid" | "violet" | "rose" | "amber"> = {
  operation: "sky",
  security: "rose",
  system: "teal",
  task: "amber",
  financial: "violet",
};

export const LEVEL_OPTIONS = [
  { value: "", label: "全部级别" },
  { value: "debug", label: "调试" },
  { value: "info", label: "信息" },
  { value: "warn", label: "警告" },
  { value: "error", label: "错误" },
];

export const LEVEL_META: Record<string, { label: string; tone: "neutral" | "info" | "warning" | "danger" }> = {
  debug: { label: "调试", tone: "neutral" },
  info: { label: "信息", tone: "info" },
  warn: { label: "警告", tone: "warning" },
  warning: { label: "警告", tone: "warning" },
  error: { label: "错误", tone: "danger" },
};

/** Categories the cleanup endpoint accepts; funds audit and runtime logs are never purged. */
export const CLEANUP_CATEGORIES = [
  { value: "operation", label: "操作日志" },
  { value: "security", label: "安全事件" },
];

export function formatLogTime(value: string | undefined): string {
  if (!value) return "无时间";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", { hour12: false });
}

/** `YYYY-MM-DDTHH:mm`, the format the Go filter accepts for `from`/`to`. */
export function toFilterTime(date: Date, time: string): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${time}`;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function daysAgo(days: number): Date {
  const d = startOfDay(new Date());
  d.setDate(d.getDate() - days);
  return d;
}
