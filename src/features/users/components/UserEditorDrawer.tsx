"use client";

import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { usersApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import { useAuth } from "@/lib/auth/AuthProvider";
import { mediaUrl } from "@/lib/site";
import { Alert } from "@/components/uiora/alert/alert";
import { Avatar } from "@/components/uiora/avatar/avatar";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Checkbox } from "@/components/uiora/checkbox/checkbox";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/uiora/drawer/drawer";
import { Input } from "@/components/uiora/input/input";
import { PasswordField } from "@/components/uiora/password-field/password-field";
import { Select } from "@/components/uiora/select/select";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { Switch } from "@/components/uiora/switch/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/uiora/tabs/tabs";
import { Textarea } from "@/components/uiora/textarea/textarea";
import type { UserAssetBalance, UserDetailPayload, UserOAuthBinding, UserRow } from "@/lib/api/types";

import { EDITABLE_STATUS, statusMeta, text, timeOf } from "../userStatus";
import { UserCoinsDialog } from "./UserCoinsDialog";

const PROVIDER_LABEL: Record<string, string> = {
  github: "GitHub",
  gitee: "Gitee",
  google: "Google",
  qq: "QQ",
};

/** 抽屉里展示的资产科目顺序；未出现在账本里的科目显示 0。 */
const ASSET_LABEL: Record<string, string> = {
  coins_paid: "真金书币",
  coins_bonus: "赠币",
  balance: "收益余额",
  points: "积分",
};

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="form-row">
      <span className="form-row-label">{label}</span>
      <span style={{ textAlign: "right", overflowWrap: "anywhere" }}>{value}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ 头像 */

/**
 * 后台代用户换头像。
 *
 * 走上传而不是填 URL：用户表只存附件 id，URL 由服务端解析，直接写 URL 会
 * 让存储迁移后整站头像失效。
 */
