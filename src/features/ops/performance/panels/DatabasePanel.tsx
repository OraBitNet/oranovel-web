"use client";

import { useQuery } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { DataTable } from "@/components/admin/DataTable";
import { MetricCard } from "@/components/uiora/metric-card/metric-card";
import { Treemap } from "@/components/uiora/treemap/treemap";
import { UsageMeter } from "@/components/uiora/usage-meter/usage-meter";
import type { DataColumn } from "@/components/admin/DataTable";
import type { TreemapNode } from "@/components/uiora/treemap/treemap";
import { opsApi } from "@/lib/api";
import type { DBQueryStat } from "@/lib/api/types";

import { PanelState } from "../PanelState";
import { formatNumber } from "../shared";

export function DatabasePanel() {
  const query = useQuery({
    queryKey: ["ops-perf-database"],
    queryFn: () => opsApi.databaseStats(),
    refetchInterval: 30_000,
  });

  const data = query.data?.data;
  const conn = data?.connections;
  const queries = data?.queries;

  const treemap: TreemapNode | null =
    queries && queries.tables.length
      ? {
          id: "root",
          label: "数据库表",
          children: queries.tables.map((t) => ({ id: t.table, label: t.table, value: t.count })),
        }
      : null;

  const columns: DataColumn<DBQueryStat>[] = [
    { key: "table", label: "数据表", render: (_v, row) => <span className="mono">{row.table}</span> },
    {
      key: "count",
      label: "查询次数",
      numeric: true,
      render: (_v, row) => <span className="num">{formatNumber(row.count)}</span>,
    },
    {
      key: "error_count",
      label: "错误",
      numeric: true,
      render: (_v, row) =>
        row.error_count > 0 ? (
          <span className="num" style={{ color: "var(--danger)" }}>
            {formatNumber(row.error_count)}
          </span>
        ) : (
          <span className="num muted">0</span>
        ),
    },
    {
      key: "avg_ms",
      label: "平均耗时",
      numeric: true,
      render: (_v, row) => <span className="num">{row.avg_ms.toFixed(1)}</span>,
    },
    {
      key: "max_ms",
      label: "最慢",
      numeric: true,
      render: (_v, row) => <span className="num">{row.max_ms.toFixed(1)}</span>,
    },
  ];

  return (
    <PanelState loading={query.isLoading} error={query.error} onRetry={() => query.refetch()}>
      <div className="ops-panel">
        {conn && !conn.available ? (
          <Alert tone="warning" title="数据库连接不可用">
            {conn.reason ?? "未连接数据库。"}
          </Alert>
        ) : null}

        <div className="stat-row">
          <MetricCard label="查询总数" value={Number(queries?.total ?? 0)} context="进程启动以来累计" />
          <MetricCard label="查询错误" value={Number(queries?.errors ?? 0)} context="执行失败的查询" />
          <MetricCard
            label="慢查询"
            value={Number(queries?.slow ?? 0)}
            context={`超过 ${Number(queries?.slow_threshold_ms ?? 0)} ms`}
          />
          <MetricCard label="连接占用" value={Number(conn?.in_use ?? 0)} context={`上限 ${formatNumber(conn?.max_open)}`} />
        </div>

        {conn?.available ? (
          <div className="ops-chart-card">
            <h3>连接池</h3>
            <p>正在使用与空闲连接的占用情况。</p>
            <UsageMeter
              label="连接池占用"
              segments={[
                { id: "in_use", label: "使用中", value: Number(conn.in_use) },
                { id: "idle", label: "空闲", value: Number(conn.idle) },
              ]}
              limit={Math.max(1, Number(conn.max_open))}
              unit="个"
              decimals={0}
              warnAt={0.9}
            />
          </div>
        ) : null}

        {treemap ? (
          <div className="ops-chart-card">
            <h3>按表的查询量</h3>
            <p>面积代表查询次数，点击可放大单表。</p>
            <Treemap data={treemap} label="按表的查询量" formatValue={formatNumber} height={300} />
          </div>
        ) : null}

        <DataTable
          rows={(queries?.tables ?? []) as unknown as Record<string, unknown>[]}
          columns={columns as unknown as DataColumn<Record<string, unknown>>[]}
          rowKey={(row) => (row as unknown as DBQueryStat).table}
          caption="数据表查询统计"
          emptyTitle="还没有查询记录"
          emptyDescription="业务查询经过统计钩子后，这里会按表显示次数与耗时。"
        />
      </div>
    </PanelState>
  );
}
