// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "global", section: "email", title: "邮件", desc: "SMTP 发信配置。" }}
    />
  );
}
