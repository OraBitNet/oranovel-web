// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "permissions", section: "attachment", title: "附件", desc: "附件类型、大小与存储。" }}
    />
  );
}
