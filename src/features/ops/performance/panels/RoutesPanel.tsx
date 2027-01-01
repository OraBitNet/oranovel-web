"use client";

import { useQuery } from "@tanstack/react-query";

import { Badge } from "@/components/uiora/badge/badge";
import { DataTable } from "@/components/admin/DataTable";
import { MetricCard } from "@/components/uiora/metric-card/metric-card";
import type { DataColumn } from "@/components/admin/DataTable";
import { opsApi } from "@/lib/api";
import type { RouteSnapshot } from "@/lib/api/types";
import { BarChart } from "@/components/uiora/bar-chart/bar-chart";

import { PanelState } from "../PanelState";
import { METHOD_COLOR, formatNumber } from "../shared";

const TOP_ROUTES = 8;

export function RoutesPanel() {
  const query = useQuery({
    queryKey: ["ops-perf-http"],
    queryFn: () => opsApi.httpStats({ limit: 50 }),
    refetchInterval: 30_000,
  });

  const routes = query.data?.data.routes ?? [];
  const byLatency = [...routes].sort((a, b) => b.p95_ms - a.p95_ms).slice(0, TOP_ROUTES);
  const total = routes.reduce((sum, r) => sum + r.total, 0);
  const errors = routes.reduce((sum, r) => sum + r.status_5xx, 0);

  const chartData = byLatency.map((r) => ({
    key: `${r.method} ${r.route}`,
    label: `${r.method} ${r.route}`,
    axisLabel: r.route.length > 12 ? `${r.route.slice(0, 11)}…` : r.route,
    value: Math.round(r.p95_ms),
  }));

  const columns: DataColumn<RouteSnapshot>[] = [
    {
      key: "method",
      label: "方法",
      width: 88,
      render: (_v, row) => (
        <Badge color={METHOD_COLOR[row.method] ?? "sky"} size="sm">
          {row.method}
        </Badge>
      ),
    },
    { key: "route", label: "路由", render: (_v, row) => <span className="mono">{row.route}</span> },
    {
      key: "total",
      label: "请求",
      numeric: true,
      render: (_v, row) => <span className="num">{formatNumber(row.total)}</span>,
    },
    {
      key: "p50_ms",
      label: "P50",
      numeric: true,
      render: (_v, row) => <span className="num">{row.p50_ms.toFixed(1)}</span>,
    },
    {
      key: "p95_ms",
      label: "P95",
      numeric: true,
      render: (_v, row) => <span className="num">{row.p95_ms.toFixed(1)}</span>,
    },
    {
      key: "p99_ms",
      label: "P99",
      numeric: true,
      render: (_v, row) => <span className="num">{row.p99_ms.toFixed(1)}</span>,
    },
    {
      key: "status_5xx",
      label: "5xx",
      numeric: true,
      render: (_v, row) =>
        row.status_5xx > 0 ? (
          <Badge tone="danger" size="sm">
            {formatNumber(row.status_5xx)}
          </Badge>
        ) : (
          <span className="num muted">0</span>
        ),
    },
  ];

  return (
    <PanelState
      loading={query.isLoading}
      error={query.error}
      onRetry={() => query.refetch()}
    >
      <div className="ops-panel">
        <div className="stat-row">
          <MetricCard label="路由数" value={routes.length} context="本进程记录到的路由模板" />
          <MetricCard label="请求总数" value={total} context="所有路由累计" />
          <MetricCard label="5xx" value={errors} context="服务端错误累计" />
        </div>

        {chartData.length ? (
          <div className="ops-chart-card">
            <h3>延迟最高的路由</h3>
            <p>按 P95 排序的前 {chartData.length} 条。</p>
            <BarChart
              data={chartData}
              label="路由 P95 延迟"
              period="当前统计窗口"
              unit="ms"
              averageLabel="平均 P95"
              valueLabel="P95"
              categoryLabel="路由"
              height={200}
            />
          </div>
        ) : null}

        <DataTable
          rows={routes as unknown as Record<string, unknown>[]}
          columns={columns as unknown as DataColumn<Record<string, unknown>>[]}
          rowKey={(row) => `${(row as unknown as RouteSnapshot).method}-${(row as unknown as RouteSnapshot).route}`}
          caption="路由指标"
          emptyTitle="还没有请求记录"
          emptyDescription="有请求经过后，这里会按路由显示延迟与状态分布。"
        />
      </div>
    </PanelState>
  );
}
