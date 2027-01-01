"use client";

import type { ReactNode } from "react";

import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { apiErrorMessage } from "@/lib/api/error-message";

/** One card on the system info page: a header row, then its body. */
export function InfoCard({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="form-section">
      <div className="ops-section-head">
        <div>
          <h2 className="ops-section-title">{title}</h2>
          {description ? <p className="ops-section-desc">{description}</p> : null}
        </div>
        {actions ? <div className="page-actions">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** The loading, error and content states every card needs. */
export function CardState({
  loading,
  error,
  onRetry,
  title,
  children,
}: {
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  title: string;
  children: ReactNode;
}) {
  if (loading) {
    return <Skeleton lines={5} label={title} />;
  }
  if (error) {
    return (
      <Alert tone="danger" title={title}>
        <span className="row">
          <span>{apiErrorMessage(error)}</span>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            重试
          </Button>
        </span>
      </Alert>
    );
  }
  return <>{children}</>;
}

/** A label/value row inside the shared bordered group. */
export function InfoRow({ label, value, mono }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div className="form-row">
      <span className="form-row-label">{label}</span>
      <span className={mono ? "mono num" : "num"}>{value}</span>
    </div>
  );
}
