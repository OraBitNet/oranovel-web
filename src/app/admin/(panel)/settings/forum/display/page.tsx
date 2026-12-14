// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "forum", section: "display", title: "显示与访问", desc: "版块显示与访问门槛。" }}
    />
  );
}
