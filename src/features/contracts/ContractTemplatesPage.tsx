"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { Accordion } from "@/components/arc/accordion/accordion";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import type { BadgeTone } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog";
import { Drawer, DrawerContent } from "@/components/arc/drawer/drawer";
import { Input } from "@/components/arc/input/input";
import { Select } from "@/components/arc/select/select";
import { SplitButton } from "@/components/arc/split-button/split-button";
import { Textarea } from "@/components/arc/textarea/textarea";
import { contractsApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type {
  ContractTemplateRevision,
  ContractTemplateRow,
} from "@/lib/api/types";

const PAGE_SIZE = 20;

const KIND_META: Record<string, string> = {
  author_main: "账号主合同",
  book_grant: "作品授权单",
};

const STATUS_META: Record<string, { label: string; tone: BadgeTone }> = {
  draft: { label: "草稿", tone: "neutral" },
  published: { label: "已发布", tone: "success" },
  archived: { label: "已归档", tone: "warning" },
};

const STATUS_OPTIONS = [
  { value: "all", label: "全部状态" },
  { value: "draft", label: "草稿" },
  { value: "published", label: "已发布" },
  { value: "archived", label: "已归档" },
];

const KIND_OPTIONS = [
  { value: "all", label: "全部类型" },
  { value: "author_main", label: "账号主合同" },
  { value: "book_grant", label: "作品授权单" },
];

type DrawerTarget = { mode: "create" } | { mode: "edit"; id: number };

type ConfirmTarget = { action: "publish" | "archive"; row: ContractTemplateRow };

function timeOf(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("zh-CN", { hour12: false });
}

function statusMeta(status: unknown) {
  const key = String(status ?? "");
  return STATUS_META[key] ?? { label: key || "—", tone: "neutral" as BadgeTone };
}

/** 后端时间转成 <input type="datetime-local"> 接受的形式（本地时区，无秒）。 */
function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** datetime-local 的值带时区偏移，交给后端前转成 RFC3339。 */
function fromLocalInput(value: string): string {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div style={{ padding: "var(--space-4)" }}>
      <Alert tone="danger" title="加载失败">
        <span className="row">
          <span>{message}</span>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            重试
          </Button>
        </span>
      </Alert>
    </div>
  );
}

/**
 * 合同模板管理。
 *
 * 与站点内容的区别：模板的正文是「条款」，改草稿不改变已发布快照，
 * 作者签约时引用的是快照版本。因此保存与发布必须是两个动作，历史版本
 * 只读展示，归档后不能再编辑、也不能发起新签约。
 */
