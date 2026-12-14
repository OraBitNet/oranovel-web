import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { StudioNewBookForm } from "@/components/site/studio-new-book";
import { getStudioTaxonomy } from "@/lib/api/studio";
import styles from "@/styles/site-shell.module.css";
import studioStyles from "@/components/site/studio.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "新建作品",
  robots: { index: false, follow: false },
};

export default async function StudioNewBookPage() {
  const jar = await cookies();
  if (!jar.has("oranovel_session")) {
    redirect(`/sign?next=${encodeURIComponent("/studio/new")}`);
  }
  const { categories, tags } = await getStudioTaxonomy();

  return (
    <>
      <nav className={styles.muted} aria-label="面包屑">
        <Link href="/studio" className={studioStyles.tab}>
          创作台
        </Link>
      </nav>
      <div className={`${styles.pageHead} ${styles.spaced}`}>
        <div className={styles.stack}>
          <h1 className={styles.pageTitle}>新建作品</h1>
          <p className={styles.secondary}>先建书，收费与章节在作品页里配置。</p>
        </div>
      </div>
      <StudioNewBookForm categories={categories} tags={tags} />
    </>
  );
}
