// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "payment", section: "withdrawal", title: "提现策略", desc: "提现门槛、费率与开放日。" }}
    />
  );
}
