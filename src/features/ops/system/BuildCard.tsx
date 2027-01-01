"use client";

import { useQuery } from "@tanstack/react-query";

import { MetricCard } from "@/components/uiora/metric-card/metric-card";
import { opsApi } from "@/lib/api";

import { CardState, InfoCard, InfoRow } from "./CardState";
import { formatTime, formatUptime } from "./shared";

/**
 * Build information: what this process is, where it runs, and how long it has
 * been up. The KPI row mirrors the new-api page's top summary so the most
 * frequently asked numbers are readable before the detail list.
 */
export function BuildCard() {
  const query = useQuery({
    queryKey: ["ops-system-info"],
    queryFn: () => opsApi.systemInfo(),
  });
  const info = query.data?.data;

  return (
    <InfoCard title="构建信息" description="版本、运行环境与进程状态。">
      <CardState
        loading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        title="无法读取构建信息"
      >
        {info ? (
          <div className="stack" style={{ gap: "var(--space-5)" }}>
            <div className="stat-row">
              <MetricCard label="运行时长" value={Math.floor(info.uptime_sec / 60)} suffix="分" context={formatUptime(info.uptime_sec)} />
              <MetricCard label="协程数" value={info.goroutines} context="当前进程中活跃的协程" />
              <MetricCard label="CPU 核心" value={info.num_cpu} context="进程可见的核数" />
              <MetricCard label="日志环使用" value={info.ops?.log_ring_used ?? 0} context={`容量 ${info.ops?.log_ring_capacity ?? 0} 条`} />
            </div>

            <div className="form-group">
              <InfoRow label="版本" value={info.version || "未知版本"} mono />
              <InfoRow label="运行环境" value={info.env || "未知环境"} />
              <InfoRow label="Go 版本" value={info.go_version} mono />
              <InfoRow label="平台" value={`${info.os} / ${info.arch}`} mono />
              <InfoRow label="节点类型" value={info.node_type === "slave" ? "从节点" : info.node_type === "master" ? "主节点" : (info.node_type || "未设置")} />
              <InfoRow label="存储驱动" value={info.storage_driver || "未设置"} />
              <InfoRow label="时区" value={info.timezone || "未设置"} />
              <InfoRow label="进程号" value={info.pid} mono />
              <InfoRow label="启动时间" value={formatTime(info.started_at)} />
            </div>
          </div>
        ) : null}
      </CardState>
    </InfoCard>
  );
}
