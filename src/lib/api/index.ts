import { request, requestBlob, requestForm } from "./client";
import type {
  ActiveTaskSnapshot,
  AdminRoleRow,
  CacheCleanupResponse,
  CachePreviewResponse,
  CampaignConfigPayload,
  CampaignMechanic,
  CampaignPreviewResult,
  CampaignRow,
  ChargeCardBatchResult,
  ChargeCardRow,
  ComponentHealth,
  ContractApplicationDetail,
  ContractApplicationRow,
  ContractGrantRow,
  ContractTemplateRevision,
  ContractTemplateRow,
  ContentPageDetail,
  ContentPageFull,
  ContentPagePublishResult,
  ContentPageRevisionFull,
  ContentPageRevisionSummary,
  ContentPageRow,
  CouponRow,
  CouponUsageRow,
  DashboardRangeQuery,
  DashboardStats,
  DatabaseStats,
  ForceGCResult,
  HTTPGlobalSnapshot,
  IdentityRow,
  InstallAdminInput,
  InstallSiteInput,
  InstallStatusPayload,
  LedgerAccount,
  LedgerEntry,
  LogCleanupResult,
  LogStatistics,
  MembershipPlan,
  ModerationTask,
  ModerationWord,
  NovelBook,
  NovelCategory,
  NovelCategoryInput,
  NovelChapter,
  NovelDeleteRequest,
  NovelTag,
  NovelTagInput,
  OpsLogItem,
  OpsNodesResponse,
  OrderRow,
  PageData,
  PerformanceHistory,
  PerformanceOverview,
  PermissionRow,
  QueueBatchResult,
  QueueHistory,
  QueueStateResult,
  QueueStats,
  RedisStats,
  ReportRow,
  RoleRow,
  RoyaltyStatementDetail,
  RoyaltyStatementListItem,
  RoyaltyStatementRow,
  RoyaltyStatementSummary,
  RouteSnapshot,
  RuntimeInfo,
  RuntimeStats,
  MePayload,
  SectionPayload,
  SectionSchema,
  SystemInfo,
  TaskRunsResponse,
  TicketRow,
  TtsVoiceCatalog,
  UserDetailPayload,
  UserRow,
  WithdrawalRow,
} from "./types";

/* -------------------------------------------------------------------- setup */

/** Shared query key, so the login page and the wizard read the same cache entry. */
export const installStatusKey = ["install-status"] as const;

/**
 * Install wizard endpoints. Every call is anonymous: the server must answer
 * before an admin account exists. All writes are naturally idempotent server
 * side, so retrying a step is safe.
 */
export const installApi = {
  status: () => request<InstallStatusPayload>("/install/status", { anonymous: true }),
  migrate: () =>
    request<InstallStatusPayload>("/install/migrate", { method: "POST", anonymous: true, body: {} }),
  saveSite: (body: InstallSiteInput) =>
    request<InstallStatusPayload>("/install/site", { method: "POST", anonymous: true, body }),
  createAdmin: (body: InstallAdminInput) =>
    request<InstallStatusPayload>("/install/admin", { method: "POST", anonymous: true, body }),
  finish: () =>
    request<{ installed: boolean; site_url: string }>("/install/finish", {
      method: "POST",
      anonymous: true,
      body: {},
    }),
};

/* -------------------------------------------------------------------- auth */

export const authApi = {
  // The handler binds the identifier as `login` (username or email), not `username`.
  login: (login: string, password: string) =>
    request<{ access_token: string }>("/admin/auth/login", {
      method: "POST",
      body: { login, password },
      anonymous: true,
    }),
  logout: () => request<null>("/admin/auth/logout", { method: "POST" }),
  me: () => request<MePayload>("/admin/auth/me"),
  changePassword: (oldPassword: string, newPassword: string) =>
    request<null>("/admin/auth/password", {
      method: "POST",
      body: { old_password: oldPassword, new_password: newPassword },
    }),
};

/* ------------------------------------------------------------------- meta */

export const metaApi = {
  runtime: () => request<RuntimeInfo>("/admin/runtime"),
  dashboard: (range?: DashboardRangeQuery) =>
    request<DashboardStats>("/admin/dashboard", range ? { params: { ...range } } : undefined),
};

/* --------------------------------------------------------------- settings */

