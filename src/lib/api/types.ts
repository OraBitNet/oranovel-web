/** Shape of every API response, success or failure. */
export interface ApiEnvelope<T> {
  success: boolean;
  code?: string;
  data: T;
  message?: string;
  error?: { code?: string; message?: string; details?: Record<string, unknown> };
  request_id?: string;
}

/** Paginated payloads use this shape inside `data`. */
export interface PageData<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

/* ------------------------------------------------------------------ setup */

/**
 * Install wizard status. Before installation every field describing progress
 * is present; once installed the server answers with the minimal shape only
 * ({db_connected, installed, version}) and the step flags become undefined.
 */
export interface InstallStatusPayload {
  db_connected: boolean;
  installed: boolean;
  migrated?: boolean;
  site_configured?: boolean;
  has_admin?: boolean;
  pending_migrations?: number;
  site_name?: string;
  site_url?: string;
  timezone?: string;
  version?: string;
}

export interface InstallSiteInput {
  site_name: string;
  site_url: string;
  timezone: string;
}

export interface InstallAdminInput {
  username: string;
  email: string;
  password: string;
}

export interface RuntimeInfo {
  version?: string;
  env?: string;
  modules?: string[];
  features?: Record<string, boolean>;
}

export interface SessionUser {
  id: number;
  username: string;
  display_name?: string;
  email?: string;
  status?: string;
  created_at?: string;
  /** Filled in by the client from the /me payload, not by the user record. */
  roles: string[];
  permissions: string[];
}

/** /admin/auth/me wraps the user rather than flattening roles onto it. */
export interface MePayload {
  user: SessionUser;
  roles: string[];
  permissions: string[];
}

export interface DashboardTrendDay {
  /** 按天粒度是 YYYY-MM-DD；按小时粒度是当小时起点（YYYY-MM-DDTHH:mm，站点时区）。 */
  date: string;
  orders: number;
  gmv_minor: number;
}

/** 仪表盘统计区间；from/to 需成对出现，优先级高于 hours 与 days。 */
export interface DashboardRangeQuery {
  /** 快捷天数：1 当天（按小时分桶），7/14/30/90 按天分桶。 */
  days?: number;
  /** 最近 N 小时滚动窗口（1..72），按小时分桶。 */
  hours?: number;
  /** 自定义区间（含首尾，按天分桶，最长 92 天）。 */
  from?: string;
  to?: string;
}

/**
 * /admin/dashboard 的返回体。金额一律 minor 整数；`*`（不带 _minor）是同一
 * 金额的十进制字符串。`has_entry` 为 false 表示后台还没有对应处理页，只显示数字。
 */
export interface DashboardStats {
  users_total: number;
  users_today: number;
  orders_pending: number;
  orders_today: number;
  ledger_flow: number;
  gmv_today_minor: number;
  gmv_today: string;
  withdrawal_pending_minor: number;
  withdrawal_pending: string;
  commission_credited_minor: number;
  commission_credited: string;
  /** days 模式回显所选天数；hours 与 from/to 模式为 0。 */
  days?: number;
  /** 趋势分桶粒度：hour 或 day；缺省按 day 处理。 */
  granularity?: "hour" | "day";
  /** 所选区间内的新增用户、已支付订单数与 GMV。 */
  users_new?: number;
  orders_paid?: number;
  gmv_range_minor?: number;
  gmv_range?: string;
  trend: DashboardTrendDay[];
  todos: DashboardTodo[];
  [key: string]: unknown;
}

export interface DashboardTodo {
  key: string;
  label: string;
  count: number;
  route: string;
  query?: Record<string, string>;
  has_entry: boolean;
}

/* ---------------------------------------------------------------- settings */

export interface SchemaOption {
  label: string;
  value: string | number | boolean;
}

export interface SchemaDependency {
  key?: string;
  value?: unknown;
  operator?: string;
  /** AND 条件组：每一条都满足时才显示（用于「开关 + 服务商」组合）。 */
  all?: SchemaDependency[];
}

export interface SchemaField {
  key: string;
  label: string;
  type: string;
  default?: unknown;
  options?: SchemaOption[];
  help?: string;
  min?: number;
  max?: number;
  step?: number;
  secret?: boolean;
  suffix?: string;
  placeholder?: string;
  dependsOn?: SchemaDependency;
  rows?: number;
  /** `list` type: the per-entry child fields. */
  fields?: SchemaField[];
}

export interface SchemaGroup {
  key: string;
  title: string;
  desc?: string;
  fields: SchemaField[];
}

