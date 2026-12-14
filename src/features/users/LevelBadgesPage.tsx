"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { usersApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import { useAuth } from "@/lib/auth/AuthProvider";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { OrderedRows } from "@/components/admin/OrderedRows";
import type { OrderedRowItem } from "@/components/admin/OrderedRows";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer";
import { Input } from "@/components/arc/input/input";
import { NumberField } from "@/components/arc/number-field/number-field";
import { Select } from "@/components/arc/select/select";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { Switch } from "@/components/arc/switch/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/arc/tabs/tabs";

import { LevelRulesPanel } from "./LevelRulesPanel";

type LevelRow = Record<string, unknown>;
type BadgeRow = Record<string, unknown>;

const METRIC_OPTIONS = [
  { value: "manual", label: "人工授予" },
  { value: "topics", label: "主题数" },
  { value: "replies", label: "回复数" },
  { value: "likes_received", label: "获得点赞" },
  { value: "adopted", label: "被采纳" },
  { value: "favorites_received", label: "被收藏" },
  { value: "books_published", label: "发布作品" },
  { value: "words_written", label: "累计字数" },
  { value: "chapters_read", label: "阅读章节" },
  { value: "reading_streak_days", label: "连续阅读天数" },
  { value: "coins_spent", label: "消费书币" },
];

