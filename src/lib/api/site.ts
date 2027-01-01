import { request, requestBlob, requestForm } from "./client";

/**
 * API 前缀。oauthStartURL 需要拼浏览器可直接访问的绝对地址，
 * 因此这里重复一次 client.ts 里的约定（同一份环境变量，不会漂移）。
 */
const BASE = (process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8080/api/v1").replace(/\/$/, "");

/** 后端分页信封。与 server.ts 的 `Page<T>` 同形，这里不 import 是为了让
 *  site.ts 保持「只依赖 client.ts」——浏览器侧代码不该拉进 server-only 模块。 */
export interface SitePage<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

/**
 * 前台（读者侧）客户端调用。
 *
 * 与管理端 api 的分工：
 *   - 身份走 HttpOnly 的 `oranovel_session` Cookie，浏览器只要带上凭据即可，
 *     因此每个请求都是 `site: true`：不带 Bearer、不触发管理端的 refresh；
 *   - 路径前缀是 `/user/*`，与管理端的 `/admin/*` 互不相干；
 *   - 所有写操作由后端要求 `Idempotency-Key`，client.ts 会自动按请求签名生成
 *     并在成功后清理，调用点不用管。
 */

export interface SessionUser {
  id: number;
  username: string;
  email?: string;
  /** 手机号：手机号注册的账号没有邮箱，登录名可能就是这个号码。 */
  phone?: string;
  phone_verified?: boolean;
  display_name: string;
  avatar_attachment?: number;
  /** 头像直链：后端把附件解析成公开存储地址，可能为空串。 */
  avatar_url?: string;
  bio?: string;
  website?: string;
  created_at?: string;
}

export interface WalletBalance {
  coins_paid: number;
  coins_bonus: number;
  points: number;
  royalty_cash: number;
}

export interface ShelfItem {
  book_id: number;
  title: string;
  cover_url: string;
  status: string;
  total_chapters: number;
  latest_chapter_no: number;
  last_chapter_id: number;
  last_chapter_no: number;
  has_unread_update: boolean;
  auto_subscribe: boolean;
  bookmarked_at: string;
}

export interface NotificationItem {
  ID: number;
  Type: string;
  Title: string;
  Body: string;
  TargetURL: string;
  IsRead: boolean;
  CreatedAt: string;
}

/* ------------------------------------------------------- 阅读足迹与热力图 */

/**
 * 一条阅读足迹，来自 `GET /user/me/continue-reading`。
 *
 * `metadata` 是 **base64 字符串**，不是嵌套对象：Go 侧的
 * `engagement.UserHistory.Metadata` 是 `[]byte`（jsonb 列），结构体没有自定义
 * `MarshalJSON`，`encoding/json` 默认按 base64 输出。要用里面的标题与链接，
 * 先 `atob` 再 `JSON.parse`，失败就当这条不存在（见 `decodeReadingMetadata`）。
 */
export interface ReadingItem {
  id: number;
  target_type: string;
  target_id: number;
  sub_target_id: number;
  progress_label: string;
  /** 万分位进度，0 到 10000。 */
  progress_percent: number;
  metadata: string;
  last_viewed_at: string;
}

/** `ReadingItem.metadata` 解码后的形状。 */
export interface ReadingMetadata {
  title: string;
  cover_url: string;
  author_name: string;
  /** 直达这一章/这一集的链接；为空时这条足迹没有可点的目标。 */
  href: string;
  subtitle: string;
}

/**
 * 解码 `ReadingItem.metadata`。
 *
 * 任何一步失败都返回 null 而不是抛：这一条数据坏了不该让整个「继续阅读」
 * 区域消失，调用方跳过它即可。
 */
export function decodeReadingMetadata(raw: string): ReadingMetadata | null {
  try {
    const json = atob(raw);
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Partial<Record<keyof ReadingMetadata, unknown>>;
    return {
      title: typeof obj.title === "string" ? obj.title : "",
      cover_url: typeof obj.cover_url === "string" ? obj.cover_url : "",
      author_name: typeof obj.author_name === "string" ? obj.author_name : "",
      href: typeof obj.href === "string" ? obj.href : "",
      subtitle: typeof obj.subtitle === "string" ? obj.subtitle : "",
    };
  } catch {
    return null;
  }
}

/**
 * `GET /user/me/reading-activity`：阅读热力图与阅读统计。
 *
 * `days` 的 `count` 单位是**分钟**（后端 `activityMinutes()` 已把秒换算好，
 * 并且任何有阅读的日期至少算 1 分钟）。日期由服务端补零，前端不做日期运算。
 */
export interface ReadingActivity {
  days: { date: string; count: number }[];
  stats: {
    total_chapters: number;
    total_books: number;
    total_seconds: number;
    last30_seconds: number;
    active_days: number;
    current_streak: number;
  };
}

/* ------------------------------------------------------------ 会员与邀请 */

/** `GET /user/me/vip` 的 snapshot。永久会员的 expires_at 是 null。 */
export interface MembershipSnapshot {
  level: number;
  started_at?: string | null;
  expires_at?: string | null;
  base_level: number;
  base_expires_at?: string | null;
}

/** `GET /user/me/vip`。 */
export interface MyMembership {
  level: number;
  is_member: boolean;
  snapshot?: MembershipSnapshot | null;
}

/**
 * `GET /user/me/referral`：推广码与收益。
 *
 * 金额字段后端已用 `money.FormatDecimal` 格式化成十进制字符串（如 "12.34"），
 * 前端展示时直接可用，要做运算才 `Number()` 转换。
 */
export interface ReferralStats {
  code: string;
  /** 后端拼好的邀请链接：配置了站点地址时是 `https://…/sign?tab=signup&ref=CODE`，
   *  未配置时是 `/sign?tab=signup&ref=CODE`，由前端按当前站点补齐。 */
  link: string;
  invited: number;
  commission_total: string;
  commission_pool: string;
  commission_debt: string;
}

/**
 * `GET /user/me/commissions` 的一行，对应 `commissions` 表的列
 * （`internal/affiliate/affiliate.go` 的 `Commission`）。
 *
 * 金额列都是最小单位（分）；展示用的十进制字符串在 `/user/me/referral` 的
 * 汇总字段里，明细表要自己除 100。
 *
 * 用 type 而不是 interface：uiora 的 SortableDataTable 要求
 * `T extends Record<string, unknown>`，interface 没有索引签名会过不了约束。
 */
export type CommissionRow = {
  id: number;
  promoter_id: number;
  source_user_id: number;
  order_number: string;
  order_type: string;
  eligible_base_minor: number;
  ratio_bp: number;
  original_amount_minor: number;
  adjustment_total_minor: number;
  status: string;
  note: string;
  created_at: string;
};

export interface Receipt {
  kind: string;
  series_id: number;
  episode_id?: number;
  unlocked: boolean;
  bonus_consumed_minor: number;
  paid_consumed_minor: number;
  replayed: boolean;
  chapter_ids?: number[];
}

/**
 * 发一次前台请求并直接返回 data。
 *
 * 信封只在 ApiError 里保留错误码：业务组件拿到的一律是数据本身，
 * 不必在每个调用点写 `res.data`。
 */
async function siteRequest<T>(
  path: string,
  options: Parameters<typeof request>[1] = {},
): Promise<T> {
  const envelope = await request<T>(path, { ...options, site: true });
  return envelope.data;
}

/** 上传类请求：同一个会话语义，body 换成 FormData。 */
async function siteFormRequest<T>(path: string, form: FormData): Promise<T> {
  const envelope = await requestForm<T>(path, form, { site: true });
  return envelope.data;
}

/** 写请求的结果：数据 + 后端给的用户文案。 */
export interface SiteMutation<T> {
  data: T;
  message: string;
}

/**
 * 写请求并保留信封里的 `message`。
 *
 * 成功提示的文案由服务端持有（见 httpx 契约），前端只负责展示；
 * 因此会弹成功 toast 的写方法都走这里，而不是 `siteRequest`。
 */
async function siteMutation<T>(
  path: string,
  options: Parameters<typeof request>[1] = {},
): Promise<SiteMutation<T>> {
  const envelope = await request<T>(path, { ...options, site: true });
  return { data: envelope.data, message: envelope.message ?? "" };
}

/**
 * 把后端返回的站内相对路径拼成浏览器可直接访问的绝对地址。
 *
 * 音频、封面这类由后端给出的 `audio_url` 形如 `/api/v1/user/novels/1/.../audio`，
 * 而页面与 API 是分域部署的：直接丢给 `<audio src>` 会打到前端域名上 404。
 * 这里只替换 origin，路径原样保留 —— 不改写 `/api/v1` 前缀，避免两处约定漂移。
 */
export function apiFileUrl(path: string): string {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  const origin = BASE.replace(/\/api\/v1$/, "");
  return `${origin}${path.startsWith("/") ? path : `/${path}`}`;
}

/* ------------------------------------------------------------------ auth */

/**
 * 登录结果：要么直接签发会话，要么要求两步验证。
 *
 * 开启两步验证的账号在密码（或验证码、通行密钥）通过后拿不到会话，
 * 只会拿到一张五分钟有效的票据；凭票据 + 动态码再换会话。
 */
export type LoginResult =
  | { user: SessionUser; tfa_required?: false }
  | { tfa_required: true; ticket: string };

export const siteAuthApi = {
  /** 当前会话。未登录时抛 401 ApiError，调用方据此决定是否跳登录。 */
  me: () => siteRequest<{ user: SessionUser; roles: string[] }>("/user/me"),

  /**
   * 登录 / 注册页的能力集合。前端只按它决定渲染哪些入口：
   * SMTP 没配好就没有验证码入口，站点关了密码登录就没有密码入口。
   */
  options: () => siteRequest<AuthOptions>("/user/auth/options"),

  /** 发送一次性验证码。无论邮箱是否存在都返回 sent: true（防枚举）。 */
  sendCode: (email: string, purpose: "login" | "register") =>
    siteRequest<{ sent: boolean; cooldown: number }>("/user/auth/code", {
      method: "POST",
      body: { email, purpose },
    }),

  loginWithCode: (email: string, code: string) =>
    siteRequest<LoginResult>("/user/auth/code/login", {
      method: "POST",
      body: { email, code },
    }),

  /**
   * 发送手机号验证码。与邮箱一致：无论号码是否存在都返回 sent: true。
   * purpose 决定用途（登录 / 注册），绑定另走 `/user/me/phone/code`。
   */
  sendSMSCode: (phone: string, purpose: "login" | "register") =>
    siteRequest<{ sent: boolean; cooldown: number }>("/user/auth/sms/code", {
      method: "POST",
      body: { phone, purpose },
    }),

  loginWithSMS: (phone: string, code: string) =>
    siteRequest<LoginResult>("/user/auth/sms/code/login", {
      method: "POST",
      body: { phone, code },
    }),

  login: (login: string, password: string) =>
    siteRequest<LoginResult>("/user/auth/login", {
      method: "POST",
      body: { login, password },
    }),

  /** 两步验证第二段：票据 + 动态码（或备用码）换取会话。 */
  loginTFA: (ticket: string, code: string) =>
    siteMutation<{ user: SessionUser }>("/user/auth/tfa", {
      method: "POST",
      body: { ticket, code },
    }),

  register: (input: {
    username: string;
    /** 手机号注册时邮箱可以留空。 */
    email?: string;
    phone?: string;
    password: string;
    code?: string;
    ref?: string;
    /**
     * 协议同意标记。服务端会校验（站点要求同意时缺失即 422），
     * 因此这不是「前端拦一下」的装饰，而是留痕的依据。
     */
    agreed?: boolean;
  }) =>
    siteRequest<{ user: SessionUser }>("/user/auth/register", {
      method: "POST",
      body: input,
    }),

  /**
   * 记录一次推广点击：把落地页 URL 上的 ?ref= 交给服务端落 Cookie。
   *
   * 服务端不返回内容（204），无效码也不会报错——归因失败不该让读者看到
   * 任何提示，他只是在逛一个带参数的链接而已。
   */
  captureReferral: (code: string) =>
    siteRequest<void>("/user/auth/referral", { method: "POST", body: { code } }),
  logout: () => siteRequest<{ logged_out: boolean }>("/user/auth/logout", { method: "POST" }),

  /* ------------------------------------------------ OAuth 首次建号：同意 */

  /**
   * 非消费式预校验。
   *
   * 页面加载、刷新、勾选重试都可以反复调用；服务端只读不消费。
   * 真正的消费只发生在 complete，且仅当 agreed 为 true。
   */
  oauthConsentValidate: (consentToken: string, provider?: string) =>
    siteRequest<{
      provider: string;
      nickname: string;
      email: string;
      next: string;
      legal: Partial<Record<"terms" | "privacy", { version: string; effective_at: string }>>;
    }>("/user/auth/oauth/consent/validate", {
      method: "POST",
      body: { consent_token: consentToken, provider },
    }),

  /** 一次性消费凭证并建号。成功后会话 Cookie 已下发。 */
  oauthConsentComplete: (consentToken: string, agreed: boolean) =>
    siteRequest<{ user: SessionUser; redirect: string }>("/user/auth/oauth/complete", {
      method: "POST",
      body: { consent_token: consentToken, agreed },
    }),

  /* ---------------------------------------------------------- 找回密码 */

  requestReset: (email: string) =>
    siteRequest<{ sent: boolean }>("/user/auth/password/forgot", {
      method: "POST",
      body: { email },
    }),

  /** 打开重置页时先探一次令牌，失效就立刻提示而不是等填完再报错。 */
  checkResetToken: (token: string) =>
    siteRequest<{ valid: boolean; email: string }>("/user/auth/password/reset", { params: { token } }),

  resetPassword: (token: string, password: string) =>
    siteRequest<{ reset: boolean }>("/user/auth/password/reset", {
      method: "POST",
      body: { token, password },
    }),

  /* ------------------------------------------------------------ Passkey */

  passkeyLoginBegin: (email?: string) =>
    siteRequest<{ challenge_id: string; options: PublicKeyCredentialRequestOptionsJSON }>(
      "/user/auth/passkey/login",
      { method: "POST", body: { email: email ?? "" } },
    ),

  passkeyLoginFinish: (challengeId: string, credential: unknown, email?: string) =>
    siteRequest<LoginResult>("/user/auth/passkey/login/finish", {
      method: "POST",
      body: { challenge_id: challengeId, credential, email: email ?? "" },
    }),
};

/**
 * 浏览器直接跳转的第三方登录入口。
 *
 * 用 <a href> 而不是 fetch：整个流程要离开本站去第三方授权页，
 * fetch 拿到 302 也不会自动跟随。
 */
export function oauthStartURL(provider: string, next: string): string {
  const qs = new URLSearchParams({ next });
  return `${BASE}/user/auth/oauth/${encodeURIComponent(provider)}/start?${qs.toString()}`;
}

/**
 * 「已登录用户绑定第三方」的授权入口。
 *
 * 与 oauthStartURL 走**不同的路径**（/bind 而不是 /start），这不是冗余：
 * /start 的回调不看会话，FindBinding 命中就直接签发那个账号的会话，
 * 已登录用户点下去会被静默切换成第三方账号对应的用户。/bind 要求会话，
 * 并把 uid 写进 state，回调只做绑定、不重新签会话。
 *
 * 用 <a href> 打开：整页要跳去第三方授权页，按钮 + router.push 会丢掉
 * 「在新标签打开」等原生行为。
 */
export function oauthBindURL(provider: string, next: string): string {
  const qs = new URLSearchParams({ next });
  return `${BASE}/user/auth/oauth/${encodeURIComponent(provider)}/bind?${qs.toString()}`;
}

/** `GET /user/auth/options` 的返回结构。 */
export interface AuthOptions {
  email_code: { enabled: boolean; cooldown: number; ttl_minutes: number };
  /** 手机号短信验证码登录。需要后台开启「允许手机号登录」并配好短信服务商。 */
  phone_code: { enabled: boolean; cooldown: number; ttl_minutes: number };
  /**
   * 短信服务能力。账号设置页的绑定、换绑、解绑只认这一项：
   * 它和「允许手机号登录」是两个独立开关，不能互相代表。
   */
  sms: { enabled: boolean; cooldown: number; ttl_minutes: number };
  password: { enabled: boolean };
  register: {
    enabled: boolean;
    /** 注册验证方式，后端已归一化为 none | email | phone。 */
    verify: "none" | "email" | "phone";
    password_min: number;
    password_max: number;
    omit_password_confirm: boolean;
    agreement_required: boolean;
    agreement_url: string;
    privacy_url: string;
    /**
     * 推广注册。`field` 是注册页推广码的呈现方式，服务端已按总开关归一化：
     * 总开关关掉时恒为 `hidden`，前端不要再自己判断。
     */
    referral: { enabled: boolean; field: "hidden" | "optional" | "required" };
  };
  /** 找回密码是否可用（依赖 SMTP）。 */
  password_reset: { enabled: boolean };
  /** WebAuthn 通行密钥。 */
  passkey: { enabled: boolean };
  /** 已启用的第三方登录平台，例如 ["github","google"]。 */
  providers: string[];
}

/* ---------------------------------------------------------------- account */

/** 可在设置里关闭的站内信类型；与后端 `notify.MuteableTypes` 保持一致。 */
export type MutableNotifyType = "system" | "forum_reply" | "forum_mention" | "level_up";

/**
 * 通知偏好。
 *
 * 后端把它当作不解释的 JSON 存进 `user_profiles.prefs.notify`，
 * 缺失的键按「接收」处理，因此前端读回后要用默认值补齐。
 */
export interface NotificationPrefs {
  types: Record<string, boolean>;
  /** 是否同时把站内信发到邮箱；站点邮件总开关仍由后台决定。 */
  email: boolean;
}

/** 两步验证状态。 */
export interface TFAState {
  enabled: boolean;
  added_at?: string | null;
  /** 还没用掉的备用码数量。 */
  backup_codes_left: number;
}

/**
 * 一次两步验证绑定草稿。
 *
 * 每次 setup 都会重建：secret 与备用码只在这个响应里出现一次，
 * qr_data_url 是服务端生成的 PNG data URL，前端不引入二维码依赖。
 */
export interface TFASetup {
  secret: string;
  otpauth_url: string;
  qr_data_url: string;
  backup_codes: string[];
  issuer: string;
  account: string;
}

/** 一条登录会话（活跃设备）。 */
export interface LoginSession {
  id: number;
  ip: string;
  ua: string;
  created_at: string;
  expires_at: string;
  /** 当前浏览器就是这条会话。 */
  current: boolean;
}

export const siteAccountApi = {
  updateProfile: (input: {
    display_name?: string;
    bio?: string;
    website?: string;
    signature?: string;
    location?: string;
  }) => siteMutation<{ user: SessionUser }>("/user/me", { method: "PATCH", body: input }),

  changePassword: (oldPassword: string, newPassword: string) =>
    siteMutation<{ changed: boolean }>("/user/me/password", {
      method: "POST",
      body: { old_password: oldPassword, new_password: newPassword },
    }),

  /** 发送绑定手机号的验证码。手机号已被占用时后端直接返回 409。 */
  sendPhoneCode: (phone: string) =>
    siteMutation<{ sent: boolean; cooldown: number }>("/user/me/phone/code", {
      method: "POST",
      body: { phone },
    }),

  /** 给当前已绑定的手机号发确认码：换绑的旧号验证与解绑共用。 */
  sendCurrentPhoneCode: () =>
    siteMutation<{ sent: boolean; cooldown: number }>("/user/me/phone/code/current", {
      method: "POST",
    }),

  /** 绑定或换绑手机号。换绑时后端要求同时带上当前号码的验证码 `oldCode`。 */
  bindPhone: (phone: string, code: string, oldCode?: string) =>
    siteMutation<{ user: SessionUser }>("/user/me/phone", {
      method: "POST",
      body: oldCode ? { phone, code, old_code: oldCode } : { phone, code },
    }),

  /** 解绑手机号。必须验证当前号码，后端不接受无验证的解绑。 */
  unbindPhone: (code: string) =>
    siteMutation<{ unbound: boolean }>("/user/me/phone/unbind", {
      method: "POST",
      body: { code },
    }),

  /** 上传头像：服务端裁剪成正方形并按后台设置压缩，返回可直接显示的直链。 */
  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return siteFormRequest<{ attachment_id: number; avatar_url: string }>("/user/me/avatar", form);
  },

  removeAvatar: () =>
    siteRequest<{ cleared: boolean; avatar_url: string }>("/user/me/avatar", { method: "DELETE" }),

  wallet: () => siteRequest<WalletBalance>("/user/me/wallet"),

  bookshelf: () => siteRequest<{ items: ShelfItem[] }>("/user/me/bookshelf"),

  continueReading: (limit = 10) =>
    siteRequest<{ items: ReadingItem[] }>("/user/me/continue-reading", { params: { limit } }),

  readingActivity: (days = 365) =>
    siteRequest<ReadingActivity>("/user/me/reading-activity", { params: { days } }),

  referral: () => siteRequest<ReferralStats>("/user/me/referral"),

  commissions: (page = 1, pageSize = 20) =>
    siteRequest<SitePage<CommissionRow>>("/user/me/commissions", {
      params: { page, page_size: pageSize },
    }),

  oauthBindings: () => siteRequest<{ items: string[] }>("/user/me/oauth"),

  oauthUnbind: (provider: string) =>
    siteRequest<{ unbound: boolean }>(`/user/me/oauth/${encodeURIComponent(provider)}`, {
      method: "DELETE",
    }),

  notifications: (page = 1, pageSize = 20) =>
    siteRequest<{ items: NotificationItem[]; total: number; page: number; page_size: number }>(
      "/user/me/notifications",
      { params: { page, page_size: pageSize } },
    ),

  rechargeOrder: (number: string) =>
    siteRequest<{ order_number: string; status: string; paid: boolean; amount_minor: number }>(
      `/user/me/recharge/orders/${encodeURIComponent(number)}`,
    ),

  markNotificationsRead: () =>
    siteRequest<{ updated: number }>("/user/me/notifications/read-all", { method: "POST" }),

  notificationBadge: () => siteRequest<{ unread: number }>("/user/me/notifications/badge"),

  notificationPrefs: () =>
    siteRequest<{ prefs: Record<string, unknown> | null }>("/user/me/notification-prefs"),

  /** 覆盖写入：提交完整快照，缺失的键由后端按「接收」处理。 */
  saveNotificationPrefs: (prefs: NotificationPrefs) =>
    siteMutation<{ saved: boolean }>("/user/me/notification-prefs", {
      method: "PUT",
      body: { prefs },
    }),

  /* ------------------------------------------------------- 两步验证（TOTP） */

  tfa: () => siteRequest<TFAState>("/user/me/tfa"),

  /** 生成新的密钥草稿与备用码；已开启时会返回 409。 */
  setupTFA: () => siteRequest<TFASetup>("/user/me/tfa/setup", { method: "POST" }),

  /** 校验六位动态码。false 表示码不对，不是请求失败。 */
  verifyTFA: (code: string) =>
    siteRequest<{ valid: boolean }>("/user/me/tfa/verify", {
      method: "POST",
      body: { code },
    }),

  enableTFA: () => siteMutation<TFAState>("/user/me/tfa/enable", { method: "POST" }),

  /** 关闭两步验证需要当前动态码或一个未使用的备用码。 */
  disableTFA: (code: string) =>
    siteMutation<{ enabled: boolean }>("/user/me/tfa", {
      method: "DELETE",
      body: { code },
    }),

  /* ------------------------------------------------------------ 登录设备 */

  sessions: () => siteRequest<{ items: LoginSession[] }>("/user/me/sessions"),

  revokeSession: (id: number) =>
    siteMutation<{ revoked: boolean; current: boolean }>(`/user/me/sessions/${id}`, {
      method: "DELETE",
    }),

  revokeOtherSessions: () =>
    siteMutation<{ revoked: number }>("/user/me/sessions/revoke-others", { method: "POST" }),

  rechargeOptions: () =>
    siteRequest<{
      enabled: boolean;
      tiers: {
        title: string;
        pay_minor: number;
        bonus_minor: number;
        pay: string;
        bonus: string;
        coins: number;
      }[];
      custom_min: string;
      custom_max: string;
      methods: string[];
      /** 后台「启用卡密充值」开关：true 时充值页展示卡密兑换区块。 */
      card_pass_enabled: boolean;
    }>("/user/me/recharge/options"),

  createRecharge: (input: {
    tier_index?: number;
    amount?: string;
    payment_method: string;
    /** 可选券码：现金支付时由服务端校验并落优惠金额。 */
    coupon_code?: string;
  }) =>
    siteMutation<{
      order: Record<string, unknown>;
      paid: boolean;
      mode?: string;
      payment_url?: string;
      code_url?: string;
    }>("/user/me/recharge", { method: "POST", body: input }),

  /**
   * 优惠券优惠预览（只读，不占用次数）。
   *
   * 提交券码、商品类型与订单金额，服务端只做校验与试算，返回券标题、
   * 优惠金额与应付金额；不预留、不核销。
   */
  previewCoupon: (input: {
    code: string;
    product_type: "recharge" | "vip";
    amount_minor: number;
  }) =>
    siteRequest<CouponPreview>("/user/me/coupons/preview", {
      method: "POST",
      body: input,
    }),

  /** 兑换卡密：写操作，成功后服务端返回「兑换成功 / 该卡密已兑换」。 */
  redeemCard: (input: { card_no: string; password: string }) =>
    siteMutation<RedeemResult>("/user/me/redeem", { method: "POST", body: input }),
};

