"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bookmark, BookmarkCheck, Lock } from "lucide-react";

import { Button } from "@/components/uiora/button/button";
import { Switch } from "@/components/uiora/switch/switch";
import { siteAccountApi, siteNovelApi } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import styles from "./book-actions.module.css";

/**
 * 作品详情页的操作区：加入书架、自动订阅、解锁本章 / 整本。
 *
 * 这里是唯一需要登录态判断的客户端组件：其余内容都由 Server Component
 * 渲染。未登录时操作按钮替换成「登录后继续」，避免点了才弹 401。
 *
 * 解锁金额来自服务端判定（decision.final_coins / quote），前端不做任何
 * 计价——否则折扣与限免规则会在两处漂移。
 */
export interface BookActionsProps {
  bookId: number;
  bookmarked: boolean;
  autoSubscribe: boolean;
  loggedIn: boolean;
  /** 当前章节 id：从阅读器传入时提供「解锁本章」；详情页不传。 */
  chapterId?: number;
  /** 下一章的 id（阅读器翻页用），0 表示没有。 */
  nextChapterId?: number;
  /** 本章是否需要付费，以及应付多少（书币）。 */
  requirePay?: boolean;
  finalCoins?: number;
  originalCoins?: number;
  /** 整本买断价，0 表示不支持。 */
  buyoutCoins?: number;
  /** 剩余章节全订的预报价（阅读器页传入）。 */
  quote?: { scope: string; chapter_ids: number[]; final_coins: number; original_coins: number } | null;
  /** 解锁成功后跳到的地址：通常是本章（重新拉全文）。 */
  returnTo?: string;
}

export function BookActions(props: BookActionsProps) {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  // 登录态由服务端渲染时判定（layout 读会话 Cookie），这里直接采信：
  // 再向 me() 求证一次只会在匿名访客身上制造一串 401，且没有额外的准确性。
  const { loggedIn } = props;

  const returnTo = props.returnTo ?? `/books/${props.bookId}`;

  const shelf = useMutation({
    mutationFn: (next: boolean) => siteNovelApi.setShelf(props.bookId, next),
    onSuccess: (res, next) => {
      toast.success(res.message || (next ? "已加入书架" : "已移出书架"));
      void queryClient.invalidateQueries({ queryKey: ["novel", props.bookId] });
      void queryClient.invalidateQueries({ queryKey: ["bookshelf"] });
    },
    onError: (err) => toast.apiError(err),
    onSettled: () => setBusy(null),
  });

  const subscribe = useMutation({
    mutationFn: (next: boolean) => siteNovelApi.setAutoSubscribe(props.bookId, next),
    onSuccess: (res, next) =>
      toast.success(res.message || (next ? "已开启自动订阅" : "已关闭自动订阅")),
    onError: (err) => toast.apiError(err),
    onSettled: () => setBusy(null),
  });

  const unlock = useMutation({    mutationFn: (kind: "chapter" | "batch" | "full") => {
      if (kind === "chapter" && props.chapterId) {
        return siteNovelApi.unlockChapter(props.bookId, props.chapterId);
      }
      if (kind === "batch") {
        return siteNovelApi.unlockBatch(props.bookId, "rest", 0);
      }
      return siteNovelApi.unlockFull(props.bookId);
    },
    onSuccess: (res) => {
      toast.success(res.message || "已解锁，正在载入正文");
      void queryClient.invalidateQueries({ queryKey: ["novel", props.bookId] });
      void queryClient.invalidateQueries({ queryKey: ["wallet"] });
      // 章节正文是 force-dynamic 的服务端渲染：refresh 会重新带 Cookie
      // 请求一次服务端，拿到解锁后的全文。
      router.push(returnTo);
      router.refresh();
    },
    onError: (err) => toast.apiError(err),
    onSettled: () => setBusy(null),
  });

  if (!loggedIn) {
    return (
      <div className={styles.row}>
        <Link href={`/sign?next=${encodeURIComponent(returnTo)}`}>
          <Button>登录后阅读</Button>
        </Link>
        <Link href="/signup" className={styles.link}>
          还没有账号？注册
        </Link>
      </div>
    );
  }

  return (
    <div className={styles.stack}>
      <div className={styles.row}>
        <Button
          variant={props.bookmarked ? "secondary" : "primary"}
          loading={busy === "shelf"}
          onClick={() => {
            setBusy("shelf");
            shelf.mutate(!props.bookmarked);
          }}
        >
          {props.bookmarked ? (
            <span className={styles.withIcon}>
              <BookmarkCheck size={16} strokeWidth={1.75} aria-hidden="true" />
              已在书架
            </span>
          ) : (
            <span className={styles.withIcon}>
              <Bookmark size={16} strokeWidth={1.75} aria-hidden="true" />
              加入书架
            </span>
          )}
        </Button>

        {props.nextChapterId && !props.requirePay ? (
          <Link href={`/books/${props.bookId}/chapters/${props.nextChapterId}`}>
            <Button variant="secondary">下一章</Button>
          </Link>
        ) : null}
      </div>

      {props.requirePay ? (
        <div className={styles.unlock}>
          <p className={styles.unlockTitle}>
            <Lock size={14} strokeWidth={1.75} aria-hidden="true" />
            本章需 {props.finalCoins ?? 0} 书币
            {props.originalCoins && props.originalCoins > (props.finalCoins ?? 0) ? (
              <span className={styles.strike}>{props.originalCoins}</span>
            ) : null}
          </p>
          <div className={styles.row}>
            <Button
              loading={busy === "chapter"}
              onClick={() => {
                setBusy("chapter");
                unlock.mutate("chapter");
              }}
            >
              解锁本章
            </Button>
            {props.quote && props.quote.final_coins > 0 ? (
              <Button
                variant="secondary"
                loading={busy === "batch"}
                onClick={() => {
                  setBusy("batch");
                  unlock.mutate("batch");
                }}
              >
                解锁剩余 {props.quote.chapter_ids.length} 章 · {props.quote.final_coins} 币
              </Button>
            ) : null}
            {props.buyoutCoins && props.buyoutCoins > 0 ? (
              <Button
                variant="secondary"
                loading={busy === "full"}
                onClick={() => {
                  setBusy("full");
                  unlock.mutate("full");
                }}
              >
                整本买断 · {props.buyoutCoins} 币
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className={styles.subscribeRow}>
        <span className={styles.subscribeHint}>开启后，新章节发布时自动用书币为你解锁。</span>
        <Switch
          label="自动解锁下一章"
          checked={props.autoSubscribe}
          onCheckedChange={(next) => {
            setBusy("subscribe");
            subscribe.mutate(next);
          }}
        />
      </div>
    </div>
  );
}

/** 只读余额条：阅读器顶部展示书币余量，避免解锁时才发现余额不足。 */
export function WalletChip({ loggedIn }: { loggedIn: boolean }) {
  // 匿名访客不查余额：钱包接口要求会话，对访客请求只会得到 401。
  const { data } = useQuery({
    queryKey: ["wallet"],
    queryFn: () => siteAccountApi.wallet(),
    staleTime: 30_000,
    retry: false,
    enabled: loggedIn,
  });
  if (!data) return null;
  return (
    <span className={styles.wallet}>
      {data.coins_paid} 书币
      {data.coins_bonus > 0 ? `（含赠币 ${data.coins_bonus}）` : ""}
    </span>
  );
}
