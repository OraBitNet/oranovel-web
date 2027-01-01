"use client";

import { useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Smartphone } from "lucide-react";

import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { Dialog, DialogContent } from "@/components/uiora/dialog/dialog";
import { Input } from "@/components/uiora/input/input";
import { OtpInput } from "@/components/uiora/blocks/otp-input/otp-input";
import { ApiError } from "@/lib/api/client";
import { siteAccountApi } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import { ResendLabel, useCountdown } from "../auth/auth-primitives";
import { maskPhone } from "./phone-mask";
import styles from "./phone-binding.module.css";

export type PhoneDialogMode = "bind" | "change" | "unbind";

/** 短信能力：cooldown 与 ttl 都来自 `/user/auth/options`，不在前端写死。 */
export interface SmsCapability {
  enabled: boolean;
  cooldown: number;
  ttl_minutes: number;
}

const DONE_TEXT: Record<PhoneDialogMode, string> = {
  bind: "手机号已绑定",
  change: "手机号已更换",
  unbind: "手机号已解绑",
};

const TITLE: Record<PhoneDialogMode, string> = {
  bind: "绑定手机号",
  change: "更换手机号",
  unbind: "解绑手机号",
};

/**
 * 手机号的绑定、换绑与解绑弹窗。
 *
 * 三种模式共用同一套「发码 → 六位码自动提交」的机制：
 *   bind   → 新号码验证；
 *   change → 先验证当前号码（第一步），再验证新号码（第二步）；
 *   unbind → 验证当前号码后解绑。
 *
 * 服务端的旧码错误（old_code_*）会把流程退回第一步，其余错误贴在对应字段上；
 * 倒计时与服务端 `code_cooldown` 的 `retry_after` 对齐，避免「按钮能点但必然 429」。
 *
 * 状态全在组件内、由父组件用 key 重新挂载来清空：关闭动画期间内容保持不变。
 */
