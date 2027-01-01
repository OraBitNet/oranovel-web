"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { settingsApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { NumberField } from "@/components/uiora/number-field/number-field";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { Switch } from "@/components/uiora/switch/switch";
import { useSavedFlash } from "@/lib/admin/use-saved-flash";

interface ThresholdRow {
  level: number;
  value: number;
}

const DEFAULT_MAX_LEVEL = 10;
const MIN_LEVEL = 1;
const MAX_LEVEL = 30;

const LOWER_BOUND = 0;
const UPPER_BOUND = 1_000_000;

/** 旧版默认阈值公式：第 N 级需要 (N-1)*500*N 经验。 */
function defaultThreshold(level: number): number {
  return (level - 1) * 500 * level;
}

/**
 * 把 "2:500\n3:1500" 解析成行。
 *
 * 非法的行被忽略；补齐到 maxLevel 行，缺省位置按默认公式填。第 1 级固定为 0，
 * 永远不写回序列化结果。
 */
function parseThresholds(raw: unknown, maxLevel: number): ThresholdRow[] {
  const byLevel = new Map<number, number>();
  if (typeof raw === "string") {
    for (const line of raw.split("\n")) {
      const [left, right] = line.split(":");
      if (left === undefined || right === undefined) continue;
      const level = Number(left.trim());
      const value = Number(right.trim());
      if (!Number.isFinite(level) || !Number.isFinite(value)) continue;
      if (level < 2 || level > MAX_LEVEL || value < 0) continue;
      byLevel.set(level, Math.trunc(value));
    }
  }
  const rows: ThresholdRow[] = [];
  let last = 0;
  for (let level = 2; level <= maxLevel; level += 1) {
    const value = Math.max(byLevel.get(level) ?? defaultThreshold(level), last);
    rows.push({ level, value });
    last = value;
  }
  return rows;
}

/** 序列化回服务器期望的 "等级:经验" 文本。 */
function serializeThresholds(rows: ThresholdRow[]): string {
  return rows.map((row) => `${row.level}:${row.value}`).join("\n");
}

/** 严格递增：每一行都必须大于上一行，否则升级永远卡住。 */
function validateRows(rows: ThresholdRow[]): string | null {
  let last = 0;
  for (const row of rows) {
    if (row.value <= last) {
      return `Lv.${row.level} 的经验必须大于上一级（当前 ${row.value}）`;
    }
    last = row.value;
  }
  return null;
}

interface LevelRulesPanelProps {
  /** 普通运营只有 levels.view，保存接口要 settings.edit；没有就只读。 */
  canEdit: boolean;
}

/**
 * 用户等级规则面板。
 *
 * 阈值刻意做成逐行编辑器，而不是一段 "2:500" 文本：这是后台里最容易被误配的
 * 一处，行内校验能当场指出第一处递减。存储格式保持文本，与 level.ParseThresholds
 * 一致，不需要数据迁移。
 */
