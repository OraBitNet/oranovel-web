import type { Metadata } from "next";

import { AuthStage } from "@/components/site/auth/auth-stage";
import { ResetPasswordCard } from "@/components/site/auth/reset-password-card";
import { loadAuthOptions } from "@/lib/api/auth-options";

export const metadata: Metadata = {
  title: "重置密码",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<{ token?: string }>;

/**
 * 重置密码页。
 *
 * 令牌来自邮件链接，这里只负责把它交给客户端卡片去做校验与提交。
 * 不做服务端预检：预检请求会消耗一次限流配额，而令牌本来就是
 * 「谁拿到谁能用」，多一次请求没有安全收益。
 */
export default async function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const options = await loadAuthOptions();

  return (
    <AuthStage
      label="重置密码"
      switchPrompt="想起来了？"
      switchLabel="登录"
      switchHref="/sign"
      termsHref={options.register.agreement_url}
      privacyHref={options.register.privacy_url}
    >
      <ResetPasswordCard
        token={typeof sp.token === "string" ? sp.token : ""}
        passwordMin={options.register.password_min}
        passwordMax={options.register.password_max}
      />
    </AuthStage>
  );
}
