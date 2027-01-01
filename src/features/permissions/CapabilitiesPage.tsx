"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { permissionsApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import { PageHeader } from "@/components/admin/PageHeader";
import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { Switch } from "@/components/uiora/switch/switch";
import { useSavedFlash } from "@/lib/admin/use-saved-flash";

interface CapColumn {
  key: string;
  label: string;
}

interface CapItem {
  cap_id: string;
  label: string;
  visible_columns: string[];
  values: Record<string, unknown>;
}

interface CapGroup {
  key: string;
  title: string;
  items: CapItem[];
}

interface CapabilitiesPayload {
  definitions: unknown;
  columns: CapColumn[];
  user_caps: Record<string, Record<string, unknown>>;
  groups: CapGroup[];
}

const NUMERIC_COLUMNS = new Set(["level", "vip"]);

/**
 * The threshold columns (`level`, `vip`) hold a minimum value, where -1 means
 * the column does not apply. A switch reads them as "any value" (0) or "no one"
 * (-1), which is the on/off view the matrix is edited from.
 */
function isOn(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value >= 0;
  return Boolean(value);
}

function toStored(column: string, on: boolean): unknown {
  if (NUMERIC_COLUMNS.has(column)) return on ? 0 : -1;
  return on;
}

export default function CapabilitiesPage() {
  const queryClient = useQueryClient();
  // 编辑缓冲：保存后以服务端返回为准，因此需要显式写入 state。
  // 初始值在渲染期从 payload 推导（见下方 matrix/baseline），不再用 effect 同步——
  // 那会在挂载时触发一次级联渲染。
  const [draft, setDraft] = useState<Record<string, Record<string, unknown>> | null>(null);
  const [savedBaseline, setSavedBaseline] = useState<string | null>(null);
  const [saveError, setSaveError] = useState("");
  const [savedJustNow, flashSaved] = useSavedFlash();

  const caps = useQuery({
    queryKey: ["capabilities"],
    queryFn: () => permissionsApi.getCapabilities(),
    // A refetch replaces the payload and would reset the edit buffer, so the
    // matrix only reloads on mount and after an explicit save.
    refetchOnWindowFocus: false,
    staleTime: Number.POSITIVE_INFINITY,
  });

  const payload = caps.data?.data as CapabilitiesPayload | undefined;

  const serverMatrix = useMemo(() => {
    const next: Record<string, Record<string, unknown>> = {};
    for (const group of payload?.groups ?? []) {
      for (const item of group.items ?? []) {
        next[item.cap_id] = { ...(item.values ?? {}) };
      }
    }
    return next;
  }, [payload]);

  const matrix = draft ?? serverMatrix;
  const baseline = savedBaseline ?? JSON.stringify(serverMatrix);

  const save = useMutation({
    mutationFn: (userCaps: Record<string, Record<string, unknown>>) =>
      permissionsApi.saveCapabilities({ user_caps: userCaps }),
    onSuccess: () => {
      setSaveError("");
      setSavedBaseline(JSON.stringify(matrix));
      flashSaved();
      void queryClient.invalidateQueries({ queryKey: ["capabilities"] });
    },
    onError: (err) => setSaveError(apiErrorMessage(err)),
  });

  const dirty = useMemo(() => JSON.stringify(matrix) !== baseline, [matrix, baseline]);

  function setValue(capId: string, column: string, value: unknown) {
    setDraft((prev) => {
      const base = prev ?? serverMatrix;
      return { ...base, [capId]: { ...(base[capId] ?? {}), [column]: value } };
    });
  }

  const columns = payload?.columns ?? [];

  return (
    <>
      <PageHeader title="基本权限" description="配置用户治理、投稿与评论等能力项的角色开关。" />

      {caps.isLoading ? (
        <div className="stack">
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} lines={4} label="正在载入权限矩阵" />
          ))}
        </div>
      ) : caps.isError ? (
        <Alert tone="danger" title="加载失败">
          <span className="row">
            <span>{apiErrorMessage(caps.error)}</span>
            <Button variant="secondary" size="sm" onClick={() => caps.refetch()}>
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

          {(payload?.groups ?? []).map((group) => (
            <section key={group.key} className="form-section">
              <h2>{group.title}</h2>
              <div className="form-group">
                {group.items.map((item) => (
                  <div key={item.cap_id} className="form-row">
                    <div>
                      <p className="form-row-label">{item.label}</p>
                      <p className="form-row-help">{item.cap_id}</p>
                    </div>
                    <div
                      className="row"
                      style={{ flexWrap: "wrap", justifyContent: "flex-end", gap: "var(--space-3)" }}
                    >
                      {columns
                        .filter((column) => item.visible_columns.includes(column.key))
                        .map((column) => (
                          <div key={column.key} className="stack" style={{ gap: "var(--space-1)" }}>
                            <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
                              {column.label}
                            </span>
                            <Switch
                              aria-label={`${item.label} · ${column.label}`}
                              checked={isOn(matrix[item.cap_id]?.[column.key])}
                              onCheckedChange={(checked) =>
                                setValue(item.cap_id, column.key, toStored(column.key, checked))
                              }
                            />
                          </div>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}

          {dirty ? (
            <div className="save-bar">
              <span className="save-bar-text">有未保存的更改</span>
              <Button
                variant="ghost"
                disabled={save.isPending}
                onClick={() => {
                  // 放弃更改 = 回到已保存的快照：清掉草稿即可，matrix 会回落到 serverMatrix
                  // 或最近一次保存后的基线。
                  setDraft(null);
                  setSavedBaseline(null);
                  setSaveError("");
                }}
              >
                放弃更改
              </Button>
              <Button onClick={() => save.mutate(matrix)} loading={save.isPending}>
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
    </>
  );
}
