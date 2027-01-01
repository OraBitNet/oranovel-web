"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { Avatar } from "@/components/uiora/avatar/avatar";
import { Button } from "@/components/uiora/button/button";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { ApiError } from "@/lib/api/client";
import { siteAccountApi } from "@/lib/api/site";
import { mediaUrl } from "@/lib/site";
import styles from "./avatar-editor.module.css";

/** 图片解码只支持这三种，多选的格式会被服务端拒绝。 */
const ACCEPT = "image/png,image/jpeg,image/gif";

/**
 * 头像自助修改。
 *
 * 上传后服务端负责居中裁剪、按后台「头像尺寸」缩放并压缩，前端只负责选文件
 * 与就地反馈 —— 不在浏览器里做裁剪，避免两套尺寸口径。
 */
export function AvatarEditor({ name, src }: { name: string; src?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function done(message: string) {
    setError("");
    setNotice(message);
    // 顶栏菜单是客户端查询，身份卡是服务端渲染，两条路都要刷新。
    void queryClient.invalidateQueries({ queryKey: ["site-me"] });
    router.refresh();
  }

  const upload = useMutation({
    mutationFn: (file: File) => siteAccountApi.uploadAvatar(file),
    onSuccess: () => done("头像已更新"),
    onError: (err) => {
      setNotice("");
      setError(err instanceof ApiError ? err.message : "上传失败，请稍后重试");
    },
  });

  const remove = useMutation({
    mutationFn: () => siteAccountApi.removeAvatar(),
    onSuccess: () => done("头像已移除"),
    onError: (err) => {
      setNotice("");
      setError(err instanceof ApiError ? err.message : "移除失败，请稍后重试");
    },
  });

  return (
    <div className={styles.wrap}>
      <div className={styles.row}>
        <Avatar name={name} src={mediaUrl(src)} size="lg" />
        <div className={styles.actions}>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className={styles.input}
            onChange={(event) => {
              const file = event.target.files?.[0];
              // 清空 value：连续选同一个文件也要触发一次 change。
              event.target.value = "";
              if (file) upload.mutate(file);
            }}
          />
          <Button
            variant="secondary"
            size="sm"
            loading={upload.isPending}
            onClick={() => inputRef.current?.click()}
          >
            {src ? "更换头像" : "上传头像"}
          </Button>
          {src ? (
            <ConfirmMorph
              label="移除头像"
              prompt="确认移除当前头像？"
              confirmLabel="移除"
              cancelLabel="取消"
              pendingLabel="正在移除"
              doneLabel="已移除"
              errorLabel="移除失败"
              onConfirm={() => remove.mutateAsync().then(() => undefined)}
            />
          ) : null}
        </div>
      </div>
      <p className={styles.hint}>支持 PNG、JPG、GIF，服务端会居中裁成正方形。</p>
      {error ? <Alert tone="danger" title="头像未更新">{error}</Alert> : null}
      {notice ? (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      ) : null}
    </div>
  );
}

export default AvatarEditor;
