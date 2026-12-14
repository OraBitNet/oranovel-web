import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { ChapterEditor } from "@/components/site/studio/chapter-editor";
import { getStudioBook } from "@/lib/api/studio";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export const metadata: Metadata = {
  title: "写新章节",
  robots: { index: false, follow: false },
};

/**
 * 新章节。
 *
 * 与编辑页共用同一个码字台：地址是 /new 时它没有章节 id，正文超过 30 字会
 * 自动建章并静默改掉地址栏（不导航），所以作者不会因为「还没保存过」丢掉
 * 一两千字。草稿只有作者自己能看到，发布后才进目录。
 */
export default async function NewChapterPage({ params }: Params) {
  const { id } = await params;
  const jar = await cookies();
  if (!jar.has("oranovel_session")) {
    redirect(`/sign?next=${encodeURIComponent(`/studio/books/${id}/chapters/new`)}`);
  }
  const data = await getStudioBook(id, { page: "1", page_size: "1" });
  if (!data) notFound();

  return (
    <ChapterEditor
      bookId={Number(id)}
      bookTitle={data.book.title}
      recent={data.recent_chapter ?? null}
      chapter={{
        title: "",
        contentText: "",
        authorNote: "",
        accessType: "free",
        priceCoins: 0,
        isAccessOverride: false,
      }}
    />
  );
}
