"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/uiora/button/button";
import { Textarea } from "@/components/uiora/textarea/textarea";
import { siteForumApi } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import styles from "./forum-thread.module.css";

/**
 * 发表回复。
 *
 * compact 模式只渲染一个按钮，点开才展开输入框：楼层回复列表里每层都挂
 * 一个多行输入会把主题页撑成一屏表单。
 */
export function ForumReplyForm({
  topicId,
  parentId,
  label,
  compact = false,
}: {
  topicId: number;
  parentId: number;
  label: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const toast = useAppToast();
  const [open, setOpen] = useState(!compact);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async () => {
    if (!draft.trim()) return;
    setPending(true);
    try {
      const res = await siteForumApi.createReply(topicId, draft.trim(), parentId);
      setDraft("");
      toast.success(res.message || "已回复");
      // 服务端渲染的主题页需要重新请求才能看到新楼层。
      router.refresh();
    } catch (err) {
      toast.apiError(err, "发表失败，请稍后重试");
    } finally {
      setPending(false);
    }
  };

  if (!open) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        {label}
      </Button>
    );
  }

  return (
    <div className={compact ? styles.compactForm : styles.form}>
      <Textarea
        label={compact ? `回复 #${parentId} 楼` : "写下你的回复"}
        rows={compact ? 2 : 4}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="友善交流，避免人身攻击。"
      />
      <div className={styles.formActions}>
        {compact ? (
          <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
            取消
          </Button>
        ) : null}
        <Button size="sm" loading={pending} disabled={!draft.trim()} onClick={submit}>
          发表
        </Button>
      </div>
    </div>
  );
}
