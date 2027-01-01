"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useAdminNavigate } from "@/lib/admin/nav";

import { metaApi, paymentApi } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import { MetricCard } from "@/components/uiora/metric-card/metric-card";
import { BarChart, type BarChartDatum } from "@/components/uiora/bar-chart/bar-chart";
import { SegmentedControl } from "@/components/uiora/segmented-control/segmented-control";
import { DateRangePicker, type DateRange, type DateRangePreset } from "@/components/uiora/date-range-picker/date-range-picker";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { Badge } from "@/components/uiora/badge/badge";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import type { DataColumn } from "@/components/admin/DataTable";
import type { DashboardRangeQuery, OrderRow } from "@/lib/api/types";

function formatMoney(minor: number | undefined): string {
  if (minor === undefined || minor === null) return "—";
  return `¥${(minor / 100).toFixed(2)}`;
}

/** /admin/orders 用 order_number 作订单号字段；容错兼容旧字段 number。 */
function orderNumber(row: OrderRow): string {
  const value = row.order_number ?? row.number;
  return value === undefined || value === null ? "" : String(value);
}

/** 接口为金额提供 amount_minor（分）与 amount（字符串），优先用分。 */
function amountOf(row: OrderRow): string {
  if (typeof row.amount_minor === "number") return formatMoney(row.amount_minor);
  const text = row.amount_text ?? row.amount;
  return typeof text === "string" && text ? `¥${text}` : "—";
}

function timeOf(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("zh-CN", { hour12: false });
}

function count(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

const yuanAxis = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 });

function yuanOf(value: number): string {
  return `¥${yuanAxis.format(Math.round(value))}`;
}

function countOf(value: number): string {
  return Math.round(value).toLocaleString("zh-CN");
}

/** 本地日期转 YYYY-MM-DD，供 from/to 查询参数使用。 */
function keyOfDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

const addDaysOf = (date: Date, amount: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);
const monthStartOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);

/** 日期面板的中文快捷区间；与页头的快捷选项互为补充。 */
const pickerPresets: DateRangePreset[] = [
  { label: "今天", range: (today) => ({ start: today, end: today }) },
  { label: "昨天", range: (today) => { const day = addDaysOf(today, -1); return { start: day, end: day }; } },
  { label: "近7天", range: (today) => ({ start: addDaysOf(today, -6), end: today }) },
  { label: "近14天", range: (today) => ({ start: addDaysOf(today, -13), end: today }) },
  { label: "近30天", range: (today) => ({ start: addDaysOf(today, -29), end: today }) },
  { label: "本月", range: (today) => ({ start: monthStartOf(today), end: today }) },
  { label: "上月", range: (today) => { const end = addDaysOf(monthStartOf(today), -1); return { start: monthStartOf(end), end }; } },
];

/** 趋势日期（YYYY-MM-DD）转成短坐标与完整标签；解析失败时原样返回。 */
function dayAxis(date: string): string {
  return date.length >= 10 ? date.slice(5).replace("-", "/") : date;
}

function dayLabel(date: string): string {
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString("zh-CN", { month: "long", day: "numeric" });
}

/** 小时桶（YYYY-MM-DDTHH:mm）转成短坐标与完整标签；按字面解析，不经时区换算。 */
function hourAxis(key: string): string {
  const time = key.split("T")[1];
  return time ? `${time.slice(0, 2)}时` : key;
}

function hourLabel(key: string): string {
  const day = key.split("T")[0];
  return `${dayLabel(day)} ${hourAxis(key)}`;
}

const KPI_SKELETON_COUNT = 4;
const kpiSkeletons = Array.from({ length: KPI_SKELETON_COUNT }, (_, i) => i);

