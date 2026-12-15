import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BarChart3,
  BookOpen,
  Coins,
  CreditCard,
  FileText,
  FileSignature,
  FingerprintPattern,
  ShieldAlert,
  Flag,
  Gift,
  Globe,
  HardDrive,
  Headphones,
  LayoutDashboard,
  Layers,
  Megaphone,
  KeyRound,
  MessageSquare,
  Settings2,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Tags,
  Ticket,
  Trophy,
  UserCog,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";

/** One leaf page in the admin. Route paths are preserved from the Vue app. */
export interface NavPage {
  key: string;
  label: string;
  route: string;
  /** Permission required to see the entry. Empty means always visible. */
  permission?: string;
  /** For settings pages: the server schema section to render. */
  schema?: { domain: string; section: string; title: string; desc: string };
  icon?: LucideIcon;
}

export interface NavGroup {
  key: string;
  label: string;
  icon: LucideIcon;
  /**
   * 分组默认权限：页面上没有显式 `permission` 时继承。
   *
   * 设置类页面全部由 SchemaPage 渲染，后端读取走 settings.view、保存走
   * settings.edit；没有默认值时这些页面既不会出现在菜单里，也不会被
   * 路由守卫拦住。页面级 `permission` 优先于这里。
   */
  permission?: string;
  pages: NavPage[];
}

