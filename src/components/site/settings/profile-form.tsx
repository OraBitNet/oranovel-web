"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";

import { ActionButton } from "@/components/uiora/action-button/action-button";
import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { Input } from "@/components/uiora/input/input";
import { Kbd } from "@/components/uiora/kbd/kbd";
import { ApiError } from "@/lib/api/client";
import { siteAccountApi, type SessionUser } from "@/lib/api/site";
import { AvatarEditor } from "./avatar-editor";
import styles from "./settings.module.css";

/**
 * 个人资料：头像 + 昵称、简介、个人网站。
 *
 * 草稿存在组件里，基线来自服务端；有改动时由本页的操作行保存。
 * 头像上传即时生效，不参与资料草稿。
 */
type Draft = { name: string; bio: string; website: string };

function normalize(user: SessionUser): Draft {
  return {
    name: user.display_name || user.username,
    bio: user.bio ?? "",
    website: user.website ?? "",
  };
}

export function ProfileForm({ user }: { user: SessionUser }) {
  const router = useRouter();
  const saveButtonId = useId();
  const [baseline, setBaseline] = useState<Draft>(() => normalize(user));
  const [name, setName] = useState(baseline.name);
  const [bio, setBio] = useState(baseline.bio);
  const [website, setWebsite] = useState(baseline.website);
  const [error, setError] = useState("");

  const changes =
    (name.trim() !== baseline.name ? 1 : 0) +
    (bio !== baseline.bio ? 1 : 0) +
    (website.trim() !== baseline.website ? 1 : 0);

  const save = useMutation({
    mutationFn: (draft: Draft) =>
      siteAccountApi.updateProfile({
        display_name: draft.name,
        bio: draft.bio,
        website: draft.website,
      }),
    onSuccess: (_res, draft) => {
      setBaseline(draft);
      setError("");
      // 侧栏的身份卡是服务端渲染的，改完昵称/头像要让它重新取数。
      router.refresh();
    },
  });

  function discard() {
    setName(baseline.name);
    setBio(baseline.bio);
    setWebsite(baseline.website);
    setError("");
  }

  return (
    <div className={styles.stack}>
      <AvatarEditor name={baseline.name} src={user.avatar_url} />

      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          document.getElementById(saveButtonId)?.click();
        }}
        noValidate
      >
        {error ? (
          <Alert tone="danger" title="资料未保存">
            {error}
          </Alert>
        ) : null}
        <Input
          label="昵称"
          value={name}
          maxLength={60}
          required
          onChange={(event) => {
            setName(event.target.value);
            setError("");
          }}
        />
        <Input
          label="简介"
          description="一句话介绍自己，会显示在个人主页。"
          value={bio}
          maxLength={500}
          onChange={(event) => {
            setBio(event.target.value);
            setError("");
          }}
        />
        <Input
          label="个人网站"
          type="url"
          placeholder="https://"
          value={website}
          onChange={(event) => {
            setWebsite(event.target.value);
            setError("");
          }}
        />

        <div className={styles.actionBar}>
          <p className={styles.actionStatus} role="status">
            {changes > 0 ? `${changes} 项更改未保存` : "个人资料已同步"}
          </p>
          <div className={styles.actions}>
            {changes > 0 ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={save.isPending}
                  onClick={discard}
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
              type="button"
              label="保存资料"
              pendingLabel="正在保存"
              successLabel="资料已保存"
              disabled={changes === 0}
              onAction={async () => {
                setError("");
                await save.mutateAsync({
                  name: name.trim(),
                  bio,
                  website: website.trim(),
                });
              }}
              onActionError={(err) =>
                setError(err instanceof ApiError ? err.message : "保存失败，请稍后重试")
              }
            />
          </div>
        </div>
      </form>
    </div>
  );
}

export default ProfileForm;
