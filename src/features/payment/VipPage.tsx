"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { paymentApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { MembershipPlan } from "@/lib/api/types";
import { PageHeader } from "@/components/admin/PageHeader";
import { OrderedRows } from "@/components/admin/OrderedRows";
import type { OrderedRowItem } from "@/components/admin/OrderedRows";
import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { Input } from "@/components/uiora/input/input";
import { MoneyInput } from "@/components/uiora/money-input/money-input";
import { NumberField } from "@/components/uiora/number-field/number-field";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { Switch } from "@/components/uiora/switch/switch";

function priceOf(plan: MembershipPlan): number {
  if (typeof plan.price_minor === "number") return plan.price_minor;
  if (typeof plan.price_text === "string" && plan.price_text) {
    const parsed = Number.parseFloat(plan.price_text);
    return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
  }
  return 0;
}

function yuan(minor: unknown): string {
  if (typeof minor !== "number" || !Number.isFinite(minor)) return "—";
  return `¥${(minor / 100).toFixed(2)}`;
}

function isActive(plan: MembershipPlan): boolean {
  if (typeof plan.status === "string" && plan.status) return plan.status === "active";
  return Boolean(plan.is_active);
}

interface PlanForm {
  name: string;
  level: number;
  priceMinor: number;
  durationDays: number;
  active: boolean;
}

function formOf(plan: MembershipPlan): PlanForm {
  return {
    name: plan.name ?? "",
    level: Number(plan.level ?? 1),
    priceMinor: priceOf(plan),
    durationDays: Number(plan.duration_days ?? 30),
    active: isActive(plan),
  };
}

const EMPTY_FORM: PlanForm = {
  name: "",
  level: 1,
  priceMinor: 0,
  durationDays: 30,
  active: true,
};

/**
 * Membership plans as an ordered list: each row expands to its editor, and the
 * order saved on drop is the order the public plans page reads.
 */
export default function VipPage() {
  const queryClient = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<PlanForm>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [orderError, setOrderError] = useState("");

  const plans = useQuery({
    queryKey: ["membership-plans"],
    queryFn: () => paymentApi.listPlans(),
  });

  const rows = plans.data?.data?.items ?? [];

  const savePlan = useMutation({
    mutationFn: (vars: { id: number | null; body: Record<string, unknown> }) =>
      vars.id ? paymentApi.updatePlan(vars.id, vars.body) : paymentApi.createPlan(vars.body),
    onSuccess: () => {
      setFormError("");
      setOpenId(null);
      void queryClient.invalidateQueries({ queryKey: ["membership-plans"] });
    },
    onError: (err) => setFormError(apiErrorMessage(err)),
  });

  const deletePlan = useMutation({
    mutationFn: (id: number) => paymentApi.deletePlan(id),
    onSuccess: () => {
      setOpenId(null);
      void queryClient.invalidateQueries({ queryKey: ["membership-plans"] });
    },
  });

  const reorder = useMutation({
    mutationFn: (ids: number[]) => paymentApi.reorderPlans(ids),
    onError: (err) => setOrderError(apiErrorMessage(err)),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["membership-plans"] });
    },
  });

  function openCreate() {
    setForm(EMPTY_FORM);
    setFormError("");
    setOpenId("new");
  }

  function submit(plan: MembershipPlan | null) {
    if (!form.name.trim()) {
      setFormError("请填写套餐名称。");
      return;
    }
    if (form.durationDays <= 0) {
      setFormError("非永久套餐必须填写有效天数。");
      return;
    }
    savePlan.mutate({
      id: plan ? Number(plan.id) : null,
      body: {
        level: form.level,
        name: form.name.trim(),
        price_minor: form.priceMinor,
        original_price_minor: 0,
        duration_days: form.durationDays,
        permanent: false,
        tag: "",
        tag_class: "",
        equity_html: "",
        icon: "",
        // Editing keeps the current position; a new plan lands at the end.
        sort: plan ? Number(plan.sort ?? 0) : rows.length,
        status: form.active ? "active" : "disabled",
      },
    });
  }

  const items: OrderedRowItem[] = rows.map((plan) => ({
    id: String(plan.id),
    title: plan.name || `套餐 #${plan.id}`,
    detail: `${Number(plan.level) === 2 ? "高级会员" : "基础会员"} · ${yuan(
      priceOf(plan),
    )} · ${plan.permanent ? "永久" : `${Number(plan.duration_days ?? 0)} 天`}`,
    trailing: (
      <Badge tone={isActive(plan) ? "success" : "neutral"}>
        {isActive(plan) ? "已启用" : "已停用"}
      </Badge>
    ),
    // The editor is defined for every row so the summary stays expandable; the
    // list only mounts it for the open row.
    body: (
      <PlanEditor
        form={form}
        onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
        error={formError}
        saving={savePlan.isPending}
        onSave={() => submit(plan)}
        onCancel={() => setOpenId(null)}
        onConfirmDelete={() => deletePlan.mutateAsync(Number(plan.id)).then(() => undefined)}
      />
    ),
  }));

  return (
    <>
      <PageHeader
        title="VIP 会员"
        description="拖动调整套餐顺序，展开一行即可编辑。"
        actions={<Button onClick={openCreate}>新建套餐</Button>}
      />

      {orderError ? (
        <div style={{ marginBottom: "var(--space-4)" }}>
          <Alert tone="danger" title="保存顺序失败">
            {orderError}
          </Alert>
        </div>
      ) : null}

      {plans.isLoading ? (
        <Skeleton lines={5} label="正在载入会员套餐" />
      ) : plans.isError ? (
        <Alert tone="danger" title="加载失败">
          <span className="row">
            <span>{apiErrorMessage(plans.error)}</span>
            <Button variant="secondary" size="sm" onClick={() => plans.refetch()}>
              重试
            </Button>
          </span>
        </Alert>
      ) : (
        <OrderedRows
          items={items}
          label="会员套餐"
          openId={openId}
          onOpenChange={(id) => {
            if (id) {
              const plan = rows.find((row) => String(row.id) === id);
              if (plan) {
                setForm(formOf(plan));
                setFormError("");
              }
            }
            setOpenId(id);
          }}
          onReorder={(next) => {
            const ids = next.map((item) => Number(item.id));
            if (ids.every((id) => id > 0)) {
              setOrderError("");
              reorder.mutate(ids);
            }
          }}
          empty={
            <div className="data-card" style={{ padding: "var(--space-8)", textAlign: "center" }}>
              <p className="muted">还没有会员套餐。</p>
              <Button variant="secondary" onClick={openCreate}>
                新建套餐
              </Button>
            </div>
          }
        />
      )}

      <p className="form-row-help" style={{ marginTop: "var(--space-3)" }}>
        列表顺序即前台会员页的展示顺序。拖动左侧手柄，或用方向键调整。
      </p>

      {/* A brand-new plan has no position yet, so it edits in a plain card
          below the list; saving appends it. */}
      {openId === "new" ? (
        <div className="form-group" style={{ marginTop: "var(--space-5)", padding: "var(--space-5)" }}>
          <h2 style={{ marginBottom: "var(--space-4)", fontSize: "var(--text-lg)" }}>新套餐</h2>
          <PlanEditor
            form={form}
            onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
            error={formError}
            saving={savePlan.isPending}
            onSave={() => submit(null)}
            onCancel={() => setOpenId(null)}
          />
        </div>
      ) : null}
    </>
  );
}