export const settingsApi = {
  getSection: (domain: string, section: string) =>
    request<SectionPayload>(
      `/admin/settings/schema/${encodeURIComponent(domain)}/${encodeURIComponent(section)}`,
    ),
  getDomain: (domain: string) =>
    request<{ schema: SectionSchema }>(`/admin/settings/schema/${encodeURIComponent(domain)}`),
  saveSection: (domain: string, section: string, data: Record<string, unknown>, version: string) =>
    request<{
      data: Record<string, unknown>;
      tts_error?: string;
      tts_reloaded?: boolean;
      storage_error?: string;
      storage_reloaded?: boolean;
    }>(
      `/admin/settings/schema/${encodeURIComponent(domain)}/${encodeURIComponent(section)}`,
      { method: "POST", body: { data, version } },
    ),
  /** 用表单草稿合成一句试听音频；不落库，失败时返回服务商原始错误。 */
  previewTTS: (data: Record<string, unknown>) =>
    requestBlob("/admin/settings/preview/tts", { method: "POST", body: { data } }),
  /** 读取服务商官方音色目录；不支持时 supported=false，回落到手动填写。 */
  listTTSVoices: (data: Record<string, unknown>) =>
    request<TtsVoiceCatalog>("/admin/settings/preview/tts/voices", {
      method: "POST",
      body: { data },
    }),
  resetDomain: (domain: string) =>
    request<null>(`/admin/settings/reset/${encodeURIComponent(domain)}`, { method: "POST" }),
};

/* ------------------------------------------------------------------ novel */

export const novelApi = {
  listBooks: (params: Record<string, unknown>) =>
    request<PageData<NovelBook>>("/admin/novel/books", { params }),
  getBook: (id: number) =>
    request<{ book: NovelBook; tag_ids?: number[] }>(`/admin/novel/books/${id}`),
  updateBook: (id: number, body: Record<string, unknown>) =>
    request<{ book: NovelBook }>(`/admin/novel/books/${id}`, { method: "PATCH", body }),
  /** 上传封面：服务端按后台设置裁成 3:4 并压缩，返回可直接显示的直链。 */
  uploadCover: (id: number, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return requestForm<{ attachment_id: number; cover_url: string }>(
      `/admin/novel/books/${id}/cover`,
      form,
    );
  },
  removeCover: (id: number) =>
    request<{ cleared: boolean; cover_url: string }>(`/admin/novel/books/${id}/cover`, {
      method: "DELETE",
    }),
  /** 用给定集合替换作品标签（「谁提交谁替换」，不是增量追加）。 */
  setBookTags: (id: number, tagIds: number[]) =>
    request<{ tag_ids: number[] }>(`/admin/novel/books/${id}/tags`, {
      method: "PUT",
      body: { tag_ids: tagIds },
    }),
  deleteBook: (id: number) =>
    request<null>(`/admin/novel/books/${id}`, { method: "DELETE" }),
  updatePaywall: (id: number, body: Record<string, unknown>) =>
    request<{ book: NovelBook }>(`/admin/novel/books/${id}/paywall`, { method: "PATCH", body }),
  recalcPaywall: (id: number) =>
    request<{ updated: number }>(`/admin/novel/books/${id}/paywall/recalculate`, { method: "POST" }),
  listChapters: (bookId: number, params: Record<string, unknown>) =>
    request<PageData<NovelChapter>>(`/admin/novel/books/${bookId}/chapters`, { params }),
  publishChapter: (bookId: number, chapterId: number) =>
    request<null>(`/admin/novel/books/${bookId}/chapters/${chapterId}/publish`, { method: "POST" }),
  approveChapter: (bookId: number, chapterId: number) =>
    request<null>(`/admin/novel/books/${bookId}/chapters/${chapterId}/approve`, { method: "POST" }),
  deleteChapter: (bookId: number, chapterId: number) =>
    request<{ deleted: boolean }>(`/admin/novel/books/${bookId}/chapters/${chapterId}`, {
      method: "DELETE",
    }),
  studioStats: (bookId: number) =>
    request<Record<string, unknown>>(`/admin/novel/books/${bookId}/stats`),
  listCategories: () =>
    request<{ items: NovelCategory[] }>("/admin/novel/categories"),
  createCategory: (body: NovelCategoryInput) =>
    request<{ category: NovelCategory }>("/admin/novel/categories", { method: "POST", body }),
  updateCategory: (id: number, body: NovelCategoryInput) =>
    request<{ category: NovelCategory }>(`/admin/novel/categories/${id}`, { method: "PATCH", body }),
  moveCategory: (id: number, parentId: number) =>
    request<null>(`/admin/novel/categories/${id}/move`, { method: "POST", body: { parent_id: parentId } }),
  reorderCategories: (ids: number[]) =>
    request<null>("/admin/novel/categories/reorder", { method: "POST", body: { ids } }),
  deleteCategory: (id: number) =>
    request<null>(`/admin/novel/categories/${id}`, { method: "DELETE" }),
  listDeleteRequests: (params: Record<string, unknown>) =>
    request<PageData<NovelDeleteRequest>>("/admin/novel/delete-requests", { params }),
  approveDeleteRequest: (id: number) =>
    request<null>(`/admin/novel/delete-requests/${id}/approve`, { method: "POST" }),
  rejectDeleteRequest: (id: number, reason: string) =>
    request<null>(`/admin/novel/delete-requests/${id}/reject`, { method: "POST", body: { reason } }),
  listTags: () => request<{ items: NovelTag[] }>("/admin/novel/tags"),
  createTag: (body: NovelTagInput) =>
    request<{ tag: NovelTag }>("/admin/novel/tags", { method: "POST", body }),
  updateTag: (id: number, body: NovelTagInput) =>
    request<{ tag: NovelTag }>(`/admin/novel/tags/${id}`, { method: "PATCH", body }),
  deleteTag: (id: number) =>
    request<null>(`/admin/novel/tags/${id}`, { method: "DELETE" }),
};

