"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import { ConfirmDeleteDialog } from "@/components/admin/ConfirmDeleteDialog";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { Select } from "@/components/arc/select/select";
import { novelApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { NovelBook } from "@/lib/api/types";
import type { DataColumn } from "@/components/admin/DataTable";

const PAGE_SIZE = 20;

/** The chapter list endpoint returns the list projection, not the full chapter row. */
interface ChapterRow {
  id: number;
  book_id: number;
  chapter_no: number;
  title: string;
  word_count: number;
  status: string;
  audit_status: string;
  has_pending: boolean;
  published_at?: string | null;
  [key: string]: unknown;
}

const CHAPTER_STATUS: Record<string, { label: string; tone: "success" | "info" | "neutral" | "warning" }> = {
  published: { label: "已发布", tone: "success" },
  scheduled: { label: "定时发布", tone: "info" },
  draft: { label: "草稿", tone: "neutral" },
};

const AUDIT_STATUS: Record<string, { label: string; tone: "success" | "info" | "neutral" | "warning" | "danger" }> = {
  approved: { label: "已过审", tone: "success" },
  pending_audit: { label: "待审核", tone: "warning" },
  rejected: { label: "已驳回", tone: "danger" },
};

function formatTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", { hour12: false });
}

export default function NovelChaptersPage() {
  const queryClient = useQueryClient();
  const [bookId, setBookId] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ChapterRow | null>(null);

  const books = useQuery({
    queryKey: ["novel-books", "picker"],
    queryFn: () => novelApi.listBooks({ page: 1, page_size: 60 }),
  });

  const bookOptions = ((books.data?.data.items ?? []) as unknown as NovelBook[]).map((book) => ({
    value: String(book.id),
    label: book.title,
  }));

  const selectedId = Number(bookId);

  const chapters = useQuery({
    queryKey: ["novel-chapters", selectedId, page],
    queryFn: () => novelApi.listChapters(selectedId, { page, page_size: PAGE_SIZE }),
    enabled: selectedId > 0,
  });

  const publish = useMutation({
    mutationFn: (chapterId: number) => novelApi.publishChapter(selectedId, chapterId),
    onMutate: (chapterId) => setBusy(`publish-${chapterId}`),
    onSettled: () => setBusy(null),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["novel-chapters", selectedId] }),
  });

  const approve = useMutation({
    mutationFn: (chapterId: number) => novelApi.approveChapter(selectedId, chapterId),
    onMutate: (chapterId) => setBusy(`approve-${chapterId}`),
    onSettled: () => setBusy(null),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["novel-chapters", selectedId] }),
  });

  const rows = (chapters.data?.data.items ?? []) as unknown as ChapterRow[];
  const total = chapters.data?.data.total ?? 0;
  const actionError = publish.error ?? approve.error;

  const remove = useMutation({
    mutationFn: (chapterId: number) => novelApi.deleteChapter(selectedId, chapterId),
    onSuccess: async () => {
      setDeleting(null);
      await queryClient.invalidateQueries({ queryKey: ["novel-chapters", selectedId] });
      // 章节数与字数变了，作品列表也要刷新。
      await queryClient.invalidateQueries({ queryKey: ["novel-books"] });
    },
  });

  const columns: DataColumn<ChapterRow>[] = [
    { key: "chapter_no", label: "章节号", numeric: true, width: 88 },
    { key: "title", label: "标题" },
    { key: "word_count", label: "字数", numeric: true, width: 96 },
    {
      key: "status",
      label: "状态",
      width: 110,
      render: (value) => {
        const state = CHAPTER_STATUS[String(value)];
        return <Badge tone={state?.tone ?? "neutral"}>{state?.label ?? String(value ?? "未知")}</Badge>;
      },
    },
    {
      key: "audit_status",
      label: "审核",
      width: 110,
      render: (value) => {
        const state = AUDIT_STATUS[String(value)];
        return <Badge tone={state?.tone ?? "neutral"}>{state?.label ?? String(value ?? "未知")}</Badge>;
      },
    },
    {
      key: "published_at",
      label: "发布时间",
      width: 180,
      render: (value) => <span className="num">{formatTime(value as string | null | undefined)}</span>,
    },
    {
      key: "actions",
      label: "操作",
      sortable: false,
      width: 240,
      render: (_value, row) => (
        <span className="row">
          <Button
            variant="secondary"
            size="sm"
            loading={busy === `publish-${row.id}`}
            disabled={row.status === "published"}
            onClick={() => publish.mutate(row.id)}
          >
            发布
          </Button>
          <Button
            variant="ghost"
            size="sm"
            loading={busy === `approve-${row.id}`}
            disabled={!row.has_pending}
            onClick={() => approve.mutate(row.id)}
          >
            通过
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

  return (
    <>
      <PageHeader title="小说章节" description="按作品查看章节、发布与审核。" />

      <div className="toolbar">
        <div style={{ width: "20rem" }}>
          <Select
            label="作品"
            hideLabel
            value={bookId}
            onValueChange={(value) => {
              setBookId(value);
              setPage(1);
            }}
            options={bookOptions}
            placeholder="先选择一部作品"
          />
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="toolbar-spacer"
          disabled={selectedId <= 0}
          onClick={() => chapters.refetch()}
        >
          刷新
        </Button>
      </div>
      <p
        className="muted"
        style={{ margin: "calc(var(--space-4) * -1) 0 var(--space-4)", fontSize: "var(--text-xs)" }}
      >
        列表按最新章节在前排列。
      </p>

      {books.isError ? (
        <Alert tone="danger" title="无法读取作品列表">
          <span className="row">
            <span>{apiErrorMessage(books.error)}</span>
            <Button variant="secondary" size="sm" onClick={() => books.refetch()}>
              重试
            </Button>
          </span>
        </Alert>
      ) : null}

      {actionError ? (
        <div style={{ marginBottom: "var(--space-4)" }}>
          <Alert tone="danger" title="操作失败" onDismiss={() => { publish.reset(); approve.reset(); }}>
            {apiErrorMessage(actionError)}
          </Alert>
        </div>
      ) : null}

      {selectedId <= 0 ? (
        <DataTable
          rows={[] as ChapterRow[]}
          columns={columns}
          rowKey="id"
          caption="章节列表"
          emptyTitle="先选择一部作品"
          emptyDescription="从上方选择作品后，这里会列出它的全部章节。"
        />
      ) : (
        <DataTable
          rows={rows}
          columns={columns}
          rowKey="id"
          caption="章节列表"
          loading={chapters.isLoading}
          emptyTitle="这部作品还没有章节"
          emptyDescription="作者在创作台保存章节后会出现在这里。"
          total={total}
          page={page}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          error={
            chapters.isError ? (
              <div style={{ padding: "var(--space-4)" }}>
                <Alert tone="danger" title="无法读取章节列表">
                  <span className="row">
                    <span>{apiErrorMessage(chapters.error)}</span>
                    <Button variant="secondary" size="sm" onClick={() => chapters.refetch()}>
                      重试
                    </Button>
                  </span>
                </Alert>
              </div>
            ) : undefined
          }
        />
      )}

      <ConfirmDeleteDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(null);
            remove.reset();
          }
        }}
        title={`删除第 ${Number(deleting?.chapter_no ?? 0)} 章「${deleting?.title ?? ""}」？`}
        description="章节会立即从作品与阅读页移除。"
        warning={
          deleting?.status === "published"
            ? "这一章已经发布：读者已购买的本章权益会失效，段评、章评与阅读记录会一并清除，操作不可恢复。"
            : "章节会立即删除，段评与章评一并清除，操作不可恢复。"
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
