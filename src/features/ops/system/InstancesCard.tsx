"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { DataTable } from "@/components/admin/DataTable";
import { Gauge } from "@/components/uiora/gauge/gauge";
import type { DataColumn } from "@/components/admin/DataTable";
import { useAuth } from "@/lib/auth/AuthProvider";
import { opsApi } from "@/lib/api";
import type { OpsNode } from "@/lib/api/types";
import { useAppToast } from "@/lib/toast/app-toast";

import { CardState, InfoCard } from "./CardState";
import { formatTime } from "./shared";
import styles from "./InstancesCard.module.css";

/** One compact ring for a single node's CPU, memory or disk. */
function NodeRing({ node, kind }: { node: OpsNode; kind: "cpu" | "mem" | "disk" }) {
  const r = node.resources;
  if (!r?.available) {
    return <span className="muted" style={{ fontSize: "var(--text-xs)" }}>未采集</span>;
  }
  const value = Number(
    (kind === "cpu" ? r.cpu_percent : kind === "mem" ? r.mem_used_pct : r.disk_used_pct).toFixed(1),
  );
  const label = kind === "cpu" ? "CPU 使用率" : kind === "mem" ? "内存使用率" : "磁盘使用率";
  // The column header already names the metric. Gauge draws its own figcaption,
  // so the cell hides it and keeps the metric name on the meter's aria-label.
  return (
    <div className={styles.ringCell}>
      <Gauge
        value={value}
        label={label}
        tone={value >= 90 ? "danger" : value >= 75 ? "warning" : "success"}
      />
    </div>
  );
}

const ROLE_LABEL: Record<string, string> = { serve: "服务进程", worker: "后台任务进程" };

/**
 * Instances: every process reporting a heartbeat, with its own resource usage.
 *
 * The meter columns are the reason the page needs the backend heartbeat change:
 * in a multi-node deployment this is the only place that shows each node's own
 * CPU and memory side by side. A platform that cannot collect them says so
 * instead of drawing a zero.
 */
export function InstancesCard() {
  const { has } = useAuth();
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const canManage = has("ops.tasks.read");

  const query = useQuery({
    queryKey: ["ops-system-nodes"],
    queryFn: () => opsApi.nodes(),
    refetchInterval: 30_000,
  });

  const data = query.data?.data;
  const nodes = data?.items ?? [];
  const staleCount = data?.stale_count ?? 0;

  const columns: DataColumn<OpsNode>[] = [
    {
      key: "hostname",
      label: "实例",
      render: (_v, row) => (
        <span className="stack" style={{ gap: 2 }}>
          <span className="row" style={{ gap: "var(--space-2)" }}>
            <span style={{ fontWeight: 500 }}>{row.hostname || "未知主机"}</span>
            {row.self ? <Badge tone="info" size="sm">本机</Badge> : null}
            {row.node_type === "master" ? <Badge tone="neutral" size="sm">主</Badge> : null}
          </span>
          <span className="mono muted" style={{ fontSize: "var(--text-xs)" }}>{row.id}</span>
        </span>
      ),
    },
    {
      key: "status",
      label: "状态",
      render: (_v, row) => (
        <Badge tone={row.status === "online" ? "success" : "warning"} dot>
          {row.status === "online" ? "在线" : "离线"}
        </Badge>
      ),
    },
    {
      key: "role",
      label: "角色",
      render: (_v, row) => (
        <span className="muted" style={{ fontSize: "var(--text-sm)" }}>
          {ROLE_LABEL[row.role] ?? row.role}
        </span>
      ),
    },
    { key: "version", label: "版本", render: (_v, row) => <span className="mono">{row.version || "未知版本"}</span> },
    { key: "cpu", label: "CPU", width: 78, render: (_v, row) => <NodeRing node={row} kind="cpu" /> },
    { key: "mem", label: "内存", width: 78, render: (_v, row) => <NodeRing node={row} kind="mem" /> },
    { key: "disk", label: "磁盘", width: 78, render: (_v, row) => <NodeRing node={row} kind="disk" /> },
    {
      key: "last_seen",
      label: "最后心跳",
      render: (_v, row) => <span className="num muted">{formatTime(row.last_seen)}</span>,
    },
  ];

  return (
    <InfoCard
      title="实例"
      description="从本部署上报心跳的进程。表格每 30 秒自动刷新。"
      actions={
        <>
          {staleCount > 0 && canManage ? (
            <ConfirmMorph
              label="清理离线实例"
              prompt={`删除 ${staleCount} 个心跳过期的实例？`}
              confirmLabel="清理"
              pendingLabel="清理中"
              doneLabel="已清理"
              tone="danger"
              onConfirm={async () => {
                const res = await opsApi.deleteStaleNodes();
                toast.success(res.message || "已清理离线实例", `删除 ${res.data.deleted} 条过期心跳。`);
                await queryClient.invalidateQueries({ queryKey: ["ops-system-nodes"] });
              }}
            />
          ) : null}
          <Button variant="secondary" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
            刷新
          </Button>
        </>
      }
    >
      <CardState
        loading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        title="无法读取实例列表"
      >
        <div className="stack" style={{ gap: "var(--space-4)" }}>
          {nodes.some((n) => n.resources && !n.resources.available) ? (
            <Alert tone="info" title="部分实例未采集主机资源">
              这些实例运行在不提供 /proc 与 cgroup 的平台（例如本地开发机），资源列显示为未采集，而不是 0。
            </Alert>
          ) : null}
          <div className={styles.instanceCard}>
          <DataTable
            rows={nodes as unknown as Record<string, unknown>[]}
            columns={columns as unknown as DataColumn<Record<string, unknown>>[]}
            rowKey={(row) => (row as unknown as OpsNode).id}
            caption="实例心跳"
            emptyTitle="还没有实例上报心跳"
            emptyDescription="服务启动后，本进程会在 15 秒内出现在这里。"
          />
          </div>
        </div>
      </CardState>
    </InfoCard>
  );
}
