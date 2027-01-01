"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { Checkbox } from "@/components/uiora/checkbox/checkbox";
import { siteAuthApi } from "@/lib/api/site";
import { authErrorText } from "./auth-errors";
import styles from "./auth-card.module.css";

type ConsentInfo = Awaited<ReturnType<typeof siteAuthApi.oauthConsentValidate>>;

/**
 * OAuth 首次建号的协议确认卡片。
 *
 * 为什么需要这一步：第三方认证只证明用户完成了 GitHub / Gitee 等平台的
 * 身份校验，**不构成对本站用户协议与隐私政策的同意**。在回调里直接建号
 * 等于替用户表达了一个他从未做出的意思表示，举证上站不住。
 *
 * 页面加载时调用的是**非消费式**预校验：刷新、重试都不会烧掉凭证。
 * 消费只发生在点击「同意并继续」后的 complete 请求里。
 */
export function OAuthConsentCard({ token }: { token: string }) {
  const router = useRouter();
  // 没有凭证时直接进入失效态，不必先进 loading 再转——初始值就能决定。
  const [state, setState] = useState<"loading" | "ready" | "invalid">(
    token ? "loading" : "invalid",
  );
  const [info, setInfo] = useState<ConsentInfo | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    if (!token) return;
    siteAuthApi
      .oauthConsentValidate(token)
      .then((data) => {
        if (!alive.current) return;
        setInfo(data);
        setState("ready");
      })
      .catch(() => {
        if (!alive.current) return;
        setState("invalid");
      });
    return () => {
      alive.current = false;
    };
  }, [token]);

  async function submit() {
    if (busy || !agreed) return;
    setBusy(true);
    setError("");
    try {
      const result = await siteAuthApi.oauthConsentComplete(token, true);
      // 会话 Cookie 已随响应下发。用客户端路由跳转并 refresh 一次，
      // 让顶栏等 Server Component 重新按登录态渲染。
      router.replace(result.redirect || "/");
      router.refresh();
    } catch (err) {
      setBusy(false);
      setError(authErrorText(err));
    }
  }

  if (state === "loading") {
    return <p className={styles.lead}>正在校验授权信息…</p>;
  }

  if (state === "invalid") {
    return (
      <div className={styles.stack}>
        <Alert tone="danger" title="授权已失效">
          请返回登录页重新发起第三方登录。授权凭证有效期为 10 分钟，且只能使用一次。
        </Alert>
        <Button variant="secondary" className={styles.wide} onClick={() => router.replace("/sign")}>
          返回登录
        </Button>
      </div>
    );
  }

  const provider = info?.provider ? info.provider.toUpperCase() : "第三方平台";

  return (
    <div className={styles.stack}>
      <p className={styles.lead}>
        你已通过 {provider} 完成身份验证。首次登录本站需要先确认协议，之后将直接登录。
      </p>
      {info?.nickname || info?.email ? (
        <p className={styles.hint}>
          {info.nickname}
          {info.email ? ` · ${info.email}` : ""}
        </p>
      ) : null}

      <div className={styles.legalBox}>
        <p className={styles.legalLine}>
          用户协议 版本 {info?.legal.terms?.version ?? "—"}
        </p>
        <p className={styles.legalLine}>
          隐私政策 版本 {info?.legal.privacy?.version ?? "—"}
        </p>
      </div>

      <Checkbox
        label="我已阅读并同意《用户协议》与《隐私政策》"
        checked={agreed}
        onCheckedChange={(value) => setAgreed(value === true)}
        disabled={busy}
      />

      {error ? <Alert tone="danger" title="无法完成注册">{error}</Alert> : null}

      <Button className={styles.wide} onClick={submit} loading={busy} disabled={!agreed || busy}>
        同意并继续
      </Button>
      <p className={styles.hint}>
        不同意协议将无法创建账号。你可以在协议页查看完整文本。
      </p>
    </div>
  );
}