export default function DashboardPage() {
  const navigate = useAdminNavigate();
  const { has } = useAuth();
  const [range, setRange] = useState<DateRange | null>(null);
  const [trendMetric, setTrendMetric] = useState("gmv");

  // 仪表盘自身的权限点只覆盖页面准入；用户规模、订单与 GMV 各自还有
  // 独立的权限点。没有 orders.view 时后端不会把这些数字算出来，
  // 前端也就不渲染对应卡片，避免出现一排永远为 0 的指标。
  const canUsers = has("users.view");
  const canOrders = has("orders.view");

  const rangeQuery = useMemo<DashboardRangeQuery>(() => {
    if (!range) return { days: 7 };
    const from = keyOfDay(range.start);
    const to = keyOfDay(range.end);
    // 只选今天当天时走 days=1，按小时分桶。
    if (from === to && from === keyOfDay(new Date())) return { days: 1 };
    return { from, to };
  }, [range]);

  const stats = useQuery({ queryKey: ["dashboard", rangeQuery], queryFn: () => metaApi.dashboard(rangeQuery) });
  const orders = useQuery({
    queryKey: ["dashboard-orders"],
    queryFn: () => paymentApi.listOrders({ page: 1, page_size: 8 }),
    enabled: canOrders,
  });

  const ready = stats.isSuccess;
  const d = stats.data?.data;
  const trend = d?.trend ?? [];
  const todos = d?.todos ?? [];
  const hourly = d?.granularity === "hour";

  const gmvRange = count(d?.gmv_range_minor) / 100;
  const ordersPaid = count(d?.orders_paid);
  const averageOrder = ordersPaid > 0 ? gmvRange / ordersPaid : 0;
  const trendTotal = trendMetric === "gmv" ? gmvRange : ordersPaid;
  const todosTotal = todos.reduce((sum, item) => sum + count(item.count), 0);

  const chartData: BarChartDatum[] = trend.map((day) => ({
    key: day.date,
    label: hourly ? hourLabel(day.date) : dayLabel(day.date),
    axisLabel: hourly ? hourAxis(day.date) : dayAxis(day.date),
    value: trendMetric === "gmv" ? count(day.gmv_minor) / 100 : count(day.orders),
  }));
  const periodLabel = hourly
    ? "今天，按小时"
    : trend.length > 0
      ? `${dayLabel(trend[0].date)}至${dayLabel(trend[trend.length - 1].date)}`
      : "所选区间";

  const onRangeChange = (next: DateRange) => {
    setRange(next);
  };

  const columns: DataColumn<OrderRow>[] = [
    {
      key: "order_number",
      label: "订单号",
      render: (_value, row) => <span className="mono">{orderNumber(row)}</span>,
    },
    { key: "status", label: "状态", render: (v) => <Badge tone="neutral">{String(v)}</Badge> },
    {
      key: "amount_minor",
      label: "金额",
      numeric: true,
      render: (_value, row) => amountOf(row),
    },
    { key: "created_at", label: "时间", render: (v) => timeOf(v) },
  ];

  return (
    <div className="dash-page">
      <PageHeader
        title="仪表盘"
        description="选择时间段查看经营趋势，处理待办"
        actions={
          <>
            <DateRangePicker
              label="统计区间"
              placeholder="选日期"
              value={range}
              onChange={onRangeChange}
              weekStartsOn={1}
              locale="zh-CN"
              months={1}
              presets={pickerPresets}
            />
            <Button variant="secondary" size="sm" onClick={() => stats.refetch()}>
              刷新
            </Button>
          </>
        }
      />

      {stats.isError && (
        <Alert tone="danger" title="无法读取仪表盘">
          <span className="row">
            <span>后端暂时没有返回统计数据。</span>
            <Button variant="secondary" size="sm" onClick={() => stats.refetch()}>
              重试
            </Button>
          </span>
        </Alert>
      )}

      {canUsers || canOrders ? (
        <section aria-label="区间指标">
          <div className="dash-kpis" aria-busy={!ready}>
            {ready ? (
              <>
                {canUsers ? (
                  <MetricCard label="新增用户" value={count(d?.users_new)} context="所选区间内注册" />
                ) : null}
                {canOrders ? (
                  <>
                    <MetricCard label="成交订单" value={ordersPaid} context="已支付，按支付时间统计" />
                    <MetricCard label="GMV" value={gmvRange} suffix="元" context="区间内已支付订单金额合计" />
                    <MetricCard label="客单价" value={averageOrder} suffix="元" context="GMV 除以成交订单" />
                  </>
                ) : null}
              </>
            ) : (
              kpiSkeletons
                .slice(0, (canUsers ? 1 : 0) + (canOrders ? 3 : 0))
                .map((i) => <Skeleton key={i} lines={2} className="dash-kpi-skeleton" />)
            )}
          </div>
        </section>
      ) : null}

      {canOrders ? (
      <section aria-labelledby="dash-trend" aria-busy={!ready}>
        <div className="dash-section-head">
          <h2 className="dash-section" id="dash-trend">
            趋势
          </h2>
          <div className="dash-tools">
            {ready && (
              <span className="dash-count">
                合计 {trendMetric === "gmv" ? yuanOf(trendTotal) : countOf(trendTotal)}
              </span>
            )}
            <SegmentedControl
              label="趋势指标"
              options={[
                { value: "gmv", label: "GMV" },
                { value: "orders", label: "订单数" },
              ]}
              value={trendMetric}
              onValueChange={setTrendMetric}
            />
          </div>
        </div>
        <div className="dash-card">
          {!ready ? (
            <Skeleton lines={6} label="正在载入趋势" />
          ) : chartData.length === 0 ? (
            <EmptyState title="暂无趋势数据" description="订单支付后，所选区间的趋势会出现在这里。" />
          ) : (
            <BarChart
              data={chartData}
              label={trendMetric === "gmv" ? "GMV" : "订单数"}
              period={periodLabel}
              unit={trendMetric === "gmv" ? "元" : ""}
              averageLabel={trendMetric === "gmv" ? "区间平均" : "平均"}
              valueLabel="当时"
              categoryLabel={hourly ? "小时" : "日期"}
              height={240}
              formatValue={trendMetric === "gmv" ? yuanOf : countOf}
            />
          )}
        </div>
      </section>
      ) : null}

      <section aria-labelledby="dash-todos">
        <div className="dash-section-head">
          <h2 className="dash-section" id="dash-todos">
            待办事项
          </h2>
          {ready && <span className="dash-count">{todosTotal} 项待处理</span>}
        </div>
        <div className="data-card">
          {!ready ? (
            <div className="dash-card-pad">
              <Skeleton lines={3} label="正在载入待办" />
            </div>
          ) : todos.length === 0 ? (
            <div className="dash-card-pad">
              <EmptyState title="暂无待办" description="需要管理员跟进的事项会出现在这里。" />
            </div>
          ) : (
            <ul className="dash-todos">
              {todos.map((item) => (
                <li key={item.key} className="dash-todo">
                  <span className="dash-todo-label">{item.label}</span>
                  <Badge tone={count(item.count) > 0 ? "warning" : "neutral"}>{count(item.count)}</Badge>
                  {item.has_entry ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        navigate(
                          item.query
                            ? `${item.route}?${new URLSearchParams(item.query as Record<string, string>)}`
                            : item.route,
                        )
                      }
                    >
                      去处理
                    </Button>
                  ) : (
                    <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
                      暂无处理入口
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {canOrders ? (
      <section aria-labelledby="dash-orders">
        <div className="dash-section-head">
          <h2 className="dash-section" id="dash-orders">
            最近订单
          </h2>
          <Link href="/admin/payment/orders" className="muted dash-link">
            查看全部
          </Link>
        </div>
        <DataTable
          rows={(orders.data?.data?.items ?? []) as unknown as OrderRow[]}
          columns={columns}
          rowKey={(row) => orderNumber(row)}
          caption="最近订单"
          loading={orders.isLoading}
          emptyTitle="还没有订单"
          emptyDescription="第一笔订单支付成功后会出现在这里。"
          total={orders.data?.data?.total}
        />
      </section>
      ) : null}
    </div>
  );
}
