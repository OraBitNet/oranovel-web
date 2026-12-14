"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import type { BadgeTone } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { DateRangePicker } from "@/components/arc/date-range-picker/date-range-picker";
import type { DateRange, DateRangePreset } from "@/components/arc/date-range-picker/date-range-picker";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer";
import { Input } from "@/components/arc/input/input";
import { MetricCard } from "@/components/arc/metric-card/metric-card";
import { Select } from "@/components/arc/select/select";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { Textarea } from "@/components/arc/textarea/textarea";
import { royaltyApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { RoyaltyStatementRow } from "@/lib/api/types";

const PAGE_SIZE = 20;

const STATUS_TONE: Record<string, BadgeTone> = {
  draft: "warning",
  confirmed: "success",
  void: "neutral",
};

const STATUS_OPTIONS = [
  { value: "all", label: "全部状态" },
  { value: "draft", label: "待确认" },
  { value: "confirmed", label: "已确认" },
  { value: "void", label: "已作废" },
];

const PRESETS: DateRangePreset[] = [
  {
    label: "本月",
    range: (today) => ({
      start: new Date(today.getFullYear(), today.getMonth(), 1),
      end: today,
    }),
  },
  {
    label: "上月",
    range: (today) => ({
      start: new Date(today.getFullYear(), today.getMonth() - 1, 1),
      end: new Date(today.getFullYear(), today.getMonth(), 0),
    }),
  },
  {
    label: "近三个月",
    range: (today) => ({
      start: new Date(today.getFullYear(), today.getMonth() - 2, 1),
      end: today,
    }),
  },
  {
    label: "今年以来",
    range: (today) => ({ start: new Date(today.getFullYear(), 0, 1), end: today }),
  },
];

const keyOf = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** 小数点后两位元，单位由分换算。 */
function money(minor: number): string {
  return (minor / 100).toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function timeOf(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("zh-CN", { hour12: false });
}

function periodOf(row: RoyaltyStatementRow): string {
  return `${row.period_start.slice(0, 10)} ~ ${row.period_end.slice(0, 10)}`;
}

function shareText(bp: number): string {
  if (!bp) return "—";
  const percent = bp / 100;
  return `${Number.isInteger(percent) ? percent : percent.toFixed(2)}%`;
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="form-row">
      <span className="form-row-label">{label}</span>
      <span style={{ textAlign: "right", overflowWrap: "anywhere" }}>{value}</span>
    </div>
  );
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div style={{ padding: "var(--space-4)" }}>
      <Alert tone="danger" title="加载失败">
        <span className="row">
          <span>{message}</span>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            重试
          </Button>
        </span>
      </Alert>
    </div>
  );
}

/** 列表行把「单据 + 作者/合同」摊平成表格可直接消费的结构。 */
type StatementRow = {
  id: number;
  period: string;
  author_name: string;
  contract_uuid: string;
  revenue_share: string;
  gross: string;
  income: string;
  payable: string;
  item_count: number;
  status: string;
  status_label: string;
  raw: RoyaltyStatementRow;
};

/**
 * 稿酬对账。
 *
 * 月度任务按「生效合同 + 生效授权作品」聚合 royalty_cash 入账生成对账单，
 * draft 待运营核对金额后确认（confirmed），作者侧才可见。本页负责筛选、
 * 查看明细与确认结算；金额统一以分存储，展示时换算成元。
 */
