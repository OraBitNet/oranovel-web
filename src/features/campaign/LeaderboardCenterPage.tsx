"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import { OrderedRows } from "@/components/admin/OrderedRows";
import type { OrderedRowItem } from "@/components/admin/OrderedRows";
import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Select } from "@/components/uiora/select/select";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { Switch } from "@/components/uiora/switch/switch";
import { request } from "@/lib/api/client";
import { apiErrorMessage } from "@/lib/api/error-message";
import { campaignApi } from "@/lib/api";
import type { DataColumn } from "@/components/admin/DataTable";

interface BoardConfig {
  id: number;
  code: string;
  title: string;
  content_type: string;
  sort_metric: string;
  display_limit: number;
  is_active: boolean;
  [key: string]: unknown;
}

interface BoardEntry {
  rank: number;
  member_id: number;
  name: string;
  title: string;
  score: number;
  score_text: string;
  [key: string]: unknown;
}

const BOARD_OPTIONS = [
  { value: "bestseller", label: "真金畅销榜" },
  { value: "readthrough", label: "大热追读榜" },
  { value: "rising", label: "新书飙升榜" },
  { value: "rating", label: "硬核口碑榜" },
  { value: "creator", label: "作家创作榜" },
  { value: "fan", label: "粉丝应援榜" },
];

const PERIOD_OPTIONS = [
  { value: "daily", label: "日榜" },
  { value: "weekly", label: "周榜" },
  { value: "monthly", label: "月榜" },
  { value: "total", label: "总榜" },
];

