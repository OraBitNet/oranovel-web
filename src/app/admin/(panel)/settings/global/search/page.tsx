// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "global", section: "search", title: "搜索", desc: "站内搜索开关与高亮。" }}
    />
  );
}
