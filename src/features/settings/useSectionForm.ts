"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { settingsApi } from "@/lib/api";
import { ApiError } from "@/lib/api/client";
import type { SectionPayload } from "@/lib/api/types";
import { CLEAR_SECRET } from "./fields/SecretField";
import { useSavedFlash } from "@/lib/admin/use-saved-flash";

interface SectionFormState {
  payload: SectionPayload | null;
  values: Record<string, unknown>;
  dirty: boolean;
  loading: boolean;
  saving: boolean;
  error: string | null;
  /** 保存成功但衍生动作失败（例如听书驱动重建失败）时的提醒。 */
  notice: string | null;
  fieldErrors: Record<string, string>;
  /** 保存成功后短暂为 true，用于在保存栏显示「已保存」。 */
  savedJustNow: boolean;
  setValue: (key: string, value: unknown) => void;
  save: () => Promise<void>;
  discard: () => void;
  reload: () => void;
}

function toSnapshot(values: Record<string, unknown>): string {
  return JSON.stringify(values);
}

/**
 * Load, edit and save one settings section.
 *
 * Secrets arrive masked as "***". A cleared secret is sent as a sentinel in the
 * data map; on save we lift those into `__clear_secrets` and drop them from the
 * payload, which is the contract the Go handler expects.
 */
export function useSectionForm(domain: string, section: string): SectionFormState {
  const [payload, setPayload] = useState<SectionPayload | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [baseline, setBaseline] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [savedJustNow, flashSaved] = useSavedFlash();
  const [reloadToken, setReloadToken] = useState(0);

  // 加载态由初始 state（true）承担；reload() 时在事件里重置，
  // effect 内只做异步请求，避免同步 setState 触发级联渲染。
  useEffect(() => {
    let cancelled = false;
    settingsApi
      .getSection(domain, section)
      .then((res) => {
        if (cancelled) return;
        setPayload(res.data);
        setValues(res.data.data ?? {});
        setBaseline(toSnapshot(res.data.data ?? {}));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : "加载设置失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [domain, section, reloadToken]);

  const setValue = useCallback((key: string, value: unknown) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const dirty = useMemo(() => toSnapshot(values) !== baseline, [values, baseline]);

  const save = useCallback(async () => {
    if (!payload) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    setFieldErrors({});

    const data: Record<string, unknown> = {};
    const clearSecrets: string[] = [];
    for (const [key, value] of Object.entries(values)) {
      if (value === CLEAR_SECRET) {
        clearSecrets.push(key);
        continue;
      }
      data[key] = value;
    }

    try {
      const res = await settingsApi.saveSection(
        domain,
        section,
        { ...data, __clear_secrets: clearSecrets } as Record<string, unknown>,
        payload.payload.version,
      );
      const next = (res.data?.data ?? data) as Record<string, unknown>;
      setValues(next);
      setBaseline(toSnapshot(next));
      // 驱动重建失败时后端仍返回 success，只在这里多带一个原因；
      // 不提示的话，页面看起来「已保存」，实际还在用旧配置。
      const warning = res.data?.tts_error || res.data?.storage_error;
      if (warning) setNotice(warning);
      flashSaved();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        const details = err.details ?? {};
        const field = details.field;
        if (typeof field === "string") setFieldErrors({ [field]: err.message });
      } else {
        setError("保存失败");
      }
    } finally {
      setSaving(false);
    }
  }, [domain, section, payload, values, flashSaved]);

  const discard = useCallback(() => {
    setValues(JSON.parse(baseline) as Record<string, unknown>);
    setFieldErrors({});
    setError(null);
    setNotice(null);
  }, [baseline]);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setNotice(null);
    setReloadToken((n) => n + 1);
  }, []);

  return {
    payload,
    values,
    dirty,
    loading,
    saving,
    error,
    notice,
    fieldErrors,
    savedJustNow,
    setValue,
    save,
    discard,
    reload,
  };
}
