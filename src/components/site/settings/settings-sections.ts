import {
  Bell,
  BookOpenText,
  Link2,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react";

export interface SettingsSection {
  id: string;
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
  keywords: string[];
}

export const SETTINGS_SECTIONS: readonly SettingsSection[] = [
  {
    id: "profile",
    href: "/settings/profile",
    label: "个人资料",
    description: "头像、昵称与个人主页上展示的信息",
    icon: UserRound,
    keywords: ["头像", "昵称", "简介", "网站", "主页"],
  },
  {
    id: "security",
    href: "/settings/security",
    label: "账号安全",
    description: "密码、两步验证、通行密钥与登录设备",
    icon: ShieldCheck,
    keywords: ["密码", "两步验证", "通行密钥", "设备", "会话"],
  },
  {
    id: "connections",
    href: "/settings/connections",
    label: "登录与绑定",
    description: "手机号与第三方账号等登录方式",
    icon: Link2,
    keywords: ["手机号", "短信", "第三方", "OAuth", "绑定"],
  },
  {
    id: "reading",
    href: "/settings/reading",
    label: "阅读偏好",
    description: "阅读器排版、主题与翻章行为",
    icon: BookOpenText,
    keywords: ["字号", "行高", "栏宽", "字体", "主题", "阅读器"],
  },
  {
    id: "notifications",
    href: "/settings/notifications",
    label: "通知",
    description: "选择站内信与邮件通知",
    icon: Bell,
    keywords: ["提醒", "邮件", "公告", "回复", "提及"],
  },
];

export const SETTINGS_FOCUS_STORAGE_KEY = "oranovel:settings-focus";
export const SETTINGS_FOCUS_EVENT = "oranovel:settings-focus";