/* ---------------------------------------------------------------- payment */

export const paymentApi = {
  listOrders: (params: Record<string, unknown>) =>
    request<PageData<OrderRow>>("/admin/orders", { params }),
  listCoupons: (params: Record<string, unknown>) =>
    request<PageData<CouponRow>>("/admin/coupons", { params }),
  createCoupon: (body: Record<string, unknown>) =>
    request<CouponRow>("/admin/coupons", { method: "POST", body }),
  updateCoupon: (id: number, body: Record<string, unknown>) =>
    request<CouponRow>(`/admin/coupons/${id}`, { method: "PATCH", body }),
  deleteCoupon: (id: number) =>
    request<null>(`/admin/coupons/${id}`, { method: "DELETE" }),
  setCouponStatus: (id: number, status: "active" | "disabled") =>
    request<CouponRow>(`/admin/coupons/${id}/status`, { method: "POST", body: { status } }),
  listCouponUsages: (id: number, params: Record<string, unknown>) =>
    request<PageData<CouponUsageRow>>(`/admin/coupons/${id}/usages`, { params }),
  listChargeCards: (params: Record<string, unknown>) =>
    request<PageData<ChargeCardRow>>("/admin/charge-cards", { params }),
  createChargeCardBatch: (body: Record<string, unknown>) =>
    request<ChargeCardBatchResult>("/admin/charge-cards/batches", { method: "POST", body }),
  disableChargeCard: (id: number) =>
    request<ChargeCardRow>(`/admin/charge-cards/${id}/disable`, { method: "POST" }),
  getOrder: (number: string) =>
    request<{ order: OrderRow }>(`/admin/orders/${encodeURIComponent(number)}`),
  refundOrder: (number: string, reason: string) =>
    request<null>(`/admin/orders/${encodeURIComponent(number)}/refund`, {
      method: "POST",
      body: { reason },
    }),
  listAccounts: (params: Record<string, unknown>) =>
    request<PageData<LedgerAccount>>("/admin/assets/accounts", { params }),
  listLedger: (params: Record<string, unknown>) =>
    request<PageData<LedgerEntry>>("/admin/assets/ledger", { params }),
  reconcile: () => request<Record<string, unknown>>("/admin/assets/reconcile"),
  adjustAsset: (userId: number, body: Record<string, unknown>) =>
    request<null>(`/admin/assets/accounts/${userId}/adjust`, { method: "POST", body }),
  listWithdrawals: (params: Record<string, unknown>) =>
    request<PageData<WithdrawalRow>>("/admin/withdrawals", { params }),
  setWithdrawalStatus: (id: number, body: Record<string, unknown>) =>
    request<null>(`/admin/withdrawals/${id}/status`, { method: "POST", body }),
  listCommissions: (params: Record<string, unknown>) =>
    request<PageData<Record<string, unknown>>>("/admin/commissions", { params }),
  listPlans: () => request<PageData<MembershipPlan>>("/admin/membership/plans"),
  createPlan: (body: Record<string, unknown>) =>
    request<{ plan: MembershipPlan }>("/admin/membership/plans", { method: "POST", body }),
  reorderPlans: (ids: number[]) =>
    request<null>("/admin/membership/plans/reorder", { method: "POST", body: { ids } }),
  updatePlan: (id: number, body: Record<string, unknown>) =>
    request<{ plan: MembershipPlan }>(`/admin/membership/plans/${id}`, { method: "POST", body }),
  deletePlan: (id: number) =>
    request<null>(`/admin/membership/plans/${id}`, { method: "DELETE" }),
};