/**
 * The single source of truth for routes and navigation.
 *
 * Settings pages carry `schema` and are rendered by the generic SchemaPage;
 * everything else has a bespoke component keyed by `key` in the router.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    key: "dashboard",
    label: "仪表盘",
    icon: LayoutDashboard,
    pages: [
      {
        key: "dashboard",
        label: "概览",
        route: "/dashboard/overview",
        icon: LayoutDashboard,
        permission: "dashboard.view",
      },
    ],
  },
  {
    key: "global",
    label: "全局设置",
    icon: Globe,
    permission: "settings.view",
    pages: [
      {
        key: "global-common",
        label: "站点信息",
        route: "/settings/global/common",
        icon: Globe,
        schema: { domain: "global", section: "common", title: "站点信息", desc: "站点名称、地址、时区与展示开关。" },
      },
      {
        key: "global-seo",
        label: "SEO",
        route: "/settings/global/seo",
        icon: Sparkles,
        schema: { domain: "global", section: "seo", title: "SEO 优化", desc: "标题模板、默认描述、sitemap 与结构化数据。" },
      },
      {
        key: "global-email",
        label: "邮件",
        route: "/settings/global/email",
        icon: MessageSquare,
        schema: { domain: "global", section: "email", title: "邮件", desc: "SMTP 发信配置。" },
      },
      {
        key: "global-layout",
        label: "显示与布局",
        route: "/settings/global/layout",
        icon: Sliders,
        schema: { domain: "global", section: "layout", title: "显示与布局", desc: "内容宽度、卡片风格、品牌色与页脚样式。" },
      },
      {
        key: "global-storage",
        label: "对象存储",
        route: "/settings/global/storage",
        icon: HardDrive,
        schema: { domain: "global", section: "storage", title: "对象存储", desc: "本地磁盘或 S3 兼容存储的端点、桶与访问前缀。改完即时生效。" },
      },
      {
        key: "global-tts",
        label: "听书合成",
        route: "/settings/global/tts",
        icon: Headphones,
        schema: { domain: "global", section: "tts", title: "听书合成", desc: "OpenAI 兼容的语音合成服务：服务地址、API Key、模型与音色。改完即时生效。" },
      },
      {
        key: "global-search",
        label: "搜索",
        route: "/settings/global/search",
        icon: FileText,
        schema: { domain: "global", section: "search", title: "搜索", desc: "站内搜索开关与高亮。" },
      },
      {
        key: "global-share",
        label: "社交分享",
        route: "/settings/global/share",
        icon: Globe,
        schema: { domain: "global", section: "share", title: "社交分享", desc: "分享平台开关。" },
      },
      {
        key: "global-custom-code",
        label: "自定义代码",
        route: "/settings/global/custom-code",
        icon: Wrench,
        schema: { domain: "global", section: "custom-code", title: "自定义代码", desc: "页头/页脚注入与自定义 CSS。" },
      },
    ],
  },
  {
    key: "content",
    label: "内容",
    icon: BookOpen,
    permission: "settings.view",
    pages: [
      { key: "content-pages", label: "站点内容", route: "/content/pages", icon: Megaphone, permission: "pages.view" },
      { key: "content-books", label: "小说作品", route: "/content/novel/books", icon: BookOpen, permission: "novel.books.manage" },
      { key: "content-categories", label: "小说分类", route: "/content/novel/categories", icon: Layers, permission: "novel.categories.manage" },
      { key: "content-tags", label: "小说标签", route: "/content/novel/tags", icon: Tags, permission: "novel.tags.manage" },
      { key: "content-chapters", label: "小说章节", route: "/content/novel/chapters", icon: FileText, permission: "novel.chapters.manage" },
      { key: "content-delete-review", label: "删除审核", route: "/content/novel/delete-review", icon: ShieldAlert, permission: "novel.delete.review" },
      {
        key: "content-novel-delete-policy",
        label: "作品删除策略",
        route: "/settings/novel/delete-policy",
        icon: ShieldAlert,
        schema: {
          domain: "novel",
          section: "delete-policy",
          title: "作品删除策略",
          desc: "删除冷却时长、到期处理方式与永久删除的清理范围。",
        },
      },
    ],
  },
  {
    key: "contract",
    label: "签约与合同",
    icon: FileSignature,
    pages: [
      {
        key: "contract-templates",
        label: "合同模板",
        route: "/contracts/templates",
        icon: FileText,
        permission: "contract.templates.manage",
      },
      {
        key: "contract-applications",
        label: "签约审核",
        route: "/contracts/applications",
        icon: FileSignature,
        permission: "contract.review",
      },
      {
        key: "contract-grants",
        label: "作品授权",
        route: "/contracts/grants",
        icon: BookOpen,
        permission: "contract.review",
      },
    ],
  },
  {
    key: "recommend",
    label: "推荐与审核",
    icon: Layers,
    pages: [
      { key: "recommend-pools", label: "赛马流量池", route: "/recommend/pools", icon: Layers, permission: "recommend.pools.manage" },
      { key: "recommend-moderation", label: "极速审核台", route: "/recommend/moderation", icon: ShieldCheck, permission: "moderation.review" },
      { key: "recommend-words", label: "敏感词库", route: "/recommend/words", icon: Shield, permission: "moderation.review" },
    ],
  },
  {
    key: "campaign",
    label: "活动与榜单",
    icon: Gift,
    pages: [
      { key: "campaign-activity", label: "活动运营", route: "/campaign/activity", icon: Gift, permission: "campaign.manage" },
      { key: "campaign-leaderboards", label: "榜单监控", route: "/campaign/leaderboards", icon: Trophy, permission: "leaderboard.manage" },
    ],
  },
  {
    key: "community",
    label: "社区",
    icon: Users,
    permission: "settings.view",
    pages: [
      {
        key: "community-publishing",
        label: "发帖与审核",
        route: "/settings/forum/publishing",
        icon: MessageSquare,
        schema: { domain: "forum", section: "publishing", title: "发帖与审核", desc: "发帖权限、审核策略与限制。" },
      },
      {
        key: "community-engagement",
        label: "互动",
        route: "/settings/forum/engagement",
        icon: Activity,
        schema: { domain: "forum", section: "engagement", title: "互动", desc: "评分、收藏与点赞规则。" },
      },
      {
        key: "community-reward",
        label: "积分与经验",
        route: "/settings/forum/reward",
        icon: Coins,
        schema: { domain: "forum", section: "reward", title: "积分与经验", desc: "发帖与互动的积分奖励。" },
      },
      {
        key: "community-display",
        label: "显示与访问",
        route: "/settings/forum/display",
        icon: Sliders,
        schema: { domain: "forum", section: "display", title: "显示与访问", desc: "版块显示与访问门槛。" },
      },
    ],
  },
  {
    key: "users",
    label: "用户与互动",
    icon: UserCog,
    permission: "settings.view",
    pages: [
      { key: "users-list", label: "用户管理", route: "/users/list", icon: Users, permission: "users.view" },
      { key: "users-levels", label: "等级与勋章", route: "/users/levels", icon: Trophy, permission: "levels.view" },
      { key: "users-identity", label: "实名审核", route: "/users/identity", icon: ShieldCheck, permission: "users.identity" },
      { key: "users-reports", label: "举报处理", route: "/users/reports", icon: Flag, permission: "reports.manage" },
      { key: "users-tickets", label: "工单", route: "/users/tickets", icon: Ticket, permission: "tickets.view" },
      { key: "users-broadcast", label: "站内信", route: "/users/broadcast", icon: Megaphone, permission: "notifications.broadcast" },
      {
        key: "users-auth",
        label: "注册与登录",
        route: "/settings/users/auth",
        icon: KeyRound,
        schema: { domain: "users", section: "auth", title: "注册与登录", desc: "开放注册、验证码登录、密码策略与协议。" },
      },
      {
        key: "users-oauth",
        label: "第三方登录",
        route: "/settings/users/oauth",
        icon: Globe,
        schema: { domain: "users", section: "oauth", title: "第三方登录", desc: "GitHub、Gitee、QQ 与 Google 的客户端凭据。" },
      },
      {
        key: "users-passkey",
        label: "通行密钥",
        route: "/settings/users/passkey",
        icon: FingerprintPattern,
        schema: { domain: "users", section: "passkey", title: "通行密钥", desc: "指纹、面容或设备 PIN 登录。RP ID 必须与站点域名一致。" },
      },
      {
        key: "users-sms",
        label: "短信接口",
        route: "/settings/users/sms",
        icon: MessageSquare,
        schema: { domain: "users", section: "sms", title: "短信接口", desc: "手机号验证码登录、注册与绑定短信。" },
      },
    ],
  },
  {
    key: "permissions",
    label: "安全与权限",
    icon: Shield,
    permission: "settings.view",
    pages: [
      { key: "permissions-roles", label: "角色与权限点", route: "/permissions/roles", icon: ShieldCheck, permission: "permissions.manage" },
      { key: "permissions-capabilities", label: "基本权限", route: "/permissions/capabilities", icon: Shield, permission: "permissions.manage" },
      {
        key: "permissions-login",
        label: "人机验证",
        route: "/settings/permissions/login",
        icon: ShieldCheck,
        schema: { domain: "permissions", section: "login", title: "人机验证", desc: "验证码与登录防护。" },
      },
      {
        key: "permissions-attachment",
        label: "附件",
        route: "/settings/permissions/attachment",
        icon: FileText,
        schema: { domain: "permissions", section: "attachment", title: "附件", desc: "附件类型、大小与存储。" },
      },
    ],
  },
  {
    key: "payment",
    label: "支付与付费",
    icon: CreditCard,
    permission: "settings.view",
    pages: [
      {
        key: "payment-recharge",
        label: "余额充值",
        route: "/settings/payment/recharge",
        icon: Wallet,
        schema: { domain: "payment", section: "recharge", title: "余额充值", desc: "充值档位与赠送规则。" },
      },
      { key: "payment-vip", label: "VIP 会员", route: "/payment/vip", icon: Coins, permission: "membership.manage" },
      { key: "payment-coupons", label: "优惠券", route: "/payment/coupons", icon: Ticket, permission: "coupons.manage" },
      {
        key: "payment-charge-cards",
        label: "兑换码",
        route: "/payment/charge-cards",
        icon: KeyRound,
        permission: "charge_cards.manage",
      },
      {
        key: "payment-gateway",
        label: "收款接口",
        route: "/settings/payment/gateway",
        icon: CreditCard,
        schema: { domain: "payment", section: "gateway", title: "收款接口", desc: "微信、支付宝与模拟网关。" },
      },
      {
        key: "payment-withdrawal",
        label: "提现策略",
        route: "/settings/payment/withdrawal",
        icon: Wallet,
        schema: { domain: "payment", section: "withdrawal", title: "提现策略", desc: "提现门槛、费率与开放日。" },
      },
      { key: "payment-withdrawals", label: "提现审核", route: "/payment/withdrawals", icon: Wallet, permission: "withdrawals.view" },
      { key: "payment-orders", label: "订单列表", route: "/payment/orders", icon: FileText, permission: "orders.view" },
      { key: "payment-ledger", label: "账本", route: "/payment/ledger", icon: Coins, permission: "ledger.view" },
      { key: "payment-commissions", label: "佣金列表", route: "/payment/commissions", icon: Wallet, permission: "commissions.view" },
      { key: "finance-royalty", label: "稿酬对账", route: "/finance/royalty", icon: Wallet, permission: "royalty.statements.view" },
    ],
  },
  {
    key: "operations",
    label: "系统运维",
    icon: Activity,
    pages: [
      { key: "ops-logs", label: "日志与审计", route: "/operations/logs", icon: FileText, permission: "ops.logs.read" },
      { key: "ops-performance", label: "性能监控", route: "/operations/performance", icon: BarChart3, permission: "ops.performance.read" },
      { key: "ops-system-info", label: "系统信息", route: "/operations/system-info", icon: Settings2, permission: "ops.system.read" },
      { key: "ops-upgrade", label: "升级", route: "/operations/upgrade", icon: Sparkles, permission: "settings.view" },
    ],
  },
];

/** Flatten every page for the router and the command palette. */
export const ALL_PAGES: NavPage[] = NAV_GROUPS.flatMap((g) => g.pages);

