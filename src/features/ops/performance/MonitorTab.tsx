"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { ActionButton } from "@/components/uiora/action-button/action-button";
import { Alert } from "@/components/uiora/alert/alert";
import { BrushChart } from "@/components/uiora/brush-chart/brush-chart";
import { Button } from "@/components/uiora/button/button";
import { LineChart } from "@/components/uiora/line-chart/line-chart";
import { MetricCard } from "@/components/uiora/metric-card/metric-card";
import { SegmentedControl } from "@/components/uiora/segmented-control/segmented-control";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { Switch } from "@/components/uiora/switch/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/uiora/tabs/tabs";
import { UsageMeter } from "@/components/uiora/usage-meter/usage-meter";
import type { LineChartDatum, LineChartSeries } from "@/components/uiora/line-chart/line-chart";
import { useAuth } from "@/lib/auth/AuthProvider";
import { opsApi } from "@/lib/api";

import { DatabasePanel } from "./panels/DatabasePanel";
import { QueuesPanel } from "./panels/QueuesPanel";
import { RedisPanel } from "./panels/RedisPanel";
import { RoutesPanel } from "./panels/RoutesPanel";
import { errorMessage } from "./PanelState";
import {
  METRIC_GROUPS,
  RANGE_MINUTES,
  RANGE_OPTIONS,
  formatClock,
  formatNumber,
  formatUptime,
} from "./shared";
import type { MetricGroup } from "./shared";

const DETAIL_TABS: { value: string; label: string; permission?: string }[] = [
  { value: "routes", label: "路由" },
  { value: "database", label: "数据库" },
  { value: "redis", label: "Redis" },
  // 队列与后台任务共用 ops.tasks.read：没有它时端点会 403，
  // 与其让用户点进去看一条错误，不如不显示这个 Tab。
  { value: "queues", label: "队列", permission: "ops.tasks.read" },
];

/** Which value keys each metric group plots, and how each is labelled. */
const GROUP_SERIES: Record<
  MetricGroup,
  { key: string; label: string; color: string; area?: boolean; dashed?: boolean }[]
> = {
  throughput: [
    { key: "qps", label: "请求/秒", color: "var(--accent)", area: true },
  ],
  latency: [
    { key: "p95", label: "P95 延迟（ms）", color: "var(--accent)", area: true },
  ],
  resources: [
    { key: "cpu", label: "CPU（%）", color: "var(--accent)", area: true },
    { key: "mem", label: "内存（%）", color: "color-mix(in oklab, var(--foreground) 46%, var(--surface))" },
    { key: "goroutines", label: "协程数", color: "color-mix(in oklab, var(--foreground) 26%, var(--surface))", dashed: true },
  ],
  queue: [
    { key: "queue", label: "队列积压", color: "var(--accent)", area: true },
    { key: "db", label: "数据库占用", color: "color-mix(in oklab, var(--foreground) 40%, var(--surface))" },
  ],
};