/** `POST /user/me/coupons/preview` 的返回结构。 */
export interface CouponPreview {
  coupon: { code: string; title: string };
  discount_minor: number;
  discount: string;
  amount_minor: number;
  amount: string;
}

/** `POST /user/me/redeem` 的返回结构，按卡类型不同字段各有侧重。 */
export interface RedeemResult {
  type: string;
  amount_minor: number;
  amount: string;
  points: number;
  vip_level: number;
  vip_days: number;
  replayed: boolean;
}

/* ---------------------------------------------------------------- novels */

/** 一条进行中的催更悬赏。金额均为书币最小单位。 */
export interface UrgeItem {
  id: number;
  target_words: number;
  baseline_words: number;
  progress_words: number;
  pool_coins: number;
  backers_count: number;
  deadline_at: string;
  created_at: string;
  /** 当前读者在这条悬赏里仍在托管的投入；未登录或未参与为 0。 */
  my_coins: number;
}

/** 发起与投入的业务边界，由后端下发，前端不另写一份。 */
export interface UrgeLimits {
  min_target_words: number;
  max_target_words: number;
  min_days: number;
  max_days: number;
  max_coins: number;
}

export interface UrgesPayload {
  items: UrgeItem[];
  signed_in: boolean;
  /** 当前读者就是本书作者：能看进度，但不能参与自己作品的悬赏。 */
  is_author: boolean;
  limits: UrgeLimits;
}

