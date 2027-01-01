import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { getCached } from "@/lib/api/server";
import styles from "@/styles/site-shell.module.css";
import listStyles from "@/components/site/rank-list.module.css";

export const metadata: Metadata = {
  title: "搜索",
  robots: { index: false, follow: false },
};

interface SearchPayload {
  books: { id: number; title: string; synopsis: string }[];
  topics: { id: number; title: string }[];
  users: { id: number; username: string; display_name: string }[];
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const keyword = (q ?? "").trim();
  const data = keyword
    ? await getCached<SearchPayload>(`/user/search?q=${encodeURIComponent(keyword)}`, {
        revalidate: 30,
        tags: ["catalog"],
      }).catch(() => null)
    : null;

  return (
    <>
      <div className={styles.pageHead}>
        <h1 className={styles.pageTitle}>搜索</h1>
      </div>

      <form action="/search" className={listStyles.strip} role="search">
        <input
          type="search"
          name="q"
          defaultValue={keyword}
          placeholder="作品、主题或用户"
          aria-label="搜索关键词"
          className={listStyles.search}
        />
        <button type="submit" className={listStyles.searchButton}>
          搜索
        </button>
      </form>

      {!keyword ? (
        <p className={`${styles.muted} ${styles.spaced}`}>输入关键词开始搜索。</p>
      ) : !data ? (
        <p className={`${styles.muted} ${styles.spaced}`}>搜索暂时不可用。</p>
      ) : (
        <div className={`${styles.stackLoose} ${styles.spaced}`}>
          <section>
            <h2 className={styles.sectionTitle}>作品 · {data.books.length}</h2>
            {data.books.length === 0 ? (
              <div className={styles.spacedSm}>
                <EmptyState
                  title="没有匹配的作品"
                  description={`没有找到与「${keyword}」相关的作品。`}
                  action={<Link href="/books">浏览书库</Link>}
                />
              </div>
            ) : (
              <ul className={`${styles.rows} ${styles.spacedSm}`}>
                {data.books.map((b) => (
                  <li key={b.id}>
                    <Link href={`/books/${b.id}`} className={listStyles.row}>
                      <span className={listStyles.main}>
                        <span className={listStyles.title}>{b.title}</span>
                        <span className={listStyles.name}>{b.synopsis}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className={styles.sectionTitle}>书友圈主题 · {data.topics.length}</h2>
            {data.topics.length === 0 ? (
              <p className={`${styles.muted} ${styles.spacedSm}`}>没有匹配的主题。</p>
            ) : (
              <ul className={`${styles.rows} ${styles.spacedSm}`}>
                {data.topics.map((t) => (
                  <li key={t.id}>
                    <Link href={`/forum/t/${t.id}`} className={listStyles.row}>
                      <span className={listStyles.main}>
                        <span className={listStyles.title}>{t.title}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className={styles.sectionTitle}>用户 · {data.users.length}</h2>
            {data.users.length === 0 ? (
              <p className={`${styles.muted} ${styles.spacedSm}`}>没有匹配的用户。</p>
            ) : (
              <ul className={`${styles.rows} ${styles.spacedSm}`}>
                {data.users.map((u) => (
                  <li key={u.id}>
                    <Link href={`/u/${u.username}`} className={listStyles.row}>
                      <span className={listStyles.main}>
                        <span className={listStyles.title}>
                          {u.display_name || u.username}
                        </span>
                        <span className={listStyles.name}>@{u.username}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}