/* ------------------------------------------------------------------ users */

export const usersApi = {
  list: (params: Record<string, unknown>) =>
    request<PageData<UserRow>>("/admin/users", { params }),
  get: (id: number) => request<UserDetailPayload>(`/admin/users/${id}`),
  roles: () => request<{ items: RoleRow[] }>("/admin/users/roles"),
  create: (body: Record<string, unknown>) =>
    request<{ user: UserRow }>("/admin/users", { method: "POST", body }),
  update: (id: number, body: Record<string, unknown>) =>
    request<{ user: UserRow }>(`/admin/users/${id}`, { method: "PATCH", body }),
  /** 覆盖用户的角色集合；角色是提权通道，单独接口而不是 PATCH 资料。 */
  setRoles: (id: number, roles: string[]) =>
    request<{ roles: string[] }>(`/admin/users/${id}/roles`, { method: "PUT", body: { roles } }),
  setStatus: (id: number, body: { status: string; reason: string }) =>
    request<{ user: UserRow }>(`/admin/users/${id}/status`, { method: "POST", body }),
  resetPassword: (id: number, password: string) =>
    request<null>(`/admin/users/${id}/password`, { method: "POST", body: { password } }),
  /** 后台代传头像：与服务端同一套裁剪与压缩。 */
  uploadAvatar: (id: number, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return requestForm<{ attachment_id: number; avatar_url: string }>(
      `/admin/users/${id}/avatar`,
      form,
    );
  },
  removeAvatar: (id: number) =>
    request<{ cleared: boolean }>(`/admin/users/${id}/avatar`, { method: "DELETE" }),
  remove: (id: number) => request<null>(`/admin/users/${id}`, { method: "DELETE" }),
  unbindOAuth: (id: number, provider: string) =>
    request<null>(`/admin/users/${id}/oauth/${encodeURIComponent(provider)}`, { method: "DELETE" }),
  /** 后台用户搜索：返回 { items }，不带分页字段。 */
  search: (keyword: string) =>
    request<{ items: UserRow[] }>("/admin/users/search", { params: { search: keyword } }),
  listTickets: (params: Record<string, unknown>) =>
    request<PageData<TicketRow>>("/admin/tickets", { params }),
  getTicket: (id: number) => request<{ ticket: TicketRow }>(`/admin/tickets/${id}`),
  ticketStatuses: () => request<{ statuses: string[] }>("/admin/tickets/statuses"),
  replyTicket: (id: number, body: Record<string, unknown>) =>
    request<null>(`/admin/tickets/${id}/reply`, { method: "POST", body }),
  setTicketStatus: (id: number, body: Record<string, unknown>) =>
    request<null>(`/admin/tickets/${id}/status`, { method: "POST", body }),
  listReports: (params: Record<string, unknown>) =>
    request<PageData<ReportRow>>("/admin/reports", { params }),
  processReport: (id: number, body: Record<string, unknown>) =>
    request<null>(`/admin/reports/${id}/process`, { method: "POST", body }),
  listIdentity: (params: Record<string, unknown>) =>
    request<PageData<IdentityRow>>("/admin/identity", { params }),
  reviewIdentity: (id: number, body: Record<string, unknown>) =>
    request<null>(`/admin/identity/${id}/review`, { method: "POST", body }),
  listLevels: (params: Record<string, unknown>) =>
    request<PageData<Record<string, unknown>>>("/admin/levels", { params }),
  awardLevel: (userId: number, body: Record<string, unknown>) =>
    request<null>(`/admin/levels/${userId}/award`, { method: "POST", body }),
  listBadges: () => request<PageData<Record<string, unknown>>>("/admin/badges"),
  saveBadge: (body: Record<string, unknown>) =>
    request<Record<string, unknown>>("/admin/badges", { method: "POST", body }),
  reorderBadges: (ids: number[]) =>
    request<null>("/admin/badges/reorder", { method: "POST", body: { ids } }),
  deleteBadge: (id: number) => request<null>(`/admin/badges/${id}`, { method: "DELETE" }),
  listUserBadges: (userId: number) =>
    request<{ items: Record<string, unknown>[] }>(`/admin/levels/${userId}/badges`),
  grantUserBadge: (userId: number, badgeId: number) =>
    request<null>(`/admin/levels/${userId}/badges`, { method: "POST", body: { badge_id: badgeId } }),
  revokeUserBadge: (userId: number, badgeId: number) =>
    request<null>(`/admin/levels/${userId}/badges/${badgeId}`, { method: "DELETE" }),
};

