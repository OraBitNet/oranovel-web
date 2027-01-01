/**
 * 「我的」页的展示格式化。
 *
 * 只放这一个页面用得到的换算，通用的（timeText / coinsText / mediaUrl）
 * 仍然走 `@/lib/site`。全部是纯函数，不碰 Date.now()，这样 Server Component
 * 与 client 组件首帧输出一致。
 */

/** 秒 → 「3 小时 20 分钟」。不足一分钟按 0 计。 */
export function durationText(seconds: number): string {
  const total = Math.max(0, Math.trunc(seconds));
  if (total < 60) return "不足 1 分钟";
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours} 小时 ${minutes} 分钟`;
  return `${minutes} 分钟`;
}

/**
 * 把 `[from, to]` 里缺失的日期补成 count 0。
 *
 * uiora 的 ActivityHeatmap 要求「区间内缺失的日期按 0 计」，而后端只返回有阅读
 * 记录的日期。补零必须在服务端做：客户端算日期要读时区，会让 SSR 与首帧不一致。
 *
 * `endDate` 由调用方从服务端传进来（见页面里的 `todayDate`），不用本机的今天：
 * 用户的最后一条阅读记录可能是一个月前，直接用数据库里的最大日期当区间末尾，
 * 热力图的右边缘就停在过去，标题写的「过去 365 天」会变成假话。
 *
 * 全部用 UTC 运算：日期串本身就是 YYYY-MM-DD，不涉及时区，只是字符串累加。
 */
export function fillActivityDays(
  days: { date: string; count: number }[],
  totalDays: number,
  endDate: string,
): { date: string; count: number }[] {
  const byDate = new Map(days.map((d) => [d.date, d.count]));
  const out: { date: string; count: number }[] = [];
  // 以 UTC 解析，避免本地时区把日期串偏移一天。
  const end = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(end)) return days;
  for (let i = totalDays - 1; i >= 0; i--) {
    const key = new Date(end - i * 86_400_000).toISOString().slice(0, 10);
    out.push({ date: key, count: byDate.get(key) ?? 0 });
  }
  return out;
}

/** 万分位进度 → 百分数，夹在 0 到 100。 */
export function progressPercent(bp: number): number {
  if (!Number.isFinite(bp) || bp <= 0) return 0;
  return Math.min(100, Math.round(bp / 100));
}
