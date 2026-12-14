// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "global", section: "storage", title: "对象存储", desc: "本地磁盘或 S3 兼容存储的端点、桶与访问前缀。改完即时生效。" }}
    />
  );
}
