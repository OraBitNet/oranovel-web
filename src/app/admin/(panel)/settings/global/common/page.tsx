// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "global", section: "common", title: "站点信息", desc: "站点名称、地址、时区与展示开关。" }}
    />
  );
}
