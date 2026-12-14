// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "global", section: "layout", title: "显示与布局", desc: "内容宽度、卡片风格、品牌色与页脚样式。" }}
    />
  );
}
