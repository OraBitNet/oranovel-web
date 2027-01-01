import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { ArrowRight, PenLine } from "lucide-react";
import { Badge } from "@/components/uiora/badge/badge";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { getStudioHome, type StudioBookCard } from "@/lib/api/studio";
import { mediaUrl, statusLabel, statusTone, timeText, wordsText } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";
import studioStyles from "@/components/site/studio.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "创作台",
  robots: { index: false, follow: false },
};

/** 作者回到创作台的第一诉求是接着上次写下去，因此先找出最近改动的那本。 */
function mostRecent(books: StudioBookCard[]): StudioBookCard | null {
  let latest: StudioBookCard | null = null;
  let at = 0;
  for (const book of books) {
    const t = new Date(book.updated_at ?? 0).getTime();
    if (!latest || t > at) {
      latest = book;
      at = t;
    }
  }
  return latest;
}

/** 「继续写」落到具体一章：有最近章节就打开它，没有就开新章。 */
function continueHref(book: StudioBookCard): string {
  if (book.latest_chapter_id) return `/studio/books/${book.id}/chapters/${book.latest_chapter_id}`;
  return `/studio/books/${book.id}/chapters/new`;
}

export default async function StudioHomePage() {
  const jar = await cookies();
  if (!jar.has("oranovel_session")) {
    redirect(`/sign?next=${encodeURIComponent("/studio")}`);
  }

  const data = await getStudioHome();
  const books = data?.books ?? [];
  const recent = mostRecent(books);
  const drafts = books.reduce((sum, book) => sum + (book.draft_count ?? 0), 0);

  return (
    <>
      <div className={styles.pageHead}>
        <div className={styles.stack}>
          <h1 className={styles.pageTitle}>创作台</h1>
          <p className={styles.secondary}>
            {books.length > 0
              ? `${books.length} 部作品${drafts > 0 ? ` · ${drafts} 章草稿待处理` : ""}`
              : "作品管理、收费设置与码字。"}
          </p>
        </div>
        <div className={studioStyles.headActions}>
          <Link href="/studio/contracts" className={studioStyles.ghostLink}>
            签约合同
          </Link>
          <Link href="/studio/new" className={studioStyles.primaryLink}>
            新建作品
          </Link>
        </div>
      </div>

      {books.length === 0 ? (
        <div className={styles.spaced}>
          <EmptyState
            title="还没有作品"
            description="创建第一部作品，设置分类与收费方式，然后开始码字。"
            action={
              <Link href="/studio/new" className={studioStyles.primaryLink}>
                新建作品
              </Link>
            }
          />
        </div>
      ) : (
        <>
          {recent ? (
            <section className={`${studioStyles.continueCard} ${styles.spaced}`}>
              <div className={studioStyles.continueMain}>
                <span className={studioStyles.continueLabel}>接着写</span>
                <p className={studioStyles.continueTitle}>
                  《{recent.title}》
                  {recent.latest_chapter_title ? (
                    <span className={studioStyles.continueChapter}>
                      第 {recent.latest_chapter_no} 章 · {recent.latest_chapter_title}
                    </span>
                  ) : (
                    <span className={studioStyles.continueChapter}>还没有章节</span>
                  )}
                </p>
                <p className={studioStyles.continueMeta}>
                  {recent.draft_count > 0 ? `${recent.draft_count} 章草稿` : "无草稿"}
                  {recent.updated_at ? ` · 最近改动 ${timeText(recent.updated_at)}` : ""}
                  {` · 共 ${wordsText(recent.total_words) || "0 字"}`}
                </p>
              </div>
              <div className={studioStyles.continueActions}>
                <Link href={continueHref(recent)} className={studioStyles.primaryLink}>
                  <PenLine size={15} strokeWidth={1.75} />
                  继续写
                </Link>
                <Link href={`/studio/books/${recent.id}`} className={studioStyles.ghostLink}>
                  作品管理
                  <ArrowRight size={14} strokeWidth={1.75} />
                </Link>
              </div>
            </section>
          ) : null}

          <div className={`${styles.gridWide} ${styles.grid} ${styles.spaced}`}>
            {books.map((book) => {
              const cover = mediaUrl(book.cover_url);
              return (
              <article key={book.id} className={`${styles.panel} ${studioStyles.card}`}>
                <div className={studioStyles.cardTop}>
                  {cover ? (
                    <Image
                      src={cover}
                      alt=""
                      width={40}
                      height={53}
                      className={studioStyles.cardCover}
                    />
                  ) : (
                    <span className={studioStyles.cardCoverFallback} aria-hidden="true">
                      {book.title.slice(0, 1)}
                    </span>
                  )}
                  <div className={studioStyles.cardMain}>
                    <div className={studioStyles.cardHead}>
                      <h2 className={studioStyles.cardTitle}>
                        <Link href={`/studio/books/${book.id}`}>{book.title}</Link>
                      </h2>
                      <Badge tone={statusTone(book.status)} size="sm">
                        {statusLabel(book.status)}
                      </Badge>
                    </div>

                    <p className={studioStyles.cardSub}>
                      {book.latest_chapter_no > 0
                        ? `已写到第 ${book.latest_chapter_no} 章`
                        : "还没有章节"}
                      {book.draft_count > 0 ? (
                        <span className={studioStyles.cardDraft}>{book.draft_count} 章草稿</span>
                      ) : null}
                    </p>
                  </div>
                </div>

                <dl className={studioStyles.stats}>
                  <div>
                    <dt>字数</dt>
                    <dd>{wordsText(book.total_words) || "0"}</dd>
                  </div>
                  <div>
                    <dt>章节</dt>
                    <dd>{book.total_chapters}</dd>
                  </div>
                  <div>
                    <dt>收藏</dt>
                    <dd>{book.bookmark_count}</dd>
                  </div>
                  <div>
                    <dt>近 30 天稿费</dt>
                    <dd>¥{(book.royalty_minor / 100).toFixed(2)}</dd>
                  </div>
                </dl>

                <div className={studioStyles.cardFoot}>
                  <Link href={continueHref(book)} className={studioStyles.cardWrite}>
                    <PenLine size={14} strokeWidth={1.75} />
                    {book.latest_chapter_id ? "接着写" : "写第一章"}
                  </Link>
                  <Link href={`/studio/books/${book.id}`} className={studioStyles.cardManage}>
                    管理
                    <ArrowRight size={13} strokeWidth={1.75} />
                  </Link>
                </div>
              </article>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
