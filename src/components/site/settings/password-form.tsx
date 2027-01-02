"use client";

import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { Dialog, DialogContent } from "@/components/uiora/dialog/dialog";
import { PasswordField } from "@/components/uiora/password-field/password-field";
import {
  PasswordStrength,
  createPasswordRules,
  type PasswordStrengthMessages,
} from "@/components/uiora/password-strength/password-strength";
import { siteAccountApi } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import { authErrorText } from "../auth/auth-errors";
import styles from "./settings.module.css";

/**
 * 修改密码。
 *
 * 页面上只留一行状态与「更改密码」入口，表单在弹窗里：表单是低频动作，
 * 常驻会把整个安全分区撑长。弹窗内的错误就地显示，成功则关闭弹窗并 toast
 * 后端返回的 message。
 *
 * 新密码用 uiora 的 password-strength：强度条是建议，不是第二套策略。
 * 真正的下限仍由服务端按站点设置校验，前端只管「两次一致」这种本地规则。
 */
const RULES = createPasswordRules({
  minLength: 8,
  labels: {
    length: (min) => `至少 ${min} 个字符`,
    case: "包含大小写字母",
    number: "至少一个数字",
    symbol: "至少一个符号",
  },
});

const MESSAGES: PasswordStrengthMessages = {
  levels: { tooShort: "太短", weak: "弱", fair: "一般", good: "良好", strong: "强" },
  showPassword: "显示密码",
  meterLabel: "密码强度",
  noPassword: "尚未输入新密码",
  rulesLabel: "密码要求",
  ruleMet: "，已满足",
  ruleNotMet: "，未满足",
  remainingPrefix: "还差",
  remainingSuffix: "个",
  summary: ({ label, met, total }) => `强度：${label}，已满足 ${met} / ${total} 项要求。`,
};

export function PasswordForm() {
  const toast = useAppToast();
  const [open, setOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");

  const mismatch = confirm !== "" && confirm !== newPassword;

  const save = useMutation({
    mutationFn: () => siteAccountApi.changePassword(oldPassword, newPassword),
    onSuccess: (res) => {
      setError("");
      setOldPassword("");
      setNewPassword("");
      setConfirm("");
      setOpen(false);
      toast.success(res.message || "密码已更新");
    },
    onError: (err) => setError(authErrorText(err)),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mismatch || newPassword === "") return;
    setError("");
    save.mutate();
  }

  const canSubmit = oldPassword !== "" && newPassword !== "" && confirm === newPassword;

  return (
    <>
      <div id="security-password" className={styles.row}>
        <div className={styles.rowText}>
          <span className={styles.rowTitle}>密码</span>
          <span className={styles.rowHint}>定期更换，并避免和其他站点重复使用同一个密码。</span>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setError("");
            setOpen(true);
          }}
        >
          更改密码
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title="更改密码"
          description="修改成功后，其它设备上的登录状态不会自动失效。"
        >
          <form className={styles.form} onSubmit={submit} noValidate>
            {error ? (
              <Alert tone="danger" title="密码未更新">
                {error}
              </Alert>
            ) : null}
            <PasswordField
              label="当前密码"
              autoComplete="current-password"
              value={oldPassword}
              onChange={(event) => setOldPassword(event.target.value)}
              required
            />
            <PasswordStrength
              label="新密码"
              autoComplete="new-password"
              name="new_password"
              value={newPassword}
              rules={RULES}
              messages={MESSAGES}
              onValueChange={setNewPassword}
              required
            />
            <PasswordField
              label="确认新密码"
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              aria-invalid={mismatch || undefined}
              aria-describedby={mismatch ? "password-mismatch" : undefined}
              required
            />
            {mismatch ? (
              <Alert id="password-mismatch" tone="danger" title="两次输入的新密码不一致" />
            ) : null}
            <div className={styles.actions}>
              <Button type="submit" loading={save.isPending} disabled={!canSubmit}>
                更新密码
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

export default PasswordForm;
