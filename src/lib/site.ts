// 站点外观常量与展示格式化。
//
// 这些函数只做「把后端的值翻译成一句人话」，不含任何业务判断：
// 状态码、评分口径都由 API 决定，前端只负责显示。

export const site = {
  name: "OraBit",
  description: "连载阅读、创作与运营一体的网文平台。",
} as const;

/**
 * 站点地址（canonical、OpenGraph、JSON-LD 都用它）。
 *
 * 必须用 SITE_URL 而不是 NEXT_PUBLIC_SITE_URL：后者只在浏览器端可用，
 * 而 sitemap/robots/JSON-LD 全在服务端生成。
 */
export function siteUrl(): string {
  return (
    process.env.SITE_URL ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

/** 公开媒体的绝对地址：封面存的是相对路径（/uploads/...）时补上 API 域。 */
export function mediaUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//.test(path)) return path;
  const api = process.env.NEXT_PUBLIC_MEDIA_BASE ?? "http://localhost:8080";
  return `${api.replace(/\/$/, "")}${path.startsWith("/") ? "" : "/"}${path}`;
}

/** 字数、章节数的展示文本。 */
export function wordsText(n: number): string {
  if (!n || n <= 0) return "";
  if (n < 10_000) return `${n}字`;
  if (n < 100_000_000) return `${Math.floor(n / 10_000)}万字`;
  return `${Math.floor(n / 100_000_000)}亿字`;
}

export function chaptersText(n: number): string {
  return n > 0 ? `${n}章` : "";
}

export function statusLabel(status: string): string {
  switch (status) {
    case "serializing":
      return "连载中";
    case "completed":
      return "已完结";
    case "paused":
      return "暂停更新";
    default:
      return status;
  }
}

/** 状态对应的 uiora Badge tone：连载是信息态，完结是完成态。 */
export function statusTone(status: string): "neutral" | "info" | "success" | "warning" {
  switch (status) {
    case "serializing":
      return "info";
    case "completed":
      return "success";
    case "paused":
      return "warning";
    default:
      return "neutral";
  }
}

export function ratingText(rating: string, count: number): string {
  const r = (rating ?? "").trim();
  if (!r || r === "0" || r === "0.00") return "";
  return count > 0 ? `${r} 分 · ${count}人评` : `${r} 分`;
}

/** 章节访问权限的展示标签与 Badge tone。 */
export function accessLabel(state: string): string {
  switch (state) {
    case "vip":
      return "VIP";
    case "paid":
      return "付费";
    case "owned":
      return "已购";
    default:
      return "";
  }
}

export function accessTone(state: string): "neutral" | "info" | "success" | "warning" {
  switch (state) {
    case "owned":
      return "success";
    case "paid":
      return "warning";
    case "vip":
      return "info";
    default:
      return "neutral";
  }
}

/** 金额（书币）格式化：千分位，不换算小数。 */
export function coinsText(n: number): string {
  return `${Math.trunc(n).toLocaleString("zh-CN")} 书币`;
}

/** 时间：今天显示时分，本年内显示月日，更早显示年月日。 */
export function timeText(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  if (sameDay) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日`;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