function text(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

function metricLabel(metric: string): string {
  return METRIC_OPTIONS.find((option) => option.value === metric)?.label ?? "人工授予";
}

/** Collapsed summary: the author's description, or the automatic grant rule. */
function badgeDetail(row: BadgeRow): string {
  const description = String(row.description ?? "").trim();
  if (description) return description;
  return `${metricLabel(String(row.metric ?? "manual"))} · ${Number(row.threshold ?? 0)}`;
}

function badgeFormOf(row: BadgeRow): BadgeForm {
  return {
    id: Number(row.id ?? 0),
    key: String(row.key ?? ""),
    name: String(row.name ?? ""),
    description: String(row.description ?? ""),
    icon: String(row.icon ?? ""),
    metric: String(row.metric ?? "manual"),
    threshold: Number(row.threshold ?? 0),
    sort: Number(row.sort ?? 0),
    enabled: Boolean(row.enabled),
  };
}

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

interface BadgeForm {
  id: number;
  key: string;
  name: string;
  description: string;
  icon: string;
  metric: string;
  threshold: number;
  sort: number;
  enabled: boolean;
}

const EMPTY_BADGE: BadgeForm = {
  id: 0,
  key: "",
  name: "",
  description: "",
  icon: "",
  metric: "manual",
  threshold: 0,
  sort: 0,
  enabled: true,
};

/** Inline badge editor: the row's body, or the create card below the list. */
function BadgeEditor({
  form,
  onChange,
  error,
  saving,
  onSave,
  onCancel,
  onConfirmDelete,
  deleteName,
}: {
  form: BadgeForm;
  onChange: (patch: Partial<BadgeForm>) => void;
  error: string;
  saving: boolean;
  onSave: () => void;
  onCancel: () => void;
  onConfirmDelete?: () => Promise<unknown>;
  deleteName?: string;
}) {
  return (
    <div className="stack">
      <Input
        label="标识"
        placeholder="first_topic"
        value={form.key}
        onChange={(event) => onChange({ key: event.target.value })}
      />
      <Input
        label="名称"
        value={form.name}
        onChange={(event) => onChange({ name: event.target.value })}
      />
      <Input
        label="描述"
        value={form.description}
        onChange={(event) => onChange({ description: event.target.value })}
      />
      <Input
        label="图标"
        placeholder="fa-comment"
        value={form.icon}
        onChange={(event) => onChange({ icon: event.target.value })}
      />
      <Select
        label="指标"
        options={METRIC_OPTIONS}
        value={form.metric}
        onValueChange={(next) => onChange({ metric: next })}
      />
      <NumberField
        label="阈值"
        min={0}
        max={1000000}
        step={1}
        value={form.threshold}
        onValueChange={(next) => onChange({ threshold: next })}
      />
      <NumberField
        label="精确排序值"
        description="拖动顺序会覆盖此值；仅在需要精确插入时调整。"
        min={0}
        max={10000}
        step={1}
        value={form.sort}
        onValueChange={(next) => onChange({ sort: next })}
      />
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <p className="form-row-label">启用</p>
          <p className="form-row-help">停用后不再自动授予，已有勋章保留。</p>
        </div>
        <Switch
          checked={form.enabled}
          onCheckedChange={(checked) => onChange({ enabled: checked })}
          aria-label="启用勋章"
        />
      </div>
      {error ? (
        <Alert tone="danger" title="保存失败">
          {error}
        </Alert>
      ) : null}
      <div className="ordered-row-actions">
        {onConfirmDelete ? (
          <ConfirmMorph
            label="删除"
            prompt={`确认删除勋章「${deleteName ?? ""}」？已授予记录也会被移除。`}
            confirmLabel="删除"
            cancelLabel="取消"
            pendingLabel="正在删除"
            doneLabel="已删除"
            errorLabel="删除失败"
            tone="danger"
            onConfirm={onConfirmDelete}
          />
        ) : null}
        <Button variant="ghost" onClick={onCancel}>
          取消
        </Button>
        <Button onClick={onSave} loading={saving}>
          保存
        </Button>
      </div>
    </div>
  );
}

export default function LevelBadgesPage() {
  const queryClient = useQueryClient();
  const { has } = useAuth();
  const canEditSettings = has("settings.edit");
  const canManageBadges = has("badges.manage");
  const [tab, setTab] = useState("rules");
  const [keywordDraft, setKeywordDraft] = useState("");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);

  const [awardTarget, setAwardTarget] = useState<LevelRow | null>(null);
  const [awardExp, setAwardExp] = useState(10);
  const [awardReason, setAwardReason] = useState("admin_grant");
  const [awardError, setAwardError] = useState("");

  const [badgeForm, setBadgeForm] = useState<BadgeForm>(EMPTY_BADGE);
  // "" is closed, "new" is the create card, anything else is the editing row id.
  const [badgeOpenId, setBadgeOpenId] = useState<string | null>(null);
  const [badgeError, setBadgeError] = useState("");
  const [badgeOrderError, setBadgeOrderError] = useState("");

  const levels = useQuery({
    queryKey: ["levels", { keyword, page }],
    queryFn: () => usersApi.listLevels({ q: keyword, page, page_size: 20 }),
    enabled: tab === "levels",
  });

  const badges = useQuery({
    queryKey: ["badges"],
    queryFn: () => usersApi.listBadges(),
    enabled: tab === "badges" || awardTarget !== null,
  });

  const awardUserId = awardTarget ? Number(awardTarget.user_id ?? 0) : 0;
  const userBadges = useQuery({
    queryKey: ["user-badges", awardUserId],
    queryFn: () => usersApi.listUserBadges(awardUserId),
    enabled: awardUserId > 0,
  });

  const toggleBadge = useMutation({
    mutationFn: (vars: { badgeId: number; granted: boolean }) =>
      vars.granted
        ? usersApi.grantUserBadge(awardUserId, vars.badgeId)
        : usersApi.revokeUserBadge(awardUserId, vars.badgeId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["user-badges", awardUserId] });
    },
    onError: (err) => setAwardError(apiErrorMessage(err)),
  });

  const award = useMutation({
    mutationFn: (vars: { userId: number; exp: number; reason: string }) =>
      usersApi.awardLevel(vars.userId, { exp: vars.exp, reason: vars.reason }),
    onSuccess: () => {
      setAwardError("");
      setAwardTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["levels"] });
    },
    onError: (err) => setAwardError(apiErrorMessage(err)),
  });

  const saveBadge = useMutation({
    mutationFn: (body: Record<string, unknown>) => usersApi.saveBadge(body),
    onSuccess: () => {
      setBadgeError("");
      setBadgeOpenId(null);
      setBadgeForm(EMPTY_BADGE);
      void queryClient.invalidateQueries({ queryKey: ["badges"] });
    },
    onError: (err) => setBadgeError(apiErrorMessage(err)),
  });

  const deleteBadge = useMutation({
    mutationFn: (id: number) => usersApi.deleteBadge(id),
    onSuccess: () => {
      setBadgeOpenId(null);
      void queryClient.invalidateQueries({ queryKey: ["badges"] });
    },
  });

  const reorderBadges = useMutation({
    mutationFn: (ids: number[]) => usersApi.reorderBadges(ids),
    onError: (err) => setBadgeOrderError(apiErrorMessage(err)),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["badges"] });
    },
  });

  function applyKeyword() {
    setKeyword(keywordDraft.trim());
    setPage(1);
    void levels.refetch();
  }

  function openAward(row: LevelRow) {
    setAwardTarget(row);
    setAwardExp(10);
    setAwardReason("admin_grant");
    setAwardError("");
  }

  function openCreateBadge() {
    setBadgeForm(EMPTY_BADGE);
    setBadgeError("");
    setBadgeOpenId("new");
  }

  function openBadgeRow(id: string | null) {
    if (id) {
      const row = badgeRows.find((item) => String(item.id) === id);
      if (row) {
        setBadgeForm(badgeFormOf(row));
        setBadgeError("");
      }
    }
    setBadgeOpenId(id);
  }

  function submitBadge() {
    if (!badgeForm.key.trim() || !badgeForm.name.trim()) {
      setBadgeError("勋章标识与名称不能为空。");
      return;
    }
    saveBadge.mutate({
      id: badgeForm.id,
      key: badgeForm.key.trim(),
      name: badgeForm.name.trim(),
      description: badgeForm.description,
      icon: badgeForm.icon,
      metric: badgeForm.metric,
      threshold: badgeForm.threshold,
      sort: badgeForm.sort,
      enabled: badgeForm.enabled,
    });
  }

  const levelRows = (levels.data?.data?.items ?? []) as LevelRow[];
  const badgeRows = (badges.data?.data?.items ?? []) as BadgeRow[];

  const levelColumns: DataColumn<LevelRow>[] = [
    {
      key: "user_id",
      label: "用户 ID",
      numeric: true,
      render: (_value, row) => String(row.user_id ?? "—"),
    },
    {
      key: "level",
      label: "等级",
      numeric: true,
      render: (_value, row) => String(row.level ?? 1),
    },
    {
      key: "exp",
      label: "经验",
      numeric: true,
      render: (_value, row) => String(row.exp ?? 0),
    },
    {
      key: "actions",
      label: "操作",
      width: 96,
      render: (_value, row) => (
        <Button variant="secondary" size="sm" onClick={() => openAward(row)}>
          授级
        </Button>
      ),
    },
  ];

  // The list arrives as `sort ASC, id ASC`, so its order is the order the
  // reorder call rewrites, and every row's editor is defined up front while
  // only the open one is mounted.
  const badgeItems: OrderedRowItem[] = badgeRows.map((row) => ({
    id: String(row.id),
    title: String(row.name ?? "") || `勋章 #${row.id}`,
    detail: badgeDetail(row),
    trailing: (
      <Badge tone={Boolean(row.enabled) ? "success" : "neutral"}>
        {Boolean(row.enabled) ? "已启用" : "已停用"}
      </Badge>
    ),
    body: (
      <BadgeEditor
        form={badgeForm}
        onChange={(patch) => setBadgeForm((prev) => ({ ...prev, ...patch }))}
        error={badgeError}
        saving={saveBadge.isPending}
        onSave={submitBadge}
        onCancel={() => setBadgeOpenId(null)}
        onConfirmDelete={() => deleteBadge.mutateAsync(Number(row.id)).then(() => undefined)}
        deleteName={text(row.name)}
      />
    ),
  }));

  return (
    <>
      <PageHeader
        title="等级与勋章"
        description="配置等级规则、调整用户经验，维护勋章定义与授予。"
        actions={
          tab === "badges" ? <Button onClick={openCreateBadge}>新建勋章</Button> : undefined
        }
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          {canEditSettings ? <TabsTrigger value="rules">等级规则</TabsTrigger> : null}
          <TabsTrigger value="levels">用户等级</TabsTrigger>
          <TabsTrigger value="badges">勋章</TabsTrigger>
        </TabsList>

        {canEditSettings ? (
          <TabsContent value="rules">
            <LevelRulesPanel canEdit={canEditSettings} />
          </TabsContent>
        ) : null}

        <TabsContent value="levels">
          <div className="stack">
            <div className="toolbar" style={{ marginBottom: 0 }}>
              <div style={{ width: 240 }}>
                <Input
                  label="用户关键词"
                  hideLabel
                  placeholder="用户名 / 昵称"
                  value={keywordDraft}
                  onChange={(event) => setKeywordDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") applyKeyword();
                  }}
                />
              </div>
              <div style={{ alignSelf: "flex-end" }}>
                <Button variant="secondary" onClick={applyKeyword} loading={levels.isFetching}>
                  刷新
                </Button>
              </div>
            </div>

            <DataTable
              rows={levelRows}
              columns={levelColumns}
              rowKey={(row) => String(row.user_id)}
              caption="用户等级"
              loading={levels.isLoading}
              error={
                levels.isError ? (
                  <LoadError message={apiErrorMessage(levels.error)} onRetry={() => levels.refetch()} />
                ) : undefined
              }
              emptyTitle="暂无等级记录"
              emptyDescription="用户获得经验后会出现在这里。"
              page={page}
              pageSize={20}
              total={levels.data?.data?.total}
              onPageChange={setPage}
            />
          </div>
        </TabsContent>

        <TabsContent value="badges">
          <div className="stack">
            {badgeOrderError ? (
              <Alert tone="danger" title="保存顺序失败">
                {badgeOrderError}
              </Alert>
            ) : null}

            {badges.isLoading ? (
              <Skeleton lines={5} label="正在载入勋章" />
            ) : badges.isError ? (
              <LoadError message={apiErrorMessage(badges.error)} onRetry={() => badges.refetch()} />
            ) : (
              <OrderedRows
                items={badgeItems}
                label="勋章定义"
                openId={badgeOpenId}
                onOpenChange={openBadgeRow}
                onReorder={(next) => {
                  const ids = next.map((item) => Number(item.id));
                  if (ids.every((id) => id > 0)) {
                    setBadgeOrderError("");
                    reorderBadges.mutate(ids);
                  }
                }}
                empty={
                  <div
                    className="data-card"
                    style={{ padding: "var(--space-8)", textAlign: "center" }}
                  >
                    <p className="muted">还没有勋章。</p>
                    <Button variant="secondary" onClick={openCreateBadge}>
                      新建勋章
                    </Button>
                  </div>
                }
              />
            )}

            <p className="form-row-help">
              列表顺序即勋章的展示顺序。拖动左侧手柄，或用方向键调整。
            </p>

            {/* A new badge has no position yet, so it edits in a plain card below
                the list; saving appends it. */}
            {badgeOpenId === "new" ? (
              <div
                className="form-group"
                style={{ marginTop: "var(--space-2)", padding: "var(--space-5)" }}
              >
                <h2 style={{ marginBottom: "var(--space-4)", fontSize: "var(--text-lg)" }}>新勋章</h2>
                <BadgeEditor
                  form={badgeForm}
                  onChange={(patch) => setBadgeForm((prev) => ({ ...prev, ...patch }))}
                  error={badgeError}
                  saving={saveBadge.isPending}
                  onSave={submitBadge}
                  onCancel={() => setBadgeOpenId(null)}
                />
              </div>
            ) : null}
          </div>
        </TabsContent>
      </Tabs>

      <AwardDrawer
        target={awardTarget}
        onClose={() => {
          setAwardTarget(null);
          setAwardError("");
        }}
        exp={awardExp}
        onExpChange={setAwardExp}
        reason={awardReason}
        onReasonChange={setAwardReason}
        error={awardError}
        awarding={award.isPending}
        onAward={() =>
          award.mutate({
            userId: Number(awardTarget?.user_id ?? 0),
            exp: awardExp,
            reason: awardReason.trim() || "admin_grant",
          })
        }
        canManageBadges={canManageBadges}
        badgeDefs={(badges.data?.data?.items ?? []) as BadgeRow[]}
        badgeDefsLoading={badges.isLoading}
        grantedIds={badgeIdsOf(userBadges.data?.data?.items ?? [])}
        grantedLoading={userBadges.isLoading}
        toggling={toggleBadge.isPending}
        onToggleBadge={(badgeId, granted) => toggleBadge.mutate({ badgeId, granted })}
      />
    </>
  );
}

