import type { Metadata } from "next";

import { AuthStage } from "@/components/site/auth/auth-stage";
import { OAuthConsentCard } from "@/components/site/auth/oauth-consent-card";

export const metadata: Metadata = {
  title: "确认授权",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<{ token?: string; next?: string }>;

/**
 * 第三方首次登录的协议确认页。
 *
 * 后端在 OAuth 回调里发现「本站没有这个账号」时不建号，而是发一个一次性的
 * consent_token 并把浏览器跳到这里。用户主动勾选同意后，才由 complete
 * 接口消费凭证并建号。
 *
 * 这个页面是 Server Component 外壳 + 客户端卡片：校验与提交都在客户端完成，
 * 因为需要随用户操作改变状态；页面本身不需要任何数据预取。
 */
export default async function OAuthConsentPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token.trim() : "";

  return (
    <AuthStage
      label="确认授权"
      switchPrompt="已有账号？"
      switchLabel="返回登录"
      switchHref="/sign"
    >
      <OAuthConsentCard token={token} />
    </AuthStage>
  );
}
