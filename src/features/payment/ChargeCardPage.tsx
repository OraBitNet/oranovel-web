"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { paymentApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { ChargeCardBatchResult, ChargeCardRow } from "@/lib/api/types";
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
import { Textarea } from "@/components/arc/textarea/textarea";

const PAGE_SIZE = 20;

const STATUS_OPTIONS = [
  { value: "all", label: "全部状态" },
  { value: "active", label: "未使用" },
  { value: "used", label: "已使用" },
  { value: "disabled", label: "已停用" },
];

const TYPE_OPTIONS = [
  { value: "all", label: "全部类型" },
  { value: "coins", label: "书币" },
  { value: "points", label: "积分" },
  { value: "vip", label: "会员" },
];

const STATUS_META: Record<string, { label: string; tone: BadgeTone }> = {
  active: { label: "未使用", tone: "success" },
  used: { label: "已使用", tone: "neutral" },
  disabled: { label: "已停用", tone: "danger" },
};

const TYPE_LABEL: Record<string, string> = {
  coins: "书币",
  points: "积分",
  vip: "会员",
};

const GEN_TYPE_OPTIONS = [
  { value: "coins", label: "书币" },
  { value: "points", label: "积分" },
  { value: "vip", label: "会员" },
];

const GIFT_VIP_LEVEL_OPTIONS = [
  { value: "1", label: "基础会员" },
  { value: "2", label: "高级会员" },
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

function statusMeta(status: unknown) {
  const key = String(status ?? "");
  return STATUS_META[key] ?? { label: key || "—", tone: "neutral" as BadgeTone };
}

function valueText(row: ChargeCardRow): string {
  if (row.type === "coins") return yuan(Number(row.amount_minor ?? 0));
  if (row.type === "points") return `${Number(row.points ?? 0)} 积分`;
  if (row.type === "vip") return `${Number(row.vip_level ?? 0)} 档 · ${Number(row.vip_days ?? 0)} 天`;
  return "—";
}

// csvCell 用双引号包裹并按 CSV 规则转义内部双引号，兼容卡号/卡密中出现逗号或引号。
function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

// downloadCardsCsv 在浏览器端用 Blob 生成 card_no,password CSV 并触发下载，
// 下载完成后回收 Object URL。
function downloadCardsCsv(cards: { card_no: string; password: string }[], batchId: string) {
  const rows = ["card_no,password"];
  for (const card of cards) {
    rows.push(`${csvCell(card.card_no)},${csvCell(card.password)}`);
  }
  const blob = new Blob([rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `charge-cards-${batchId}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface ChargeForm {
  type: "coins" | "points" | "vip";
  count: number;
  amountMinor: number;
  points: number;
  vipLevel: number;
  vipDays: number;
  expiresAt: string;
  note: string;
}

const EMPTY_FORM: ChargeForm = {
  type: "coins",
  count: 10,
  amountMinor: 0,
  points: 0,
  vipLevel: 1,
  vipDays: 30,
  expiresAt: "",
  note: "",
};

function ChargeCardGenerator({ onClose }: { onClose: () => void }) {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ChargeForm>(EMPTY_FORM);
  const [result, setResult] = useState<ChargeCardBatchResult | null>(null);

  function patch(next: Partial<ChargeForm>) {
    setForm((prev) => ({ ...prev, ...next }));
  }

  const generate = useMutation({
    mutationFn: (body: Record<string, unknown>) => paymentApi.createChargeCardBatch(body),
    onSuccess: (res) => {
      toast.success(res.message || "兑换码已生成");
      setResult(res.data);
      void queryClient.invalidateQueries({ queryKey: ["charge-cards"] });
    },
    onError: (err) => toast.apiError(err),
  });

  function submit() {
    generate.mutate({
      type: form.type,
      count: form.count,
      amount_minor: form.type === "coins" ? form.amountMinor : 0,
      points: form.type === "points" ? form.points : 0,
      vip_level: form.type === "vip" ? form.vipLevel : 0,
      vip_days: form.type === "vip" ? form.vipDays : 0,
      expires_at: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
      note: form.note.trim(),
    });
  }

  if (result) {
    const allText = result.cards.map((card) => `${card.card_no}\t${card.password}`).join("\n");
    return (
      <div className="stack">
        <Alert tone="warning" title="关闭后无法再次查看">
          卡密仅本次展示，请立即复制或妥善保存。关闭后无法再次查看。
        </Alert>

        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="muted">
            批次 {result.batch_id} · 共 {result.cards.length} 张
          </span>
          <span className="row" style={{ gap: "var(--space-2)" }}>
            <Button variant="secondary" onClick={() => downloadCardsCsv(result.cards, result.batch_id)}>
              下载 CSV
            </Button>
            <CopyButton value={allText} label="复制全部" variant="outline" />
          </span>
        </div>

        <div
          className="stack"
          style={{
            gap: "var(--space-2)",
            maxHeight: "50vh",
            overflowY: "auto",
            padding: "var(--space-2)",
          }}
        >
          {result.cards.map((card) => (
            <div
              key={card.card_no}
              className="row"
              style={{
                justifyContent: "space-between",
                gap: "var(--space-3)",
                padding: "var(--space-2) var(--space-3)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-sm)",
              }}
            >
              <span className="row" style={{ gap: "var(--space-3)", flexWrap: "wrap" }}>
                <span className="mono">{card.card_no}</span>
                <span className="mono muted">{card.password}</span>
              </span>
              <CopyButton
                value={`${card.card_no}\t${card.password}`}
                label="复制"
                iconOnly
                variant="plain"
              />
            </div>
          ))}
        </div>

        <div className="row" style={{ justifyContent: "flex-end" }}>
          <Button onClick={onClose}>完成</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <Select
        label="类型"
        value={form.type}
        options={GEN_TYPE_OPTIONS}
        onValueChange={(next) =>
          patch({ type: next === "points" ? "points" : next === "vip" ? "vip" : "coins" })
        }
      />
      <NumberField
        label="数量"
        min={1}
        max={500}
        step={1}
        value={form.count}
        onValueChange={(next) => patch({ count: next })}
      />
      {form.type === "coins" ? (
        <MoneyInput
          label="面额"
          description="每张卡可兑换的书币金额。"
          currency="CNY"
          currencies={["CNY"]}
          locale="zh-CN"
          quickAdd={[]}
          step={100}
          min={0}
          value={form.amountMinor}
          onValueChange={(next) => patch({ amountMinor: next ?? 0 })}
        />
      ) : null}
      {form.type === "points" ? (
        <NumberField
          label="积分"
          description="每张卡可兑换的积分数量。"
          min={0}
          step={1}
          value={form.points}
          onValueChange={(next) => patch({ points: next })}
        />
      ) : null}
      {form.type === "vip" ? (
        <>
          <Select
            label="会员档位"
            value={String(form.vipLevel)}
            options={GIFT_VIP_LEVEL_OPTIONS}
            onValueChange={(next) => patch({ vipLevel: Number(next) || 1 })}
          />
          <NumberField
            label="会员天数"
            suffix="天"
            min={1}
            max={3650}
            step={1}
            value={form.vipDays}
            onValueChange={(next) => patch({ vipDays: next })}
          />
        </>
      ) : null}
      <Input
        label="过期时间"
        type="datetime-local"
        description="留空表示永不过期。"
        value={form.expiresAt}
        onChange={(event) => patch({ expiresAt: event.target.value })}
      />
      <Textarea
        label="备注"
        placeholder="仅用于后台标记，例如活动名称"
        rows={2}
        value={form.note}
        onChange={(event) => patch({ note: event.target.value })}
      />

      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Button variant="ghost" onClick={onClose}>
          取消
        </Button>
        <Button onClick={submit} loading={generate.isPending}>
          生成
        </Button>
      </div>
    </div>
  );
}

export default function ChargeCardPage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [keywordDraft, setKeywordDraft] = useState("");
  const [keyword, setKeyword] = useState("");
  const [batchDraft, setBatchDraft] = useState("");
  const [batchId, setBatchId] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [generating, setGenerating] = useState(false);

  const cards = useQuery({
    queryKey: ["charge-cards", { status, type, batchId, keyword, page }],
    queryFn: () =>
      paymentApi.listChargeCards({
        status,
        type,
        batch_id: batchId,
        keyword,
        page,
        page_size: PAGE_SIZE,
      }),
  });

  const disableMutation = useMutation({
    mutationFn: (id: number) => paymentApi.disableChargeCard(id),
    onSuccess: (res) => {
      toast.success(res.message || "兑换码已停用");
      void queryClient.invalidateQueries({ queryKey: ["charge-cards"] });
    },
    onError: (err) => toast.apiError(err),
  });

  function applyFilters() {
    setKeyword(keywordDraft.trim());
    setBatchId(batchDraft.trim());
    setPage(1);
    void cards.refetch();
  }

  const rows = cards.data?.data?.items ?? [];
  const total = cards.data?.data?.total;

  const columns: DataColumn<ChargeCardRow>[] = [
    {
      key: "card_no",
      label: "卡号",
      render: (_value, row) => (
        <span className="row" style={{ gap: "var(--space-2)" }}>
          <span className="mono">{row.card_no}</span>
          <CopyButton value={row.card_no} label="复制卡号" iconOnly variant="plain" />
        </span>
      ),
    },
    {
      key: "batch_id",
      label: "批次",
      width: 140,
      render: (_value, row) => (row.batch_id ? <span className="mono muted">{row.batch_id}</span> : "—"),
    },
    {
      key: "type",
      label: "类型",
      width: 80,
      render: (_value, row) => TYPE_LABEL[row.type] ?? row.type ?? "—",
    },
    {
      key: "value",
      label: "面额 / 权益",
      sortable: false,
      width: 140,
      render: (_value, row) => valueText(row),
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
      key: "used_by",
      label: "使用人",
      width: 100,
      render: (_value, row) => (row.used_by === null || row.used_by === undefined ? "—" : String(row.used_by)),
    },
    {
      key: "used_at",
      label: "使用时间",
      width: 170,
      render: (_value, row) => timeOf(row.used_at),
    },
    {
      key: "created_at",
      label: "创建时间",
      width: 170,
      render: (_value, row) => timeOf(row.created_at),
    },
    {
      key: "actions",
      label: "操作",
      sortable: false,
      width: 110,
      render: (_value, row) =>
        row.status === "active" ? (
          <ConfirmMorph
            label="停用"
            prompt={`确认停用卡号 ${row.card_no}？`}
            confirmLabel="停用"
            cancelLabel="取消"
            pendingLabel="正在停用"
            doneLabel="已停用"
            errorLabel="停用失败"
            tone="danger"
            onConfirm={() => disableMutation.mutateAsync(row.id)}
          />
        ) : (
          <span className="muted">—</span>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="兑换码"
        description="按批次生成并管理充值卡密，停用未使用的卡。"
        actions={<Button onClick={() => setGenerating(true)}>生成兑换码</Button>}
      />

      <div className="toolbar">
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
        <div style={{ width: 160 }}>
          <Select
            label="类型"
            hideLabel
            value={type || "all"}
            options={TYPE_OPTIONS}
            onValueChange={(next) => {
              setType(next === "all" ? "" : next);
              setPage(1);
            }}
          />
        </div>
        <div style={{ width: 180 }}>
          <Input
            label="批次"
            hideLabel
            placeholder="批次 ID"
            value={batchDraft}
            onChange={(event) => setBatchDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") applyFilters();
            }}
          />
        </div>
        <div style={{ width: 200 }}>
          <Input
            label="卡号"
            hideLabel
            placeholder="卡号关键词"
            value={keywordDraft}
            onChange={(event) => setKeywordDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") applyFilters();
            }}
          />
        </div>
        <div style={{ alignSelf: "flex-end" }}>
          <Button variant="secondary" onClick={applyFilters} loading={cards.isFetching}>
            筛选
          </Button>
        </div>
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => String(row.id)}
        caption="兑换码列表"
        loading={cards.isLoading}
        error={
          cards.isError ? (
            <div style={{ padding: "var(--space-4)" }}>
              <Alert tone="danger" title="加载失败">
                <span className="row">
                  <span>{apiErrorMessage(cards.error)}</span>
                  <Button variant="secondary" size="sm" onClick={() => cards.refetch()}>
                    重试
                  </Button>
                </span>
              </Alert>
            </div>
          ) : undefined
        }
        emptyTitle="还没有兑换码"
        emptyDescription="生成一批兑换码后会出现在这里。"
        emptyAction={<Button variant="secondary" onClick={() => setGenerating(true)}>生成兑换码</Button>}
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        onPageChange={setPage}
      />

      <Drawer
        open={generating}
        onOpenChange={(open) => {
          if (!open) setGenerating(false);
        }}
      >
        <DrawerContent
          title="生成兑换码"
          description="批量生成卡号与卡密，卡密仅在本次响应返回明文。"
        >
          {generating ? <ChargeCardGenerator onClose={() => setGenerating(false)} /> : null}
        </DrawerContent>
      </Drawer>
    </>
  );
}