export interface SectionSchema {
  domain: string;
  title: string;
  version: string;
  groups: SchemaGroup[];
}

export interface SectionPayload {
  data: Record<string, unknown>;
  schema: SectionSchema;
  payload: { domain: string; section: string; version: string };
}

/* ------------------------------------------------------------------- novel */

export interface NovelBook {
  id: number;
  title: string;
  author_id: number;
  /** 仅后台列表返回：批量解析后的作者展示名。 */
  author_name?: string;
  category_id?: number;
  channel: string;
  status: string;
  audit_status: string;
  /** public | hidden | off_shelf；前台查询恒为 public。 */
  visibility?: string;
  cover_url?: string;
  synopsis?: string;
  total_words: number;
  total_chapters: number;
  paywall_mode?: string;
  is_vip_contract?: boolean;
  free_chapter_count?: number;
  price_per_thousand?: number;
  vip_discount_bp?: number;
  buyout_price_coins?: number;
  [key: string]: unknown;
}

export interface NovelDeleteRequest {
  book_id: number;
  title: string;
  cover_url?: string;
  author_id: number;
  author_name?: string;
  reason?: string;
  requested_at: string;
  locked_at?: string | null;
  delete_review_state?: string;
  total_chapters: number;
}

export interface NovelChapter {
  id: number;
  book_id: number;
  chapter_no: number;
  title: string;
  words?: number;
  state?: string;
  published_at?: string;
  [key: string]: unknown;
}

/** A node in the novel category tree. `path` is the server-owned materialized path. */
export interface NovelCategory {
  id: number;
  parent_id: number;
  content_type: string;
  channel: string;
  name: string;
  slug: string;
  path: string;
  sort_order: number;
  icon_url?: string;
  item_count: number;
  is_visible: boolean;
  created_at?: string;
  [key: string]: unknown;
}

/** Fields accepted when creating or editing a novel category. */
export interface NovelCategoryInput {
  parent_id: number;
  content_type: "novel";
  channel: string;
  name: string;
  slug: string;
  sort_order: number;
  icon_url: string;
  is_visible: boolean;
}

export interface NovelTag {
  id: number;
  content_type: string;
  name: string;
  slug: string;
  tag_group: string;
  usage_count: number;
  created_at?: string;
  [key: string]: unknown;
}

/** Fields accepted when creating or editing a novel tag. */
export interface NovelTagInput {
  content_type: "novel";
  name: string;
  slug: string;
  tag_group: string;
}

/* ----------------------------------------------------------------- payment */

export interface OrderRow {
  order_number: string;
  /** @deprecated 接口不再返回；保留以兼容旧数据。 */
  number?: string;
  user_id: number;
  product_type?: string;
  product_id?: number;
  status: string;
  amount_minor?: number;
  amount?: string;
  amount_text?: string;
  /** 用券订单的原价（minor）。无券时等于实付。 */
  original_amount_minor?: number;
  /** 用券订单的优惠金额（minor）。无券为 0。 */
  discount_minor?: number;
  /** 使用的券码；无券时为空。 */
  coupon_code?: string;
  created_at?: string;
  [key: string]: unknown;
}

/** 后台优惠券行。`value` 在 fixed 类型下是 minor 金额，在 percent 类型下是 1–100 的百分比。 */
export interface CouponRow {
  id: number;
  code: string;
  title: string;
  description?: string;
  type: "fixed" | "percent" | string;
  value: number;
  min_amount_minor: number;
  max_discount_minor: number;
  usage_limit: number;
  used_count: number;
  per_user_limit: number;
  /** 适用范围，形如 `{ product_types: ["recharge","vip"] }`。 */
  product_scope?: { product_types?: string[] } | Record<string, unknown>;
  status: string;
  expires_at?: string | null;
  created_by?: number;
  created_at?: string;
  updated_at?: string;
  [key: string]: unknown;
}

/** 优惠券核销记录行。status：reserved / used / released。 */
export interface CouponUsageRow {
  id: number;
  coupon_id: number;
  coupon_code: string;
  user_id: number;
  order_number: string;
  original_amount_minor: number;
  discount_minor: number;
  status: string;
  released_at?: string | null;
  created_at?: string;
  [key: string]: unknown;
}

/** 兑换码（充值卡/卡密）行。后台列表不返回卡密哈希。 */
export interface ChargeCardRow {
  id: number;
  card_no: string;
  batch_id: string;
  type: string;
  amount_minor: number;
  points: number;
  vip_level: number;
  vip_days: number;
  status: string;
  used_by?: number | null;
  used_at?: string | null;
  expires_at?: string | null;
  note?: string;
  created_by?: number;
  created_at?: string;
  [key: string]: unknown;
}

