"use client";

import { useEffect } from "react";
import type { ComponentType } from "react";

import { Button } from "@/components/uiora/button/button";
import { Alert } from "@/components/uiora/alert/alert";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { PageHeader } from "@/components/admin/PageHeader";

import { useSectionForm } from "./useSectionForm";
import { FieldRenderer } from "./FieldRenderer";
import { isFieldVisible } from "./fieldDependency";
import {
  EmailIntegrationSection,
  OAuthIntegrationSection,
  PasskeyIntegrationSection,
  SearchIntegrationSection,
  type IntegrationSectionProps,
} from "./IntegrationSections";
import { TtsPreviewSection } from "./TtsPreviewSection";
import type { SchemaGroup } from "@/lib/api/types";

interface SchemaPageProps {
  domain: string;
  section: string;
  title: string;
  description?: string;
}

/**
 * Settings sections that carry a live panel below the schema fields.
 *
 * The panel receives the current draft values so it can preview what will take
 * effect before the operator saves — a wrong RPID or callback URL is invisible
 * until a browser or provider refuses the ceremony.
 */
const INTEGRATION_SECTION: Record<string, ComponentType<IntegrationSectionProps>> = {
  "global/email": EmailIntegrationSection,
  "global/search": SearchIntegrationSection,
  "global/tts": TtsPreviewSection,
  "users/oauth": OAuthIntegrationSection,
  "users/passkey": PasskeyIntegrationSection,
};

/**
 * Generic server-schema settings page.
 *
 * Each group is one bordered surface with divided rows, not a card per field.
 * The save bar only appears when something changed, and the save button
 * confirms in place ("已保存") instead of firing a toast.
 */
export function SchemaPage({ domain, section, title, description }: SchemaPageProps) {
  const form = useSectionForm(domain, section);

  useEffect(() => {
    if (!form.dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [form.dirty]);

  const savedJustNow = form.savedJustNow;
  const IntegrationSection = INTEGRATION_SECTION[`${domain}/${section}`];

  return (
    <>
      <PageHeader title={title} description={description} />

      {form.loading ? (
        <div className="stack">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} lines={4} label="正在载入设置" />
          ))}
        </div>
      ) : form.error && !form.payload ? (
        <Alert
          tone="danger"
          title="加载失败"
        >
          <span className="row">
            <span>{form.error}</span>
            <Button variant="secondary" size="sm" onClick={form.reload}>
              重试
            </Button>
          </span>
        </Alert>
      ) : (
        <>
          {form.error ? (
            <div style={{ marginBottom: "var(--space-4)" }}>
              <Alert tone="danger" title="保存失败">
                {form.error}
              </Alert>
            </div>
          ) : null}

          {form.notice ? (
            <div style={{ marginBottom: "var(--space-4)" }}>
              <Alert tone="warning" title="已保存，但驱动没有重建">
                {form.notice}
              </Alert>
            </div>
          ) : null}

          {form.payload?.schema.groups.map((group: SchemaGroup) => {
            const fields = group.fields.filter((field) => isFieldVisible(field, form.values));
            // 服务商切换后，其他服务商的分组会整组隐藏；此时不能留一个空标题。
            if (fields.length === 0) return null;
            // 取色器的面板是绝对定位浮层，会被 .form-group 的 overflow:hidden 裁掉。
            const hasPicker = fields.some((field) => field.type === "color");
            return (
              <section key={group.key} className="form-section">
                <h2>{group.title}</h2>
                {group.desc ? <p className="form-section-desc">{group.desc}</p> : null}
                <div className={hasPicker ? "form-group form-group-open" : "form-group"}>
                  {fields.map((field) => (
                    <FieldRenderer
                      key={field.key}
                      field={field}
                      id={`${group.key}-${field.key}`}
                      value={form.values[field.key] ?? field.default}
                      error={form.fieldErrors[field.key]}
                      onChange={(value) => form.setValue(field.key, value)}
                    />
                  ))}
                </div>
              </section>
            );
          })}

          {IntegrationSection ? (
            <IntegrationSection values={form.values} setValue={form.setValue} />
          ) : null}


          {form.dirty ? (
            <div className="save-bar">
              <span className="save-bar-text">有未保存的更改</span>
              <Button variant="ghost" onClick={form.discard} disabled={form.saving}>
                放弃更改
              </Button>
              <Button onClick={form.save} loading={form.saving}>
                {savedJustNow ? "已保存" : "保存设置"}
              </Button>
            </div>
          ) : savedJustNow ? (
            <div className="save-bar">
              <span className="save-bar-text">已保存</span>
            </div>
          ) : null}
        </>
      )}
    </>
  );
}