export const siteNovelApi = {
  /** 书架开关。请求体是目标状态而不是切换，重复提交幂等。 */
  setShelf: (bookId: number, bookmarked: boolean, channel?: string) =>
    siteMutation<{ bookmarked: boolean }>(`/user/novels/${bookId}/shelf`, {
      method: "PUT",
      body: { bookmarked, channel },
    }),

  setAutoSubscribe: (bookId: number, autoSubscribe: boolean) =>
    siteMutation<{ auto_subscribe: boolean }>(`/user/novels/${bookId}/subscribe`, {
      method: "PUT",
      body: { auto_subscribe: autoSubscribe },
    }),

  unlockChapter: (bookId: number, chapterId: number) =>
    siteMutation<{ receipt: Receipt }>(`/user/novels/${bookId}/chapters/${chapterId}/unlock`, {
      method: "POST",
    }),

  unlockBatch: (bookId: number, scope: "next10" | "next50" | "rest", afterNo: number) =>
    siteMutation<{ receipt: Receipt }>(`/user/novels/${bookId}/unlock/batch`, {
      method: "POST",
      body: { scope, after_no: afterNo },
    }),

  unlockFull: (bookId: number) =>
    siteMutation<{ receipt: Receipt }>(`/user/novels/${bookId}/unlock/full`, { method: "POST" }),

  tip: (bookId: number, coins: number) =>
    siteMutation<{ tipped_coins: number }>(`/user/novels/${bookId}/tip`, {
      method: "POST",
      body: { coins },
    }),

  urges: (bookId: number) => siteRequest<UrgesPayload>(`/user/novels/${bookId}/urges`),

  createUrge: (bookId: number, input: { target_words: number; days: number; coins: number }) =>
    siteMutation<{ stake: unknown }>(`/user/novels/${bookId}/urges`, {
      method: "POST",
      body: input,
    }),

  contributeUrge: (bookId: number, stakeId: number, coins: number) =>
    siteMutation<{ contribution: unknown }>(`/user/novels/${bookId}/urges/${stakeId}/contribute`, {
      method: "POST",
      body: { coins },
    }),

  /**
   * 阅读心跳：累计时长、阅读进度（万分位）与当前位置的段落锚点。
   *
   * `para_hash` 让后端记住「停在哪一段」，读者重进本章时可以直接滚回去。
   */
  heartbeat: (bookId: number, chapterId: number, seconds: number, progressBp: number, paraHash = "") =>
    siteRequest<{ recorded: boolean }>(
      `/user/novels/${bookId}/chapters/${chapterId}/heartbeat`,
      { method: "POST", body: { seconds, progress_bp: progressBp, para_hash: paraHash } },
    ),

  /** 请求为本章合成听书音频。仅作者与管理员可用，其余身份会被 403/404。 */
  requestAudio: (bookId: number, chapterId: number) =>
    siteMutation<{ queued: boolean }>(`/user/novels/${bookId}/chapters/${chapterId}/tts`, {
      method: "POST",
    }),
};