/** 批量生成兑换码的返回：仅本次响应包含明文卡密。 */
export interface ChargeCardBatchResult {
  batch_id: string;
  cards: { card_no: string; password: string }[];
}

export interface LedgerAccount {
  user_id: number;
  username?: string;
  balance_minor: number;
  bonus_minor?: number;
  [key: string]: unknown;
}

export interface LedgerEntry {
  id: number;
  account?: string;
  direction: string;
  amount_text?: string;
  memo?: string;
  created_at?: string;
  [key: string]: unknown;
}

export interface WithdrawalRow {
  id: number;
  user_id: number;
  amount_text?: string;
  status: string;
  created_at?: string;
  [key: string]: unknown;
}

export interface MembershipPlan {
  id: number;
  name: string;
  level: number;
  price_text?: string;
  duration_days?: number;
  is_active?: boolean;
  [key: string]: unknown;
}

/* -------------------------------------------------------------------- users */

export interface UserRow {
  id: number;
  username: string;
  display_name?: string;
  email?: string;
  /** 手机号；手机号注册的账号没有邮箱。 */
  phone?: string;
  phone_verified_at?: string | null;
  status: string;
  created_at?: string;
  last_login_at?: string;
  email_verified_at?: string | null;
  register_ip?: string;
  avatar_attachment?: number;
  [key: string]: unknown;
}

/** One row of `ledger_accounts` for a user, with the server-formatted amount. */
export interface UserAssetBalance {
  asset: string;
  balance_minor: number;
  balance: string;
}

/** A third-party account bound to a user (admin view). */
export interface UserOAuthBinding {
  provider: string;
  provider_uid: string;
  nickname?: string;
  email?: string;
  created_at?: string;
  [key: string]: unknown;
}

/** `/admin/users/:id` returns the profile plus everything the drawer renders. */
export interface UserDetailPayload {
  user: UserRow;
  roles: string[];
  permissions: string[];
  assets: UserAssetBalance[];
  oauth: UserOAuthBinding[];
  /** 头像直链；后端已把附件解析成公开存储地址。 */
  avatar_url?: string;
}

/** Role row used by the create-user form. */
export interface RoleRow {
  key: string;
  name: string;
}

/** 后台角色列表行：带权限点数量与在用人数，locked 表示权限不可在后台修改。 */
export interface AdminRoleRow {
  id: number;
  key: string;
  name: string;
  permission_count: number;
  user_count: number;
  locked: boolean;
  /** 是否在 ORANOVEL_ADMIN_ROLES 中；未放行的角色登录后进不了后台。 */
  allowed: boolean;
}

/** 权限点目录行，grp 用于在角色编辑页分组。 */
export interface PermissionRow {
  id: number;
  key: string;
  name: string;
  grp: string;
}

export interface TicketRow {
  id: number;
  user_id: number;
  subject?: string;
  status: string;
  created_at?: string;
  [key: string]: unknown;
}

export interface ReportRow {
  id: number;
  target_type?: string;
  target_id?: number;
  reason?: string;
  status: string;
  created_at?: string;
  [key: string]: unknown;
}

export interface IdentityRow {
  id: number;
  user_id: number;
  status: string;
  real_name?: string;
  created_at?: string;
  [key: string]: unknown;
}

/* ----------------------------------------------------------------- campaign */

/**
 * 后台活动行。字段名与 `campaign.Campaign` 的 JSON 标签对齐（`title` /
 * `campaign_type` / `*_amount` / `*_at`）；旧页面读取的别名（`name` / `type` /
 * `budget_minor` / `spent_minor` / `*_s`）保留为可选字段以便渐进迁移。
 */
export interface CampaignRow {
  id: number;
  code: string;
  title: string;
  campaign_type: string;
  status: string;
  start_at: string;
  end_at: string;
  max_budget_amount: number;
  used_budget_amount: number;
  version: number;
  published_at?: string | null;
  /** 当前规则与 UI 配置，机制驱动的编辑器据此回填。 */
  rule_config?: Record<string, unknown> | unknown;
  ui_config?: Record<string, unknown> | unknown;
  /** @deprecated 旧别名，等价于 `title`。 */
  name?: string;
  /** @deprecated 旧别名，等价于 `campaign_type`。 */
  type?: string;
  /** @deprecated 旧别名（minor），等价于 `max_budget_amount`。 */
  budget_minor?: number;
  /** @deprecated 旧别名（minor），等价于 `used_budget_amount`。 */
  spent_minor?: number;
  /** @deprecated 旧别名，等价于 `start_at`。 */
  starts_at?: string;
  /** @deprecated 旧别名，等价于 `end_at`。 */
  ends_at?: string;
  [key: string]: unknown;
}

