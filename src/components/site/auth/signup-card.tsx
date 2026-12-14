"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Mail } from "lucide-react";

import { Button } from "@/components/arc/button/button";
import { Checkbox } from "@/components/arc/checkbox/checkbox";
import { Input } from "@/components/arc/input/input";
import { OtpInput } from "@/components/arc/otp-input/otp-input";
import { PasswordField } from "@/components/arc/password-field/password-field";
import { PasswordStrength, createPasswordRules } from "@/components/arc/password-strength/password-strength";
import { site } from "@/lib/site";
import { siteAuthApi, type AuthOptions } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import { OtherSignIn } from "./other-sign-in";
import { ResendLabel, SuccessMark, stepMotion, useCountdown, useStepHeight } from "./auth-primitives";
import styles from "./auth-card.module.css";

type Step = "form" | "code" | "done";
type Field = "username" | "email" | "phone" | "password" | "confirm" | "agreement" | "referral";

/** 密码强度组件的中文文案。分数实时显示，不提交到服务端。 */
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

/** 规则文案跟着站点语言走；长度阈值来自后台设置，不写死在这里。 */
const ruleLabels = {
  length: (minLength: number) => `至少 ${minLength} 个字符`,
  case: "同时包含大小写字母",
  number: "至少包含一个数字",
  symbol: "至少包含一个符号",
};

/**
 * 注册卡片。
 *
 * 验证方式由服务端的 `register.verify` 决定：`none` 提交即建号，`email` 先走
 * 一步邮箱验证码，`phone` 先走一步短信验证码（邮箱可留空）。前端不自己判断
 * SMTP 或短信是否可用，那是服务端的事。
 */
