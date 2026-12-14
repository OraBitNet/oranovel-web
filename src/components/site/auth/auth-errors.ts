import { ApiError } from "@/lib/api/client";

/**
 * 把认证接口的错误码翻译成给用户看的中文。
 *
 * 后端已经在 message 里写了中文，但有几类错误需要按前端语境改写：
 * 例如 `invalid_code` 在注册与登录里的下一步动作不同（一个重新发码、
 * 一个检查邮箱），统一文案才能让人知道该做什么。
 */
export function authErrorText(err: unknown): string {
  if (!(err instanceof ApiError)) {
    // 通行密钥这一路很多失败发生在浏览器侧（不支持 WebAuthn、选项缺字段、
    // 认证器报错），它们抛的是普通 Error，message 本来就是可读的中文。
    // 一律吞成「操作失败」会让用户完全不知道发生了什么。
    if (err instanceof Error && err.message) return err.message;
    return "操作失败，请稍后重试";
  }
  switch (err.code) {
    case "invalid_credentials":
      return "用户名或密码不正确。";
    case "invalid_code":
      return "验证码不正确，请核对最新收到的那一条。";
    case "code_missing":
      return "请填写收到的六位验证码。";
    case "code_expired":
      return "验证码已过期，请重新获取。";
    case "code_cooldown": {
      const wait = Number(err.details?.retry_after ?? 0);
      return wait > 0 ? `发送太频繁，请 ${wait} 秒后再试。` : "发送太频繁，请稍后再试。";
    }
    case "username_taken":
      return "这个用户名已经被占用。";
    case "user_exists":
      return "用户名、邮箱或手机号已被占用。";
    case "email_taken":
      return "这个邮箱已经注册过了。";
    case "invalid_username":
      return "用户名需为 3 到 60 位字母、数字、下划线或连字符。";
    case "invalid_email":
      return "邮箱格式不正确。";
    case "invalid_phone":
      return "手机号格式不正确，请填写 11 位号码。";
    case "phone_taken":
      return "这个手机号已被其他账号使用。";
    case "sms_disabled":
      return "站点未开启短信服务，暂时不能使用手机号。";
    case "registration_verify_not_phone":
      return "站点注册未启用手机验证。";
    case "weak_password":
      return err.message || "密码不符合要求。";
    case "account_disabled":
      return "账号已被禁用，请联系管理员。";
    case "registration_closed":
      return "站点已关闭注册。";
    case "referral_required":
      return "请填写推广码后再注册。";
    case "invalid_referral":
      return "推广码无效或已停用，请核对后重试。";
    case "passwordless_disabled":
      return "站点未开启验证码登录，请改用密码登录。";
    case "rate_limited":
      return "操作过于频繁，请稍后再试。";

    /* ---------------------------------------------------------- 通行密钥 */
    // 这条同时覆盖「功能没开」与「当前域名没启用」：后端的 message 会写明
    // 是域名未启用、还是 http 来源不被支持，比一句笼统的「不可用」有用。
    case "passkey_disabled":
      return err.message || "这个站点还没有启用通行密钥。";
    case "passkey_failed":
      return "通行密钥验证没有通过。可能是这把钥匙已经在这个网站上失效，请改用邮件验证码登录，或重新绑定。";
    case "challenge_expired":
      return "这次验证已经超时，请重新点一次通行密钥。";
    case "no_passkey":
      return "这个邮箱还没有绑定通行密钥，请先登录后在设置里绑定，或改用邮件验证码。";
    case "too_many_passkeys":
      return err.message || "绑定的通行密钥太多了，请先解绑不用的。";

    default:
      return err.message || "操作失败，请稍后重试";
  }
}
