import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/uiora/badge/badge";
import { BookHeroActions } from "@/components/site/book-hero-actions";
import { UrgePanel } from "@/components/site/urge-panel";
import { TocList } from "@/components/site/toc-list";
import { getNovel, getToc } from "@/lib/api/catalog";
import { chaptersText, mediaUrl, ratingText, siteUrl, statusLabel, statusTone, wordsText } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";
import detailStyles from "@/components/site/book-detail.module.css";

// 作品详情是 SEO 主战场：书名、简介、封面、评分都进首屏 HTML 与结构化数据。
export const revalidate = 60;

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const detail = await getNovel(id);
  if (!detail) return { title: "作品不存在" };

  const book = detail.book;
  const url = `${siteUrl()}/books/${book.id}`;
  const cover = mediaUrl(book.cover_url);
  return {
    title: book.title,
    description: book.synopsis || `${book.title} 在线阅读。`,
    alternates: { canonical: url },
    openGraph: {
      type: "book",
      url,
      title: book.title,
      description: book.synopsis || undefined,
      images: cover ? [{ url: cover }] : undefined,
    },
  };
}

export default async function BookPage({ params }: Params) {
  const { id } = await params;
  const [detail, toc] = await Promise.all([getNovel(id), getToc(id)]);
  if (!detail) notFound();

  const book = detail.book;
  const cover = mediaUrl(book.cover_url);
  const meta = [wordsText(book.total_words), chaptersText(book.total_chapters)].filter(Boolean).join(" · ");
  const rating = ratingText(book.bayesian_rating, book.rating_count);

  // Book 结构化数据：作者、封面、语言、评分。评分缺数据时不输出空壳，
  // 否则富媒体结果会显示 0 分。
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Book",
    name: book.title,
    abstract: book.synopsis || undefined,
    url: `${siteUrl()}/books/${book.id}`,
    image: cover,
    inLanguage: "zh-CN",
    bookFormat: "https://schema.org/EBook",
    numberOfPages: detail.toc.length || undefined,
    author: detail.author
      ? { "@type": "Person", name: detail.author.display_name || detail.author.username }
      : undefined,
    aggregateRating:
      book.rating_count > 0 && Number(book.bayesian_rating) > 0
        ? {
            "@type": "AggregateRating",
            ratingValue: book.bayesian_rating,
            ratingCount: book.rating_count,
          }
        : undefined,
  };

  const firstChapter = toc?.items?.[0];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <nav className={styles.muted} aria-label="面包屑">
        <Link href="/books" className={detailStyles.crumb}>
          书库
        </Link>
        <span className={detailStyles.sep}>/</span>
        <span>{book.title}</span>
      </nav>

      <section className={detailStyles.hero}>
        <div className={`${styles.cover} ${styles.coverLg}`}>
          {cover ? (
            <Image
              src={cover}
              alt={`${book.title} 封面`}
              fill
              sizes="172px"
              className={detailStyles.coverImage}
              priority
            />
          ) : (
            <span className={styles.coverFallback} aria-hidden="true">
              {book.title.slice(0, 2)}
            </span>
          )}
        </div>

        <div className={detailStyles.info}>
          <div className={detailStyles.titleRow}>
            <h1 className={styles.pageTitle}>{book.title}</h1>
            {book.status ? (
              <Badge tone={statusTone(book.status)} size="sm">
                {statusLabel(book.status)}
              </Badge>
            ) : null}
            {/* 签约作品只露角标，条款与分成属于合同双方，不进公开页面与结构化数据。 */}
            {book.is_vip_contract ? (
              <Badge tone="info" size="sm">
                签约作品
              </Badge>
            ) : null}
          </div>

          {detail.author ? (
            <p className={styles.secondary}>
              作者{" "}
              <Link href={`/u/${detail.author.username}`} className={detailStyles.author}>
                {detail.author.display_name || detail.author.username}
              </Link>
            </p>
          ) : null}

          {meta || rating ? (
            <p className={styles.muted}>
              {[meta, rating].filter(Boolean).join(" · ")}
            </p>
          ) : null}

          <p className={detailStyles.synopsis}>{book.synopsis || "暂无简介。"}</p>

          <div className={detailStyles.actions}>
            <BookHeroActions
              bookId={book.id}
              bookmarked={detail.bookmarked}
              autoSubscribe={detail.auto_subscribe}
              loggedIn={detail.logged_in}
              firstChapterId={firstChapter?.id}
              lastChapter={detail.last_chapter}
            />
          </div>
        </div>
      </section>

      <UrgePanel bookId={book.id} />

      <section className={detailStyles.tocSection}>
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>目录（{detail.toc.length} 章）</h2>
          <Link href={`/books/${book.id}/reviews`} className={styles.muted}>
            书评
          </Link>
        </div>
        <div className={detailStyles.tocBody}>
          <TocList bookId={book.id} items={detail.toc} />
        </div>
      </section>
    </>
  );
}
