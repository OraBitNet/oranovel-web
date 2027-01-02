"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { ApiError } from "@/lib/api/client";
import { oauthBindURL, siteAccountApi, type AuthOptions } from "@/lib/api/site";
import { knownProviders, providerLabel, providerMark } from "../auth/provider-marks";
import styles from "./sso-bindings.module.css";

/**
 * 第三方账号绑定。
 *
 * 「绑定」与「解绑」走两条不同的链接，这是有意的：
 *   解绑  → DELETE /user/me/oauth/:provider（一直存在）
 *   绑定  → GET /user/auth/oauth/:provider/bind（新增，带会话）
 * 登录页用的 /start 不能拿来绑定：它的回调不看会话，FindBinding 命中就
 * 直接签发那个账号的会话，已登录用户点下去会被静默切换成第三方账号对应的
 * 用户。那是一个能把人登成别人的缺陷，所以绑定必须走单独的入口。
 *
 * 授权要离开本站去第三方页面，所以用 <a href> 而不是 button + router.push：
 * 这样保留「在新标签打开」等原生行为，与登录页的 other-sign-in.tsx 一致。
 */
export function SsoBindings({ options }: { options: AuthOptions }) {
  const router = useRouter();
  const providers = knownProviders(options.providers);

  const bindings = useQuery({
    queryKey: ["oauth-bindings"],
    queryFn: () => siteAccountApi.oauthBindings(),
  });

  // 一个平台都没配时整块不渲染，不留一片空白。
  if (providers.length === 0) return null;

  const bound = new Set(bindings.data?.items ?? []);

  return (
    <div id="connection-sso" className={styles.wrap}>
      {bindings.isPending ? (
        <Skeleton lines={2} label="正在载入绑定状态" />
      ) : bindings.isError ? (
        <Alert tone="danger" title="无法读取第三方绑定">
          绑定状态暂时不可用，请稍后刷新页面重试。
        </Alert>
      ) : (
        <ul className={styles.rows}>
          {providers.map((provider) => {
            const isBound = bound.has(provider);
            return (
              <li key={provider} className={styles.row}>
                <span className={styles.mark}>{providerMark(provider)}</span>
                <span className={styles.name}>{providerLabel(provider)}</span>
                {isBound ? (
                  <>
                    <Badge tone="success" size="sm">
                      已绑定
                    </Badge>
                    <UnbindButton
                      provider={provider}
                      onDone={() => {
                        void bindings.refetch();
                        router.refresh();
                      }}
                    />
                  </>
                ) : (
                  <>
                    <Badge tone="neutral" size="sm">
                      未绑定
                    </Badge>
                    <Button asChild variant="secondary" size="sm">
                      <a href={oauthBindURL(provider, "/settings/connections")}>绑定</a>
                    </Button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * 解绑按钮。
 *
 * 用 ConfirmMorph 而不是弹窗：后果一句话说得清（随时能重新绑定），
 * uiora 的规则是这种场景就地确认，别为每个删除动作都开一个模态。
 * tone="neutral" 而不是 danger：这是可逆操作，不是破坏性操作。
 */
function UnbindButton({ provider, onDone }: { provider: string; onDone: () => void }) {
  return (
    <ConfirmMorph
      label="解除绑定"
      prompt={`解除 ${providerLabel(provider)} 绑定？`}
      confirmLabel="解除"
      cancelLabel="取消"
      doneLabel="已解除"
      errorLabel="解绑失败"
      tone="neutral"
      onConfirm={async () => {
        try {
          await siteAccountApi.oauthUnbind(provider);
          onDone();
        } catch (err) {
          throw err instanceof ApiError ? err : new Error("解绑失败，请稍后重试");
        }
      }}
    />
  );
}
