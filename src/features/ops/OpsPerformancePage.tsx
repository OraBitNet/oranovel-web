"use client";

import { useCallback, useRef, useState } from "react";

import { PageHeader } from "@/components/admin/PageHeader";
import { ActionButton } from "@/components/uiora/action-button/action-button";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/uiora/tabs/tabs";
import { useAuth } from "@/lib/auth/AuthProvider";
import { opsApi } from "@/lib/api";
import { useAppToast } from "@/lib/toast/app-toast";

import { MonitorTab } from "./performance/MonitorTab";
import { PerformanceSettingsTab } from "./performance/PerformanceSettingsTab";

/**
 * Performance: live monitoring on one tab, the sampling switch and host alert
 * thresholds on the other. Monitoring is the default; settings are rarely
 * touched and should not push the KPI row off the first screen.
 *
 * The maintenance actions live in the header, not in a block at the bottom of
 * the monitor tab: they belong to the page, stay reachable from either tab,
 * and their result arrives as a toast instead of a row that shifts the layout.
 */
export default function OpsPerformancePage() {
  const { has } = useAuth();
  const toast = useAppToast();
  const [tab, setTab] = useState("monitor");
  const canManage = has("ops.performance.manage");

  // The monitor tab owns the queries these actions invalidate; bumping a token
  // lets it refetch without lifting all of its state into the page.
  const monitorRefresh = useRef<() => void>(() => {});
  const bindMonitorRefresh = useCallback((fn: () => void) => {
    monitorRefresh.current = fn;
  }, []);

  return (
    <>
      <PageHeader
        title="性能监控"
        description="查看运行时指标、历史曲线与各子系统明细，并调整监控策略。"
        actions={
          canManage ? (
            <>
              <ActionButton
                label="强制 GC"
                pendingLabel="执行中"
                successLabel="已执行"
                onAction={async () => {
                  const res = await opsApi.forceGC();
                  toast.success(
                    res.message || "GC 已完成",
                    `释放约 ${res.data.freed_mb.toFixed(1)} MB，用时 ${res.data.duration_ms} ms。`,
                  );
                  monitorRefresh.current();
                }}
                onActionError={(error) => toast.apiError(error)}
              />
              <ActionButton
                label="清理缓存"
                pendingLabel="清理中"
                successLabel="已清理"
                onAction={async () => {
                  const preview = await opsApi.cachePreview([]);
                  const res = await opsApi.cacheCleanup(preview.data.allowed_prefixes);
                  toast.success(
                    res.message || "缓存已清理",
                    `删除 ${res.data.total.toLocaleString("zh-CN")} 个缓存键。`,
                  );
                }}
                onActionError={(error) => toast.apiError(error)}
              />
              <ConfirmMorph
                label="重置统计"
                prompt="清空 HTTP、数据库与历史统计？"
                confirmLabel="重置"
                pendingLabel="重置中"
                doneLabel="已重置"
                tone="danger"
                onConfirm={async () => {
                  await opsApi.resetPerformance();
                  monitorRefresh.current();
                }}
              />
            </>
          ) : undefined
        }
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="性能视图">
          <TabsTrigger value="monitor">监控</TabsTrigger>
          <TabsTrigger value="settings">设置</TabsTrigger>
        </TabsList>

        <TabsContent value="monitor">
          <MonitorTab onRegisterRefresh={bindMonitorRefresh} />
        </TabsContent>
        <TabsContent value="settings">
          <PerformanceSettingsTab canManage={canManage} />
        </TabsContent>
      </Tabs>
    </>
  );
}
