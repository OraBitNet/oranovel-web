"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { FingerprintPattern, Mail, Smartphone } from "lucide-react";

import { Button } from "@/components/uiora/button/button";
import { Input } from "@/components/uiora/input/input";
import { OtpInput } from "@/components/uiora/blocks/otp-input/otp-input";
import { PasswordField } from "@/components/uiora/password-field/password-field";
import { SegmentedControl } from "@/components/uiora/segmented-control/segmented-control";
import { site } from "@/lib/site";
import { siteAuthApi, type AuthOptions, type LoginResult } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import { loginWithPasskey } from "./passkey";
import { OtherSignIn } from "./other-sign-in";
import { ResendLabel, SuccessMark, swap, stepMotion, useCountdown, useStepHeight } from "./auth-primitives";
import styles from "./auth-card.module.css";

type Step = "code-email" | "code-verify" | "sms-phone" | "sms-verify" | "password" | "forgot" | "tfa" | "done";

/**
 * 登录卡片。
 *
 * 主路径是验证码：邮箱与手机号各一条，两者都可用时用卡片顶部的分段控件
 * 切换。它们不是同一件事的两个面板，而是同一件事的两种联系方式，因此用
 * segmented-control 而不是 tabs；密码登录仍是并行的备选路径，入口是卡片
 * 底部一行安静的文字按钮，切换不该抢在表单前面。
 *
 * 哪些入口出现完全由服务端的 options 决定：SMTP 没配好时邮箱验证码路径不存在，
 * 后台关闭手机号登录或短信服务商没配时手机号路径不存在，站点关闭密码登录时
 * 密码路径不存在。全部关掉时页面会说明原因，而不是给一张永远提交失败的表单。
 *
 * 请求失败统一走 toast.apiError（后端 message 就是面向用户的中文），卡片里
 * 不再堆行内错误块：步骤切换、按钮 loading 与 OTP 输入框才是就地反馈。字段
 * 格式与「验证码没填满」属于本地校验，仍然贴在对应控件上。
 */
