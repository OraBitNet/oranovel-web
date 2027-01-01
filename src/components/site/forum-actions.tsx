"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  Bookmark,
  BookmarkCheck,
  Bell,
  BellOff,
  CheckCircle2,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";

import { Button } from "@/components/uiora/button/button";
import { ApiError } from "@/lib/api/client";
import { siteForumApi } from "@/lib/api/site";
import styles from "./forum-actions.module.css";

/**
 * 主题页的动作：评分、收藏、订阅、采纳回复。
 *
 * 全部是「点一下就该立刻看到变化」的动作，因此就地改状态 + 刷新服务端数据，
 * 不弹 toast。失败的提示压在按钮旁边，而不是屏幕角落。
 */
export function TopicActions({
  topicId,
  score,
  favorited,
  subscribed,
  isAuthor,
}: {
  topicId: number;
  score: number;
  favorited?: boolean;
  subscribed?: boolean;
  isAuthor: boolean;
}) {
  const router = useRouter();
  const [mine, setMine] = useState(0);
  const [fav, setFav] = useState(!!favorited);
  const [sub, setSub] = useState(!!subscribed);
  const [error, setError] = useState("");

  const fail = (err: unknown) =>
    setError(err instanceof ApiError ? err.message : "操作失败，请稍后重试");

  // value 0 表示「收回」：再点一次已选中的按钮即取消，避免只能加不能减。
  const rate = useMutation({
    mutationFn: (value: 1 | -1 | 0) => siteForumApi.score(topicId, value),
    onSuccess: (res) => {
      setError("");
      setMine(res.mine);
      router.refresh();
    },
    onError: fail,
  });

  const favorite = useMutation({
    mutationFn: () => siteForumApi.favorite(topicId),
    onSuccess: (res) => {
      setError("");
      setFav(res.favorited);
      router.refresh();
    },
    onError: fail,
  });

  const subscribe = useMutation({
    mutationFn: () => siteForumApi.subscribe(topicId),
    onSuccess: (res) => {
      setError("");
      setSub(res.subscribed);
      router.refresh();
    },
    onError: fail,
  });

  return (
    <div className={styles.bar}>
      <div className={styles.group} role="group" aria-label="评分">
        <Button
          variant={mine === 1 ? "primary" : "secondary"}
          size="sm"
          aria-pressed={mine === 1}
          loading={rate.isPending}
          onClick={() => rate.mutate(mine === 1 ? 0 : 1)}
        >
          <ThumbsUp size={14} strokeWidth={1.75} aria-hidden="true" />
          有用 {Math.max(0, score)}
        </Button>
        <Button
          variant={mine === -1 ? "primary" : "secondary"}
          size="sm"
          aria-pressed={mine === -1}
          onClick={() => rate.mutate(mine === -1 ? 0 : -1)}
        >
          <ThumbsDown size={14} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </div>

      <Button variant="secondary" size="sm" aria-pressed={fav} loading={favorite.isPending} onClick={() => favorite.mutate()}>
        {fav ? (
          <BookmarkCheck size={14} strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Bookmark size={14} strokeWidth={1.75} aria-hidden="true" />
        )}
        {fav ? "已收藏" : "收藏"}
      </Button>

      <Button variant="secondary" size="sm" aria-pressed={sub} loading={subscribe.isPending} onClick={() => subscribe.mutate()}>
        {sub ? (
          <BellOff size={14} strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Bell size={14} strokeWidth={1.75} aria-hidden="true" />
        )}
        {sub ? "已订阅" : "订阅回复"}
      </Button>

      {isAuthor ? <span className={styles.authorHint}>你是作者，可以采纳一条回复</span> : null}

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** 采纳一条回复（仅作者可见）。 */
export function AdoptButton({ topicId, replyId }: { topicId: number; replyId: number }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: () => siteForumApi.adopt(topicId, replyId),
    onSuccess: () => router.refresh(),
    onError: (err) => setError(err instanceof ApiError ? err.message : "采纳失败"),
  });
  return (
    <>
      <Button variant="ghost" size="sm" loading={mutation.isPending} onClick={() => mutation.mutate()}>
        <CheckCircle2 size={14} strokeWidth={1.75} aria-hidden="true" />
        采纳这条
      </Button>
      {error ? (
        <span className={styles.error} role="alert">
          {error}
        </span>
      ) : null}
    </>
  );
}

/** 回复点赞。 */
export function ReplyLikeButton({
  replyId,
  count,
  liked,
}: {
  replyId: number;
  count: number;
  liked?: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState({ liked: !!liked, count });
  const mutation = useMutation({
    mutationFn: () => siteForumApi.likeReply(replyId),
    onSuccess: (res) => {
      setState({ liked: res.liked, count: res.like_count });
      router.refresh();
    },
  });
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-pressed={state.liked}
      loading={mutation.isPending}
      onClick={() => mutation.mutate()}
    >
      <ThumbsUp size={14} strokeWidth={1.75} aria-hidden="true" />
      {state.count > 0 ? state.count : "有用"}
    </Button>
  );
}
