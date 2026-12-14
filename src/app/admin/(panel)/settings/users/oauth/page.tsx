// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "users", section: "oauth", title: "第三方登录", desc: "GitHub、Gitee、QQ 与 Google 的客户端凭据。" }}
    />
  );
}
