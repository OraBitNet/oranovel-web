import type { Metadata } from "next";

import { MarkdownBody } from "@/components/site/markdown/markdown-body";
import { getAuthorAgreement } from "@/lib/api/catalog";
import { siteUrl } from "@/lib/site";

import styles from "@/components/site/content-page.module.css";

// 与协议页同频：条款随发布快照更新，一小时缓存足以覆盖变更。
export const revalidate = 3600;

const FALLBACK_TITLE = "作者签约协议";
const DESCRIPTION =
  "OraBit 作者签约协议公示页：展示当前生效的作者主合同标准条款、电子签署流程与留痕说明。";

export async function generateMetadata(): Promise<Metadata> {
  const result = await getAuthorAgreement();
  const title =
    result.state === "ok" && result.data.title ? result.data.title : FALLBACK_TITLE;
  return {
    title: `${title}｜作者签约`,
    description: DESCRIPTION,
    alternates: { canonical: `${siteUrl()}/author-agreement` },
    openGraph: {
      type: "article",
      url: `${siteUrl()}/author-agreement`,
      title: `${title}｜作者签约`,
      description: DESCRIPTION,
    },
  };
}

export default async function AuthorAgreementPage() {
  const result = await getAuthorAgreement();
  // 后端不可用与「尚未发布」分开处理：前者是故障，后者是正常空态。
  if (result.state === "unavailable") throw new Error("content-unavailable");

  const agreement = result.state === "ok" ? result.data : null;
  const title = agreement?.title || FALLBACK_TITLE;
  const effectiveAt = agreement?.effective_at || agreement?.published_at || "";

  return (
    <article className={styles.article}>
      <header className={styles.head}>
        <h1 className={styles.title}>{title}</h1>
        {agreement ? (
          <p className={styles.meta}>
            第 {agreement.revision_no} 版
            {effectiveAt ? ` · 生效于 ${effectiveAt.slice(0, 10)}` : ""}
            {` · 条款哈希 ${agreement.content_hash.slice(0, 16)}…`}
          </p>
        ) : (
          <p className={styles.meta}>平台尚未发布作者主合同，以下为签约流程说明。</p>
        )}
      </header>

      {agreement ? (
        <MarkdownBody source={agreement.body_md} />
      ) : (
        <p className={styles.meta}>
          当前没有可公示的作者主合同版本。签约入口开放后，本页会自动展示最新发布的标准条款。
        </p>
      )}

      <section className={styles.section}>
        <h2 className={styles.subtitle}>签约流程</h2>
        <ol className={styles.list}>
          <li>完成实名认证，并确认签署时已年满 18 周岁。</li>
          <li>在创作台「合同签约」中选择模板，填写结算周期与收款信息后提交申请。</li>
          <li>申请依次经运营初核与法务复核；驳回时须填写理由，作者可修改后重新提交。</li>
          <li>审核通过后，作者以短信或邮箱验证码完成电子签署。</li>
          <li>平台侧完成签署后合同生效，生效时间与到期时间以合同记录为准。</li>
          <li>合同生效后，作者可为单本作品提交授权单；同一作品同一时间仅允许一份有效授权。</li>
        </ol>
      </section>

      <section className={styles.section}>
        <h2 className={styles.subtitle}>签署留痕与合规说明</h2>
        <ul className={styles.list}>
          <li>签署时冻结条款正文哈希，双方签署记录中的哈希必须一致，否则合同不生效。</li>
          <li>每条签署记录包含签署方式、时间、来源 IP 与设备标识，只追加、不可修改、不可删除。</li>
          <li>合同一经签署即锁定当时的条款版本，后台修改模板不会影响已生效合同。</li>
          <li>解约由作者发起、平台审核；审核通过后，名下全部有效授权单同步撤销。</li>
          <li>合同与授权到期前，平台通过站内通知提醒；合同类通知不可关闭。</li>
        </ul>
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: title,
            url: `${siteUrl()}/author-agreement`,
            inLanguage: "zh-CN",
            datePublished: effectiveAt,
            dateModified: effectiveAt,
          }).replace(/</g, "\\u003c"),
        }}
      />
    </article>
  );
}