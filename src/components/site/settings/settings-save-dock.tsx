"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check } from "lucide-react";

import { Button } from "@/components/uiora/button/button";
import { Kbd } from "@/components/uiora/kbd/kbd";
import styles from "./settings-save-dock.module.css";

export function SettingsSaveDock({
  count,
  saving,
  saved,
  onSavedDismiss,
  saveLabel = "保存更改",
  savedLabel = "设置已保存",
  onSave,
  onDiscard,
  resetLabel,
  onReset,
}: {
  count: number;
  saving: boolean;
  saved: boolean;
  onSavedDismiss?: () => void;
  saveLabel?: string;
  savedLabel?: string;
  onSave: () => void;
  onDiscard: () => void;
  resetLabel?: string;
  onReset?: () => void;
}) {
  const reduceMotion = useReducedMotion() ?? false;
  const visible = count > 0 || saving || saved;

  function save() {
    if (!saving && count > 0) onSave();
  }

  return (
    <>
      <AnimatePresence>
        {visible ? (
          <motion.div
            className={styles.layer}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.97 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { type: "spring", visualDuration: 0.28, bounce: 0.14 }
            }
          >
            <div className={styles.dock} role="region" aria-label="未保存的设置">
              <AnimatePresence mode="wait" initial={false}>
                {saved && count === 0 ? (
                  <motion.div
                    key="saved"
                    className={styles.saved}
                    initial={reduceMotion ? false : { opacity: 0 }}
                    animate={reduceMotion ? { opacity: 1 } : { opacity: [1, 1, 0] }}
                    exit={{ opacity: 0 }}
                    transition={
                      reduceMotion
                        ? { duration: 2.2 }
                        : { duration: 2.2, times: [0, 0.88, 1] }
                    }
                    onAnimationComplete={onSavedDismiss}
                  >
                    <Check size={16} strokeWidth={2} aria-hidden="true" />
                    {savedLabel}
                  </motion.div>
                ) : (
                  <motion.div
                    key="edit"
                    className={styles.edit}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                  >
                    <span className={styles.count}>{count} 项更改未保存</span>
                    {onReset && resetLabel ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={saving}
                        onClick={onReset}
                      >
                        {resetLabel}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={saving || count === 0}
                      onClick={onDiscard}
                    >
                      放弃更改
                    </Button>
                    <span className={styles.shortcut}>
                      <Kbd keys="mod+s" size="sm" listen onTrigger={save} />
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      loading={saving}
                      disabled={count === 0 && !saving}
                      onClick={save}
                    >
                      {saveLabel}
                    </Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      <p className={styles.srOnly} role="status" aria-live="polite">
        {saving ? "正在保存设置" : saved ? savedLabel : count > 0 ? `${count} 项更改未保存` : ""}
      </p>
    </>
  );
}
