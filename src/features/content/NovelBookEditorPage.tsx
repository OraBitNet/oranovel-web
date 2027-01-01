"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/admin/PageHeader";
import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { FileDropzone } from "@/components/uiora/file-dropzone/file-dropzone";
import { Input } from "@/components/uiora/input/input";
import { SearchField } from "@/components/uiora/search-field/search-field";
import { Select } from "@/components/uiora/select/select";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { Textarea } from "@/components/uiora/textarea/textarea";
import { novelApi, usersApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { NovelBook, NovelTag, UserRow } from "@/lib/api/types";
import { mediaUrl } from "@/lib/site";
import { NovelBookPaywallForm } from "./NovelBookPaywallForm";
import styles from "./NovelBookEditorPage.module.css";

const CHANNEL_OPTIONS = [
  { value: "male", label: "男频" },
  { value: "female", label: "女频" },
  { value: "publish", label: "出版" },
];

const STATUS_OPTIONS = [
  { value: "serializing", label: "连载中" },
  { value: "completed", label: "已完结" },
  { value: "paused", label: "暂停" },
];

const VISIBILITY_OPTIONS = [
  { value: "public", label: "公开（读者可看）" },
  { value: "hidden", label: "隐藏（搜不到，作者仍可写）" },
  { value: "off_shelf", label: "下架（无法阅读）" },
];

const AUDIT_OPTIONS = [
  { value: "approved", label: "已过审" },
  { value: "pending_audit", label: "待审核" },
  { value: "rejected", label: "已驳回" },
];

/** 搜索防抖：作者搜索每次按键都打后端既浪费也会让结果闪烁。 */
function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function authorLabel(user: { id: number; username: string; display_name?: string }): string {
  return user.display_name?.trim() || user.username || `用户 #${user.id}`;
}

/**
 * 作品编辑页。
 *
 * 与列表页的抽屉不同，这里承载完整资料：封面、标题、简介、作者改派、
 * 分类、频道、连载状态、标签、可见性与审核状态，收费面板在最后一段。
 *
 * 表单只提交「与加载时不同」的字段：服务端补丁语义是「未出现的键不动」，
 * 因此空简介必须显式出现才会被清空，而没动过的简介不会被误清。
 */
export default function NovelBookEditorPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const bookId = Number(params?.id);
  const valid = Number.isFinite(bookId) && bookId > 0;

  const detail = useQuery({
    queryKey: ["novel-book", bookId],
    queryFn: () => novelApi.getBook(bookId),
    enabled: valid,
  });
  const categories = useQuery({
    queryKey: ["novel-categories"],
    queryFn: () => novelApi.listCategories(),
  });
  const tags = useQuery({ queryKey: ["novel-tags"], queryFn: () => novelApi.listTags() });

  const book = detail.data?.data.book;
  const tagIds = detail.data?.data.tag_ids ?? [];

  if (!valid) {
    return (
      <Alert tone="danger" title="作品不存在">
        地址里的作品编号无效。
      </Alert>
    );
  }

  if (detail.isLoading) {
    return <Skeleton lines={8} label="正在载入作品" />;
  }

  if (detail.isError || !book) {
    return (
      <div className="stack">
        <Alert tone="danger" title="无法读取作品">
          {detail.isError ? apiErrorMessage(detail.error) : "作品不存在或已被删除"}
        </Alert>
        <div className="row">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => router.push("/admin/content/novel/books")}
          >
            返回列表
          </Button>
          <Button variant="ghost" size="sm" onClick={() => detail.refetch()}>
            重试
          </Button>
        </div>
      </div>
    );
  }

  return (
    <NovelBookEditor
      key={book.id}
      book={book}
      categoryItems={categories.data?.data.items ?? []}
      tagItems={tags.data?.data.items ?? []}
      initialTagIds={tagIds}
    />
  );
}

