import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { getCached } from "@/lib/api/server";
import { siteUrl } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";
import listStyles from "@/components/site/rank-list.module.css";

export const revalidate = 60;

interface Plate {
  id: number;
  name: string;
  slug: string;
  description: string;
  status: string;
  topic_count?: number;
}

export const metadata: Metadata = {
  title: "书友圈",
  description: "作品讨论、读者交流与作者互动的版块。",
  alternates: { canonical: `${siteUrl()}/forum` },
};

export default async function ForumIndexPage() {
  const data = await getCached<{ items: Plate[] }>("/user/forum", {
    revalidate: 60,
    tags: ["forum"],
  }).catch(() => null);

  const plates = (data?.items ?? []).filter((p) => p.status !== "hidden");

  return (
    <>
      <div className={styles.pageHead}>
        <div className={styles.stack}>
          <h1 className={styles.pageTitle}>书友圈</h1>
          <p className={styles.secondary}>作品讨论、读者交流与作者互动。</p>
        </div>
      </div>

      {plates.length === 0 ? (
        <div className={styles.spaced}>
          <EmptyState
            title="书友圈还没有开放"
            description="版块由运营在后台创建；作品的书友圈随作品上线自动生成。"
            action={<Link href="/books">去书库看看</Link>}
          />
        </div>
      ) : (
        <div className={`${styles.gridWide} ${styles.grid} ${styles.spaced}`}>
          {plates.map((plate) => (
            <Link key={plate.id} href={`/forum/p/${plate.slug}`} className={styles.panel}>
              <h2 className={listStyles.title}>{plate.name}</h2>
              <p className={styles.secondary}>{plate.description || "暂无简介"}</p>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