export function PhoneCodeDialog({
  open,
  mode,
  phone,
  sms,
  onOpenChange,
  onDone,
}: {
  open: boolean;
  mode: PhoneDialogMode;
  /** 当前已绑定的号码；bind 模式下为空串。 */
  phone: string;
  sms: SmsCapability;
  onOpenChange: (open: boolean) => void;
  /** 成功回调：参数是后端 envelope.message。 */
  onDone: (message: string) => void;
}) {
  const toast = useAppToast();
  const reduce = useReducedMotion() ?? false;

  // change 先验当前号码；bind 与 unbind 直接进入「新/当前号码」这一步。
  const [stage, setStage] = useState<"current" | "new">(mode === "change" ? "current" : "new");
  const [newPhone, setNewPhone] = useState("");
  const [newCode, setNewCode] = useState("");
  const [currentCode, setCurrentCode] = useState("");
  const [newSent, setNewSent] = useState(false);
  const [currentSent, setCurrentSent] = useState(false);
  const [newError, setNewError] = useState("");
  const [newCodeError, setNewCodeError] = useState("");
  const [currentCodeError, setCurrentCodeError] = useState("");
  const [blockError, setBlockError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<null | "send" | "submit">(null);

  const currentCountdown = useCountdown(sms.cooldown, currentSent);
  const newCountdown = useCountdown(sms.cooldown, newSent);
  const currentCodeRef = useRef<HTMLDivElement>(null);
  const newCodeRef = useRef<HTMLDivElement>(null);

  const newValid = /^1[3-9]\d{9}$/.test(newPhone.trim());
  const changeToNew = mode === "change" && stage === "new";

  const description =
    mode === "bind"
      ? `验证码会发送到新号码，${sms.ttl_minutes} 分钟内有效。`
      : mode === "unbind"
        ? "解绑后不能用该手机号登录，也不能用它找回账号。"
        : stage === "current"
          ? `先验证当前手机号 ${maskPhone(phone)}，确认是你本人操作。`
          : "填写新手机号，并把它验证一次。";

  function focusCode(ref: React.RefObject<HTMLDivElement | null>) {
    window.setTimeout(() => ref.current?.querySelector("input")?.focus(), 40);
  }

  function applyError(err: unknown, target: "current" | "new") {
    if (!(err instanceof ApiError)) {
      setBlockError((err as Error)?.message || "操作失败，请稍后重试");
      return;
    }
    switch (err.code) {
      case "invalid_phone":
      case "phone_taken":
      case "phone_unchanged":
        setNewError(err.message);
        return;
      case "code_missing":
      case "code_expired":
      case "invalid_code":
        if (target === "current") {
          setCurrentCode("");
          setCurrentCodeError(err.message);
          focusCode(currentCodeRef);
        } else {
          setNewCode("");
          setNewCodeError(err.message);
          focusCode(newCodeRef);
        }
        return;
      case "old_code_required":
      case "old_code_missing":
      case "old_code_expired":
      case "old_code_invalid":
        // 旧号这一关没过：退回第一步，让用户重新获取当前号码的验证码。
        setStage("current");
        setCurrentSent(false);
        setCurrentCode("");
        setNotice("");
        currentCountdown.stop();
        setCurrentCodeError(err.message);
        focusCode(currentCodeRef);
        return;
      case "code_cooldown": {
        const retry = Number(err.details?.retry_after);
        if (Number.isFinite(retry) && retry > 0) {
          (target === "current" ? currentCountdown : newCountdown).start(retry);
        }
        // 还没发出过码时错误行没地方显示，落到弹窗顶部的 Alert；
        // 重发失败时贴回已展开的验证码输入框。
        if (target === "current") {
          if (currentSent) setCurrentCodeError(err.message);
          else setBlockError(err.message);
        } else if (newSent) {
          setNewCodeError(err.message);
        } else {
          setNewError(err.message);
        }
        return;
      }
      case "phone_missing":
      case "sms_disabled":
        setBlockError(err.message);
        return;
      default:
        toast.apiError(err);
    }
  }

  async function send(target: "current" | "new") {
    if (busy) return;
    if (target === "new" && !newValid) return;
    setBusy("send");
    setBlockError("");
    setNotice("");
    if (target === "current") setCurrentCodeError("");
    else {
      setNewError("");
      setNewCodeError("");
    }
    try {
      const res =
        target === "current"
          ? await siteAccountApi.sendCurrentPhoneCode()
          : await siteAccountApi.sendPhoneCode(newPhone.trim());
      const cooldown = res.data.cooldown > 0 ? res.data.cooldown : sms.cooldown;
      const to = target === "current" ? maskPhone(phone) : maskPhone(newPhone.trim());
      if (target === "current") {
        setCurrentSent(true);
        setCurrentCode("");
        currentCountdown.start(cooldown);
        focusCode(currentCodeRef);
      } else {
        setNewSent(true);
        setNewCode("");
        newCountdown.start(cooldown);
        focusCode(newCodeRef);
      }
      setNotice(`验证码已发送至 ${to}`);
    } catch (err) {
      applyError(err, target);
    } finally {
      setBusy(null);
    }
  }

  async function submit(code: string) {
    if (busy) return;
    if (code.length !== 6) {
      if (mode === "unbind") setCurrentCodeError("请填满六位验证码。");
      else setNewCodeError("请填满六位验证码。");
      return;
    }
    setBusy("submit");
    setBlockError("");
    setNotice("");
    try {
      const res =
        mode === "unbind"
          ? await siteAccountApi.unbindPhone(code)
          : mode === "bind"
            ? await siteAccountApi.bindPhone(newPhone.trim(), code)
            : await siteAccountApi.bindPhone(newPhone.trim(), code, currentCode);
      onDone(res.message || DONE_TEXT[mode]);
    } catch (err) {
      // 解绑的验证码在当前号码那一块，错误要贴回它，而不是新号码的输入框。
      applyError(err, mode === "unbind" ? "current" : "new");
    } finally {
      setBusy(null);
    }
  }

  /** 当前号码验证块：换绑第一步（下一步）与解绑（直接提交）共用。 */
  function renderCurrentCodeStep() {
    return (
      <>
        <div className={styles.target}>
          <Smartphone size={16} strokeWidth={1.75} aria-hidden="true" className={styles.mark} />
          <span className={styles.targetMain}>{maskPhone(phone)}</span>
          {!currentSent ? (
            <Button
              variant="secondary"
              size="sm"
              loading={busy === "send"}
              onClick={() => void send("current")}
            >
              发送验证码
            </Button>
          ) : null}
        </div>

        {currentSent ? (
          <>
            <div ref={currentCodeRef}>
              <OtpInput
                label="当前手机号验证码"
                value={currentCode}
                error={currentCodeError}
                autoFocus
                disabled={busy !== null}
                onChange={(value) => {
                  setCurrentCode(value);
                  if (currentCodeError) setCurrentCodeError("");
                  if (value.length === 6 && !busy) {
                    if (mode === "unbind") void submit(value);
                    else {
                      setNotice("");
                      setStage("new");
                    }
                  }
                }}
              />
            </div>
            {mode === "change" ? (
              <div className={styles.actions}>
                <Button
                  type="button"
                  disabled={currentCode.length < 6}
                  onClick={() => {
                    setNotice("");
                    setStage("new");
                  }}
                >
                  下一步
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-disabled={currentCountdown.left > 0 || busy === "send" || undefined}
                  onClick={() => {
                    if (currentCountdown.left > 0 || busy === "send") return;
                    void send("current");
                  }}
                >
                  <ResendLabel seconds={currentCountdown.left} reduce={reduce} />
                </Button>
              </div>
            ) : (
              <div className={styles.actions}>
                <Button
                  type="button"
                  loading={busy === "submit"}
                  disabled={currentCode.length < 6}
                  onClick={() => void submit(currentCode)}
                >
                  确认解绑
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-disabled={currentCountdown.left > 0 || busy === "send" || undefined}
                  onClick={() => {
                    if (currentCountdown.left > 0 || busy === "send") return;
                    void send("current");
                  }}
                >
                  <ResendLabel seconds={currentCountdown.left} reduce={reduce} />
                </Button>
              </div>
            )}
          </>
        ) : null}

        {notice ? (
          <p className={styles.notice} role="status">
            {notice}
          </p>
        ) : null}
      </>
    );
  }

  /** 新号码验证块：首次绑定与换绑第二步共用。 */
  function renderNewPhoneStep() {
    return (
      <>
        <Input
          label="新手机号"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="13800000000"
          maxLength={11}
          value={newPhone}
          readOnly={busy !== null}
          disabled={busy === "submit"}
          error={newError || (newPhone !== "" && !newValid ? "请填写 11 位手机号。" : "")}
          onChange={(event) => {
            setNewPhone(event.target.value.replace(/\D/g, ""));
            setNewSent(false);
            setNewCode("");
            setNewCodeError("");
            setNotice("");
            if (newError) setNewError("");
          }}
        />

        {newSent ? (
          <>
            <div ref={newCodeRef}>
              <OtpInput
                label="新手机号验证码"
                value={newCode}
                error={newCodeError}
                autoFocus
                disabled={busy !== null}
                onChange={(value) => {
                  setNewCode(value);
                  if (newCodeError) setNewCodeError("");
                  if (value.length === 6 && !busy) void submit(value);
                }}
              />
            </div>
            <div className={styles.actions}>
              <Button
                type="button"
                loading={busy === "submit"}
                disabled={newCode.length < 6}
                onClick={() => void submit(newCode)}
              >
                {mode === "change" ? "确认更换" : "确认绑定"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-disabled={newCountdown.left > 0 || busy === "send" || undefined}
                onClick={() => {
                  if (newCountdown.left > 0 || busy === "send") return;
                  void send("new");
                }}
              >
                <ResendLabel seconds={newCountdown.left} reduce={reduce} />
              </Button>
              {mode === "change" ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setNotice("");
                    setStage("current");
                  }}
                >
                  上一步
                </Button>
              ) : null}
            </div>
          </>
        ) : (
          <div className={styles.actions}>
            <Button
              type="button"
              loading={busy === "send"}
              disabled={!newValid}
              onClick={() => void send("new")}
            >
              发送验证码
            </Button>
          </div>
        )}

        {notice ? (
          <p className={styles.notice} role="status">
            {notice}
          </p>
        ) : null}
      </>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // 提交中不允许关闭：请求已经发出，关掉弹窗只会让用户不知道结果。
        if (!next && busy) return;
        onOpenChange(next);
      }}
    >
      <DialogContent title={TITLE[mode]} description={description}>
        <div className={styles.form}>
          {blockError ? (
            <Alert tone="danger" title="操作未完成">
              {blockError}
            </Alert>
          ) : null}

          {mode === "unbind" || (mode === "change" && stage === "current")
            ? renderCurrentCodeStep()
            : renderNewPhoneStep()}

          {changeToNew && !newSent && notice === "" ? (
            <p className={styles.notice}>新号码会收到一条验证码，用它完成换绑。</p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default PhoneCodeDialog;
