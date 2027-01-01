"use client";

import { FingerprintPattern } from "lucide-react";

import { Button } from "@/components/uiora/button/button";
import { oauthStartURL, type AuthOptions } from "@/lib/api/site";
import { knownProviders, providerLabel, providerMark } from "./provider-marks";
import { usePasskeySupported } from "./passkey";
import styles from "./auth-card.module.css";

/**
 * 邮箱以外的登录方式。
 *
 * 每一项都由服务端 options 决定是否出现：没配 SMTP 就没有验证码，
 * 没配 OAuth 就没有第三方按钮，浏览器不支持 WebAuthn 就没有通行密钥。
 * 一个都不满足时整块不渲染，而不是留一片空白。
 */
export function OtherSignIn({
  options,
  next,
  busy,
  onPasskey,
  onPassword,
  onForgot,
}: {
  options: AuthOptions;
  next: string;
  busy: string | null;
  /** 省略时不出通行密钥入口：注册页就是这样，绑定钥匙需要先有账号。 */
  onPasskey?: () => void;
  onPassword?: () => void;
  onForgot?: () => void;
}) {
  // 服务端与首帧恒为 false，挂载后再切换：直接判断浏览器能力会让
  // 服务端与客户端的输出不一致，触发 hydration 失败并整页重渲染。
  const supported = usePasskeySupported();
  const providers = knownProviders(options.providers);
  const showPasskey = !!onPasskey && options.passkey.enabled && supported;
  const hasAlternatives = providers.length > 0 || showPasskey || onPassword || onForgot;

  if (!hasAlternatives) return null;

  return (
    <div className={styles.alternatives}>
      {showPasskey || providers.length > 0 ? (
        <>
          <div className={styles.divider}>或</div>
          <div className={styles.sso} role="group" aria-label="其它登录方式">
            {showPasskey ? (
              <Button
                type="button"
                variant="secondary"
                className={styles.wide}
                loading={busy === "passkey"}
                onClick={onPasskey}
              >
                <FingerprintPattern size={16} strokeWidth={1.75} aria-hidden="true" />
                通行密钥
              </Button>
            ) : null}
            {providers.length > 0 ? (
              <div className={styles.ssoGrid} role="group" aria-label="第三方登录">
                {providers.map((p) => (
                  // 用链接而不是按钮：整页要跳到第三方授权页，按钮 + router.push
                  // 会丢掉浏览器「在新标签打开」等原生行为。
                  <a key={p} href={oauthStartURL(p, next)} className={styles.ssoLink}>
                    {providerMark(p)}
                    {providerLabel(p)}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </>
      ) : null}
      <div className={styles.secondaryActions}>
        {onPassword ? (
          <button type="button" className={styles.textButton} onClick={onPassword}>
            改用密码登录
          </button>
        ) : null}
        {onForgot ? (
          <button type="button" className={styles.textButton} onClick={onForgot}>
            忘记密码
          </button>
        ) : null}
      </div>
    </div>
  );
}