function NovelBookEditor({
  book,
  categoryItems,
  tagItems,
  initialTagIds,
}: {
  book: NovelBook;
  categoryItems: { id: number; name: string; path: string }[];
  tagItems: NovelTag[];
  initialTagIds: number[];
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [title, setTitle] = useState(book.title);
  const [synopsis, setSynopsis] = useState(book.synopsis ?? "");
  const [categoryId, setCategoryId] = useState(String(book.category_id ?? ""));
  const [channel, setChannel] = useState(book.channel || "male");
  const [status, setStatus] = useState(book.status || "serializing");
  const [auditStatus, setAuditStatus] = useState(book.audit_status || "approved");
  const [visibility, setVisibility] = useState(book.visibility || "public");
  const [authorId, setAuthorId] = useState(book.author_id);
  const [authorName, setAuthorName] = useState(book.author_name ?? "");
  const [selectedTags, setSelectedTags] = useState<number[]>(initialTagIds);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 2400);
    return () => window.clearTimeout(timer);
  }, [saved]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["novel-book", book.id] });
    void queryClient.invalidateQueries({ queryKey: ["novel-books"] });
  };

  const uploadCover = useMutation({
    mutationFn: (file: File) => novelApi.uploadCover(book.id, file),
    onSuccess: invalidate,
  });

  const removeCover = useMutation({
    mutationFn: () => novelApi.removeCover(book.id),
    onSuccess: invalidate,
  });

  const save = useMutation({
    mutationFn: async () => {
      const patch: Record<string, unknown> = {};
      if (title.trim() !== book.title) patch.title = title.trim();
      if (synopsis !== (book.synopsis ?? "")) patch.synopsis = synopsis;
      if (Number(categoryId) !== book.category_id) patch.category_id = Number(categoryId);
      if (channel !== book.channel) patch.channel = channel;
      if (status !== book.status) patch.status = status;
      if (auditStatus !== book.audit_status) patch.audit_status = auditStatus;
      if (visibility !== (book.visibility || "public")) patch.visibility = visibility;
      if (authorId !== book.author_id) patch.author_id = authorId;

      if (Object.keys(patch).length > 0) {
        await novelApi.updateBook(book.id, patch);
      }
      const tagsChanged =
        selectedTags.length !== initialTagIds.length ||
        selectedTags.some((id) => !initialTagIds.includes(id));
      if (tagsChanged) {
        await novelApi.setBookTags(book.id, selectedTags);
      }
    },
    onSuccess: () => {
      setSaved(true);
      invalidate();
    },
  });

  const categoryOptions = categoryItems.map((c) => {
    const depth = (c.path.match(/\//g) ?? []).length;
    return { value: String(c.id), label: `${"　".repeat(Math.max(0, depth - 1))}${c.name}` };
  });

  const cover = mediaUrl(book.cover_url);
  const canSave = title.trim().length > 0 && Number(categoryId) > 0;

  return (
    <>
      <PageHeader
        title={book.title}
        description={`${book.total_chapters} 章 · ${book.total_words} 字`}
        actions={
          <div className="row">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push("/admin/content/novel/books")}
            >
              返回列表
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => window.open(`/books/${book.id}`, "_blank", "noreferrer")}
            >
              查看前台
            </Button>
          </div>
        }
      />

      <div className="stack">
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>封面</h2>
          <div className={styles.coverRow}>
            <div className={styles.coverPreview}>
              {cover ? (
                // 固定 96×128 的小图：直接走原生 img，免得后台依赖图片优化服务。
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cover} alt={`${book.title} 封面`} width={96} height={128} />
              ) : (
                <span aria-hidden="true">{book.title.slice(0, 1)}</span>
              )}
            </div>
            <div className={styles.coverActions}>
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
                  try {
                    await uploadCover.mutateAsync(item.file);
                    onProgress(100);
                  } catch (err) {
                    throw new Error(apiErrorMessage(err));
                  }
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
                    onConfirm={() => removeCover.mutateAsync()}
                  />
                </div>
              ) : null}
              {removeCover.isError ? (
                <Alert tone="danger" title="封面未移除">
                  {apiErrorMessage(removeCover.error)}
                </Alert>
              ) : null}
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>基本信息</h2>
          <Input
            label="标题"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={120}
          />
          <Textarea
            label="简介"
            rows={5}
            value={synopsis}
            onChange={(event) => setSynopsis(event.target.value)}
            maxLength={2000}
            description="清空并保存即可移除简介。"
          />

          <AuthorPicker
            currentId={authorId}
            currentName={authorName}
            onPick={(id, name) => {
              setAuthorId(id);
              setAuthorName(name);
            }}
          />

          <div className={styles.grid}>
            <Select
              label="分类"
              options={categoryOptions}
              value={categoryId}
              onValueChange={setCategoryId}
              placeholder="选择分类"
            />
            <Select
              label="频道"
              options={CHANNEL_OPTIONS}
              value={channel}
              onValueChange={setChannel}
            />
            <Select
              label="连载状态"
              options={STATUS_OPTIONS}
              value={status}
              onValueChange={setStatus}
            />
            <Select
              label="可见性"
              options={VISIBILITY_OPTIONS}
              value={visibility}
              onValueChange={setVisibility}
            />
            <Select
              label="审核状态"
              options={AUDIT_OPTIONS}
              value={auditStatus}
              onValueChange={setAuditStatus}
            />
          </div>

          {tagItems.length > 0 ? (
            <fieldset className={styles.tags}>
              <legend className={styles.legend}>标签</legend>
              <div className={styles.tagList}>
                {tagItems.map((tag) => (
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

          {save.isError ? (
            <Alert tone="danger" title="保存失败">
              {apiErrorMessage(save.error)}
            </Alert>
          ) : null}

          <div className={styles.actions}>
            <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!canSave}>
              {saved ? "已保存" : "保存"}
            </Button>
            <span className="muted">只提交改动过的字段。</span>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>收费设置</h2>
          <NovelBookPaywallForm book={book} />
        </section>
      </div>
    </>
  );
}

/**
 * 作者改派。
 *
 * uiora 的 Combobox 自己做本地过滤、拿不到输入串，无法驱动服务端搜索；
 * 因此这里用 SearchField + 结果按钮组合成一个异步选择器，选中后回显 Badge。
 */
function AuthorPicker({
  currentId,
  currentName,
  onPick,
}: {
  currentId: number;
  currentName: string;
  onPick: (id: number, name: string) => void;
}) {
  const [term, setTerm] = useState("");
  const debounced = useDebounced(term.trim(), 300);
  const users = useQuery({
    queryKey: ["users", "author-picker", debounced],
    queryFn: () => usersApi.search(debounced),
    enabled: debounced.length > 0,
  });
  const items = (users.data?.data.items ?? []) as UserRow[];

  return (
    <div className={styles.picker}>
      <div className={styles.pickerHead}>
        <span>作者</span>
        <Badge tone="neutral">{currentName || `#${currentId}`}</Badge>
        <span className="muted">#{currentId}</span>
      </div>
      <SearchField
        label="按用户名或邮箱搜索作者"
        value={term}
        onValueChange={setTerm}
        placeholder="输入关键字后从下方结果里选择"
        autoComplete="off"
      />
      {debounced ? (
        users.isLoading ? (
          <p className="muted">正在搜索…</p>
        ) : users.isError ? (
          <Alert tone="danger" title="搜索失败">
            {apiErrorMessage(users.error)}
          </Alert>
        ) : items.length === 0 ? (
          <p className="muted">没有匹配的用户。</p>
        ) : (
          <div className={styles.results}>
            {items.slice(0, 8).map((user) => (
              <button
                key={user.id}
                type="button"
                className={styles.result}
                onClick={() => {
                  onPick(user.id, authorLabel(user));
                  setTerm("");
                }}
              >
                <span>{authorLabel(user)}</span>
                <span className={styles.resultMeta}>
                  #{user.id}
                  {user.email ? ` · ${user.email}` : ""}
                </span>
              </button>
            ))}
          </div>
        )
      ) : (
        <p className="muted">改派作者会影响后续稿费归属，只在必要时使用。</p>
      )}
    </div>
  );
}
