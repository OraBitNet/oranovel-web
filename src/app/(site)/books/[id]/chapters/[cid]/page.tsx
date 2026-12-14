import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookActions, WalletChip } from "@/components/site/book-actions";
import { ReadTracker } from "@/components/site/read-tracker";
import { ReaderShell } from "@/components/site/reader/reader-shell";
import { ReaderSurface } from "@/components/site/reader/reader-surface";
import readerStyles from "@/components/site/reader/reader.module.css";
import { getChapter, getReaderToc } from "@/lib/api/catalog";
import { apiFileUrl } from "@/lib/api/site";
import { siteUrl } from "@/lib/site";

// 章节页永远是动态渲染：正文是否完整取决于付费墙判定与读者身份，
// 任何共享缓存都会把「已购读者的全文」发给下一个访客。
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; cid: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id, cid } = await params;
  const view = await getChapter(id, cid).catch(() => null);
  if (!view) return { title: "章节不存在", robots: { index: false } };

  const title = `${view.chapter.title} · ${view.book.title}`;
  return {
    title,
    description: view.book.synopsis || undefined,
    alternates: { canonical: `${siteUrl()}/books/${id}/chapters/${cid}` },
    // 付费章节不索引：否则搜索引擎会收录只有试读内容的页面。
    robots: view.truncated ? { index: false, follow: true } : { index: true, follow: true },
    openGraph: { type: "article", title },
  };
}

