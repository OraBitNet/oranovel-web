import type { LegalDocument } from "@/lib/api/catalog";
import { siteUrl } from "@/lib/site";

import { MarkdownBody } from "./markdown/markdown-body";
import styles from "./content-page.module.css";

/**
 * 协议正文的展示壳：标题、版本行、正文、JSON-LD。
 *
 * /terms 与 /privacy 只差标题与路径，因此共用这一个组件。协议页不套
 * schema.org Article——它是站点条款而非内容作品，WebPage 更贴切。
 */
export function LegalDocumentView({
  doc,
  path,
  title,
}: {
  doc: LegalDocument;
  path: string;
  title: string;
}) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: title,
    url: `${siteUrl()}${path}`,
    inLanguage: "zh-CN",
    datePublished: doc.effective_at,
    dateModified: doc.effective_at,
  };

  return (
    <article className={styles.article}>
      <header className={styles.head}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.meta}>
          版本 {doc.version} · 生效于 {doc.effective_at.slice(0, 10)}
        </p>
      </header>
      <MarkdownBody source={doc.markdown} />
      {/* JSON-LD 用 JSON.stringify 生成，转义 "<" 防止提前闭合 script。 */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
    </article>
  );
}