interface AwardDrawerProps {
  target: LevelRow | null;
  onClose: () => void;
  exp: number;
  onExpChange: (value: number) => void;
  reason: string;
  onReasonChange: (value: string) => void;
  error: string;
  awarding: boolean;
  onAward: () => void;
  canManageBadges: boolean;
  badgeDefs: BadgeRow[];
  badgeDefsLoading: boolean;
  grantedIds: Set<number>;
  grantedLoading: boolean;
  toggling: boolean;
  onToggleBadge: (badgeId: number, granted: boolean) => void;
}

/** 单个用户的调整抽屉：上半段发放经验，下半段逐个授予/撤销勋章。 */
function AwardDrawer({
  target,
  onClose,
  exp,
  onExpChange,
  reason,
  onReasonChange,
  error,
  awarding,
  onAward,
  canManageBadges,
  badgeDefs,
  badgeDefsLoading,
  grantedIds,
  grantedLoading,
  toggling,
  onToggleBadge,
}: AwardDrawerProps) {
  const shown = useDrawerItem(target);
  const userId = shown ? String(shown.user_id ?? "—") : "";
  const level = shown ? text(shown.level) : "—";
  return (
    <Drawer
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DrawerContent
        title="调整用户"
        description={target ? `用户 ${userId} · 当前等级 ${level}` : undefined}
        side="right"
      >
        <div className="stack">
          <section className="form-section">
            <h2>发放经验</h2>
            <div className="stack">
              <NumberField label="经验" min={1} max={100000} step={1} value={exp} onValueChange={onExpChange} />
              <Input
                label="原因"
                placeholder="admin_grant"
                value={reason}
                onChange={(event) => onReasonChange(event.target.value)}
              />
              {error && !canManageBadges ? (
                <Alert tone="danger" title="发放失败">
                  {error}
                </Alert>
              ) : null}
              <div className="row" style={{ justifyContent: "flex-end" }}>
                <Button onClick={onAward} loading={awarding}>
                  发放经验
                </Button>
              </div>
            </div>
          </section>

          <section className="form-section">
            <h2>勋章</h2>
            <p className="form-section-desc">打开开关即手动授予，关闭即撤销。</p>
            {error ? (
              <Alert tone="danger" title="操作失败">
                {error}
              </Alert>
            ) : null}
            {badgeDefsLoading || grantedLoading ? (
              <Skeleton lines={4} label="正在载入勋章" />
            ) : badgeDefs.length === 0 ? (
              <p className="muted">还没有勋章定义。先在「勋章」页签新建。</p>
            ) : (
              <div className="form-group">
                {badgeDefs.map((badge) => {
                  const id = Number(badge.id ?? 0);
                  const granted = grantedIds.has(id);
                  return (
                    <div className="form-row" key={String(badge.id)}>
                      <div>
                        <p className="form-row-label">{String(badge.name ?? `勋章 #${id}`)}</p>
                        <p className="form-row-help">{badgeDetail(badge)}</p>
                      </div>
                      <Switch
                        checked={granted}
                        disabled={!canManageBadges || toggling}
                        onCheckedChange={(next) => onToggleBadge(id, next)}
                        aria-label={`授予 ${String(badge.name ?? id)}`}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Button variant="ghost" onClick={onClose}>
              关闭
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** 已授予勋章的 id 集合：`BadgesOf` 返回的是勋章定义本身。 */
function badgeIdsOf(items: Record<string, unknown>[]): Set<number> {
  const ids = new Set<number>();
  for (const item of items) {
    const id = Number(item.badge_id ?? item.id ?? 0);
    if (id > 0) ids.add(id);
  }
  return ids;
}
