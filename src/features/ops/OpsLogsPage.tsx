"use client";

import { useState } from "react";

import { PageHeader } from "@/components/admin/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/uiora/tabs/tabs";
import { useAuth } from "@/lib/auth/AuthProvider";

import { LogMaintenanceTab } from "./logs/LogMaintenanceTab";
import { LogSearchTab } from "./logs/LogSearchTab";

/**
 * Logs and audit: search on one tab, maintenance (retention, export limits,
 * purge) on the other. Search stays the default; it is the page an operator
 * opens during an incident, while maintenance is a deliberate sit-down task.
 */
export default function OpsLogsPage() {
  const { has } = useAuth();
  const [tab, setTab] = useState("search");
  const canCleanup = has("ops.logs.cleanup");

  return (
    <>
      <PageHeader title="日志与审计" description="检索操作日志与审计记录，并维护保留策略与清理任务。" />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="日志视图">
          <TabsTrigger value="search">检索</TabsTrigger>
          <TabsTrigger value="maintenance">维护</TabsTrigger>
        </TabsList>

        <TabsContent value="search">
          <LogSearchTab />
        </TabsContent>
        <TabsContent value="maintenance">
          <LogMaintenanceTab canManage={canCleanup} />
        </TabsContent>
      </Tabs>
    </>
  );
}