/* ----------------------------------------------------------- 目录（客户端） */

/**
 * 目录的客户端形状。
 *
 * 与 `lib/api/catalog.ts` 的服务端类型一一对应，但那边带 `server-only`，
 * 浏览器的「加载更多 / 选卷 / 搜索」只能在这里取。类型定义放在本文件，
 * 服务端用 `import type` 复用，避免同一份 API 形状写两遍。
 */
export interface TocEntry {
  id: number;
  chapter_no: number;
  title: string;
  word_count: number;
  access_type: string;
  is_access_override: boolean;
  price_coins: number;
  volume_id: number;
  volume_title: string;
  /** free | vip | paid | owned */
  state: string;
  current: boolean;
}

export interface TocVolume {
  id: number;
  title: string;
  chapter_count: number;
  first_chapter_no: number;
  last_chapter_no: number;
}

export interface TocLastRead {
  chapter_id: number;
  chapter_no: number;
  title: string;
  para_hash: string;
}

export interface TocPage {
  items: TocEntry[];
  total: number;
  page: number;
  page_size: number;
  /** asc | desc */
  order: string;
  volumes: TocVolume[];
  last_read: TocLastRead | null;
}

/** 相邻章节（含标题，翻页卡可直接展示）。 */
export interface ChapterNav {
  id: number;
  chapter_no: number;
  title: string;
}

