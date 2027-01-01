"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";

import { systemApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import { PageHeader } from "@/components/admin/PageHeader";
import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { Input } from "@/components/uiora/input/input";
import { Textarea } from "@/components/uiora/textarea/textarea";

/**
 * Broadcast one in-site message (站内信) to every active account. This is the
 * notification type users see in their message center, not the banner strip
 * configured under 全局设置 · 站点公告.
 */
export default function BroadcastPage() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [result, setResult] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  const broadcast = useMutation({
    mutationFn: (payload: Record<string, unknown>) => systemApi.broadcast(payload),
    onSuccess: () => {
      setResult({ tone: "success", text: "站内信已发送给全部有效用户。" });
      setTitle("");
      setBody("");
    },
    onError: (err) => setResult({ tone: "danger", text: apiErrorMessage(err) }),
  });

  const canSend = title.trim().length > 0 && !broadcast.isPending;

  return (
    <>
      <PageHeader
        title="站内信"
        description="向全体有效用户发送一条站内通知，发送后立即出现在用户的消息中心。"
      />

      <Alert tone="warning" title="发送后不可撤回">
        公告会写入每个有效账户的消息中心，请确认文案后再发送。
      </Alert>

      <section className="form-section" style={{ marginTop: "var(--space-6)" }}>
        <h2>新公告</h2>
        <div className="form-group">
          <div className="form-row form-row-stack">
            <Input
              label="标题"
              placeholder="公告标题"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div className="form-row form-row-stack">
            <Textarea
              label="正文"
              rows={5}
              placeholder="写给全体用户的公告内容"
              value={body}
              onChange={(event) => setBody(event.target.value)}
            />
          </div>
        </div>

        {result ? (
          <div style={{ marginTop: "var(--space-3)" }}>
            <Alert
              tone={result.tone}
              title={result.tone === "success" ? "已发送" : "发送失败"}
              onDismiss={() => setResult(null)}
            >
              {result.text}
            </Alert>
          </div>
        ) : null}

        <div className="row" style={{ justifyContent: "flex-end", marginTop: "var(--space-3)" }}>
          <Button
            onClick={() => {
              setResult(null);
              broadcast.mutate({ all: true, title: title.trim(), body: body.trim() });
            }}
            loading={broadcast.isPending}
            disabled={!canSend}
          >
            发送给全部用户
          </Button>
        </div>
      </section>
    </>
  );
}
