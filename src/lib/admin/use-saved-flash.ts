import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 「保存成功后短暂显示已保存」。
 *
 * 旧代码用 `savedAt = Date.now()` + 渲染期 `Date.now() - savedAt < 2000` 判断，
 * React 19 的 purity 规则会拒绝在渲染期间读取时间（服务端与客户端会给出
 * 不同的结果，破坏水合）。改成布尔标记 + 定时器清零，语义相同且是纯渲染。
 */
export function useSavedFlash(durationMs = 2000) {
  const [saved, setSaved] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = useCallback(() => {
    setSaved(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaved(false), durationMs);
  }, [durationMs]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return [saved, flash] as const;
}
