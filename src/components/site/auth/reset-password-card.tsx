"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { Button } from "@/components/arc/button/button";
import { PasswordStrength, createPasswordRules } from "@/components/arc/password-strength/password-strength";
import { siteAuthApi } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import { SuccessMark, stepMotion, useStepHeight } from "./auth-primitives";
import styles from "./auth-card.module.css";

const strengthMessages = {
  levels: { tooShort: "太短", weak: "弱", fair: "一般", good: "不错", strong: "强" },
  showPassword: "显示密码",
  meterLabel: "密码强度",
  noPassword: "尚未输入密码",
  rulesLabel: "密码要求",
  ruleMet: "，已满足",
  ruleNotMet: "，未满足",
  remainingPrefix: "还差",
  remainingSuffix: "位",
  summary: ({ label, met, total }: { label: string; met: number; total: number }) =>
    `强度：${label}。${total} 项要求中满足 ${met} 项。`,
};

const ruleLabels = {
  length: (minLength: number) => `至少 ${minLength} 个字符`,
  case: "同时包含大小写字母",
  number: "至少包含一个数字",
  symbol: "至少包含一个符号",
};

type Step = "checking" | "invalid" | "form" | "done";

/**
 * 重置密码卡片。
 *
 * 打开就先校验令牌：链接过期时直接说清楚，而不是让用户填两遍密码
 * 再被拒绝。校验通过后提交新密码，成功即提示回登录页。
 *
 * manage 不自动登录：重置后服务端会把该用户的全部旧会话下线，
 * 由用户用新密码重新登录，语义更清楚。
 */
export function ResetPasswordCard({
  token,
  passwordMin,
  passwordMax,
}: {
  token: string;
  passwordMin: number;
  passwordMax: number;
}) {
  const toast = useAppToast();
  const reduce = useReducedMotion() ?? false;
  const [step, setStep] = useState<Step>(token ? "checking" : "invalid");
  const [direction, setDirection] = useState(1);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // 只放本地校验（长度）的错误；请求失败走 toast。
  const [fieldError, setFieldError] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const passwordRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const { track, height } = useStepHeight(step, reduce);
  const rules = createPasswordRules({ minLength: passwordMin, labels: ruleLabels });

  useEffect(() => {
    if (!token) return;
    let alive = true;
    siteAuthApi
      .checkResetToken(token)
      .then((res) => {
        if (!alive) return;
        setEmail(res.email);
        setStep("form");
        setStatus("请设置新密码");
      })
      .catch(() => {
        if (!alive) return;
        setStep("invalid");
        setStatus("链接已失效");
      });
    return () => {
      alive = false;
    };
  }, [token]);

  useEffect(() => {
    if (step === "form") passwordRef.current?.focus();
    if (step === "done") doneRef.current?.focus();
  }, [step]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setFieldError("");
    if (password.length < passwordMin) {
      setFieldError(`密码至少 ${passwordMin} 位。`);
      return;
    }
    if (password.length > passwordMax) {
      setFieldError(`密码不能超过 ${passwordMax} 位。`);
      return;
    }
    setBusy(true);
    setStatus("正在重置密码");
    try {
      await siteAuthApi.resetPassword(token, password);
      setDirection(1);
      setStep("done");
      setStatus("密码已重置");
    } catch (err) {
      toast.apiError(err);
      setStatus("重置未完成");
    } finally {
      setBusy(false);
    }
  }

  const custom = { direction, reduce };

  return (
    <div className={styles.card}>
      <motion.div className={styles.viewport} style={{ height }}>
        <div ref={track} className={styles.track}>
          <AnimatePresence mode="popLayout" initial={false} custom={custom}>
            {step === "checking" && (
              <motion.div key="checking" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                <div className={styles.heading}>
                  <h1>正在校验链接</h1>
                  <p>稍等片刻。</p>
                </div>
              </motion.div>
            )}

            {step === "invalid" && (
              <motion.div key="invalid" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                <div className={styles.heading}>
                  <h1>链接已失效</h1>
                  <p>重置链接只能使用一次，且 1 小时内有效。请回到登录页重新申请。</p>
                </div>
                <div className={styles.form}>
                  <Link href="/sign" className={styles.linkButton}>
                    返回登录
                  </Link>
                </div>
              </motion.div>
            )}

            {step === "form" && (
              <motion.div key="form" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                <div className={styles.heading}>
                  <h1>设置新密码</h1>
                  <p>
                    {email ? (
                      <>
                        正在为 <span className={styles.address}>{email}</span> 设置新密码。
                      </>
                    ) : (
                      "设置一个新密码，之后用新密码登录。"
                    )}
                  </p>
                </div>
                <form className={styles.form} onSubmit={submit} noValidate>
                  <PasswordStrength
                    ref={passwordRef}
                    label="新密码"
                    name="password"
                    autoComplete="new-password"
                    value={password}
                    rules={rules}
                    shortLength={passwordMin}
                    messages={strengthMessages}
                    error={fieldError}
                    collapseWhenEmpty
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (fieldError) setFieldError("");
                    }}
                    readOnly={busy}
                  />
                  <Button type="submit" className={styles.wide} loading={busy}>
                    重置密码
                  </Button>
                </form>
                <p className={styles.note}>重置后，这个账号在其它设备上的登录状态会一起失效。</p>
              </motion.div>
            )}

            {step === "done" && (
              <motion.div key="done" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                <SuccessMark reduce={reduce} />
                <div className={styles.heading}>
                  <h1 ref={doneRef} tabIndex={-1}>
                    密码已重置
                  </h1>
                  <p>其它设备上的登录状态已失效，请用新密码重新登录。</p>
                </div>
                <div className={styles.form}>
                  <Link href="/sign" className={styles.linkButton}>
                    去登录
                  </Link>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
      <p className={styles.srOnly} role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
