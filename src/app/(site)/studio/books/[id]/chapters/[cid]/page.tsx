import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { ChapterEditor } from "@/components/site/studio/chapter-editor";
import { getStudioBook, getStudioChapter } from "@/lib/api/studio";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; cid: string }> };

export const metadata: Metadata = {
  title: "码字台",
  robots: { index: false, follow: false },
};

/**
 * 章节编辑页。
 *
 * 这里不再渲染面包屑与页面大标题 —— 码字台的吸顶工具条已经承担了「我在哪、
 * 这一章什么状态、存没存住」，再来一层标题只是把正文往下推。
 */
export default async function EditChapterPage({ params }: Params) {
  const { id, cid } = await params;
  const jar = await cookies();
  if (!jar.has("oranovel_session")) {
    redirect(`/sign?next=${encodeURIComponent(`/studio/books/${id}/chapters/${cid}`)}`);
  }

  const [book, ch] = await Promise.all([
    getStudioBook(id, { page: "1", page_size: "1" }),
    getStudioChapter(id, cid),
  ]);
  if (!book || !ch) notFound();
  const chapter = ch.chapter;

  return (
    <ChapterEditor
      bookId={Number(id)}
      bookTitle={book.book.title}
      chapter={{
        id: chapter.id,
        chapterNo: chapter.chapter_no,
        title: chapter.title,
        contentText: chapter.content_text ?? "",
        authorNote: chapter.author_note ?? "",
        accessType: chapter.access_type,
        priceCoins: chapter.price_coins,
        isAccessOverride: chapter.is_access_override,
        status: chapter.status,
        auditStatus: chapter.audit_status,
        auditRejectReason: chapter.audit_reject_reason,
        hasPending: chapter.has_pending,
        scheduledAt: chapter.scheduled_publish_at,
        updatedAt: chapter.updated_at,
      }}
    />
  );
}