/** 目录查询参数。只拼非空项，避免空值进 URL 命中不了缓存。 */
export interface TocQuery {
  page?: number;
  pageSize?: number;
  current?: number;
  currentId?: number;
  volumeId?: number;
  q?: string;
}

export function tocQueryString(query: TocQuery): string {
  const qs = new URLSearchParams();
  if (query.page) qs.set("page", String(query.page));
  if (query.pageSize !== undefined) qs.set("page_size", String(query.pageSize));
  if (query.current) qs.set("current", String(query.current));
  if (query.currentId) qs.set("current_id", String(query.currentId));
  if (query.volumeId) qs.set("volume_id", String(query.volumeId));
  if (query.q) qs.set("q", query.q);
  return qs.toString();
}

export const siteCatalogApi = {
  /**
   * 目录窗口。
   *
   * `page_size` 缺省由后端取 100；传 0 表示整本（详情页的锚点列表用）。
   * 响应里的 `last_read` 随会话变化，因此这个接口不吃共享缓存。
   */
  toc: (bookId: number, query: TocQuery = {}) => {
    const qs = tocQueryString(query);
    return siteRequest<TocPage>(`/user/novels/${bookId}/toc${qs ? `?${qs}` : ""}`);
  },
};

/* ------------------------------------------------------- 阅读器偏好同步 */