export function LoginCard({
  options,
  next,
  tfaTicket = "",
}: {
  options: AuthOptions;
  next: string;
  /** 第三方回调带回来的两步验证票据：直接落在验证码步骤。 */
  tfaTicket?: string;
}) {
  const toast = useAppToast();
  const reduce = useReducedMotion() ?? false;
  const codeEnabled = options.email_code.enabled;
  const phoneEnabled = options.phone_code.enabled;
  const passwordEnabled = options.password.enabled;

  // 默认步骤：优先邮箱验证码；只有手机号可用时直接落在手机号表单，
  // 两者都不可用但密码可用时落在密码表单。带票据时先验两步码。
  const [step, setStep] = useState<Step>(() => {
    if (tfaTicket) return "tfa";
    return codeEnabled ? "code-email" : phoneEnabled ? "sms-phone" : "password";
  });
  const [direction, setDirection] = useState(1);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [passwordLogin, setPasswordLogin] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [smsCode, setSmsCode] = useState("");
  const [ticket, setTicket] = useState(tfaTicket);
  const [tfaCode, setTfaCode] = useState("");
  const [tfaError, setTfaError] = useState("");
  const [touched, setTouched] = useState(false);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [codeError, setCodeError] = useState("");
  const [smsCodeError, setSmsCodeError] = useState("");
  const [busy, setBusy] = useState<null | "email" | "code" | "sms" | "password" | "passkey" | "forgot" | "tfa">(null);
  const [status, setStatus] = useState("");
  const [signedInAs, setSignedInAs] = useState("");
  const [signedVia, setSignedVia] = useState("");
  const [resetSent, setResetSent] = useState(false);

  const emailRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLDivElement>(null);
  const smsCodeRef = useRef<HTMLDivElement>(null);
  const tfaRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef<Step | null>(null);
  const countdown = useCountdown(options.email_code.cooldown, step === "code-verify");
  const phoneCountdown = useCountdown(options.phone_code.cooldown, step === "sms-verify");
  const { track, height } = useStepHeight(step, reduce);

  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const emailError =
    (touched || attempted) && !emailLooksValid
      ? email.trim()
        ? "请填写完整邮箱，例如 name@example.com。"
        : "请填写邮箱地址。"
      : "";
  const phoneLooksValid = /^1[3-9]\d{9}$/.test(phone.trim());
  const phoneError =
    (phoneTouched || attempted) && !phoneLooksValid
      ? phone.trim()
        ? "请填写 11 位手机号，例如 13800000000。"
        : "请填写手机号。"
      : "";

  useEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    if (target === "code-email" || target === "password") emailRef.current?.focus();
    if (target === "sms-phone") phoneRef.current?.focus();
    if (target === "tfa") tfaRef.current?.querySelector("input")?.focus();
    if (target === "done") doneRef.current?.focus();
  }, [step]);

  function go(nextStep: Step, towards: number, focus: Step | null = nextStep) {
    focusNext.current = focus;
    setDirection(towards);
    setStep(nextStep);
  }

  const focusCode = () => codeRef.current?.querySelector("input")?.focus();
  const focusSmsCode = () => smsCodeRef.current?.querySelector("input")?.focus();
  const focusTfaCode = () => tfaRef.current?.querySelector("input")?.focus();

  /**
   * 凭据通过后的分叉：拿到票据说明账号开了两步验证。
   *
   * 票据只活五分钟，因此这里不提供「稍后再说」的出口，只有输入验证码
   * 或换一种方式重新登录。
   */
  function handleLoginResult(result: LoginResult, via: string) {
    if ("tfa_required" in result && result.tfa_required) {
      setTicket(result.ticket);
      setTfaCode("");
      setTfaError("");
      go("tfa", 1);
      setStatus("请输入两步验证码");
      window.setTimeout(focusTfaCode, 60);
      return;
    }
    finish(result.user.display_name || result.user.username, via);
  }

  async function verifyTFA(value: string) {
    if (busy || !ticket) return;
    if (value.length < 6) {
      setTfaError("请填满六位验证码。");
      focusTfaCode();
      return;
    }
    setBusy("tfa");
    setStatus("正在校验两步验证码");
    try {
      const result = await siteAuthApi.loginTFA(ticket, value);
      finish(result.data.user.display_name || result.data.user.username, "两步验证");
    } catch (err) {
      setBusy(null);
      setTfaCode("");
      setTfaError("验证码不正确，或凭据已过期。");
      toast.apiError(err);
      setStatus("两步验证未通过");
      focusTfaCode();
    }
  }

  function changeTfaCode(value: string) {
    if (busy) return;
    setTfaCode(value);
    if (tfaError && value) setTfaError("");
    if (value.length === 6) void verifyTFA(value);
  }

  /** 放弃当前票据，回到默认登录方式重新开始。 */
  function restartLogin() {
    if (busy) return;
    setTicket("");
    setTfaCode("");
    setTfaError("");
    const target: Step = codeEnabled ? "code-email" : phoneEnabled ? "sms-phone" : "password";
    go(target, -1, target);
    setStatus("返回登录");
  }

  function finish(user: string, via: string) {
    setBusy(null);
    setSignedInAs(user);
    setSignedVia(via);
    go("done", 1);
    setStatus("登录成功，正在进入");
    // 整页跳转：会话是 HttpOnly Cookie，必须让浏览器重新请求一次服务端，
    // 顶栏与书架状态才会变成「已登录」。
    window.location.assign(next || "/");
  }

  /** 通行密钥登录：主力路径之一，不需要先输入邮箱。 */
  async function signInWithPasskey() {
    if (busy) return;
    setBusy("passkey");
    setStatus("正在唤起通行密钥");
    try {
      const result = await loginWithPasskey(email.trim() || undefined);
      handleLoginResult(result, "通行密钥");
    } catch (err) {
      // 只有用户主动取消才静默：那是正常操作，不是失败。
      //
      // 早先用 /取消|AbortError|NotAllowed/ 匹配错误文案，结果把服务端的
      // 业务错误（例如「通行密钥验证失败」）也一并吞掉，界面只剩一个
      // 停不下来的 loading——iOS 上登录「点了没反应」就是这么来的。
      // 现在只认 DOMException 的真实取消名，其余一律显示出来。
      const cancelled =
        typeof DOMException !== "undefined" &&
        err instanceof DOMException &&
        (err.name === "NotAllowedError" || err.name === "AbortError");
      if (!cancelled) toast.apiError(err);
      setBusy(null);
      setStatus("通行密钥登录未完成");
    }
  }

  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setAttempted(true);
    if (!emailLooksValid) {
      emailRef.current?.focus();
      return;
    }
    setBusy("email");
    setStatus("正在发送验证码");
    try {
      await siteAuthApi.sendCode(email.trim().toLowerCase(), "login");
      setCode("");
      setCodeError("");
      countdown.reset();
      go("code-verify", 1, null);
      setStatus("验证码已发送，请查收邮件");
      window.setTimeout(focusCode, 60);
    } catch (err) {
      toast.apiError(err);
      setStatus("验证码未发出");
    } finally {
      setBusy(null);
    }
  }

  async function verify(value: string) {
    if (busy) return;
    if (value.length < 6) {
      setCodeError("请填满六位验证码。");
      focusCode();
      return;
    }
    setBusy("code");
    setStatus("正在校验验证码");
    try {
      const result = await siteAuthApi.loginWithCode(email.trim().toLowerCase(), value);
      handleLoginResult(result, "邮箱验证码");
    } catch (err) {
      setBusy(null);
      setCode("");
      toast.apiError(err);
      setStatus("验证码不正确");
      focusCode();
    }
  }

  function changeCode(value: string) {
    if (busy) return;
    setCode(value);
    if (codeError && value) setCodeError("");
    // 六位填满即提交：验证码没有其它可填项，再点一次按钮纯属多余。
    if (value.length === 6) void verify(value);
  }

  async function resend() {
    if (busy || countdown.left > 0) return;
    setBusy("email");
    setCode("");
    setCodeError("");
    try {
      await siteAuthApi.sendCode(email.trim().toLowerCase(), "login");
      countdown.reset();
      setStatus("新的验证码已发送");
      focusCode();
    } catch (err) {
      toast.apiError(err);
    } finally {
      setBusy(null);
    }
  }

  function changeEmail() {
    if (busy) return;
    setAttempted(false);
    setCode("");
    setCodeError("");
    go("code-email", -1, "code-email");
    setStatus("修改邮箱");
  }

  /** 手机号第一步：校验号码后发短信，再进六位码。 */
  async function submitPhone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setAttempted(true);
    if (!phoneLooksValid) {
      phoneRef.current?.focus();
      return;
    }
    setBusy("sms");
    setStatus("正在发送短信验证码");
    try {
      await siteAuthApi.sendSMSCode(phone.trim(), "login");
      setSmsCode("");
      setSmsCodeError("");
      phoneCountdown.reset();
      go("sms-verify", 1, null);
      setStatus("验证码已发送，请查收短信");
      window.setTimeout(focusSmsCode, 60);
    } catch (err) {
      toast.apiError(err);
      setStatus("验证码未发出");
    } finally {
      setBusy(null);
    }
  }

  async function verifySms(value: string) {
    if (busy) return;
    if (value.length < 6) {
      setSmsCodeError("请填满六位验证码。");
      focusSmsCode();
      return;
    }
    setBusy("sms");
    setStatus("正在校验验证码");
    try {
      const result = await siteAuthApi.loginWithSMS(phone.trim(), value);
      handleLoginResult(result, "手机号验证码");
    } catch (err) {
      setBusy(null);
      setSmsCode("");
      toast.apiError(err);
      setStatus("验证码不正确");
      focusSmsCode();
    }
  }

  function changeSmsCode(value: string) {
    if (busy) return;
    setSmsCode(value);
    if (smsCodeError && value) setSmsCodeError("");
    if (value.length === 6) void verifySms(value);
  }

  async function resendSms() {
    if (busy || phoneCountdown.left > 0) return;
    setBusy("sms");
    setSmsCode("");
    setSmsCodeError("");
    try {
      await siteAuthApi.sendSMSCode(phone.trim(), "login");
      phoneCountdown.reset();
      setStatus("新的验证码已发送");
      focusSmsCode();
    } catch (err) {
      toast.apiError(err);
    } finally {
      setBusy(null);
    }
  }

  function changePhone() {
    if (busy) return;
    setAttempted(false);
    setSmsCode("");
    setSmsCodeError("");
    go("sms-phone", -1, "sms-phone");
    setStatus("修改手机号");
  }

  function switchToPhone() {
    if (busy) return;
    setAttempted(false);
    setPassword("");
    setCode("");
    setCodeError("");
    go("sms-phone", 1, null);
    setStatus("改用手机号登录");
  }

  function switchToEmail() {
    if (busy) return;
    setAttempted(false);
    setPassword("");
    setSmsCode("");
    setSmsCodeError("");
    go("code-email", -1, null);
    setStatus("改用邮箱验证码登录");
  }

  function switchToPassword() {
    if (busy) return;
    setPassword("");
    setPasswordLogin(email.includes("@") ? email.trim() : "");
    go("password", 1, null);
    setStatus("改用密码登录");
  }

  function switchToCode() {
    if (busy) return;
    setPassword("");
    go(codeEnabled ? "code-email" : "sms-phone", -1, null);
    setStatus(codeEnabled ? "改用邮箱验证码登录" : "改用手机号登录");
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy("password");
    setStatus("正在登录");
    try {
      const result = await siteAuthApi.login(passwordLogin.trim(), password);
      handleLoginResult(result, "密码");
    } catch (err) {
      toast.apiError(err);
      setBusy(null);
      setStatus("登录未完成");
    }
  }

  async function submitForgot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setAttempted(true);
    if (!emailLooksValid) {
      emailRef.current?.focus();
      return;
    }
    setBusy("forgot");
    setStatus("正在发送重置链接");
    try {
      await siteAuthApi.requestReset(email.trim().toLowerCase());
      // 成功与否都显示同一句话：接口本身不区分「邮箱是否存在」，
      // 界面也就不该区分，否则等于把枚举结果画在屏幕上。
      setResetSent(true);
      setStatus("重置链接已发送");
    } catch (err) {
      toast.apiError(err);
      setStatus("链接未发出");
    } finally {
      setBusy(null);
    }
  }

  function backToCode() {
    if (busy) return;
    setResetSent(false);
    const target: Step = codeEnabled ? "code-email" : phoneEnabled ? "sms-phone" : "password";
    go(target, -1, target);
    setStatus("返回登录");
  }

  const custom = { direction, reduce };

  // 邮箱与手机号都可用时才出现分段控件：只有一条路时，一个永远选中同一项
  // 的开关只是噪音。
  const methodSwitch =
    codeEnabled && phoneEnabled ? (
      <div className={styles.segment}>
        <SegmentedControl
          label="登录方式"
          fullWidth
          value={step === "sms-phone" ? "phone" : "email"}
          onValueChange={(value) => (value === "phone" ? switchToPhone() : switchToEmail())}
          options={[
            { value: "email", label: "邮箱验证码" },
            { value: "phone", label: "手机号" },
          ]}
        />
      </div>
    ) : null;

  // 三个入口都不可用：说明原因，而不是给一张注定失败的表单。
  // 已经进入两步验证的票据不受影响，那一步不需要任何登录入口。
  if (!codeEnabled && !phoneEnabled && !passwordEnabled && step !== "tfa") {
    return (
      <div className={styles.step}>
        <div className={styles.heading}>
          <h1>暂时无法登录</h1>
          <p>站点当前关闭了全部登录方式，请联系管理员。</p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.card}>
      <motion.div className={styles.viewport} style={{ height }}>
        <div ref={track} className={styles.track}>
          <AnimatePresence mode="popLayout" initial={false} custom={custom}>
            {step === "code-email" && (
              <motion.div key="code-email" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                <div className={styles.heading}>
                  <h1>登录 {site.name}</h1>
                  <p>输入邮箱，我们会发一封含六位验证码的邮件。</p>
                </div>
                {methodSwitch}
                <form className={styles.form} onSubmit={submitEmail} noValidate>
                  <Input
                    ref={emailRef}
                    label="邮箱"
                    type="email"
                    name="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="name@example.com"
                    value={email}
                    readOnly={busy === "email"}
                    error={emailError}
                    onChange={(event) => setEmail(event.target.value)}
                    onBlur={() => {
                      if (email.trim()) setTouched(true);
                    }}
                  />
                  <Button type="submit" className={styles.wide} loading={busy === "email"}>
                    发送验证码
                  </Button>
                </form>
                <OtherSignIn
                  options={options}
                  next={next}
                  busy={busy}
                  onPasskey={() => void signInWithPasskey()}
                  onPassword={passwordEnabled ? switchToPassword : undefined}
                  onForgot={
                    options.password_reset.enabled
                      ? () => {
                          setCodeError("");
                          setPassword("");
                          go("forgot", 1, null);
                          setStatus("找回密码");
                        }
                      : undefined
                  }
                />
              </motion.div>
            )}

            {step === "sms-phone" && (
              <motion.div key="sms-phone" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                <div className={styles.heading}>
                  <h1>登录 {site.name}</h1>
                  <p>输入手机号，我们会发一条含六位验证码的短信。</p>
                </div>
                {methodSwitch}
                <form className={styles.form} onSubmit={submitPhone} noValidate>
                  <Input
                    ref={phoneRef}
                    label="手机号"
                    type="tel"
                    name="phone"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="13800000000"
                    maxLength={11}
                    value={phone}
                    readOnly={busy === "sms"}
                    error={phoneError}
                    onChange={(event) => setPhone(event.target.value.replace(/\D/g, ""))}
                    onBlur={() => {
                      if (phone.trim()) setPhoneTouched(true);
                    }}
                  />
                  <Button type="submit" className={styles.wide} loading={busy === "sms"}>
                    发送验证码
                  </Button>
                </form>
                <OtherSignIn
                  options={options}
                  next={next}
                  busy={busy}
                  onPasskey={() => void signInWithPasskey()}
                  onPassword={passwordEnabled ? switchToPassword : undefined}
                />
              </motion.div>
            )}

            {step === "sms-verify" && (
              <motion.div key="sms-verify" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                <div className={styles.heading}>
                  <h1>查收短信</h1>
                  <p>
                    验证码已发到 <span className={styles.address}>{phone.trim()}</span>，
                    {options.phone_code.ttl_minutes} 分钟内有效。
                  </p>
                </div>
                <form
                  className={styles.form}
                  onSubmit={(event) => {
                    event.preventDefault();
                    void verifySms(smsCode);
                  }}
                  noValidate
                >
                  <div ref={smsCodeRef}>
                    <OtpInput
                      label="验证码"
                      value={smsCode}
                      onChange={changeSmsCode}
                      error={smsCodeError}
                      autoFocus
                      disabled={busy === "sms"}
                    />
                  </div>
                  <Button type="submit" className={styles.wide} loading={busy === "sms"} disabled={smsCode.length < 6}>
                    验证并登录
                  </Button>
                </form>
                <div className={styles.resendRow}>
                  <button
                    type="button"
                    className={styles.textButton}
                    aria-disabled={phoneCountdown.left > 0 || busy === "sms" || undefined}
                    aria-label={phoneCountdown.left > 0 ? `重新发送验证码，还需等待 ${phoneCountdown.left} 秒` : "重新发送验证码"}
                    onClick={() => void resendSms()}
                  >
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span key={phoneCountdown.left > 0 ? "wait" : "ready"} {...swap(reduce)}>
                        <ResendLabel seconds={phoneCountdown.left} reduce={reduce} />
                      </motion.span>
                    </AnimatePresence>
                  </button>
                  <button type="button" className={styles.textButton} onClick={changePhone}>
                    <Smartphone size={14} strokeWidth={1.75} aria-hidden="true" />
                    修改手机号
                  </button>
                </div>
              </motion.div>
            )}

            {step === "code-verify" && (
              <motion.div key="code-verify" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                <div className={styles.heading}>
                  <h1>查收邮件</h1>
                  <p>
                    验证码已发到 <span className={styles.address}>{email.trim().toLowerCase()}</span>，
                    {options.email_code.ttl_minutes} 分钟内有效。
                  </p>
                </div>
                <form
                  className={styles.form}
                  onSubmit={(event) => {
                    event.preventDefault();
                    void verify(code);
                  }}
                  noValidate
                >
                  <div ref={codeRef}>
                    <OtpInput
                      label="验证码"
                      value={code}
                      onChange={changeCode}
                      error={codeError}
                      autoFocus
                      disabled={busy === "code"}
                    />
                  </div>
                  <Button type="submit" className={styles.wide} loading={busy === "code"} disabled={code.length < 6}>
                    验证并登录
                  </Button>
                </form>
                <div className={styles.resendRow}>
                  <button
                    type="button"
                    className={styles.textButton}
                    aria-disabled={countdown.left > 0 || busy === "email" || undefined}
                    aria-label={countdown.left > 0 ? `重新发送验证码，还需等待 ${countdown.left} 秒` : "重新发送验证码"}
                    onClick={() => void resend()}
                  >
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span key={countdown.left > 0 ? "wait" : "ready"} {...swap(reduce)}>
                        <ResendLabel seconds={countdown.left} reduce={reduce} />
                      </motion.span>
                    </AnimatePresence>
                  </button>
                  <button type="button" className={styles.textButton} onClick={changeEmail}>
                    <Mail size={14} strokeWidth={1.75} aria-hidden="true" />
                    修改邮箱
                  </button>
                </div>
              </motion.div>
            )}

            {step === "forgot" && (
              <motion.div key="forgot" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                <div className={styles.heading}>
                  <h1>找回密码</h1>
                  <p>
                    {resetSent
                      ? "如果这个邮箱注册过，我们已经发出了重置链接，请在 1 小时内打开。"
                      : "输入注册邮箱，我们会发一封含重置链接的邮件。"}
                  </p>
                </div>
                {resetSent ? (
                  <div className={styles.form}>
                    <Button type="button" variant="secondary" className={styles.wide} onClick={backToCode}>
                      返回登录
                    </Button>
                  </div>
                ) : (
                  <form className={styles.form} onSubmit={submitForgot} noValidate>
                    <Input
                      ref={emailRef}
                      label="注册邮箱"
                      type="email"
                      name="email"
                      inputMode="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="name@example.com"
                      value={email}
                      readOnly={busy === "forgot"}
                      error={emailError}
                      onChange={(event) => setEmail(event.target.value)}
                      onBlur={() => {
                        if (email.trim()) setTouched(true);
                      }}
                    />
                    <Button type="submit" className={styles.wide} loading={busy === "forgot"}>
                      发送重置链接
                    </Button>
                  </form>
                )}
                {resetSent ? null : (
                  <button type="button" className={styles.textButton} onClick={backToCode}>
                    返回登录
                  </button>
                )}
              </motion.div>
            )}

            {step === "password" && (
              <motion.div key="password" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                <div className={styles.heading}>
                  <h1>密码登录</h1>
                  <p>用注册时的用户名、邮箱或手机号登录。</p>
                </div>
                <form className={styles.form} onSubmit={submitPassword} noValidate>
                  <Input
                    ref={emailRef}
                    label="用户名、邮箱或手机号"
                    name="login"
                    autoComplete="username"
                    value={passwordLogin}
                    onChange={(event) => setPasswordLogin(event.target.value)}
                    required
                  />
                  <PasswordField
                    label="密码"
                    name="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                  <Button type="submit" className={styles.wide} loading={busy === "password"}>
                    登录
                  </Button>
                </form>
                {codeEnabled || phoneEnabled ? (
                  <button type="button" className={styles.textButton} onClick={switchToCode}>
                    <FingerprintPattern size={14} strokeWidth={1.75} aria-hidden="true" />
                    改用{codeEnabled ? "邮箱验证码" : "手机号"}登录
                  </button>
                ) : null}
              </motion.div>
            )}

            {step === "tfa" && (
              <motion.div key="tfa" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                <div className={styles.heading}>
                  <h1>两步验证</h1>
                  <p>打开验证器 App 查看六位动态码，也可以输入一个尚未使用的备用码。</p>
                </div>
                <form
                  className={styles.form}
                  onSubmit={(event) => {
                    event.preventDefault();
                    void verifyTFA(tfaCode);
                  }}
                  noValidate
                >
                  <div ref={tfaRef}>
                    <OtpInput
                      label="动态码"
                      value={tfaCode}
                      onChange={changeTfaCode}
                      error={tfaError}
                      autoFocus
                      disabled={busy === "tfa"}
                    />
                  </div>
                  <Button type="submit" className={styles.wide} loading={busy === "tfa"} disabled={tfaCode.length < 6}>
                    验证并登录
                  </Button>
                </form>
                <button type="button" className={styles.textButton} onClick={restartLogin}>
                  改用其他方式登录
                </button>
              </motion.div>
            )}

            {step === "done" && (
              <motion.div key="done" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                <SuccessMark reduce={reduce} />
                <div className={styles.heading}>
                  <h1 ref={doneRef} tabIndex={-1}>
                    欢迎回来
                  </h1>
                  <p>
                    已登录为 <span className={styles.address}>{signedInAs}</span>，正在前往下一页。
                  </p>
                </div>
                <dl className={styles.details}>
                  <div>
                    <dt>登录方式</dt>
                    <dd>{signedVia || "邮箱验证码"}</dd>
                  </div>
                </dl>
                <a className={styles.linkButton} href={next || "/"}>
                  没反应？点这里继续
                </a>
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
