"use client";

import { useId, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { SegmentedControl } from "@/components/uiora/segmented-control/segmented-control";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { Slider } from "@/components/uiora/slider/slider";
import { Switch } from "@/components/uiora/switch/switch";
import { siteReaderApi } from "@/lib/api/site";
import {
  READER_PREFS_DEFAULT,
  cacheReaderPrefs,
  normalizePrefs,
  type ReaderFont,
  type ReaderPrefs,
  type ReaderTheme,
} from "../reader/reader-prefs";
import { SettingsSaveDock } from "./settings-save-dock";
import styles from "./settings.module.css";

/**
 * 阅读偏好：字号、行高、页宽、字体、主题与三个开关。
 *
 * 与阅读器抽屉共用同一份定义（normalizePrefs / READER_PREFS_DEFAULT）：
 * 设置页写进去的快照，阅读器下一次打开会按同一套规则读回并校验。
 *
 * 保存是一次显式动作，不是每次拖动都写云端：滑杆在拖动过程中会连续触发，
 * 逐次 PUT 既浪费请求，也会让「已保存」的含义变得模糊。保存成功时同步写
 * 本机缓存，切回阅读器立即生效。
 */
export function ReadingPrefsForm() {
  const query = useQuery({
    queryKey: ["reader-prefs"],
    queryFn: () => siteReaderApi.getPrefs(),
    retry: false,
  });

  if (query.isPending) {
    return <Skeleton lines={5} label="正在载入阅读偏好" />;
  }

  if (query.isError) {
    return (
      <Alert tone="danger" title="无法读取阅读偏好">
        检查网络后重试。阅读器里的设置不会因此丢失。
      </Alert>
    );
  }

  return <ReadingPrefsEditor initial={normalizePrefs(query.data?.prefs)} />;
}

const FONTS = [
  { value: "serif", label: "宋体" },
  { value: "sans", label: "黑体" },
];

const THEMES = [
  { value: "paper", label: "纸白" },
  { value: "plain", label: "纯白" },
  { value: "night", label: "夜间" },
];

const TOGGLES = [
  { key: "indent", title: "段首缩进", hint: "每段开头空两字，适合纸书排版习惯。" },
  { key: "bubbles", title: "段评角标", hint: "在段落旁显示段评数量；关掉后仍可从右键菜单进入。" },
  { key: "autoNext", title: "自动下一章", hint: "有声播放结束后自动进入下一章。" },
] as const;

function countChanges(a: ReaderPrefs, b: ReaderPrefs) {
  return (Object.keys(a) as (keyof ReaderPrefs)[]).filter((key) => a[key] !== b[key]).length;
}

function ReadingPrefsEditor({ initial }: { initial: ReaderPrefs }) {
  const id = useId();
  const [prefs, setPrefs] = useState<ReaderPrefs>(initial);
  const [baseline, setBaseline] = useState<ReaderPrefs>(initial);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const changes = countChanges(prefs, baseline);

  const save = useMutation({
    mutationFn: (next: ReaderPrefs) =>
      siteReaderApi.savePrefs(next as unknown as Record<string, unknown>),
    onSuccess: (_res, next) => {
      cacheReaderPrefs(next);
      setBaseline(next);
      setError("");
      setSaved(true);
    },
    onError: (err) => {
      setSaved(false);
      setError(err instanceof Error ? err.message : "保存失败，请稍后重试");
    },
  });

  function update(patch: Partial<ReaderPrefs>) {
    setPrefs((current) => ({ ...current, ...patch }));
    setError("");
    setSaved(false);
  }

  function submit() {
    if (changes === 0 || save.isPending) return;
    setSaved(false);
    setError("");
    save.mutate(prefs);
  }

  function discard() {
    setPrefs({ ...baseline });
    setError("");
    setSaved(false);
  }

  function reset() {
    setPrefs({ ...READER_PREFS_DEFAULT });
    setError("");
    setSaved(false);
  }

  return (
    <div className={styles.section}>
      <div className={styles.stack}>
        <div
          id="reading-font-size"
          className={styles.controlBlock}
          data-dirty={prefs.fontSize !== baseline.fontSize || undefined}
        >
          <Slider
            label="字号"
            min={15}
            max={26}
            step={1}
            value={prefs.fontSize}
            format={(value) => `${value}px`}
            onValueChange={(value) => update({ fontSize: value })}
          />
        </div>
        <div
          id="reading-line-height"
          className={styles.controlBlock}
          data-dirty={prefs.lineHeight !== baseline.lineHeight || undefined}
        >
          <Slider
            label="行高"
            min={1.5}
            max={2.6}
            step={0.05}
            value={prefs.lineHeight}
            format={(value) => value.toFixed(2)}
            onValueChange={(value) => update({ lineHeight: value })}
          />
        </div>
        <div
          id="reading-measure"
          className={styles.controlBlock}
          data-dirty={prefs.measure !== baseline.measure || undefined}
        >
          <Slider
            label="栏宽"
            min={560}
            max={980}
            step={20}
            value={prefs.measure}
            format={(value) => `${value}px`}
            onValueChange={(value) => update({ measure: value })}
          />
        </div>
        <div
          id="reading-font"
          className={styles.controlBlock}
          data-dirty={prefs.font !== baseline.font || undefined}
        >
          <SegmentedControl
            label="字体"
            options={FONTS}
            value={prefs.font}
            onValueChange={(value) => update({ font: value as ReaderFont })}
          />
        </div>
        <div
          id="reading-theme"
          className={styles.controlBlock}
          data-dirty={prefs.theme !== baseline.theme || undefined}
        >
          <SegmentedControl
            label="主题"
            options={THEMES}
            value={prefs.theme}
            onValueChange={(value) => update({ theme: value as ReaderTheme })}
          />
        </div>
      </div>

      <div className={styles.group}>
        {TOGGLES.map((item) => {
          const dirty = prefs[item.key] !== baseline[item.key];
          return (
            <div
              key={item.key}
              id={`reading-${item.key}`}
              className={styles.row}
              data-dirty={dirty || undefined}
            >
              <div className={styles.rowText}>
                <span id={`${id}-${item.key}`} className={styles.rowTitle}>
                  {item.title}
                </span>
                <span id={`${id}-${item.key}-hint`} className={styles.rowHint}>
                  {item.hint}
                </span>
              </div>
              <Switch
                aria-labelledby={`${id}-${item.key}`}
                aria-describedby={`${id}-${item.key}-hint`}
                checked={prefs[item.key]}
                onCheckedChange={(on) =>
                  update({ [item.key]: on } as Partial<ReaderPrefs>)
                }
              />
            </div>
          );
        })}
      </div>

      {error ? (
        <Alert tone="danger" title="偏好未保存">
          {error}
        </Alert>
      ) : null}

      <SettingsSaveDock
        count={changes}
        saving={save.isPending}
        saved={saved}
        onSavedDismiss={() => setSaved(false)}
        saveLabel="保存偏好"
        savedLabel="阅读偏好已保存"
        resetLabel="恢复默认"
        onReset={reset}
        onSave={submit}
        onDiscard={discard}
      />
    </div>
  );
}

export default ReadingPrefsForm;