/* ------------------------------------------------------------- moderation */

export const moderationApi = {
  listTasks: (params: Record<string, unknown>) =>
    request<PageData<ModerationTask>>("/admin/moderation/tasks", { params }),
  getTask: (id: number) => request<{ task: ModerationTask }>(`/admin/moderation/tasks/${id}`),
  reviewTask: (id: number, body: Record<string, unknown>) =>
    request<null>(`/admin/moderation/tasks/${id}/review`, { method: "POST", body }),
  listWords: (params: Record<string, unknown>) =>
    request<PageData<ModerationWord>>("/admin/moderation/words", { params }),
  saveWord: (body: Record<string, unknown>) =>
    request<null>("/admin/moderation/words", { method: "POST", body }),
  deleteWord: (id: number) =>
    request<null>(`/admin/moderation/words/${id}`, { method: "DELETE" }),
  listPools: (params: Record<string, unknown>) =>
    request<PageData<Record<string, unknown>>>("/admin/recommend/pools", { params }),
  boostPool: (type: string, id: number, body: Record<string, unknown>) =>
    request<null>(`/admin/recommend/pools/${type}/${id}/boost`, { method: "POST", body }),
  setPoolLevel: (type: string, id: number, body: Record<string, unknown>) =>
    request<null>(`/admin/recommend/pools/${type}/${id}/level`, { method: "POST", body }),
};

/* --------------------------------------------------------------- pages */

/**
 * 站点内容页（公告 / 单页）。
 *
 * 契约要点：
 *   - PATCH 只改编辑态，线上内容不受影响；
 *   - 发布与回滚都会新建快照（回滚不是把指针拨回去）；
 *   - slug 创建后不可修改；
 *   - 已发布内容必须先下线才能删除。
 */
export const pagesApi = {
  list: (params: Record<string, unknown>) =>
    request<PageData<ContentPageRow>>("/admin/pages", { params }),
  get: (id: number) => request<ContentPageDetail>(`/admin/pages/${id}`),
  create: (body: Record<string, unknown>) =>
    request<ContentPageFull>("/admin/pages", { method: "POST", body }),
  update: (id: number, body: Record<string, unknown>) =>
    request<ContentPageFull>(`/admin/pages/${id}`, { method: "PATCH", body }),
  setStatus: (id: number, action: "unpublish" | "archive") =>
    request<ContentPageFull>(`/admin/pages/${id}/status`, { method: "POST", body: { action } }),
  publish: (id: number) =>
    request<ContentPagePublishResult>(`/admin/pages/${id}/publish`, { method: "POST" }),
  publishRevision: (id: number, rev: number) =>
    request<ContentPagePublishResult>(`/admin/pages/${id}/revisions/${rev}/publish`, {
      method: "POST",
    }),
  remove: (id: number) =>
    request<{ id: number }>(`/admin/pages/${id}`, { method: "DELETE" }),
  restore: (id: number) =>
    request<ContentPageFull>(`/admin/pages/${id}/restore`, { method: "POST" }),
  revisions: (id: number) =>
    request<{ items: ContentPageRevisionSummary[] }>(`/admin/pages/${id}/revisions`),
  revision: (id: number, rev: number) =>
    request<ContentPageRevisionFull>(`/admin/pages/${id}/revisions/${rev}`),
};

/* --------------------------------------------------------------- campaign */