/**
 * 阅读器偏好。
 *
 * 后端把它当作不解释的 JSON 存进 `user_profiles.prefs.reader`，字段随阅读器
 * UI 一起演进，因此前端与后端之间没有一份共享的类型定义 —— 这里是唯一的
 * 形状声明，读回来的未知键一律丢弃（否则旧版本的脏数据会带进新 UI）。
 */
export const siteReaderApi = {
  getPrefs: () => siteRequest<{ prefs: Record<string, unknown> | null }>("/user/me/reader-prefs"),

  /** 覆盖写入：提交的是完整快照，「恢复默认」靠删键表达，PATCH 做不到。 */
  savePrefs: (prefs: Record<string, unknown>) =>
    siteRequest<{ saved: boolean }>("/user/me/reader-prefs", {
      method: "PUT",
      body: { prefs },
    }),
};

/* ----------------------------------------------------- comments, reviews */

export interface ParaComment {
  id: number;
  parent_id: number;
  chapter_id: number;
  para_hash: string;
  para_snippet: string;
  user_id: number;
  author_name: string;
  content: string;
  image_url: string;
  like_count: number;
  reply_count: number;
  is_author_liked: boolean;
  liked: boolean;
  mine: boolean;
  created_at: string;
}

export const siteReviewApi = {
  listComments: (bookId: number, chapterId: number, paraHash: string, limit = 50) =>
    siteRequest<{ items: ParaComment[] }>(
      `/user/novels/${bookId}/chapters/${chapterId}/comments`,
      { params: { para_hash: paraHash, limit } },
    ),

  createComment: (
    bookId: number,
    chapterId: number,
    input: { para_hash: string; content: string; parent_id?: number; image_url?: string },
  ) =>
    siteMutation<{ comment: ParaComment; visibility: string }>(
      `/user/novels/${bookId}/chapters/${chapterId}/comments`,
      { method: "POST", body: input },
    ),

  likeComment: (bookId: number, chapterId: number, commentId: number) =>
    siteRequest<{ liked: boolean; like_count: number }>(
      `/user/novels/${bookId}/chapters/${chapterId}/comments/${commentId}/like`,
      { method: "POST" },
    ),

  myReview: (bookId: number) =>
    siteRequest<{
      review: Record<string, unknown> | null;
      eligible: boolean;
      reason: string;
      snapshot?: { read_chapters: number; read_seconds: number };
    }>(`/user/novels/${bookId}/reviews/mine`),

  createReview: (
    bookId: number,
    input: { rating: number; title: string; content: string; attitude?: string; tags?: string[] },
  ) => siteMutation<{ review: unknown; status: string }>(`/user/novels/${bookId}/reviews`, {
    method: "POST",
    body: input,
  }),
};

/* ----------------------------------------------------------------- forum */

export const siteForumApi = {
  createTopic: (input: { plate_id: number; title: string; content: string; type?: string }) =>
    siteRequest<{ topic: unknown; visibility: string }>("/user/forum/topics", {
      method: "POST",
      body: input,
    }),

  createReply: (topicId: number, content: string, parentId = 0) =>
    siteMutation<{ reply: unknown }>(`/user/forum/topics/${topicId}/replies`, {
      method: "POST",
      body: { content, parent_id: parentId },
    }),

  score: (topicId: number, value: 1 | -1 | 0) =>
    siteRequest<{ score: number; mine: number }>(`/user/forum/topics/${topicId}/score`, {
      method: "POST",
      body: { value },
    }),

  favorite: (topicId: number) =>
    siteRequest<{ favorited: boolean; count: number }>(`/user/forum/topics/${topicId}/favorite`, {
      method: "POST",
    }),

  vote: (topicId: number, options: number[]) =>
    siteRequest<{ results: unknown[] }>(`/user/forum/topics/${topicId}/vote`, {
      method: "POST",
      body: { options },
    }),

  subscribe: (topicId: number) =>
    siteRequest<{ subscribed: boolean }>(`/user/forum/topics/${topicId}/subscribe`, {
      method: "POST",
    }),

  adopt: (topicId: number, replyId: number) =>
    siteRequest<{ adopted: boolean }>(`/user/forum/topics/${topicId}/adopt/${replyId}`, {
      method: "POST",
    }),

  likeReply: (replyId: number) =>
    siteRequest<{ liked: boolean; like_count: number }>(`/user/forum/replies/${replyId}/like`, {
      method: "POST",
    }),

  followPlate: (slug: string, follow: boolean) =>
    siteRequest<{ following: boolean }>(`/user/forum/plates/${slug}/follow`, {
      method: "POST",
      body: { follow },
    }),
};

/* ---------------------------------------------------------------- studio */

/**
 * 码字台写入接口返回的章节视图。
 *
 * 三个端点返回的形状并不完全一致：create / publish 走 studioChapterView
 * （带计算字段 has_pending），update 直接返回模型（没有 has_pending）。
 * 前端只取自己用得到的字段，缺失项按 audit_status 推导。
 */
export interface StudioChapterResult {
  id: number;
  chapter_no: number;
  title: string;
  status: string;
  audit_status: string;
  audit_reject_reason?: string;
  word_count?: number;
  published_at?: string | null;
  scheduled_publish_at?: string | null;
  has_pending?: boolean;
}