function PlanEditor({
  form,
  onChange,
  error,
  saving,
  onSave,
  onCancel,
  onConfirmDelete,
}: {
  form: PlanForm;
  onChange: (patch: Partial<PlanForm>) => void;
  error: string;
  saving: boolean;
  onSave: () => void;
  onCancel: () => void;
  onConfirmDelete?: () => Promise<unknown>;
}) {
  return (
    <div className="stack">
      <Input
        label="套餐名称"
        placeholder="黄金会员 · 月卡"
        value={form.name}
        onChange={(event) => onChange({ name: event.target.value })}
      />
      <NumberField
        label="等级"
        min={1}
        max={2}
        step={1}
        value={form.level}
        onValueChange={(next) => onChange({ level: next })}
      />
      <MoneyInput
        label="价格"
        currency="CNY"
        currencies={["CNY"]}
        locale="zh-CN"
        quickAdd={[]}
        step={100}
        min={0}
        value={form.priceMinor}
        onValueChange={(next) => onChange({ priceMinor: next ?? 0 })}
      />
      <NumberField
        label="时长"
        suffix="天"
        min={1}
        max={3650}
        step={1}
        value={form.durationDays}
        onValueChange={(next) => onChange({ durationDays: next })}
      />
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <p className="form-row-label">启用</p>
          <p className="form-row-help">停用的套餐不再售卖，历史订单不受影响。</p>
        </div>
        <Switch
          checked={form.active}
          onCheckedChange={(checked) => onChange({ active: checked })}
          aria-label="启用套餐"
        />
      </div>
      {error ? (
        <Alert tone="danger" title="保存失败">
          {error}
        </Alert>
      ) : null}
      <div className="ordered-row-actions">
        {onConfirmDelete ? (
          <ConfirmMorph
            label="删除"
            prompt="确认删除这个套餐？已购买用户的会员状态不受影响。"
            confirmLabel="删除"
            cancelLabel="取消"
            pendingLabel="正在删除"
            doneLabel="已删除"
            errorLabel="删除失败"
            tone="danger"
            onConfirm={onConfirmDelete}
          />
        ) : null}
        <Button variant="ghost" onClick={onCancel}>
          取消
        </Button>
        <Button onClick={onSave} loading={saving}>
          保存
        </Button>
      </div>
    </div>
  );
}
