import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/uiora/badge/badge";
import { chaptersText, mediaUrl, ratingText, statusLabel, statusTone, wordsText } from "@/lib/site";
import styles from "./book-card.module.css";

export interface BookCardBook {
  id: number;
  title: string;
  synopsis: string;
  cover_url: string;
  status: string;
  total_words: number;
  total_chapters: number;
  bayesian_rating: string;
  rating_count: number;
}

/**
 * 作品卡片。
 *
 * 结构是「封面 + 文本列」，外层是一条 <Link>：uiora 的 Card 带 quick look
 * 与对话框，用于「同一张卡片既要点开又要预览」的场景；书库里的卡片只需要
 * 跳转，所以这里用边框 + 语义令牌排版，不引入 uiora 的 dialog。
 * 状态与评分用 uiora 的 Badge 表达，颜色语义由组件自己决定。
 */
export function BookCard({ book }: { book: BookCardBook }) {
  const cover = mediaUrl(book.cover_url);
  const rating = ratingText(book.bayesian_rating, book.rating_count);
  const meta = [wordsText(book.total_words), chaptersText(book.total_chapters)]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link href={`/books/${book.id}`} className={styles.card}>
      <div className={styles.cover}>
        {cover ? (
          <Image src={cover} alt={`${book.title} 封面`} fill sizes="72px" className={styles.image} />
        ) : (
          <span className={styles.coverFallback} aria-hidden="true">
            {book.title.slice(0, 2)}
          </span>
        )}
      </div>
      <div className={styles.body}>
        <h3 className={styles.title}>{book.title}</h3>
        <p className={styles.synopsis}>{book.synopsis || "暂无简介"}</p>
        <div className={styles.meta}>
          {book.status ? (
            <Badge tone={statusTone(book.status)} size="sm">
              {statusLabel(book.status)}
            </Badge>
          ) : null}
          {meta ? <span className={styles.metaText}>{meta}</span> : null}
          {rating ? <span className={styles.metaText}>{rating}</span> : null}
        </div>
      </div>
    </Link>
  );
}
