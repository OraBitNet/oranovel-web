"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MessageSquare } from "lucide-react";

import { Button } from "@/components/uiora/button/button";
import { Drawer, DrawerContent } from "@/components/uiora/drawer/drawer";
import { Textarea } from "@/components/uiora/textarea/textarea";
import { siteReviewApi, type ParaComment } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import styles from "./reader.module.css";

/**
 * 段评抽屉。
 *
 * 整页只有一个实例：哪一段被点开、被选中、被右键，都由外面的哈希决定。
 * 之所以不做「每段自带一个浮层」，是因为浮层会把正文行高撑开、在窄屏上
 * 溢出视口，而抽屉在两种屏幕上都稳定。
 *
 * 评论只在打开时拉取 —— 读者读到第 300 段时不该为 300 个请求付费。
 * 返回「审核中」时后端给 visibility=shadow_hidden：这条只有本人可见，
 * 必须明确提示，否则读者会以为发丢了。
 */
export function ParaCommentDrawer({
  bookId,
  chapterId,
  paraHash,
  snippet,
  loggedIn,
  side,
  onClose,
}: {
  bookId: number;
  chapterId: number;
  /** 空字符串表示抽屉关闭。 */
  paraHash: string;
  snippet: string;
  loggedIn: boolean;
  side: "left" | "right" | "top" | "bottom";
  onClose: () => void;
}) {
  const toast = useAppToast();
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ParaComment | null>(null);

  const open = paraHash !== "";

  const list = useQuery({
    queryKey: ["para-comments", chapterId, paraHash],
    queryFn: () => siteReviewApi.listComments(bookId, chapterId, paraHash),
    enabled: open,
    staleTime: 30_000,
  });

  const create = useMutation({
    mutationFn: () =>
      siteReviewApi.createComment(bookId, chapterId, {
        para_hash: paraHash,
        content: draft,
        parent_id: replyTo?.id ?? 0,
      }),
    onSuccess: (res) => {
      setDraft("");
      setReplyTo(null);
      const hidden = res.data.visibility === "shadow_hidden";
      const message = res.message || (hidden ? "已提交，审核通过后公开" : "已发表");
      if (hidden) toast.info(message);
      else toast.success(message);
      void list.refetch();
      // 段尾气泡的计数是服务端渲染的（novel_paragraph_stats），
      // 不刷新这一屏的话，刚发完的评论在本章里看不到任何痕迹。
      // 影子评论不计入公开计数，刷新后仍为 0，与提示一致。
      router.refresh();
    },
    onError: (err) => toast.apiError(err),
  });

  const like = useMutation({
    mutationFn: (commentId: number) => siteReviewApi.likeComment(bookId, chapterId, commentId),
    onSuccess: () => void list.refetch(),
    onError: (err) => toast.apiError(err),
  });

  const items = list.data?.items ?? [];

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          // 关掉时清空草稿与回复目标：下一次打开是另一段，不该带着上一段的内容。
          setDraft("");
          setReplyTo(null);
          onClose();
        }
      }}
    >
      <DrawerContent
        title="段评"
        description={items.length > 0 ? `${items.length} 条讨论` : "选中文字或点段尾气泡都能评论"}
        side={side}
        className={side === "bottom" ? styles.sheetTall : undefined}
      >
        <div className={styles.drawerFill}>
          {snippet ? <blockquote className={styles.quote}>{snippet}</blockquote> : null}

          <div className={styles.commentBody}>
            {list.isLoading ? (
              <p className={styles.muted}>正在载入…</p>
            ) : items.length === 0 ? (
              <p className={styles.muted}>这一段还没有人评论，来说第一句。</p>
            ) : (
              <ul className={styles.commentList}>
                {items.map((comment) => (
                  <li
                    key={comment.id}
                    className={styles.commentItem}
                    data-reply={comment.parent_id ? "" : undefined}
                  >
                    <div className={styles.commentHead}>
                      <span className={styles.commentAuthor}>{comment.author_name}</span>
                      {comment.is_author_liked ? <span>作者赞过</span> : null}
                      {comment.mine ? <span>我</span> : null}
                    </div>
                    <p className={styles.commentText}>{comment.content}</p>
                    <div className={styles.commentActions}>
                      <button
                        type="button"
                        className={styles.commentAction}
                        aria-pressed={comment.liked}
                        onClick={() => like.mutate(comment.id)}
                      >
                        {comment.liked ? "已赞" : "赞"}
                        {comment.like_count > 0 ? ` ${comment.like_count}` : ""}
                      </button>
                      {loggedIn && !comment.parent_id ? (
                        <button
                          type="button"
                          className={styles.commentAction}
                          onClick={() => setReplyTo(comment)}
                        >
                          回复
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {loggedIn ? (
            <div className={styles.composer}>
              {replyTo ? (
                <p className={styles.replying}>
                  回复 {replyTo.author_name}
                  <button
                    type="button"
                    className={styles.cancelReply}
                    onClick={() => setReplyTo(null)}
                  >
                    取消
                  </button>
                </p>
              ) : null}
              <Textarea
                label="写一条段评"
                rows={3}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="说说这一段…"
              />
              <div className={styles.composerFoot}>
                <span className={styles.muted}>
                  <MessageSquare size={12} strokeWidth={1.75} aria-hidden="true" /> 只在这一段下可见
                </span>
                <Button
                  size="sm"
                  loading={create.isPending}
                  disabled={!draft.trim()}
                  onClick={() => create.mutate()}
                >
                  发表
                </Button>
              </div>
            </div>
          ) : (
            <p className={styles.muted}>登录后可以发表段评。</p>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