/**
 * 活动机制元数据（`GET /admin/campaigns/mechanics` 的 items 元素）。
 *
 * `config_schema` / `ui_schema` 是机制自带的 JSON Schema，后台按 `properties`
 * 渲染规则表单；结构随机制而异，这里用宽松类型承载。
 */
export interface CampaignMechanic {
  type: string;
  name: string;
  description: string;
  config_schema: Record<string, unknown>;
  ui_schema?: Record<string, unknown>;
  [key: string]: unknown;
}

/** 保存 / 预览规则时提交的载荷。 */
export interface CampaignConfigPayload {
  rule_config: Record<string, unknown>;
  ui_config: Record<string, unknown>;
}

/** 预览返回的粗略预算估算（与机制无关的通用口径）。 */
export interface CampaignBudgetEstimate {
  tier_count?: number;
  coins_per_user?: number;
  max_budget_amount?: number;
  [key: string]: unknown;
}

/** `POST /admin/campaigns/:id/preview` 的返回：归一化规则 + 档位 + 预算估算。 */
export interface CampaignPreviewResult {
  rule_config: Record<string, unknown>;
  ui_config: Record<string, unknown>;
  budget_estimate: CampaignBudgetEstimate;
}

/* ------------------------------------------------------------------- ops */

/** One unified log record. Mirrors `ops.LogItem` in internal/ops/logquery.go. */
export interface OpsLogItem {
  id: string;
  time: string;
  category: string;
  severity: string;
  actor_id?: number;
  user_id?: number;
  action: string;
  target_type?: string;
  target_id?: string;
  request_id?: string;
  result?: string;
  summary: string;
  source: string;
  metadata?: Record<string, unknown>;
}

/** Kept for the pages that still read the older aliased fields. */
export interface OpsLogRow {
  id: number;
  level?: string;
  category?: string;
  message?: string;
  created_at?: string;
  [key: string]: unknown;
}

export interface OpsMetric {
  label: string;
  value: string | number;
  hint?: string;
}

/** `GET /admin/ops/logs/statistics`: counts by category, severity, system level, task status. */
export interface LogStatistics {
  hours?: number;
  stats?: {
    audit?: Record<string, number>;
    severity?: Record<string, number>;
    system?: Record<string, number>;
    task?: Record<string, number>;
    financial?: number;
  };
}

/** One point of the rolling history. Mirrors `ops.HistoryPoint`. */
export interface OpsHistoryPoint {
  ts: number;
  cpu: number;
  mem_pct: number;
  goroutines: number;
  qps: number;
  p95_ms: number;
  db_inuse: number;
  queue_pending: number;
}

/** `ops.HostStats`. `available=false` means the platform has no /proc or cgroup. */
export interface HostStats {
  available: boolean;
  reason?: string;
  scope: string;
  cpu_percent: number;
  num_cpu: number;
  mem_total_mb: number;
  mem_used_mb: number;
  mem_used_pct: number;
  swap_used_mb: number;
  disk_total_gb: number;
  disk_used_gb: number;
  disk_used_pct: number;
  load1: number;
  load5: number;
  load15: number;
  uptime_sec: number;
  collected_at: string;
}

/** `ops.RuntimeStats`. */
export interface RuntimeStats {
  go_version: string;
  goroutines: number;
  heap_alloc_mb: number;
  heap_sys_mb: number;
  heap_inuse_mb: number;
  heap_objects: number;
  stack_inuse_mb: number;
  sys_mb: number;
  total_alloc_mb: number;
  num_gc: number;
  gc_cpu_fraction: number;
  gc_pause_total_ms: number;
  last_gc_pause_ms: number;
  next_gc_mb: number;
  uptime_sec: number;
  num_cpu: number;
  collected_at: string;
}

/** `ops.GlobalSnapshot`. */
export interface HTTPGlobalSnapshot {
  total: number;
  errors: number;
  status_2xx: number;
  status_3xx: number;
  status_4xx: number;
  status_5xx: number;
  p50_ms: number;
  p95_ms: number;
  p99_ms: number;
  qps: number;
  in_flight: number;
  uptime_sec: number;
}

