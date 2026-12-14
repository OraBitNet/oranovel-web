// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "novel", section: "delete-policy", title: "作品删除策略", desc: "删除冷却时长、到期处理方式与永久删除的清理范围。" }}
    />
  );
}
