// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "forum", section: "publishing", title: "发帖与审核", desc: "发帖权限、审核策略与限制。" }}
    />
  );
}
