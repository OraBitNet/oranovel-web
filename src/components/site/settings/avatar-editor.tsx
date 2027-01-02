"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Avatar } from "@/components/uiora/avatar/avatar";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { FileDropzone } from "@/components/uiora/file-dropzone/file-dropzone";
import { siteAccountApi } from "@/lib/api/site";
import { mediaUrl } from "@/lib/site";
import { useAppToast } from "@/lib/toast/app-toast";
import styles from "./avatar-editor.module.css";

/** 图片解码只支持这三种，多选的格式会被服务端拒绝。 */
const ACCEPT = "image/png,image/jpeg,image/gif";

/**
 * 头像自助修改。
 *
 * 上传后服务端负责居中裁剪、按后台「头像尺寸」缩放并压缩，前端只负责选文件
 * 与就地反馈 —— 不在浏览器里做裁剪，避免两套尺寸口径。
 */
export function AvatarEditor({
  id,
  name,
  src,
}: {
  id?: string;
  name: string;
  src?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useAppToast();

  function refreshIdentity() {
    // 顶栏菜单是客户端查询，身份卡是服务端渲染，两条路都要刷新。
    void queryClient.invalidateQueries({ queryKey: ["site-me"] });
    router.refresh();
  }

  const upload = useMutation({
    mutationFn: (file: File) => siteAccountApi.uploadAvatar(file),
    onSuccess: () => {
      toast.success("头像已更新");
      refreshIdentity();
    },
  });

  const remove = useMutation({
    mutationFn: () => siteAccountApi.removeAvatar(),
    onSuccess: refreshIdentity,
  });

  return (
    <div id={id} className={styles.wrap}>
      <div className={styles.row}>
        <Avatar name={name} src={mediaUrl(src)} size="lg" />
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
      <FileDropzone
        accept={ACCEPT}
        multiple={false}
        maxFiles={1}
        label={src ? "更换头像" : "上传头像"}
        description="把图片拖到这里，或从设备中选择"
        note="支持 PNG、JPG、GIF；服务端会居中裁成正方形。"
        listPlacement="inside"
        onUpload={async (item) => {
          if (!item.file) return;
          await upload.mutateAsync(item.file);
        }}
      />
    </div>
  );
}

export default AvatarEditor;
