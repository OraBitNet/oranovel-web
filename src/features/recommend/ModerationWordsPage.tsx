"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog";
import { Input } from "@/components/arc/input/input";
import { Select } from "@/components/arc/select/select";
import { moderationApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { ModerationWord } from "@/lib/api/types";
import type { DataColumn } from "@/components/admin/DataTable";

const PAGE_SIZE = 20;

interface WordRow extends ModerationWord {
  action_level?: string;
  is_enabled?: boolean;
}

const CATEGORY_OPTIONS = [
  { value: "", label: "全部分类" },
  { value: "general", label: "通用" },
  { value: "politics", label: "涉政" },
  { value: "porn", label: "色情" },
  { value: "violence", label: "暴力" },
  { value: "abuse", label: "辱骂" },
  { value: "ad", label: "广告" },
];

const LEVEL_OPTIONS = [
  { value: "review", label: "送审（review）" },
  { value: "mask", label: "屏蔽（mask）" },
  { value: "block", label: "拦截（block）" },
];

const LEVEL_META: Record<string, { label: string; tone: "warning" | "info" | "danger" | "neutral" }> = {
  review: { label: "送审", tone: "warning" },
  mask: { label: "屏蔽", tone: "info" },
  block: { label: "拦截", tone: "danger" },
};

function formatTime(value: string | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", { hour12: false });
}

export default function ModerationWordsPage() {
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [word, setWord] = useState("");
  const [wordCategory, setWordCategory] = useState("general");
  const [wordLevel, setWordLevel] = useState("review");

  const words = useQuery({
    queryKey: ["moderation-words", keyword, page],
    queryFn: () => moderationApi.listWords({ keyword, page, page_size: PAGE_SIZE }),
  });

  const save = useMutation({
    mutationFn: () =>
      moderationApi.saveWord({
        word: word.trim(),
        category: wordCategory,
        action_level: wordLevel,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["moderation-words"] });
      setAdding(false);
      setWord("");
      setWordCategory("general");
      setWordLevel("review");
    },
  });

  const remove = useMutation({
    mutationFn: (id: number) => moderationApi.deleteWord(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["moderation-words"] }),
  });

  const allRows = (words.data?.data.items ?? []) as unknown as WordRow[];
  // The list endpoint only filters by keyword, so a category choice narrows the
  // current page; pagination is hidden while it is active.
  const rows = category ? allRows.filter((row) => (row.category ?? "general") === category) : allRows;
  const total = words.data?.data.total ?? 0;

  const columns: DataColumn<WordRow>[] = [
    { key: "word", label: "词语", render: (value) => <span className="mono">{String(value ?? "")}</span> },
    {
      key: "category",
      label: "分类",
      width: 120,
      render: (value) => <span className="muted">{String(value ?? "general")}</span>,
    },
    {
      key: "action_level",
      label: "层级",
      width: 110,
      render: (value) => {
        const state = LEVEL_META[String(value)];
        return <Badge tone={state?.tone ?? "neutral"}>{state?.label ?? String(value ?? "—")}</Badge>;
      },
    },
    {
      key: "created_at",
      label: "创建时间",
      width: 190,
      render: (value) => <span className="num muted">{formatTime(value as string | undefined)}</span>,
    },
    {
      key: "actions",
      label: "操作",
      sortable: false,
      width: 140,
      render: (_value, row) => (
        <ConfirmMorph
          label="删除"
          prompt={`删除「${row.word}」？`}
          confirmLabel="删除"
          pendingLabel="正在删除"
          doneLabel="已删除"
          errorLabel="删除失败"
          onConfirm={() => remove.mutateAsync(row.id)}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="敏感词库"
        description="维护本地审核词表。"
        actions={<Button onClick={() => setAdding(true)}>新增词条</Button>}
      />

      <div className="toolbar">
        <div style={{ width: "16rem" }}>
          <Input
            label="搜索词语"
            hideLabel
            placeholder="输入关键词"
            value={keyword}
            onChange={(event) => {
              setKeyword(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <div style={{ width: "10rem" }}>
          <Select
            label="分类"
            hideLabel
            value={category}
            onValueChange={(value) => {
              setCategory(value);
              setPage(1);
            }}
            options={CATEGORY_OPTIONS}
          />
        </div>
        <Button variant="ghost" size="sm" className="toolbar-spacer" onClick={() => words.refetch()}>
          刷新
        </Button>
      </div>

      {remove.isError ? (
        <div style={{ marginBottom: "var(--space-4)" }}>
          <Alert tone="danger" title="删除失败" onDismiss={() => remove.reset()}>
            {apiErrorMessage(remove.error)}
          </Alert>
        </div>
      ) : null}

      <DataTable
        rows={rows}
        columns={columns}
        rowKey="id"
        caption="敏感词列表"
        loading={words.isLoading}
        emptyTitle={category ? "这个分类下没有词条" : "词库为空"}
        emptyDescription={
          category ? "换一个分类，或先新增一条该分类的词。" : "新增词条后，审核会自动加载新词。"
        }
        emptyAction={<Button variant="secondary" onClick={() => setAdding(true)}>新增词条</Button>}        total={category ? rows.length : total}
        page={category ? undefined : page}
        pageSize={PAGE_SIZE}
        onPageChange={category ? undefined : setPage}
        error={
          words.isError ? (
            <div style={{ padding: "var(--space-4)" }}>
              <Alert tone="danger" title="无法读取词库">
                <span className="row">
                  <span>{apiErrorMessage(words.error)}</span>
                  <Button variant="secondary" size="sm" onClick={() => words.refetch()}>
                    重试
                  </Button>
                </span>
              </Alert>
            </div>
          ) : undefined
        }
      />

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent title="新增词条" description="保存后立即热加载到本节点的审核自动机。">
          <div className="stack">
            <Input
              label="词语"
              value={word}
              onChange={(event) => setWord(event.target.value)}
              placeholder="要拦截或送审的词语"
              required
            />
            <Select
              label="分类"
              value={wordCategory}
              onValueChange={setWordCategory}
              options={CATEGORY_OPTIONS.filter((option) => option.value !== "")}
            />
            <Select
              label="层级"
              value={wordLevel}
              onValueChange={setWordLevel}
              options={LEVEL_OPTIONS}
              description="送审进入人工队列，屏蔽替换为星号，拦截直接拒绝。"
            />
            {save.isError ? <Alert tone="danger" title="保存失败">{apiErrorMessage(save.error)}</Alert> : null}
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <Button variant="ghost" onClick={() => setAdding(false)}>
                取消
              </Button>
              <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!word.trim()}>
                保存
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
