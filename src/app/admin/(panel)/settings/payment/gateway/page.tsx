// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "payment", section: "gateway", title: "收款接口", desc: "微信、支付宝与模拟网关。" }}
    />
  );
}
