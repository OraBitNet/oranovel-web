import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LegalDocumentView } from "@/components/site/legal-document";
import { getLegal } from "@/lib/api/catalog";
import { siteUrl } from "@/lib/site";

// 协议文本随版本发布，变更频率以月计。纯时间驱动 ISR，无标签失效（§5.5）。
export const revalidate = 3600;

const TITLE = "用户协议";
const DESCRIPTION = "OraBit 用户协议，说明账号使用、内容权利、付费服务与争议处理规则。";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${siteUrl()}/terms` },
  openGraph: {
    type: "article",
    url: `${siteUrl()}/terms`,
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default async function TermsPage() {
  const result = await getLegal();
  // 后端不可用时抛错交给 error.tsx，绝不以 404 呈现：把可用性故障表达成
  // 「页面消失」会让搜索引擎判定协议页失效，这是不可逆的损害。
  if (result.state === "unavailable") throw new Error("content-unavailable");
  if (result.state === "missing" || !result.data.terms) notFound();

  return <LegalDocumentView doc={result.data.terms} path="/terms" title={TITLE} />;
}
