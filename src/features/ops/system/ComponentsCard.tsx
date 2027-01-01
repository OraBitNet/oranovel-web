"use client";

import { useQuery } from "@tanstack/react-query";

import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { opsApi } from "@/lib/api";
import type { ComponentHealth } from "@/lib/api/types";

import { CardState, InfoCard } from "./CardState";
import { STATUS_META } from "./shared";

/**
 * Components: the health of every dependency the process talks to.
 *
 * A row's detail explains why it is degraded (pool near capacity, no worker,
 * pending migrations) so the badge never appears without a reason next to it.
 */
export function ComponentsCard() {
  const query = useQuery({
    queryKey: ["ops-system-components"],
    queryFn: () => opsApi.components(),
    refetchInterval: 30_000,
  });

  const items = query.data?.data.items ?? [];

  return (
    <InfoCard
      title="组件状态"
      description="数据库、缓存、队列与迁移的实时健康检查。"
      actions={
        <Button variant="secondary" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
          刷新
        </Button>
      }
    >
      <CardState
        loading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        title="无法读取组件状态"
      >
        <div className="form-group">
          {items.length === 0 ? (
            <div className="form-row">
              <span className="muted">没有可报告的后端组件。</span>
            </div>
          ) : (
            items.map((component) => <ComponentRow key={component.key} component={component} />)
          )}
        </div>
      </CardState>
    </InfoCard>
  );
}

function ComponentRow({ component }: { component: ComponentHealth }) {
  const meta = STATUS_META[component.status] ?? STATUS_META.unknown;
  return (
    <div className="form-row">
      <div>
        <p className="form-row-label">{component.label}</p>
        {component.detail ? <p className="form-row-help">{component.detail}</p> : null}
      </div>
      <div className="row" style={{ justifyContent: "flex-end", gap: "var(--space-3)" }}>
        {stated(component)}
        {component.latency_ms !== undefined ? (
          <span className="num muted" style={{ fontSize: "var(--text-xs)" }}>{component.latency_ms} ms</span>
        ) : null}
        <Badge tone={meta.tone} dot>{meta.label}</Badge>
      </div>
    </div>
  );
}

/** Extra numbers a component reports, kept short so the badge stays the focus. */
function stated(component: ComponentHealth) {
  switch (component.key) {
    case "asynq":
      return (
        <span className="num muted" style={{ fontSize: "var(--text-xs)" }}>
          {component.workers ?? 0} 个 worker · {component.pending ?? 0} 待处理
        </span>
      );
    case "schema":
      return (
        <span className="num muted" style={{ fontSize: "var(--text-xs)" }}>
          版本 {component.version ?? 0} · 待执行 {component.pending ?? 0}
        </span>
      );
    case "search":
      return component.index_prefix ? (
        <span className="mono muted" style={{ fontSize: "var(--text-xs)" }}>{component.index_prefix}_*</span>
      ) : null;
    default:
      return null;
  }
}