/** `ops.RouteSnapshot`. */
export interface RouteSnapshot {
  method: string;
  route: string;
  total: number;
  status_2xx: number;
  status_3xx: number;
  status_4xx: number;
  status_5xx: number;
  p50_ms: number;
  p95_ms: number;
  p99_ms: number;
}

/** `ops.ConnectionStats`. */
export interface DBConnectionStats {
  available: boolean;
  reason?: string;
  open: number;
  in_use: number;
  idle: number;
  max_open: number;
  wait_count: number;
  wait_duration_ms: number;
  utilization_pct: number;
}

/** `ops.QueryStat`, aggregated per table. */
export interface DBQueryStat {
  table: string;
  count: number;
  error_count: number;
  avg_ms: number;
  max_ms: number;
}

/** `ops.QuerySnapshot`. */
export interface DBQuerySnapshot {
  total: number;
  errors: number;
  slow: number;
  slow_threshold_ms: number;
  tables: DBQueryStat[];
}

export interface DatabaseStats {
  connections: DBConnectionStats;
  queries: DBQuerySnapshot;
}

/** `ops.RedisStats`. `available=false` carries `reason`. */
export interface RedisStats {
  available: boolean;
  reason?: string;
  latency_ms: number;
  version?: string;
  used_memory_mb: number;
  peak_memory_mb: number;
  max_memory_mb: number;
  connected_clients: number;
  blocked_clients: number;
  total_commands_processed: number;
  keyspace_hits: number;
  keyspace_misses: number;
  hit_rate_pct: number;
  expired_keys: number;
  evicted_keys: number;
  rejected_connections: number;
  uptime_days: number;
  collected_at: string;
}

/** `ops.QueueInfo`. */
export interface QueueInfo {
  queue: string;
  size: number;
  pending: number;
  active: number;
  scheduled: number;
  retry: number;
  archived: number;
  completed: number;
  processed: number;
  failed: number;
  latency_ms: number;
  memory_mb: number;
  /** 队列已暂停：任务仍会入队，但不会被消费。 */
  paused: boolean;
  backlog: boolean;
}

export interface QueueWorker {
  id: string;
  host: string;
  pid: number;
  concurrency: number;
  queues: string[];
  status: string;
  started_at: string;
  active_tasks: number;
}

export interface QueueSchedule {
  id: string;
  spec: string;
  task: string;
  next: string;
  prev: string;
}

/** 队列暂停/恢复的返回体。 */
export interface QueueStateResult {
  queue: string;
  paused: boolean;
}

/** 归档任务批量处置的返回体；failed 不为 0 时要如实告知。 */
export interface QueueBatchResult {
  queue: string;
  processed: number;
  failed: number;
  limit: number;
}

/** `ops.QueueHistoryPoint`：单个队列每分钟一个的历史快照。 */
export interface QueueHistoryPoint {
  /** Unix 秒。 */
  ts: number;
  pending: number;
  active: number;
  retry: number;
  archived: number;
  latency_ms: number;
}

/** 单队列历史趋势查询的返回体，points 按时间升序。 */
export interface QueueHistory {
  queue: string;
  interval_seconds: number;
  max_points: number;
  points: QueueHistoryPoint[];
}

/** `ops.QueueHealth`：后端给出的队列链路诊断结论。 */
export type QueueHealthStatus = "healthy" | "degraded" | "unhealthy";

export interface QueueHealth {
  status: QueueHealthStatus;
  reason?: string;
}

/** `ops.QueueSnapshot`. */
export interface QueueStats {
  available: boolean;
  reason?: string;
  /** 旧版本 API 没有该字段，前端按不可用处理而不是崩溃。 */
  health?: QueueHealth;
  queues: QueueInfo[];
  workers: QueueWorker[];
  schedules: QueueSchedule[];
  total_pending: number;
  total_failed: number;
  /** 运行中的任务数（所有队列 active 之和）与 worker 总并发。 */
  total_active: number;
  worker_capacity: number;
  backlog_threshold: number;
  collected_at: string;
}

/** `ops.Thresholds`, from the ops/performance settings. */
export interface OpsThresholds {
  cpu: number;
  mem: number;
  disk: number;
}

