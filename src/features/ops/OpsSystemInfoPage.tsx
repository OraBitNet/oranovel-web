"use client";

import { PageHeader } from "@/components/admin/PageHeader";

import { BuildCard } from "./system/BuildCard";
import { ComponentsCard } from "./system/ComponentsCard";
import { InstancesCard } from "./system/InstancesCard";
import { TasksCard } from "./system/TasksCard";

/**
 * System info: one stack of cards, in the order an operator reads them.
 *
 * Build first (what is this binary), then instances (who is running it), then
 * components (what it depends on), then tasks last because it is the only card
 * whose content changes minute to minute. There is no modules card: the build
 * assembles a fixed set of domains, so there is nothing to toggle.
 *
 * Everything under the operations group is visible with ops.system.read; the
 * maintenance actions inside the task card check their own permission.
 */
export default function OpsSystemInfoPage() {
  return (
    <>
      <PageHeader
        title="系统信息"
        description="构建、实例、组件与后台任务的运行状态。"
      />
      <div className="stack" style={{ gap: "var(--space-8)" }}>
        <BuildCard />
        <InstancesCard />
        <ComponentsCard />
        <TasksCard />
      </div>
    </>
  );
}