function AvatarRow({
  userId,
  name,
  avatarUrl,
  canEdit,
}: {
  userId: number;
  name: string;
  avatarUrl?: string;
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");

  function refresh() {
    setError("");
    void queryClient.invalidateQueries({ queryKey: ["user", userId] });
    void queryClient.invalidateQueries({ queryKey: ["users"] });
  }

  const upload = useMutation({
    mutationFn: (file: File) => usersApi.uploadAvatar(userId, file),
    onSuccess: refresh,
    onError: (err) => setError(apiErrorMessage(err)),
  });

  const remove = useMutation({
    mutationFn: () => usersApi.removeAvatar(userId),
    onSuccess: refresh,
    onError: (err) => setError(apiErrorMessage(err)),
  });

  return (
    <div className="stack" style={{ gap: "var(--space-3)" }}>
      <div className="row" style={{ alignItems: "center", gap: "var(--space-4)" }}>
        <Avatar name={name} src={mediaUrl(avatarUrl)} size="lg" />
        {canEdit ? (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/gif"
              style={{ display: "none" }}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) upload.mutate(file);
              }}
            />
            <Button
              variant="secondary"
              size="sm"
              loading={upload.isPending}
              onClick={() => inputRef.current?.click()}
            >
              {avatarUrl ? "更换头像" : "上传头像"}
            </Button>
            {avatarUrl ? (
              <ConfirmMorph
                label="移除头像"
                prompt={`确认移除 ${name} 的头像？`}
                confirmLabel="移除"
                cancelLabel="取消"
                pendingLabel="正在移除"
                doneLabel="已移除"
                errorLabel="移除失败"
                onConfirm={() => remove.mutateAsync().then(() => undefined)}
              />
            ) : null}
          </>
        ) : null}
      </div>
      {error ? (
        <Alert tone="danger" title="头像未更新">
          {error}
        </Alert>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ 角色 */

/**
 * 角色切换。
 *
 * 角色是提权通道，所以不是资料表单的一部分：单独按钮提交，成功后立即以
 * 服务端返回的角色为准。三条限制与后端一致——不能改自己、管理员角色只有
 * 管理员能调整、至少保留一个角色。
 */
function RoleRow({
  userId,
  roles,
  canManage,
  isSelf,
  onSaved,
}: {
  userId: number;
  roles: string[];
  canManage: boolean;
  isSelf: boolean;
  onSaved: () => void;
}) {
  const { user: me } = useAuth();
  const actorIsAdmin = (me?.roles ?? []).includes("admin");
  const targetIsAdmin = roles.includes("admin");
  // 非管理员不能碰管理员账号：既不能授予 admin，也不能把已有 admin 收走。
  const editable = canManage && !isSelf && (actorIsAdmin || !targetIsAdmin);

  const [draft, setDraft] = useState<string[]>(roles);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const catalog = useQuery({
    queryKey: ["user-roles"],
    queryFn: () => usersApi.roles(),
    enabled: canManage,
    staleTime: 5 * 60 * 1000,
  });

  const options = catalog.data?.data?.items ?? [];
  // 目录请求失败时仍要能看到当前角色，不能让权限展示跟着一起消失。
  const shown = options.length
    ? options
    : roles.map((key) => ({ key, name: key }));

  const dirty = [...draft].sort().join(",") !== [...roles].sort().join(",");

  const save = useMutation({
    mutationFn: () => usersApi.setRoles(userId, draft),
    onSuccess: (res) => {
      setDraft(res.data.roles);
      setError("");
      setSaved(true);
      onSaved();
    },
    onError: (err) => {
      setSaved(false);
      setError(apiErrorMessage(err));
    },
  });

  function toggle(key: string, on: boolean) {
    setSaved(false);
    setDraft((prev) => (on ? [...prev, key] : prev.filter((item) => item !== key)));
  }

  return (
    <div className="form-row" style={{ alignItems: "flex-start" }}>
      <div>
        <p className="form-row-label">角色</p>
        <p className="form-row-help">决定能否进入后台与可见范围。</p>
      </div>
      <div className="stack" style={{ flex: 1, gap: "var(--space-2)", minWidth: 0 }}>
        {catalog.isLoading ? (
          <Skeleton lines={1} label="正在载入角色" />
        ) : (
          <div className="row" style={{ flexWrap: "wrap", gap: "var(--space-3) var(--space-4)" }}>
            {shown.map((role) => {
              const checked = draft.includes(role.key);
              return (
                <Checkbox
                  key={role.key}
                  label={role.name || role.key}
                  description={role.key}
                  checked={checked}
                  disabled={
                    !editable ||
                    save.isPending ||
                    (role.key === "admin" && !actorIsAdmin) ||
                    // 保留最后一个角色：取消唯一勾选会让账号失去身份。
                    (checked && draft.length === 1)
                  }
                  onCheckedChange={(next) => toggle(role.key, next === true)}
                />
              );
            })}
          </div>
        )}

        <p className="muted" style={{ margin: 0, fontSize: "var(--text-xs)" }}>
          角色变更在对方下一次刷新登录令牌后生效（最长 15 分钟）。
          {isSelf ? "不能修改自己的角色。" : ""}
        </p>

        {error ? (
          <Alert tone="danger" title="角色未更新">
            {error}
          </Alert>
        ) : null}
        {saved ? <Alert tone="success" title="角色已更新" /> : null}

        {editable && dirty ? (
          <div>
            <Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>
              更新角色
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ 资料 */

function ProfilePanel({
  detail,
  canEdit,
  canManageRoles,
  isSelf,
  onSaved,
}: {
  detail: UserDetailPayload;
  canEdit: boolean;
  canManageRoles: boolean;
  isSelf: boolean;
  onSaved: () => void;
}) {
  const user = detail.user;
  const [username, setUsername] = useState(user.username ?? "");
  const [email, setEmail] = useState(user.email ?? "");
  const [phone, setPhone] = useState(user.phone ?? "");
  const [displayName, setDisplayName] = useState(user.display_name ?? "");
  const [verified, setVerified] = useState(Boolean(user.email_verified_at));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const phoneValid = phone.trim() === "" || /^1[3-9]\d{9}$/.test(phone.trim());

  const update = useMutation({
    mutationFn: () =>
      usersApi.update(user.id, {
        username: username.trim(),
        email: email.trim(),
        phone: phone.trim(),
        display_name: displayName.trim(),
        email_verified: verified,
      }),
    onSuccess: (res) => {
      setError("");
      setSaved(true);
      const next = res.data.user;
      setUsername(next.username ?? "");
      setEmail(next.email ?? "");
      setPhone(next.phone ?? "");
      setDisplayName(next.display_name ?? "");
      setVerified(Boolean(next.email_verified_at));
      onSaved();
    },
    onError: (err) => {
      setSaved(false);
      setError(apiErrorMessage(err));
    },
  });

  return (
    <div className="stack">
      <AvatarRow
        userId={Number(user.id)}
        name={user.display_name || user.username || `用户 #${user.id}`}
        avatarUrl={detail.avatar_url}
        canEdit={canEdit}
      />
      <Input
        label="用户名"
        description="登录标识，3-60 位字母、数字、下划线或连字符；改名后旧用户名立即失效。"
        value={username}
        disabled={!canEdit}
        onChange={(event) => {
          setSaved(false);
          setUsername(event.target.value);
        }}
      />
      <Input
        label="邮箱"
        type="email"
        description="用于登录与找回密码，必须全局唯一；手机号注册的账号可以留空。"
        value={email}
        disabled={!canEdit}
        onChange={(event) => {
          setSaved(false);
          setEmail(event.target.value);
        }}
      />
      <Input
        label="手机号"
        type="tel"
        inputMode="tel"
        description="用于手机号登录与找回账号，必须全局唯一；留空表示解绑，填写后视为已验证。"
        placeholder="13800000000"
        maxLength={11}
        value={phone}
        disabled={!canEdit}
        error={phone.trim() && !phoneValid ? "请填写 11 位手机号。" : ""}
        onChange={(event) => {
          setSaved(false);
          setPhone(event.target.value.replace(/\D/g, ""));
        }}
      />
      <Input
        label="昵称"
        value={displayName}
        disabled={!canEdit}
        onChange={(event) => {
          setSaved(false);
          setDisplayName(event.target.value);
        }}
      />
      <Switch
        label="邮箱已验证"
        checked={verified}
        disabled={!canEdit}
        onCheckedChange={(next) => {
          setSaved(false);
          setVerified(next);
        }}
      />

      {error ? (
        <Alert tone="danger" title="保存失败">
          {error}
        </Alert>
      ) : null}
      {saved ? <Alert tone="success" title="资料已保存" /> : null}

      {canEdit ? (
        <div>
          <Button
            onClick={() => update.mutate()}
            loading={update.isPending}
            disabled={!username.trim() || !phoneValid}
          >
            保存资料
          </Button>
        </div>
      ) : null}

      <div className="form-group">
        <DetailRow label="用户 ID" value={<span className="num">{user.id}</span>} />
        <RoleRow
          userId={Number(user.id)}
          roles={detail.roles ?? []}
          canManage={canManageRoles}
          isSelf={isSelf}
          onSaved={onSaved}
        />
        <DetailRow label="注册时间" value={timeOf(user.created_at)} />
        <DetailRow label="最后登录" value={timeOf(user.last_login_at)} />
        <DetailRow label="注册 IP" value={text(user.register_ip)} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ 状态 */

function StatusPanel({
  user,
  canRestrict,
  onSaved,
}: {
  user: UserRow;
  canRestrict: boolean;
  onSaved: () => void;
}) {
  const [status, setStatus] = useState(user.status || "active");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const setUserStatus = useMutation({
    mutationFn: () => usersApi.setStatus(user.id, { status, reason: reason.trim() }),
    onSuccess: () => {
      setError("");
      setSaved(true);
      setReason("");
      onSaved();
    },
    onError: (err) => {
      setSaved(false);
      setError(apiErrorMessage(err));
    },
  });

  const isDirty = status !== (user.status || "active");

  return (
    <div className="stack">
      <div className="form-row">
        <span className="form-row-label">当前状态</span>
        <Badge tone={statusMeta(user.status).tone}>{statusMeta(user.status).label}</Badge>
      </div>
      <Select
        label="调整为"
        options={EDITABLE_STATUS}
        value={status}
        disabled={!canRestrict}
        onValueChange={(next) => {
          setSaved(false);
          setStatus(next);
        }}
      />
      <Textarea
        label="变更原因"
        rows={2}
        placeholder="记录封禁或停用的依据，写入审计日志"
        value={reason}
        disabled={!canRestrict}
        onChange={(event) => {
          setSaved(false);
          setReason(event.target.value);
        }}
      />
      <p className="muted" style={{ margin: 0, fontSize: "var(--text-sm)" }}>
        切换为非「正常」状态会立即清除该用户的前台会话与后台刷新令牌，已登录设备需要重新登录。
      </p>

      {error ? (
        <Alert tone="danger" title="状态更新失败">
          {error}
        </Alert>
      ) : null}
      {saved ? <Alert tone="success" title="状态已更新" /> : null}

      {canRestrict ? (
        <div>
          <Button
            variant={status === "active" ? "primary" : "danger"}
            onClick={() => setUserStatus.mutate()}
            loading={setUserStatus.isPending}
            disabled={!isDirty}
          >
            {status === "active" ? "恢复账号" : "应用状态"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ 书币 */

function CoinsPanel({
  user,
  assets,
  canAdjust,
}: {
  user: UserRow;
  assets: UserAssetBalance[];
  canAdjust: boolean;
}) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const byAsset = new Map(assets.map((item) => [item.asset, item]));
  const paid = byAsset.get("coins_paid")?.balance_minor ?? 0;

  const rows = ["coins_paid", "coins_bonus", "balance", "points"].map((asset) => ({
    asset,
    label: ASSET_LABEL[asset] ?? asset,
    balance: byAsset.get(asset)?.balance ?? "0.00",
  }));

  return (
    <div className="stack">
      <div className="form-group">
        {rows.map((row) => (
          <DetailRow
            key={row.asset}
            label={row.label}
            value={<span className="num">{row.balance}</span>}
          />
        ))}
      </div>
      <p className="muted" style={{ margin: 0, fontSize: "var(--text-sm)" }}>
        赠币由活动批次背书，只能通过活动发放或自然过期，后台不提供手工加减。
      </p>
      {canAdjust ? (
        <div>
          <Button variant="secondary" onClick={() => setOpen(true)}>
            调整书币
          </Button>
        </div>
      ) : null}

      <UserCoinsDialog
        open={open}
        onOpenChange={setOpen}
        userId={Number(user.id)}
        username={user.username ?? `#${user.id}`}
        paidMinor={paid}
        onAdjusted={() => {
          void queryClient.invalidateQueries({ queryKey: ["user", Number(user.id)] });
          void queryClient.invalidateQueries({ queryKey: ["users"] });
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ 安全 */

function SecurityPanel({
  user,
  oauth,
  canEdit,
  onChanged,
  onDeleted,
}: {
  user: UserRow;
  oauth: UserOAuthBinding[];
  canEdit: boolean;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);

  const reset = useMutation({
    mutationFn: () => usersApi.resetPassword(Number(user.id), password),
    onSuccess: () => {
      setPasswordError("");
      setPasswordSaved(true);
      setPassword("");
    },
    onError: (err) => {
      setPasswordSaved(false);
      setPasswordError(apiErrorMessage(err));
    },
  });

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ["user", Number(user.id)] });
    void queryClient.invalidateQueries({ queryKey: ["users"] });
    onChanged();
  }

  return (
    <div className="stack">
      <h3 style={{ margin: 0, fontSize: "var(--text-base)", fontWeight: 500 }}>重置密码</h3>
      <PasswordField
        label="新密码"
        autoComplete="new-password"
        placeholder="至少 6 位；保存后该用户的旧会话立即失效"
        value={password}
        disabled={!canEdit}
        onChange={(event) => {
          setPasswordSaved(false);
          setPassword(event.target.value);
        }}
      />
      {passwordError ? (
        <Alert tone="danger" title="重置失败">
          {passwordError}
        </Alert>
      ) : null}
      {passwordSaved ? <Alert tone="success" title="密码已重置，旧会话已清除" /> : null}
      {canEdit ? (
        <div>
          <Button
            variant="secondary"
            loading={reset.isPending}
            disabled={password.length < 6}
            onClick={() => reset.mutate()}
          >
            重置密码
          </Button>
        </div>
      ) : null}

      <h3 style={{ margin: 0, fontSize: "var(--text-base)", fontWeight: 500 }}>第三方绑定</h3>
      {oauth.length === 0 ? (
        <p className="muted" style={{ margin: 0, fontSize: "var(--text-sm)" }}>
          该用户没有绑定第三方账号。
        </p>
      ) : (
        <div className="form-group">
          {oauth.map((item) => (
            <div className="form-row" key={item.provider}>
              <span className="form-row-label">
                {PROVIDER_LABEL[item.provider] ?? item.provider}
              </span>
              <span className="row" style={{ gap: "var(--space-3)", justifyContent: "flex-end" }}>
                <span className="muted" style={{ fontSize: "var(--text-sm)" }}>
                  {text(item.nickname)} · {text(item.provider_uid)}
                </span>
                {canEdit ? (
                  <ConfirmMorph
                    label="解绑"
                    prompt={`确认解绑 ${PROVIDER_LABEL[item.provider] ?? item.provider}？`}
                    confirmLabel="解绑"
                    cancelLabel="取消"
                    pendingLabel="正在解绑"
                    doneLabel="已解绑"
                    errorLabel="解绑失败"
                    tone="danger"
                    onConfirm={() =>
                      usersApi.unbindOAuth(Number(user.id), item.provider).then(() => refresh())
                    }
                  />
                ) : null}
              </span>
            </div>
          ))}
        </div>
      )}

      {canEdit ? (
        <>
          <h3 style={{ margin: 0, fontSize: "var(--text-base)", fontWeight: 500 }}>注销账号</h3>
          <p className="muted" style={{ margin: 0, fontSize: "var(--text-sm)" }}>
            软删除：该用户无法再登录，历史订单、账本与书评保留。此操作不可在后台撤销。
          </p>
          <div>
            <ConfirmMorph
              label="注销该用户"
              prompt={`确认注销 ${user.username}？`}
              confirmLabel="确认注销"
              cancelLabel="取消"
              pendingLabel="正在注销"
              doneLabel="已注销"
              errorLabel="注销失败"
              confirmMode="hold"
              tone="danger"
              onConfirm={() =>
                usersApi.remove(Number(user.id)).then(() => {
                  refresh();
                  onDeleted();
                })
              }
            />
          </div>
        </>
      ) : null}
    </div>
  );
}

/* --------------------------------------------------------------- 抽屉本体 */

interface UserEditorDrawerProps {
  open: boolean;
  userId: number | null;
  onClose: () => void;
  onChanged: () => void;
}

export function UserEditorDrawer({ open, userId, onClose, onChanged }: UserEditorDrawerProps) {
  const shownId = useDrawerItem(userId);
  const id = Number(shownId ?? 0);
  const [tab, setTab] = useState("profile");
  const { has, user: me } = useAuth();

  const canEdit = has("users.edit");
  const canManageRoles = has("permissions.manage");
  const canRestrict = has("users.restrict");
  const canAdjust = has("assets.adjust");

  const detail = useQuery({
    queryKey: ["user", id],
    queryFn: () => usersApi.get(id),
    enabled: open && id > 0,
  });

  const payload = detail.data?.data;

  return (
    <Drawer open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DrawerContent
        title="用户管理"
        description={
          payload ? `${payload.user.username ?? "—"} · 用户 #${payload.user.id}` : "正在载入用户资料"
        }
      >
        {detail.isLoading || id <= 0 ? (
          <Skeleton lines={6} label="正在载入用户" />
        ) : detail.isError ? (
          <Alert tone="danger" title="加载失败">
            <span className="row">
              <span>{apiErrorMessage(detail.error)}</span>
              <Button variant="secondary" size="sm" onClick={() => detail.refetch()}>
                重试
              </Button>
            </span>
          </Alert>
        ) : payload ? (
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="profile">资料</TabsTrigger>
              <TabsTrigger value="status">状态</TabsTrigger>
              <TabsTrigger value="coins">书币</TabsTrigger>
              <TabsTrigger value="security">安全</TabsTrigger>
            </TabsList>
            <TabsContent value="profile">
              <ProfilePanel
                key={`profile-${payload.user.id}`}
                detail={payload}
                canEdit={canEdit}
                canManageRoles={canManageRoles}
                isSelf={Number(payload.user.id) === me?.id}
                onSaved={onChanged}
              />
            </TabsContent>
            <TabsContent value="status">
              <StatusPanel
                key={`status-${payload.user.id}-${payload.user.status}`}
                user={payload.user}
                canRestrict={canRestrict}
                onSaved={onChanged}
              />
            </TabsContent>
            <TabsContent value="coins">
              <CoinsPanel
                user={payload.user}
                assets={payload.assets ?? []}
                canAdjust={canAdjust}
              />
            </TabsContent>
            <TabsContent value="security">
              <SecurityPanel
                user={payload.user}
                oauth={payload.oauth ?? []}
                canEdit={canEdit}
                onChanged={onChanged}
                onDeleted={onClose}
              />
            </TabsContent>
          </Tabs>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