/** `GET /admin/ops/performance/overview`: the aggregated snapshot. */
export interface PerformanceOverview {
  host: HostStats;
  runtime: RuntimeStats;
  http: HTTPGlobalSnapshot;
  database: DatabaseStats;
  redis: RedisStats;
  /**
   * 队列快照不在这里：/ops/performance/queues 单独提供且额外要求
   * ops.tasks.read，放进 overview 会绕过那层权限。
   */
  thresholds: OpsThresholds;
  sampling_enabled: boolean;
  server: {
    started_at: string;
    uptime_sec: number;
    version: string;
    env: string;
  };
}

export interface PerformanceHistory {
  range: string;
  interval_seconds: number;
  minutes: number;
  points: OpsHistoryPoint[];
}

/** `ops.CleanupResult`. */
export interface LogCleanupResult {
  category: string;
  before: string;
  dry_run: boolean;
  deleted: number;
  batches: number;
}

/** `ops.CachePreview` / `ops.PrefixCount`. */
export interface CachePrefixCount {
  prefix: string;
  keys: number;
}

export interface CacheCleanupPreview {
  prefixes: CachePrefixCount[];
  total: number;
}

export interface CachePreviewResponse {
  preview: CacheCleanupPreview;
  allowed_prefixes: string[];
}

export type CacheCleanupResponse = CacheCleanupPreview;

/** `ops.ForceGC` result map. */
export interface ForceGCResult {
  duration_ms: number;
  heap_before_mb: number;
  heap_after_mb: number;
  freed_mb: number;
  num_gc_before: number;
  num_gc_after: number;
  goroutines: number;
}

/* ------------------------------------------------------------- system info */

/** `GET /admin/system/info`: build metadata plus the ops runtime summary. */
export interface SystemInfo {
  version: string;
  go_version: string;
  os: string;
  arch: string;
  pid: number;
  started_at: string;
  uptime_sec: number;
  env: string;
  num_cpu: number;
  goroutines: number;
  node_type?: string;
  site_name?: string;
  site_url?: string;
  storage_driver?: string;
  timezone?: string;
  instance?: OpsNode;
  ops?: {
    log_ring_capacity: number;
    log_ring_used: number;
    history_points: number;
    tasklog_enabled: boolean;
    pprof_enabled: boolean;
  };
}

/** `ops.NodeResource`: the host summary each heartbeat carries. */
export interface NodeResource {
  available: boolean;
  reason?: string;
  cpu_percent: number;
  mem_used_pct: number;
  mem_total_mb: number;
  disk_used_pct: number;
  disk_total_gb: number;
  goroutines: number;
  num_cpu: number;
}

/** `ops.NodeInfo`: one process reporting a heartbeat. */
export interface OpsNode {
  id: string;
  role: string;
  version: string;
  hostname: string;
  pid: number;
  started_at: string;
  last_seen: string;
  status: "online" | "stale";
  self: boolean;
  node_type?: string;
  resources: NodeResource;
}

export interface OpsNodesResponse {
  items: OpsNode[];
  multi_instance: boolean;
  stale_count: number;
  self_id: string;
}

export type ComponentStatus = "healthy" | "degraded" | "unhealthy" | "unknown" | "disabled";

/** One row of `GET /admin/system/components`. */
export interface ComponentHealth {
  key: string;
  label: string;
  status: ComponentStatus;
  detail?: string;
  latency_ms?: number;
  workers?: number;
  pending?: number;
  version?: number;
  /** MeiliSearch index prefix, when the search component is configured. */
  index_prefix?: string;
}

/** `ops.ActiveTask`: a task still pending, running, scheduled or retrying. */
export interface ActiveTask {
  id: string;
  queue: string;
  type: string;
  state: "pending" | "active" | "scheduled" | "retry";
  retried: number;
  max_retry: number;
  last_error?: string;
  is_orphaned?: boolean;
  process_at: string;
}

export interface ActiveTaskSnapshot {
  available: boolean;
  reason?: string;
  items: ActiveTask[];
  truncated: boolean;
  counts: Record<string, number>;
  collected_at: string;
}

/** `ops.TaskRun`: one executed attempt kept in ops_task_runs. */
export interface TaskRun {
  id: number;
  task_id: string;
  queue: string;
  type: string;
  status: "running" | "success" | "failure";
  attempt: number;
  duration_ms: number;
  error: string;
  host: string;
  started_at: string;
  finished_at: string | null;
  created_at: string;
}

export interface TaskRunsResponse {
  page: PageData<TaskRun>;
  types: string[];
}

/** `ops.TaskEvent`: the Redis ring entry, used by the execution log drawer. */
export interface TaskEventItem {
  id: string;
  queue: string;
  type: string;
  status: string;
  duration_ms?: number;
  retried?: number;
  error?: string;
  at: string;
}

