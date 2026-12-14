// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "forum", section: "reward", title: "积分与经验", desc: "发帖与互动的积分奖励。" }}
    />
  );
}
