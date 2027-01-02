"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { Input } from "@/components/uiora/input/input";
import { Textarea } from "@/components/uiora/textarea/textarea";
import { ApiError } from "@/lib/api/client";
import { siteAccountApi, type SessionUser } from "@/lib/api/site";
import { AvatarEditor } from "./avatar-editor";
import { SettingsSaveDock } from "./settings-save-dock";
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
  const [baseline, setBaseline] = useState<Draft>(() => normalize(user));
  const [name, setName] = useState(baseline.name);
  const [bio, setBio] = useState(baseline.bio);
  const [website, setWebsite] = useState(baseline.website);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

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
      setSaved(true);
      // 侧栏的身份卡是服务端渲染的，改完昵称/头像要让它重新取数。
      router.refresh();
    },
    onError: (err) => {
      setSaved(false);
      setError(err instanceof ApiError ? err.message : "保存失败，请稍后重试");
    },
  });

  function discard() {
    setName(baseline.name);
    setBio(baseline.bio);
    setWebsite(baseline.website);
    setError("");
    setSaved(false);
  }

  function submit() {
    if (changes === 0 || save.isPending) return;
    setSaved(false);
    setError("");
    save.mutate({
      name: name.trim(),
      bio,
      website: website.trim(),
    });
  }

  return (
    <div className={styles.stack}>
      <AvatarEditor id="profile-avatar" name={baseline.name} src={user.avatar_url} />

      <form
        className={`${styles.form} ${styles.fieldGrid}`}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        noValidate
      >
        {error ? (
          <div className={styles.fieldWide}>
            <Alert tone="danger" title="资料未保存">
              {error}
            </Alert>
          </div>
        ) : null}
        <div
          className={styles.controlBlock}
          data-dirty={name.trim() !== baseline.name || undefined}
        >
          <Input
            id="profile-name"
            label="昵称"
            value={name}
            maxLength={60}
            required
            onChange={(event) => {
              setName(event.target.value);
              setError("");
              setSaved(false);
            }}
          />
        </div>
        <div
          className={styles.controlBlock}
          data-dirty={website.trim() !== baseline.website || undefined}
        >
          <Input
            id="profile-website"
            label="个人网站"
            type="url"
            placeholder="https://"
            value={website}
            onChange={(event) => {
              setWebsite(event.target.value);
              setError("");
              setSaved(false);
            }}
          />
        </div>
        <div
          className={`${styles.fieldWide} ${styles.controlBlock}`}
          data-dirty={bio !== baseline.bio || undefined}
        >
          <Textarea
            id="profile-bio"
            label="简介"
            description="一句话介绍自己，会显示在个人主页。"
            rows={4}
            value={bio}
            maxLength={500}
            onChange={(event) => {
              setBio(event.target.value);
              setError("");
              setSaved(false);
            }}
          />
        </div>
      </form>

      <SettingsSaveDock
        count={changes}
        saving={save.isPending}
        saved={saved}
        onSavedDismiss={() => setSaved(false)}
        saveLabel="保存资料"
        savedLabel="个人资料已保存"
        onSave={submit}
        onDiscard={discard}
      />
    </div>
  );
}

export default ProfileForm;
