import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCached } from "@/lib/api/server";
import { siteUrl } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";
import listStyles from "@/components/site/rank-list.module.css";

export const revalidate = 120;

type Params = { params: Promise<{ id: string }> };

interface ListDetail {
  list: {
    id: number;
    creator_id: number;
    title: string;
    description: string;
    likes_count: number;
    items_count: number;
  };
  items: {
    target_type: string;
    target_id: number;
    recommend_comment: string;
    sort_order: number;
  }[];
}

async function fetchList(id: string) {
  return getCached<ListDetail>(`/user/lists/${encodeURIComponent(id)}`, {
    revalidate: 120,
    tags: ["lists", `list:${id}`],
  }).catch(() => null);
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const data = await fetchList(id);
  if (!data) return { title: "书单不存在", robots: { index: false } };
  return {
    title: data.list.title,
    description: data.list.description || "读者整理的书单。",
    alternates: { canonical: `${siteUrl()}/lists/${id}` },
  };
}

export default async function ListDetailPage({ params }: Params) {
  const { id } = await params;
  const data = await fetchList(id);
  if (!data) notFound();

  return (
    <>
      <nav className={styles.muted} aria-label="面包屑">
        <Link href="/lists" className={listStyles.chipLink}>
          书单
        </Link>
      </nav>

      <div className={`${styles.pageHead} ${styles.spaced}`}>
        <div className={styles.stack}>
          <h1 className={styles.pageTitle}>{data.list.title}</h1>
          <p className={styles.secondary}>{data.list.description || "暂无说明"}</p>
        </div>
        <p className={styles.muted}>
          {data.list.items_count} 部作品 · {data.list.likes_count} 人喜欢
        </p>
      </div>

      {(data.items ?? []).length === 0 ? (
        <p className={`${styles.muted} ${styles.spaced}`}>这个书单还是空的。</p>
      ) : (
        <ol className={`${styles.rows} ${styles.spaced}`}>
          {(data.items ?? []).map((item) =>
            item.target_type === "novel" ? (
              <li key={`${item.target_type}-${item.target_id}`}>
                <Link href={`/books/${item.target_id}`} className={listStyles.row}>
                  <span className={listStyles.main}>
                    <span className={listStyles.title}>作品 #{item.target_id}</span>
                    {item.recommend_comment ? (
                      <span className={listStyles.name}>{item.recommend_comment}</span>
                    ) : null}
                  </span>
                </Link>
              </li>
            ) : null,
          )}
        </ol>
      )}
    </>
  );
}
