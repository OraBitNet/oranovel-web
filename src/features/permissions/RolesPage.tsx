"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { rbacApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import { useAppToast } from "@/lib/toast/app-toast";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type DataColumn } from "@/components/admin/DataTable";
import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Checkbox } from "@/components/uiora/checkbox/checkbox";
import { Dialog, DialogContent } from "@/components/uiora/dialog/dialog";
import { Input } from "@/components/uiora/input/input";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import type { AdminRoleRow, PermissionRow } from "@/lib/api/types";

/** 权限点分组的展示名；未登记的分组直接显示原始 key，不静默丢数据。 */
const GROUP_LABELS: Record<string, string> = {
  dashboard: "仪表盘",
  content: "内容",
  novel: "小说",
  download: "资源下载",
  users: "用户",
  orders: "订单",
  finance: "财务",
  support: "客服与通知",
  system: "系统",
  forum: "社区",
  recommend: "推荐",
  moderation: "审核",
  campaign: "活动与榜单",
  contract: "签约与合同",
  royalty: "稿酬",
  ops: "系统运维",
  comic: "漫画",
  drama: "短剧",
};

/** 分组顺序按运营日常使用频率排；未登记的分组排在最后。 */
const GROUP_ORDER = Object.keys(GROUP_LABELS);

/** DataTable 要求行类型可索引，这里补一个索引签名，不改变服务端字段。 */
type RoleTableRow = AdminRoleRow & Record<string, unknown>;

const norm = (keys: string[]) => [...keys].sort().join("\n");

