"use client";

import { useReducer, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { OrderedRows } from "@/components/admin/OrderedRows";
import type { OrderedRowItem } from "@/components/admin/OrderedRows";
import { PageHeader } from "@/components/admin/PageHeader";
import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { Input } from "@/components/uiora/input/input";
import { NumberField } from "@/components/uiora/number-field/number-field";
import { Select } from "@/components/uiora/select/select";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { Switch } from "@/components/uiora/switch/switch";
import { novelApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { NovelCategory, NovelCategoryInput } from "@/lib/api/types";

const CHANNEL_OPTIONS = [
  { value: "male", label: "男频" },
  { value: "female", label: "女频" },
  { value: "publish", label: "出版" },
];

const CHANNEL_LABEL: Record<string, string> = {
  male: "男频",
  female: "女频",
  publish: "出版",
};

interface CategoryDraft {
  parentId: number;
  channel: string;
  name: string;
  slug: string;
  sortOrder: number;
  iconURL: string;
  isVisible: boolean;
}

function depthOf(category: NovelCategory): number {
  return Math.max(0, category.path.split("/").filter(Boolean).length - 1);
}

function indentedName(category: NovelCategory): string {
  return `${"　".repeat(depthOf(category))}${category.name}`;
}

function newDraft(parentId = 0, sortOrder = 0): CategoryDraft {
  return {
    parentId,
    channel: "male",
    name: "",
    slug: "",
    sortOrder,
    iconURL: "",
    isVisible: true,
  };
}

function draftFrom(category: NovelCategory): CategoryDraft {
  return {
    parentId: category.parent_id,
    channel: category.channel || "male",
    name: category.name,
    slug: category.slug,
    sortOrder: category.sort_order,
    iconURL: category.icon_url ?? "",
    isVisible: category.is_visible,
  };
}

function categoryInput(draft: CategoryDraft): NovelCategoryInput {
  return {
    parent_id: draft.parentId,
    content_type: "novel",
    channel: draft.channel,
    name: draft.name.trim(),
    slug: draft.slug.trim(),
    sort_order: draft.sortOrder,
    icon_url: draft.iconURL.trim(),
    is_visible: draft.isVisible,
  };
}

/** The next free position under a parent, so a new category lands at the end. */
function nextSort(categories: NovelCategory[], parentId: number): number {
  return categories
    .filter((category) => category.parent_id === parentId)
    .reduce((next, category) => Math.max(next, Number(category.sort_order ?? 0) + 1), 0);
}

function parentOptions(categories: NovelCategory[], editing?: NovelCategory) {
  const candidates = editing
    ? categories.filter((candidate) => candidate.id !== editing.id && !candidate.path.startsWith(editing.path))
    : categories;

  return [
    { value: "0", label: "不设置上级分类" },
    ...candidates.map((category) => ({
      value: String(category.id),
      label: indentedName(category),
    })),
  ];
}

/**
 * Resolve a dropped order into at most one sibling reorder.
 *
 * The list is the flattened tree, so a drag can land a row inside another
 * parent's block. The API only rewrites sibling positions (all ids must share
 * a parent), so a drop is accepted only when it can be read as one sibling
 * list moving. Everything else is a cross-parent drag and is refused.
 */
function resolveSiblingOrder(rows: NovelCategory[], nextIds: number[]): number[] | null {
  if (rows.length === 0 || nextIds.length !== rows.length) return null;

  const byId = new Map<number, NovelCategory>();
  for (const row of rows) byId.set(row.id, row);
  if (nextIds.some((id) => !byId.has(id))) return null;

  // A category whose parent is missing from the list is rendered at the root,
  // mirroring how the server flattens a forest.
  const parentKey = (row: NovelCategory): number =>
    row.parent_id !== 0 && byId.has(row.parent_id) ? row.parent_id : 0;

  const previous = new Map<number, number[]>();
  for (const row of rows) {
    const siblings = previous.get(parentKey(row));
    if (siblings) siblings.push(row.id);
    else previous.set(parentKey(row), [row.id]);
  }

  const next = new Map<number, number[]>();
  for (const id of nextIds) {
    const row = byId.get(id);
    if (!row) return null;
    const siblings = next.get(parentKey(row));
    if (siblings) siblings.push(id);
    else next.set(parentKey(row), [id]);
  }

  // A single-row drag can reorder exactly one sibling list.
  let changedParent: number | null = null;
  for (const [parentId, ids] of next) {
    const before = previous.get(parentId);
    if (!before || before.length !== ids.length) return null;
    if (before.every((id, index) => id === ids[index])) continue;
    if (changedParent !== null) return null;
    changedParent = parentId;
  }
  if (changedParent === null) return null;

  // Walking the tree with the reordered sibling list must reproduce the drop
  // exactly. This rejects a drop that interleaves two parents' blocks, such as
  // one that lands between a category and its children.
  const rebuilt: number[] = [];
  const seen = new Set<number>();
  const walk = (ids: number[]): boolean => {
    for (const id of ids) {
      if (seen.has(id)) return false;
      seen.add(id);
      rebuilt.push(id);
      const children = next.get(id);
      if (children && !walk(children)) return false;
    }
    return true;
  };
  if (!walk(next.get(0) ?? [])) return null;
  if (rebuilt.length !== nextIds.length) return null;
  if (rebuilt.some((id, index) => id !== nextIds[index])) return null;

  return next.get(changedParent) ?? null;
}

function CategoryEditorForm({
  category,
  parentId,
  defaultSort,
  categories,
  onClose,
  onAddChild,
  onDelete,
}: {
  category?: NovelCategory;
  parentId?: number;
  defaultSort?: number;
  categories: NovelCategory[];
  onClose: () => void;
  onAddChild?: () => void;
  onDelete?: () => Promise<unknown>;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<CategoryDraft>(() =>
    category ? draftFrom(category) : newDraft(parentId, defaultSort),
  );

  const save = useMutation({
    mutationFn: async () => {
      const body = categoryInput(draft);
      if (!category) return novelApi.createCategory(body);

      const result = await novelApi.updateCategory(category.id, body);
      if (draft.parentId !== category.parent_id) {
        await novelApi.moveCategory(category.id, draft.parentId);
      }
      return result;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["novel-categories"] });
      onClose();
    },
  });

  return (
    <div className="stack">
      <Input
        label="分类名称"
        placeholder="例如：玄幻"
        value={draft.name}
        onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
        required
      />
      <Input
        label="别名"
        placeholder="xuanhuan"
        value={draft.slug}
        onChange={(event) => setDraft((current) => ({ ...current, slug: event.target.value }))}
        description="用于稳定的分类链接。保存后不能与现有分类重复。"
        required
      />
      <Select
        label="上级分类"
        value={String(draft.parentId)}
        onValueChange={(value) => setDraft((current) => ({ ...current, parentId: Number(value) || 0 }))}
        options={parentOptions(categories, category)}
        description={category ? "调整上级分类会连同全部子分类一起移动。" : "可留在根级，也可作为现有分类的子分类。"}
      />
      <Select
        label="频道"
        value={draft.channel}
        onValueChange={(value) => setDraft((current) => ({ ...current, channel: value }))}
        options={CHANNEL_OPTIONS}
      />
      <NumberField
        label="排序"
        value={draft.sortOrder}
        onValueChange={(value) => setDraft((current) => ({ ...current, sortOrder: value }))}
        min={0}
        max={100000}
        step={1}
        description="数值越小越靠前。拖动列表调整顺序会重写这一列。"
      />
      <Input
        label="图标地址"
        placeholder="可选的图片地址"
        value={draft.iconURL}
        onChange={(event) => setDraft((current) => ({ ...current, iconURL: event.target.value }))}
        description="不填时使用分类名称展示。"
      />
      <div className="form-row" style={{ padding: 0, border: 0 }}>
        <div>
          <p className="form-row-label">前台可见</p>
          <p className="form-row-help">隐藏的分类不会出现在作者的新建作品页和读者书库中。</p>
        </div>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <Switch
            checked={draft.isVisible}
            onCheckedChange={(checked) => setDraft((current) => ({ ...current, isVisible: checked }))}
            aria-label="前台可见"
          />
        </div>
      </div>
      {save.isError ? <Alert tone="danger" title="保存失败">{apiErrorMessage(save.error)}</Alert> : null}
      <div className="ordered-row-actions">
        {onAddChild ? (
          <span style={{ marginInlineEnd: "auto" }}>
            <Button variant="ghost" onClick={onAddChild}>
              添加子分类
            </Button>
          </span>
        ) : null}
        {onDelete ? (
          <ConfirmMorph
            label="删除"
            prompt={`删除「${category?.name ?? draft.name}」？`}
            confirmLabel="删除"
            pendingLabel="正在删除"
            doneLabel="已删除"
            errorLabel="删除失败"
            onConfirm={onDelete}
          />
        ) : null}
        <Button variant="ghost" onClick={onClose}>
          取消
        </Button>
        <Button
          onClick={() => save.mutate()}
          loading={save.isPending}
          disabled={!draft.name.trim() || !draft.slug.trim()}
        >
          保存分类
        </Button>
      </div>
    </div>
  );
}

export default function NovelCategoriesPage() {
  const queryClient = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  // `null` when closed; otherwise the parent a new category will be created under.
  const [creating, setCreating] = useState<number | null>(null);
  const [orderError, setOrderError] = useState("");
  const [orderNotice, setOrderNotice] = useState("");
  // OrderedRows is controlled, so a refused drop must still produce a render for
  // the moved row to spring back and for the reorder engine to reset.
  const [, rerender] = useReducer((count: number) => count + 1, 0);

  const categories = useQuery({
    queryKey: ["novel-categories"],
    queryFn: () => novelApi.listCategories(),
  });

  const rows = categories.data?.data.items ?? [];

  const reorder = useMutation({
    mutationFn: (ids: number[]) => novelApi.reorderCategories(ids),
    onError: (error) => setOrderError(apiErrorMessage(error)),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["novel-categories"] });
    },
  });

  const remove = useMutation({
    mutationFn: (id: number) => novelApi.deleteCategory(id),
    onSuccess: async () => {
      setOpenId(null);
      await queryClient.invalidateQueries({ queryKey: ["novel-categories"] });
    },
  });

  function openCreate(parentId: number) {
    setOpenId(null);
    setCreating(parentId);
  }

  const items: OrderedRowItem[] = rows.map((row) => {
    const depth = depthOf(row);
    return {
      id: String(row.id),
      title: row.name,
      detail: [
        CHANNEL_LABEL[row.channel] ?? "未设置",
        row.slug,
        `${Number(row.item_count ?? 0)} 部作品`,
      ]
        .filter(Boolean)
        .join(" · "),
      leading: (
        <span
          aria-hidden="true"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "flex-end",
            width: `calc(${depth} * var(--space-4) + var(--space-3))`,
            color: "var(--text-muted)",
          }}
        >
          {depth > 0 ? "└" : null}
        </span>
      ),
      trailing: (
        <Badge tone={row.is_visible ? "success" : "neutral"}>
          {row.is_visible ? "显示" : "隐藏"}
        </Badge>
      ),
      // The editor seeds itself from the category, so it is defined for every
      // row and only mounted for the open one.
      body: (
        <CategoryEditorForm
          category={row}
          categories={rows}
          onClose={() => setOpenId(null)}
          onAddChild={() => openCreate(row.id)}
          onDelete={() => remove.mutateAsync(row.id).then(() => undefined)}
        />
      ),
    };
  });

  return (
    <>
      <PageHeader
        title="小说分类"
        description="拖动调整同一父级下的分类顺序，展开一行即可编辑。"
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => categories.refetch()}>
              刷新
            </Button>
            <Button onClick={() => openCreate(0)}>新建分类</Button>
          </>
        }
      />

      {orderNotice ? (
        <div style={{ marginBottom: "var(--space-4)" }}>
          <Alert tone="warning" title="无法调整顺序" onDismiss={() => setOrderNotice("")}>
            {orderNotice}
          </Alert>
        </div>
      ) : null}

      {orderError ? (
        <div style={{ marginBottom: "var(--space-4)" }}>
          <Alert tone="danger" title="保存顺序失败" onDismiss={() => setOrderError("")}>
            {orderError}
          </Alert>
        </div>
      ) : null}

      {/* The confirm control can only say "删除失败"; the reason (a category with
          children, or one still in use) belongs in the server's message. */}
      {remove.isError ? (
        <div style={{ marginBottom: "var(--space-4)" }}>
          <Alert tone="danger" title="删除失败" onDismiss={() => remove.reset()}>
            {apiErrorMessage(remove.error)}
          </Alert>
        </div>
      ) : null}

      {categories.isLoading ? (
        <Skeleton lines={5} label="正在载入小说分类" />
      ) : categories.isError ? (
        <Alert tone="danger" title="无法读取小说分类">
          <span className="row">
            <span>{apiErrorMessage(categories.error)}</span>
            <Button variant="secondary" size="sm" onClick={() => categories.refetch()}>
              重试
            </Button>
          </span>
        </Alert>
      ) : (
        <OrderedRows
          items={items}
          label="小说分类树"
          openId={openId}
          onOpenChange={(id) => {
            if (id) setCreating(null);
            setOpenId(id);
          }}
          onReorder={(next) => {
            const siblingIds = resolveSiblingOrder(
              rows,
              next.map((item) => Number(item.id)),
            );
            if (!siblingIds) {
              setOrderError("");
              setOrderNotice("分类只能在同一父级下拖动排序。");
              rerender();
              return;
            }
            setOrderNotice("");
            setOrderError("");
            reorder.mutate(siblingIds);
          }}
          empty={
            <div className="data-card" style={{ padding: "var(--space-8)", textAlign: "center" }}>
              <p className="muted">还没有小说分类。</p>
              <Button variant="secondary" onClick={() => openCreate(0)}>
                新建分类
              </Button>
            </div>
          }
        />
      )}

      <p className="form-row-help" style={{ marginTop: "var(--space-3)" }}>
        列表顺序即前台分类的展示顺序。拖动左侧手柄，或用方向键调整。
      </p>

      {/* A brand-new category has no position yet, so it is edited in a plain
          card below the list instead of entering the orderable rows. */}
      {creating !== null ? (
        <div className="form-group" style={{ marginTop: "var(--space-5)", padding: "var(--space-5)" }}>
          <h2 style={{ marginBottom: "var(--space-4)", fontSize: "var(--text-lg)" }}>
            {creating > 0
              ? `在「${rows.find((row) => row.id === creating)?.name ?? "上级分类"}」下新建分类`
              : "新建分类"}
          </h2>
          <CategoryEditorForm
            key={`create-${creating}`}
            parentId={creating}
            defaultSort={nextSort(rows, creating)}
            categories={rows}
            onClose={() => setCreating(null)}
          />
        </div>
      ) : null}
    </>
  );
}
