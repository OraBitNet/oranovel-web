"use client";

import { useEffect, useState } from "react";

/**
 * 是否窄屏。
 *
 * 首帧返回 false（服务端渲染时没有 matchMedia），挂载后立刻校正。
 * 只用在「布局形态」上（抽屉方向、工具条精简），不用于内容可见性 ——
 * 那类判断交给 CSS，避免首帧闪烁。
 */
export function useNarrow(breakpoint = 1024): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [breakpoint]);
  return narrow;
}
