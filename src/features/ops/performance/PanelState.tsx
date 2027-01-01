"use client";

import type { ReactNode } from "react";

import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { apiErrorMessage } from "@/lib/api/error-message";

/** 面板共用的错误文案入口，实现与全站一致。 */
export const errorMessage = apiErrorMessage;

interface PanelStateProps {
  loading: boolean;
  error: unknown;
  empty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  onRetry?: () => void;
  children: ReactNode;
}

/** The four states every monitor panel needs: loading, error, empty, content. */
export function PanelState({
  loading,
  error,
  empty,
  emptyTitle,
  emptyDescription,
  emptyAction,
  onRetry,
  children,
}: PanelStateProps) {
  if (loading) {
    return (
      <div className="stack">
        <Skeleton lines={4} label="正在载入指标" />
        <Skeleton lines={3} label="正在载入指标" />
      </div>
    );
  }
  if (error) {
    return (
      <Alert tone="danger" title="无法读取该面板">
        <span className="row">
          <span>{errorMessage(error)}</span>
          {onRetry ? (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              重试
            </Button>
          ) : null}
        </span>
      </Alert>
    );
  }
  if (empty) {
    return (
      <div className="data-card">
        <EmptyState title={emptyTitle ?? "暂无数据"} description={emptyDescription ?? ""} action={emptyAction} />
      </div>
    );
  }
  return <>{children}</>;
}