export default function RoyaltyStatementsPage() {
  const queryClient = useQueryClient();
  const [range, setRange] = useState<DateRange | null>(null);
  const [status, setStatus] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [actionError, setActionError] = useState("");

  const filters = useMemo(
    () => ({
      status: status === "all" ? undefined : status,
      keyword: keyword.trim() || undefined,
      period_start: range ? keyOf(range.start) : undefined,
      period_end: range ? keyOf(range.end) : undefined,
    }),
    [status, keyword, range],
  );

  const params = useMemo(
    () => ({ ...filters, page, page_size: PAGE_SIZE }),
    [filters, page],
  );

  const list = useQuery({
    queryKey: ["royalty-statements", params],
    queryFn: () => royaltyApi.listStatements(params),
  });

  const summary = useQuery({
    queryKey: ["royalty-summary", filters],
    queryFn: () => royaltyApi.summary(filters),
  });

  const detail = useQuery({
    queryKey: ["royalty-statement", selected],
    queryFn: () => royaltyApi.getStatement(selected as number),
    enabled: selected !== null,
  });

  const shown = useDrawerItem(detail.data?.data ?? null);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["royalty-statements"] });
    void queryClient.invalidateQueries({ queryKey: ["royalty-summary"] });
    void queryClient.invalidateQueries({ queryKey: ["royalty-statement"] });
  };

  const settle = useMutation({
    mutationFn: (vars: { id: number; note: string }) =>
      royaltyApi.settleStatement(vars.id, vars.note),
    onSuccess: () => {
      setActionError("");
      setSelected(null);
      setNote("");
      refresh();
    },
    onError: (err) => setActionError(apiErrorMessage(err)),
  });

  const rows: StatementRow[] = (list.data?.data?.items ?? []).map((item) => {
    const raw = item.statement;
    return {
      id: raw.id,
      period: periodOf(raw),
      author_name: raw.author_name || "—",
      contract_uuid: raw.contract_uuid || "—",
      revenue_share: shareText(raw.revenue_share_bp),
      gross: money(raw.gross_minor),
      income: money(raw.income_minor),
      payable: money(raw.payable_minor),
      item_count: raw.item_count,
      status: raw.status,
      status_label: item.status_label,
      raw,
    };
  });

  const sum = summary.data?.data;

  const columns: DataColumn<StatementRow>[] = [
    {
      key: "period",
      label: "结算期间",
      width: 190,
      sortable: false,
      render: (_value, row) => <span className="mono">{row.period}</span>,
    },
    {
      key: "author_name",
      label: "作者 / 合同",
      render: (_value, row) => (
        <span className="stack" style={{ gap: 0 }}>
          <span>{row.author_name}</span>
          <span className="mono" style={{ color: "var(--text-muted)" }}>
            {row.contract_uuid}
          </span>
        </span>
      ),
    },
    {
      key: "revenue_share",
      label: "分成",
      width: 90,
      numeric: true,
      sortable: false,
    },
    {
      key: "gross",
      label: "读者消费",
      width: 130,
      numeric: true,
      sortable: false,
      render: (_value, row) => <span>{row.gross} 元</span>,
    },
    {
      key: "income",
      label: "作者收入",
      width: 130,
      numeric: true,
      sortable: false,
      render: (_value, row) => <span>{row.income} 元</span>,
    },
    {
      key: "payable",
      label: "本期应付",
      width: 130,
      numeric: true,
      sortable: false,
      render: (_value, row) => <strong>{row.payable} 元</strong>,
    },
    {
      key: "item_count",
      label: "明细",
      width: 80,
      numeric: true,
      sortable: false,
      render: (_value, row) => <span>{row.item_count} 笔</span>,
    },
    {
      key: "status",
      label: "状态",
      width: 100,
      render: (_value, row) => (
        <Badge tone={STATUS_TONE[row.status] ?? "neutral"}>{row.status_label}</Badge>
      ),
    },
    {
      key: "actions",
      label: "操作",
      sortable: false,
      width: 100,
      render: (_value, row) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setSelected(row.id);
            setNote("");
            setActionError("");
          }}
        >
          {row.status === "draft" ? "核对" : "查看"}
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="稿酬对账"
        description="按月汇总签约作品的稿酬入账。确认金额后对账单对作者可见，并可进入结算流程。"
      />

      <div className="stat-row">
        {sum ? (
          <>
            <MetricCard label="对账单" value={sum.statements} context="所选筛选条件下" />
            <MetricCard label="待确认" value={sum.draft_count} context="需要运营核对金额" />
            <MetricCard
              label="作者收入"
              value={Math.round(sum.income_minor / 100)}
              suffix="元"
              context="扣成本后作者分成合计"
            />
            <MetricCard
              label="本期应付"
              value={Math.round(sum.payable_minor / 100)}
              suffix="元"
              context="已确认口径的应付金额"
            />
          </>
        ) : (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} lines={2} label="正在载入" />
          ))
        )}
      </div>

      <div className="toolbar">
        <DateRangePicker
          label="结算期间"
          placeholder="结算期间"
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
        <div style={{ width: 160 }}>
          <Select
            label="状态"
            hideLabel
            value={status}
            options={STATUS_OPTIONS}
            onValueChange={(next) => {
              setStatus(next);
              setPage(1);
            }}
          />
        </div>
        <Input
          label="搜索"
          hideLabel
          placeholder="作者名或合同编号"
          value={keyword}
          onChange={(event) => {
            setKeyword(event.target.value);
            setPage(1);
          }}
        />
        <span className="toolbar-spacer" />
        <Button variant="secondary" onClick={() => list.refetch()} loading={list.isFetching}>
          刷新
        </Button>
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey="id"
        caption="稿酬对账单"
        loading={list.isLoading}
        emptyTitle="暂无对账单"
        emptyDescription="每月 1 日由 royalty:statement_build 任务生成上一个自然月的对账单。"
        page={page}
        pageSize={PAGE_SIZE}
        total={list.data?.data?.total}
        onPageChange={setPage}
        error={
          list.isError ? (
            <LoadError message={apiErrorMessage(list.error)} onRetry={() => list.refetch()} />
          ) : undefined
        }
      />

      <Drawer
        open={selected !== null}
        onOpenChange={(open) => {
          if (open) return;
          setSelected(null);
          setNote("");
          setActionError("");
        }}
      >
        <DrawerContent
          title="稿酬对账单"
          description={shown ? `${periodOf(shown.statement)} · ${shown.status_label}` : undefined}
        >
          {detail.isLoading ? (
            <div className="stack">
              <Skeleton lines={3} label="正在载入" />
            </div>
          ) : detail.isError ? (
            <LoadError
              message={apiErrorMessage(detail.error)}
              onRetry={() => detail.refetch()}
            />
          ) : shown ? (
            <div className="stack">
              <div className="form-group">
                <DetailRow label="作者" value={shown.statement.author_name || "—"} />
                <DetailRow
                  label="合同"
                  value={<span className="mono">{shown.statement.contract_uuid || "—"}</span>}
                />
                <DetailRow label="结算期间" value={periodOf(shown.statement)} />
                <DetailRow label="分成比例" value={shareText(shown.statement.revenue_share_bp)} />
                <DetailRow label="读者消费" value={`${money(shown.statement.gross_minor)} 元`} />
                <DetailRow label="作者收入" value={`${money(shown.statement.income_minor)} 元`} />
                <DetailRow
                  label="本期应付"
                  value={<strong>{money(shown.statement.payable_minor)} 元</strong>}
                />
                <DetailRow label="明细条数" value={`${shown.statement.item_count} 笔`} />
                <DetailRow label="确认时间" value={timeOf(shown.statement.settled_at)} />
                {shown.statement.note ? (
                  <DetailRow label="备注" value={shown.statement.note} />
                ) : null}
              </div>

              <div className="form-group">
                <span className="form-row-label">入账明细</span>
                {shown.items.length === 0 ? (
                  <p style={{ color: "var(--text-muted)" }}>暂无明细</p>
                ) : (
                  shown.items.map((it) => (
                    <DetailRow
                      key={it.id}
                      label={`${it.book_title || `作品 #${it.book_id}`} · ${timeOf(it.occurred_at)}`}
                      value={`${money(it.income_minor)} 元`}
                    />
                  ))
                )}
              </div>

              {shown.statement.status === "draft" ? (
                <>
                  <Textarea
                    label="结算备注（可选）"
                    rows={3}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                  />
                  {actionError ? (
                    <Alert tone="danger" title="确认失败">
                      {actionError}
                    </Alert>
                  ) : null}
                  <div className="row" style={{ justifyContent: "flex-end" }}>
                    <ConfirmMorph
                      label="确认对账单"
                      prompt={`确认 ${shown.statement.author_name || "该作者"} 本期应付 ${money(
                        shown.statement.payable_minor,
                      )} 元？`}
                      confirmLabel="确认并对其可见"
                      cancelLabel="取消"
                      pendingLabel="正在确认"
                      doneLabel="已确认"
                      errorLabel="确认失败"
                      tone="neutral"
                      onConfirm={() =>
                        settle
                          .mutateAsync({ id: shown.statement.id, note: note.trim() })
                          .then(() => undefined)
                      }
                    />
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        </DrawerContent>
      </Drawer>
    </>
  );
}