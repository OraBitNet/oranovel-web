"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { Drawer, DrawerContent } from "@/components/uiora/drawer/drawer";
import { Input } from "@/components/uiora/input/input";
import { MoneyInput } from "@/components/uiora/money-input/money-input";
import { Progress } from "@/components/uiora/progress/progress";
import { Select } from "@/components/uiora/select/select";
import { campaignApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { CampaignRow } from "@/lib/api/types";
import type { DataColumn } from "@/components/admin/DataTable";
import { CampaignEditorPanel } from "@/features/campaign/CampaignEditorPanel";

const PAGE_SIZE = 20;

/** The server row uses `*_at` and `*_amount`; the shared type carries both shapes. */
interface CampaignItem extends CampaignRow {
  stats?: {
    claimed?: number;
    grant_pending?: number;
    remaining_budget?: number;
    active_tiers?: number;
  };
}

const STATUS_META: Record<string, { label: string; tone: "success" | "info" | "neutral" | "warning" | "danger" }> = {
  draft: { label: "草稿", tone: "neutral" },
  active: { label: "进行中", tone: "success" },
  paused: { label: "已暂停", tone: "info" },
  circuit_broken: { label: "预算熔断", tone: "danger" },
  ended: { label: "已结束", tone: "neutral" },
};

function formatMoney(minor: number | undefined): string {
  if (minor === undefined || minor === null) return "—";
  return `¥${(minor / 100).toFixed(2)}`;
}

function formatDate(value: string | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("zh-CN");
}

/** `datetime-local` wants `YYYY-MM-DDTHH:mm`; the API takes RFC3339. */
function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function newCampaignDefaults() {
  const start = new Date();
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  return { start: toLocalInput(start), end: toLocalInput(end) };
}

function CreateCampaignForm({
  onDone,
  typeOptions,
  defaultType,
}: {
  onDone: () => void;
  typeOptions: { value: string; label: string }[];
  defaultType: string;
}) {
  const queryClient = useQueryClient();
  const defaults = newCampaignDefaults();
  const [title, setTitle] = useState("");
  const [code, setCode] = useState("");
  const [type, setType] = useState(defaultType);
  const [budget, setBudget] = useState<number | null>(0);
  const [start, setStart] = useState(defaults.start);
  const [end, setEnd] = useState(defaults.end);
  const [saved, setSaved] = useState(false);

  const create = useMutation({
    mutationFn: () =>
      campaignApi.create({
        code: code.trim(),
        title: title.trim(),
        campaign_type: type,
        status: "draft",
        max_budget_amount: budget ?? 0,
        start_at: new Date(start).toISOString(),
        end_at: new Date(end).toISOString(),
      }),
    onSuccess: () => {
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      onDone();
    },
  });

  return (
    <div className="stack">
      <Input
        label="活动名称"
        placeholder="例如：新春阅读宝箱"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        required
      />
      <Input
        label="活动代码"
        placeholder="例如：spring_read_chest"
        description="小写字母、数字与下划线，创建后不可修改。"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        required
      />
      <Select label="活动类型" value={type} onValueChange={setType} options={typeOptions} />
      <MoneyInput
        label="预算上限"
        currency="CNY"
        currencies={["CNY"]}
        value={budget}
        onValueChange={setBudget}
        min={0}
        quickAdd={[]}
        description="填 0 表示不限预算；消耗达到上限时活动会自动熔断。"
      />
      <Input
        label="开始时间"
        type="datetime-local"
        value={start}
        onChange={(event) => setStart(event.target.value)}
        required
      />
      <Input
        label="结束时间"
        type="datetime-local"
        value={end}
        onChange={(event) => setEnd(event.target.value)}
        required
      />

      {create.isError ? <Alert tone="danger" title="创建失败">{apiErrorMessage(create.error)}</Alert> : null}

      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Button variant="ghost" onClick={onDone}>
          取消
        </Button>
        <Button
          onClick={() => create.mutate()}
          loading={create.isPending}
          disabled={!title.trim() || !code.trim()}
        >
          {saved ? "已创建" : "创建活动"}
        </Button>
      </div>
    </div>
  );
}

export default function CampaignListPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<CampaignRow | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  const campaigns = useQuery({
    queryKey: ["campaigns", page],
    queryFn: () => campaignApi.list({ page, page_size: PAGE_SIZE }),
  });

  // 活动机制列表：类型选项与规则编辑器共用同一份缓存。
  const mechanics = useQuery({
    queryKey: ["campaign-mechanics"],
    queryFn: () => campaignApi.mechanics(),
    staleTime: 5 * 60 * 1000,
  });

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) => campaignApi.setStatus(id, { status }),
    onMutate: ({ id }) => setBusy(`status-${id}`),
    onSettled: () => setBusy(null),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["campaigns"] }),
  });

  const resetBudget = useMutation({
    mutationFn: (id: number) => campaignApi.resetBudget(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["campaigns"] }),
  });

  const rows: CampaignItem[] = (campaigns.data?.data.items ?? []).map((row) => ({
    ...row,
    budget_minor: Number(row.max_budget_amount ?? row.budget_minor ?? 0),
    spent_minor: Number(row.used_budget_amount ?? row.spent_minor ?? 0),
    starts_at: row.start_at ?? row.starts_at,
    ends_at: row.end_at ?? row.ends_at,
  }));
  const total = campaigns.data?.data.total ?? 0;
  const actionError = setStatus.error ?? resetBudget.error;

  // 类型选项改由机制注册表返回；task（通用任务）排在最前作为默认类型。
  const orderedMechanics = [...(mechanics.data?.data.items ?? [])].sort((a, b) => {
    if (a.type === "task") return -1;
    if (b.type === "task") return 1;
    return a.type.localeCompare(b.type);
  });
  const typeOptions = orderedMechanics.map((item) => ({ value: item.type, label: item.name }));
  const typeLabel: Record<string, string> = Object.fromEntries(
    orderedMechanics.map((item) => [item.type, item.name]),
  );
  const defaultType = orderedMechanics[0]?.type ?? "task";

  function openEditor(row: CampaignItem) {
    setEditing(row);
    setEditorOpen(true);
  }

  const columns: DataColumn<CampaignItem>[] = [
    { key: "title", label: "名称" },
    {
      key: "campaign_type",
      label: "类型",
      width: 130,
      render: (value) => typeLabel[String(value)] ?? String(value ?? "—"),
    },
    {
      key: "status",
      label: "状态",
      width: 110,
      render: (value) => {
        const state = STATUS_META[String(value)];
        return <Badge tone={state?.tone ?? "neutral"}>{state?.label ?? String(value ?? "未知")}</Badge>;
      },
    },
    {
      key: "budget_minor",
      label: "预算",
      numeric: true,
      width: 120,
      render: (value) => {
        const budget = Number(value ?? 0);
        return budget > 0 ? formatMoney(budget) : "不限";
      },
    },
    {
      key: "spent_minor",
      label: "已消耗",
      numeric: true,
      width: 120,
      render: (value) => formatMoney(Number(value ?? 0)),
    },
    {
      key: "budget_progress",
      label: "预算进度",
      sortable: false,
      width: 160,
      render: (_value, row) => {
        const budget = Number(row.budget_minor ?? 0);
        const spent = Number(row.spent_minor ?? 0);
        if (budget <= 0) return <span className="muted">不限预算</span>;
        return <Progress value={spent} max={budget} showValue label="预算消耗" />;
      },
    },
    {
      key: "range",
      label: "时间范围",
      sortable: false,
      width: 200,
      render: (_value, row) => (
        <span className="num muted">
          {formatDate(row.starts_at)} – {formatDate(row.ends_at)}
        </span>
      ),
    },
    {
      key: "actions",
      label: "操作",
      sortable: false,
      width: 340,
      render: (_value, row) => {
        const active = row.status === "active";
        return (
          <span className="row">
            <Button variant="ghost" size="sm" onClick={() => openEditor(row)}>
              编辑规则
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={busy === `status-${row.id}`}
              disabled={row.status === "circuit_broken" || row.status === "ended"}
              onClick={() => setStatus.mutate({ id: row.id, status: active ? "paused" : "active" })}
            >
              {active ? "暂停" : "启用"}
            </Button>
            <ConfirmMorph
              tone="neutral"
              label="重置预算"
              prompt="把已消耗额度清零并恢复进行中？"
              confirmLabel="重置"
              pendingLabel="正在重置"
              doneLabel="已重置"
              errorLabel="重置失败"
              onConfirm={() => resetBudget.mutateAsync(row.id)}
            />
          </span>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="活动运营"
        description="创建与启停活动，查看预算消耗。"
        actions={
          <Button onClick={() => setCreating(true)}>新建活动</Button>
        }
      />

      {actionError ? (
        <div style={{ marginBottom: "var(--space-4)" }}>
          <Alert
            tone="danger"
            title="操作失败"
            onDismiss={() => {
              setStatus.reset();
              resetBudget.reset();
            }}
          >
            {apiErrorMessage(actionError)}
          </Alert>
        </div>
      ) : null}

      <div className="toolbar">
        <Button variant="ghost" size="sm" className="toolbar-spacer" onClick={() => campaigns.refetch()}>
          刷新
        </Button>
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey="id"
        caption="活动列表"
        loading={campaigns.isLoading}
        emptyTitle="还没有活动"
        emptyDescription="新建一个活动后，预算消耗会实时出现在这里。"
        emptyAction={<Button variant="secondary" onClick={() => setCreating(true)}>新建活动</Button>}        total={total}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        error={
          campaigns.isError ? (
            <div style={{ padding: "var(--space-4)" }}>
              <Alert tone="danger" title="无法读取活动列表">
                <span className="row">
                  <span>{apiErrorMessage(campaigns.error)}</span>
                  <Button variant="secondary" size="sm" onClick={() => campaigns.refetch()}>
                    重试
                  </Button>
                </span>
              </Alert>
            </div>
          ) : undefined
        }
      />

      <Drawer open={creating} onOpenChange={setCreating}>
        <DrawerContent title="新建活动" description="填写活动信息，创建后为草稿状态。" side="right">
          {creating ? (
            <CreateCampaignForm
              onDone={() => setCreating(false)}
              typeOptions={typeOptions}
              defaultType={defaultType}
            />
          ) : null}
        </DrawerContent>
      </Drawer>

      <CampaignEditorPanel
        campaign={editing}
        open={editorOpen}
        onOpenChange={setEditorOpen}
        onSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ["campaigns"] });
        }}
      />
    </>
  );
}
