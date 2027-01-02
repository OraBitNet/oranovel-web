"use client";

import { useId, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

import { ActionButton } from "@/components/uiora/action-button/action-button";
import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Kbd } from "@/components/uiora/kbd/kbd";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { Switch } from "@/components/uiora/switch/switch";
import { ApiError } from "@/lib/api/client";
import { siteAccountApi, type NotificationPrefs } from "@/lib/api/site";
import styles from "./settings.module.css";

/**
 * 通知偏好：收哪些站内信、要不要同时发邮件。
 *
 * 与个人资料一样先形成草稿：几个开关一起调整时，逐次提交会让中间状态也
 * 生效，读到一半的通知就发出去了。一次保存只写一份完整快照。
 *
 * 只列白名单里的四类：交易结算、内容处置与签约合同的通知不可关闭，关掉
 * 不会让事情不发生，只会让用户错过。
 */
const CATEGORIES = [
  { key: "system", title: "系统公告", hint: "站点维护、规则变更与运营公告。" },
  { key: "forum_reply", title: "回复提醒", hint: "有人回复你发布在书友圈的主题或楼层。" },
  { key: "forum_mention", title: "提及提醒", hint: "有人在帖子或段评里 @ 你。" },
  { key: "level_up", title: "等级变化", hint: "读者等级升级或获得勋章。" },
] as const;

const DEFAULT_TYPES: Record<string, boolean> = {
  system: true,
  forum_reply: true,
  forum_mention: true,
  level_up: true,
};

function normalize(raw: Record<string, unknown> | null | undefined): NotificationPrefs {
  const types = { ...DEFAULT_TYPES };
  if (raw && typeof raw === "object") {
    const stored = raw.types;
    if (stored && typeof stored === "object") {
      for (const key of Object.keys(types)) {
        const value = (stored as Record<string, unknown>)[key];
        if (typeof value === "boolean") types[key] = value;
      }
    }
  }
  const email = typeof raw?.email === "boolean" ? raw.email : true;
  return { types, email };
}

function countChanges(a: NotificationPrefs, b: NotificationPrefs) {
  const types = Object.keys(b.types).filter((key) => (a.types[key] ?? true) !== b.types[key]).length;
  return types + (a.email !== b.email ? 1 : 0);
}

export function NotificationPrefsForm() {
  const query = useQuery({
    queryKey: ["notification-prefs"],
    queryFn: () => siteAccountApi.notificationPrefs(),
    retry: false,
  });

  if (query.isPending) {
    return <Skeleton lines={4} label="正在载入通知偏好" />;
  }

  if (query.isError) {
    return (
      <Alert tone="danger" title="无法读取通知偏好">
        检查网络后重试。此前的投递设置仍然有效。
      </Alert>
    );
  }

  return <NotificationPrefsEditor initial={normalize(query.data?.prefs)} />;
}

function NotificationPrefsEditor({ initial }: { initial: NotificationPrefs }) {
  const id = useId();
  const saveButtonId = `${id}-save`;
  const [prefs, setPrefs] = useState(initial);
  const [baseline, setBaseline] = useState(initial);
  const [error, setError] = useState("");

  const changes = countChanges(prefs, baseline);

  const save = useMutation({
    mutationFn: (next: NotificationPrefs) => siteAccountApi.saveNotificationPrefs(next),
    onSuccess: (_res, next) => {
      setBaseline(next);
      setError("");
    },
  });

  function update(patch: Partial<NotificationPrefs>) {
    setPrefs((current) => ({ ...current, ...patch }));
    setError("");
  }

  return (
    <div className={styles.section}>
      <div className={styles.group}>
        {CATEGORIES.map((item) => (
          <div key={item.key} className={styles.row}>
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
              checked={prefs.types[item.key] ?? true}
              onCheckedChange={(on) =>
                update({ types: { ...prefs.types, [item.key]: on } })
              }
            />
          </div>
        ))}
        {/* 签约类通知涉及合同效力（待签署、审核结果、到期提醒），固定送达、不提供开关。 */}
        <div className={styles.row}>
          <div className={styles.rowText}>
            <span className={styles.rowTitle}>签约与合同</span>
            <span className={styles.rowHint}>
              合同审核、签署提醒、授权生效与到期通知。涉及合同效力，固定送达。
            </span>
          </div>
          <Badge tone="neutral">不可关闭</Badge>
        </div>
        <div className={styles.row}>
          <div className={styles.rowText}>
            <span id={`${id}-email`} className={styles.rowTitle}>
              邮件通知
            </span>
            <span id={`${id}-email-hint`} className={styles.rowHint}>
              把站内信的副本发到账号邮箱；邮件服务是否可用由站点管理员决定。
            </span>
          </div>
          <Switch
            aria-labelledby={`${id}-email`}
            aria-describedby={`${id}-email-hint`}
            checked={prefs.email}
            onCheckedChange={(on) => update({ email: on })}
          />
        </div>
      </div>

      {error ? (
        <Alert tone="danger" title="设置未保存">
          {error}
        </Alert>
      ) : null}

      <div className={styles.actionBar}>
        <p className={styles.actionStatus} role="status">
          {changes > 0 ? `${changes} 项更改未保存` : "通知设置已同步"}
        </p>
        <div className={styles.actions}>
          {changes > 0 ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={save.isPending}
                onClick={() => {
                  setPrefs({ ...baseline, types: { ...baseline.types } });
                  setError("");
                }}
              >
                放弃更改
              </Button>
              <Kbd
                keys="mod+s"
                size="sm"
                listen
                onTrigger={() => document.getElementById(saveButtonId)?.click()}
              />
            </>
          ) : null}
          <ActionButton
            id={saveButtonId}
            label="保存通知设置"
            pendingLabel="正在保存"
            successLabel="通知设置已保存"
            disabled={changes === 0}
            onAction={async () => {
              setError("");
              await save.mutateAsync(prefs);
            }}
            onActionError={(err) =>
              setError(err instanceof ApiError ? err.message : "保存失败，请稍后重试")
            }
          />
        </div>
      </div>
    </div>
  );
}

export default NotificationPrefsForm;
