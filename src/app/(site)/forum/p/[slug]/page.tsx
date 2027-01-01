import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/uiora/badge/badge";
import { getCached, getUser } from "@/lib/api/server";
import { NewTopicForm } from "@/components/site/new-topic-form";
import { siteUrl, timeText } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";
import listStyles from "@/components/site/rank-list.module.css";

export const revalidate = 60;

type Params = { params: Promise<{ slug: string }> };

interface Topic {
  id: number;
  title: string;
  excerpt: string;
  is_pinned: boolean;
  is_essence: boolean;
  reply_count: number;
  score: number;
  last_reply_at?: string;
  created_at: string;
}

interface PlatePayload {
  plate: { id: number; name: string; slug: string; description: string };
  page: { items: Topic[]; total: number; page: number; page_size: number };
}

async function fetchPlate(slug: string, page: number) {
  return getCached<PlatePayload>(
    `/user/forum/p/${encodeURIComponent(slug)}?page=${page}`,
    { revalidate: 60, tags: ["forum", `forum:${slug}`] },
  ).catch(() => null);
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const data = await fetchPlate(slug, 1);
  if (!data) return { title: "版块不存在", robots: { index: false } };
  return {
    title: data.plate.name,
    description: data.plate.description || `${data.plate.name}版块的主题列表。`,
    alternates: { canonical: `${siteUrl()}/forum/p/${slug}` },
  };
}

export default async function ForumPlatePage({
  params,
  searchParams,
}: {
  params: Params["params"];
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const data = await fetchPlate(slug, page);
  if (!data) notFound();

  // items 在空版块时可能是 null；分页参数在极端情况下也可能缺失。
  const topics = data.page?.items ?? [];
  const pageSize = data.page?.page_size || 20;
  const total = data.page?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  // 发帖需要登录；未登录时不渲染入口，而不是给一个提交必然失败的按钮。
  const viewer = await getUser<{ user: { id: number } }>("/user/me").catch(() => null);

  return (
    <>
      <nav className={styles.muted} aria-label="面包屑">
        <Link href="/forum" className={listStyles.chipLink}>
          书友圈
        </Link>
      </nav>

      <div className={`${styles.pageHead} ${styles.spaced}`}>
        <div className={styles.stack}>
          <h1 className={styles.pageTitle}>{data.plate.name}</h1>
          <p className={styles.secondary}>{data.plate.description || "暂无简介"}</p>
        </div>
        <p className={styles.muted}>共 {total} 个主题</p>
      </div>

      {viewer ? <NewTopicForm plateId={data.plate.id} plateName={data.plate.name} /> : null}

      {topics.length === 0 ? (
        <p className={`${styles.muted} ${styles.spaced}`}>这个版块还没有主题。</p>
      ) : (
        <ol className={`${styles.rows} ${styles.spaced}`}>
          {topics.map((topic) => (
            <li key={topic.id}>
              <Link href={`/forum/t/${topic.id}`} className={listStyles.row}>
                <span className={listStyles.main}>
                  <span className={listStyles.title}>
                    {topic.is_pinned ? <Badge tone="info" size="sm">置顶</Badge> : null}{" "}
                    {topic.is_essence ? <Badge tone="warning" size="sm">精华</Badge> : null}{" "}
                    {topic.title}
                  </span>
                  {topic.excerpt ? <span className={listStyles.name}>{topic.excerpt}</span> : null}
                </span>
                <span className={listStyles.score}>
                  {topic.reply_count} 回复 · {timeText(topic.last_reply_at ?? topic.created_at)}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}

      {totalPages > 1 ? (
        <nav className={`${styles.pagination} ${styles.spaced}`} aria-label="分页">
          {page > 1 ? (
            <Link href={`/forum/p/${slug}?page=${page - 1}`} className={listStyles.chipLink}>
              上一页
            </Link>
          ) : null}
          <span className={styles.muted}>
            {page} / {totalPages}
          </span>
          {page < totalPages ? (
            <Link href={`/forum/p/${slug}?page=${page + 1}`} className={listStyles.chipLink}>
              下一页
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