export default async function ChapterPage({ params }: Params) {
  const { id, cid } = await params;
  // 章节接口已带回 book 摘要与付费墙判定，不需要额外请求详情。
  // 目录按 cid 定位一窗：后端用 current_id 反查章号，因此两件事可以并行。
  const [view, tocView] = await Promise.all([
    getChapter(id, cid).catch(() => null),
    getReaderToc(id, { currentId: Number(cid), pageSize: 100 }).catch(() => null),
  ]);
  if (!view) notFound();

  const chapter = view.chapter;
  const bookId = view.book.id;

  // 拿不到目录不应让正文打不开，因此降级成一个空窗口。
  const toc = tocView ?? {
    items: [],
    total: 0,
    page: 1,
    page_size: 100,
    order: "asc",
    volumes: [],
    last_read: null,
  };

  const prevHref = view.prev_chapter
    ? `/books/${bookId}/chapters/${view.prev_chapter.id}`
    : null;
  const nextHref = view.next_chapter
    ? `/books/${bookId}/chapters/${view.next_chapter.id}`
    : null;

  // 段评锚点是段落哈希；后端给的 para_stats 是「这一段有几条评论」。
  const stats = view.para_stats ?? {};
  const quote =
    view.decision.require_pay && view.truncated
      ? {
          scope: "rest",
          chapter_ids: [],
          final_coins: view.decision.final_coins,
          original_coins: view.decision.original_coins,
        }
      : null;
  const minutes = chapter.word_count > 0 ? Math.max(1, Math.round(chapter.word_count / 400)) : 0;

  return (
    <>
      <ReadTracker bookId={bookId} chapterId={chapter.id} wordCount={chapter.word_count} />

      <ReaderShell
        bookId={bookId}
        bookTitle={view.book.title}
        chapter={{
          id: chapter.id,
          chapter_no: chapter.chapter_no,
          title: chapter.title,
          word_count: chapter.word_count,
        }}
        toc={toc}
        lastRead={toc.last_read}
        prevHref={prevHref}
        nextHref={nextHref}
        loggedIn={view.logged_in}
        audioUrl={apiFileUrl(view.audio_url)}
        audioStatus={view.audio_status ?? (view.audio_ready ? "ready" : "none")}
        audioError={view.audio_error ?? ""}
        audioDuration={view.audio_duration ?? 0}
        canRequestAudio={Boolean(view.can_request_audio)}
        ttsEnabled={view.tts_enabled !== false}
      >
        <header className={readerStyles.head}>
          <h1 className={readerStyles.title}>{chapter.title}</h1>
          <div className={readerStyles.headMeta}>
            {chapter.word_count > 0 ? <span>{chapter.word_count} 字</span> : null}
            {minutes > 0 ? <span>约 {minutes} 分钟</span> : null}
            <WalletChip loggedIn={view.logged_in} />
          </div>
        </header>

        <ReaderSurface bookId={bookId} chapterId={chapter.id} loggedIn={view.logged_in}>
          {view.paragraphs.map((p, index) => {
            // 段评角标只反映「已公开」的评论（后端 novel_paragraph_stats 的计数），
            // 为 0 时不渲染，正文不该被一串 0 打断。
            const count = stats[p.hash] ?? 0;
            return (
              // 段评抽屉挂在正文层，段落本身只是 div：<p> 里不能塞按钮/浮层。
              // 同一句话可能出现两次（哈希相同），因此 key 拼上序号。
              <div
                key={`${p.hash}-${index}`}
                id={`p-${p.hash}-${index}`}
                className={readerStyles.para}
                data-para={p.hash}
              >
                <p className={readerStyles.paraText}>
                  {p.text}
                  {count > 0 ? (
                    <button
                      type="button"
                      className={readerStyles.bubble}
                      data-para-open={p.hash}
                      // 位数决定气泡宽度：三位数挤在两位的框里会溢出。
                      data-digits={count > 99 ? 3 : String(count).length}
                      aria-label={`这一段有 ${count} 条评论`}
                    >
                      {/* FontAwesome 5 solid「comment」（CC BY 4.0）内联，避免为
                          一个图标引入整套图标库。实心气泡当底，计数压在里面。 */}
                      <svg
                        className={readerStyles.bubbleGlyph}
                        viewBox="0 0 512 512"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <path
                          d="M256 32C114.6 32 0 125.1 0 240c0 49.6 21.4 95 57 130.7C44.5 421.1 2.7 466 2.2 466.5c-2.2 2.3-2.8 5.7-1.5 8.7S4.8 480 8 480c66.3 0 116-31.8 140.6-51.4 32.7 12.3 69 19.4 107.4 19.4 141.4 0 256-93.1 256-208S397.4 32 256 32z"
                          fill="currentColor"
                        />
                      </svg>
                      <span className={readerStyles.bubbleCount}>
                        {count > 99 ? "99+" : count}
                      </span>
                    </button>
                  ) : null}
                </p>
              </div>
            );
          })}
        </ReaderSurface>

        {view.truncated ? (
          <aside className={readerStyles.paywall}>
            <p className={readerStyles.paywallTitle}>本章为付费章节，以上为试读内容。</p>
            <p className={readerStyles.paywallHint}>
              {view.logged_in
                ? `解锁本章需 ${view.decision.final_coins} 书币${
                    view.decision.discount_bp > 0 && view.decision.discount_bp < 10000
                      ? "（已享优惠）"
                      : ""
                  }。`
                : "登录后可解锁本章。"}
            </p>
            <div className={readerStyles.paywallActions}>
              <BookActions
                bookId={bookId}
                bookmarked={false}
                autoSubscribe={false}
                loggedIn={view.logged_in}
                chapterId={chapter.id}
                nextChapterId={view.next_chapter?.id}
                requirePay={view.decision.require_pay && view.truncated}
                finalCoins={view.decision.final_coins}
                originalCoins={view.decision.original_coins}
                buyoutCoins={view.decision.buyout_price_coins}
                quote={quote}
                returnTo={`/books/${bookId}/chapters/${chapter.id}`}
              />
            </div>
          </aside>
        ) : null}

        <nav className={readerStyles.pager} aria-label="翻页">
          {prevHref ? (
            <Link href={prevHref} className={readerStyles.pagerCard}>
              <span className={readerStyles.pagerLabel}>上一章</span>
              <span className={readerStyles.pagerTitle}>{view.prev_chapter?.title ?? ""}</span>
            </Link>
          ) : (
            <span className={readerStyles.pagerCard} data-empty aria-hidden="true" />
          )}
          {nextHref ? (
            <Link href={nextHref} className={readerStyles.pagerCard} data-align="end">
              <span className={readerStyles.pagerLabel}>下一章</span>
              <span className={readerStyles.pagerTitle}>{view.next_chapter?.title ?? ""}</span>
            </Link>
          ) : (
            <Link href={`/books/${bookId}`} className={readerStyles.pagerCard} data-align="end">
              <span className={readerStyles.pagerLabel}>已是最新章</span>
              <span className={readerStyles.pagerTitle}>返回作品页</span>
            </Link>
          )}
        </nav>
      </ReaderShell>
    </>
  );
}
