// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "payment", section: "recharge", title: "余额充值", desc: "充值档位与赠送规则。" }}
    />
  );
}
