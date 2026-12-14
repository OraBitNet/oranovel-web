import "server-only";
import { getCached } from "@/lib/api/server";
import type { AuthOptions } from "@/lib/api/site";

/**
 * 认证接口不可用时的兜底能力集合。
 *
 * 与后端 `GET /user/auth/options` 的默认值一致：验证码可用、密码可用、
 * 注册开放且不需要邮箱验证。构建期 API 不可达、或老版本 API 还没有这个
 * 端点时，登录页仍然能渲染出可用的密码登录，而不是一张空白页。
 */
export const fallbackAuthOptions: AuthOptions = {
  email_code: { enabled: true, cooldown: 60, ttl_minutes: 10 },
  // 手机号入口默认关闭：它需要后台开关与短信服务商同时就绪，
  // 兜底时不能凭空给出一个点了就 403 的按钮。
  phone_code: { enabled: false, cooldown: 60, ttl_minutes: 5 },
  // 短信能力兜底为关闭：绑定/换绑/解绑都依赖它，老接口没有这个字段时
  // 不能给出一个点了就 404 的按钮。
  sms: { enabled: false, cooldown: 60, ttl_minutes: 5 },
  password: { enabled: true },
  register: {
    enabled: true,
    verify: "none",
    password_min: 6,
    password_max: 128,
    omit_password_confirm: false,
    agreement_required: false,
    agreement_url: "",
    privacy_url: "",
    referral: { enabled: false, field: "hidden" },
  },
  password_reset: { enabled: true },
  passkey: { enabled: false },
  providers: [],
};

/**
 * 读取登录页需要的能力集合。
 *
 * 不走缓存：管理员在后台刚关掉注册或配好 SMTP 之后，刷新登录页就应该
 * 看到变化。这个接口只读设置表加一次 Redis 缓存，成本可以忽略。
 *
 * 任何失败都退到 fallbackAuthOptions：登录页是站点的门，不能因为一个
 * 辅助接口出错就整页 500。
 */
export async function loadAuthOptions(): Promise<AuthOptions> {
  try {
    const data = await getCached<AuthOptions>("/user/auth/options", { revalidate: 0 });
    if (!data) return fallbackAuthOptions;
    return {
      // 逐项兜底：老接口可能缺字段，缺了就按可用处理。
      email_code: { ...fallbackAuthOptions.email_code, ...data.email_code },
      phone_code: { ...fallbackAuthOptions.phone_code, ...data.phone_code },
      sms: { ...fallbackAuthOptions.sms, ...data.sms },
      password: { ...fallbackAuthOptions.password, ...data.password },
      register: {
        ...fallbackAuthOptions.register,
        ...data.register,
        // referral 是嵌套对象：浅合并会让「老接口完全没有这个键」时留下
        // undefined 而不是兜底值，所以单独展平一层。
        referral: { ...fallbackAuthOptions.register.referral, ...data.register?.referral },
      },
      password_reset: { ...fallbackAuthOptions.password_reset, ...data.password_reset },
      passkey: { ...fallbackAuthOptions.passkey, ...data.passkey },
      providers: data.providers ?? [],
    };
  } catch {
    return fallbackAuthOptions;
  }
}
