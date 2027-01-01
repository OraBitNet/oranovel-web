"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Drawer, DrawerContent } from "@/components/uiora/drawer/drawer";
import { Input } from "@/components/uiora/input/input";
import { NumberField } from "@/components/uiora/number-field/number-field";
import { Select } from "@/components/uiora/select/select";
import { Switch } from "@/components/uiora/switch/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/uiora/tabs/tabs";
import { Textarea } from "@/components/uiora/textarea/textarea";
import { MarkdownBodyClient } from "@/components/site/markdown/markdown-body.client";
import { pagesApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { ContentPageDetail, ContentPageFull } from "@/lib/api/types";

import styles from "./content-pages.module.css";

export type DrawerTarget = { mode: "create" } | { mode: "edit"; id: number };

interface Draft {
  slug: string;
  kind: string;
  title: string;
  excerpt: string;
  body: string;
  version: string;
  isPinned: boolean;
  sortOrder: number;
  effectiveAt: string;
  seoTitle: string;
  seoDescription: string;
}

function emptyDraft(): Draft {
  return {
    slug: "",
    kind: "announcement",
    title: "",
    excerpt: "",
    body: "",
    version: "1.0",
    isPinned: false,
    sortOrder: 0,
    effectiveAt: "",
    seoTitle: "",
    seoDescription: "",
  };
}

/** 把后端时间转成 <input type="datetime-local"> 接受的形式（本地时区，无秒）。 */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** datetime-local 的值带时区偏移，交给后端前转成 RFC3339。 */
function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function draftFrom(page: ContentPageFull): Draft {
  return {
    slug: page.slug,
    kind: page.kind,
    title: page.title,
    excerpt: page.excerpt,
    body: page.body,
    version: page.version,
    isPinned: page.is_pinned,
    sortOrder: page.sort_order,
    effectiveAt: toLocalInput(page.effective_at),
    seoTitle: page.seo_title,
    seoDescription: page.seo_description,
  };
}

function payload(draft: Draft, forCreate: boolean) {
  const body: Record<string, unknown> = {
    kind: draft.kind,
    title: draft.title.trim(),
    excerpt: draft.excerpt,
    body: draft.body,
    version: draft.version.trim() || "1.0",
    is_pinned: draft.isPinned,
    sort_order: draft.sortOrder,
    effective_at: fromLocalInput(draft.effectiveAt) ?? "",
    seo_title: draft.seoTitle,
    seo_description: draft.seoDescription,
  };
  if (forCreate) body.slug = draft.slug.trim();
  return body;
}

/**
 * 内容页编辑抽屉。
 *
 * 关键约束：保存只改编辑态，线上内容不受影响。因此「保存」与「发布」是两个
 * 动作，按钮也必须分开——把两者合成一个「保存并上线」，管理员就没有校对
 * 与暂存的机会了。
 *
 * 表单状态放在内层组件里，用 key 控制重建：切换目标时自然拿到初始值，
 * 不需要用 effect 去同步 props 到 state（那会引发级联渲染）。
 */
export function ContentPageDrawer({
  target,
  onClose,
}: {
  target: DrawerTarget | null;
  onClose: () => void;
}) {
  const editing = target?.mode === "edit" ? target.id : null;
  const detail = useQuery({
    queryKey: ["content-page", editing],
    queryFn: () => pagesApi.get(editing as number),
    enabled: editing !== null,
  });

  return (
    <Drawer
      open={target !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DrawerContent
        title={editing === null ? "新建内容" : "编辑内容"}
        description={
          editing === null
            ? "保存后为草稿，发布后才会出现在前台。"
            : "保存只影响草稿，线上内容在发布前保持不变。"
        }
        side="right"
        className={styles.drawer}
      >
        {editing !== null && detail.isLoading ? (
          <p className={styles.muted}>正在读取内容…</p>
        ) : (
          <PageForm
            key={editing === null ? "create" : `edit-${editing}`}
            editing={editing}
            detail={detail.data?.data ?? null}
            onClose={onClose}
          />
        )}
      </DrawerContent>
    </Drawer>
  );
}

function PageForm({
  editing,
  detail,
  onClose,
}: {
  editing: number | null;
  detail: ContentPageDetail | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>(() =>
    detail ? draftFrom(detail.page) : emptyDraft(),
  );
  const [tab, setTab] = useState("write");

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["content-pages"] });
    if (editing !== null) {
      await queryClient.invalidateQueries({ queryKey: ["content-page", editing] });
      await queryClient.invalidateQueries({ queryKey: ["content-page-revisions", editing] });
    }
  };

  const save = useMutation({
    mutationFn: async () => {
      if (editing === null) return pagesApi.create(payload(draft, true));
      return pagesApi.update(editing, {
        ...payload(draft, false),
        // 乐观锁：带上读到的 updated_at。被他人改过时后端返回 409 stale_write，
        // 而不是静默覆盖别人的稿子。
        expected_updated_at: detail?.page.updated_at,
      });
    },
    onSuccess: async () => {
      await invalidate();
      onClose();
    },
  });

  const publish = useMutation({
    mutationFn: async () => {
      if (editing === null) {
        // 新建时先落草稿再发布：发布的对象必须是已存在的页面。
        const created = await pagesApi.create(payload(draft, true));
        return pagesApi.publish(created.data.id);
      }
      await pagesApi.update(editing, {
        ...payload(draft, false),
        expected_updated_at: detail?.page.updated_at,
      });
      return pagesApi.publish(editing);
    },
    onSuccess: async () => {
      await invalidate();
      onClose();
    },
  });

  const busy = save.isPending || publish.isPending;
  const error = save.error ?? publish.error;
  const page = detail?.page;

  return (
    <div className={styles.form}>
      {page ? (
        <div className={styles.statusRow}>
          <Badge tone={page.status === "published" ? "success" : "neutral"}>
            {page.status === "published"
              ? "已发布"
              : page.status === "archived"
                ? "已归档"
                : "草稿"}
          </Badge>
          {detail?.has_unpublished_changes ? <Badge tone="warning">有未发布改动</Badge> : null}
          {detail?.published ? (
            <span className={styles.muted}>
              线上版本 v{detail.published.version} · 第 {detail.published.revision_no} 次发布
            </span>
          ) : null}
        </div>
      ) : null}

      <Input
        label="标题"
        value={draft.title}
        onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
        description="前台页面的一级标题，也是 SEO 标题的默认值。"
        required
      />

      <Input
        label="地址"
        value={draft.slug}
        onChange={(e) => setDraft((d) => ({ ...d, slug: e.target.value }))}
        description={
          editing === null
            ? "小写字母、数字与连字符。创建后不可修改，外链会被长期引用。"
            : "地址创建后不可修改。如需更换请新建内容并下线旧页。"
        }
        disabled={editing !== null}
        required
      />

      <div className={styles.twoCol}>
        <Select
          label="类型"
          value={draft.kind}
          onValueChange={(value) => setDraft((d) => ({ ...d, kind: value }))}
          options={[
            { value: "announcement", label: "公告" },
            { value: "page", label: "单页" },
          ]}
        />
        <Input
          label="版本"
          value={draft.version}
          onChange={(e) => setDraft((d) => ({ ...d, version: e.target.value }))}
          description="对外承诺的版本标识，与发布次数无关。"
        />
      </div>

      <Input
        label="摘要"
        value={draft.excerpt}
        onChange={(e) => setDraft((d) => ({ ...d, excerpt: e.target.value }))}
        description="列表与分享卡片上的一句话说明。"
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="write">正文</TabsTrigger>
          <TabsTrigger value="preview">预览</TabsTrigger>
        </TabsList>
        <TabsContent value="write">
          <Textarea
            label="正文（Markdown）"
            value={draft.body}
            onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))}
            rows={18}
            description="支持标题、列表、表格、链接。原始 HTML 不会被执行。"
          />
        </TabsContent>
        <TabsContent value="preview">
          <div className={styles.preview}>
            {draft.body.trim() ? (
              <MarkdownBodyClient source={draft.body} />
            ) : (
              <p className={styles.muted}>还没有正文。</p>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <div className={styles.twoCol}>
        <NumberField
          label="排序"
          value={draft.sortOrder}
          onValueChange={(value) => setDraft((d) => ({ ...d, sortOrder: value }))}
          description="数值越小越靠前。置顶优先于排序。"
        />
        <Input
          label="生效时间"
          type="datetime-local"
          value={draft.effectiveAt}
          onChange={(e) => setDraft((d) => ({ ...d, effectiveAt: e.target.value }))}
          description="留空表示立即生效。"
        />
      </div>

      <Switch
        label="置顶"
        checked={draft.isPinned}
        onCheckedChange={(value) => setDraft((d) => ({ ...d, isPinned: value }))}
      />

      <Input
        label="SEO 标题"
        value={draft.seoTitle}
        onChange={(e) => setDraft((d) => ({ ...d, seoTitle: e.target.value }))}
        description="留空时使用标题。"
      />
      <Input
        label="SEO 描述"
        value={draft.seoDescription}
        onChange={(e) => setDraft((d) => ({ ...d, seoDescription: e.target.value }))}
        description="留空时使用摘要。"
      />

      {error ? (
        <Alert tone="danger" title="保存失败">
          {apiErrorMessage(error)}
        </Alert>
      ) : null}

      <div className={styles.actions}>
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          取消
        </Button>
        <Button
          variant="secondary"
          onClick={() => save.mutate()}
          loading={save.isPending}
          disabled={busy || !draft.title.trim() || !draft.slug.trim()}
        >
          保存草稿
        </Button>
        <Button
          onClick={() => publish.mutate()}
          loading={publish.isPending}
          disabled={busy || !draft.title.trim() || !draft.slug.trim()}
        >
          发布
        </Button>
      </div>
    </div>
  );
}
