// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "permissions", section: "login", title: "人机验证", desc: "验证码与登录防护。" }}
    />
  );
}
