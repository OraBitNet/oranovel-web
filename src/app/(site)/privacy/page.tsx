import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LegalDocumentView } from "@/components/site/legal-document";
import { getLegal } from "@/lib/api/catalog";
import { siteUrl } from "@/lib/site";

export const revalidate = 3600;

const TITLE = "隐私政策";
const DESCRIPTION = "OraBit 隐私政策，说明我们收集哪些信息、如何使用与保护，以及你享有的权利。";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${siteUrl()}/privacy` },
  openGraph: {
    type: "article",
    url: `${siteUrl()}/privacy`,
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default async function PrivacyPage() {
  const result = await getLegal();
  if (result.state === "unavailable") throw new Error("content-unavailable");
  if (result.state === "missing" || !result.data.privacy) notFound();

  return <LegalDocumentView doc={result.data.privacy} path="/privacy" title={TITLE} />;
}
