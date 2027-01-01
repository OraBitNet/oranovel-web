"use client";

import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";

import { systemApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import { PageHeader } from "@/components/admin/PageHeader";
import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";

function timeOf(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("zh-CN", { hour12: false });
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="form-row">
      <span className="form-row-label">{label}</span>
      <span style={{ textAlign: "right", overflowWrap: "anywhere" }}>{value}</span>
    </div>
  );
}

export default function UpgradePage() {
  const upgrade = useQuery({
    queryKey: ["system-upgrade"],
    queryFn: () => systemApi.upgradeInfo(),
  });

  const update = useQuery({
    queryKey: ["system-update"],
    queryFn: () => systemApi.updateInfo(),
    enabled: false,
    retry: false,
  });

  const info = upgrade.data?.data as Record<string, unknown> | undefined;
  const release = update.data?.data as Record<string, unknown> | undefined;

  const pending = Number(info?.pending_migrations ?? 0);

  return (
    <>
      <PageHeader title="升级" description="检查版本与数据库迁移状态。" />

      <div style={{ marginBottom: "var(--space-6)" }}>
        <Alert tone="warning" title="升级会重启服务">
          升级需要替换镜像或二进制并重启服务，期间站点不可用。执行前请在宿主机侧做好数据库与文件快照，
          并在低峰期操作。升级流程本身不生成站内备份。
        </Alert>
      </div>

      <div className="split">
        <section className="form-section">
          <h2>当前版本</h2>
          {upgrade.isLoading ? (
            <Skeleton lines={5} label="正在读取版本信息" />
          ) : upgrade.isError ? (
            <Alert tone="danger" title="读取失败">
              <span className="row">
                <span>{apiErrorMessage(upgrade.error)}</span>
                <Button variant="secondary" size="sm" onClick={() => upgrade.refetch()}>
                  重试
                </Button>
              </span>
            </Alert>
          ) : (
            <div className="form-group">
              <DetailRow label="程序版本" value={String(info?.binary_version ?? "—")} />
              <DetailRow label="安装记录版本" value={String(info?.installed_version ?? "—")} />
              <DetailRow label="数据库结构版本" value={String(info?.schema_version ?? "—")} />
              <DetailRow
                label="待执行迁移"
                value={
                  pending > 0 ? (
                    <Badge tone="warning">{pending} 个待执行</Badge>
                  ) : (
                    <Badge tone="success">已是最新</Badge>
                  )
                }
              />
            </div>
          )}
        </section>

        <section className="form-section">
          <h2>可用更新</h2>
          <div style={{ marginBottom: "var(--space-3)" }}>
            <Button onClick={() => update.refetch()} loading={update.isFetching}>
              检查更新
            </Button>
          </div>

          {update.isError ? (
            <Alert tone="danger" title="检查更新失败">
              <span className="row">
                <span>{apiErrorMessage(update.error)}</span>
                <Button variant="secondary" size="sm" onClick={() => update.refetch()}>
                  重试
                </Button>
              </span>
            </Alert>
          ) : null}

          {update.isFetching ? (
            <Skeleton lines={4} label="正在检查更新" />
          ) : release ? (
            <div className="stack">
              <div className="form-group">
                <DetailRow label="当前版本" value={String(release.current_version ?? "—")} />
                <DetailRow
                  label="最新版本"
                  value={
                    release.configured === false
                      ? "未配置更新源"
                      : String(release.latest_version ?? "暂无发布")
                  }
                />
                <DetailRow
                  label="状态"
                  value={
                    release.configured === false ? (
                      <Badge tone="neutral">未配置</Badge>
                    ) : release.update_available ? (
                      <Badge tone="warning">有新版本</Badge>
                    ) : (
                      <Badge tone="success">已是最新</Badge>
                    )
                  }
                />
                <DetailRow label="更新源" value={String(release.repo ?? "—")} />
                <DetailRow label="当前平台" value={String(release.platform ?? "—")} />
                <DetailRow label="检查时间" value={timeOf(release.checked_at)} />
              </div>

              {typeof release.changelog === "string" && release.changelog ? (
                <section className="form-section" style={{ marginBottom: 0 }}>
                  <h2>更新说明</h2>
                  <div className="form-group">
                    <pre
                      style={{
                        margin: 0,
                        padding: "var(--space-4) var(--space-5)",
                        whiteSpace: "pre-wrap",
                        overflowWrap: "anywhere",
                        fontFamily: "inherit",
                        fontSize: "var(--text-sm)",
                        lineHeight: 1.7,
                      }}
                    >
                      {release.changelog}
                    </pre>
                  </div>
                </section>
              ) : null}

              {typeof release.release_url === "string" && release.release_url ? (
                <p className="muted" style={{ margin: 0, fontSize: "var(--text-sm)", wordBreak: "break-all" }}>
                  发布页：{release.release_url}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="muted" style={{ margin: 0 }}>
              点击「检查更新」获取最新版本信息。
            </p>
          )}
        </section>
      </div>
    </>
  );
}
