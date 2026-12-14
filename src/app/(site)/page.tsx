import Link from "next/link";
import { BookCard } from "@/components/site/book-card";
import { getHome } from "@/lib/api/catalog";
import { site, siteUrl } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";

// 首页是公开聚合页：60 秒重新生成，发布新章节后由 API 侧的 revalidateTag 触发。
export const revalidate = 60;

export default async function HomePage() {
  const home = await getHome();
  // 后端在空库时可能给出 null（Go 的 nil 切片），这里按空数组处理：
  // 空站点的首页应当显示「内容尚未就绪」，而不是 500。
  const latest = home?.latest ?? [];
  const popular = home?.popular ?? [];
  const rankings = home?.rankings ?? [];
  if (!home || (latest.length === 0 && popular.length === 0 && rankings.length === 0)) {
    return (
      <div className={styles.stack}>
        <h1 className={styles.pageTitle}>今天读点什么？</h1>
        <p className={styles.muted}>内容尚未就绪。若刚部署，请先完成安装向导。</p>
      </div>
    );
  }

  // 站点级 JSON-LD：告诉搜索引擎这是小说站点，首页是入口。
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: site.name,
    description: site.description,
    url: siteUrl(),
    potentialAction: {
      "@type": "SearchAction",
      target: `${siteUrl()}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <section className={styles.pageHead}>
        <div className={styles.stack}>
          <h1 className={styles.pageTitle}>今天读点什么？</h1>
          <p className={styles.secondary}>{site.description}</p>
        </div>
      </section>

      <div className={`${styles.stackLoose} ${styles.spaced}`}>
        <section>
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>最新更新</h2>
            <Link href="/books?sort=latest" className={styles.muted}>
              查看全部
            </Link>
          </div>
          <div className={`${styles.grid} ${styles.gridTight} ${styles.spaced}`}>
            {latest.map((book) => (
              <BookCard key={book.id} book={book} />
            ))}
          </div>
        </section>

        <section>
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>热门推荐</h2>
            <Link href="/books?sort=horse" className={styles.muted}>
              查看全部
            </Link>
          </div>
          <div className={`${styles.grid} ${styles.gridTight} ${styles.spaced}`}>
            {popular.map((book) => (
              <BookCard key={book.id} book={book} />
            ))}
          </div>
        </section>

        {rankings.length > 0 ? (
          <section>
            <div className={styles.sectionHead}>
              <h2 className={styles.sectionTitle}>榜单速览</h2>
              <Link href="/leaderboards" className={styles.muted}>
                完整榜单
              </Link>
            </div>
            <div className={`${styles.gridWide} ${styles.grid} ${styles.spaced}`}>
              {rankings.map((board) => (
                <div key={board.board} className={styles.panel}>
                  <h3 className={styles.sectionTitle}>{board.title}</h3>
                  <ol className={`${styles.rows} ${styles.spacedSm}`}>
                    {board.entries.map((e) => (
                      <li key={`${board.board}-${e.member_id}`}>
                        <Link href={e.href} className={styles.rowLink}>
                          <span className={styles.rank}>{e.rank}</span>
                          <span className={styles.rowTitle}>{e.title || e.name}</span>
                          <span className={styles.muted}>{e.score_text}</span>
                        </Link>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </>
  );
}
