"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { FieldRenderer } from "@/features/settings/FieldRenderer";
import { isFieldVisible } from "@/features/settings/fieldDependency";
import { opsApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { SectionPayload } from "@/lib/api/types";
import { useSavedFlash } from "@/lib/admin/use-saved-flash";

import { QUEUE_STATS_KEY } from "../useQueueStats";

/** Editable performance settings: sampling gate and host alert thresholds. */
export function PerformanceSettingsTab({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();

  const settings = useQuery({
    queryKey: ["ops-performance-settings"],
    queryFn: () => opsApi.performanceSettings(),
  });

  // 编辑缓冲用 null 表示「尚未编辑」：此时直接读服务端数据，
  // 不再用 effect 把服务端值同步进 state（会触发级联渲染）。
  const [draft, setDraft] = useState<Record<string, unknown> | null>(null);
  const [savedBaseline, setSavedBaseline] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedJustNow, flashSaved] = useSavedFlash();

  const serverValues = useMemo(
    () => (settings.data?.data.data.data ?? {}) as Record<string, unknown>,
    [settings.data],
  );
  const values = draft ?? serverValues;
  const baseline = savedBaseline ?? JSON.stringify(serverValues);

  const dirty = useMemo(() => JSON.stringify(values) !== baseline, [values, baseline]);

  const save = useMutation({
    mutationFn: () => opsApi.savePerformanceSettings(values),
    onSuccess: (res) => {
      const next = (res.data?.data ?? values) as Record<string, unknown>;
      setDraft(next);
      setSavedBaseline(JSON.stringify(next));
      flashSaved();
      setSaveError(null);
      queryClient.invalidateQueries({ queryKey: ["ops-performance-settings"] });
      queryClient.invalidateQueries({ queryKey: ["ops-performance-overview"] });
      // 积压阈值在设置里可调，改完必须让队列快照重新取一次，
      // 否则页面上的「积压」标记要等到下一个 30 秒轮询才跟着变。
      queryClient.invalidateQueries({ queryKey: QUEUE_STATS_KEY });
    },
    onError: (error) => setSaveError(apiErrorMessage(error)),
  });

  const payload = settings.data?.data as SectionPayload | undefined;

  if (settings.isLoading) {
    return (
      <div className="stack">
        {[0, 1].map((i) => (
          <Skeleton key={i} lines={4} label="正在载入性能设置" />
        ))}
      </div>
    );
  }

  if (settings.isError || !payload) {
    return (
      <Alert tone="danger" title="无法读取性能设置">
        <span className="row">
          <span>{apiErrorMessage(settings.error)}</span>
          <Button variant="secondary" size="sm" onClick={() => settings.refetch()}>
            重试
          </Button>
        </span>
      </Alert>
    );
  }

  return (
    <div className="stack" style={{ gap: "var(--space-8)" }}>
      {saveError ? (
        <Alert tone="danger" title="保存失败">
          {saveError}
        </Alert>
      ) : null}

      {payload.schema.groups.map((group) => (
        <section key={group.key} className="form-section">
          <h2 className="ops-section-title">{group.title}</h2>
          {group.desc ? <p className="ops-section-desc">{group.desc}</p> : null}
          <div className="form-group">
            {group.fields
              .filter((field) => isFieldVisible(field, values))
              .map((field) => (
                <FieldRenderer
                  key={field.key}
                  field={field}
                  id={`perf-${group.key}-${field.key}`}
                  value={values[field.key] ?? field.default}
                  onChange={(value) =>
                      setDraft((prev) => ({ ...(prev ?? serverValues), [field.key]: value }))
                    }
                />
              ))}
          </div>
        </section>
      ))}

      {canManage && dirty ? (
        <div className="save-bar">
          <span className="save-bar-text">有未保存的更改</span>
          <Button
            variant="ghost"
            onClick={() => {
                    setDraft(null);
                    setSavedBaseline(null);
                  }}
            disabled={save.isPending}
          >
            放弃更改
          </Button>
          <Button onClick={() => save.mutate()} loading={save.isPending}>
            {savedJustNow ? "已保存" : "保存设置"}
          </Button>
        </div>
      ) : savedJustNow ? (
        <div className="save-bar">
          <span className="save-bar-text">已保存</span>
        </div>
      ) : null}
    </div>
  );
}
