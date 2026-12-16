import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readInstallStatus, shouldRedirectToInstall } from "@/lib/api/install-status";
import { getContentPages } from "@/lib/api/catalog";
import { AnnouncementBar } from "@/components/site/announcement-bar";
import { SiteShell } from "@/components/site/site-shell";
import "@/styles/globals.css";

const nav = [
  { href: "/", label: "首页" },
  { href: "/books", label: "书库" },
  { href: "/leaderboards", label: "排行榜" },
  { href: "/campaign", label: "活动" },
  { href: "/lists", label: "书单" },
  { href: "/forum", label: "书友圈" },
  { href: "/vip", label: "会员" },
];

const footerNav = [
  { href: "/books", label: "书库" },
  { href: "/leaderboards", label: "排行榜" },
  { href: "/campaign", label: "活动" },
  { href: "/forum", label: "书友圈" },
  { href: "/vip", label: "会员" },
  { href: "/studio", label: "创作台" },
];

/**
 * 协议链接恒指站内固定路径。
 *
 * 不用「关于我们」之类的动态内容页：发布流程无法保证该页一定存在，
 * 固定链接指向一个可能 404 的地址比没有链接更糟。运营需要指向外部托管页时，
 * 改的是 settings 里的 agreement_url，不动这里。
 */
const legalNav = [
  { href: "/terms", label: "用户协议" },
  { href: "/privacy", label: "隐私政策" },
];

/** 公告条最多显示三条，再多会把导航挤下去。 */
const MAX_NOTICES = 3;

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const installStatus = await readInstallStatus();
  if (shouldRedirectToInstall(installStatus)) {
    redirect("/admin/setup");
  }

  const jar = await cookies();
  const loggedIn = jar.has("oranovel_session");

  // 公告条取已发布快照，不读草稿。后端不可用时只隐藏公告条，不影响整站——
  // 这与 /p/[slug] 的三态取数一致，不能把一次接口抖动变成全站 500。
  //
  // 列表接口已按 is_pinned DESC 排序，直接取前三条即可：置顶的会在前面，
  // 但没有置顶项时也应展示近期公告，而不是整条消失。置顶状态由组件标记。
  const notices = await getContentPages("announcement");
  const items = notices.state === "ok" ? notices.data.items : [];
  const noticeBar = (
    <AnnouncementBar
      items={items.slice(0, MAX_NOTICES).map(({ slug, title, excerpt, is_pinned }) => ({
        slug,
        title,
        excerpt,
        is_pinned,
      }))}
    />
  );

  return (
    <SiteShell
      nav={nav}
      footerNav={footerNav}
      legalNav={legalNav}
      loggedIn={loggedIn}
      noticeBar={noticeBar}
    >
      {children}
    </SiteShell>
  );
}
