"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { usersApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { UserRow } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/AuthProvider";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { Input } from "@/components/arc/input/input";
import { Select } from "@/components/arc/select/select";

import { STATUS_FILTER, statusMeta, text, timeOf } from "./userStatus";
import { UserCreateDrawer } from "./components/UserCreateDrawer";
import { UserEditorDrawer } from "./components/UserEditorDrawer";

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Alert tone="danger" title="加载失败">
      <span className="row">
        <span>{message}</span>
        <Button variant="secondary" size="sm" onClick={onRetry}>
          重试
        </Button>
      </span>
    </Alert>
  );
}

export default function UsersListPage() {
  const queryClient = useQueryClient();
  const { has } = useAuth();
  const canEdit = has("users.edit");

  const [keywordDraft, setKeywordDraft] = useState("");
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  const [editorId, setEditorId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  const users = useQuery({
    queryKey: ["users", { keyword, status, page }],
    queryFn: () => usersApi.list({ keyword, status, page, page_size: 20 }),
  });

  function applyKeyword() {
    setKeyword(keywordDraft.trim());
    setPage(1);
  }

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ["users"] });
  }

  const rows = users.data?.data?.items ?? [];

  const columns: DataColumn<UserRow>[] = [
    {
      key: "id",
      label: "ID",
      numeric: true,
      render: (_value, row) => String(row.id),
    },
    {
      key: "username",
      label: "用户名",
      render: (_value, row) => text(row.username),
    },
    {
      key: "display_name",
      label: "昵称",
      render: (_value, row) => text(row.display_name),
    },
    {
      key: "email",
      label: "邮箱",
      render: (_value, row) => text(row.email),
    },
    {
      key: "phone",
      label: "手机号",
      render: (_value, row) => text(row.phone),
    },
    {
      key: "status",
      label: "状态",
      render: (_value, row) => {
        const meta = statusMeta(row.status);
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
    {
      key: "created_at",
      label: "注册时间",
      render: (_value, row) => timeOf(row.created_at),
    },
    {
      key: "last_login_at",
      label: "最后登录",
      render: (_value, row) => timeOf(row.last_login_at),
    },
    {
      key: "actions",
      label: "操作",
      width: 96,
      render: (_value, row) => (
        <Button variant="secondary" size="sm" onClick={() => setEditorId(Number(row.id))}>
          管理
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="用户管理"
        description="检索用户，编辑资料与状态、调整书币、管理第三方绑定。"
      />

      <div className="toolbar">
        <div style={{ width: 280 }}>
          <Input
            label="搜索"
            hideLabel
            placeholder="用户名 / 昵称 / 邮箱"
            value={keywordDraft}
            onChange={(event) => setKeywordDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") applyKeyword();
            }}
          />
        </div>
        <div style={{ width: 160 }}>
          <Select
            label="状态筛选"
            hideLabel
            placeholder="全部状态"
            options={STATUS_FILTER}
            value={status}
            onValueChange={(next) => {
              setStatus(next);
              setPage(1);
            }}
          />
        </div>
        <div style={{ alignSelf: "flex-end" }}>
          <Button variant="secondary" onClick={applyKeyword} loading={users.isFetching}>
            刷新
          </Button>
        </div>
        {canEdit ? (
          <div style={{ alignSelf: "flex-end", marginLeft: "auto" }}>
            <Button onClick={() => setCreating(true)}>新建用户</Button>
          </div>
        ) : null}
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => String(row.id)}
        caption="用户列表"
        loading={users.isLoading}
        error={
          users.isError ? (
            <LoadError message={apiErrorMessage(users.error)} onRetry={() => users.refetch()} />
          ) : undefined
        }
        emptyTitle="没有找到用户"
        emptyDescription="换个关键词或状态再试一次。"
        page={page}
        pageSize={20}
        total={users.data?.data?.total}
        onPageChange={setPage}
      />

      <UserEditorDrawer
        open={editorId !== null}
        userId={editorId}
        onClose={() => setEditorId(null)}
        onChanged={refresh}
      />

      <UserCreateDrawer
        open={creating}
        onOpenChange={setCreating}
        onCreated={() => {
          setPage(1);
          refresh();
        }}
      />
    </>
  );
}
