"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import { ConfirmDeleteDialog } from "@/components/admin/ConfirmDeleteDialog";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { Input } from "@/components/arc/input/input";
import { Select } from "@/components/arc/select/select";
import { novelApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { NovelBook } from "@/lib/api/types";
import type { DataColumn } from "@/components/admin/DataTable";

const PAGE_SIZE = 20;

const STATUS_OPTIONS = [
  { value: "all", label: "全部状态" },
  { value: "serializing", label: "连载中" },
  { value: "completed", label: "已完结" },
  { value: "paused", label: "暂停" },
];

const BOOK_STATUS: Record<string, { label: string; tone: "success" | "info" | "neutral" }> = {
  serializing: { label: "连载中", tone: "success" },
  completed: { label: "已完结", tone: "info" },
  paused: { label: "暂停", tone: "neutral" },
};

const CHANNEL_LABEL: Record<string, string> = {
  male: "男频",
  female: "女频",
  publish: "出版",
};

function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function formatWords(words: number | undefined): string {
  const value = Number(words ?? 0);
  if (value <= 0) return "—";
  return `${(value / 10000).toFixed(value >= 100000 ? 0 : 1)} 万字`;
}

function CoverCell({ book }: { book: NovelBook }) {
  if (book.cover_url) {
    return (
      // 表格里的 40×53 缩略图：用原生 img 是有意的——封面在 API 子域，
      // 走 next/image 会让后台每个页面都依赖图片优化服务；这里的尺寸固定，
      // 浏览器缓存的收益比优化更直接。
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={book.cover_url}
        alt=""
        width={40}
        height={53}
        style={{ display: "block", width: 40, height: 53, objectFit: "cover", borderRadius: "0.375rem" }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      style={{
        display: "grid",
        placeItems: "center",
        width: 40,
        height: 53,
        borderRadius: "0.375rem",
        background: "var(--surface-muted)",
        color: "var(--text-muted)",
        fontSize: "var(--text-sm)",
      }}
    >
      {String(book.title ?? "书").slice(0, 1)}
    </span>
  );
}

/** 可见性只在非公开时显示：默认状态不值得占一列。 */
function VisibilityCell({ book }: { book: NovelBook }) {
  const visibility = String(book.visibility ?? "public");
  if (visibility === "hidden") return <Badge tone="warning">已隐藏</Badge>;
  if (visibility === "off_shelf") return <Badge tone="danger">已下架</Badge>;
  return null;
}

export default function NovelBooksPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState<NovelBook | null>(null);
  const debouncedKeyword = useDebounced(keyword);

  // 筛选条件变化时必须回到第一页：旧写法用 effect 监听筛选值再 setPage(1)，
  // 渲染期同步 setState 会触发级联渲染（React 19 视为错误）。改成在两个
  // 输入事件里直接重置页码。
  const changeKeyword = (value: string) => {
    setKeyword(value);
    setPage(1);
  };
  const changeStatus = (value: string) => {
    setStatus(value);
    setPage(1);
  };

  const books = useQuery({
    queryKey: ["novel-books", debouncedKeyword, status, page],
    queryFn: () =>
      novelApi.listBooks({
        q: debouncedKeyword,
        status: status === "all" ? "" : status,
        page,
        page_size: PAGE_SIZE,
      }),
  });

  const rows = (books.data?.data.items ?? []) as unknown as NovelBook[];
  const total = books.data?.data.total ?? 0;

  const remove = useMutation({
    mutationFn: (id: number) => novelApi.deleteBook(id),
    onSuccess: async () => {
      setDeleting(null);
      // 作品软删除后，章节页的作品选择器也要同步刷新。
      await queryClient.invalidateQueries({ queryKey: ["novel-books"] });
    },
  });

  const openEditor = (id: number) => router.push(`/admin/content/novel/books/${id}`);

  const columns: DataColumn<NovelBook>[] = [
    {
      key: "cover_url",
      label: "封面",
      sortable: false,
      width: 72,
      render: (_value, row) => <CoverCell book={row} />,
    },
    {
      key: "title",
      label: "书名",
      render: (value, row) => (
        <button
          type="button"
          onClick={() => openEditor(row.id)}
          style={{
            padding: 0,
            border: 0,
            background: "none",
            color: "inherit",
            font: "inherit",
            textAlign: "left",
            textDecoration: "underline",
            textUnderlineOffset: "3px",
            cursor: "pointer",
          }}
        >
          {String(value ?? "未命名")}
        </button>
      ),
    },
    {
      key: "author_name",
      label: "作者",
      width: 140,
      render: (_value, row) => (
        <span className="row" style={{ gap: "var(--space-2)" }}>
          <span>{row.author_name || `#${row.author_id}`}</span>
          <span className="mono muted">{row.author_id}</span>
        </span>
      ),
    },
    {
      key: "channel",
      label: "频道",
      width: 88,
      render: (value) => <Badge tone="neutral">{CHANNEL_LABEL[String(value)] ?? String(value ?? "—")}</Badge>,
    },
    {
      key: "status",
      label: "状态",
      width: 150,
      render: (value, row) => {
        const state = BOOK_STATUS[String(value)];
        return (
          <span className="row" style={{ gap: "var(--space-2)" }}>
            <Badge tone={state?.tone ?? "neutral"}>{state?.label ?? String(value ?? "未知")}</Badge>
            <VisibilityCell book={row} />
          </span>
        );
      },
    },
    {
      key: "total_words",
      label: "字数",
      numeric: true,
      width: 110,
      render: (value) => formatWords(Number(value)),
    },
    {
      key: "total_chapters",
      label: "章节数",
      numeric: true,
      width: 96,
    },
    {
      key: "actions",
      label: "操作",
      sortable: false,
      width: 168,
      render: (_value, row) => (
        <span className="row">
          <Button variant="secondary" size="sm" onClick={() => openEditor(row.id)}>
            编辑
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
      <PageHeader
        title="小说作品"
        description="编辑作品资料、封面与收费。"
        actions={
          <Button variant="ghost" size="sm" onClick={() => books.refetch()}>
            刷新
          </Button>
        }
      />

      <div className="toolbar">
        <div style={{ width: "16rem" }}>
          <Input
            label="关键词"
            hideLabel
            placeholder="搜索书名"
            value={keyword}
            onChange={(event) => changeKeyword(event.target.value)}
          />
        </div>
        <div style={{ width: "10rem" }}>
          <Select label="状态" hideLabel value={status} onValueChange={changeStatus} options={STATUS_OPTIONS} />
        </div>
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey="id"
        caption="小说作品列表"
        loading={books.isLoading}
        emptyTitle="没有符合条件的作品"
        emptyDescription="换个关键词或状态再试，或者先让作者创建作品。"
        total={total}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
        error={
          books.isError ? (
            <div style={{ padding: "var(--space-4)" }}>
              <Alert tone="danger" title="无法读取作品列表">
                <span className="row">
                  <span>{apiErrorMessage(books.error)}</span>
                  <Button variant="secondary" size="sm" onClick={() => books.refetch()}>
                    重试
                  </Button>
                </span>
              </Alert>
            </div>
          ) : undefined
        }
      />

      <ConfirmDeleteDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(null);
            remove.reset();
          }
        }}
        title={`删除作品「${deleting?.title ?? ""}」？`}
        description="作品会立即从后台与前台列表中移除。"
        warning={`这是软删除：作品共 ${Number(deleting?.total_chapters ?? 0)} 章，订阅、购买凭证与收益流水都会保留。需要按清理策略彻底擦除内容，请走「删除审核」。`}
        error={remove.isError ? apiErrorMessage(remove.error) : null}
        pending={remove.isPending}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id);
        }}
      />
    </>
  );
}
