// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "forum", section: "engagement", title: "互动", desc: "评分、收藏与点赞规则。" }}
    />
  );
}
