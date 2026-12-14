import "server-only";
import { cookies } from "next/headers";
import { getUser } from "./server";

/**
 * 创作台的聚合读取。
 *
 * 与读者侧不同，这里的所有响应都因作者身份而异（草稿、待审章节、
 * 稿费），必须透传会话 Cookie 且 no-store。
 */
export interface StudioBookCard {
  id: number;
  title: string;
  cover_url: string;
  status: string;
  paywall_mode: string;
  total_words: number;
  total_chapters: number;
  latest_chapter_no: number;
  total_views: number;
  bookmark_count: number;
  royalty_minor: number;
  avg_subscribe_minor: number;
  /* 「继续写」的定位信息：最近改动的一章（含草稿）与草稿数。 */
  latest_chapter_id: number;
  latest_chapter_title: string;
  draft_count: number;
  updated_at: string;
}

export interface StudioStats {
  book_id: number;
  total_words: number;
  total_chapters: number;
  monthly_royalty_minor: number;
  avg_subscription_minor: number;
  withdrawable_minor: number;
  subsidy_minor: number;
  subscribers: number;
}

export interface StudioChapterRow {
  id: number;
  chapter_no: number;
  title: string;
  word_count: number;
  status: string;
  audit_status: string;
  access_type: string;
  price_coins: number;
  is_access_override: boolean;
  has_pending: boolean;
  published_at: string | null;
  scheduled_publish_at: string | null;
  /* 码字台详情才有：驳回原因与最后改动时间。列表接口不返回这两项。 */
  audit_reject_reason?: string;
  updated_at?: string;
  created_at?: string;
}

export interface StudioBookDetail {
  book: {
    id: number;
    title: string;
    synopsis: string;
    cover_url: string;
    category_id: number;
    channel: string;
    status: string;
    is_vip_contract: boolean;
    paywall_mode: string;
    free_chapter_count: number;
    price_per_thousand: number;
    vip_discount_bp: number;
    buyout_price_coins: number;
    batch_discount: string;
    visibility: string;
    delete_requested_at: string | null;
    delete_reason: string;
    total_words: number;
    total_chapters: number;
  };
  stats: StudioStats | null;
  chapters: { items: StudioChapterRow[]; total: number; page: number; page_size: number };
  tag_ids?: number[];
  /** 最近改动的一章（含草稿）：新建页据此提示「上次写到哪」。没有章节时不返回。 */
  recent_chapter?: StudioRecentChapter | null;
}

/** 最近改动的一章，码字台拿它提示作者还有草稿没写完。 */
export interface StudioRecentChapter {
  id: number;
  chapter_no: number;
  title: string;
  status: string;
  word_count: number;
  updated_at: string;
}

async function studioGet<T>(path: string): Promise<T | null> {
  const jar = await cookies();
  if (!jar.has("oranovel_session")) return null;
  return getUser<T>(path);
}

/** 创作台首页：作者的全部作品。 */
export async function getStudioHome() {
  return studioGet<{ books: StudioBookCard[] }>("/user/studio");
}

/** 单本作品：元数据、统计与章节分页。 */
export async function getStudioBook(id: string, params: Record<string, string> = {}) {
  const qs = new URLSearchParams(params);
  const suffix = qs.toString() ? `?${qs}` : "";
  return studioGet<StudioBookDetail>(`/user/studio/books/${encodeURIComponent(id)}${suffix}`);
}

/** 码字台：单个章节（含待审副本状态，不含副本正文）。 */
export async function getStudioChapter(bookId: string, chapterId: string) {
  return studioGet<{ chapter: StudioChapterRow & { content_text: string; author_note: string } }>(
    `/user/studio/books/${encodeURIComponent(bookId)}/chapters/${encodeURIComponent(chapterId)}`,
  );
}

/** 创作台需要的分类与标签（公开数据，可按小时缓存）。 */
export async function getStudioTaxonomy() {
  const [cats, tags] = await Promise.all([
    getUser<{ items: { id: number; name: string; path: string; parent_id: number }[] }>(
      "/user/categories",
    ).catch(() => null),
    getUser<{ items: { id: number; name: string; tag_group: string }[] }>("/user/tags").catch(
      () => null,
    ),
  ]);
  return { categories: cats?.items ?? [], tags: tags?.items ?? [] };
}
