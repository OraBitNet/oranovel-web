"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { paymentApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { CouponRow, CouponUsageRow } from "@/lib/api/types";
import { useAppToast } from "@/lib/toast/app-toast";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import type { BadgeTone } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { CopyButton } from "@/components/arc/copy-button/copy-button";
import { Drawer, DrawerContent } from "@/components/arc/drawer/drawer";
import { Input } from "@/components/arc/input/input";
import { MoneyInput } from "@/components/arc/money-input/money-input";
import { NumberField } from "@/components/arc/number-field/number-field";
import { Select } from "@/components/arc/select/select";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { Textarea } from "@/components/arc/textarea/textarea";

const PAGE_SIZE = 20;

const STATUS_OPTIONS = [
  { value: "all", label: "全部状态" },
  { value: "active", label: "生效中" },
  { value: "disabled", label: "已停用" },
];

const STATUS_META: Record<string, { label: string; tone: BadgeTone }> = {
  active: { label: "生效中", tone: "success" },
  disabled: { label: "已停用", tone: "neutral" },
};

const USAGE_STATUS_META: Record<string, { label: string; tone: BadgeTone }> = {
  reserved: { label: "已占用", tone: "warning" },
  used: { label: "已使用", tone: "success" },
  released: { label: "已释放", tone: "neutral" },
};

const TYPE_OPTIONS = [
  { value: "fixed", label: "固定金额" },
  { value: "percent", label: "折扣百分比" },
];

const SCOPE_OPTIONS = [
  { value: "all", label: "全部商品" },
  { value: "recharge", label: "仅充值" },
  { value: "recharge_vip", label: "充值 + 会员" },
];

const FORM_STATUS_OPTIONS = [
  { value: "active", label: "生效中" },
  { value: "disabled", label: "已停用" },
];

function yuan(minor: unknown): string {
  if (typeof minor !== "number" || !Number.isFinite(minor)) return "—";
  return `¥${(minor / 100).toFixed(2)}`;
}

function timeOf(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("zh-CN", { hour12: false });
}

