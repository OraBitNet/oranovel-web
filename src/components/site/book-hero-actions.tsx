"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, BookmarkCheck, Coins } from "lucide-react";

import { Button } from "@/components/uiora/button/button";
import { Dialog, DialogContent } from "@/components/uiora/dialog/dialog";
import { NumberField } from "@/components/uiora/number-field/number-field";
import { Switch } from "@/components/uiora/switch/switch";
import { siteAccountApi, siteNovelApi, type ChapterNav } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import styles from "./book-actions.module.css";

/** 打赏的快捷档位；自定义金额走输入框。 */
const TIP_PRESETS = [100, 500, 1000, 2000];
/** 与后端 TipBook 的上限保持一致，避免填了才被拒。 */
const TIP_MAX = 100_000;

/**
 * 作品详情页的主操作区：开始/继续阅读、加入书架、打赏作者。
 *
 * 与 `BookActions` 的分工：这里是作品维度的动作（进哪一章、收藏、打赏），
 * 阅读器里的 `BookActions` 负责章节维度的付费与解锁。两者都依赖登录态，
 * 但未登录时的落点不同 —— 详情页除了打赏与收藏，阅读本身是允许的。
 *
 * 打赏金额只做「不超过余额」的前端提示，真正的计价与扣款全在账本里，
 * 前端不参与任何金额计算。
 */
export function BookHeroActions({
  bookId,
  bookmarked,
  autoSubscribe,
  loggedIn,
  firstChapterId,
  lastChapter,
}: {
  bookId: number;
  bookmarked: boolean;
  autoSubscribe: boolean;
  loggedIn: boolean;
  /** 第一章 id：没有阅读进度时的落点。 */
  firstChapterId?: number;
  /** 上次读到的一章：有值时按钮变成「继续阅读」。 */
  lastChapter: ChapterNav | null;
}) {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  // 书架与自动订阅先在本地翻转：详情页是 Server Component，不刷新不会重新
  // 取数，按钮文案必须自己变。
  const [onShelf, setOnShelf] = useState(bookmarked);
  const [subscribed, setSubscribed] = useState(autoSubscribe);

  const [tipOpen, setTipOpen] = useState(false);
  const [amount, setAmount] = useState(TIP_PRESETS[0]);

  const signHref = `/sign?next=${encodeURIComponent(`/books/${bookId}`)}`;
  const readHref = lastChapter
    ? `/books/${bookId}/chapters/${lastChapter.id}`
    : firstChapterId
      ? `/books/${bookId}/chapters/${firstChapterId}`
      : null;

  const shelf = useMutation({
    mutationFn: (next: boolean) => siteNovelApi.setShelf(bookId, next),
    onSuccess: (res, next) => {
      setOnShelf(next);
      toast.success(res.message || (next ? "已加入书架" : "已移出书架"));
      void queryClient.invalidateQueries({ queryKey: ["bookshelf"] });
    },
    onError: (err) => toast.apiError(err),
  });

  const subscribe = useMutation({
    mutationFn: (next: boolean) => siteNovelApi.setAutoSubscribe(bookId, next),
    onSuccess: (res, next) => {
      setSubscribed(next);
      toast.success(res.message || (next ? "已开启自动订阅" : "已关闭自动订阅"));
    },
    onError: (err) => toast.apiError(err),
  });

  // 余额只在弹窗打开时取：详情页首屏不需要钱包请求。
  const wallet = useQuery({
    queryKey: ["wallet"],
    queryFn: () => siteAccountApi.wallet(),
    enabled: loggedIn && tipOpen,
    staleTime: 30_000,
    retry: false,
  });

  const tip = useMutation({
    mutationFn: (coins: number) => siteNovelApi.tip(bookId, coins),
    onSuccess: (res) => {
      toast.success(res.message || `已打赏 ${res.data.tipped_coins} 书币`);
      setTipOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["wallet"] });
    },
    onError: (err) => toast.apiError(err),
  });

  // 余额未知时不禁用（让后端判定）；已知且不足时提前拦住。
  const balance = wallet.data?.coins_paid;
  const insufficient = balance !== undefined && amount > balance;
  const canTip = amount > 0 && amount <= TIP_MAX && !insufficient;

  return (
    <div className={styles.stack}>
      <div className={styles.row}>
        {readHref ? (
          <Link href={readHref}>
            <Button>{lastChapter ? "继续阅读" : "开始阅读"}</Button>
          </Link>
        ) : (
          <Button disabled>暂无章节</Button>
        )}

        {loggedIn ? (
          <Button
            variant="secondary"
            loading={shelf.isPending}
            aria-pressed={onShelf}
            onClick={() => shelf.mutate(!onShelf)}
          >
            <span className={styles.withIcon}>
              {onShelf ? (
                <BookmarkCheck size={16} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Bookmark size={16} strokeWidth={1.75} aria-hidden="true" />
              )}
              {onShelf ? "已在书架" : "加入书架"}
            </span>
          </Button>
        ) : (
          <Link href={signHref}>
            <Button variant="secondary">
              <span className={styles.withIcon}>
                <Bookmark size={16} strokeWidth={1.75} aria-hidden="true" />
                加入书架
              </span>
            </Button>
          </Link>
        )}

        {loggedIn ? (
          <Button variant="secondary" onClick={() => setTipOpen(true)}>
            <span className={styles.withIcon}>
              <Coins size={16} strokeWidth={1.75} aria-hidden="true" />
              打赏作者
            </span>
          </Button>
        ) : (
          <Link href={signHref}>
            <Button variant="secondary">
              <span className={styles.withIcon}>
                <Coins size={16} strokeWidth={1.75} aria-hidden="true" />
                打赏作者
              </span>
            </Button>
          </Link>
        )}
      </div>

      {loggedIn ? (
        <div className={styles.subscribeRow}>
          <span className={styles.subscribeHint}>开启后，新章节发布时自动用书币为你解锁。</span>
          <Switch
            label="自动解锁下一章"
            checked={subscribed}
            onCheckedChange={(next) => subscribe.mutate(next)}
          />
        </div>
      ) : null}

      <Dialog open={tipOpen} onOpenChange={setTipOpen}>
        <DialogContent title="打赏作者" description="书币直接计入作者收入。">
          <div className={styles.tipBody}>
            <div className={styles.tipPresets}>
              {TIP_PRESETS.map((coins) => (
                <Button
                  key={coins}
                  size="sm"
                  variant={amount === coins ? "secondary" : "ghost"}
                  onClick={() => setAmount(coins)}
                >
                  {coins} 币
                </Button>
              ))}
            </div>

            <NumberField
              label="打赏金额"
              value={amount}
              min={1}
              max={TIP_MAX}
              step={100}
              suffix=" 书币"
              description={
                balance === undefined
                  ? "输入任意金额，确认后从书币余额扣除。"
                  : `可用 ${balance} 书币，输入任意金额。`
              }
              onValueChange={(next) => setAmount(Number.isFinite(next) ? next : 0)}
            />

            <div className={styles.tipActions}>
              <Button
                loading={tip.isPending}
                disabled={!canTip}
                onClick={() => tip.mutate(amount)}
              >
                {insufficient ? "余额不足" : `打赏 ${amount} 书币`}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
