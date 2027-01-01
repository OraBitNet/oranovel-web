import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { PenLine, Search } from "lucide-react";
import { Badge } from "@/components/uiora/badge/badge";
import { StudioPaywallPanel } from "@/components/site/studio-paywall";
import { StudioBookMetaPanel } from "@/components/site/studio-book-meta";
import { getStudioBook, getStudioTaxonomy } from "@/lib/api/studio";
import { statusLabel, statusTone, timeText, wordsText } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";
import studioStyles from "@/components/site/studio.module.css";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };
type Search = { tab?: string; page?: string; status?: string; audit?: string; q?: string; order?: string };

const auditLabel: Record<string, string> = {
  approved: "已过审",
  pending_audit: "待审核",
  rejected: "已驳回",
};

const chapterStatusLabel: Record<string, string> = {
  draft: "草稿",
  scheduled: "定时",
  published: "已发布",
};

/**
 * 章节筛选。
 *
 * 后端只接受三组互斥条件（status / audit / 关键词），所以「待审核」「已驳回」
 * 走 audit 而不是 status —— 它们是审核维度，与发布状态正交。
 */
const filters: { key: string; label: string; status?: string; audit?: string }[] = [
  { key: "all", label: "全部" },
  { key: "published", label: "已发布", status: "published" },
  { key: "draft", label: "草稿", status: "draft" },
  { key: "scheduled", label: "定时", status: "scheduled" },
  { key: "pending", label: "待审核", audit: "pending_audit" },
  { key: "rejected", label: "已驳回", audit: "rejected" },
];

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const data = await getStudioBook(id).catch(() => null);
  return { title: data?.book.title ?? "作品管理", robots: { index: false, follow: false } };
}

