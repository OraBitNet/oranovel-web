"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { Input } from "@/components/arc/input/input";
import { Select } from "@/components/arc/select/select";
import { Switch } from "@/components/arc/switch/switch";
import { ConfirmDeleteDialog } from "@/components/admin/ConfirmDeleteDialog";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/admin/PageHeader";
import { pagesApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { ContentPageRow } from "@/lib/api/types";
import { timeText } from "@/lib/site";

import { ContentPageDrawer, type DrawerTarget } from "./ContentPageDrawer";
import { ContentPageRevisions } from "./ContentPageRevisions";
import styles from "./content-pages.module.css";

const statusLabel: Record<string, string> = {
  draft: "草稿",
  published: "已发布",
  archived: "已归档",
};

const statusTone: Record<string, "neutral" | "success" | "warning"> = {
  draft: "neutral",
  published: "success",
  archived: "warning",
};

/**
 * 站点内容页（公告 / 单页）后台。
 *
 * 页面只做三件事：筛选、看状态、触发动作。正文编辑在抽屉里完成，
 * 因为公告的正文很长，挤在列表里既看不清也容易误操作。
 *
 * 状态列刻意同时显示「发布状态」与「是否有未发布改动」：管理员最常犯的
 * 错误是改完正文以为已经上线，而线上其实还是旧快照。
 */
export default function ContentPagesPage() {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState("all");
  const [status, setStatus] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const [drawer, setDrawer] = useState<DrawerTarget | null>(null);
  const [historyId, setHistoryId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<ContentPageRow | null>(null);

  const list = useQuery({
    queryKey: ["content-pages", { kind, status, keyword, includeDeleted, page }],
    queryFn: () =>
      pagesApi.list({
        kind: kind === "all" ? undefined : kind,
        status: status === "all" ? undefined : status,
        keyword: keyword.trim() || undefined,
        include_deleted: includeDeleted ? 1 : undefined,
        page,
        page_size: 20,
      }),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["content-pages"] });

  const publish = useMutation({
    mutationFn: (id: number) => pagesApi.publish(id),
    onSuccess: invalidate,
  });

  const unpublish = useMutation({
    mutationFn: (id: number) => pagesApi.setStatus(id, "unpublish"),
    onSuccess: invalidate,
  });

  const restore = useMutation({
    mutationFn: (id: number) => pagesApi.restore(id),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: number) => pagesApi.remove(id),
    onSuccess: async () => {
      setDeleting(null);
      await invalidate();
    },
  });

  const rows = list.data?.data.items ?? [];
  const actionError = publish.error ?? unpublish.error ?? restore.error;

  const columns: DataColumn<ContentPageRow>[] = [
    {
      key: "title",
      label: "标题",
      render: (_value, row) => (
        <div className={styles.titleCell}>
          <span className={styles.titleText}>{row.title}</span>
          <span className={styles.hash}>/p/{row.slug}</span>
        </div>
      ),
    },
    {
      key: "kind",
      label: "类型",
      width: 90,
      render: (value) => (
        <Badge tone="neutral">{value === "page" ? "单页" : "公告"}</Badge>
      ),
    },
    {
      key: "status",
      label: "状态",
      width: 160,
      render: (_value, row) => (
        <span className={styles.statusCell}>
          <Badge tone={statusTone[row.status] ?? "neutral"}>
            {statusLabel[row.status] ?? row.status}
          </Badge>
          {row.has_unpublished_changes ? <Badge tone="warning">未发布改动</Badge> : null}
          {row.deleted_at ? <Badge tone="neutral">已删除</Badge> : null}
        </span>
      ),
    },
    {
      key: "version",
      label: "线上版本",
      width: 150,
      render: (_value, row) =>
        row.published_revision_id ? (
          <span className={styles.muted}>
            v{row.version}
            {row.published_at ? ` · ${timeText(row.published_at)}` : ""}
          </span>
        ) : (
          <span className={styles.muted}>未发布</span>
        ),
    },
    {
      key: "updated_at",
      label: "更新于",
      width: 120,
      render: (value) => <span className={styles.muted}>{timeText(String(value ?? ""))}</span>,
    },
    {
      key: "actions",
      label: "操作",
      sortable: false,
      width: 320,
      render: (_value, row) => (
        <span className={styles.rowActions}>
          {row.deleted_at ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => restore.mutate(row.id)}
              loading={restore.isPending && restore.variables === row.id}
            >
              恢复
            </Button>
          ) : (
            <>
              <Button variant="secondary" size="sm" onClick={() => setDrawer({ mode: "edit", id: row.id })}>
                编辑
              </Button>
              {row.status === "published" ? (
                <Button variant="ghost" size="sm" onClick={() => unpublish.mutate(row.id)}>
                  下线
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => publish.mutate(row.id)}
                  loading={publish.isPending && publish.variables === row.id}
                >
                  发布
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={() => setHistoryId(row.id)}>
                历史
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
            </>
          )}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="站点内容"
        description="发布公告与单页（活动规则、帮助说明）。协议正文不在后台编辑，它随版本发布。"
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => list.refetch()}>
              刷新
            </Button>
            <Button onClick={() => setDrawer({ mode: "create" })}>新建内容</Button>
          </>
        }
      />

      <div className={styles.filters}>
        <Select
          label="类型"
          hideLabel
          value={kind}
          onValueChange={(value) => {
            setKind(value);
            setPage(1);
          }}
          options={[
            { value: "all", label: "全部类型" },
            { value: "announcement", label: "公告" },
            { value: "page", label: "单页" },
          ]}
        />
        <Select
          label="状态"
          hideLabel
          value={status}
          onValueChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          options={[
            { value: "all", label: "全部状态" },
            { value: "draft", label: "草稿" },
            { value: "published", label: "已发布" },
            { value: "archived", label: "已归档" },
          ]}
        />
        <Input
          label="搜索"
          hideLabel
          placeholder="按标题或地址搜索"
          value={keyword}
          onChange={(event) => {
            setKeyword(event.target.value);
            setPage(1);
          }}
        />
        <Switch
          label="含已删除"
          checked={includeDeleted}
          onCheckedChange={(value) => {
            setIncludeDeleted(value);
            setPage(1);
          }}
        />
      </div>

      {actionError ? (
        <Alert tone="danger" title="操作未完成">
          {apiErrorMessage(actionError)}
        </Alert>
      ) : null}

      <DataTable
        rows={rows}
        columns={columns}
        rowKey="id"
        caption="站点内容列表"
        loading={list.isLoading}
        emptyTitle="还没有内容"
        emptyDescription="公告与单页发布后会出现在前台，草稿只有管理员能看到。"
        emptyAction={<Button variant="secondary" onClick={() => setDrawer({ mode: "create" })}>新建内容</Button>}
        total={list.data?.data.total}
        page={page}
        pageSize={20}
        onPageChange={setPage}
        error={
          list.isError ? (
            <div style={{ padding: "var(--space-4)" }}>
              <Alert tone="danger" title="无法读取内容列表">
                <span className="row">
                  <span>{apiErrorMessage(list.error)}</span>
                  <Button variant="secondary" size="sm" onClick={() => list.refetch()}>
                    重试
                  </Button>
                </span>
              </Alert>
            </div>
          ) : undefined
        }
      />

      <ContentPageDrawer target={drawer} onClose={() => setDrawer(null)} />
      <ContentPageRevisions pageId={historyId} onClose={() => setHistoryId(null)} />

      <ConfirmDeleteDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(null);
            remove.reset();
          }
        }}
        title={`删除「${deleting?.title ?? ""}」？`}
        description="删除是软删除：内容会从列表中消失，但地址不会被释放，历史快照也会保留。"
        warning={
          deleting?.status === "published"
            ? "该内容已发布。请先下线再删除，避免前台页面在无人察觉时消失。"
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