export function MonitorTab({
  onRegisterRefresh,
}: {
  /** The page header runs maintenance actions; it asks this tab to refetch after one. */
  onRegisterRefresh?: (refresh: () => void) => void;
}) {
  const [range, setRange] = useState("15m");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [group, setGroup] = useState<MetricGroup>("throughput");
  const [detailTab, setDetailTab] = useState("routes");

  const { has } = useAuth();
  const detailTabs = DETAIL_TABS.filter((t) => !t.permission || has(t.permission));
  // Tab 可能因权限被隐藏；受控 value 必须落在现存条目上，否则 Radix 会停在一个空面板。
  const activeDetail = detailTabs.some((t) => t.value === detailTab) ? detailTab : detailTabs[0].value;

  const interval = autoRefresh ? 15_000 : false;

  const overview = useQuery({
    queryKey: ["ops-performance-overview"],
    queryFn: () => opsApi.performanceOverview(),
    refetchInterval: interval,
  });

  const history = useQuery({
    queryKey: ["ops-performance-history", range],
    queryFn: () => opsApi.performanceHistory({ range }),
    refetchInterval: interval,
  });

  // The whole retained window feeds the brush chart, independent of the range switch.
  const fullHistory = useQuery({
    queryKey: ["ops-performance-history", "24h"],
    queryFn: () => opsApi.performanceHistory({ range: "24h" }),
    refetchInterval: autoRefresh ? 60_000 : false,
  });

  const data = overview.data?.data;
  // 用 useMemo 固定引用：`?? []` 每次渲染都会产生新数组，
  // 作为下游 useMemo 的依赖会导致它们每次都重算。
  const points = useMemo(() => history.data?.data.points ?? [], [history.data]);
  const allPoints = useMemo(() => fullHistory.data?.data.points ?? [], [fullHistory.data]);

  const http = data?.http;
  const runtime = data?.runtime;
  const host = data?.host;
  const thresholds = data?.thresholds;

  const errorRate = http && http.total > 0 ? (http.errors / http.total) * 100 : 0;

  const chartData = useMemo<LineChartDatum[]>(
    () =>
      points.map((p) => ({
        key: String(p.ts),
        label: formatClock(p.ts),
        axisLabel: formatClock(p.ts),
        values: {
          qps: Number(p.qps ?? 0),
          p95: Number(p.p95_ms ?? 0),
          cpu: Number(p.cpu ?? 0),
          mem: Number(p.mem_pct ?? 0),
          goroutines: Number(p.goroutines ?? 0),
          queue: Number(p.queue_pending ?? 0),
          db: Number(p.db_inuse ?? 0),
        },
      })),
    [points],
  );

  const series = useMemo<LineChartSeries[]>(() => GROUP_SERIES[group], [group]);

  const brushData = useMemo(
    () => allPoints.filter((p) => p.qps > 0 || p.p95_ms > 0).map((p) => ({ date: p.ts * 1000, value: Number(p.qps ?? 0) })),
    [allPoints],
  );

  const brushRange = useMemo<[number, number] | undefined>(() => {
    if (allPoints.length < 2) return undefined;
    const last = allPoints[allPoints.length - 1]!.ts * 1000;
    const minutes = RANGE_MINUTES[range] ?? 15;
    return [last - minutes * 60_000, last];
  }, [allPoints, range]);

  const samplingOff = data && !data.sampling_enabled;

  // The header's maintenance actions refresh this tab without owning its state.
  useEffect(() => {
    onRegisterRefresh?.(() => {
      void Promise.all([overview.refetch(), history.refetch(), fullHistory.refetch()]);
    });
  }, [onRegisterRefresh, overview, history, fullHistory]);

  return (
    <>
      <div className="toolbar">
        <SegmentedControl options={RANGE_OPTIONS} value={range} onValueChange={setRange} label="时间窗口" />
        <span className="row" style={{ gap: "var(--space-2)" }}>
          <Switch checked={autoRefresh} onCheckedChange={setAutoRefresh} aria-label="自动刷新" />
          <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
            每 15 秒自动刷新
          </span>
        </span>
        <span className="toolbar-spacer" />
        <ActionButton
          label="刷新"
          pendingLabel="刷新中"
          successLabel="已刷新"
          onAction={async () => {
            await Promise.all([overview.refetch(), history.refetch(), fullHistory.refetch()]);
          }}
        />
      </div>

      {overview.isError ? (
        <Alert tone="danger" title="无法读取性能指标">
          <span className="row">
            <span>{errorMessage(overview.error)}</span>
            <Button variant="secondary" size="sm" onClick={() => overview.refetch()}>
              重试
            </Button>
          </span>
        </Alert>
      ) : overview.isLoading || !data ? (
        <div className="stack">
          <Skeleton lines={2} label="正在载入指标" />
          <Skeleton lines={6} label="正在载入曲线" />
        </div>
      ) : (
        <div className="stack" style={{ gap: "var(--space-8)" }}>
          {samplingOff ? (
            <Alert tone="warning" title="趋势历史已暂停">
              后台「设置」里的「记录趋势历史」已关闭，历史曲线不会再增长。实时指标不受影响。
            </Alert>
          ) : null}

          <div className="stat-row">
            <MetricCard label="请求 / 秒" value={Math.round(http?.qps ?? 0)} context="全站平均吞吐" />
            <MetricCard label="P95 延迟" value={Math.round(http?.p95_ms ?? 0)} suffix="ms" context="95% 的请求快于此值" />
            <MetricCard
              label="错误率"
              value={Number(errorRate.toFixed(2))}
              suffix="%"
              context={`${formatNumber(http?.errors)} / ${formatNumber(http?.total)} 个请求`}
            />
            <MetricCard label="协程数" value={runtime?.goroutines ?? 0} context={`运行 ${formatUptime(runtime?.uptime_sec ?? 0)}`} />
            <MetricCard label="堆内存" value={Number((runtime?.heap_alloc_mb ?? 0).toFixed(1))} suffix="MB" context={`下次 GC ${Number((runtime?.next_gc_mb ?? 0).toFixed(0))} MB`} />
            <MetricCard label="GC 次数" value={runtime?.num_gc ?? 0} context="进程启动以来" />
          </div>

          {host && !host.available ? (
            <Alert tone="info" title="主机资源不可用">
              {host.reason ?? "当前平台无法读取主机资源（仅 Linux 支持 /proc 与 cgroup）。"}
            </Alert>
          ) : host ? (
            <div className="ops-panel-grid">
              <div className="ops-chart-card">
                <UsageMeter
                  label="CPU 使用率"
                  segments={[{ id: "cpu", label: "已用", value: Number(host.cpu_percent.toFixed(1)) }]}
                  limit={100}
                  unit="%"
                  warnAt={(thresholds?.cpu ?? 90) / 100}
                />
              </div>
              <div className="ops-chart-card">
                <UsageMeter
                  label="内存使用率"
                  segments={[{ id: "mem", label: "已用", value: Number(host.mem_used_pct.toFixed(1)) }]}
                  limit={100}
                  unit="%"
                  warnAt={(thresholds?.mem ?? 90) / 100}
                />
              </div>
              <div className="ops-chart-card">
                <UsageMeter
                  label="磁盘使用率"
                  segments={[{ id: "disk", label: "已用", value: Number(host.disk_used_pct.toFixed(1)) }]}
                  limit={100}
                  unit="%"
                  warnAt={(thresholds?.disk ?? 95) / 100}
                />
              </div>
            </div>
          ) : null}

          <section>
            <div className="ops-section-head">
              <h2 className="ops-section-title">历史曲线</h2>
              <SegmentedControl options={METRIC_GROUPS} value={group} onValueChange={(v) => setGroup(v as MetricGroup)} label="指标组" />
            </div>
            <div className="ops-chart-card">
              <LineChart
                data={chartData}
                series={series}
                label="运行时指标"
                height={280}
                loading={history.isLoading}
                emptyLabel="这个时间窗口还没有采样点"
                categoryLabel="时间"
                legend
                formatValue={(value) => (Number.isInteger(value) ? String(value) : value.toFixed(1))}
              />
            </div>
          </section>

          <section>
            <div className="ops-section-head">
              <h2 className="ops-section-title">全天吞吐</h2>
            </div>
            <div className="ops-chart-card">
              <BrushChart
                data={brushData}
                label="请求速率"
                unit="req/s"
                range={brushRange}
                minSpan={5 * 60_000}
                height={180}
                overviewHeight={48}
                formatDate={(date) => date.toLocaleString("zh-CN", { hour12: false })}
                emptyLabel="还没有足够的历史采样点"
              />
            </div>
          </section>

          <section>
            <h2 className="ops-section-title">明细</h2>
            <Tabs value={activeDetail} onValueChange={setDetailTab}>
              <TabsList aria-label="性能明细">
                {detailTabs.map((t) => (
                  <TabsTrigger key={t.value} value={t.value}>
                    {t.label}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value="routes">
                <RoutesPanel />
              </TabsContent>
              <TabsContent value="database">
                <DatabasePanel />
              </TabsContent>
              <TabsContent value="redis">
                <RedisPanel />
              </TabsContent>
              <TabsContent value="queues">
                <QueuesPanel />
              </TabsContent>
            </Tabs>
          </section>
        </div>
      )}
    </>
  );
}
