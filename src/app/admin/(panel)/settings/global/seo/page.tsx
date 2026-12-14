// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "global", section: "seo", title: "SEO 优化", desc: "标题模板、默认描述、sitemap 与结构化数据。" }}
    />
  );
}
