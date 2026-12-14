import type { Metadata } from "next";

import { AuthStage } from "@/components/site/auth/auth-stage";
import { SignupCard } from "@/components/site/auth/signup-card";
import { loadAuthOptions } from "@/lib/api/auth-options";
import { safeNext, withNext } from "@/lib/auth-redirect";

export const metadata: Metadata = {
  title: "注册",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<{ next?: string; ref?: string }>;

/**
 * 注册页。是否需要邮箱验证码由服务端的 register.verify 决定。
 *
 * 推广码不在这里落 Cookie：Cookies 在 Server Component 里只读，写不了。
 * 归因靠站点外壳的 ReferralCapture 在落地页完成，这里只做两件事：
 * 把 URL 里的 ref 预填进输入框（让读者看得见自己被谁邀请），
 * 以及把「注册页推广码是否出现/必填」交给服务端 options 决定。
 */
export default async function SignupPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const options = await loadAuthOptions();
  // 推广码原样透传：来源可能是 /signup?ref=xxx，也可能是登录页带过来的
  // （?tab=signup 的老链接会先跳到这里）。它只在注册成功后由后端绑定。
  const ref = typeof sp.ref === "string" ? sp.ref.trim().slice(0, 64) : "";

  return (
    <AuthStage
      label="注册"
      switchPrompt="已有账号？"
      switchLabel="登录"
      switchHref={withNext("/sign", next)}
      termsHref={options.register.agreement_url}
      privacyHref={options.register.privacy_url}
    >
      <SignupCard options={options} next={next} refCode={ref} />
    </AuthStage>
  );
}
