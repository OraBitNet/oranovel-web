"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { Input } from "@/components/uiora/input/input";
import { Select } from "@/components/uiora/select/select";
import { Textarea } from "@/components/uiora/textarea/textarea";
import { ApiError } from "@/lib/api/client";
import { siteStudioApi } from "@/lib/api/site";
import styles from "./studio-forms.module.css";

const paywallModes = [
  { value: "free_all", label: "全本免费" },
  { value: "free_n_then_paid", label: "前 N 章免费，之后按章收费" },
  { value: "free_n_then_vip", label: "前 N 章免费，之后 VIP 专享/折扣" },
  { value: "buyout", label: "前 N 章免费，之后整本买断" },
  { value: "manual", label: "纯手动逐章设置" },
];

const channels = [
  { value: "male", label: "男频" },
  { value: "female", label: "女频" },
  { value: "publish", label: "出版" },
];

/**
 * 新建作品。
 *
 * 只收集建书必需的信息：标题、分类、频道、简介。收费配置留到作品页再调
 * （那里有完整的收费面板与重算），否则第一屏就要求作者决定折扣策略，
 * 大多数作者并没有想好。
 */
export function StudioNewBookForm({
  categories,
  tags,
}: {
  categories: { id: number; name: string; path: string }[];
  tags: { id: number; name: string; tag_group: string }[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [channel, setChannel] = useState("male");
  const [paywall, setPaywall] = useState("free_n_then_paid");
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const categoryOptions = categories.map((c) => {
    const depth = (c.path.match(/\//g) ?? []).length;
    return { value: String(c.id), label: `${"　".repeat(Math.max(0, depth - 1))}${c.name}` };
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setPending(true);
    try {
      await siteStudioApi.createBook({
        title: title.trim(),
        synopsis: synopsis.trim(),
        category_id: Number(categoryId),
        channel,
        paywall_mode: paywall,
        tag_ids: selectedTags,
      });
      router.push("/studio");
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "创建失败，请稍后重试");
      setPending(false);
    }
  };

  return (
    <form className={styles.form} onSubmit={submit}>
      {error ? (
        <Alert tone="danger" title="创建失败">
          {error}
        </Alert>
      ) : null}

      <Input
        label="作品标题"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        required
      />
      <Textarea
        label="简介"
        rows={4}
        description="一句话讲清主角、冲突与看点，靠简介点进书的读者最多。"
        value={synopsis}
        onChange={(e) => setSynopsis(e.target.value)}
      />

      <div className={styles.twoCol}>
        <Select
          label="分类"
          placeholder="选择分类"
          options={categoryOptions}
          value={categoryId}
          onValueChange={setCategoryId}
        />
        <Select
          label="频道"
          options={channels}
          value={channel}
          onValueChange={setChannel}
        />
      </div>

      <Select
        label="收费方式"
        options={paywallModes}
        value={paywall}
        onValueChange={setPaywall}
      />

      {tags.length > 0 ? (
        <fieldset className={styles.tags}>
          <legend className={styles.legend}>标签</legend>
          <div className={styles.tagList}>
            {tags.map((tag) => (
              <button
                key={tag.id}
                type="button"
                className={styles.tag}
                aria-pressed={selectedTags.includes(tag.id)}
                data-active={selectedTags.includes(tag.id) ? "" : undefined}
                onClick={() =>
                  setSelectedTags((prev) =>
                    prev.includes(tag.id)
                      ? prev.filter((id) => id !== tag.id)
                      : [...prev, tag.id],
                  )
                }
              >
                {tag.name}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div className={styles.actions}>
        <Button type="submit" loading={pending} disabled={!title.trim() || !categoryId}>
          创建作品
        </Button>
      </div>
    </form>
  );
}
