import type { ReactNode } from "react";

import { SortableDataTable } from "@/components/uiora/sortable-data-table/sortable-data-table";
import type { DataColumn, SortState } from "@/components/uiora/sortable-data-table/sortable-data-table";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { Pagination } from "@/components/uiora/pagination/pagination";

export type { DataColumn, SortState };

interface DataTableProps<T extends Record<string, unknown>> {
  rows: T[];
  columns: DataColumn<T>[];
  rowKey: keyof T | ((row: T) => string);
  caption?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  loading?: boolean;
  error?: ReactNode;
  /** Pagination; omit for a table that fits on one screen. */
  page?: number;
  pageSize?: number;
  total?: number;
  onPageChange?: (page: number) => void;
  onSortChange?: (sort: SortState) => void;
  defaultSort?: SortState;
}

/**
 * One data region: the uiora table, plus the loading, empty, error and paging
 * states it does not carry itself. Every list page goes through this so the
 * same four states look the same everywhere.
 */
export function DataTable<T extends Record<string, unknown>>({
  rows,
  columns,
  rowKey,
  caption,
  emptyTitle = "暂无数据",
  emptyDescription,
  emptyAction,
  loading,
  error,
  page,
  pageSize = 20,
  total,
  onPageChange,
  onSortChange,
  defaultSort,
}: DataTableProps<T>) {
  // `error` is an already-rendered node; callers gate it on isError. Guard the
  // falsy cases too so a stray `undefined` never blanks a populated table.
  if (error !== undefined && error !== null && error !== false) {
    return <div className="data-card">{error}</div>;
  }

  if (loading) {
    return (
      <div className="data-card" aria-busy="true">
        <div className="stack" style={{ padding: "var(--space-4)" }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} lines={1} label="正在载入" />
          ))}
        </div>
      </div>
    );
  }

  if (!rows.length) {
    return (
      <div className="data-card">
        <EmptyState title={emptyTitle} description={emptyDescription ?? ""} action={emptyAction} />
      </div>
    );
  }

  const totalPages = total && pageSize ? Math.max(1, Math.ceil(total / pageSize)) : 0;

  return (
    <div className="data-card">
      <div className="data-card-scroll">
        <SortableDataTable
          rows={rows}
          columns={columns}
          rowKey={rowKey}
          caption={caption}
          defaultSort={defaultSort}
          onSortChange={onSortChange}
        />
      </div>
      {totalPages > 1 && page !== undefined && onPageChange ? (
        <div className="data-foot">
          <span className="num">
            共 {total} 条，第 {page} / {totalPages} 页
          </span>
          <Pagination page={page} pageCount={totalPages} onPageChange={onPageChange} />
        </div>
      ) : total !== undefined ? (
        <div className="data-foot">
          <span className="num">共 {total} 条</span>
        </div>
      ) : null}
    </div>
  );
}