/** `datetime-local` wants `YYYY-MM-DDTHH:mm`; the API takes RFC3339. */
function toLocalInput(date: Date): string {
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function statusMeta(status: unknown) {
  const key = String(status ?? "");
  return STATUS_META[key] ?? { label: key || "—", tone: "neutral" as BadgeTone };
}

function usageStatusMeta(status: unknown) {
  const key = String(status ?? "");
  return USAGE_STATUS_META[key] ?? { label: key || "—", tone: "neutral" as BadgeTone };
}

function valueText(row: CouponRow): string {
  if (row.type === "percent") return `${Number(row.value)}%`;
  return yuan(Number(row.value));
}

function thresholdText(row: CouponRow): string {
  const min = Number(row.min_amount_minor ?? 0);
  const parts = [min > 0 ? `满 ${yuan(min)}` : "无门槛"];
  if (row.type === "percent") {
    const max = Number(row.max_discount_minor ?? 0);
    parts.push(max > 0 ? `最高 ${yuan(max)}` : "不封顶");
  }
  return parts.join(" · ");
}

function quotaText(row: CouponRow): string {
  const total = Number(row.usage_limit ?? 0) > 0 ? String(row.usage_limit) : "∞";
  const perUser = Number(row.per_user_limit ?? 0) > 0 ? String(row.per_user_limit) : "∞";
  return `${Number(row.used_count ?? 0)}/${total} · 单人 ${perUser}`;
}

/** Form scope value -> the product_types array the API expects. */
function scopeTypes(scope: string): string[] {
  return scope === "recharge" ? ["recharge"] : ["recharge", "vip"];
}

interface CouponForm {
  title: string;
  code: string;
  description: string;
  type: "fixed" | "percent";
  /** fixed 为 minor 金额；percent 为 1–100 的百分比。 */
  value: number;
  minAmountMinor: number;
  maxDiscountMinor: number;
  usageLimit: number;
  perUserLimit: number;
  scope: string;
  status: "active" | "disabled";
  /** datetime-local 字符串，空表示不过期。 */
  expiresAt: string;
}

const EMPTY_FORM: CouponForm = {
  title: "",
  code: "",
  description: "",
  type: "fixed",
  value: 0,
  minAmountMinor: 0,
  maxDiscountMinor: 0,
  usageLimit: 0,
  perUserLimit: 0,
  scope: "recharge_vip",
  status: "active",
  expiresAt: "",
};

function formOfCoupon(c: CouponRow): CouponForm {
  const scope = c.product_scope as { product_types?: string[] } | undefined;
  const types = Array.isArray(scope?.product_types) ? scope?.product_types ?? [] : [];
  const scopeValue = types.includes("vip") ? "recharge_vip" : types.length ? "recharge" : "all";
  return {
    title: c.title ?? "",
    code: c.code ?? "",
    description: c.description ?? "",
    type: c.type === "percent" ? "percent" : "fixed",
    value: typeof c.value === "number" ? c.value : Number(c.value) || 0,
    minAmountMinor: Number(c.min_amount_minor ?? 0),
    maxDiscountMinor: Number(c.max_discount_minor ?? 0),
    usageLimit: Number(c.usage_limit ?? 0),
    perUserLimit: Number(c.per_user_limit ?? 0),
    scope: scopeValue,
    status: c.status === "disabled" ? "disabled" : "active",
    expiresAt: c.expires_at ? toLocalInput(new Date(c.expires_at)) : "",
  };
}

function CouponEditor({ coupon, onClose }: { coupon: CouponRow | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useAppToast();
  const locked = !!coupon && Number(coupon.used_count ?? 0) > 0;
  const [form, setForm] = useState<CouponForm>(() => (coupon ? formOfCoupon(coupon) : EMPTY_FORM));
  const [formError, setFormError] = useState("");

  function patch(next: Partial<CouponForm>) {
    setForm((prev) => ({ ...prev, ...next }));
  }

  function changeType(next: string) {
    const type = next === "percent" ? "percent" : "fixed";
    // 切换类型时面额含义改变，重置为合理默认值。
    patch({ type, value: type === "percent" ? 90 : 0 });
  }

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      coupon ? paymentApi.updateCoupon(coupon.id, body) : paymentApi.createCoupon(body),
    onSuccess: (res) => {
      toast.success(res.message || (coupon ? "优惠券已更新" : "优惠券已创建"));
      void queryClient.invalidateQueries({ queryKey: ["coupons"] });
      onClose();
    },
    onError: (err) => toast.apiError(err),
  });

  function submit() {
    if (!form.title.trim()) {
      setFormError("请填写优惠券标题。");
      return;
    }
    setFormError("");
    save.mutate({
      title: form.title.trim(),
      code: form.code.trim(),
      description: form.description.trim(),
      type: form.type,
      value: form.value,
      min_amount_minor: form.minAmountMinor,
      max_discount_minor: form.type === "percent" ? form.maxDiscountMinor : 0,
      usage_limit: form.usageLimit,
      per_user_limit: form.perUserLimit,
      product_scope: { product_types: scopeTypes(form.scope) },
      status: form.status,
      expires_at: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
    });
  }

  return (
    <div className="stack">
      {locked ? (
        <Alert tone="warning" title="已产生核销记录">
          该券已被使用过，只能修改标题、描述、状态与有效期。
        </Alert>
      ) : null}

      <Input
        label="标题"
        placeholder="例如：新用户立减 5 元"
        value={form.title}
        onChange={(event) => patch({ title: event.target.value })}
        required
      />
      <Input
        label="券码"
        placeholder="留空自动生成"
        description="券码在系统内唯一，留空时由服务端生成。"
        value={form.code}
        disabled={locked}
        onChange={(event) => patch({ code: event.target.value })}
      />
      <Textarea
        label="描述"
        placeholder="展示给用户的优惠说明"
        rows={2}
        value={form.description}
        onChange={(event) => patch({ description: event.target.value })}
      />
      <Select
        label="类型"
        value={form.type}
        disabled={locked}
        options={TYPE_OPTIONS}
        onValueChange={changeType}
      />
      {form.type === "fixed" ? (
        <MoneyInput
          label="面额"
          currency="CNY"
          currencies={["CNY"]}
          locale="zh-CN"
          quickAdd={[]}
          step={100}
          min={0}
          disabled={locked}
          value={form.value}
          onValueChange={(next) => patch({ value: next ?? 0 })}
        />
      ) : (
        <NumberField
          label="折扣百分比"
          suffix="%"
          min={1}
          max={100}
          step={1}
          disabled={locked}
          value={form.value}
          onValueChange={(next) => patch({ value: next })}
        />
      )}
      <MoneyInput
        label="最低消费"
        description="订单金额未达到此门槛时不可用，填 0 表示无门槛。"
        currency="CNY"
        currencies={["CNY"]}
        locale="zh-CN"
        quickAdd={[]}
        step={100}
        min={0}
        disabled={locked}
        value={form.minAmountMinor}
        onValueChange={(next) => patch({ minAmountMinor: next ?? 0 })}
      />
      {form.type === "percent" ? (
        <MoneyInput
          label="最高优惠"
          description="折扣券的优惠上限，填 0 表示不封顶。"
          currency="CNY"
          currencies={["CNY"]}
          locale="zh-CN"
          quickAdd={[]}
          step={100}
          min={0}
          disabled={locked}
          value={form.maxDiscountMinor}
          onValueChange={(next) => patch({ maxDiscountMinor: next ?? 0 })}
        />
      ) : null}
      <NumberField
        label="总使用次数"
        description="全站可用的总次数，填 0 表示不限。"
        min={0}
        step={1}
        disabled={locked}
        value={form.usageLimit}
        onValueChange={(next) => patch({ usageLimit: next })}
      />
      <NumberField
        label="单用户次数"
        description="每个用户可使用的次数，填 0 表示不限。"
        min={0}
        step={1}
        disabled={locked}
        value={form.perUserLimit}
        onValueChange={(next) => patch({ perUserLimit: next })}
      />
      <Select
        label="适用范围"
        value={form.scope}
        disabled={locked}
        options={SCOPE_OPTIONS}
        onValueChange={(next) => patch({ scope: next })}
      />
      <Select
        label="状态"
        value={form.status}
        options={FORM_STATUS_OPTIONS}
        onValueChange={(next) => patch({ status: next === "disabled" ? "disabled" : "active" })}
      />
      <Input
        label="过期时间"
        type="datetime-local"
        description="留空表示永不过期。"
        value={form.expiresAt}
        onChange={(event) => patch({ expiresAt: event.target.value })}
      />

      {formError ? (
        <Alert tone="danger" title="请检查填写内容">
          {formError}
        </Alert>
      ) : null}

      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Button variant="ghost" onClick={onClose}>
          取消
        </Button>
        <Button onClick={submit} loading={save.isPending} disabled={!form.title.trim()}>
          {coupon ? "保存" : "创建"}
        </Button>
      </div>
    </div>
  );
}

