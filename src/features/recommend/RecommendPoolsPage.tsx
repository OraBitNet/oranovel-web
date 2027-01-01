"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Dialog, DialogContent } from "@/components/uiora/dialog/dialog";
import { NumberField } from "@/components/uiora/number-field/number-field";
import { SegmentedControl } from "@/components/uiora/segmented-control/segmented-control";
import { Select } from "@/components/uiora/select/select";
import { moderationApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { DataColumn } from "@/components/admin/DataTable";

const PAGE_SIZE = 20;

interface PoolRow {
  content_type: string;
  target_id: number;
  title: string;
  author_id: number;
  pool_level: number;
  impressions_count: number;
  clicks_count: number;
  ctr_rate: string;
  boost_bp: number;
  [key: string]: unknown;
}

const LEVEL_OPTIONS = [
  { value: "1", label: "L1 试水池" },
  { value: "2", label: "L2 潜力池" },
  { value: "3", label: "L3 频道主推" },
  { value: "4", label: "L4 全站封神" },
];

const LEVEL_LABEL: Record<number, string> = {
  1: "L1",
  2: "L2",
  3: "L3",
  4: "L4",
};

/** ctr_rate is stored as a 0–1 numeric; show it as a percentage. */
function formatPercent(value: string | undefined): string {
  const rate = Number(value ?? 0);
  if (!Number.isFinite(rate)) return "—";
  return `${(rate * 100).toFixed(2)}%`;
}

function formatBoost(bp: number | undefined): string {
  return ((bp ?? 0) / 100).toFixed(2);
}

export default function RecommendPoolsPage() {
  const queryClient = useQueryClient();
  const [level, setLevel] = useState("1");
  const [page, setPage] = useState(1);
  const [boostTarget, setBoostTarget] = useState<PoolRow | null>(null);
  const [boostValue, setBoostValue] = useState(100);
  const [levelTarget, setLevelTarget] = useState<PoolRow | null>(null);
  const [nextLevel, setNextLevel] = useState("1");
  const [savedBoost, setSavedBoost] = useState(false);

  const pools = useQuery({
    queryKey: ["recommend-pools", level, page],
    queryFn: () => moderationApi.listPools({ level: Number(level), page, page_size: PAGE_SIZE }),
  });

  const boost = useMutation({
    mutationFn: () =>
      moderationApi.boostPool("novel", boostTarget?.target_id ?? 0, { boost_bp: boostValue }),
    onSuccess: () => {
      setSavedBoost(true);
      void queryClient.invalidateQueries({ queryKey: ["recommend-pools"] });
      window.setTimeout(() => setSavedBoost(false), 2400);
      setBoostTarget(null);
    },
  });

  const setPoolLevel = useMutation({
    mutationFn: () =>
      moderationApi.setPoolLevel("novel", levelTarget?.target_id ?? 0, { level: Number(nextLevel) }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["recommend-pools"] });
      setLevelTarget(null);
    },
  });

  const rows = (pools.data?.data.items ?? []) as unknown as PoolRow[];
  const total = pools.data?.data.total ?? 0;
  const actionError = boost.error ?? setPoolLevel.error;

  const columns: DataColumn<PoolRow>[] = [
    {
      key: "target_id",
      label: "作品 ID",
      width: 100,
      render: (value) => <span className="mono">{String(value ?? "—")}</span>,
    },
    { key: "title", label: "标题", render: (value) => String(value || "未命名") },
    {
      key: "pool_level",
      label: "层级",
      width: 88,
      render: (value) => <Badge tone="info">{LEVEL_LABEL[Number(value)] ?? "—"}</Badge>,
    },
    { key: "impressions_count", label: "曝光", numeric: true, width: 110 },
    { key: "clicks_count", label: "点击", numeric: true, width: 100 },
    {
      key: "ctr_rate",
      label: "CTR",
      numeric: true,
      width: 100,
      render: (value) => <span className="num">{formatPercent(value as string | undefined)}</span>,
    },
    {
      key: "actions",
      label: "操作",
      sortable: false,
      width: 180,
      render: (_value, row) => (
        <span className="row">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setBoostValue(Number(row.boost_bp ?? 100));
              setBoostTarget(row);
            }}
          >
            加权
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setNextLevel(String(row.pool_level ?? 1));
              setLevelTarget(row);
            }}
          >
            调级
          </Button>
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="赛马流量池"
        description="查看各层级流量池与加权。"
        actions={
          <Button variant="ghost" size="sm" onClick={() => pools.refetch()}>
            刷新
          </Button>
        }
      />

      <div className="toolbar">
        <SegmentedControl
          label="流量池层级"
          options={[
            { value: "1", label: "L1" },
            { value: "2", label: "L2" },
            { value: "3", label: "L3" },
            { value: "4", label: "L4" },
          ]}
          value={level}
          onValueChange={(value) => {
            setLevel(value);
            setPage(1);
          }}
        />
      </div>

      {actionError ? (
        <div style={{ marginBottom: "var(--space-4)" }}>
          <Alert
            tone="danger"
            title="操作失败"
            onDismiss={() => {
              boost.reset();
              setPoolLevel.reset();
            }}
          >
            {apiErrorMessage(actionError)}
          </Alert>
        </div>
      ) : null}

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => `${row.content_type}-${row.target_id}`}
        caption="流量池成员"
        loading={pools.isLoading}
        emptyTitle="这个层级还没有作品"
        emptyDescription="章节发布并达到入池门槛后，作品会自动出现在 L1。"
        total={total}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        error={
          pools.isError ? (
            <div style={{ padding: "var(--space-4)" }}>
              <Alert tone="danger" title="无法读取流量池">
                <span className="row">
                  <span>{apiErrorMessage(pools.error)}</span>
                  <Button variant="secondary" size="sm" onClick={() => pools.refetch()}>
                    重试
                  </Button>
                </span>
              </Alert>
            </div>
          ) : undefined
        }
      />

      <Dialog open={boostTarget !== null} onOpenChange={(open) => { if (!open) setBoostTarget(null); }}>
        <DialogContent
          title="设置人工加权"
          description={boostTarget ? `${boostTarget.title || `作品 #${boostTarget.target_id}`} 当前 ${formatBoost(boostTarget.boost_bp)}` : undefined}
        >
          <div className="stack">
            <NumberField
              label="加权系数（万分位）"
              value={boostValue}
              onValueChange={setBoostValue}
              min={0}
              max={999}
              step={5}
              suffix={` = ${formatBoost(boostValue)}`}
              description="100 表示 1.00 倍，150 表示 1.50 倍；可填 0.00 到 9.99。"
            />
            {boost.isError ? <Alert tone="danger" title="保存失败">{apiErrorMessage(boost.error)}</Alert> : null}
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <Button variant="ghost" onClick={() => setBoostTarget(null)}>
                取消
              </Button>
              <Button onClick={() => boost.mutate()} loading={boost.isPending}>
                {savedBoost ? "已保存" : "保存"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={levelTarget !== null} onOpenChange={(open) => { if (!open) setLevelTarget(null); }}>
        <DialogContent
          title="调整层级"
          description={levelTarget ? levelTarget.title || `作品 #${levelTarget.target_id}` : undefined}
        >
          <div className="stack">
            <Select label="目标层级" value={nextLevel} onValueChange={setNextLevel} options={LEVEL_OPTIONS} />
            <p className="muted" style={{ margin: 0, fontSize: "var(--text-sm)" }}>
              调整层级会按新等级重新注满曝光配额。
            </p>
            {setPoolLevel.isError ? <Alert tone="danger" title="调整失败">{apiErrorMessage(setPoolLevel.error)}</Alert> : null}
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <Button variant="ghost" onClick={() => setLevelTarget(null)}>
                取消
              </Button>
              <Button onClick={() => setPoolLevel.mutate()} loading={setPoolLevel.isPending}>
                保存
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