export function SignupCard({
  options,
  next,
  refCode = "",
}: {
  options: AuthOptions;
  next: string;
  /** 推广码，来自 URL；注册成功后由后端绑定。 */
  refCode?: string;
}) {
  const toast = useAppToast();
  const reduce = useReducedMotion() ?? false;
  const reg = options.register;
  const needsEmailCode = reg.verify === "email";
  const needsPhoneCode = reg.verify === "phone";
  const needsCode = needsEmailCode || needsPhoneCode;
  // 推广码是否出现、是否必填由服务端归一化后的 field 决定，前端不再自己判断开关。
  const referralField = reg.referral?.field ?? "hidden";
  const showReferral = referralField !== "hidden";
  const rules = createPasswordRules({ minLength: reg.password_min, labels: ruleLabels });
  const signInHref = next && next !== "/" ? `/sign?next=${encodeURIComponent(next)}` : "/sign";

  const [step, setStep] = useState<Step>("form");
  const [direction, setDirection] = useState(1);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [agreed, setAgreed] = useState(!reg.agreement_required);
  // 推广码初值来自 URL：/signup?ref=xxx 直接进来时不用再手输一遍。
  const [referralCode, setReferralCode] = useState(refCode);
  const [code, setCode] = useState("");
  const [touched, setTouched] = useState<Record<Field, boolean>>({
    username: false,
    email: false,
    phone: false,
    password: false,
    confirm: false,
    agreement: false,
    referral: false,
  });
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState<null | "form" | "code">(null);
  const [status, setStatus] = useState("");
  const [displayName, setDisplayName] = useState("");

  const usernameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const referralRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef<Field | "code" | "done" | null>(null);
  const countdown = useCountdown(
    needsPhoneCode ? options.phone_code.cooldown : options.email_code.cooldown,
    step === "code",
  );
  const { track, height } = useStepHeight(step, reduce);

  function errors() {
    return {
      username: !/^[A-Za-z0-9_-]{3,60}$/.test(username.trim())
        ? "用户名需为 3 到 60 位字母、数字、下划线或连字符。"
        : /^[-_]/.test(username.trim())
          ? "用户名不能以下划线或连字符开头。"
          : "",
      // 手机号注册时邮箱可留空；填了就必须合法。
      email: needsPhoneCode
        ? email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())
          ? "请填写完整邮箱，例如 name@example.com。"
          : ""
        : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())
          ? "请填写完整邮箱，例如 name@example.com。"
          : "",
      phone: needsPhoneCode && !/^1[3-9]\d{9}$/.test(phone.trim()) ? "请填写 11 位手机号。" : "",
      password:
        password.length < reg.password_min
          ? `密码至少 ${reg.password_min} 位。`
          : password.length > reg.password_max
            ? `密码不能超过 ${reg.password_max} 位。`
            : "",
      confirm: !reg.omit_password_confirm && confirm !== password ? "两次输入的密码不一致。" : "",
      agreement: reg.agreement_required && !agreed ? "需要先同意用户协议。" : "",
      // 必填模式下服务端会拒绝空推广码，前端先就地提示，免得白跑一趟请求。
      referral:
        showReferral && referralField === "required" && !referralCode.trim()
          ? "站点要求填写推广码才能注册。"
          : "",
    };
  }

  const all = errors();
  const shown = (field: Field) => (touched[field] || attempted ? all[field] : "");

  useEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    if (target === "username") usernameRef.current?.focus();
    if (target === "email") emailRef.current?.focus();
    if (target === "phone") phoneRef.current?.focus();
    if (target === "code") codeRef.current?.querySelector("input")?.focus();
    if (target === "done") doneRef.current?.focus();
  }, [step]);

  function go(nextStep: Step, towards: number, focus: Field | "code" | "done" | null = null) {
    focusNext.current = focus;
    setDirection(towards);
    setStep(nextStep);
  }

  function mark(field: Field) {
    setTouched((current) => ({ ...current, [field]: true }));
  }

  async function sendCode() {
    setBusy("code");
    try {
      if (needsPhoneCode) {
        await siteAuthApi.sendSMSCode(phone.trim(), "register");
        setStatus("验证码已发送，请查收短信");
      } else {
        await siteAuthApi.sendCode(email.trim().toLowerCase(), "register");
        setStatus("验证码已发送，请查收邮件");
      }
      countdown.reset();
    } catch (err) {
      toast.apiError(err);
    } finally {
      setBusy(null);
    }
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setAttempted(true);

    const nextErrors = errors();
    const firstInvalid = (Object.keys(nextErrors) as Field[]).find((field) => nextErrors[field]);
    if (firstInvalid) {
      const refs = {
        username: usernameRef,
        email: emailRef,
        phone: phoneRef,
        password: passwordRef,
        confirm: confirmRef,
        referral: referralRef,
      };
      if (firstInvalid === "agreement") {
        setStatus("请先勾选同意用户协议");
        return;
      }
      refs[firstInvalid as keyof typeof refs].current?.focus();
      return;
    }

    if (needsCode) {
      // 先发码再进第二步：验证码到这里才第一次真的发出短信或邮件，
      // 表单校验失败时不该白花一条。
      await sendCode();
      setCode("");
      go("code", 1, "code");
      return;
    }
    await create();
  }

  async function create(codeValue?: string) {
    setBusy("form");
    setStatus("正在创建账号");
    try {
      const result = await siteAuthApi.register({
        username: username.trim(),
        // 手机号注册时邮箱可留空；不传空串，让服务端按「没有邮箱」处理。
        email: email.trim() ? email.trim().toLowerCase() : undefined,
        phone: needsPhoneCode ? phone.trim() : undefined,
        password,
        code: codeValue,
        // 只有站点要求同意、且用户确实勾选时才传 true。
        // 未要求同意时传 true 会让服务端写入一条「用户同意过」的记录，
        // 而他从未看到勾选框——那是伪造举证材料。
        agreed: reg.agreement_required && agreed ? true : undefined,
        // hidden 时把码交给服务端也没用（那里会忽略），但显式传值能让
        // 「管理员把字段改成隐藏、老链接仍带 ref」这条路径仍然归因。
        ref: referralCode.trim() || undefined,
      });
      setDisplayName(result.user.display_name || result.user.username);
      setBusy(null);
      go("done", 1, "done");
      setStatus("账号已创建，正在进入");
      // 留一点时间让成功面板的勾选环画完，再整页跳转。
      window.setTimeout(() => window.location.assign(next || "/"), 1200);
    } catch (err) {
      setBusy(null);
      toast.apiError(err);
      setStatus("账号未创建");
      if (needsCode && codeValue) {
        setCode("");
        codeRef.current?.querySelector("input")?.focus();
        // 验证码类错误留在第二步；其余错误回表单纠正。
        if (!(err instanceof Error && /code|验证码/.test(err.message))) {
          go("form", -1, "username");
        }
      }
    }
  }

  function changeCode(value: string) {
    if (busy) return;
    setCode(value);
    if (value.length === 6) void create(value);
  }

  async function resend() {
    if (busy || countdown.left > 0) return;
    setCode("");
    await sendCode();
    codeRef.current?.querySelector("input")?.focus();
  }

  function back() {
    if (busy) return;
    setCode("");
    go("form", -1, "username");
  }

  const firstName = (displayName || username).trim();
  const custom = { direction, reduce };

  if (!reg.enabled) {
    return (
      <div className={styles.step}>
        <div className={styles.heading}>
          <h1>暂停注册</h1>
          <p>站点当前未开放注册，已有账号可以直接登录。</p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.card}>
      <motion.div className={styles.viewport} style={{ height }}>
        <div ref={track} className={styles.track}>
          <AnimatePresence mode="popLayout" initial={false} custom={custom}>
            {step === "form" && (
              <motion.div key="form" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                <div className={styles.heading}>
                  <h1>创建账号</h1>
                  <p>注册后可以加入书架、发表书评与写作。</p>
                </div>
                <form className={styles.form} onSubmit={submitForm} noValidate>
                  <Input
                    ref={usernameRef}
                    label="用户名"
                    name="username"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    description="登录名，注册后不可修改。"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    onBlur={() => mark("username")}
                    error={shown("username")}
                    readOnly={busy !== null}
                  />
                  {needsPhoneCode ? (
                    <Input
                      ref={phoneRef}
                      label="手机号"
                      name="phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="13800000000"
                      maxLength={11}
                      description="用于登录与找回账号，注册后可在账号中心更换。"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value.replace(/\D/g, ""))}
                      onBlur={() => mark("phone")}
                      error={shown("phone")}
                      readOnly={busy !== null}
                    />
                  ) : (
                    <Input
                      ref={emailRef}
                      label="邮箱"
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="name@example.com"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      onBlur={() => mark("email")}
                      error={shown("email")}
                      readOnly={busy !== null}
                    />
                  )}
                  {/* 推广码：后台「注册页推广码」为隐藏时整块不渲染。
                      从推广链接进来的人已经由 Cookie 带上归因，这里再把 URL
                      里的码预填进去，让他能看见自己是被谁邀请的。 */}
                  {showReferral ? (
                    <Input
                      ref={referralRef}
                      label={referralField === "required" ? "推广码（必填）" : "推广码（选填）"}
                      name="referral"
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="邀请你来的读者推广码"
                      description={referralCode ? "已从推广链接自动填入。" : undefined}
                      value={referralCode}
                      onChange={(event) => setReferralCode(event.target.value)}
                      onBlur={() => mark("referral")}
                      error={shown("referral")}
                      readOnly={busy !== null}
                    />
                  ) : null}
                  <PasswordStrength
                    ref={passwordRef}
                    label="密码"
                    name="password"
                    autoComplete="new-password"
                    value={password}
                    rules={rules}
                    shortLength={reg.password_min}
                    messages={strengthMessages}
                    error={shown("password")}
                    collapseWhenEmpty
                    onChange={(event) => setPassword(event.target.value)}
                    onBlur={() => mark("password")}
                    readOnly={busy !== null}
                  />
                  {reg.omit_password_confirm ? null : (
                    <PasswordField
                      ref={confirmRef}
                      label="确认密码"
                      name="confirm"
                      autoComplete="new-password"
                      value={confirm}
                      onChange={(event) => setConfirm(event.target.value)}
                      onBlur={() => mark("confirm")}
                      aria-invalid={shown("confirm") ? true : undefined}
                      aria-describedby={shown("confirm") ? "confirm-error" : undefined}
                      readOnly={busy !== null}
                    />
                  )}
                  {shown("confirm") ? (
                    <p id="confirm-error" className={styles.fieldError} role="alert">
                      {shown("confirm")}
                    </p>
                  ) : null}
                  {reg.agreement_required ? (
                    <div className={styles.fieldGroup}>
                      <Checkbox
                        label="我已阅读并同意《用户协议》与《隐私政策》"
                        checked={agreed}
                        onCheckedChange={(value) => {
                          setAgreed(value === true);
                          mark("agreement");
                        }}
                        disabled={busy !== null}
                      />
                      {shown("agreement") ? (
                        <p className={styles.fieldError} role="alert">
                          {shown("agreement")}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  <Button type="submit" className={styles.wide} loading={busy !== null}>
                    {needsCode ? "发送验证码" : "创建账号"}
                  </Button>
                </form>
                {/* 第三方注册：授权即建号，不需要填这张表。通行密钥不在
                    这里出现——绑定它需要会话，得等账号建出来之后。 */}
                <OtherSignIn
                  options={options}
                  next={next}
                  busy={busy}
                />
                <p className={styles.note}>
                  已有账号？
                  <Link href={signInHref} className={styles.noteLink}>
                    直接登录
                  </Link>
                  ，{site.name} 的账号同时用于阅读与写作。
                </p>
              </motion.div>
            )}

            {step === "code" && (
              <motion.div key="code" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                <div className={styles.heading}>
                  <h1>{needsPhoneCode ? "确认手机号" : "确认邮箱"}</h1>
                  <p>
                    验证码已发到{" "}
                    <span className={styles.address}>
                      {needsPhoneCode ? phone.trim() : email.trim().toLowerCase()}
                    </span>
                    ，
                    {needsPhoneCode ? options.phone_code.ttl_minutes : options.email_code.ttl_minutes} 分钟内有效。
                  </p>
                </div>
                <form
                  className={styles.form}
                  onSubmit={(event) => {
                    event.preventDefault();
                    void create(code);
                  }}
                  noValidate
                >
                  <div ref={codeRef}>
                    <OtpInput
                      label="验证码"
                      value={code}
                      onChange={changeCode}
                      autoFocus
                      disabled={busy !== null}
                    />
                  </div>
                  <Button type="submit" className={styles.wide} loading={busy === "form"} disabled={code.length < 6}>
                    验证并创建账号
                  </Button>
                </form>
                <div className={styles.resendRow}>
                  <button
                    type="button"
                    className={styles.textButton}
                    aria-disabled={countdown.left > 0 || busy !== null || undefined}
                    aria-label={countdown.left > 0 ? `重新发送验证码，还需等待 ${countdown.left} 秒` : "重新发送验证码"}
                    onClick={() => void resend()}
                  >
                    <ResendLabel seconds={countdown.left} reduce={reduce} />
                  </button>
                  <button type="button" className={styles.textButton} onClick={back}>
                    <Mail size={14} strokeWidth={1.75} aria-hidden="true" />
                    返回修改
                  </button>
                </div>
              </motion.div>
            )}

            {step === "done" && (
              <motion.div key="done" className={styles.step} custom={custom} variants={stepMotion} initial="enter" animate="center" exit="exit">
                <SuccessMark reduce={reduce} />
                <div className={styles.heading}>
                  <h1 ref={doneRef} tabIndex={-1}>
                    欢迎，{firstName}
                  </h1>
                  <p>
                    账号已创建，正在前往 <span className={styles.address}>{next === "/" ? "首页" : next}</span>。
                  </p>
                </div>
                <dl className={styles.details}>
                  <div>
                    <dt>用户名</dt>
                    <dd>{username.trim()}</dd>
                  </div>
                  <div>
                    <dt>邮箱</dt>
                    <dd>{email.trim().toLowerCase()}</dd>
                  </div>
                </dl>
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