export default function ContractTemplatesPage() {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState("all");
  const [status, setStatus] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<DrawerTarget | null>(null);
  const [confirming, setConfirming] = useState<ConfirmTarget | null>(null);

  const list = useQuery({
    queryKey: ["contract-templates", { kind, status, keyword, page }],
    queryFn: () =>
      contractsApi.listTemplates({
        kind: kind === "all" ? undefined : kind,
        status: status === "all" ? undefined : status,
        keyword: keyword.trim() || undefined,
        page,
        page_size: PAGE_SIZE,
      }),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["contract-templates"] });

  const publish = useMutation({
    mutationFn: (id: number) => contractsApi.publishTemplate(id),
    onSuccess: async () => {
      setConfirming(null);
      await invalidate();
    },
  });

  const archive = useMutation({
    mutationFn: (id: number) => contractsApi.archiveTemplate(id),
    onSuccess: async () => {
      setConfirming(null);
      await invalidate();
    },
  });

  const openConfirm = (action: ConfirmTarget["action"], row: ContractTemplateRow) => {
    publish.reset();
    archive.reset();
    setConfirming({ action, row });
  };

  const rows = list.data?.data?.items ?? [];
  const confirmPending = confirming?.action === "archive" ? archive.isPending : publish.isPending;
  const confirmError = confirming?.action === "archive" ? archive.error : publish.error;

  const columns: DataColumn<ContractTemplateRow>[] = [
    {
      key: "template_key",
      label: "模板键",
      render: (_value, row) => <span className="mono">{row.template_key}</span>,
    },
    {
      key: "kind",
      label: "类型",
      width: 120,
      render: (_value, row) => <Badge tone="neutral">{KIND_META[row.kind] ?? row.kind}</Badge>,
    },
    {
      key: "title",
      label: "标题",
      render: (_value, row) => row.title || "—",
    },
    {
      key: "status",
      label: "状态",
      width: 110,
      render: (_value, row) => {
        const meta = statusMeta(row.status);
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
    {
      key: "current_revision_no",
      label: "当前版本",
      width: 150,
      render: (_value, row) =>
        row.current_revision_no ? (
          <span style={{ color: "var(--text-muted)" }}>
            v{row.current_revision_no}
            {row.effective_at ? ` · ${timeOf(row.effective_at)}` : ""}
          </span>
        ) : (
          <span style={{ color: "var(--text-muted)" }}>未发布</span>
        ),
    },
    {
      key: "updated_at",
      label: "更新于",
      width: 170,
      render: (_value, row) => (
        <span style={{ color: "var(--text-muted)" }}>{timeOf(row.updated_at)}</span>
      ),
    },
    {
      key: "actions",
      label: "操作",
      sortable: false,
      width: 220,
      render: (_value, row) =>
        row.status === "archived" ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setTarget({ mode: "edit", id: row.id })}
          >
            查看
          </Button>
        ) : (
          <SplitButton
            label="编辑"
            variant="secondary"
            onClick={() => setTarget({ mode: "edit", id: row.id })}
            actions={[
              { label: "发布", onSelect: () => openConfirm("publish", row) },
              { label: "归档", onSelect: () => openConfirm("archive", row), destructive: true },
            ]}
          />
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="合同模板"
        description="账号主合同与作品授权单的条款模板。发布后生成只读快照，作者签约时引用快照。"
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => list.refetch()}>
              刷新
            </Button>
            <Button onClick={() => setTarget({ mode: "create" })}>新建模板</Button>
          </>
        }
      />

      <div className="toolbar">
        <Select
          label="类型"
          hideLabel
          value={kind}
          options={KIND_OPTIONS}
          onValueChange={(value) => {
            setKind(value);
            setPage(1);
          }}
        />
        <Select
          label="状态"
          hideLabel
          value={status}
          options={STATUS_OPTIONS}
          onValueChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
        <Input
          label="搜索"
          hideLabel
          placeholder="按模板键或标题搜索"
          value={keyword}
          onChange={(event) => {
            setKeyword(event.target.value);
            setPage(1);
          }}
        />
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey="id"
        caption="合同模板列表"
        loading={list.isLoading}
        emptyTitle="还没有合同模板"
        emptyDescription="新建模板并发布后，作者才能在签约申请里选择条款版本。"
        emptyAction={
          <Button variant="secondary" onClick={() => setTarget({ mode: "create" })}>
            新建模板
          </Button>
        }
        page={page}
        pageSize={PAGE_SIZE}
        total={list.data?.data?.total}
        onPageChange={setPage}
        error={
          list.isError ? (
            <LoadError message={apiErrorMessage(list.error)} onRetry={() => list.refetch()} />
          ) : undefined
        }
      />

      <Dialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
      >
        <DialogContent
          title={confirming?.action === "archive" ? "归档合同模板" : "发布合同模板"}
          description={
            confirming
              ? `模板「${confirming.row.title || confirming.row.template_key}」`
              : undefined
          }
        >
          {confirming ? (
            <div className="stack">
              {confirming.action === "archive" ? (
                <Alert tone="warning" title="归档后不能再用于新签约">
                  已归档模板不可编辑；已签署的合同不受影响，如需继续使用请新建模板。
                </Alert>
              ) : (
                <p style={{ color: "var(--text-muted)", margin: 0 }}>
                  将按当前草稿生成新的发布快照，之后提交的签约申请会引用这一版条款。
                </p>
              )}
              {confirmError ? (
                <Alert tone="danger" title={confirming.action === "archive" ? "归档失败" : "发布失败"}>
                  {apiErrorMessage(confirmError)}
                </Alert>
              ) : null}
              <div className="row" style={{ justifyContent: "flex-end" }}>
                <Button variant="ghost" disabled={confirmPending} onClick={() => setConfirming(null)}>
                  取消
                </Button>
                <Button
                  variant={confirming.action === "archive" ? "danger" : "primary"}
                  loading={confirmPending}
                  onClick={() => {
                    if (confirming.action === "archive") {
                      archive.mutate(confirming.row.id);
                    } else {
                      publish.mutate(confirming.row.id);
                    }
                  }}
                >
                  {confirming.action === "archive" ? "确认归档" : "确认发布"}
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <TemplateDrawer target={target} onClose={() => setTarget(null)} />
    </>
  );
}

function TemplateDrawer({
  target,
  onClose,
}: {
  target: DrawerTarget | null;
  onClose: () => void;
}) {
  const editing = target?.mode === "edit" ? target.id : null;
  const detail = useQuery({
    queryKey: ["contract-template", editing],
    queryFn: () => contractsApi.getTemplate(editing as number),
    enabled: editing !== null,
  });

  return (
    <Drawer
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DrawerContent
        title={editing === null ? "新建合同模板" : "合同模板"}
        description={
          editing === null
            ? "保存为草稿；发布后才会生成可供签约的条款快照。"
            : "保存只改草稿，已发布快照与已签合同不受影响。"
        }
      >
        {editing !== null && detail.isLoading ? (
          <p style={{ color: "var(--text-muted)" }}>正在读取模板…</p>
        ) : (
          <TemplateForm
            key={editing === null ? "create" : `edit-${editing}`}
            editing={editing}
            loaded={detail.data?.data ?? null}
            onClose={onClose}
          />
        )}
      </DrawerContent>
    </Drawer>
  );
}

function TemplateForm({
  editing,
  loaded,
  onClose,
}: {
  editing: number | null;
  loaded: { template: ContractTemplateRow; revisions: ContractTemplateRevision[] } | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const template = loaded?.template ?? null;
  const revisions = loaded?.revisions ?? [];

  const [templateKey, setTemplateKey] = useState(template?.template_key ?? "");
  const [kind, setKind] = useState<string>(template?.kind ?? "author_main");
  const [title, setTitle] = useState(template?.title ?? "");
  const [body, setBody] = useState(template?.body_md ?? "");
  const [effectiveAt, setEffectiveAt] = useState(toLocalInput(template?.effective_at));

  const archived = template?.status === "archived";

  const save = useMutation({
    mutationFn: () => {
      const fields = {
        title: title.trim(),
        body_md: body,
        effective_at: fromLocalInput(effectiveAt),
      };
      if (editing === null) {
        return contractsApi.createTemplate({
          template_key: templateKey.trim(),
          kind,
          ...fields,
        });
      }
      return contractsApi.updateTemplate(editing, fields);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["contract-templates"] });
      if (editing !== null) {
        await queryClient.invalidateQueries({ queryKey: ["contract-template", editing] });
      }
      onClose();
    },
  });

  const revisionItems = revisions.map((revision) => ({
    title: `v${revision.revision_no} · ${timeOf(revision.published_at)}`,
    content: (
      <div className="stack">
        <span className="mono" style={{ color: "var(--text-muted)", overflowWrap: "anywhere" }}>
          {revision.content_hash}
        </span>
        <pre
          style={{
            whiteSpace: "pre-wrap",
            overflowWrap: "anywhere",
            maxHeight: 220,
            overflow: "auto",
            margin: 0,
          }}
        >
          {revision.body_md}
        </pre>
      </div>
    ),
  }));

  return (
    <div className="stack">
      {template ? (
        <div className="row" style={{ gap: "var(--space-2)", flexWrap: "wrap" }}>
          <Badge tone={statusMeta(template.status).tone}>{statusMeta(template.status).label}</Badge>
          <span style={{ color: "var(--text-muted)" }}>
            第 {template.current_revision_no ?? 0} 版 · 更新于 {timeOf(template.updated_at)}
          </span>
        </div>
      ) : null}

      <Input
        label="模板键"
        value={templateKey}
        onChange={(event) => setTemplateKey(event.target.value)}
        description={
          editing === null
            ? "全局唯一，小写字母与连字符；落库后不可修改。"
            : "模板键创建后不可修改。"
        }
        disabled={editing !== null}
        required
      />

      <Select
        label="类型"
        value={kind}
        options={[
          { value: "author_main", label: "账号主合同" },
          { value: "book_grant", label: "作品授权单" },
        ]}
        onValueChange={setKind}
        disabled={editing !== null}
      />

      <Input
        label="标题"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        description="作者在签约申请里看到的合同名称。"
        required
      />

      <Textarea
        label="条款正文（Markdown）"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={18}
        description="正文会在发布时生成内容哈希；作者签署时核对的就是这份快照。"
      />

      <Input
        label="生效时间"
        type="datetime-local"
        value={effectiveAt}
        onChange={(event) => setEffectiveAt(event.target.value)}
        description="留空表示发布即生效。"
      />

      {revisions.length ? (
        <div className="form-group">
          <span className="form-row-label">历史快照</span>
          <Accordion items={revisionItems} defaultOpen={-1} />
        </div>
      ) : null}

      {archived ? (
        <Alert tone="warning" title="模板已归档">
          已归档模板不可编辑，也不能用于新签约。如需继续使用请新建模板。
        </Alert>
      ) : null}

      {save.isError ? (
        <Alert tone="danger" title="保存失败">
          {apiErrorMessage(save.error)}
        </Alert>
      ) : null}

      <div className="row" style={{ justifyContent: "flex-end", gap: "var(--space-3)" }}>
        <Button variant="ghost" onClick={onClose} disabled={save.isPending}>
          取消
        </Button>
        <Button
          onClick={() => save.mutate()}
          loading={save.isPending}
          disabled={archived || !title.trim() || (editing === null && !templateKey.trim())}
        >
          保存草稿
        </Button>
      </div>

      {template && template.status !== "archived" ? (
        <p style={{ color: "var(--text-muted)", margin: 0 }}>
          保存后回到列表，在「编辑」下拉菜单里点「发布」生成新快照。
        </p>
      ) : null}
    </div>
  );
}