/* --------------------------------------------------------------- moderation */

export interface ModerationTask {
  id: number;
  target_type?: string;
  target_id?: number;
  level?: string;
  status?: string;
  reason?: string;
  created_at?: string;
  [key: string]: unknown;
}

export interface ModerationWord {
  id: number;
  word: string;
  category?: string;
  level?: string;
  created_at?: string;
  [key: string]: unknown;
}

export interface TtsVoiceItem {
  id: string;
  name: string;
  description: string;
  scene: string;
}

export interface TtsVoiceCatalog {
  supported: boolean;
  /** 已适配的服务商标识：openai / stepfun / azure / elevenlabs / minimax / mimo。 */
  source?: string;
  /** 来源说明，例如「StepFun 官方音色目录」。 */
  label?: string;
  hint?: string;
  items?: TtsVoiceItem[];
}

/* --------------------------------------------------------- 站点内容页 */

/** 后台列表行：编辑态摘要 + 线上态摘要。 */
export interface ContentPageRow {
  id: number;
  slug: string;
  kind: string;
  title: string;
  status: "draft" | "published" | "archived";
  version: string;
  is_pinned: boolean;
  sort_order: number;
  published_revision_id: number | null;
  published_at: string | null;
  /** 编辑态与线上快照不一致时为 true。逐字段比较，不是哈希比较。 */
  has_unpublished_changes: boolean;
  deleted_at: string | null;
  updated_at: string;
  updated_by: number;
  /** 供通用表格按列取值；与 NovelTag 等行类型保持同一约定。 */
  [key: string]: unknown;
}