export default async function StudioBookPage({
  params,
  searchParams,
}: {
  params: Params["params"];
  searchParams: Promise<Search>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const jar = await cookies();
  if (!jar.has("oranovel_session")) {
    redirect(`/sign?next=${encodeURIComponent(`/studio/books/${id}`)}`);
  }

  const tab = sp.tab === "settings" ? "settings" : "chapters";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const query: Record<string, string> = { page: String(page), page_size: "50" };
  if (sp.status) query.status = sp.status;
  if (sp.audit) query.audit = sp.audit;
  if (sp.q) query.q = sp.q;
  if (sp.order) query.order = sp.order;

  const [data, taxonomy] = await Promise.all([getStudioBook(id, query), getStudioTaxonomy()]);
  if (!data) notFound();

  const book = data.book;
  const stats = data.stats;
  // items 可能是 null：Go 的 nil 切片会序列化成 null，直接 .map 会抛
  // TypeError，整页 500（React error #441）。后端已改成空数组，这里再兜一层。
  const chapters = data.chapters?.items ?? [];
  const chaptersTotal = data.chapters?.total ?? 0;
  const chaptersPageSize = data.chapters?.page_size || 50;
  const totalPages = Math.max(1, Math.ceil(chaptersTotal / chaptersPageSize));

  /** 筛选与翻页都要保留其它条件，否则点一下「下一页」筛选就丢了。 */
  const link = (extra: Record<string, string | undefined>) => {
    const qs = new URLSearchParams({ tab: "chapters" });
    if (sp.q) qs.set("q", sp.q);
    if (sp.order) qs.set("order", sp.order);
    for (const [key, value] of Object.entries(extra)) {
      if (value) qs.set(key, value);
      else qs.delete(key);
    }
    return `/studio/books/${book.id}?${qs.toString()}`;
  };

  const activeFilter =
    filters.find((f) =>
      f.status ? sp.status === f.status : f.audit ? sp.audit === f.audit : !sp.status && !sp.audit,
    )?.key ?? "all";
  const filtered = activeFilter !== "all" || Boolean(sp.q);

  return (
    <>
      <nav className={styles.muted} aria-label="面包屑">
        <Link href="/studio" className={studioStyles.tab}>
          创作台
        </Link>
      </nav>

      <div className={`${styles.pageHead} ${styles.spaced}`}>
        <div className={styles.stack}>
          <div className={studioStyles.cardHead}>
            <h1 className={styles.pageTitle}>{book.title}</h1>
            <Badge tone={statusTone(book.status)} size="sm">
              {statusLabel(book.status)}
            </Badge>
            {book.visibility !== "public" ? (
              <Badge tone="warning" size="sm">
                {book.visibility === "hidden" ? "已隐藏" : "已下架"}
              </Badge>
            ) : null}
          </div>
          <p className={styles.muted}>
            {wordsText(book.total_words) || "0 字"} · {book.total_chapters} 章
          </p>
        </div>
        <div className={studioStyles.chapterActions}>
          <Link href={`/books/${book.id}`} className={studioStyles.tab} target="_blank" rel="noreferrer">
            查看前台
          </Link>
          <Link href={`/studio/books/${book.id}/chapters/new`} className={studioStyles.primaryLink}>
            <PenLine size={15} strokeWidth={1.75} />
            写新章节
          </Link>
        </div>
      </div>

      {stats ? (
        <section className={studioStyles.metrics}>
          <div className={studioStyles.metric}>
            <span className={studioStyles.metricLabel}>近 30 天稿费</span>
            <span className={studioStyles.metricValue}>
              ¥{(stats.monthly_royalty_minor / 100).toFixed(2)}
            </span>
          </div>
          <div className={studioStyles.metric}>
            <span className={studioStyles.metricLabel}>可提现</span>
            <span className={studioStyles.metricValue}>
              ¥{(stats.withdrawable_minor / 100).toFixed(2)}
            </span>
          </div>
          <div className={studioStyles.metric}>
            <span className={studioStyles.metricLabel}>书架读者</span>
            <span className={studioStyles.metricValue}>{stats.subscribers}</span>
          </div>
          <div className={studioStyles.metric}>
            <span className={studioStyles.metricLabel}>千字均订</span>
            <span className={studioStyles.metricValue}>
              {(stats.avg_subscription_minor / 100).toFixed(2)}
            </span>
          </div>
        </section>
      ) : null}

      <nav className={studioStyles.tabs} aria-label="作品分区">
        <Link
          href={`/studio/books/${book.id}?tab=chapters`}
          className={studioStyles.tab}
          data-active={tab === "chapters" ? "" : undefined}
        >
          章节
        </Link>
        <Link
          href={`/studio/books/${book.id}?tab=settings`}
          className={studioStyles.tab}
          data-active={tab === "settings" ? "" : undefined}
        >
          作品设置
        </Link>
      </nav>

      {tab === "chapters" ? (
        <section>
          {/* 服务端页面没有交互层，筛选就用普通表单 + 链接：不需要 JS，
              刷新也不会丢条件（每个链接都带全量 query）。 */}
          <div className={studioStyles.listBar}>
            <form action={`/studio/books/${book.id}`} method="get" className={studioStyles.searchForm}>
              <input type="hidden" name="tab" value="chapters" />
              {sp.status ? <input type="hidden" name="status" value={sp.status} /> : null}
              {sp.audit ? <input type="hidden" name="audit" value={sp.audit} /> : null}
              {sp.order ? <input type="hidden" name="order" value={sp.order} /> : null}
              <Search size={15} strokeWidth={1.75} className={studioStyles.searchIcon} aria-hidden />
              <input
                type="search"
                name="q"
                defaultValue={sp.q ?? ""}
                placeholder="搜索章节标题"
                aria-label="搜索章节标题"
                className={studioStyles.searchInput}
                maxLength={32}
              />
              <button type="submit" className={studioStyles.searchButton}>
                搜索
              </button>
            </form>

            <div className={studioStyles.chips}>
              {filters.map((filter) => (
                <Link
                  key={filter.key}
                  href={link({
                    status: filter.status,
                    audit: filter.audit,
                    page: undefined,
                  })}
                  className={studioStyles.chip}
                  data-active={activeFilter === filter.key ? "" : undefined}
                >
                  {filter.label}
                </Link>
              ))}
              {/* 排序是一个开关：标签写的是「现在是什么顺序」，点一下换另一种。 */}
              <Link
                href={link({ order: sp.order === "asc" ? undefined : "asc", page: undefined })}
                className={studioStyles.chip}
              >
                {sp.order === "asc" ? "最早在前" : "最新在前"}
              </Link>
            </div>
          </div>

          <p className={studioStyles.listCount}>
            {filtered ? "筛选到 " : "共 "}
            {chaptersTotal} 章
            {filtered ? (
              <Link href={`/studio/books/${book.id}?tab=chapters`} className={studioStyles.clearFilter}>
                清除筛选
              </Link>
            ) : null}
          </p>

          {chapters.length === 0 ? (
            <p className={`${styles.muted} ${styles.spacedSm}`}>
              {filtered ? (
                "没有符合条件的章节。"
              ) : (
                <>
                  还没有章节。
                  <Link href={`/studio/books/${book.id}/chapters/new`}>写第一章</Link>
                </>
              )}
            </p>
          ) : (
            <ol className={styles.rows}>
              {chapters.map((ch) => (
                <li key={ch.id} className={studioStyles.chapterRow}>
                  <span className={studioStyles.chapterNo}>{ch.chapter_no}</span>
                  <Link
                    href={`/studio/books/${book.id}/chapters/${ch.id}`}
                    className={studioStyles.chapterTitle}
                  >
                    {ch.title}
                  </Link>
                  <span className={studioStyles.chapterMeta}>
                    <Badge tone={ch.status === "published" ? "success" : "neutral"} size="sm">
                      {chapterStatusLabel[ch.status] ?? ch.status}
                    </Badge>
                    {ch.audit_status !== "approved" ? (
                      <Badge tone="warning" size="sm">
                        {auditLabel[ch.audit_status] ?? ch.audit_status}
                      </Badge>
                    ) : null}
                    {ch.has_pending ? (
                      <Badge tone="info" size="sm">
                        有修订待审
                      </Badge>
                    ) : null}
                    <span>{ch.word_count} 字</span>
                    {ch.scheduled_publish_at ? (
                      <span className={studioStyles.chapterWhen}>
                        排期 {timeText(ch.scheduled_publish_at)}
                      </span>
                    ) : ch.published_at ? (
                      <span className={studioStyles.chapterWhen}>
                        发布 {timeText(ch.published_at)}
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ol>
          )}

          {totalPages > 1 ? (
            <nav className={`${styles.pagination} ${styles.spaced}`} aria-label="分页">
              {page > 1 ? (
                <Link href={link({ page: String(page - 1) })} className={studioStyles.tab}>
                  上一页
                </Link>
              ) : null}
              <span className={styles.muted}>
                {page} / {totalPages}
              </span>
              {page < totalPages ? (
                <Link href={link({ page: String(page + 1) })} className={studioStyles.tab}>
                  下一页
                </Link>
              ) : null}
            </nav>
          ) : null}
        </section>
      ) : (
        <div className={`${styles.stackLoose} ${styles.spaced}`}>
          <StudioBookMetaPanel
            book={book}
            categories={taxonomy.categories}
            tags={taxonomy.tags}
            tagIds={data.tag_ids ?? []}
          />
          <StudioPaywallPanel book={book} />
        </div>
      )}
    </>
  );
}
