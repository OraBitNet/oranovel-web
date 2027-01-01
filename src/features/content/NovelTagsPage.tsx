"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { ConfirmDeleteDialog } from "@/components/admin/ConfirmDeleteDialog";
import { PageHeader } from "@/components/admin/PageHeader";
import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Dialog, DialogContent } from "@/components/uiora/dialog/dialog";
import { Input } from "@/components/uiora/input/input";
import { novelApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { NovelTag, NovelTagInput } from "@/lib/api/types";

type TagEditor = "create" | NovelTag;

interface TagDraft {
  name: string;
  slug: string;
  tagGroup: string;
}

function newDraft(): TagDraft {
  return { name: "", slug: "", tagGroup: "style" };
}

function draftFrom(tag: NovelTag): TagDraft {
  return {
    name: tag.name,
    slug: tag.slug,
    tagGroup: tag.tag_group || "style",
  };
}

function tagInput(draft: TagDraft): NovelTagInput {
  return {
    content_type: "novel",
    name: draft.name.trim(),
    slug: draft.slug.trim(),
    tag_group: draft.tagGroup.trim() || "style",
  };
}

function TagEditorForm({ editor, onSaved }: { editor: TagEditor; onSaved: () => void }) {
  const queryClient = useQueryClient();
  const tag = editor === "create" ? undefined : editor;
  const [draft, setDraft] = useState<TagDraft>(() => (tag ? draftFrom(tag) : newDraft()));

  const save = useMutation({
    mutationFn: () =>
      tag ? novelApi.updateTag(tag.id, tagInput(draft)) : novelApi.createTag(tagInput(draft)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["novel-tags"] });
      onSaved();
    },
  });

  return (
    <div className="stack">
      <Input
        label="标签名称"
        placeholder="例如：热血"
        value={draft.name}
        onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
        required
      />
      <Input
        label="别名"
        placeholder="hot-blooded"
        value={draft.slug}
        onChange={(event) => setDraft((current) => ({ ...current, slug: event.target.value }))}
        description="用于筛选链接。名称和别名都不能与现有标签重复。"
        required
      />
      <Input
        label="标签分组"
        placeholder="style"
        value={draft.tagGroup}
        onChange={(event) => setDraft((current) => ({ ...current, tagGroup: event.target.value }))}
        description="例如 style、theme 或 audience，用于组织同类标签。"
      />
      {save.isError ? <Alert tone="danger" title="保存失败">{apiErrorMessage(save.error)}</Alert> : null}
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Button variant="ghost" onClick={onSaved}>
          取消
        </Button>
        <Button
          onClick={() => save.mutate()}
          loading={save.isPending}
          disabled={!draft.name.trim() || !draft.slug.trim()}
        >
          保存标签
        </Button>
      </div>
    </div>
  );
}

export default function NovelTagsPage() {
  const queryClient = useQueryClient();
  const [editor, setEditor] = useState<TagEditor | null>(null);
  const [deleting, setDeleting] = useState<NovelTag | null>(null);

  const tags = useQuery({
    queryKey: ["novel-tags"],
    queryFn: () => novelApi.listTags(),
  });

  const remove = useMutation({
    mutationFn: (id: number) => novelApi.deleteTag(id),
    onSuccess: async () => {
      setDeleting(null);
      await queryClient.invalidateQueries({ queryKey: ["novel-tags"] });
    },
  });

  const rows = tags.data?.data.items ?? [];
  const columns: DataColumn<NovelTag>[] = [
    { key: "name", label: "标签" },
    {
      key: "slug",
      label: "别名",
      width: 220,
      render: (value) => <span className="mono muted">{String(value ?? "未设置")}</span>,
    },
    {
      key: "tag_group",
      label: "分组",
      width: 140,
      render: (value) => <Badge tone="neutral">{String(value ?? "style")}</Badge>,
    },
    {
      key: "usage_count",
      label: "已使用",
      numeric: true,
      width: 96,
      render: (value) => <span className="num">{String(value ?? 0)}</span>,
    },
    {
      key: "actions",
      label: "操作",
      sortable: false,
      width: 200,
      render: (_value, row) => (
        <span className="row">
          <Button variant="secondary" size="sm" onClick={() => setEditor(row)}>
            编辑标签
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              remove.reset();
              setDeleting(row);
            }}
          >
            删除
          </Button>
        </span>
      ),
    },
  ];

  const open = editor !== null;
  const activeEditor = editor ?? "create";

  return (
    <>
      <PageHeader
        title="小说标签"
        description="维护作品的筛选标签与标签分组。"
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => tags.refetch()}>
              刷新
            </Button>
            <Button onClick={() => setEditor("create")}>新建标签</Button>
          </>
        }
      />

      <DataTable
        rows={rows}
        columns={columns}
        rowKey="id"
        caption="小说标签列表"
        loading={tags.isLoading}
        emptyTitle="还没有小说标签"
        emptyDescription="创建标签后，管理员可以在作品资料中关联它。"
        emptyAction={<Button variant="secondary" onClick={() => setEditor("create")}>新建标签</Button>}
        total={rows.length}
        error={
          tags.isError ? (
            <div style={{ padding: "var(--space-4)" }}>
              <Alert tone="danger" title="无法读取小说标签">
                <span className="row">
                  <span>{apiErrorMessage(tags.error)}</span>
                  <Button variant="secondary" size="sm" onClick={() => tags.refetch()}>
                    重试
                  </Button>
                </span>
              </Alert>
            </div>
          ) : undefined
        }
      />

      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setEditor(null);
        }}
      >
        <DialogContent
          title={editor === "create" ? "新建标签" : "编辑标签"}
          description={editor && editor !== "create" ? editor.name : "保存后可用于作品筛选和关联。"}
        >
          {open ? (
            <TagEditorForm
              key={activeEditor === "create" ? "create" : `edit-${activeEditor.id}`}
              editor={activeEditor}
              onSaved={() => setEditor(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(null);
            remove.reset();
          }
        }}
        title={`删除标签「${deleting?.name ?? ""}」？`}
        description={deleting?.slug ? `别名 ${deleting.slug}` : "标签会从作品筛选与关联中一并移除。"}
        warning={
          Number(deleting?.usage_count ?? 0) > 0
            ? `该标签已用于 ${Number(deleting?.usage_count ?? 0)} 部作品，删除后会从这些作品上解除关联。`
            : undefined
        }
        error={remove.isError ? apiErrorMessage(remove.error) : null}
        pending={remove.isPending}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id);
        }}
      />
    </>
  );
}
