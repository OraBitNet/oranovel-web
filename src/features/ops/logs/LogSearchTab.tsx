"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SearchX } from "lucide-react";

import { DataTable } from "@/components/admin/DataTable";
import { ActionButton } from "@/components/arc/action-button/action-button";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { DateRangePicker } from "@/components/arc/date-range-picker/date-range-picker";
import type { DateRange, DateRangePreset } from "@/components/arc/date-range-picker/date-range-picker";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Input } from "@/components/arc/input/input";
import { MetricCard } from "@/components/arc/metric-card/metric-card";
import { Select } from "@/components/arc/select/select";
import { SlotText } from "@/components/arc/slot-text/slot-text";
import { opsApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { OpsLogItem } from "@/lib/api/types";
import type { DataColumn } from "@/components/admin/DataTable";

import {
  CATEGORY_COLOR,
  CATEGORY_LABEL,
  CATEGORY_OPTIONS,
  LEVEL_META,
  LEVEL_OPTIONS,
  daysAgo,
  formatLogTime,
  startOfDay,
  toFilterTime,
} from "./types";
import { LogDetailDrawer } from "./LogDetailDrawer";

const PAGE_SIZE = 20;

const PRESETS: DateRangePreset[] = [
  { label: "今天", range: (today) => ({ start: startOfDay(today), end: startOfDay(today) }) },
  { label: "近 7 天", range: (today) => ({ start: daysAgo(6), end: startOfDay(today) }) },
  { label: "近 30 天", range: (today) => ({ start: daysAgo(29), end: startOfDay(today) }) },
];

function sumValues(map: Record<string, number> | undefined): number {
  if (!map) return 0;
  return Object.values(map).reduce((total, value) => total + Number(value ?? 0), 0);
}

export function LogSearchTab() {
  const [category, setCategory] = useState("");
  const [level, setLevel] = useState("");
  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [range, setRange] = useState<DateRange | null>(null);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<OpsLogItem | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const filterParams = useMemo(
    () => ({
      category,
      severity: level,
      keyword,
      from: range ? toFilterTime(range.start, "00:00") : "",
      to: range ? toFilterTime(range.end, "23:59") : "",
    }),
    [category, level, keyword, range],
  );

  const logs = useQuery({
    queryKey: ["ops-logs", filterParams, page],
    queryFn: () => opsApi.listLogs({ ...filterParams, page, page_size: PAGE_SIZE }),
  });

  const statsToday = useQuery({
    queryKey: ["ops-log-statistics", "today"],
    queryFn: () => opsApi.logStatistics({ hours: 24 }),
  });

  const statsAll = useQuery({
    queryKey: ["ops-log-statistics", "all"],
    queryFn: () => opsApi.logStatistics({ hours: 720 }),
  });

  const rows = logs.data?.data.items ?? [];
  const total = logs.data?.data.total ?? 0;

  const todayCounts = statsToday.data?.data.stats;
  const allCounts = statsAll.data?.data.stats;

  const todayTotal = todayCounts ? sumValues(todayCounts.audit) : 0;
  const allTotal = allCounts ? sumValues(allCounts.audit) : 0;
  const errorCount = todayCounts
    ? Number(todayCounts.severity?.error ?? 0) + Number(todayCounts.system?.error ?? 0)
    : 0;

  const filtered = Boolean(category || level || keyword || range);

  function resetFilters() {
    setCategory("");
    setLevel("");
    setKeyword("");
    setKeywordInput("");
    setRange(null);
    setPage(1);
  }

  async function exportLogs() {
    setExportError(null);
    try {
      const blob = await opsApi.exportLogs(filterParams);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `jio-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setExportError(apiErrorMessage(error));
      throw error;
    }
  }

  const columns: DataColumn<OpsLogItem>[] = [
    {
      key: "time",
      label: "时间",
      width: 176,
      render: (_value, row) => <span className="num muted">{formatLogTime(row.time)}</span>,
    },
    {
      key: "severity",
      label: "级别",
      width: 96,
      render: (_value, row) => {
        const meta = LEVEL_META[row.severity];
        return (
          <Badge tone={meta?.tone ?? "neutral"} dot>
            {meta?.label ?? row.severity}
          </Badge>
        );
      },
    },
    {
      key: "category",
      label: "分类",
      width: 96,
      render: (_value, row) => (
        <Badge color={CATEGORY_COLOR[row.category]} size="sm">
          {CATEGORY_LABEL[row.category] ?? row.category}
        </Badge>
      ),
    },
    {
      key: "summary",
      label: "消息",
      render: (_value, row) => (
        <button
          type="button"
          className="log-message"
          title={row.summary || row.action}
          onClick={() => setSelected(row)}
        >
          <span className="log-message-text">{row.summary || row.action || "无摘要"}</span>
        </button>
      ),
    },
    {
      key: "action",
      label: "动作",
      width: 200,
      render: (_value, row) => <span className="mono muted">{row.action || "无动作"}</span>,
    },
  ];

  return (
    <>
      <div className="stat-row">
        <MetricCard label="累计记录" value={allTotal} context="最近 30 天" />
        <MetricCard label="今日" value={todayTotal} context="最近 24 小时新增" />
        <MetricCard label="错误" value={errorCount} context="最近 24 小时 error 级别" />
      </div>

      {exportError ? (
        <div style={{ marginBottom: "var(--space-4)" }}>
          <Alert tone="danger" title="导出失败" onDismiss={() => setExportError(null)}>
            {exportError}
          </Alert>
        </div>
      ) : null}

      <div className="toolbar">
        <DateRangePicker
          label="时间范围"
          placeholder="时间范围"
          value={range}
          onChange={(next) => {
            setRange(next);
            setPage(1);
          }}
          presets={PRESETS}
          maxDate={new Date()}
          weekStartsOn={1}
          locale="zh-CN"
        />
        <div style={{ width: "9rem" }}>
          <Select
            hideLabel
            label="分类"
            value={category}
            onValueChange={(value) => {
              setCategory(value);
              setPage(1);
            }}
            options={CATEGORY_OPTIONS}
          />
        </div>
        <div style={{ width: "8rem" }}>
          <Select
            hideLabel
            label="级别"
            value={level}
            onValueChange={(value) => {
              setLevel(value);
              setPage(1);
            }}
            options={LEVEL_OPTIONS}
          />
        </div>
        <div style={{ width: "16rem" }}>
          <Input
            hideLabel
            label="搜索"
            placeholder="关键词、请求号或业务号，回车搜索"
            value={keywordInput}
            onChange={(event) => setKeywordInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              setKeyword(keywordInput.trim());
              setPage(1);
            }}
          />
        </div>
        <span className="toolbar-spacer" />
        <span className="ops-count muted">
          共 <SlotText value={total} announce spins={0} /> 条
        </span>
        <ActionButton
          label="导出"
          pendingLabel="导出中"
          successLabel="已导出"
          onAction={exportLogs}
          onActionError={(error) => setExportError(apiErrorMessage(error))}
        />
      </div>

      {!logs.isLoading && !logs.isError && rows.length === 0 ? (
        <div className="data-card">
          <EmptyState
            icon={<SearchX size={22} strokeWidth={1.5} aria-hidden="true" />}
            title={filtered ? "没有匹配的日志" : "还没有日志记录"}
            description={
              filtered ? "放宽时间范围、分类、级别或关键词后再试。" : "管理员操作、安全事件与系统运行日志会出现在这里。"
            }
            action={
              filtered ? (
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  清除筛选
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <DataTable
          rows={rows as unknown as Record<string, unknown>[]}
          columns={columns as unknown as DataColumn<Record<string, unknown>>[]}
          rowKey={(row) => `${(row as unknown as OpsLogItem).category}-${(row as unknown as OpsLogItem).id}`}
          caption="日志列表"
          loading={logs.isLoading}
          emptyTitle="没有匹配的日志"
          emptyDescription="放宽时间范围、分类、级别或关键词后再试。"
          total={total}
          page={page}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          error={
            logs.isError ? (
              <div style={{ padding: "var(--space-4)" }}>
                <Alert tone="danger" title="无法读取日志">
                  <span className="row">
                    <span>{apiErrorMessage(logs.error)}</span>
                    <Button variant="secondary" size="sm" onClick={() => logs.refetch()}>
                      重试
                    </Button>
                  </span>
                </Alert>
              </div>
            ) : undefined
          }
        />
      )}

      <LogDetailDrawer selected={selected} onClose={() => setSelected(null)} />
    </>
  );
}
