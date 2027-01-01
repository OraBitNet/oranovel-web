"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ActionButton } from "@/components/uiora/action-button/action-button";
import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { DatePicker } from "@/components/uiora/date-picker/date-picker";
import { SegmentedControl } from "@/components/uiora/segmented-control/segmented-control";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { TimePicker } from "@/components/uiora/time-picker/time-picker";
import { useAppToast } from "@/lib/toast/app-toast";
import { FieldRenderer } from "@/features/settings/FieldRenderer";
import { isFieldVisible } from "@/features/settings/fieldDependency";
import { opsApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { SectionPayload } from "@/lib/api/types";

import { CLEANUP_CATEGORIES, daysAgo, toFilterTime } from "./types";
import { useSavedFlash } from "@/lib/admin/use-saved-flash";

/** Settings, retention and cleanup: the new-api "log maintenance" side of the page. */
export function LogMaintenanceTab({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();

  const settings = useQuery({
    queryKey: ["ops-log-settings"],
    queryFn: () => opsApi.logSettings(),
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
    mutationFn: () => opsApi.saveLogSettings(values),
    onSuccess: (res) => {
      const next = (res.data?.data ?? values) as Record<string, unknown>;
      setDraft(next);
      setSavedBaseline(JSON.stringify(next));
      flashSaved();
      setSaveError(null);
      queryClient.invalidateQueries({ queryKey: ["ops-log-settings"] });
    },
    onError: (error) => setSaveError(apiErrorMessage(error)),
  });

  const payload = settings.data?.data as SectionPayload | undefined;

  return (
    <div className="stack" style={{ gap: "var(--space-8)" }}>
      <section>
        <h2 className="ops-section-title">保留与导出</h2>
        <p className="ops-section-desc">
          超过保留天数的日志由每日清理任务分批删除。资金审计与运行日志不受此设置影响。
        </p>

        {settings.isLoading ? (
          <div className="stack">
            <Skeleton lines={3} label="正在载入日志设置" />
            <Skeleton lines={2} label="正在载入日志设置" />
          </div>
        ) : settings.isError ? (
          <Alert tone="danger" title="无法读取日志设置">
            <span className="row">
              <span>{apiErrorMessage(settings.error, "加载日志设置失败")}</span>
              <Button variant="secondary" size="sm" onClick={() => settings.refetch()}>
                重试
              </Button>
            </span>
          </Alert>
        ) : (
          <>
            {saveError ? (
              <div style={{ marginBottom: "var(--space-4)" }}>
                <Alert tone="danger" title="保存失败">
                  {saveError}
                </Alert>
              </div>
            ) : null}

            {payload?.schema.groups.map((group) => (
              <section key={group.key} className="form-section">
                <h3 className="ops-group-title">{group.title}</h3>
                {group.key === "runtime" ? (
                  <p className="ops-section-desc">
                    进程内存环容量 {Number((settings.data?.data as { payload?: { ring_capacity?: number } }).payload?.ring_capacity ?? 0).toLocaleString("zh-CN")} 条
                  </p>
                ) : null}
                <div className="form-group">
                  {group.fields
                    .filter((field) => isFieldVisible(field, values))
                    .map((field) => (
                      <FieldRenderer
                        key={field.key}
                        field={field}
                        id={`logs-${group.key}-${field.key}`}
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
          </>
        )}
      </section>

      <CleanupSection canManage={canManage} />
    </div>
  );
}

/** Purge by cutoff, mirroring new-api's history-log cleanup, with a dry-run preview first. */
function CleanupSection({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const toast = useAppToast();

  const [category, setCategory] = useState("operation");
  const [date, setDate] = useState<Date>(() => daysAgo(30));
  const [time, setTime] = useState("00:00");
  const [preview, setPreview] = useState<{ deleted: number; batches: number; signature: string } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const before = toFilterTime(date, time);
  const signature = `${category}|${before}`;
  const previewFresh = preview?.signature === signature;

  function setCutoffDays(days: number) {
    setDate(daysAgo(days));
  }

  async function runPreview() {
    setPreviewError(null);
    try {
      const res = await opsApi.cleanupLogs({ category, before, dry_run: true });
      setPreview({ deleted: res.data.deleted, batches: res.data.batches, signature });
    } catch (error) {
      setPreviewError(apiErrorMessage(error));
      throw error;
    }
  }

  async function runCleanup() {
    await toast.promise(opsApi.cleanupLogs({ category, before, dry_run: false }), {
      loading: "正在清理日志",
      success: (res) => res.message || "日志已清理",
      successDescription: (res) =>
        `已删除 ${res.data.deleted.toLocaleString("zh-CN")} 条${categoryLabel}，分 ${res.data.batches} 批。`,
      // 失败由 ConfirmMorph 就地显示，不再叠一条错误 toast。
      silentError: true,
    });
    setPreview(null);
    queryClient.invalidateQueries({ queryKey: ["ops-logs"] });
    queryClient.invalidateQueries({ queryKey: ["ops-log-statistics"] });
  }

  const categoryLabel = CLEANUP_CATEGORIES.find((c) => c.value === category)?.label ?? category;

  return (
    <section>
      <h2 className="ops-section-title">清理历史日志</h2>
      <p className="ops-section-desc">
        按截止时间分批删除操作日志或安全事件。先预览受影响条数，确认后再执行。资金审计与运行日志不在清理范围内。
      </p>

      {!canManage ? (
        <Alert tone="info" title="需要维护权限">
          你的角色没有「维护与清理日志」权限（ops.logs.cleanup），清理表单只读。
        </Alert>
      ) : null}

      <div className="form-group">
        <div className="form-row">
          <div>
            <p className="form-row-label">清理分类</p>
            <p className="form-row-help">只允许操作日志与安全事件。</p>
          </div>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <SegmentedControl
              options={CLEANUP_CATEGORIES.map((c) => ({ value: c.value, label: c.label }))}
              value={category}
              onValueChange={(value) => {
                setCategory(value);
              }}
              label="清理分类"
            />
          </div>
        </div>

        <div className="form-row">
          <div>
            <p className="form-row-label">删除此时间之前</p>
            <p className="form-row-help">早于该时刻的{categoryLabel}会被删除。</p>
          </div>
          <div className="row" style={{ justifyContent: "flex-end", flexWrap: "wrap" }}>
            <DatePicker
              label="截止日期"
              value={date}
              onChange={(next) => {
                if (next) setDate(next);
              }}
              maxDate={new Date()}
              locale="zh-CN"
              format={{ year: "numeric", month: "2-digit", day: "2-digit" }}
            />
            <TimePicker
              label="截止时间"
              value={time}
              onChange={(next) => {
                setTime(next);
              }}
              format="24h"
              minuteStep={1}
            />
          </div>
        </div>

        <div className="form-row">
          <div>
            <p className="form-row-label">快捷截止</p>
            <p className="form-row-help">按今天往前推。</p>
          </div>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Button variant="ghost" size="sm" onClick={() => setCutoffDays(1)}>
              24 小时前
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setCutoffDays(7)}>
              7 天前
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setCutoffDays(30)}>
              30 天前
            </Button>
          </div>
        </div>

        <div className="form-row">
          <div>
            <p className="form-row-label">预览与执行</p>
            <p className="form-row-help">预览只统计，不删除任何数据。</p>
          </div>
          <div className="row" style={{ justifyContent: "flex-end", flexWrap: "wrap" }}>
            <ActionButton
              label="预览"
              pendingLabel="统计中"
              successLabel="已预览"
              onAction={runPreview}
              onActionError={(error) => setPreviewError(apiErrorMessage(error))}
              disabled={!canManage}
            />
            <ConfirmMorph
              label="清理"
              prompt={
                previewFresh
                  ? `删除 ${preview!.deleted.toLocaleString("zh-CN")} 条${categoryLabel}？`
                  : `删除 ${before} 之前的${categoryLabel}？`
              }
              confirmLabel="清理"
              pendingLabel="清理中"
              doneLabel="已清理"
              errorLabel="清理失败"
              tone="danger"
              confirmMode="hold"
              onConfirm={runCleanup}
              disabled={!canManage}
            />
          </div>
        </div>
      </div>

      {previewError ? (
        <div style={{ marginTop: "var(--space-3)" }}>
          <Alert tone="danger" title="预览失败" onDismiss={() => setPreviewError(null)}>
            {previewError}
          </Alert>
        </div>
      ) : null}

      {previewFresh ? (
        <div style={{ marginTop: "var(--space-3)" }}>
          <Alert tone={preview!.deleted > 0 ? "warning" : "info"} title="预览结果">
            {preview!.deleted > 0
              ? `将删除 ${preview!.deleted.toLocaleString("zh-CN")} 条，分 ${preview!.batches} 批处理。`
              : "该截止时间之前没有可清理的记录。"}
          </Alert>
        </div>
      ) : null}

    </section>
  );
}
