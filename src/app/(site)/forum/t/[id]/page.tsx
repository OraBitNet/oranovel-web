import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/uiora/badge/badge";
import { AdoptButton, ReplyLikeButton, TopicActions } from "@/components/site/forum-actions";
import { ForumReplyForm } from "@/components/site/forum-reply-form";
import { getCached, getUser } from "@/lib/api/server";
import { siteUrl, timeText } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";
import threadStyles from "@/components/site/forum-thread.module.css";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

interface TopicView {
  topic: {
    id: number;
    title: string;
    content: string;
    user_id: number;
    is_pinned: boolean;
    is_essence: boolean;
    is_locked: boolean;
    view_count: number;
    reply_count: number;
    score: number;
    created_at: string;
  };
  plate: { id: number; name: string; slug: string } | null;
  replies: {
    id: number;
    floor_no: number;
    content: string;
    author_name: string;
    quote_author?: string;
    quote_body?: string;
    like_count: number;
    is_liked?: boolean;
    is_adopted?: boolean;
    is_hot?: boolean;
    created_at: string;
  }[];
  total: number;
  page: number;
  size: number;
  preview?: string;
  decision?: { allowed: boolean; reason?: string };
  can_reply?: boolean;
}

async function fetchTopic(id: string, page = 1) {
  return getCached<TopicView>(`/user/forum/t/${encodeURIComponent(id)}?page=${page}`, {
    // 主题含登录态增强（是否点赞、可否回复），有会话时不能进共享缓存。
    revalidate: 30,
    tags: ["forum", `topic:${id}`],
  }).catch(() => null);
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const data = await fetchTopic(id);
  if (!data) return { title: "主题不存在", robots: { index: false } };
  return {
    title: data.topic.title,
    description: data.topic.content.slice(0, 120),
    alternates: { canonical: `${siteUrl()}/forum/t/${id}` },
  };
}

export default async function ForumTopicPage({
  params,
  searchParams,
}: {
  params: Params["params"];
  searchParams: Promise<{ page?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const data = await fetchTopic(id, page);
  if (!data) notFound();

  const topic = data.topic;
  // TopicDetail 把未解锁的预览放在视图层（preview），已解锁时正文在 topic.content。
  const body = data.preview ?? topic.content;
  const replies = data.replies ?? [];
  const size = data.size || 20;
  const total = data.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / size));
  // 回复框只在有会话时出现；真正的权限（是否锁定、版块门槛）由后端判定。
  const viewer = await getUser<{ user: { id: number } }>("/user/me").catch(() => null);
  const isAuthor = !!viewer && viewer.user.id === topic.user_id;

  return (
    <>
      <nav className={styles.muted} aria-label="面包屑">
        <Link href="/forum" className={threadStyles.crumb}>
          书友圈
        </Link>
        {data.plate ? (
          <>
            <span className={threadStyles.sep}>/</span>
            <Link href={`/forum/p/${data.plate.slug}`} className={threadStyles.crumb}>
              {data.plate.name}
            </Link>
          </>
        ) : null}
      </nav>

      <article className={threadStyles.topic}>
        <header className={threadStyles.head}>
          <h1 className={styles.pageTitle}>{topic.title}</h1>
          <div className={threadStyles.meta}>
            {topic.is_pinned ? <Badge tone="info" size="sm">置顶</Badge> : null}
            {topic.is_essence ? <Badge tone="warning" size="sm">精华</Badge> : null}
            {topic.is_locked ? <Badge tone="neutral" size="sm">已锁定</Badge> : null}
            <span className={styles.muted}>
              {topic.view_count} 次浏览 · {topic.reply_count} 条回复 · {timeText(topic.created_at)}
            </span>
          </div>
        </header>

        <div className={threadStyles.body}>{body}</div>
        {viewer ? (
          <TopicActions
            topicId={topic.id}
            score={topic.score}
            isAuthor={isAuthor}
          />
        ) : null}
        {data.decision && !data.decision.allowed ? (
          <p className={styles.muted}>
            本主题的完整内容需要 {data.decision.reason || "解锁或会员身份"} 后查看。
          </p>
        ) : null}
      </article>

      <section className={threadStyles.replies}>
        <h2 className={styles.sectionTitle}>回复（{total}）</h2>
        {replies.length === 0 ? (
          <p className={`${styles.muted} ${styles.spacedSm}`}>还没有人回复，来说点什么。</p>
        ) : (
          <ol className={styles.rows}>
            {replies.map((reply) => (
              <li key={reply.id} className={threadStyles.reply}>
                <div className={threadStyles.replyHead}>
                  <span className={threadStyles.author}>{reply.author_name || "读者"}</span>
                  <span className={styles.muted}>
                    #{reply.floor_no} · {timeText(reply.created_at)}
                  </span>
                  {reply.is_adopted ? <Badge tone="success" size="sm">已采纳</Badge> : null}
                  {reply.is_hot ? <Badge tone="info" size="sm">热门</Badge> : null}
                </div>
                {reply.quote_body ? (
                  <blockquote className={threadStyles.quote}>
                    {reply.quote_author ? `${reply.quote_author}：` : ""}
                    {reply.quote_body}
                  </blockquote>
                ) : null}
                <p className={threadStyles.replyBody}>{reply.content}</p>
                {viewer ? (
                  <div className={threadStyles.replyActions}>
                    <ReplyLikeButton replyId={reply.id} count={reply.like_count} liked={reply.is_liked} />
                    {isAuthor && !reply.is_adopted ? (
                      <AdoptButton topicId={topic.id} replyId={reply.id} />
                    ) : null}
                  </div>
                ) : null}
                {viewer && data.can_reply !== false ? (
                  <div className={threadStyles.replyActions}>
                    <ForumReplyForm
                      topicId={topic.id}
                      parentId={reply.id}
                      label="回复"
                      compact
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        )}

        {totalPages > 1 ? (
          <nav className={`${styles.pagination} ${styles.spaced}`} aria-label="分页">
            {page > 1 ? (
              <Link href={`/forum/t/${id}?page=${page - 1}`} className={threadStyles.pageLink}>
                上一页
              </Link>
            ) : null}
            <span className={styles.muted}>
              {page} / {totalPages}
            </span>
            {page < totalPages ? (
              <Link href={`/forum/t/${id}?page=${page + 1}`} className={threadStyles.pageLink}>
                下一页
              </Link>
            ) : null}
          </nav>
        ) : null}

        {viewer && !topic.is_locked && data.can_reply !== false ? (
          <div className={threadStyles.composer}>
            <h2 className={styles.sectionTitle}>发表回复</h2>
            <ForumReplyForm topicId={topic.id} parentId={0} label="回复" />
          </div>
        ) : null}
      </section>
    </>
  );
}