/** 编辑态全文。 */
export interface ContentPageFull {
  id: number;
  slug: string;
  kind: string;
  title: string;
  excerpt: string;
  body: string;
  status: "draft" | "published" | "archived";
  is_pinned: boolean;
  sort_order: number;
  version: string;
  effective_at: string | null;
  seo_title: string;
  seo_description: string;
  published_revision_id: number | null;
  created_by: number;
  updated_by: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

/** 快照摘要（不含正文）。 */
export interface ContentPageRevisionSummary {
  revision_no: number;
  version: string;
  title: string;
  content_hash: string;
  published_at: string;
  created_by: number;
}

/** 快照全文，用于回滚前预览。 */
export interface ContentPageRevisionFull extends ContentPageRevisionSummary {
  id: number;
  page_id: number;
  slug: string;
  kind: string;
  excerpt: string;
  body: string;
  is_pinned: boolean;
  sort_order: number;
  effective_at: string | null;
  seo_title: string;
  seo_description: string;
  hash_schema: number;
}

export interface ContentPageDetail {
  page: ContentPageFull;
  published: ContentPageRevisionSummary | null;
  has_unpublished_changes: boolean;
}

export interface ContentPagePublishResult {
  page: ContentPageFull;
  revision_no: number;
  content_hash: string;
  /** false 表示内容与线上一致，未新建快照。 */
  created: boolean;
}

/* ------------------------------------------------------ 作者签约与作品授权 */

/**
 * 主合同状态机。作者侧只会看到其中一部分：
 * draft 仅在撤回后出现，pending_platform_sign 之后由平台推进。
 */
export type ContractStatus =
  | "draft"
  | "pending_review"
  | "rejected"
  | "pending_sign"
  | "pending_platform_sign"
  | "active"
  | "terminating"
  | "terminated"
  | "expired";

/** 作品授权单状态。 */
export type GrantStatus = "pending" | "active" | "revoked" | "expired";

/** 已发布的账号主合同模板（作者申请时选用的条款版本）。 */
export interface StudioContractTemplate {
  id: number;
  template_key: string;
  title: string;
  /** 发布快照；申请提交时引用它，后续后台改草稿不影响已签合同。 */
  revision_id: number;
  revision_no: number;
  body_md: string;
  content_hash: string;
  effective_at: string | null;
}

/** 作者侧合同列表/详情共用的合同行。 */
export interface StudioContract {
  id: number;
  contract_uuid: string;
  status: ContractStatus;
  status_label: string;
  template_title: string;
  template_version: number;
  exclusive: boolean;
  /** 分成基点 0..10000；0 表示未约定（如纯买断）。 */
  revenue_share_bp: number;
  settlement_cycle: string;
  min_guarantee_minor: number;
  applied_at: string | null;
  sign_deadline: string | null;
  effective_at: string | null;
  expires_at: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

/** 作品级授权单。legacy 行没有合同实例，contract_id 为 null。 */
export interface BookGrant {
  id: number;
  contract_id: number | null;
  book_id: number;
  origin: "contract" | "legacy";
  scope: "exclusive" | "non_exclusive" | null;
  channels: unknown;
  /** null 表示继承主合同的分成比例。 */
  revenue_share_bp: number | null;
  buyout_minor: number;
  status: GrantStatus;
  effective_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

/** 后台授权单列表行：授权单 + 作品与作者信息。 */
export interface ContractGrantRow extends BookGrant {
  book_title: string;
  book_author_id: number;
  book_author_name: string;
  contract_uuid: string;
  [key: string]: unknown;
}

export interface StudioContractDetail {
  contract: StudioContract;
  /** 签约时固化的条款正文，与合同上的 body_hash 对应。 */
  body_md: string;
  grants: BookGrant[];
}

export interface ContractApplicationInput {
  template_id: number;
  exclusive: boolean;
  revenue_share_bp: number;
  settlement_cycle: string;
  min_guarantee_minor: number;
  /** 结算账户、笔名等结构化材料，随合同类型演进。 */
  terms?: Record<string, unknown>;
  /** 申请时一并提交授权的作品；授权单仍由后台单独审核。 */
  book_ids?: number[];
}

export interface ContractSignature {
  id: number;
  contract_id: number;
  signer_id: number;
  signer_role: "author" | "platform";
  method: string;
  body_hash: string;
  ip: string | null;
  signed_at: string;
}

export interface ContractEvent {
  id: number;
  contract_id: number;
  event: string;
  actor_id: number | null;
  actor_role: string | null;
  note: string | null;
  created_at: string;
}

/* 后台合同管理 */

export interface ContractTemplateRow {
  id: number;
  template_key: string;
  kind: "author_main" | "book_grant";
  title: string;
  body_md: string;
  status: "draft" | "published" | "archived";
  published_revision_id: number | null;
  current_revision_no: number | null;
  effective_at: string | null;
  created_by: number;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
}

export interface ContractTemplateRevision {
  id: number;
  template_id: number;
  revision_no: number;
  body_md: string;
  content_hash: string;
  hash_schema: string;
  published_at: string;
  published_by: number | null;
}

export interface ContractApplicationRow {
  id: number;
  contract_uuid: string;
  author_id: number;
  author_name: string;
  template_title: string;
  template_version: number;
  status: ContractStatus;
  status_label: string;
  exclusive: boolean;
  revenue_share_bp: number;
  settlement_cycle: string;
  min_guarantee_minor: number;
  applied_at: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  effective_at: string | null;
  expires_at: string | null;
  terminated_at: string | null;
  terminate_reason: string | null;
  created_at: string;
  [key: string]: unknown;
}

export interface ContractApplicationDetail {
  contract: ContractApplicationRow & {
    body_hash: string;
    terms_json: unknown;
    reviewed_by: number | null;
  };
  body_md: string;
  grants: BookGrant[];
  signatures: ContractSignature[];
  events: ContractEvent[];
}

/* 稿酬对账单 */

export type RoyaltyStatementStatus = "draft" | "confirmed" | "void";

export interface RoyaltyStatement {
  id: number;
  contract_id: number;
  author_id: number;
  period_start: string;
  period_end: string;
  status: RoyaltyStatementStatus;
  revenue_share_bp: number;
  gross_minor: number;
  income_minor: number;
  payable_minor: number;
  currency: string;
  item_count: number;
  settled_by: number | null;
  settled_at: string | null;
  note: string;
  created_at: string;
  updated_at: string;
}

/** 后台列表行：对账单 + 合同编号与作者名（后端扁平返回）。 */
export interface RoyaltyStatementRow extends RoyaltyStatement {
  contract_uuid: string;
  author_name: string;
}

export interface RoyaltyStatementListItem {
  statement: RoyaltyStatementRow;
  status_label: string;
}

export interface RoyaltyStatementItemRow {
  id: number;
  statement_id: number;
  entry_id: number;
  book_id: number;
  book_title: string;
  occurred_at: string;
  ref_type: string;
  ref_key: string;
  gross_minor: number;
  income_minor: number;
  remark: string;
}

export interface RoyaltyStatementDetail {
  statement: RoyaltyStatementRow;
  status_label: string;
  items: RoyaltyStatementItemRow[];
}

export interface RoyaltyStatementSummary {
  statements: number;
  draft_count: number;
  confirmed_count: number;
  gross_minor: number;
  income_minor: number;
  payable_minor: number;
}
