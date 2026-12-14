import type { MetadataRoute } from "next";
import { getContentPages, getNovels } from "@/lib/api/catalog";
import { siteUrl } from "@/lib/site";

// 站点地图：首页、书库、协议页、已发布公告，以及所有公开作品的详情页。
// 章节页不进 sitemap（付费章节不索引，免费章节可被详情页的目录覆盖）。
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const entries: MetadataRoute.Sitemap = [
    { url: base, changeFrequency: "hourly", priority: 1 },
    { url: `${base}/books`, changeFrequency: "hourly", priority: 0.8 },
    { url: `${base}/leaderboards`, changeFrequency: "daily", priority: 0.6 },
    { url: `${base}/lists`, changeFrequency: "daily", priority: 0.5 },
    { url: `${base}/vip`, changeFrequency: "weekly", priority: 0.5 },
    // 协议页恒存在（文本随二进制发布），因此可以无条件进 sitemap。
    { url: `${base}/terms`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${base}/privacy`, changeFrequency: "monthly", priority: 0.4 },
  ];

  // 公告只在取数成功时加入：后端不可用不应产出「指向 404 的地图」。
  const pages = await getContentPages("announcement").catch(() => null);
  if (pages?.state === "ok") {
    for (const item of pages.data.items) {
      entries.push({
        url: `${base}/p/${item.slug}`,
        lastModified: item.published_at,
        changeFrequency: "monthly",
        priority: 0.4,
      });
    }
  }

  // 逐页拉取作品列表，最多 20 页（240 部），避免构建期无限翻页。
  for (let page = 1; page <= 20; page++) {
    const res = await getNovels({ page, page_size: 60 }).catch(() => null);
    if (!res || res.items.length === 0) break;
    for (const book of res.items) {
      entries.push({
        url: `${base}/books/${book.id}`,
        lastModified: book.latest_published_at ?? undefined,
        changeFrequency: "daily",
        priority: 0.7,
      });
    }
    if (page * res.page_size >= res.total) break;
  }
  return entries;
}
