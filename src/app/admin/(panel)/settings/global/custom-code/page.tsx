// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "global", section: "custom-code", title: "自定义代码", desc: "页头/页脚注入与自定义 CSS。" }}
    />
  );
}