export const campaignApi = {
  list: (params: Record<string, unknown>) =>
    request<PageData<CampaignRow>>("/admin/campaigns", { params }),
  get: (id: number) => request<{ campaign: CampaignRow }>(`/admin/campaigns/${id}`),
  // 后端创建/编辑/保存配置/发布都直接在 data 里返回活动行（不是 {campaign}）。
  create: (body: Record<string, unknown>) =>
    request<CampaignRow>("/admin/campaigns", { method: "POST", body }),
  update: (id: number, body: Record<string, unknown>) =>
    request<CampaignRow>(`/admin/campaigns/${id}`, { method: "PATCH", body }),
  setStatus: (id: number, body: Record<string, unknown>) =>
    request<null>(`/admin/campaigns/${id}/status`, { method: "POST", body }),
  resetBudget: (id: number) =>
    request<null>(`/admin/campaigns/${id}/budget/reset`, { method: "POST" }),
  /** 已注册的活动机制元数据（含配置 Schema），驱动类型选择与规则表单。 */
  mechanics: () => request<{ items: CampaignMechanic[] }>("/admin/campaigns/mechanics"),
  /** 保存规则与 UI 配置（仅 draft / paused 可保存）。 */
  saveConfig: (id: number, body: CampaignConfigPayload) =>
    request<CampaignRow>(`/admin/campaigns/${id}/config`, { method: "PUT", body }),
  /** 发布前预览：返回归一化规则与预算估算，不写库。 */
  preview: (id: number, body: CampaignConfigPayload) =>
    request<CampaignPreviewResult>(`/admin/campaigns/${id}/preview`, { method: "POST", body }),
  /** 发布活动（active + version+1 + published_at）。 */
  publish: (id: number) => request<CampaignRow>(`/admin/campaigns/${id}/publish`, { method: "POST" }),
  listLeaderboardConfig: () =>
    request<PageData<Record<string, unknown>>>("/admin/leaderboards/config"),
  reorderLeaderboards: (codes: string[]) =>
    request<null>("/admin/leaderboards/config/reorder", { method: "POST", body: { codes } }),
  updateLeaderboardConfig: (code: string, body: Record<string, unknown>) =>
    request<null>(`/admin/leaderboards/config/${code}`, { method: "PATCH", body }),
  rebuildLeaderboards: () =>
    request<Record<string, unknown>>("/admin/leaderboards/rebuild", { method: "POST" }),
  leaderboardTop: (params: Record<string, unknown>) =>
    request<PageData<Record<string, unknown>>>("/admin/leaderboards/novel/top", { params }),
};

/* --------------------------------------------------------------- contract */

/**
 * 后台签约管理：模板发布 → 申请审核 → 平台签署 → 授权单审核。
 * 与作者侧 `siteContractApi`（/user/studio/contracts）共用同一套领域模型，
 * 但权限与可见字段不同，这里只暴露运营需要的审核视图。
 */
export const contractsApi = {
  listTemplates: (params: Record<string, unknown>) =>
    request<PageData<ContractTemplateRow>>("/admin/contracts/templates", { params }),
  getTemplate: (id: number) =>
    request<{ template: ContractTemplateRow; revisions: ContractTemplateRevision[] }>(
      `/admin/contracts/templates/${id}`,
    ),
  createTemplate: (body: Record<string, unknown>) =>
    request<{ template: ContractTemplateRow }>("/admin/contracts/templates", {
      method: "POST",
      body,
    }),
  updateTemplate: (id: number, body: Record<string, unknown>) =>
    request<{ template: ContractTemplateRow }>(`/admin/contracts/templates/${id}`, {
      method: "PATCH",
      body,
    }),
  publishTemplate: (id: number) =>
    request<{ revision: ContractTemplateRevision }>(
      `/admin/contracts/templates/${id}/publish`,
      { method: "POST" },
    ),
  archiveTemplate: (id: number) =>
    request<{ template: ContractTemplateRow }>(`/admin/contracts/templates/${id}/archive`, {
      method: "POST",
    }),

  listApplications: (params: Record<string, unknown>) =>
    request<PageData<ContractApplicationRow>>("/admin/contracts/applications", { params }),
  getApplication: (id: number) =>
    request<ContractApplicationDetail>(`/admin/contracts/applications/${id}`),
  /** approve=false 时必须带 note，后端据此写入驳回理由。 */
  reviewApplication: (id: number, approve: boolean, note: string) =>
    request<{ contract: ContractApplicationRow }>(
      `/admin/contracts/applications/${id}/review`,
      { method: "POST", body: { approve, note } },
    ),
  signApplication: (id: number, note: string) =>
    request<{ contract: ContractApplicationRow }>(
      `/admin/contracts/applications/${id}/sign`,
      { method: "POST", body: { note } },
    ),
  /** 审核作者解约申请：通过即终止合同并撤销名下授权，驳回需带 note。 */
  reviewTermination: (id: number, approve: boolean, note: string) =>
    request<{ contract: ContractApplicationRow }>(
      `/admin/contracts/applications/${id}/terminate/review`,
      { method: "POST", body: { approve, note } },
    ),
  /** 签署凭证 PDF：含双方签署留痕与事件流，用于举证与归档。 */
  downloadCertificate: (id: number) =>
    requestBlob(`/admin/contracts/applications/${id}/certificate`),
  /** 合同归档 CSV：按状态与创建时间筛选，UTF-8 BOM，可直接用 Excel 打开。 */
  exportArchive: (params: Record<string, unknown>) =>
    requestBlob("/admin/contracts/export", { params }),

  listGrants: (params: Record<string, unknown>) =>
    request<PageData<ContractGrantRow>>("/admin/contracts/grants", { params }),
  reviewGrant: (id: number, approve: boolean, note: string) =>
    request<{ grant: ContractGrantRow }>(`/admin/contracts/grants/${id}/review`, {
      method: "POST",
      body: { approve, note },
    }),
  revokeGrant: (id: number, note: string) =>
    request<{ revoked: boolean }>(`/admin/contracts/grants/${id}/revoke`, {
      method: "POST",
      body: { note },
    }),
};

