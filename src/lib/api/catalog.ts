import "server-only";
import { cookies } from "next/headers";
import { getCached, getCachedStrict, getUser, type Page } from "./server";
import { tocQueryString, type ChapterNav, type TocEntry, type TocPage, type TocQuery } from "./site";

// 与后端 internal/httpapi/api/catalog.go 的返回结构一一对应。
// 字段名沿用领域模型的 json tag，不在前端再造一层映射 —— 否则后端加字段
// 时前端要改两处。

// 目录与相邻章节的形状声明在 `./site`（客户端也要用），这里只做转出，
// 但本文件是 server-only，浏览器必须直接从 `./site` 引类型。
export type { ChapterNav, TocEntry, TocPage, TocVolume, TocLastRead } from "./site";

export interface Book {
  id: number;
  author_id: number;
  category_id: number;
  channel: string;
  title: string;
  synopsis: string;
  cover_url: string;
  status: string;
  audit_status: string;
  // is_vip_contract 由签约授权单派生（后端只读缓存列），前端只用于展示签约角标。
  is_vip_contract: boolean;
  total_words: number;
  total_chapters: number;
  latest_chapter_no: number;
  latest_published_at: string | null;
  bookmark_count: number;
  bayesian_rating: string;
  rating_count: number;
  created_at: string;
}

export interface Author {
  id: number;
  username: string;
  display_name: string;
}

export interface NovelDetail {
  book: Book;
  toc: TocEntry[];
  bookmarked: boolean;
  auto_subscribe: boolean;
  logged_in: boolean;
  author?: Author;
  /** 读者上次读到的一章；未登录或没读过为 null。详情页据此切换「开始/继续阅读」。 */
  last_chapter: ChapterNav | null;
}

export interface RankEntry {
  rank: number;
  member_id: number;
  name: string;
  title: string;
  cover_url?: string;
  href: string;
  score: number;
  score_text: string;
}

export interface HomeData {
  latest: Book[];
  popular: Book[];
  rankings: { title: string; board: string; entries: RankEntry[] }[];
}

export interface Category {
  id: number;
  parent_id: number;
  name: string;
  slug: string;
  path: string;
  sort_order: number;
  item_count: number;
  is_visible: boolean;
}

export interface Tag {
  id: number;
  name: string;
  slug: string;
  tag_group: string;
  usage_count: number;
}

/** 首页聚合：最新、热门、三榜速览。 */
export function getHome() {
  return getCached<HomeData>("/user/home", { revalidate: 60, tags: ["catalog", "home"] });
}

/** 书库列表。筛选条件与后端 BookFilter 同名。 */
export function getNovels(params: Record<string, string | number | undefined>) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  }
  const suffix = qs.toString() ? `?${qs}` : "";
  return getCached<Page<Book>>(`/user/novels${suffix}`, { revalidate: 60, tags: ["catalog"] });
}

/**
 * 作品详情。
 *
 * 登录态会影响「是否已收藏 / 已购」等字段，因此有会话时走 no-store 版本；
 * 匿名访客走可缓存版本，避免每次请求都回源。
 */
export async function getNovel(id: string) {
  const path = `/user/novels/${encodeURIComponent(id)}`;
  // 有会话时必须 no-store：已收藏 / 已购状态因人而异，不能进共享缓存。
  const jar = await cookies();
  if (jar.has("oranovel_session")) return getUser<NovelDetail>(path);
  return getCached<NovelDetail>(path, { revalidate: 60, tags: ["catalog", `novel:${id}`] });
}

/**
 * 作品目录（整本）。
 *
 * `page_size=0` 让后端一次返回全部章节：详情页的目录锚点与章数统计需要全书，
 * 阅读器的窗口式目录另走 `getReaderToc`。
 */
export function getToc(id: string) {
  const path = `/user/novels/${encodeURIComponent(id)}/toc?${tocQueryString({ pageSize: 0 })}`;
  return getCached<TocPage>(path, { revalidate: 60, tags: ["catalog", `novel:${id}`] });
}

/**
 * 阅读器目录：与 `getToc` 同一个端点，但默认只取一窗（100 章），**带会话且不缓存**。
 *
 * 目录条目的 state 是「free | vip | paid | owned」，其中 owned 取决于这个账号
 * 买过哪些章；`last_read` 更是因人而异。放进共享缓存会把 A 的状态发给 B，
 * 因此有会话时必须 no-store。
 */
export async function getReaderToc(id: string, query: TocQuery = { pageSize: 100 }) {
  const qs = tocQueryString(query);
  const path = `/user/novels/${encodeURIComponent(id)}/toc${qs ? `?${qs}` : ""}`;
  const jar = await cookies();
  if (jar.has("oranovel_session")) return getUser<TocPage>(path);
  return getCached<TocPage>(path, { revalidate: 60, tags: ["catalog", `novel:${id}`] });
}

export interface ChapterDecision {
  allowed: boolean;
  rule: string;
  unlock_reason: string;
  access_type: string;
  require_pay: boolean;
  original_coins: number;
  final_coins: number;
  discount_bp: number;
  buyout_price_coins: number;
  can_auto_subscribe: boolean;
}

