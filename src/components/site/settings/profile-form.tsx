"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { Input } from "@/components/uiora/input/input";
import { ApiError } from "@/lib/api/client";
import { siteAccountApi, type SessionUser } from "@/lib/api/site";
import { AvatarEditor } from "./avatar-editor";
import { SaveBar } from "./save-bar";
import styles from "./settings.module.css";

/**
 * 个人资料：头像 + 昵称、简介、个人网站。
 *
 * 草稿存在组件里，基线来自服务端；有改动时底部浮现保存条，保存成功后
 * 基线前移、保存条消失。头像不经过保存条：上传即生效，它本身就是一个
 * 独立动作。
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
  const [savedLabel, setSavedLabel] = useState("");
  const [error, setError] = useState("");

  const changes =
    (name.trim() !== baseline.name ? 1 : 0) +
    (bio !== baseline.bio ? 1 : 0) +
    (website.trim() !== baseline.website ? 1 : 0);

  const save = useMutation({
    mutationFn: () =>
      siteAccountApi.updateProfile({
        display_name: name.trim(),
        bio,
        website: website.trim(),
      }),
    onSuccess: (res) => {
      setBaseline({ name: name.trim(), bio, website: website.trim() });
      setSavedLabel(res.message || "资料已更新");
      setError("");
      // 侧栏的身份卡是服务端渲染的，改完昵称/头像要让它重新取数。
      router.refresh();
    },
    onError: (err) => {
      setSavedLabel("");
      setError(err instanceof ApiError ? err.message : "保存失败，请稍后重试");
    },
  });

  function discard() {
    setName(baseline.name);
    setBio(baseline.bio);
    setWebsite(baseline.website);
    setSavedLabel("");
    setError("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (changes === 0 || save.isPending) return;
    setError("");
    setSavedLabel("");
    save.mutate();
  }

  return (
    <div className={styles.stack}>
      <AvatarEditor name={baseline.name} src={user.avatar_url} />

      <form className={styles.form} onSubmit={submit} noValidate>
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
            setSavedLabel("");
          }}
        />
        <Input
          label="简介"
          description="一句话介绍自己，会显示在个人主页。"
          value={bio}
          maxLength={500}
          onChange={(event) => {
            setBio(event.target.value);
            setSavedLabel("");
          }}
        />
        <Input
          label="个人网站"
          type="url"
          placeholder="https://"
          value={website}
          onChange={(event) => {
            setWebsite(event.target.value);
            setSavedLabel("");
          }}
        />
      </form>

      {savedLabel ? (
        <p className={styles.notice} role="status">
          {savedLabel}
        </p>
      ) : null}

      <SaveBar
        count={changes}
        saving={save.isPending}
        saveLabel="保存资料"
        onSave={() => save.mutate()}
        onDiscard={discard}
      />
    </div>
  );
}

export default ProfileForm;
