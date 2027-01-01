import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { getCached } from "@/lib/api/server";
import { siteUrl, timeText } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";
import listStyles from "@/components/site/rank-list.module.css";

export const revalidate = 120;

interface ListsPayload {
  items: {
    id: number;
    creator_id: number;
    content_type: string;
    title: string;
    description: string;
    cover_url: string;
    is_public: boolean;
    likes_count: number;
    items_count: number;
    created_at: string;
  }[];
  total: number;
  page: number;
  page_size: number;
}

export const metadata: Metadata = {
  title: "书单",
  description: "读者整理的书单，按主题与口味挑选作品。",
  alternates: { canonical: `${siteUrl()}/lists` },
};

export default async function ListsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; sort?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const qs = new URLSearchParams({ page: String(page), page_size: "24" });
  if (sp.type) qs.set("type", sp.type);
  if (sp.sort) qs.set("sort", sp.sort);

  const data = await getCached<ListsPayload>(`/user/lists?${qs}`, {
    revalidate: 120,
    tags: ["lists"],
  }).catch(() => null);

  const lists = data?.items ?? [];
  if (!data || lists.length === 0) {
    return (
      <>
        <div className={styles.pageHead}>
          <h1 className={styles.pageTitle}>书单</h1>
        </div>
        <div className={styles.spaced}>
          <EmptyState
            title="还没有公开书单"
            description="读者可以把喜欢的小说整理成书单公开分享。"
            action={<Link href="/books">去书库看看</Link>}
          />
        </div>
      </>
    );
  }

  return (
    <>
      <div className={styles.pageHead}>
        <div className={styles.stack}>
          <h1 className={styles.pageTitle}>书单</h1>
          <p className={styles.secondary}>共 {data.total} 个公开书单</p>
        </div>
      </div>

      <div className={`${styles.gridWide} ${styles.grid} ${styles.spaced}`}>
        {lists.map((list) => (
          <Link key={list.id} href={`/lists/${list.id}`} className={styles.panel}>
            <h2 className={listStyles.title}>{list.title}</h2>
            <p className={styles.secondary}>{list.description || "暂无说明"}</p>
            <p className={`${styles.muted} ${styles.spacedSm}`}>
              {list.items_count} 部作品 · {list.likes_count} 人喜欢 · {timeText(list.created_at)}
            </p>
          </Link>
        ))}
      </div>

      {data.total > data.page_size ? (
        <nav className={`${styles.pagination} ${styles.spaced}`} aria-label="分页">
          {page > 1 ? (
            <Link href={`/lists?page=${page - 1}`} className={listStyles.chipLink}>
              上一页
            </Link>
          ) : null}
          <span className={styles.muted}>
            {page} / {Math.ceil(data.total / data.page_size)}
          </span>
          {page * data.page_size < data.total ? (
            <Link href={`/lists?page=${page + 1}`} className={listStyles.chipLink}>
              下一页
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
