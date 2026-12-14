// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "users", section: "auth", title: "注册与登录", desc: "开放注册、验证码登录、密码策略与协议。" }}
    />
  );
}
