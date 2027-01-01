"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Drawer, DrawerContent } from "@/components/uiora/drawer/drawer";
import { Input } from "@/components/uiora/input/input";
import { Select } from "@/components/uiora/select/select";
import { Switch } from "@/components/uiora/switch/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/uiora/tabs/tabs";
import { Textarea } from "@/components/uiora/textarea/textarea";
import { campaignApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import { useAppToast } from "@/lib/toast/app-toast";
import type {
  CampaignConfigPayload,
  CampaignMechanic,
  CampaignPreviewResult,
  CampaignRow,
} from "@/lib/api/types";

export interface CampaignEditorPanelProps {
  campaign: CampaignRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

const STATUS_META: Record<string, { label: string; tone: "success" | "info" | "neutral" | "warning" | "danger" }> = {
  draft: { label: "草稿", tone: "neutral" },
  active: { label: "进行中", tone: "success" },
  paused: { label: "已暂停", tone: "info" },
  circuit_broken: { label: "预算熔断", tone: "danger" },
  ended: { label: "已结束", tone: "neutral" },
};

type Mode = "form" | "json";

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function pretty(value: unknown): string {
  try {
    return JSON.stringify(value ?? {}, null, 2);
  } catch {
    return "{}";
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** 用 Schema 里的 `default` 补齐缺失的标量字段，已有值优先。 */
function mergeDefaults(schema: Record<string, unknown>, current: Record<string, unknown>): Record<string, unknown> {
  const properties = asObject(schema.properties);
  const out: Record<string, unknown> = { ...current };
  for (const [key, raw] of Object.entries(properties)) {
    const field = asObject(raw);
    const type = field.type;
    const currentValue = current[key];
    if (type === "object" && Object.keys(asObject(field.properties)).length > 0) {
      out[key] = mergeDefaults(field, asObject(currentValue));
    } else if (type === "array") {
      if (!Array.isArray(currentValue)) out[key] = [];
    } else if (currentValue === undefined && field.default !== undefined) {
      out[key] = field.default;
    }
  }
  return out;
}

/* ------------------------------------------------------------- JSON 字段 */

function JsonField({
  label,
  description,
  value,
  onChange,
  rows = 8,
}: {
  label: string;
  description?: string;
  value: unknown;
  onChange: (next: unknown) => void;
  rows?: number;
}) {
  const [text, setText] = useState(() => pretty(value));
  const [error, setError] = useState("");

  return (
    <Textarea
      label={label}
      description={description}
      rows={rows}
      value={text}
      error={error}
      onChange={(event) => {
        const next = event.target.value;
        setText(next);
        if (!next.trim()) {
          setError("");
          onChange(undefined);
          return;
        }
        try {
          onChange(JSON.parse(next));
          setError("");
        } catch {
          setError("JSON 格式有误，保存前请修正。");
        }
      }}
    />
  );
}

/* ---------------------------------------------------------- Schema 表单 */

function SchemaForm({
  schema,
  value,
  onChange,
}: {
  schema: Record<string, unknown>;
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
}) {
  const entries = Object.entries(asObject(schema.properties));

  if (entries.length === 0) {
    return (
      <Alert tone="info" title="该机制未提供表单字段">
        请切换到「JSON」编辑完整的规则配置。
      </Alert>
    );
  }

  return (
    <div className="stack">
      {entries.map(([key, raw]) => {
        const field = asObject(raw);
        const title = typeof field.title === "string" ? field.title : key;
        const type = typeof field.type === "string" ? field.type : "string";
        const current = value[key];
        const nested = Object.keys(asObject(field.properties));

        if (type === "object" && nested.length > 0) {
          return (
            <div key={key} className="stack">
              <p className="form-row-label">{title}</p>
              <SchemaForm
                schema={field}
                value={asObject(current)}
                onChange={(next) => onChange({ ...value, [key]: next })}
              />
            </div>
          );
        }

        if (type === "array" || type === "object") {
          return (
            <JsonField
              key={key}
              label={title}
              description={type === "array" ? "数组字段，使用 JSON 文本编辑。" : "对象字段，使用 JSON 文本编辑。"}
              value={current}
              onChange={(next) => onChange({ ...value, [key]: next })}
            />
          );
        }

        if (Array.isArray(field.enum)) {
          const options = field.enum.map((item) => ({ value: String(item), label: String(item) }));
          const currentValue =
            current === undefined || current === null ? String(field.default ?? "") : String(current);
          return (
            <Select
              key={key}
              label={title}
              value={currentValue}
              onValueChange={(next) => onChange({ ...value, [key]: next })}
              options={options}
            />
          );
        }

        if (type === "boolean") {
          return (
            <Switch
              key={key}
              label={title}
              checked={Boolean(current)}
              onCheckedChange={(next) => onChange({ ...value, [key]: next })}
            />
          );
        }

        if (type === "number" || type === "integer") {
          return (
            <Input
              key={key}
              label={title}
              type="number"
              value={current === undefined || current === null ? "" : String(current)}
              onChange={(event) => {
                const next = event.target.value;
                onChange({ ...value, [key]: next === "" ? undefined : Number(next) });
              }}
            />
          );
        }

        return (
          <Input
            key={key}
            label={title}
            value={current === undefined || current === null ? "" : String(current)}
            onChange={(event) => onChange({ ...value, [key]: event.target.value })}
          />
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------- 编辑主体 */

function EditorBody({
  campaign,
  mechanic,
  onSaved,
  onClose,
}: {
  campaign: CampaignRow;
  mechanic: CampaignMechanic | null;
  onSaved: () => void;
  onClose: () => void;
}) {
  const toast = useAppToast();
  const schema = mechanic ? asObject(mechanic.config_schema) : {};

  const [mode, setMode] = useState<Mode>(mechanic ? "form" : "json");
  const [ruleObj, setRuleObj] = useState<Record<string, unknown>>(() =>
    mechanic ? mergeDefaults(schema, asObject(campaign.rule_config)) : asObject(campaign.rule_config),
  );
  const [ruleText, setRuleText] = useState(() => pretty(asObject(campaign.rule_config)));
  const [uiText, setUiText] = useState(() => pretty(asObject(campaign.ui_config)));
  const [jsonError, setJsonError] = useState("");
  const [preview, setPreview] = useState<CampaignPreviewResult | null>(null);

  const editable = campaign.status === "draft" || campaign.status === "paused";
  const status = STATUS_META[campaign.status] ?? { label: campaign.status || "未知", tone: "neutral" as const };

  const save = useMutation({
    mutationFn: (body: CampaignConfigPayload) => campaignApi.saveConfig(campaign.id, body),
    onSuccess: (res) => {
      toast.success(res.message || "配置已保存");
      onSaved();
    },
    onError: (err) => toast.apiError(err),
  });

  const previewMutation = useMutation({
    mutationFn: (body: CampaignConfigPayload) => campaignApi.preview(campaign.id, body),
    onSuccess: (res) => setPreview(res.data),
    onError: (err) => toast.apiError(err),
  });

  const publish = useMutation({
    mutationFn: async (body: CampaignConfigPayload) => {
      // 先落盘当前编辑，再发布，保证上线的是编辑器里看到的配置。
      await campaignApi.saveConfig(campaign.id, body);
      return campaignApi.publish(campaign.id);
    },
    onSuccess: (res) => {
      toast.success(res.message || "活动已发布");
      onSaved();
      onClose();
    },
    onError: (err) => toast.apiError(err),
  });

  const busy = save.isPending || previewMutation.isPending || publish.isPending;

  function changeMode(next: Mode) {
    if (next === mode) return;
    if (next === "json") {
      setRuleText(pretty(ruleObj));
      setJsonError("");
      setMode("json");
      return;
    }
    try {
      const parsed = JSON.parse(ruleText || "{}");
      if (!isPlainObject(parsed)) {
        setJsonError("规则必须是一个 JSON 对象。");
        return;
      }
      setRuleObj(parsed);
      setJsonError("");
      setMode("form");
    } catch {
      setJsonError("规则 JSON 解析失败，请修正后再切换到表单。");
    }
  }

  function buildPayload(): CampaignConfigPayload | null {
    let rule: Record<string, unknown>;
    if (mode === "json") {
      try {
        const parsed = JSON.parse(ruleText || "{}");
        if (!isPlainObject(parsed)) {
          setJsonError("规则必须是一个 JSON 对象。");
          return null;
        }
        rule = parsed;
      } catch {
        setJsonError("规则 JSON 解析失败，请检查后再试。");
        return null;
      }
    } else {
      rule = ruleObj;
    }

    let ui: Record<string, unknown>;
    try {
      const parsed = uiText.trim() ? JSON.parse(uiText) : {};
      if (!isPlainObject(parsed)) {
        setJsonError("UI 配置必须是一个 JSON 对象。");
        return null;
      }
      ui = parsed;
    } catch {
      setJsonError("UI 配置 JSON 解析失败，请检查后再试。");
      return null;
    }

    setJsonError("");
    return { rule_config: rule, ui_config: ui };
  }

  function handlePreview() {
    const body = buildPayload();
    if (body) previewMutation.mutate(body);
  }

  function handleSave() {
    const body = buildPayload();
    if (body) save.mutate(body);
  }

  function handlePublish() {
    const body = buildPayload();
    if (body) publish.mutate(body);
  }

  return (
    <div className="stack">
      <div className="row" style={{ alignItems: "center", gap: "var(--space-2)" }}>
        <Badge tone={status.tone}>{status.label}</Badge>
        <span className="muted">v{campaign.version ?? 0}</span>
        <span className="muted num">{campaign.code}</span>
      </div>

      {mechanic?.description ? <p className="muted">{mechanic.description}</p> : null}

      {!editable ? (
        <Alert tone="warning" title="当前状态不可编辑规则">
          {campaign.status === "active"
            ? "活动进行中，请先在列表中暂停该活动，再修改并保存规则。"
            : "只有草稿或已暂停的活动可以保存与发布规则。"}
        </Alert>
      ) : null}

      {!mechanic ? (
        <Alert tone="danger" title="未识别该活动的机制">
          找不到类型「{campaign.campaign_type}」的机制定义，仅可使用 JSON 编辑完整规则。
        </Alert>
      ) : null}

      {mechanic ? (
        <Tabs value={mode} onValueChange={(next) => changeMode(next as Mode)}>
          <TabsList>
            <TabsTrigger value="form">表单</TabsTrigger>
            <TabsTrigger value="json">JSON</TabsTrigger>
          </TabsList>
        </Tabs>
      ) : null}

      {jsonError ? <Alert tone="danger" title="配置有误">{jsonError}</Alert> : null}

      {mode === "form" && mechanic ? (
        <SchemaForm schema={schema} value={ruleObj} onChange={setRuleObj} />
      ) : (
        <Textarea
          label="规则配置（rule_config）"
          description="直接编辑完整规则 JSON，对应机制 JSON Schema。"
          rows={16}
          value={ruleText}
          onChange={(event) => {
            setRuleText(event.target.value);
            setPreview(null);
          }}
        />
      )}

      <Textarea
        label="界面配置（ui_config）"
        description="前台活动页的展示配置，默认 {}。"
        rows={6}
        value={uiText}
        onChange={(event) => setUiText(event.target.value)}
      />

      {preview ? (
        <div className="stack">
          <Alert tone="success" title="预览通过">
            档位 {preview.budget_estimate?.tier_count ?? "—"} 个，每用户约{" "}
            {preview.budget_estimate?.coins_per_user ?? "—"} 币，预算上限{" "}
            {Number(preview.budget_estimate?.max_budget_amount ?? 0) > 0
              ? `¥${(Number(preview.budget_estimate?.max_budget_amount) / 100).toFixed(2)}`
              : "不限"}
            。
          </Alert>
          <Textarea
            label="归一化规则（预览）"
            rows={10}
            value={pretty(preview.rule_config)}
            readOnly
            onChange={() => undefined}
          />
        </div>
      ) : null}

      <div className="row" style={{ justifyContent: "flex-end", gap: "var(--space-2)" }}>
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          关闭
        </Button>
        <Button variant="secondary" onClick={handlePreview} loading={previewMutation.isPending} disabled={busy}>
          预览
        </Button>
        <Button
          variant="secondary"
          onClick={handleSave}
          loading={save.isPending}
          disabled={!editable || busy}
        >
          保存草稿
        </Button>
        <Button onClick={handlePublish} loading={publish.isPending} disabled={!editable || busy}>
          发布
        </Button>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- 外壳 */

export function CampaignEditorPanel({ campaign, open, onOpenChange, onSaved }: CampaignEditorPanelProps) {
  const mechanics = useQuery({
    queryKey: ["campaign-mechanics"],
    queryFn: () => campaignApi.mechanics(),
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  const items = mechanics.data?.data.items ?? [];
  const mechanic = campaign ? items.find((item) => item.type === campaign.campaign_type) ?? null : null;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        title="编辑活动规则"
        description={campaign ? `${campaign.title || campaign.code}（${campaign.campaign_type}）` : undefined}
        side="right"
      >
        {campaign && open ? (
          mechanics.isLoading && items.length === 0 ? (
            <Alert tone="info" title="正在加载活动机制…" />
          ) : mechanics.isError ? (
            <Alert tone="danger" title="无法读取活动机制">
              <span className="row">
                <span>{apiErrorMessage(mechanics.error)}</span>
                <Button variant="secondary" size="sm" onClick={() => mechanics.refetch()}>
                  重试
                </Button>
              </span>
            </Alert>
          ) : (
            <EditorBody
              key={campaign.id}
              campaign={campaign}
              mechanic={mechanic}
              onSaved={onSaved}
              onClose={() => onOpenChange(false)}
            />
          )
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}

export default CampaignEditorPanel;
