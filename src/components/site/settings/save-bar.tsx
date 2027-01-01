"use client";

import { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { Button } from "@/components/uiora/button/button";
import styles from "./settings.module.css";

/**
 * 设置页的底部保存条。
 *
 * 只在有未保存改动时出现，计数由调用方给出（它才知道哪些字段算一项）。
 * 支持 Cmd/Ctrl+S：设置页是桌面场景，表单填到一半去点按钮是多余动作。
 *
 * 保存的反馈就是「保存条消失」加上调用方自己的行内提示，不再弹 toast：
 * 这是前景操作，结果应该留在发起的位置。
 */
export function SaveBar({
  count,
  saving = false,
  saveLabel = "保存更改",
  onSave,
  onDiscard,
}: {
  /** 未保存的改动数；0 时不渲染。 */
  count: number;
  saving?: boolean;
  saveLabel?: string;
  onSave: () => void;
  onDiscard: () => void;
}) {
  const reduce = useReducedMotion() ?? false;
  const visible = count > 0;

  useEffect(() => {
    if (!visible) return;
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        onSave();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, onSave]);

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          className={styles.saveBarLayer}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
          transition={{ duration: reduce ? 0 : 0.18, ease: [0.2, 0, 0, 1] }}
        >
          <div className={styles.saveBar} role="region" aria-label="未保存的更改">
            <p className={styles.saveBarText} role="status">
              {count} 项更改未保存
              <kbd className={styles.saveHint}>Ctrl/⌘ S</kbd>
            </p>
            <div className={styles.saveBarActions}>
              <Button variant="ghost" size="sm" disabled={saving} onClick={onDiscard}>
                放弃
              </Button>
              <Button size="sm" loading={saving} onClick={onSave}>
                {saveLabel}
              </Button>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export default SaveBar;