export const siteStudioApi = {
  home: () => siteRequest<{ books: unknown[] }>("/user/studio"),

  precheck: (text: string) =>
    siteRequest<{ blocked: boolean; hits: string[] }>("/user/studio/precheck", {
      method: "POST",
      body: { text },
    }),

  createBook: (input: Record<string, unknown>) =>
    siteRequest<{ book: unknown }>("/user/studio/books", { method: "POST", body: input }),

  book: (bookId: number, params?: Record<string, unknown>) =>
    siteRequest<{ book: unknown; stats: unknown; chapters: unknown; tag_ids?: number[] }>(
      `/user/studio/books/${bookId}`,
      { params },
    ),

  updateBook: (bookId: number, input: Record<string, unknown>) =>
    siteMutation<{ saved: boolean }>(`/user/studio/books/${bookId}`, {
      method: "PATCH",
      body: input,
    }),

  /** 上传封面：服务端裁成 3:4 竖版并压缩，返回可直接显示的直链。 */
  uploadCover: (bookId: number, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return siteFormRequest<{ attachment_id: number; cover_url: string }>(
      `/user/studio/books/${bookId}/cover`,
      form,
    );
  },

  removeCover: (bookId: number) =>
    siteMutation<{ cleared: boolean; cover_url: string }>(
      `/user/studio/books/${bookId}/cover`,
      { method: "DELETE" },
    ),

  setVisibility: (bookId: number, visibility: string, note = "") =>
    siteMutation<{ visibility: string }>(`/user/studio/books/${bookId}/visibility`, {
      method: "PUT",
      body: { visibility, note },
    }),

  updatePaywall: (bookId: number, input: Record<string, unknown>) =>
    siteMutation<{ book: unknown; affected: number }>(`/user/studio/books/${bookId}/paywall`, {
      method: "PUT",
      body: input,
    }),

  requestDeletion: (bookId: number, reason: string) =>
    siteMutation<{ book: unknown }>(`/user/studio/books/${bookId}/delete`, {
      method: "POST",
      body: { reason },
    }),

  cancelDeletion: (bookId: number) =>
    siteMutation<{ cancelled: boolean }>(`/user/studio/books/${bookId}/delete/cancel`, {
      method: "POST",
    }),

  chapter: (bookId: number, chapterId: number) =>
    siteRequest<{ chapter: unknown }>(`/user/studio/books/${bookId}/chapters/${chapterId}`),

  createChapter: (bookId: number, input: Record<string, unknown>, idempotencyKey?: string) =>
    siteMutation<{ chapter: StudioChapterResult; replayed?: boolean }>(
      `/user/studio/books/${bookId}/chapters`,
      { method: "POST", body: input, idempotencyKey },
    ),

  updateChapter: (bookId: number, chapterId: number, input: Record<string, unknown>) =>
    siteMutation<{ chapter: StudioChapterResult }>(
      `/user/studio/books/${bookId}/chapters/${chapterId}`,
      { method: "PUT", body: input },
    ),

  autosave: (bookId: number, chapterId: number, input: Record<string, unknown>) =>
    siteRequest<{ chapter_id: number; saved_at: string }>(
      `/user/studio/books/${bookId}/chapters/${chapterId}/autosave`,
      { method: "POST", body: input },
    ),

  publish: (bookId: number, chapterId: number) =>
    siteMutation<{ chapter: StudioChapterResult }>(
      `/user/studio/books/${bookId}/chapters/${chapterId}/publish`,
      { method: "POST" },
    ),

  /** schedule_at 收 datetime-local 的 `YYYY-MM-DDTHH:MM`，后端按站点时区解释。 */
  schedule: (bookId: number, chapterId: number, scheduleAt: string) =>
    siteMutation<{ chapter: StudioChapterResult }>(
      `/user/studio/books/${bookId}/chapters/${chapterId}/schedule`,
      { method: "POST", body: { schedule_at: scheduleAt } },
    ),

  deleteChapter: (bookId: number, chapterId: number) =>
    siteMutation<{ deleted: boolean }>(`/user/studio/books/${bookId}/chapters/${chapterId}`, {
      method: "DELETE",
    }),
};

/* -------------------------------------------------------- 作者签约与授权 */

/** 与后端的 status 白名单一一对应，前端只用来决定徽标颜色与可用动作。 */
export type SiteContractStatus =
  | "draft"
  | "pending_review"
  | "rejected"
  | "pending_sign"
  | "pending_platform_sign"
  | "active"
  | "terminating"
  | "terminated"
  | "expired";

export interface SiteContractTemplate {
  id: number;
  template_key: string;
  title: string;
  revision_id: number;
  revision_no: number;
  body_md: string;
  content_hash: string;
  effective_at: string | null;
}

