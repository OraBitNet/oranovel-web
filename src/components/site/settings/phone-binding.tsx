"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Smartphone } from "lucide-react";

import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { useAppToast } from "@/lib/toast/app-toast";
import {
  PhoneCodeDialog,
  type PhoneDialogMode,
  type SmsCapability,
} from "./phone-code-dialog";
import { maskPhone } from "./phone-mask";
import styles from "./phone-binding.module.css";

/**
 * 手机号绑定。
 *
 * 手机号既是登录凭据，也是纯手机号账号的找回路径，因此放在设置里，
 * 与通行密钥、第三方登录同级。
 *
 * 页面上只留一行状态与入口：绑定、换绑、解绑都是低频且需要短信确认的动作，
 * 具体流程在 /settings/connections 的弹窗里完成（见 PhoneCodeDialog）。
 * 是否可用只看 `sms.enabled`，与「允许手机号登录」开关无关。
 */
export function PhoneBinding({
  phone,
  verified,
  sms,
}: {
  phone: string;
  /** 服务端记录的 phone_verified_at 是否非空。 */
  verified: boolean;
  sms: SmsCapability;
}) {
  const router = useRouter();
  const toast = useAppToast();
  const [mode, setMode] = useState<PhoneDialogMode>("bind");
  const [open, setOpen] = useState(false);
  // 每次打开换一个 key：关闭动画期间保留上一次的内容，下一次打开重新挂载并清空状态。
  const [session, setSession] = useState(0);

  function start(next: PhoneDialogMode) {
    setMode(next);
    setSession((value) => value + 1);
    setOpen(true);
  }

  return (
    <div className={styles.wrap}>
      <div id="connection-phone" className={styles.row}>
        <Smartphone size={16} strokeWidth={1.75} aria-hidden="true" className={styles.mark} />
        <span className={styles.main}>
          {phone ? (
            maskPhone(phone)
          ) : (
            <Badge tone="neutral" size="sm">
              未绑定
            </Badge>
          )}
        </span>
        {phone ? (
          <Badge tone={verified ? "success" : "neutral"} size="sm">
            {verified ? "已验证" : "未验证"}
          </Badge>
        ) : null}
        {sms.enabled ? (
          phone ? (
            <>
              <Button variant="secondary" size="sm" onClick={() => start("change")}>
                更换
              </Button>
              <Button variant="ghost" size="sm" onClick={() => start("unbind")}>
                解绑
              </Button>
            </>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => start("bind")}>
              绑定
            </Button>
          )
        ) : null}
      </div>

      <PhoneCodeDialog
        key={session}
        open={open}
        mode={mode}
        phone={phone}
        sms={sms}
        onOpenChange={setOpen}
        onDone={(message) => {
          setOpen(false);
          toast.success(message);
          router.refresh();
        }}
      />
    </div>
  );
}

export default PhoneBinding;
