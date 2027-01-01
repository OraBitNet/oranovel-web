"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/uiora/button/button";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { FileDropzone } from "@/components/uiora/file-dropzone/file-dropzone";
import { Input } from "@/components/uiora/input/input";
import { Select } from "@/components/uiora/select/select";
import { Textarea } from "@/components/uiora/textarea/textarea";
import { siteStudioApi } from "@/lib/api/site";
import type { StudioBookDetail } from "@/lib/api/studio";
import { mediaUrl } from "@/lib/site";
import { useAppToast } from "@/lib/toast/app-toast";
import styles from "./studio-forms.module.css";

const channels = [
  { value: "male", label: "男频" },
  { value: "female", label: "女频" },
  { value: "publish", label: "出版" },
];

const visibilities = [
  { value: "public", label: "公开（读者可看）" },
  { value: "hidden", label: "隐藏（搜不到，仍可写）" },
  { value: "off_shelf", label: "下架（无法阅读）" },
];

/**
 * 作品信息面板。
 *
 * 只提交改动过的字段：服务端的 UpdateBook 对空值是「不修改」语义，
 * 但空串本身是合法标题的一部分，所以这里以「是否编辑过」为准。
 */
export function StudioBookMetaPanel({
  book,
  categories,
  tags,
  tagIds,
}: {
  book: StudioBookDetail["book"];
  categories: { id: number; name: string; path: string }[];
  tags: { id: number; name: string; tag_group: string }[];
  tagIds: number[];
}) {
  const router = useRouter();
  const toast = useAppToast();
  const [title, setTitle] = useState(book.title);
  const [synopsis, setSynopsis] = useState(book.synopsis);
  const [categoryId, setCategoryId] = useState(String(book.category_id));
  const [channel, setChannel] = useState(book.channel);
  const [visibility, setVisibility] = useState(book.visibility || "public");
  const [selectedTags, setSelectedTags] = useState<number[]>(tagIds);
  const [pending, setPending] = useState<string | null>(null);

  const categoryOptions = categories.map((c) => {
    const depth = (c.path.match(/\//g) ?? []).length;
    return { value: String(c.id), label: `${"　".repeat(Math.max(0, depth - 1))}${c.name}` };
  });

  const guard = async (kind: string, run: () => Promise<string>, done: string) => {
    setPending(kind);
    try {
      const message = await run();
      toast.success(message || done);
      router.refresh();
    } catch (err) {
      toast.apiError(err, "保存失败");
    } finally {
      setPending(null);
    }
  };

  const saveMeta = () =>
    guard(
      "meta",
      async () => {
        const res = await siteStudioApi.updateBook(book.id, {
          title: title.trim(),
          synopsis: synopsis.trim(),
          category_id: Number(categoryId),
          channel,
          tag_ids: selectedTags,
        });
        return res.message;
      },
      "作品信息已保存",
    );

  const saveVisibility = () =>
    guard(
      "visibility",
      async () => {
        const res = await siteStudioApi.setVisibility(book.id, visibility);
        return res.message;
      },
      "可见性已更新",
    );

  const cover = mediaUrl(book.cover_url);

  /**
   * 封面上传：服务端裁成 3:4 并压缩，成功后刷新服务端页面才拿得到新直链。
   * 失败必须把错误抛回 FileDropzone，否则那一行会停在「上传中」。
   */
  const uploadCover = async (file: File) => {
    setPending("cover");
    try {
      await siteStudioApi.uploadCover(book.id, file);
      // 上传类请求只回数据、不带 message（与头像一致），文案由调用方给。
      toast.success("封面已更新");
      router.refresh();
    } catch (err) {
      toast.apiError(err, "封面上传失败");
      throw err instanceof Error ? err : new Error("封面上传失败");
    } finally {
      setPending(null);
    }
  };

  return (
    <section>
      <h2 className={styles.sideTitle}>作品信息</h2>

      <div className={styles.coverRow}>
        <div className={styles.coverPreview}>
          {cover ? (
            // 固定 96×128 的小图：原生 img 即可，社区域名与后台一致。
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt={`${book.title} 封面`} width={96} height={128} />
          ) : (
            <span aria-hidden="true">{book.title.slice(0, 1)}</span>
          )}
        </div>
        <div className={styles.coverFields}>
          <FileDropzone
            accept="image/png,image/jpeg,image/gif"
            maxFiles={1}
            multiple={false}
            listPlacement="inside"
            label={cover ? "更换封面" : "上传封面"}
            description="拖入图片或从设备选择"
            note="服务端会居中裁成 3:4 竖版，建议 600×800 以上"
            onUpload={async (item, { onProgress }) => {
              if (!item.file) throw new Error("没有可上传的文件");
              onProgress(15);
              await uploadCover(item.file);
              onProgress(100);
            }}
          />
          {cover ? (
            <div className={styles.actions}>
              <ConfirmMorph
                label="移除封面"
                prompt="确认移除当前封面？"
                confirmLabel="移除"
                cancelLabel="取消"
                pendingLabel="正在移除"
                doneLabel="已移除"
                errorLabel="移除失败"
                onConfirm={() =>
                  guard(
                    "cover-remove",
                    async () => {
                      const res = await siteStudioApi.removeCover(book.id);
                      return res.message;
                    },
                    "封面已移除",
                  )
                }
              />
            </div>
          ) : null}
        </div>
      </div>

      <div className={`${styles.form}`}>
        <Input label="标题" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Textarea
          label="简介"
          rows={4}
          value={synopsis}
          onChange={(e) => setSynopsis(e.target.value)}
        />
        <div className={styles.twoCol}>
          <Select
            label="分类"
            options={categoryOptions}
            value={categoryId}
            onValueChange={setCategoryId}
          />
          <Select label="频道" options={channels} value={channel} onValueChange={setChannel} />
        </div>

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
          <Button loading={pending === "meta"} onClick={saveMeta}>
            保存作品信息
          </Button>
        </div>

        <div className={styles.twoCol}>
          <Select
            label="读者可见性"
            options={visibilities}
            value={visibility}
            onValueChange={setVisibility}
          />
        </div>
        <div className={styles.actions}>
          <Button
            variant="secondary"
            loading={pending === "visibility"}
            disabled={visibility === (book.visibility || "public")}
            onClick={saveVisibility}
          >
            更新可见性
          </Button>
        </div>

        {book.delete_requested_at ? (
          <div className={styles.actions}>
            <span className={styles.inlineCheck}>
              已提交删除申请{book.delete_reason ? `：${book.delete_reason}` : ""}
            </span>
            <Button
              variant="ghost"
              loading={pending === "cancel-delete"}
              onClick={() =>
                guard(
                  "cancel-delete",
                  async () => {
                    const res = await siteStudioApi.cancelDeletion(book.id);
                    return res.message;
                  },
                  "已撤销删除申请",
                )
              }
            >
              撤销删除
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
