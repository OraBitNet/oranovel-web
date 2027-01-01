"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

import { systemApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Input } from "@/components/uiora/input/input";

interface IntegrationsPayload {
  meilisearch?: {
    available?: boolean;
    configured?: boolean;
    host?: string;
    index_prefix?: string;
    latency_ms?: number;
    detail?: string;
    indexes?: string[];
  };
  email?: { available?: boolean };
}

function useIntegrations() {
  return useQuery({
    queryKey: ["system-integrations"],
    queryFn: () => systemApi.integrations(),
  });
}

/**
 * Passkey domain preview for the 通行密钥 settings page.
 *
 * RPID and Origins are the two fields that silently break WebAuthn when wrong:
 * the browser refuses the ceremony with a generic "not supported" and nothing
 * in the logs points at the domain. This panel shows what will take effect and
 * flags the mismatch against the origin this page is being viewed from.
 *
 * values 是表单的当前草稿（含未保存改动）：管理员改完字段要先看到效果再按
 * 保存，保存后才显示等于让他先踩一次坑。
 */
export function PasskeyIntegrationSection({ values }: { values: Record<string, unknown> }) {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const rpID = String(values.rp_id ?? "").trim();
  const origins = String(values.origins ?? "").trim();

  // 后端在两者都为空时按请求的 Origin 推导，因此空值不是错误。
  const originHost = origin.replace(/^https?:\/\//, "").replace(/:\d+$/, "");
  const effectiveRPID = rpID || originHost;
  const effectiveOrigins = origins || origin;

  const rpMatches = !effectiveRPID || originHost === effectiveRPID || originHost.endsWith(`.${effectiveRPID}`);
  const originListed = !effectiveOrigins ||
    effectiveOrigins.split(",").some((item) => item.trim() === origin);

  return (
    <section className="form-section">
      <h2>生效值与自检</h2>
      <p className="form-section-desc">
        通行密钥由浏览器强制校验域名。这里的值取自上方表单（含未保存的改动），保存后立即生效。
      </p>
      <div className="form-group">
        <div className="form-row">
          <span className="form-row-label">RP ID</span>
          <span className="muted num">{effectiveRPID || "（未配置，将按访问地址推导）"}</span>
        </div>
        <div className="form-row">
          <span className="form-row-label">允许的来源</span>
          <span className="muted num">{effectiveOrigins || "（未配置，将按访问地址推导）"}</span>
        </div>
        <div className="form-row">
          <span className="form-row-label">当前后台地址</span>
          <span className="muted num">{origin || "未知"}</span>
        </div>
      </div>
      {!rpMatches || !originListed ? (
        <Alert tone="danger" title="域名不匹配">
          当前后台地址不在生效的 RP ID / 允许来源之内，浏览器会拒绝通行密钥请求。
          把「允许的来源」填为 {origin}，并确认「RP ID」是它的主域名（不含端口）。
        </Alert>
      ) : (
        <Alert tone="success" title="配置可用">
          当前后台地址与 RP ID、允许来源一致。
        </Alert>
      )}
    </section>
  );
}

/**
 * The SMTP/MeiliSearch status strip and their one-off actions. Both used to
 * live on the standalone "搜索与邮件" page; each now sits on the settings page
 * it belongs to.
 */

/**
 * Integration panels share one signature so SchemaPage can render them
 * uniformly. `values` is the current draft of the settings section; panels that
 * have nothing to preview simply take no arguments.
 */
export type IntegrationSectionProps = {
  values: Record<string, unknown>;
  /** 把面板里的选择写回表单草稿；只读面板可以忽略。 */
  setValue?: (key: string, value: unknown) => void;
};

/** SMTP status plus a one-off test send, for the 邮件 settings page. */
export function EmailIntegrationSection() {
  const [recipient, setRecipient] = useState("");
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  const integrations = useIntegrations();
  const sendTest = useMutation({
    mutationFn: (to: string) => systemApi.sendTestEmail(to),
    onSuccess: () => setMessage({ tone: "success", text: "测试邮件已发送，请检查收件箱。" }),
    onError: (err) => setMessage({ tone: "danger", text: apiErrorMessage(err) }),
  });

  const payload = integrations.data?.data as IntegrationsPayload | undefined;
  const emailAvailable = Boolean(payload?.email?.available);

  return (
    <section className="form-section">
      <h2>邮件连通性</h2>
      <p className="form-section-desc">保存上面的发信配置后，可发送一封测试邮件确认送达。</p>
      <div className="form-group">
        <div className="form-row">
          <div>
            <p className="form-row-label">SMTP</p>
            <p className="form-row-help">按当前配置检查发信能力。</p>
          </div>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            {integrations.isLoading ? (
              <Badge tone="neutral">检查中</Badge>
            ) : emailAvailable ? (
              <Badge tone="success">可用</Badge>
            ) : (
              <Badge tone="neutral">未配置</Badge>
            )}
          </div>
        </div>
        <div className="form-row form-row-stack">
          <Input
            label="测试收件人"
            placeholder="name@example.com"
            type="email"
            value={recipient}
            onChange={(event) => setRecipient(event.target.value)}
          />
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Button
              variant="secondary"
              onClick={() => {
                setMessage(null);
                sendTest.mutate(recipient.trim());
              }}
              loading={sendTest.isPending}
              disabled={!recipient.trim() || !emailAvailable}
            >
              发送测试邮件
            </Button>
          </div>
          {message ? (
            <Alert tone={message.tone} title={message.tone === "success" ? "已发送" : "发送失败"}>
              {message.text}
            </Alert>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** MeiliSearch status plus index rebuild, for the 搜索 settings page. */
export function SearchIntegrationSection() {
  const integrations = useIntegrations();
  const rebuild = useMutation({
    mutationFn: () => systemApi.rebuildSearch(),
    onSuccess: () => {
      void integrations.refetch();
    },
  });

  const payload = integrations.data?.data as IntegrationsPayload | undefined;
  const meili = payload?.meilisearch;
  const searchAvailable = Boolean(meili?.available);
  const searchConfigured = Boolean(meili?.configured);
  const indexes = meili?.indexes ?? [];

  // 「启用了但连不上」与「没启用」是两种不同的故障，不能都显示成未配置。
  const badge = integrations.isLoading ? (
    <Badge tone="neutral">检查中</Badge>
  ) : searchAvailable ? (
    <Badge tone="success" dot>{`可用 · ${meili?.latency_ms ?? 0} ms`}</Badge>
  ) : searchConfigured ? (
    <Badge tone="danger" dot>已配置但不可达</Badge>
  ) : (
    <Badge tone="neutral">未配置</Badge>
  );
  const help = integrations.isLoading
    ? "正在探测 MeiliSearch。"
    : searchAvailable
      ? `目标 ${meili?.host ?? "—"}，前缀 ${meili?.index_prefix || "（无）"}`
      : searchConfigured
        ? meili?.detail || "配置了引擎但健康检查失败，搜索暂时回落 PostgreSQL。"
        : "索引：—";

  return (
    <section className="form-section">
      <h2>搜索引擎</h2>
      <p className="form-section-desc">未启用 MeiliSearch 时由 PostgreSQL 全文检索兜底。</p>
      <div className="form-group">
        <div className="form-row">
          <div>
            <p className="form-row-label">MeiliSearch</p>
            <p className="form-row-help">{help}</p>
          </div>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            {badge}
          </div>
        </div>
        <div className="form-row">
          <div>
            <p className="form-row-label">索引</p>
            <p className="form-row-help">
              {searchAvailable && indexes.length
                ? indexes.join("、")
                : searchAvailable
                  ? "尚未建立索引，点重建写入历史数据。"
                  : "不可用时不显示索引。"}
            </p>
          </div>
        </div>
        <div className="form-row">
          <div>
            <p className="form-row-label">重建索引</p>
            <p className="form-row-help">按当前数据重新生成全文索引，数据量大时耗时较久。</p>
          </div>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Button onClick={() => rebuild.mutate()} loading={rebuild.isPending} disabled={!searchAvailable}>
              重建索引
            </Button>
          </div>
        </div>
      </div>
      {rebuild.isError ? (
        <div style={{ marginTop: "var(--space-3)" }}>
          <Alert tone="danger" title="重建失败">
            {apiErrorMessage(rebuild.error)}
          </Alert>
        </div>
      ) : null}
      {rebuild.isSuccess ? (
        <div style={{ marginTop: "var(--space-3)" }}>
          <Alert tone="success" title="索引已重建">
            搜索索引已经按当前数据重新生成。
          </Alert>
        </div>
      ) : null}
    </section>
  );
}

const OAUTH_PROVIDERS = [
  { key: "github", label: "GitHub" },
  { key: "gitee", label: "Gitee" },
  { key: "qq", label: "QQ" },
  { key: "google", label: "Google" },
];

/**
 * OAuth callback URLs for the 第三方登录 settings page.
 *
 * Each provider must be told the exact redirect URI before it will honour the
 * authorization request, and a mismatch surfaces as "redirect_uri 不匹配" on the
 * provider's own page — with nothing in our logs to point at it. Showing the
 * computed URL turns that into a copy-paste.
 *
 * The address is derived from the browser's API base, which is the same origin
 * the OAuth flow will actually run against.
 */
export function OAuthIntegrationSection({ values }: IntegrationSectionProps) {
  const base = (process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8080/api/v1").replace(/\/$/, "");
  const enabled = (key: string) => Boolean(values[`${key}_enabled`]);

  return (
    <section className="form-section">
      <h2>回调地址</h2>
      <p className="form-section-desc">
        把下面这个地址填到对应平台的 OAuth 应用配置里。地址由 API 的对外访问地址决定，
        与上方「启用」开关无关，因此未启用的平台也可以先配好。
      </p>
      <div className="form-group">
        {OAUTH_PROVIDERS.map((provider) => (
          <div className="form-row" key={provider.key}>
            <span className="form-row-label">{provider.label}</span>
            <span className="muted num">
              {`${base}/user/auth/oauth/${provider.key}/callback`}
              {enabled(provider.key) ? "" : "（未启用）"}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
