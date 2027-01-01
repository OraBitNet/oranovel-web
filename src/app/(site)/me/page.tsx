import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";

import { getAccountOverview } from "@/lib/api/account";
import { siteUrl } from "@/lib/site";
import { MeCenter } from "@/components/site/me/me-center";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "我的",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/**
 * 今天的日期串（YYYY-MM-DD）。
 *
 * 在服务端算而不是让客户端算：热力图的右边缘必须是「今天」，客户端读本机
 * 时区会让 SSR 与首帧不一致，也会让图的范围和标题写的「过去 365 天」脱节。
 * 用 ISO 串切片而不是 toLocaleDateString：后者依赖运行时 locale，
 * 同一个部署在不同环境会产出不同格式。
 */
function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * 账号中心。
 *
 * 整页服务端渲染并直接透传当前请求的 Cookie（getUser）：这些数据全部
 * 因人而异，任何共享缓存都会串号。未登录时跳登录页并带回跳地址。
 *
 * 页面本身只做三件事：鉴权、并发取数、把数据交给客户端外壳。所有交互
 * （Tab 切换、表单、解绑、分页）都在 MeCenter 及其子组件里，页面保持
 * Server Component。
 *
 * 页面容器由 SiteShell 的 .main 提供（max-width 1120px），这里不再套一层，
 * 避免双重 gutter：uiora 的规则是「一个页面一个容器」。
 */
export default async function MePage({ searchParams }: { searchParams: SearchParams }) {
  const jar = await cookies();
  if (!jar.has("oranovel_session")) {
    redirect(`/sign?next=${encodeURIComponent("/me")}`);
  }

  const overview = await getAccountOverview();
  if (!overview) redirect("/sign?next=%2Fme");

  const sp = await searchParams;

  return (
    <MeCenter
      overview={overview}
      todayDate={todayDate()}
      initialTab={one(sp.tab)}
      siteBase={siteUrl()}
    />
  );
}
