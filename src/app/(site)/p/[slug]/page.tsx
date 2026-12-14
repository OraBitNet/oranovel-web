import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { MarkdownBody } from "@/components/site/markdown/markdown-body";
import { getContentPage } from "@/lib/api/catalog";
import { siteUrl } from "@/lib/site";

import styles from "@/components/site/content-page.module.css";

// 公告兼顾时效性与爬虫成本（§5.5）。
export const revalidate = 60;

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const result = await getContentPage(slug);
  if (result.state !== "ok") return { title: "内容不存在" };

  const page = result.data;
  const url = `${siteUrl()}/p/${page.slug}`;
  const title = page.seo_title || page.title;
  const description = page.seo_description || page.excerpt || undefined;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      url,
      title,
      description,
      publishedTime: page.published_at,
      modifiedTime: page.published_at,
    },
  };
}

export default async function ContentPage({ params }: Params) {
  const { slug } = await params;
  const result = await getContentPage(slug);
  // 后端不可用时抛错交给 error.tsx；只有「确实没有这个 slug」才 404。
  if (result.state === "unavailable") throw new Error("content-unavailable");
  if (result.state === "missing") notFound();

  const page = result.data;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: page.title,
    description: page.excerpt || undefined,
    url: `${siteUrl()}/p/${page.slug}`,
    inLanguage: "zh-CN",
    datePublished: page.published_at,
    dateModified: page.published_at,
  };

  return (
    <article className={styles.article}>
      <header className={styles.head}>
        <h1 className={styles.title}>{page.title}</h1>
        <p className={styles.meta}>
          版本 {page.version} · 发布于 {page.published_at.slice(0, 10)}
        </p>
      </header>
      <MarkdownBody source={page.body} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
    </article>
  );
}
