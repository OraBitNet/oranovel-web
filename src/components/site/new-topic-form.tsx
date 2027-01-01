"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { Input } from "@/components/uiora/input/input";
import { Textarea } from "@/components/uiora/textarea/textarea";
import { ApiError } from "@/lib/api/client";
import { siteForumApi } from "@/lib/api/site";
import styles from "./forum-actions.module.css";

/**
 * 发帖表单。
 *
 * 提交成功后跳转到新主题；如果内容被审核判为「需先审」，后端返回
 * visibility=shadow，这时不跳转而是说明「已提交，审核通过后公开」——
 * 跳过去会看到一个自己看不见的主题，更容易被误解成发帖失败。
 */
export function NewTopicForm({
  plateId,
  plateName,
}: {
  plateId: number;
  plateName: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const create = useMutation({
    mutationFn: () => siteForumApi.createTopic({ plate_id: plateId, title: title.trim(), content: content.trim() }),
    onSuccess: (res) => {
      setError("");
      const topic = res.topic as { id?: number } | null;
      if (res.visibility === "shadow" || res.visibility === "pending") {
        setNotice("已提交，审核通过后会公开显示。");
        setTitle("");
        setContent("");
        return;
      }
      if (topic?.id) {
        router.push(`/forum/t/${topic.id}`);
        router.refresh();
      }
    },
    onError: (err) => {
      setNotice("");
      setError(err instanceof ApiError ? err.message : "发帖失败，请稍后重试");
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (title.trim().length < 4) {
      setError("标题至少 4 个字，让人一眼看出主题。");
      return;
    }
    if (content.trim().length < 10) {
      setError("正文至少 10 个字。");
      return;
    }
    create.mutate();
  }

  if (!open) {
    return (
      <div className={styles.bar}>
        <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
          发表新主题
        </Button>
      </div>
    );
  }

  return (
    <form className={styles.composer} onSubmit={submit} noValidate aria-label={`在 ${plateName} 发表新主题`}>
      {error ? (
        <Alert tone="danger" title="没有发出">
          {error}
        </Alert>
      ) : null}
      {notice ? (
        <Alert tone="info" title="已提交">
          {notice}
        </Alert>
      ) : null}
      <Input
        label="标题"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        maxLength={120}
        placeholder="用一句话说清楚你想聊什么"
        required
      />
      <Textarea
        label="正文"
        rows={6}
        value={content}
        onChange={(event) => setContent(event.target.value)}
        maxLength={20000}
        required
      />
      <div className={styles.bar}>
        <Button type="submit" loading={create.isPending}>
          发布
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          取消
        </Button>
      </div>
    </form>
  );
}
