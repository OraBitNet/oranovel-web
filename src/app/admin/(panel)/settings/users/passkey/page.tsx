// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "users", section: "passkey", title: "通行密钥", desc: "指纹、面容或设备 PIN 登录。RP ID 必须与站点域名一致。" }}
    />
  );
}
