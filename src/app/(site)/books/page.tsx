import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/uiora/button/button";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { BookCard } from "@/components/site/book-card";
import { getCategories, getNovels } from "@/lib/api/catalog";
import { siteUrl } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";
import filterStyles from "@/components/site/filter-strip.module.css";

export const revalidate = 60;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const sorts = [
  { value: "horse", label: "推荐" },
  { value: "latest", label: "最新" },
  { value: "words", label: "字数" },
  { value: "rating", label: "评分" },
];

const channels = [
  { value: "", label: "全部" },
  { value: "male", label: "男频" },
  { value: "female", label: "女频" },
];

const statuses = [
  { value: "", label: "不限状态" },
  { value: "serializing", label: "连载中" },
  { value: "completed", label: "已完结" },
];

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const sp = await searchParams;
  const page = Number(one(sp.page) ?? 1) || 1;
  // 分页之后的页面给 canonical 指回第一页，避免重复内容稀释权重。
  return {
    title: page > 1 ? `书库 · 第 ${page} 页` : "书库",
    description: "按频道、分类、状态与字数筛选作品。",
    alternates: { canonical: page > 1 ? `${siteUrl()}/books` : `${siteUrl()}/books` },
    robots: page > 1 ? { index: false, follow: true } : undefined,
  };
}

export default async function BooksPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const page = Number(one(sp.page) ?? 1) || 1;
  const filters = {
    channel: one(sp.channel),
    category_id: one(sp.category_id),
    status: one(sp.status),
    words: one(sp.words),
    q: one(sp.q),
    sort: one(sp.sort) ?? "horse",
    page,
    page_size: 24,
  };

  const [result, categories] = await Promise.all([getNovels(filters), getCategories()]);
  if (!result) {
    return <p className={styles.muted}>书库暂不可用。</p>;
  }

  const books = result.items ?? [];
  const totalPages = Math.max(1, Math.ceil(result.total / (result.page_size || 24)));
  const buildHref = (next: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams();
    const merged = { ...filters, ...next };
    for (const [k, v] of Object.entries(merged)) {
      if (v !== undefined && v !== "" && !(k === "page" && v === 1) && k !== "page_size") {
        qs.set(k, String(v));
      }
    }
    const s = qs.toString();
    return s ? `/books?${s}` : "/books";
  };

  return (
    <>
      <div className={styles.pageHead}>
        <div className={styles.stack}>
          <h1 className={styles.pageTitle}>书库</h1>
          <p className={styles.secondary}>共 {result.total} 部作品</p>
        </div>
      </div>

      <div className={filterStyles.bar}>
        <div className={filterStyles.group} role="group" aria-label="频道">
          {channels.map((c) => (
            <Link
              key={c.value || "all"}
              href={buildHref({ channel: c.value || undefined, page: 1 })}
              className={filterStyles.chip}
              aria-pressed={(filters.channel ?? "") === c.value}
              data-active={(filters.channel ?? "") === c.value ? "" : undefined}
            >
              {c.label}
            </Link>
          ))}
        </div>
        <div className={filterStyles.group} role="group" aria-label="排序">
          {sorts.map((s) => (
            <Link
              key={s.value}
              href={buildHref({ sort: s.value, page: 1 })}
              className={filterStyles.chip}
              aria-pressed={filters.sort === s.value}
              data-active={filters.sort === s.value ? "" : undefined}
            >
              {s.label}
            </Link>
          ))}
        </div>
        <div className={filterStyles.group} role="group" aria-label="状态">
          {statuses.map((s) => (
            <Link
              key={s.value || "any"}
              href={buildHref({ status: s.value || undefined, page: 1 })}
              className={filterStyles.chip}
              aria-pressed={(filters.status ?? "") === s.value}
              data-active={(filters.status ?? "") === s.value ? "" : undefined}
            >
              {s.label}
            </Link>
          ))}
        </div>
      </div>

      {categories && categories.items.length > 0 ? (
        <div className={`${filterStyles.bar} ${filterStyles.subtle}`}>
          <div className={filterStyles.group} role="group" aria-label="分类">
            <Link
              href={buildHref({ category_id: undefined, page: 1 })}
              className={filterStyles.chip}
              data-active={!filters.category_id ? "" : undefined}
            >
              全部分类
            </Link>
            {categories.items
              .filter((c) => c.is_visible && c.parent_id === 0)
              .map((c) => (
                <Link
                  key={c.id}
                  href={buildHref({ category_id: String(c.id), page: 1 })}
                  className={filterStyles.chip}
                  data-active={filters.category_id === String(c.id) ? "" : undefined}
                >
                  {c.name}
                </Link>
              ))}
          </div>
        </div>
      ) : null}

      {books.length === 0 ? (
        <div className={styles.spaced}>
          <EmptyState
            title="没有符合条件的作品"
            description="换一个频道、分类或状态试试。"
            action={
              <Link href="/books">
                <Button variant="secondary">清空筛选</Button>
              </Link>
            }
          />
        </div>
      ) : (
        <div className={`${styles.grid} ${styles.gridTight} ${styles.spaced}`}>
          {books.map((book) => (
            <BookCard key={book.id} book={book} />
          ))}
        </div>
      )}

      {totalPages > 1 ? (
        <nav className={`${styles.pagination} ${styles.spaced}`} aria-label="分页">
          {page > 1 ? (
            <Link href={buildHref({ page: page - 1 })}>
              <Button variant="secondary" size="sm">
                上一页
              </Button>
            </Link>
          ) : null}
          <span className={styles.muted}>
            {page} / {totalPages}
          </span>
          {page < totalPages ? (
            <Link href={buildHref({ page: page + 1 })}>
              <Button variant="secondary" size="sm">
                下一页
              </Button>
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