export function findPage(route: string): NavPage | undefined {
  return ALL_PAGES.find((p) => p.route === route);
}

/** The group a route belongs to, for breadcrumbs. */
export function findGroup(route: string): NavGroup | undefined {
  return NAV_GROUPS.find((g) => g.pages.some((p) => p.route === route));
}

/**
 * 按实际访问路径找导航项：先精确匹配，再取最长前缀。
 *
 * 详情页（如 /content/novel/books/12）不在导航表里，但它归属于列表页的
 * 权限；只做精确匹配会让这类页面绕过路由守卫。
 */
export function findNavByRoute(
  route: string,
): { page: NavPage; group: NavGroup } | undefined {
  const exact = findPage(route);
  if (exact) {
    const group = findGroup(route);
    if (group) return { page: exact, group };
  }
  let best: { page: NavPage; group: NavGroup } | undefined;
  for (const group of NAV_GROUPS) {
    for (const page of group.pages) {
      if (!route.startsWith(page.route + "/")) continue;
      if (!best || page.route.length > best.page.route.length) best = { page, group };
    }
  }
  return best;
}

/** 路由的有效权限点：页面显式声明优先，其次继承分组默认值。 */
export function permissionForRoute(route: string): string | undefined {
  const hit = findNavByRoute(route);
  if (!hit) return undefined;
  return hit.page.permission ?? hit.group.permission;
}
