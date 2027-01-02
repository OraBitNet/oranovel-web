"use client";

import {
  useEffect,
  useMemo,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  BellRing,
  BookOpenText,
  CaseSensitive,
  CircleUserRound,
  FingerprintPattern,
  Globe2,
  Hash,
  KeyRound,
  Link2,
  Mail,
  MessageCircle,
  MonitorSmartphone,
  Newspaper,
  Smartphone,
  SquareStack,
  SunMoon,
  TrendingUp,
  Type,
  UserRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import {
  CommandPalette,
  type CommandItem,
} from "@/components/uiora/blocks/command-palette/command-palette";
import {
  SETTINGS_FOCUS_EVENT,
  SETTINGS_FOCUS_STORAGE_KEY,
} from "./settings-sections";
import styles from "./settings.module.css";

interface SettingsCommandEntry {
  id: string;
  label: string;
  description: string;
  group: string;
  keywords: string[];
  href: string;
  icon: LucideIcon;
}

const COMMANDS: readonly SettingsCommandEntry[] = [
  {
    id: "profile-avatar",
    label: "更换头像",
    description: "上传、更换或移除个人头像",
    group: "个人资料",
    keywords: ["图片", "头像", "个人资料"],
    href: "/settings/profile#profile-avatar",
    icon: CircleUserRound,
  },
  {
    id: "profile-name",
    label: "修改昵称",
    description: "更改个人主页展示的名称",
    group: "个人资料",
    keywords: ["名字", "显示名称"],
    href: "/settings/profile#profile-name",
    icon: UserRound,
  },
  {
    id: "profile-bio",
    label: "编辑个人简介",
    description: "更新个人主页的一句话介绍",
    group: "个人资料",
    keywords: ["简介", "介绍", "个人资料"],
    href: "/settings/profile#profile-bio",
    icon: Type,
  },
  {
    id: "profile-website",
    label: "设置个人网站",
    description: "添加或修改个人主页链接",
    group: "个人资料",
    keywords: ["网站", "链接", "URL"],
    href: "/settings/profile#profile-website",
    icon: Globe2,
  },
  {
    id: "security-password",
    label: "更改密码",
    description: "验证当前密码并设置新密码",
    group: "账号安全",
    keywords: ["密码", "安全"],
    href: "/settings/security#security-password",
    icon: KeyRound,
  },
  {
    id: "security-two-factor",
    label: "两步验证",
    description: "开启、管理或关闭动态验证码",
    group: "账号安全",
    keywords: ["TFA", "2FA", "验证器", "动态码"],
    href: "/settings/security#security-two-factor",
    icon: SquareStack,
  },
  {
    id: "security-passkeys",
    label: "通行密钥",
    description: "管理指纹、面容与设备 PIN 登录",
    group: "账号安全",
    keywords: ["WebAuthn", "Passkey", "免密"],
    href: "/settings/security#security-passkeys",
    icon: FingerprintPattern,
  },
  {
    id: "security-sessions",
    label: "登录设备",
    description: "查看并退出其他保持登录的设备",
    group: "账号安全",
    keywords: ["会话", "设备", "IP", "退出登录"],
    href: "/settings/security#security-sessions",
    icon: MonitorSmartphone,
  },
  {
    id: "connection-phone",
    label: "手机号绑定",
    description: "绑定、更换或解绑手机号",
    group: "登录与绑定",
    keywords: ["手机", "短信", "验证码"],
    href: "/settings/connections#connection-phone",
    icon: Smartphone,
  },
  {
    id: "connection-sso",
    label: "第三方登录",
    description: "管理外部账号与当前账号的绑定",
    group: "登录与绑定",
    keywords: ["OAuth", "第三方", "外部账号"],
    href: "/settings/connections#connection-sso",
    icon: Link2,
  },
  {
    id: "reading-font-size",
    label: "阅读字号",
    description: "调整正文的字体大小",
    group: "阅读偏好",
    keywords: ["字体大小", "字号", "阅读器"],
    href: "/settings/reading#reading-font-size",
    icon: CaseSensitive,
  },
  {
    id: "reading-line-height",
    label: "阅读行高",
    description: "调整正文行与行之间的间距",
    group: "阅读偏好",
    keywords: ["行距", "间距", "阅读器"],
    href: "/settings/reading#reading-line-height",
    icon: Hash,
  },
  {
    id: "reading-measure",
    label: "阅读栏宽",
    description: "调整正文每行的最大宽度",
    group: "阅读偏好",
    keywords: ["页宽", "栏宽", "阅读器"],
    href: "/settings/reading#reading-measure",
    icon: Wrench,
  },
  {
    id: "reading-font",
    label: "阅读字体",
    description: "在宋体与黑体之间切换",
    group: "阅读偏好",
    keywords: ["宋体", "黑体", "字体"],
    href: "/settings/reading#reading-font",
    icon: BookOpenText,
  },
  {
    id: "reading-theme",
    label: "阅读主题",
    description: "选择纸白、纯白或夜间主题",
    group: "阅读偏好",
    keywords: ["纸白", "纯白", "夜间", "暗色"],
    href: "/settings/reading#reading-theme",
    icon: SunMoon,
  },
  {
    id: "reading-indent",
    label: "段首缩进",
    description: "设置每段开头是否空两字",
    group: "阅读偏好",
    keywords: ["缩进", "段落", "排版"],
    href: "/settings/reading#reading-indent",
    icon: Type,
  },
  {
    id: "reading-bubbles",
    label: "段评角标",
    description: "控制正文旁是否显示段评数量",
    group: "阅读偏好",
    keywords: ["段评", "评论", "角标"],
    href: "/settings/reading#reading-bubbles",
    icon: MessageCircle,
  },
  {
    id: "reading-auto-next",
    label: "自动下一章",
    description: "有声播放结束后自动继续",
    group: "阅读偏好",
    keywords: ["有声", "自动播放", "下一章"],
    href: "/settings/reading#reading-auto-next",
    icon: BookOpenText,
  },
  {
    id: "notification-system",
    label: "系统公告通知",
    description: "站点维护、规则变更与运营公告",
    group: "通知",
    keywords: ["公告", "维护", "规则"],
    href: "/settings/notifications#notification-system",
    icon: Newspaper,
  },
  {
    id: "notification-forum-reply",
    label: "回复提醒",
    description: "有人回复主题或楼层时通知",
    group: "通知",
    keywords: ["书友圈", "回复", "帖子"],
    href: "/settings/notifications#notification-forum_reply",
    icon: MessageCircle,
  },
  {
    id: "notification-forum-mention",
    label: "提及提醒",
    description: "有人在帖子或段评中提及你",
    group: "通知",
    keywords: ["@", "提及", "段评"],
    href: "/settings/notifications#notification-forum_mention",
    icon: BellRing,
  },
  {
    id: "notification-level-up",
    label: "等级变化通知",
    description: "读者等级升级或获得勋章",
    group: "通知",
    keywords: ["等级", "升级", "勋章"],
    href: "/settings/notifications#notification-level_up",
    icon: TrendingUp,
  },
  {
    id: "notification-contract",
    label: "签约与合同通知",
    description: "合同审核、签署与到期提醒",
    group: "通知",
    keywords: ["合同", "签约", "授权"],
    href: "/settings/notifications#notification-contract",
    icon: SquareStack,
  },
  {
    id: "notification-email",
    label: "邮件通知",
    description: "把站内信副本发送到账号邮箱",
    group: "通知",
    keywords: ["邮件", "邮箱", "通知"],
    href: "/settings/notifications#notification-email",
    icon: Mail,
  },
];

export function SettingsCommand({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const reduceMotion = useReducedMotion() ?? false;
  const previousFocus = useRef<HTMLElement | null>(null);
  const restoreFocus = useRef(true);

  const items = useMemo<CommandItem[]>(
    () =>
      COMMANDS.map((entry) => {
        const Icon = entry.icon;
        return {
          id: entry.id,
          label: entry.label,
          description: `${entry.group} · ${entry.description}`,
          group: entry.group,
          keywords: entry.keywords,
          icon: <Icon size={16} strokeWidth={1.75} />,
        };
      }),
    [],
  );

  useEffect(() => {
    if (!open) return;
    restoreFocus.current = true;
    previousFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
      if (restoreFocus.current) {
        window.requestAnimationFrame(() => {
          previousFocus.current?.focus({ preventScroll: true });
        });
      }
    };
  }, [open]);

  function select(item: CommandItem) {
    const entry = COMMANDS.find((candidate) => candidate.id === item.id);
    if (!entry) return;
    restoreFocus.current = false;
    const [path, hash] = entry.href.split("#");
    if (path === pathname && hash) {
      window.dispatchEvent(
        new CustomEvent(SETTINGS_FOCUS_EVENT, { detail: hash }),
      );
      return;
    }
    if (hash) window.sessionStorage.setItem(SETTINGS_FOCUS_STORAGE_KEY, hash);
    router.push(path ?? entry.href);
  }

  function trapFocus(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") return;
    const focusable = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        'input:not([type="hidden"]), button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
      ),
    );
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const current = focusable.indexOf(document.activeElement as HTMLElement);
    if (event.shiftKey && current <= 0) {
      event.preventDefault();
      focusable.at(-1)?.focus();
    } else if (!event.shiftKey && current === focusable.length - 1) {
      event.preventDefault();
      focusable[0]?.focus();
    }
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className={styles.commandScrim}
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.16 }}
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) onOpenChange(false);
          }}
        >
          <motion.div
            className={styles.commandDialog}
            role="dialog"
            aria-modal="true"
            aria-label="搜索设置"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.985 }}
            transition={{ duration: reduceMotion ? 0 : 0.2 }}
            onKeyDown={trapFocus}
          >
            <CommandPalette
              items={items}
              label="搜索设置"
              placeholder="搜索设置项，例如「两步验证」或「夜间主题」"
              autoFocus
              onSelect={select}
              onClose={() => onOpenChange(false)}
            />
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
