// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "users", section: "sms", title: "短信接口", desc: "手机号验证码登录、注册与绑定短信。" }}
    />
  );
}
