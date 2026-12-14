import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // 后台、账户、搜索与支付页不应进索引：要么无内容，要么是私有数据。
        disallow: [
          "/admin",
          "/me",
          "/messages",
          "/search",
          "/pay/",
          "/sign",
          "/signup",
          "/recharge",
          "/studio",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
