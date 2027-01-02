"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FingerprintPattern, Trash2 } from "lucide-react";

import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { Dialog, DialogContent } from "@/components/uiora/dialog/dialog";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { Input } from "@/components/uiora/input/input";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { ApiError } from "@/lib/api/client";
import { request } from "@/lib/api/client";
import { timeText } from "@/lib/site";
import { useAppToast } from "@/lib/toast/app-toast";
import { registerPasskey, usePasskeySupported } from "../auth/passkey";
import shared from "./settings.module.css";
import styles from "./passkey.module.css";

interface PasskeyItem {
  id: number;
  label: string;
  created_at: string;
  last_used_at?: string | null;
  backup_state: boolean;
}

/** 前台请求并把信封拆开。绑定相关端点只在这一个组件里用。 */
async function siteRequest<T>(path: string): Promise<T> {
  const envelope = await request<T>(path, { site: true });
  return envelope.data;
}

/**
 * 已绑定的通行密钥。
 *
 * 页面上只留一行状态、已绑定的列表与「绑定设备」入口；命名与注册在弹窗里
 * 完成。WebAuthn 注册会唤起系统的指纹 / 面容面板，本身就是一次模态操作，
 * 再把它展开在设置页里没有意义。
 *
 * 只在浏览器真正支持 WebAuthn 时显示「绑定」入口：在不支持的浏览器上
 * 放一个按钮，点下去只会得到一句「不支持」，不如干脆不给。
 *
 * 解绑不需要二次确认弹窗：通行密钥不是唯一凭据（账号还有密码/邮箱验证码），
 * 误删也能立刻重新绑定。
 */
export function PasskeyManager() {
  const router = useRouter();
  const toast = useAppToast();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [bindError, setBindError] = useState("");
  // 能力检测由 useSyncExternalStore 在挂载后切换，服务端恒为 false。
  const supported = usePasskeySupported();

  const list = useQuery({
    queryKey: ["passkeys"],
    queryFn: () => siteRequest<{ items: PasskeyItem[] }>("/user/me/passkey"),
    enabled: supported,
  });

  const bind = useMutation({
    mutationFn: (name: string) => registerPasskey(name),
    onSuccess: () => {
      setBindError("");
      setLabel("");
      setOpen(false);
      toast.success("通行密钥已绑定，下次可以直接用它登录。");
      void list.refetch();
      router.refresh();
    },
    onError: (err) => {
      const message = err instanceof ApiError ? err.message : (err as Error).message || "绑定失败";
      // 用户主动取消是正常操作，不当作错误展示。
      //
      // 与登录页同一套判定：只认 DOMException 的真实取消名。按文案匹配
      // 会把「通行密钥注册失败」这类服务端错误一起吞掉，界面上什么都看不到。
      const cancelled =
        typeof DOMException !== "undefined" &&
        err instanceof DOMException &&
        (err.name === "NotAllowedError" || err.name === "AbortError");
      if (!cancelled) setBindError(message);
    },
  });

  const remove = useMutation({
    mutationFn: (id: number) =>
      request(`/user/me/passkey/${id}`, { method: "DELETE", site: true }),
    onSuccess: () => {
      toast.success("已解绑");
      void list.refetch();
    },
    onError: (err) => toast.apiError(err, "解绑失败，请稍后重试"),
  });

  const items = list.data?.items ?? [];

  function startBinding() {
    setBindError("");
    setOpen(true);
  }

  return (
    <>
      <div id="security-passkeys" className={shared.row}>
        <div className={shared.rowText}>
          <span className={shared.rowTitle}>通行密钥</span>
          <span className={shared.rowHint}>
            {supported
              ? "绑定后可以用指纹、面容或设备 PIN 登录，不用记密码。一台设备可以绑多把，最多 10 把。"
              : "当前浏览器不支持通行密钥（WebAuthn），换用新版 Chrome、Safari 或 Edge 即可绑定。"}
          </span>
        </div>
        {supported && items.length > 0 ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={items.length >= 10}
            onClick={startBinding}
          >
            绑定设备
          </Button>
        ) : null}
      </div>

      {supported && list.isPending ? (
        <Skeleton lines={2} label="正在载入通行密钥" />
      ) : list.isError ? (
        <Alert tone="danger" title="无法读取通行密钥">
          检查网络后刷新页面重试。
        </Alert>
      ) : items.length > 0 ? (
        <ul className={styles.deviceList}>
          {items.map((item) => (
            <li key={item.id} className={styles.device}>
              <FingerprintPattern
                size={16}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className={styles.deviceMain}>
                <span className={styles.deviceName}>{item.label || "通行密钥"}</span>
                <span className={styles.hint}>
                  绑定于 {timeText(item.created_at)}
                  {item.last_used_at ? ` · 最近使用 ${timeText(item.last_used_at)}` : " · 尚未使用"}
                </span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`解绑 ${item.label || "通行密钥"}`}
                loading={remove.isPending && remove.variables === item.id}
                onClick={() => remove.mutate(item.id)}
              >
                <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                解绑
              </Button>
            </li>
          ))}
        </ul>
      ) : supported ? (
        <EmptyState
          title="还没有通行密钥"
          description="绑定后可以使用指纹、面容或设备 PIN 登录，不用记密码。"
          icon={<FingerprintPattern size={24} strokeWidth={1.75} aria-hidden="true" />}
          action={
            <Button variant="secondary" size="sm" onClick={startBinding}>
              绑定设备
            </Button>
          }
          label="通行密钥"
        />
      ) : null}

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            setBindError("");
            setLabel("");
          }
        }}
      >
        <DialogContent
          title="绑定通行密钥"
          description="给这台设备起个名字，便于在列表里区分。"
        >
          <form
            className={styles.form}
            onSubmit={(event) => {
              event.preventDefault();
              bind.mutate(label.trim() || "通行密钥");
            }}
          >
            {bindError ? (
              <Alert tone="danger" title="绑定未完成">
                {bindError}
              </Alert>
            ) : null}
            <Input
              label="设备名称"
              description="例如「MacBook 指纹」「iPhone 面容」。"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              maxLength={60}
              placeholder="这台设备"
            />
            <div className={styles.actions}>
              <Button type="submit" loading={bind.isPending}>
                绑定这台设备
              </Button>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                取消
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default PasskeyManager;
