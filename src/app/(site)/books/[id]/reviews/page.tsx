import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/uiora/badge/badge";
import { ReviewComposer } from "@/components/site/review-composer";
import { getNovel, getReviews } from "@/lib/api/catalog";
import { siteUrl, timeText } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";
import reviewStyles from "@/components/site/reviews.module.css";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const detail = await getNovel(id);
  if (!detail) return { title: "作品不存在", robots: { index: false } };
  return {
    title: `${detail.book.title} 的书评`,
    description: detail.book.synopsis || undefined,
    alternates: { canonical: `${siteUrl()}/books/${id}/reviews` },
  };
}

export default async function ReviewsPage({ params }: Params) {
  const { id } = await params;
  const [detail, reviews] = await Promise.all([getNovel(id), getReviews(id)]);
  if (!detail) notFound();

  const book = detail.book;
  const items = reviews?.items ?? [];

  return (
    <>
      <nav className={styles.muted} aria-label="面包屑">
        <Link href={`/books/${book.id}`} className={reviewStyles.crumb}>
          {book.title}
        </Link>
      </nav>

      <div className={`${styles.pageHead} ${styles.spaced}`}>
        <div className={styles.stack}>
          <h1 className={styles.pageTitle}>书评</h1>
          <p className={styles.secondary}>
            {book.rating_count > 0
              ? `${book.bayesian_rating} 分 · ${book.rating_count} 人评价`
              : "还没有评分"}
          </p>
        </div>
      </div>

      <div className={reviewStyles.composer}>
        <ReviewComposer bookId={book.id} loggedIn={detail.logged_in} />
      </div>

      {items.length === 0 ? (
        <p className={`${styles.muted} ${styles.spaced}`}>还没有书评，成为第一个写的人。</p>
      ) : (
        <ol className={`${styles.rows} ${styles.spaced}`}>
          {items.map((review) => (
            <li key={review.id} className={reviewStyles.review}>
              <div className={reviewStyles.head}>
                <span className={reviewStyles.author}>{review.author_name}</span>
                <span className={reviewStyles.stars} aria-label={`${review.rating} 分`}>
                  {"★".repeat(review.rating)}
                  {"☆".repeat(Math.max(0, 5 - review.rating))}
                </span>
                {review.is_full_subscriber ? (
                  <Badge tone="info" size="sm">
                    全订
                  </Badge>
                ) : null}
                <span className={styles.muted}>{timeText(review.created_at)}</span>
              </div>
              {review.title ? <h2 className={reviewStyles.title}>{review.title}</h2> : null}
              <p className={reviewStyles.body}>{review.content}</p>
              <div className={reviewStyles.meta}>
                <span>读过 {review.read_chapters_snap} 章</span>
                {review.tags.length > 0 ? (
                  <span className={reviewStyles.tags}>
                    {review.tags.map((t) => (
                      <Badge key={t} tone="neutral" size="sm">
                        {t}
                      </Badge>
                    ))}
                  </span>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
