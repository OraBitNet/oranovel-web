"use client";

import { useQuery } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { MetricCard } from "@/components/uiora/metric-card/metric-card";
import { UsageMeter } from "@/components/uiora/usage-meter/usage-meter";
import { opsApi } from "@/lib/api";

import { PanelState } from "../PanelState";
import { formatMB, formatNumber } from "../shared";

/** Redis health and capacity. Missing Redis degrades to an alert carrying the reason. */
export function RedisPanel() {
  const query = useQuery({
    queryKey: ["ops-perf-redis"],
    queryFn: () => opsApi.redisStats(),
    refetchInterval: 30_000,
  });

  const redis = query.data?.data;

  return (
    <PanelState loading={query.isLoading} error={query.error} onRetry={() => query.refetch()}>
      {redis && !redis.available ? (
        <Alert tone="warning" title="Redis 不可用">
          {redis.reason ?? "未连接 Redis。"}
        </Alert>
      ) : redis ? (
        <div className="ops-panel">
          <div className="stat-row">
            <MetricCard label="命中率" value={Number(redis.hit_rate_pct.toFixed(1))} suffix="%" context="键空间读写命中占比" />
            <MetricCard label="连接数" value={Number(redis.connected_clients)} context={`阻塞 ${formatNumber(redis.blocked_clients)}`} />
            <MetricCard label="延迟" value={Number(redis.latency_ms.toFixed(2))} suffix="ms" context="最近一次 INFO 往返" />
            <MetricCard label="已用内存" value={Number(redis.used_memory_mb.toFixed(1))} suffix="MB" context={`峰值 ${formatMB(redis.peak_memory_mb)}`} />
          </div>

          <div className="ops-chart-card">
            <h3>内存占用</h3>
            <p>{redis.max_memory_mb > 0 ? "已用内存相对配置上限。" : "未设置 maxmemory，只显示已用量。"}</p>
            {redis.max_memory_mb > 0 ? (
              <UsageMeter
                label="Redis 内存"
                segments={[{ id: "used", label: "已用", value: Number(redis.used_memory_mb) }]}
                limit={Number(redis.max_memory_mb)}
                unit="MB"
                warnAt={0.85}
              />
            ) : (
              <p className="muted" style={{ fontSize: "var(--text-sm)" }}>
                已用 {formatMB(redis.used_memory_mb)}，峰值 {formatMB(redis.peak_memory_mb)}。
              </p>
            )}
          </div>

          <div className="form-group">
            <div className="form-row">
              <span className="form-row-label">版本</span>
              <span className="mono">{redis.version || "未知版本"}</span>
            </div>
            <div className="form-row">
              <span className="form-row-label">运行时长</span>
              <span className="num">{redis.uptime_days.toFixed(2)} 天</span>
            </div>
            <div className="form-row">
              <span className="form-row-label">累计命令</span>
              <span className="num">{formatNumber(redis.total_commands_processed)}</span>
            </div>
            <div className="form-row">
              <span className="form-row-label">键空间命中 / 未命中</span>
              <span className="num">
                {formatNumber(redis.keyspace_hits)} / {formatNumber(redis.keyspace_misses)}
              </span>
            </div>
            <div className="form-row">
              <span className="form-row-label">过期 / 淘汰键</span>
              <span className="num">
                {formatNumber(redis.expired_keys)} / {formatNumber(redis.evicted_keys)}
              </span>
            </div>
            <div className="form-row">
              <span className="form-row-label">拒绝连接</span>
              <span className="num">{formatNumber(redis.rejected_connections)}</span>
            </div>
          </div>
        </div>
      ) : null}
    </PanelState>
  );
}
