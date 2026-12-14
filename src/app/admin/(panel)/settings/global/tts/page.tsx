// 由 scripts/gen-admin-routes.mjs 生成，请勿手改。
import SchemaRoute from "@/features/settings/SchemaRoute";

export default function Page() {
  return (
    <SchemaRoute
      schema={{ domain: "global", section: "tts", title: "听书合成", desc: "OpenAI 兼容的语音合成服务：服务地址、API Key、模型与音色。改完即时生效。" }}
    />
  );
}
