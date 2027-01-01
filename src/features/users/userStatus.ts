import type { BadgeTone } from "@/components/uiora/badge/badge";

/** 账号状态的展示口径。deleted 由软删除产生，只能展示、不能手动设置。 */
export const STATUS_META: Record<string, { label: string; tone: BadgeTone }> = {
  active: { label: "正常", tone: "success" },
  banned: { label: "已封禁", tone: "danger" },
  suspended: { label: "已停用", tone: "warning" },
  pending: { label: "待验证", tone: "warning" },
  deleted: { label: "已注销", tone: "neutral" },
};

/** 后台可以手动切换的状态，与 API 的 user.AllowedStatus 保持一致。 */
export const EDITABLE_STATUS = [
  { value: "active", label: "正常" },
  { value: "banned", label: "封禁" },
  { value: "suspended", label: "停用" },
  { value: "pending", label: "待验证" },
];

/** 列表筛选用的状态选项（含「全部」）。 */
export const STATUS_FILTER = [{ value: "", label: "全部状态" }, ...EDITABLE_STATUS.map((s) => ({
  value: s.value,
  label: STATUS_META[s.value]?.label ?? s.label,
}))];

export function statusMeta(status: unknown): { label: string; tone: BadgeTone } {
  const key = String(status ?? "");
  return STATUS_META[key] ?? { label: key || "—", tone: "neutral" };
}

export function text(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

export function timeOf(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("zh-CN", { hour12: false });
}

/** 书币与分是 1:1，后端统一给最小单位整数。 */
export function coin(minor: unknown): string {
  if (typeof minor !== "number" || !Number.isFinite(minor)) return "—";
  return `${(minor / 100).toFixed(2)} 书币`;
}

/** 把「12.34」这样的书币输入换算成最小单位；非法输入返回 null。 */
export function coinsToMinor(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, frac = ""] = trimmed.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}