export function LevelRulesPanel({ canEdit }: LevelRulesPanelProps) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [version, setVersion] = useState("");

  const [enabled, setEnabled] = useState(true);
  const [autoUpgrade, setAutoUpgrade] = useState(true);
  const [maxLevel, setMaxLevel] = useState(DEFAULT_MAX_LEVEL);
  const [dailyExpCap, setDailyExpCap] = useState(100);
  const [dailyPointsCap, setDailyPointsCap] = useState(100);
  const [rows, setRows] = useState<ThresholdRow[]>([]);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedJustNow, flashSaved] = useSavedFlash();

  // load 只做异步部分：同步的 setLoading 放在 reload 事件里，避免 effect
  // 内同步 setState 造成级联渲染。
  const load = useCallback(() => {
    let cancelled = false;
    settingsApi
      .getSection("users", "level")
      .then((res) => {
        if (cancelled) return;
        const data = res.data.data;
        const nextMax = Number(data.max_level ?? DEFAULT_MAX_LEVEL) || DEFAULT_MAX_LEVEL;
        setEnabled(Boolean(data.enabled ?? true));
        setAutoUpgrade(Boolean(data.auto_upgrade ?? true));
        setMaxLevel(Math.min(Math.max(nextMax, MIN_LEVEL), MAX_LEVEL));
        setDailyExpCap(Number(data.daily_exp_cap ?? 100));
        setDailyPointsCap(Number(data.daily_points_cap ?? 100));
        setRows(parseThresholds(data.thresholds, Math.min(Math.max(nextMax, MIN_LEVEL), MAX_LEVEL)));
        setVersion(res.data.payload.version);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(apiErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => load(), [load]);

  // 页面级加载态由初始 state 决定（true），成功后由 load 内的异步回调置 false；
  // 不再在 effect 里同步 setLoading，避免级联渲染。
  

  // max_level 变化时，行数跟着增减：调小截断，调大按默认公式补齐。
  const changeMaxLevel = useCallback((next: number) => {
    const clamped = Math.min(Math.max(next, MIN_LEVEL), MAX_LEVEL);
    setMaxLevel(clamped);
    setRows((prev) => {
      const kept = prev.filter((row) => row.level <= clamped);
      let last = kept.length > 0 ? kept[kept.length - 1].value : 0;
      for (let level = kept.length + 2; level <= clamped; level += 1) {
        const value = Math.max(defaultThreshold(level), last);
        kept.push({ level, value });
        last = value;
      }
      return kept;
    });
  }, []);

  const setRowValue = useCallback((level: number, value: number) => {
    setRows((prev) => prev.map((row) => (row.level === level ? { ...row, value } : row)));
  }, []);

  const removeRow = useCallback((level: number) => {
    setRows((prev) => prev.filter((row) => row.level !== level));
    setMaxLevel((prev) => Math.max(MIN_LEVEL, Math.min(prev, level - 1)));
  }, []);

  const addRow = useCallback(() => {
    setRows((prev) => {
      if (prev.length + 1 >= MAX_LEVEL) return prev;
      const level = prev.length + 2;
      const last = prev.length > 0 ? prev[prev.length - 1].value : 0;
      return [...prev, { level, value: Math.max(defaultThreshold(level), last) }];
    });
    setMaxLevel((prev) => Math.min(MAX_LEVEL, Math.max(prev, rows.length + 2)));
  }, [rows.length]);

  const validationError = useMemo(() => validateRows(rows), [rows]);

  const save = useCallback(async () => {
    if (validationError || !canEdit) return;
    setSaving(true);
    setSaveError(null);
    try {
      await settingsApi.saveSection(
        "users",
        "level",
        {
          enabled,
          auto_upgrade: autoUpgrade,
          max_level: maxLevel,
          daily_exp_cap: dailyExpCap,
          daily_points_cap: dailyPointsCap,
          thresholds: serializeThresholds(rows),
        },
        version,
      );
      flashSaved();
    } catch (err) {
      setSaveError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }, [
    flashSaved,
    autoUpgrade,
    canEdit,
    dailyExpCap,
    dailyPointsCap,
    enabled,
    maxLevel,
    rows,
    validationError,
    version,
  ]);


  if (loading) {
    return (
      <div className="stack">
        {[0, 1].map((i) => (
          <Skeleton key={i} lines={4} label="正在载入等级规则" />
        ))}
      </div>
    );
  }

  if (loadError) {
    return (
      <Alert tone="danger" title="加载失败">
        <span className="row">
          <span>{loadError}</span>
          <Button variant="secondary" size="sm" onClick={load}>
            重试
          </Button>
        </span>
      </Alert>
    );
  }

  return (
    <div className="stack">
      <section className="form-section">
        <h2>等级规则</h2>
        <div className="form-group">
          <div className="form-row">
            <div>
              <p className="form-row-label">启用用户等级</p>
              <p className="form-row-help">关闭后不再发放经验与勋章。</p>
            </div>
            <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="启用用户等级" disabled={!canEdit} />
          </div>
          <div className="form-row">
            <div>
              <p className="form-row-label">自动升级</p>
              <p className="form-row-help">关闭后经验照常累加，但等级只能由后台调整。</p>
            </div>
            <Switch checked={autoUpgrade} onCheckedChange={setAutoUpgrade} aria-label="自动升级" disabled={!canEdit} />
          </div>
          <div className="form-row">
            <div>
              <p className="form-row-label">最高等级</p>
              <p className="form-row-help">调小不会让已经升级的用户降级，只影响之后的升级。</p>
            </div>
            <div style={{ width: 180 }}>
              <NumberField
                label="最高等级"
                min={MIN_LEVEL}
                max={MAX_LEVEL}
                step={1}
                value={maxLevel}
                onValueChange={changeMaxLevel}
                disabled={!canEdit}
              />
            </div>
          </div>
          <div className="form-row">
            <div>
              <p className="form-row-label">每日经验上限</p>
              <p className="form-row-help">0 表示不限。</p>
            </div>
            <div style={{ width: 180 }}>
              <NumberField
                label="每日经验上限"
                min={0}
                max={UPPER_BOUND}
                step={1}
                value={dailyExpCap}
                onValueChange={setDailyExpCap}
                disabled={!canEdit}
              />
            </div>
          </div>
          <div className="form-row">
            <div>
              <p className="form-row-label">每日积分上限</p>
              <p className="form-row-help">0 表示不限。</p>
            </div>
            <div style={{ width: 180 }}>
              <NumberField
                label="每日积分上限"
                min={0}
                max={UPPER_BOUND}
                step={1}
                value={dailyPointsCap}
                onValueChange={setDailyPointsCap}
                disabled={!canEdit}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="form-section">
        <h2>等级经验阈值</h2>
        <p className="form-section-desc">升到该等级所需的累计经验。每一级必须大于上一级。</p>
        <div className="form-group">
          <div className="form-row">
            <span className="form-row-label">Lv.1</span>
            <span className="muted num">0（起始等级）</span>
          </div>
          {rows.map((row) => (
            <div className="form-row" key={row.level}>
              <div style={{ width: 220 }}>
                <NumberField
                  label={`Lv.${row.level} 经验`}
                  min={LOWER_BOUND}
                  max={UPPER_BOUND * 100}
                  step={100}
                  value={row.value}
                  onValueChange={(next) => setRowValue(row.level, next)}
                  disabled={!canEdit}
                />
              </div>
              {canEdit ? (
                <Button variant="ghost" size="sm" onClick={() => removeRow(row.level)}>
                  移除
                </Button>
              ) : null}
            </div>
          ))}
        </div>
        {validationError ? (
          <div style={{ marginTop: "var(--space-4)" }}>
            <Alert tone="danger" title="阈值顺序有误">
              {validationError}
            </Alert>
          </div>
        ) : null}
        {canEdit && rows.length + 1 < MAX_LEVEL ? (
          <div style={{ marginTop: "var(--space-4)" }}>
            <Button variant="secondary" size="sm" onClick={addRow}>
              添加一级
            </Button>
          </div>
        ) : null}
      </section>

      {saveError ? <Alert tone="danger" title="保存失败">{saveError}</Alert> : null}

      {canEdit ? (
        <div className="save-bar">
          <span className="save-bar-text">{savedJustNow ? "已保存" : "修改后需保存"}</span>
          <Button onClick={save} loading={saving} disabled={Boolean(validationError)}>
            {savedJustNow ? "已保存" : "保存规则"}
          </Button>
        </div>
      ) : (
        <p className="form-row-help">你没有修改设置的权限，这里仅作查看。</p>
      )}
    </div>
  );
}