/* --------------------------------------------------------------- royalty */

/**
 * 后台稿酬对账：月度对账单的查询、汇总与确认结算。
 * 只读走 royalty.statements.view，确认（draft → confirmed）额外要求
 * royalty.statements.settle；作者侧只看到已确认单据。
 */
export const royaltyApi = {
  listStatements: (params: Record<string, unknown>) =>
    request<PageData<RoyaltyStatementListItem>>("/admin/finance/royalty/statements", { params }),
  summary: (params: Record<string, unknown>) =>
    request<RoyaltyStatementSummary>("/admin/finance/royalty/summary", { params }),
  getStatement: (id: number) =>
    request<RoyaltyStatementDetail>(`/admin/finance/royalty/statements/${id}`),
  settleStatement: (id: number, note: string) =>
    request<{ statement: RoyaltyStatementRow; status_label: string }>(
      `/admin/finance/royalty/statements/${id}/settle`,
      { method: "POST", body: { note } },
    ),
};

/* -------------------------------------------------------------------- ops */

export const opsApi = {
  listLogs: (params: Record<string, unknown>) =>
    request<PageData<OpsLogItem>>("/admin/ops/logs", { params }),
  getLog: (id: string, category: string) =>
    request<OpsLogItem>(`/admin/ops/logs/${encodeURIComponent(id)}`, { params: { category } }),
  logStatistics: (params: Record<string, unknown>) =>
    request<LogStatistics>("/admin/ops/logs/statistics", { params }),
  exportLogs: (params: Record<string, unknown>) =>
    requestBlob("/admin/ops/logs/export", { params }),
  logSettings: () => request<SectionPayload>("/admin/ops/log-settings"),
  saveLogSettings: (data: Record<string, unknown>) =>
    request<{ data: Record<string, unknown> }>("/admin/ops/log-settings", {
      method: "PUT",
      body: { data },
    }),
  cleanupLogs: (body: { category: string; before: string; dry_run: boolean }) =>
    request<LogCleanupResult>("/admin/ops/logs/cleanup", { method: "POST", body }),

  performanceOverview: () => request<PerformanceOverview>("/admin/ops/performance/overview"),
  performanceHistory: (params: Record<string, unknown>) =>
    request<PerformanceHistory>("/admin/ops/performance/history", { params }),
  runtimeStats: () => request<RuntimeStats>("/admin/ops/performance/runtime"),
  httpStats: (params: Record<string, unknown> = {}) =>
    request<{ global: HTTPGlobalSnapshot; routes: RouteSnapshot[] }>(
      "/admin/ops/performance/http",
      { params },
    ),
  databaseStats: () => request<DatabaseStats>("/admin/ops/performance/database"),
  redisStats: () => request<RedisStats>("/admin/ops/performance/redis"),
  queueStats: () => request<QueueStats>("/admin/ops/performance/queues"),
  /* 单队列历史趋势：读接口（ops.tasks.read），每分钟一个点，最多 24 小时。 */
  queueHistory: (queue: string, limit = 240) =>
    request<QueueHistory>(`/admin/ops/performance/queues/${encodeURIComponent(queue)}/history`, {
      params: { limit },
    }),

  /* 队列处置：全部要求 ops.tasks.manage，且都写审计。 */
  pauseQueue: (queue: string) =>
    request<QueueStateResult>(`/admin/ops/performance/queues/${encodeURIComponent(queue)}/pause`, {
      method: "POST",
    }),
  resumeQueue: (queue: string) =>
    request<QueueStateResult>(`/admin/ops/performance/queues/${encodeURIComponent(queue)}/resume`, {
      method: "POST",
    }),
  retryQueueTask: (queue: string, id: string) =>
    request<{ queue: string; id: string }>(
      `/admin/ops/performance/queues/${encodeURIComponent(queue)}/tasks/${encodeURIComponent(id)}/retry`,
      { method: "POST" },
    ),
  deleteQueueTask: (queue: string, id: string) =>
    request<{ queue: string; id: string }>(
      `/admin/ops/performance/queues/${encodeURIComponent(queue)}/tasks/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    ),
  retryArchivedTasks: (queue: string, limit: number) =>
    request<QueueBatchResult>(
      `/admin/ops/performance/queues/${encodeURIComponent(queue)}/archived/retry`,
      { method: "POST", params: { limit } },
    ),
  purgeArchivedTasks: (queue: string, limit: number) =>
    request<QueueBatchResult>(
      `/admin/ops/performance/queues/${encodeURIComponent(queue)}/archived/purge`,
      { method: "POST", params: { limit } },
    ),
  performanceSettings: () => request<SectionPayload>("/admin/ops/performance/settings"),
  savePerformanceSettings: (data: Record<string, unknown>) =>
    request<{ data: Record<string, unknown> }>("/admin/ops/performance/settings", {
      method: "PUT",
      body: { data },
    }),
  resetPerformance: () =>
    request<{ reset: boolean }>("/admin/ops/performance/reset", { method: "POST" }),
  forceGC: () => request<ForceGCResult>("/admin/ops/performance/gc", { method: "POST" }),
  cachePreview: (prefixes: string[]) =>
    request<CachePreviewResponse>("/admin/ops/performance/cache/preview", {
      method: "POST",
      body: { prefixes },
    }),
  cacheCleanup: (prefixes: string[]) =>
    request<CacheCleanupResponse>("/admin/ops/performance/cache/cleanup", {
      method: "POST",
      body: { prefixes },
    }),

  systemInfo: () => request<SystemInfo>("/admin/system/info"),
  components: () => request<{ items: ComponentHealth[] }>("/admin/system/components"),
  nodes: () => request<OpsNodesResponse>("/admin/system/nodes"),
  deleteStaleNodes: () =>
    request<{ deleted: number }>("/admin/system/nodes/stale", { method: "DELETE" }),
  activeTasks: (params: Record<string, unknown> = {}) =>
    request<ActiveTaskSnapshot>("/admin/system/active-tasks", { params }),
  taskRuns: (params: Record<string, unknown> = {}) =>
    request<TaskRunsResponse>("/admin/system/task-runs", { params }),
  cleanupTaskRuns: (params: Record<string, unknown> = {}) =>
    request<{ deleted: number }>("/admin/system/task-runs", { method: "DELETE", params }),
  // The task registry lives under /system, not /ops: /ops covers logs and
  // performance only. The payload is a snapshot ({queues, events,
  // tasklog_enabled}), not a paged list.
  tasks: (params: Record<string, unknown>) =>
    request<Record<string, unknown>>("/admin/system/tasks", { params }),
};

/* ----------------------------------------------------------------- system */

export const systemApi = {
  upgradeInfo: () => request<Record<string, unknown>>("/admin/system/upgrade"),
  updateInfo: () => request<Record<string, unknown>>("/admin/system/update"),
  integrations: () => request<Record<string, unknown>>("/admin/system/integrations"),
  rebuildSearch: () => request<null>("/admin/system/search/rebuild", { method: "POST" }),
  sendTestEmail: (to: string) =>
    request<null>("/admin/system/email/test", { method: "POST", body: { to } }),
  broadcast: (body: Record<string, unknown>) =>
    request<null>("/admin/notifications/broadcast", { method: "POST", body }),
};

/* ----------------------------------------------------------- permissions */

export const permissionsApi = {
  getCapabilities: () => request<Record<string, unknown>>("/admin/permissions/capabilities"),
  saveCapabilities: (body: Record<string, unknown>) =>
    request<null>("/admin/permissions/capabilities", { method: "POST", body }),
};

/* --------------------------------------------------------------- 角色与权限 */

export const rbacApi = {
  /** 角色列表：含权限点数量与在用人数。 */
  listRoles: () => request<{ items: AdminRoleRow[] }>("/admin/roles"),
  /** 权限点目录，按 grp 分组渲染。 */
  listPermissions: () => request<{ items: PermissionRow[] }>("/admin/permissions"),
  getRole: (id: number) =>
    request<{ role: AdminRoleRow; permissions: string[] }>(`/admin/roles/${id}`),
  createRole: (body: { key: string; name: string; permissions?: string[] }) =>
    request<{ id: number; key: string; name: string }>("/admin/roles", { method: "POST", body }),
  savePermissions: (id: number, permissions: string[]) =>
    request<{ id: number; count: number }>(`/admin/roles/${id}/permissions`, {
      method: "PUT",
      body: { permissions },
    }),
};