function CouponUsagesDrawer({ coupon, onClose }: { coupon: CouponRow | null; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const couponId = coupon?.id ?? 0;

  const usages = useQuery({
    queryKey: ["coupon-usages", couponId, page],
    queryFn: () => paymentApi.listCouponUsages(couponId, { page, page_size: PAGE_SIZE }),
    enabled: Boolean(couponId),
  });

  const rows = usages.data?.data?.items ?? [];
  const total = usages.data?.data?.total;

  const columns: DataColumn<CouponUsageRow>[] = [
    {
      key: "user_id",
      label: "用户 ID",
      numeric: true,
      width: 100,
      render: (_value, row) => String(row.user_id ?? "—"),
    },
    {
      key: "order_number",
      label: "订单号",
      render: (_value, row) =>
        row.order_number ? <span className="mono">{row.order_number}</span> : "—",
    },
    {
      key: "original_amount_minor",
      label: "原价",
      numeric: true,
      width: 100,
      render: (_value, row) => yuan(Number(row.original_amount_minor ?? 0)),
    },
    {
      key: "discount_minor",
      label: "优惠",
      numeric: true,
      width: 100,
      render: (_value, row) => yuan(Number(row.discount_minor ?? 0)),
    },
    {
      key: "status",
      label: "状态",
      width: 100,
      render: (_value, row) => {
        const meta = usageStatusMeta(row.status);
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
    {
      key: "created_at",
      label: "时间",
      width: 180,
      render: (_value, row) => timeOf(row.created_at),
    },
  ];

  return (
    <Drawer open={coupon !== null} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DrawerContent
        title="使用记录"
        description={coupon ? `${coupon.title} · ${coupon.code}` : "查看优惠券的核销记录。"}
      >
        {usages.isLoading ? (
          <Skeleton lines={6} label="正在载入使用记录" />
        ) : usages.isError ? (
          <Alert tone="danger" title="加载失败">
            <span className="row">
              <span>{apiErrorMessage(usages.error)}</span>
              <Button variant="secondary" size="sm" onClick={() => usages.refetch()}>
                重试
              </Button>
            </span>
          </Alert>
        ) : (
          <DataTable
            rows={rows}
            columns={columns}
            rowKey={(row) => String(row.id)}
            caption="优惠券使用记录"
            emptyTitle="还没有使用记录"
            emptyDescription="该券被下单占用或核销后会出现在这里。"
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPageChange={setPage}
          />
        )}
      </DrawerContent>
    </Drawer>
  );
}

export default function CouponPage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [keywordDraft, setKeywordDraft] = useState("");
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<CouponRow | null>(null);
  const [usagesCoupon, setUsagesCoupon] = useState<CouponRow | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const coupons = useQuery({
    queryKey: ["coupons", { keyword, status, page }],
    queryFn: () => paymentApi.listCoupons({ keyword, status, page, page_size: PAGE_SIZE }),
  });

  const setStatusMutation = useMutation({
    mutationFn: ({ id, next }: { id: number; next: "active" | "disabled" }) =>
      paymentApi.setCouponStatus(id, next),
    onMutate: ({ id }) => setBusy(id),
    onSettled: () => setBusy(null),
    onSuccess: (res) => {
      toast.success(res.message || "状态已更新");
      void queryClient.invalidateQueries({ queryKey: ["coupons"] });
    },
    onError: (err) => toast.apiError(err),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => paymentApi.deleteCoupon(id),
    onSuccess: (res) => {
      toast.success(res.message || "优惠券已删除");
      void queryClient.invalidateQueries({ queryKey: ["coupons"] });
    },
    onError: (err) => toast.apiError(err),
  });

  function applyKeyword() {
    setKeyword(keywordDraft.trim());
    setPage(1);
    void coupons.refetch();
  }

  function openCreate() {
    setEditing(null);
    setEditorOpen(true);
  }

  function openEdit(row: CouponRow) {
    setEditing(row);
    setEditorOpen(true);
  }

  const rows = coupons.data?.data?.items ?? [];
  const total = coupons.data?.data?.total;

  const columns: DataColumn<CouponRow>[] = [
    {
      key: "title",
      label: "券码 / 标题",
      render: (_value, row) => (
        <div className="stack" style={{ gap: "2px" }}>
          <span className="row" style={{ gap: "var(--space-2)" }}>
            <span className="mono">{row.code}</span>
            <CopyButton value={row.code} label="复制券码" iconOnly variant="plain" />
          </span>
          <span className="muted">{row.title}</span>
        </div>
      ),
    },
    {
      key: "value",
      label: "类型 / 面额",
      width: 120,
      render: (_value, row) => (
        <span>
          {row.type === "percent" ? "折扣" : "满减"} · {valueText(row)}
        </span>
      ),
    },
    {
      key: "threshold",
      label: "门槛 / 最高优惠",
      sortable: false,
      width: 160,
      render: (_value, row) => thresholdText(row),
    },
    {
      key: "quota",
      label: "已用 / 总量 · 单人",
      sortable: false,
      width: 150,
      render: (_value, row) => quotaText(row),
    },
    {
      key: "status",
      label: "状态",
      width: 90,
      render: (_value, row) => {
        const meta = statusMeta(row.status);
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
    {
      key: "expires_at",
      label: "有效期",
      width: 170,
      render: (_value, row) => (row.expires_at ? timeOf(row.expires_at) : "永久"),
    },
    {
      key: "actions",
      label: "操作",
      sortable: false,
      width: 300,
      render: (_value, row) => {
        const active = row.status === "active";
        return (
          <span className="row" style={{ flexWrap: "wrap", gap: "var(--space-2)" }}>
            <Button variant="secondary" size="sm" onClick={() => openEdit(row)}>
              编辑
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={busy === row.id}
              onClick={() => setStatusMutation.mutate({ id: row.id, next: active ? "disabled" : "active" })}
            >
              {active ? "停用" : "启用"}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setUsagesCoupon(row)}>
              记录
            </Button>
            <ConfirmMorph
              label="删除"
              prompt={`确认删除优惠券 ${row.code}？`}
              confirmLabel="删除"
              cancelLabel="取消"
              pendingLabel="正在删除"
              doneLabel="已删除"
              errorLabel="删除失败"
              tone="danger"
              onConfirm={() => deleteMutation.mutateAsync(row.id)}
            />
          </span>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="优惠券"
        description="创建与停用优惠券，查看核销记录。"
        actions={<Button onClick={openCreate}>新建优惠券</Button>}
      />

      <div className="toolbar">
        <div style={{ width: 260 }}>
          <Input
            label="关键词"
            hideLabel
            placeholder="券码 / 标题"
            value={keywordDraft}
            onChange={(event) => setKeywordDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") applyKeyword();
            }}
          />
        </div>
        <div style={{ width: 180 }}>
          <Select
            label="状态"
            hideLabel
            value={status || "all"}
            options={STATUS_OPTIONS}
            onValueChange={(next) => {
              setStatus(next === "all" ? "" : next);
              setPage(1);
            }}
          />
        </div>
        <div style={{ alignSelf: "flex-end" }}>
          <Button variant="secondary" onClick={applyKeyword} loading={coupons.isFetching}>
            刷新
          </Button>
        </div>
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => String(row.id)}
        caption="优惠券列表"
        loading={coupons.isLoading}
        error={
          coupons.isError ? (
            <div style={{ padding: "var(--space-4)" }}>
              <Alert tone="danger" title="加载失败">
                <span className="row">
                  <span>{apiErrorMessage(coupons.error)}</span>
                  <Button variant="secondary" size="sm" onClick={() => coupons.refetch()}>
                    重试
                  </Button>
                </span>
              </Alert>
            </div>
          ) : undefined
        }
        emptyTitle="还没有优惠券"
        emptyDescription="新建一张优惠券后即可投放使用。"
        emptyAction={<Button variant="secondary" onClick={openCreate}>新建优惠券</Button>}
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        onPageChange={setPage}
      />

      <Drawer
        open={editorOpen}
        onOpenChange={(open) => {
          if (!open) setEditorOpen(false);
        }}
      >
        <DrawerContent
          title={editing ? "编辑优惠券" : "新建优惠券"}
          description={editing ? editing.code : "留空券码时由服务端自动生成。"}
        >
          {editorOpen ? (
            <CouponEditor
              key={editing?.id ?? "new"}
              coupon={editing}
              onClose={() => setEditorOpen(false)}
            />
          ) : null}
        </DrawerContent>
      </Drawer>

      <CouponUsagesDrawer coupon={usagesCoupon} onClose={() => setUsagesCoupon(null)} />
    </>
  );
}