export interface ChapterView {
  book: Book;
  chapter: { id: number; title: string; chapter_no: number; word_count: number };
  decision: ChapterDecision;
  paragraphs: { hash: string; text: string }[];
  truncated: boolean;
  logged_in: boolean;
  /** 相邻章节带标题，翻页卡与「下一章」按钮直接用，不必反查目录。 */
  prev_chapter: ChapterNav | null;
  next_chapter: ChapterNav | null;
  para_stats: Record<string, number> | null;
  audio_ready: boolean;
  /** none | generating | ready | failed —— 播放器据此区分「没做过」与「正在做」。 */
  audio_status: string;
  audio_url: string;
  /** 当前身份能否触发合成（仅作者与管理员）。 */
  can_request_audio: boolean;
  /** 后台「启用听书」的总开关；关闭时前端不渲染听书入口。 */
  tts_enabled?: boolean;
  /** 失败原因，只对作者与管理员返回；读者为空串。 */
  audio_error: string;
  audio_duration: number;
}

/**
 * 章节正文。
 *
 * 永远是 no-store：未解锁时后端只返回试读段落，但「已购读者看到全文」
 * 这件事意味着响应内容因人而异，任何共享缓存都会泄漏付费内容。
 */
export function getChapter(bookId: string, chapterId: string) {
  return getUser<ChapterView>(
    `/user/novels/${encodeURIComponent(bookId)}/chapters/${encodeURIComponent(chapterId)}`,
  );
}

export function getCategories() {
  return getCached<{ items: Category[] }>("/user/categories", { revalidate: 3600, tags: ["taxonomy"] });
}

export function getTags() {
  return getCached<{ items: Tag[] }>("/user/tags", { revalidate: 3600, tags: ["taxonomy"] });
}

export interface ReviewItem {
  id: number;
  user_id: number;
  author_name: string;
  rating: number;
  attitude: string;
  title: string;
  content: string;
  tags: string[];
  is_full_subscriber: boolean;
  read_chapters_snap: number;
  read_seconds_snap: number;
  like_count: number;
  created_at: string;
}

/** 书评列表：匿名可读，按时间倒序。 */
export function getReviews(id: string) {
  return getCached<{ items: ReviewItem[] }>(`/user/novels/${encodeURIComponent(id)}/reviews`, {
    revalidate: 60,
    tags: ["catalog", `novel:${id}`],
  });
}

/* ------------------------------------------------------ 站点内容页与协议 */

/**
 * 协议文档。文本由后端 //go:embed 内嵌，随二进制发布。
 *
 * `document_hash` 是正文原文的 SHA-256，前端不消费它——它的用途是让
 * 注册接口写入同一个值，使「用户同意的是哪份文本」可被独立验证。
 */
export interface LegalDocument {
  version: string;
  effective_at: string;
  document_hash: string;
  markdown: string;
}

export type LegalBundle = {
  terms?: LegalDocument;
  privacy?: LegalDocument;
};

/** 公告列表项。字段全部来自发布快照，不含草稿。 */
export interface ContentPageSummary {
  slug: string;
  kind: string;
  title: string;
  excerpt: string;
  version: string;
  is_pinned: boolean;
  published_at: string;
}

/** 公告详情，即当前线上快照全文。 */
export interface ContentPageDetail extends ContentPageSummary {
  body: string;
  revision_no: number;
  effective_at: string | null;
  seo_title: string;
  seo_description: string;
}

/**
 * 协议全文。`revalidate` 取 3600：文本随版本发布，变更频率以月计。
 */
export function getLegal() {
  return getCachedStrict<LegalBundle>("/user/legal", {
    revalidate: 3600,
    tags: ["legal"],
  });
}

/**
 * 作者主合同公示快照：只取最近发布的一版，草稿永远不会出现在这里。
 *
 * `revision_no` 用于展示版本号，`content_hash` 是签署留痕里引用的正文哈希，
 * 公示页展示它可以让作者在签署前核对「看到的这一版」与「签进去的这一版」一致。
 */
export interface AuthorAgreement {
  template_key: string;
  title: string;
  revision_no: number;
  body_md: string;
  content_hash: string;
  published_at: string;
  effective_at: string | null;
}

/**
 * 作者主合同标准条款。`revalidate` 取 3600：条款随发布变更，频率以月计。
 */
export function getAuthorAgreement() {
  return getCachedStrict<AuthorAgreement>("/user/author-agreement", {
    revalidate: 3600,
    tags: ["legal"],
  });
}

/**
 * 单个公告页。
 *
 * 用三态取数而不是 getCached：协议与公告页必须能区分「不存在」与
 * 「后端暂不可用」，否则一次抖动就会让页面以 404 的形式从索引里消失。
 */
export function getContentPage(slug: string) {
  return getCachedStrict<ContentPageDetail>(`/user/pages/${encodeURIComponent(slug)}`, {
    revalidate: 60,
    tags: ["catalog", `page:${slug}`],
  });
}

/** 公告列表。sitemap 与公告索引页共用。 */
export function getContentPages(kind = "announcement") {
  const query = kind ? `?kind=${encodeURIComponent(kind)}&page_size=100` : "?page_size=100";
  return getCachedStrict<Page<ContentPageSummary>>(`/user/pages${query}`, {
    revalidate: 60,
    tags: ["catalog", "pages"],
  });
}
