import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthStage } from "@/components/site/auth/auth-stage";
import { LoginCard } from "@/components/site/auth/login-card";
import { loadAuthOptions } from "@/lib/api/auth-options";
import { safeNext, withNext } from "@/lib/auth-redirect";

export const metadata: Metadata = {
  title: "登录",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<{ tab?: string; next?: string; ref?: string; tfa?: string }>;

/**
 * 登录页。
 *
 * 旧的「登录 / 注册」标签页通过 ?tab=signup 表示注册，现在两者是独立路由；
 * 带这个参数的老链接与书签直接跳到 /signup，并保留回跳目标。
 *
 * ref 必须一起搬过去：历史推广链接与用户已发出的邀请链接都是
 * /sign?tab=signup&ref=xxx 的形状，丢掉 ref 等于把这些归因全部作废。
 */
export default async function SignPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (sp.tab === "signup") {
    const ref = typeof sp.ref === "string" ? sp.ref.trim().slice(0, 64) : "";
    const query = new URLSearchParams();
    if (next && next !== "/") query.set("next", next);
    if (ref) query.set("ref", ref);
    const suffix = query.toString();
    redirect(suffix ? `/signup?${suffix}` : "/signup");
  }

  const options = await loadAuthOptions();
  // 第三方回调在需要两步验证时会带 ?tfa= 回来，直接落在验证码步骤。
  const tfaTicket = typeof sp.tfa === "string" ? sp.tfa.trim().slice(0, 128) : "";

  return (
    <AuthStage
      label="登录"
      switchPrompt="没有账号？"
      switchLabel="注册"
      switchHref={withNext("/signup", next)}
      termsHref={options.register.agreement_url}
      privacyHref={options.register.privacy_url}
    >
      <LoginCard options={options} next={next} tfaTicket={tfaTicket} />
    </AuthStage>
  );
}