export default function RolesPage() {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const roles = useQuery({
    queryKey: ["rbac-roles"],
    queryFn: () => rbacApi.listRoles(),
  });

  const rows = (roles.data?.data?.items ?? []) as unknown as RoleTableRow[];

  const columns: DataColumn<RoleTableRow>[] = [
    {
      key: "name",
      label: "角色",
      render: (_value, row) => (
        <span className="row" style={{ gap: "var(--space-2)" }}>
          <span>{row.name || row.key}</span>
          {row.locked ? <Badge tone="info">内置</Badge> : null}
        </span>
      ),
    },
    {
      key: "key",
      label: "标识",
      render: (_value, row) => <span className="mono">{row.key}</span>,
    },
    { key: "permission_count", label: "权限点", numeric: true },
    { key: "user_count", label: "在用人数", numeric: true },
    {
      key: "allowed",
      label: "后台准入",
      render: (_value, row) =>
        row.locked ? (
          <Badge tone="info">内置</Badge>
        ) : row.allowed ? (
          <Badge tone="success">已放行</Badge>
        ) : (
          <Badge tone="warning">未放行</Badge>
        ),
    },
    {
      key: "actions",
      label: "操作",
      render: (_value, row) => (
        <Button variant="ghost" size="sm" onClick={() => setSelectedId(row.id)}>
          编辑权限
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="角色与权限点"
        description="角色决定账号能进入哪些后台页面。内置管理员角色固定拥有全部权限；新建角色还需要在 ORANOVEL_ADMIN_ROLES 中放行，账号才能登录后台。"
        actions={<Button onClick={() => setCreateOpen(true)}>新建角色</Button>}
      />

      <DataTable
        rows={rows}
        columns={columns}
        rowKey="id"
        caption="后台角色"
        loading={roles.isLoading}
        error={
          roles.isError ? (
            <Alert tone="danger" title="加载失败">
              <span className="row">
                <span>{apiErrorMessage(roles.error)}</span>
                <Button variant="secondary" size="sm" onClick={() => roles.refetch()}>
                  重试
                </Button>
              </span>
            </Alert>
          ) : undefined
        }
        emptyTitle="还没有角色"
        emptyDescription="新建一个角色后即可为它勾选权限点。"
      />

      {selectedId !== null ? (
        <RoleEditor key={selectedId} roleId={selectedId} />
      ) : null}

      <CreateRoleDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(id) => setSelectedId(id)}
      />
    </>
  );
}

/** 单个角色的权限矩阵：草稿态勾选，底部保存栏统一提交。 */
function RoleEditor({ roleId }: { roleId: number }) {
  const queryClient = useQueryClient();
  const toast = useAppToast();
  const [draft, setDraft] = useState<string[] | null>(null);

  const detail = useQuery({
    queryKey: ["rbac-role", roleId],
    queryFn: () => rbacApi.getRole(roleId),
    // 编辑期间重新拉取会把草稿和服务端数据错开，保存成功后再失效即可。
    refetchOnWindowFocus: false,
    staleTime: Number.POSITIVE_INFINITY,
  });

  const catalog = useQuery({
    queryKey: ["rbac-permissions"],
    queryFn: () => rbacApi.listPermissions(),
    staleTime: 5 * 60 * 1000,
  });

  const role = detail.data?.data?.role;
  const server = useMemo(() => detail.data?.data?.permissions ?? [], [detail.data]);
  const selected = draft ?? server;
  const dirty = draft !== null && norm(draft) !== norm(server);
  const locked = role?.locked ?? false;

  const grouped = useMemo(() => {
    const map = new Map<string, PermissionRow[]>();
    for (const item of catalog.data?.data?.items ?? []) {
      const list = map.get(item.grp) ?? [];
      list.push(item);
      map.set(item.grp, list);
    }
    const rank = (grp: string) => {
      const index = GROUP_ORDER.indexOf(grp);
      return index === -1 ? GROUP_ORDER.length : index;
    };
    return [...map.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]));
  }, [catalog.data]);

  const save = useMutation({
    mutationFn: (permissions: string[]) => rbacApi.savePermissions(roleId, permissions),
    onSuccess: (res) => {
      setDraft(null);
      toast.success(res.message || "权限已保存");
      void queryClient.invalidateQueries({ queryKey: ["rbac-roles"] });
      void queryClient.invalidateQueries({ queryKey: ["rbac-role", roleId] });
    },
    onError: (err) => toast.apiError(err),
  });

  function toggle(key: string, on: boolean) {
    const base = draft ?? server;
    setDraft(on ? [...base, key] : base.filter((item) => item !== key));
  }

  if (detail.isError) {
    return (
      <div style={{ marginTop: "var(--space-6)" }}>
        <Alert tone="danger" title="无法读取角色">
          <span className="row">
            <span>{apiErrorMessage(detail.error)}</span>
            <Button variant="secondary" size="sm" onClick={() => detail.refetch()}>
              重试
            </Button>
          </span>
        </Alert>
      </div>
    );
  }

  return (
    <section className="form-section" style={{ marginTop: "var(--space-6)" }}>
      <h2>
        {role ? `「${role.name || role.key}」的权限点` : "权限点"}
        {role ? (
          <span className="muted" style={{ marginLeft: "var(--space-2)", fontSize: "var(--text-sm)" }}>
            {role.key}
          </span>
        ) : null}
      </h2>

      {locked ? (
        <div style={{ marginBottom: "var(--space-4)" }}>
          <Alert tone="info" title="内置角色">
            内置管理员角色拥有全部权限，且在权限判定中整体放行；为避免把自己锁在后台之外，这里只读。
          </Alert>
        </div>
      ) : null}

      {detail.isLoading || catalog.isLoading ? (
        <div className="stack">
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} lines={3} label="正在载入权限点" />
          ))}
        </div>
      ) : catalog.isError ? (
        <Alert tone="danger" title="无法读取权限点目录">
          <span className="row">
            <span>{apiErrorMessage(catalog.error)}</span>
            <Button variant="secondary" size="sm" onClick={() => catalog.refetch()}>
              重试
            </Button>
          </span>
        </Alert>
      ) : (
        <>
          <div className="form-group">
            {grouped.map(([grp, items]) => (
              <div key={grp} className="form-row" style={{ alignItems: "flex-start" }}>
                <div style={{ minWidth: 160 }}>
                  <p className="form-row-label">{GROUP_LABELS[grp] ?? grp}</p>
                  <p className="form-row-help">{items.length} 项</p>
                </div>
                <div
                  className="row"
                  style={{
                    flex: 1,
                    flexWrap: "wrap",
                    justifyContent: "flex-end",
                    gap: "var(--space-3) var(--space-5)",
                  }}
                >
                  {items.map((item) => (
                    <div key={item.key} style={{ minWidth: 220 }}>
                      <Checkbox
                        label={item.name || item.key}
                        description={item.key}
                        checked={selected.includes(item.key)}
                        disabled={locked || save.isPending}
                        onCheckedChange={(checked) => toggle(item.key, checked === true)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {dirty && !locked ? (
            <div className="save-bar">
              <span className="save-bar-text">有未保存的更改</span>
              <Button variant="ghost" disabled={save.isPending} onClick={() => setDraft(null)}>
                放弃更改
              </Button>
              <Button loading={save.isPending} onClick={() => save.mutate(draft ?? [])}>
                保存权限
              </Button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

/** 新建角色：标识创建后不可改，因此要求先确认再提交。 */
function CreateRoleDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (id: number) => void;
}) {
  const queryClient = useQueryClient();
  const toast = useAppToast();
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [error, setError] = useState("");

  const create = useMutation({
    mutationFn: () => rbacApi.createRole({ key: key.trim(), name: name.trim() }),
    onSuccess: (res) => {
      toast.success(res.message || "角色已创建");
      void queryClient.invalidateQueries({ queryKey: ["rbac-roles"] });
      onCreated(res.data.id);
      reset();
      onOpenChange(false);
    },
    onError: (err) => setError(apiErrorMessage(err)),
  });

  function reset() {
    setName("");
    setKey("");
    setError("");
  }

  const valid = /^[a-z][a-z0-9_]{1,63}$/.test(key.trim()) && name.trim().length > 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) reset();
      }}
    >
      <DialogContent title="新建角色" description="角色标识用于后端配置，创建后不可修改。">
        <div className="stack">
          <Input
            label="角色名称"
            placeholder="例如：内容审核员"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Input
            label="角色标识"
            placeholder="例如：reviewer"
            description="小写字母开头，可包含数字与下划线。"
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
          {error ? (
            <Alert tone="danger" title="创建失败">
              {error}
            </Alert>
          ) : null}
          <div>
            <Button loading={create.isPending} disabled={!valid} onClick={() => create.mutate()}>
              创建角色
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