export default function LeaderboardCenterPage() {
  const queryClient = useQueryClient();
  const [board, setBoard] = useState("bestseller");
  const [period, setPeriod] = useState("daily");
  const [rebuilt, setRebuilt] = useState(false);

  const config = useQuery({
    queryKey: ["leaderboard-config"],
    queryFn: () => campaignApi.listLeaderboardConfig(),
  });

  // The shipped product only has novel rankings, so the preview uses the
  // typed endpoint contract rather than exposing unavailable media choices.
  const top = useQuery({
    queryKey: ["leaderboard-top", board, period],
    queryFn: () =>
      request<{ items: BoardEntry[] }>(`/admin/leaderboards/${encodeURIComponent(board)}/top`, {
        params: { media: "novel", period, limit: 20 },
      }),
  });

  const rebuild = useMutation({
    mutationFn: () => campaignApi.rebuildLeaderboards(),
    onSuccess: () => {
      setRebuilt(true);
      void queryClient.invalidateQueries({ queryKey: ["leaderboard-top"] });
      window.setTimeout(() => setRebuilt(false), 3000);
    },
  });

  const reorder = useMutation({
    mutationFn: (codes: string[]) => campaignApi.reorderLeaderboards(codes),
    onError: () => undefined,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["leaderboard-config"] }),
  });

  const toggle = useMutation({
    mutationFn: (row: BoardConfig) =>
      campaignApi.updateLeaderboardConfig(row.code, {
        display_limit: row.display_limit,
        is_active: !row.is_active,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["leaderboard-config"] }),
  });

  const configRows = (config.data?.data.items ?? []) as unknown as BoardConfig[];
  const topRows = (top.data?.data.items ?? []) as unknown as BoardEntry[];

  // One row per board, collapsed by default: the summary carries the code and
  // weight, expanding shows the limit and the enable switch.
  const configItems: OrderedRowItem[] = configRows.map((row) => ({
    id: row.code,
    title: row.title || row.code,
    detail: `权重 ${row.sort_metric || "—"} · 展示 ${row.display_limit} 条`,
    leading: <span className="mono muted">{row.code}</span>,
    trailing: (
      <Badge tone={row.is_active ? "success" : "neutral"}>
        {row.is_active ? "已启用" : "已停用"}
      </Badge>
    ),
    body: (
      <div className="stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div>
            <p className="form-row-label">在榜单中心展示</p>
            <p className="form-row-help">停用的榜单不再出现在前台榜单中心。</p>
          </div>
          <Switch
            checked={row.is_active}
            onCheckedChange={() => toggle.mutate(row)}
            disabled={toggle.isPending && toggle.variables?.code === row.code}
            aria-label={`${row.title} 启用状态`}
          />
        </div>
        <p className="form-row-help">
          展示条数 {row.display_limit} 条，权重字段 {row.sort_metric || "—"}。条数与权重由迁移种入，暂不支持在此修改。
        </p>
      </div>
    ),
  }));

  const topColumns: DataColumn<BoardEntry>[] = [
    { key: "rank", label: "名次", numeric: true, width: 80 },
    { key: "title", label: "作品", render: (_value, row) => row.title || row.name || "未设置" },
    {
      key: "name",
      label: "作者",
      width: 180,
      render: (value) => String(value ?? "未设置"),
    },
    {
      key: "score_text",
      label: "分数",
      numeric: true,
      width: 140,
      render: (value) => <span className="num">{String(value ?? "未设置")}</span>,
    },
  ];

  return (
    <>
      <PageHeader
        title="榜单监控"
        description="查看榜单配置并重建。"
        actions={
          <Button onClick={() => rebuild.mutate()} loading={rebuild.isPending}>
            {rebuilt ? "已重建" : "重建榜单"}
          </Button>
        }
      />

      {rebuild.isError ? (
        <div style={{ marginBottom: "var(--space-4)" }}>
          <Alert tone="danger" title="重建失败">{apiErrorMessage(rebuild.error)}</Alert>
        </div>
      ) : null}
      {toggle.isError ? (
        <div style={{ marginBottom: "var(--space-4)" }}>
          <Alert tone="danger" title="保存失败" onDismiss={() => toggle.reset()}>
            {apiErrorMessage(toggle.error)}
          </Alert>
        </div>
      ) : null}

      <section className="form-section">
        <h2>榜单配置</h2>
        <p className="form-section-desc">拖动调整榜单在榜单中心的顺序，展开一行可启停。</p>
        {reorder.isError ? (
          <div style={{ marginBottom: "var(--space-4)" }}>
            <Alert tone="danger" title="保存顺序失败">
              {apiErrorMessage(reorder.error)}
            </Alert>
          </div>
        ) : null}
        {config.isLoading ? (
          <Skeleton lines={5} label="正在载入榜单配置" />
        ) : config.isError ? (
          <Alert tone="danger" title="无法读取榜单配置">
            <span className="row">
              <span>{apiErrorMessage(config.error)}</span>
              <Button variant="secondary" size="sm" onClick={() => config.refetch()}>
                重试
              </Button>
            </span>
          </Alert>
        ) : (
          <OrderedRows
            items={configItems}
            label="榜单配置"
            onReorder={(next) => reorder.mutate(next.map((item) => item.id))}
            empty={<p className="muted">还没有榜单配置，初始化迁移会种入内置榜单。</p>}
          />
        )}
      </section>

      <section>
        <div className="toolbar" style={{ alignItems: "flex-end" }}>
          <div style={{ width: "12rem" }}>
            <Select label="榜单" value={board} onValueChange={setBoard} options={BOARD_OPTIONS} />
          </div>
          <div style={{ width: "9rem" }}>
            <Select label="周期" value={period} onValueChange={setPeriod} options={PERIOD_OPTIONS} />
          </div>
          <span className="toolbar-spacer">
            <Badge tone="neutral">Top 20</Badge>
          </span>
        </div>

        <DataTable
          rows={topRows}
          columns={topColumns}
          rowKey={(row) => `${row.rank}-${row.member_id}-${row.title}`}
          caption="榜单预览"
          loading={top.isLoading}
          emptyTitle="这个榜单暂时没有数据"
          emptyDescription="榜单会在下一次重算后填充；也可以手动重建。"
          error={
            top.isError ? (
              <div style={{ padding: "var(--space-4)" }}>
                <Alert tone="danger" title="无法读取榜单预览">
                  <span className="row">
                    <span>{apiErrorMessage(top.error)}</span>
                    <Button variant="secondary" size="sm" onClick={() => top.refetch()}>
                      重试
                    </Button>
                  </span>
                </Alert>
              </div>
            ) : undefined
          }
        />
      </section>
    </>
  );
}
