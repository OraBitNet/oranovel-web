import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/uiora/badge/badge";
import { getCached } from "@/lib/api/server";
import { siteUrl } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";
import listStyles from "@/components/site/rank-list.module.css";

export const revalidate = 60;

type SearchParams = Promise<{ board?: string; period?: string }>;

const boards = [
  { value: "bestseller", label: "畅销", hint: "仅统计真金充值币消费，赠币不计入" },
  { value: "readthrough", label: "追读", hint: "周期内最新章的独立追读人数" },
  { value: "rising", label: "新书", hint: "上架 30 天内的新作，按书架增长加速度排序" },
  { value: "rating", label: "口碑", hint: "按全订加权贝叶斯评分排序" },
  { value: "creator", label: "创作", hint: "按周期内过审更新字数与稿费热度排序" },
  { value: "fan", label: "粉丝", hint: "按周期内真金与赠币消费贡献排序" },
];

const periods = [
  { value: "", label: "全部" },
  { value: "daily", label: "日榜" },
  { value: "weekly", label: "周榜" },
  { value: "monthly", label: "月榜" },
];

interface LeaderboardPayload {
  board: string;
  media: string;
  period: string;
  items: {
    rank: number;
    member_id: number;
    name: string;
    title: string;
    cover_url?: string;
    href: string;
    score: number;
    score_text: string;
    is_me?: boolean;
  }[];
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const sp = await searchParams;
  const board = boards.find((b) => b.value === sp.board) ?? boards[0];
  return {
    title: `${board.label}榜`,
    description: `${board.label}榜：${board.hint}。`,
    alternates: { canonical: `${siteUrl()}/leaderboards` },
  };
}

export default async function LeaderboardsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const board = boards.find((b) => b.value === sp.board)?.value ?? "bestseller";
  const period = periods.some((p) => p.value === (sp.period ?? "")) ? (sp.period ?? "") : "";

  // 榜单接口由 public.RegisterLeaderboard 挂在 /api/v1/user 之下。
  const params = new URLSearchParams({ board, limit: "50" });
  if (period) params.set("period", period);
  const payload = await getCached<LeaderboardPayload>(`/user/leaderboards?${params}`, {
    revalidate: 60,
    tags: ["leaderboard"],
  }).catch(() => null);
  // 空榜单时接口给的是 null（Go 的 nil 切片），按空数组处理。
  const items = payload?.items ?? [];
  const hint = boards.find((b) => b.value === board)?.hint ?? "";

  return (
    <>
      <div className={styles.pageHead}>
        <div className={styles.stack}>
          <h1 className={styles.pageTitle}>排行榜</h1>
          <p className={styles.secondary}>{hint}</p>
        </div>
      </div>

      <div className={listStyles.strip}>
        {boards.map((b) => (
          <Link
            key={b.value}
            href={`/leaderboards?board=${b.value}${period ? `&period=${period}` : ""}`}
            className={listStyles.chip}
            data-active={board === b.value ? "" : undefined}
          >
            {b.label}
          </Link>
        ))}
      </div>

      <div className={listStyles.strip}>
        {periods.map((p) => (
          <Link
            key={p.value || "all"}
            href={`/leaderboards?board=${board}${p.value ? `&period=${p.value}` : ""}`}
            className={listStyles.chip}
            data-active={period === p.value ? "" : undefined}
          >
            {p.label}
          </Link>
        ))}
      </div>

      {items.length === 0 ? (
        <p className={`${styles.muted} ${styles.spaced}`}>榜单还没有数据。榜单由后台定时重建。</p>
      ) : (
        <ol className={`${styles.rows} ${styles.spaced}`}>
          {items.map((entry) => (
            <li key={`${entry.member_id}-${entry.rank}`}>
              <Link href={entry.href} className={listStyles.row}>
                <span className={listStyles.rank} data-top={entry.rank <= 3 ? "" : undefined}>
                  {entry.rank}
                </span>
                <span className={listStyles.main}>
                  <span className={listStyles.title}>{entry.title || entry.name}</span>
                  {entry.title && entry.name ? (
                    <span className={listStyles.name}>{entry.name}</span>
                  ) : null}
                </span>
                {entry.is_me ? (
                  <Badge tone="info" size="sm">
                    我
                  </Badge>
                ) : null}
                <span className={listStyles.score}>{entry.score_text}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