export interface SiteContract {
  id: number;
  contract_uuid: string;
  status: SiteContractStatus;
  status_label: string;
  template_title: string;
  template_version: number;
  exclusive: boolean;
  revenue_share_bp: number;
  settlement_cycle: string;
  min_guarantee_minor: number;
  applied_at: string | null;
  sign_deadline: string | null;
  effective_at: string | null;
  expires_at: string | null;
  terminated_at: string | null;
  terminate_reason: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface SiteBookGrant {
  id: number;
  contract_id: number | null;
  book_id: number;
  origin: "contract" | "legacy";
  scope: "exclusive" | "non_exclusive" | null;
  channels: unknown;
  revenue_share_bp: number | null;
  buyout_minor: number;
  status: "pending" | "active" | "revoked" | "expired";
  effective_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface SiteContractDetail {
  contract: SiteContract;
  body_md: string;
  grants: SiteBookGrant[];
}

/** 作者侧可见的稿酬对账单：只包含已确认（confirmed）的单据。 */
export interface SiteRoyaltyStatement {
  id: number;
  contract_id: number;
  author_id: number;
  period_start: string;
  period_end: string;
  status: "draft" | "confirmed" | "void";
  revenue_share_bp: number;
  gross_minor: number;
  income_minor: number;
  payable_minor: number;
  currency: string;
  item_count: number;
  settled_at: string | null;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface SiteContractApplicationInput {
  template_id: number;
  exclusive: boolean;
  revenue_share_bp: number;
  settlement_cycle: string;
  min_guarantee_minor: number;
  terms?: Record<string, unknown>;
  book_ids?: number[];
}

export const siteContractApi = {
  /** 已发布的账号主合同模板：作者申请时选用的条款版本。 */
  templates: () => siteRequest<{ items: SiteContractTemplate[] }>("/user/studio/contracts/templates"),

  list: (params?: { page?: number; page_size?: number; status?: SiteContractStatus | "" }) =>
    siteRequest<SitePage<SiteContract>>("/user/studio/contracts", { params }),

  detail: (contractId: number) =>
    siteRequest<SiteContractDetail>(`/user/studio/contracts/${contractId}`),

  apply: (input: SiteContractApplicationInput, idempotencyKey?: string) =>
    siteMutation<{ contract: SiteContract }>("/user/studio/contracts", {
      method: "POST",
      body: input,
      idempotencyKey,
    }),

  /** 仅 rejected 可改后重提，其他状态由后端拒绝并给出原因。 */
  resubmit: (contractId: number, input: SiteContractApplicationInput) =>
    siteMutation<{ contract: SiteContract }>(`/user/studio/contracts/${contractId}`, {
      method: "PUT",
      body: input,
    }),

  /** 撤回仅作用于 pending_review，合同回到 draft 后可重新提交。 */
  withdraw: (contractId: number) =>
    siteMutation<{ contract: SiteContract }>(`/user/studio/contracts/${contractId}`, {
      method: "DELETE",
    }),

  /** 签署验证码：优先短信，短信不可用时发邮箱；target 已脱敏，拿不到完整号码。 */
  sendSignCode: (contractId: number) =>
    siteMutation<{ sent: boolean; cooldown: number; channel: "sms" | "email"; target: string }>(
      `/user/studio/contracts/${contractId}/sign/code`,
      { method: "POST", idempotencyKey: crypto.randomUUID() },
    ),

  /** 电子签署：验证码校验通过后合同进入待平台签署。 */
  sign: (contractId: number, code: string) =>
    siteMutation<{ contract: SiteContract }>(`/user/studio/contracts/${contractId}/sign`, {
      method: "POST",
      body: { code },
      idempotencyKey: crypto.randomUUID(),
    }),

  /** 作品授权单：主合同生效后，按作品逐本申请独家/非独家授权。 */
  applyGrant: (
    contractId: number,
    input: {
      book_id: number;
      scope: "exclusive" | "non_exclusive";
      revenue_share_bp?: number;
      buyout_minor?: number;
    },
  ) =>
    siteMutation<{ grant: SiteBookGrant }>(`/user/studio/contracts/${contractId}/grants`, {
      method: "POST",
      body: input,
      idempotencyKey: crypto.randomUUID(),
    }),

  /** 撤回待审核的授权单；已生效的授权单需联系编辑走后台撤销。 */
  withdrawGrant: (contractId: number, grantId: number) =>
    siteMutation<{ grant: SiteBookGrant; withdrawn: boolean }>(
      `/user/studio/contracts/${contractId}/grants/${grantId}/withdraw`,
      { method: "POST", idempotencyKey: crypto.randomUUID() },
    ),

  /** 生效中的主合同申请解约：合同转「解约中」，审核通过前仍然有效。 */
  terminate: (contractId: number, reason: string) =>
    siteMutation<{ contract: SiteContract }>(`/user/studio/contracts/${contractId}/terminate`, {
      method: "POST",
      body: { reason },
      idempotencyKey: crypto.randomUUID(),
    }),

  /** 已确认的稿酬对账单：合同详情里展示，draft 不对作者展示。 */
  statements: (contractId: number) =>
    siteRequest<{ items: SiteRoyaltyStatement[] }>(
      `/user/studio/contracts/${contractId}/statements`,
    ),

  /** 签署凭证 PDF：只含双方签署留痕与事件流，不含收款账户。 */
  certificate: (contractId: number) =>
    requestBlob(`/user/studio/contracts/${contractId}/certificate`, { site: true }),
};

/* ------------------------------------------------------- 前台活动中心 */

/**
 * 活动奖励配置（`RewardSpec`）。字段都按奖励类型可选：
 * `bonus_coins` 用 `coins`/`expire_days`，`coupon` 用 `template_id`/`params`，
 * `exposure_quota` 用 `quota`，其余类型靠 `params` 承载自定义参数。
 */
export interface SiteCampaignReward {
  type: string;
  coins?: number;
  expire_days?: number;
  quota?: number;
  template_id?: number;
  params?: unknown;
}

/** 奖励节点状态：与后端 `NodeView.Status` 对齐。 */
export type SiteCampaignNodeStatus = "in_progress" | "claimable" | "claimed" | "grant_pending";

/** 活动详情里的单个档位/奖励节点（`NodeView`）。 */
export interface SiteCampaignNode {
  key: string;
  target: number;
  progress: number;
  status: SiteCampaignNodeStatus;
  reward: SiteCampaignReward;
  /** 机制自定义的附加信息，例如 task 的 `metric`。 */
  meta?: Record<string, unknown>;
}

/**
 * 活动展示区块（`ui_config.blocks` 的一项）。
 *
 * `ui_config` 在后端是不解释的 `json.RawMessage`，字段随区块类型演进，
 * 因此这里用一个宽松的扁平形状承载所有可能的键，未知字段忽略即可。
 */
export interface SiteCampaignUIBlock {
  type: string;
  title?: string;
  subtitle?: string;
  image?: string;
  link?: string;
  metric?: string;
  unit?: string;
  label?: string;
  style?: string;
  markdown?: string;
  text?: string;
  code?: string;
  month?: string;
}

export interface SiteCampaignUIConfig {
  blocks?: SiteCampaignUIBlock[];
}

/** 活动定义（`Campaign`）。只声明前台用得到的字段，其余保持宽松。 */
export interface SiteCampaign {
  id?: number;
  code: string;
  title: string;
  campaign_type: string;
  status: string;
  start_at?: string;
  end_at?: string;
  rule_config?: unknown;
  ui_config?: SiteCampaignUIConfig | null;
  version?: number;
}

/** 活动列表/详情视图（`CampaignView`）：活动本身 + 周期 + 用户进度 + 档位。 */
export interface SiteCampaignView {
  campaign: SiteCampaign;
  cycle_key: string;
  /** 指标键 -> 当前周期累计值；匿名访问为空对象。 */
  progress: Record<string, number>;
  nodes: SiteCampaignNode[];
}

/** 领取结果（`ClaimResult`）。`tier_key` 对通用接口即节点 key。 */
export interface SiteCampaignClaimResult {
  campaign_id: number;
  campaign_code: string;
  tier_key: string;
  cycle_key: string;
  coins: number;
  lot_id?: number;
  expires_at: string;
  replayed: boolean;
}

/** 签到结果（`CheckinResult`）：签到日期、连签天数与是否幂等重放。 */
export interface SiteCheckinResult {
  date: string;
  streak_days: number;
  replayed: boolean;
}

/**
 * 前台活动中心。
 *
 * 列表与详情匿名可读（登录态返回个人进度）；领取与签到是写操作，
 * `Idempotency-Key` 由 client.ts 自动按请求签名生成，调用点不用管。
 */
export const siteCampaignApi = {
  list: () => siteRequest<SiteCampaignView[]>("/user/campaigns"),

  detail: (code: string) =>
    siteRequest<SiteCampaignView>(`/user/campaigns/${encodeURIComponent(code)}`),

  claim: (code: string, nodeKey: string) =>
    siteMutation<SiteCampaignClaimResult>(
      `/user/campaigns/${encodeURIComponent(code)}/claim`,
      { method: "POST", body: { node_key: nodeKey } },
    ),

  checkin: (code: string) =>
    siteMutation<SiteCheckinResult>(`/user/campaigns/${encodeURIComponent(code)}/checkin`, {
      method: "POST",
    }),
};
