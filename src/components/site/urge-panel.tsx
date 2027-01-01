"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/uiora/button/button";
import { Dialog, DialogContent } from "@/components/uiora/dialog/dialog";
import { NumberField } from "@/components/uiora/number-field/number-field";
import { Progress } from "@/components/uiora/progress/progress";
import {
  siteAccountApi,
  siteNovelApi,
  type UrgeItem,
  type UrgeLimits,
} from "@/lib/api/site";
import { coinsText } from "@/lib/site";
import { useAppToast } from "@/lib/toast/app-toast";
import styles from "./urge-panel.module.css";

/** 快捷档位；自定义金额走输入框。 */
const COIN_PRESETS = [100, 500, 1000, 2000];
/** 发起表单的初始值：落在后端区间的中段，读者少调几下。 */
const DEFAULT_TARGET_WORDS = 20_000;
const DEFAULT_DAYS = 7;
const DEFAULT_COINS = 100;

/** NumberField 的越界提示：默认是英文，这里统一成正向的中文文案。 */
const limitHint = (edge: "min" | "max", limit: number) =>
  `${edge === "max" ? "最多" : "至少"} ${limit.toLocaleString("zh-CN")}`;

/**
 * 催更悬赏。
 *
 * 一个作品同时可以有若干条进行中的悬赏。每条显示「还差多少字、奖池多少、
 * 几个人出钱、截止到哪天」，读者可以选择追加投入，或自己发起一条新的。
 *
 * 钱一旦投入就进托管，达标给作者、未达标原路退回（由后台定时任务结算），
 * 因此这里对金额与截止时间都写得很直白，不做任何诱导性文案。
 *
 * 发起与追加都走弹窗：这两件事都需要「目标 + 金额 + 余额」一起看，摊在列表里
 * 会把悬赏本身的进度挤散。输入边界来自接口下发的 limits，前端不另写一份。
 */
export function UrgePanel({ bookId }: { bookId: number }) {
  const query = useQuery({
    queryKey: ["urges", bookId],
    queryFn: () => siteNovelApi.urges(bookId),
    staleTime: 30_000,
  });

  const [createOpen, setCreateOpen] = useState(false);
  /** 每次打开换一个 key，让弹窗里的表单回到初始值。 */
  const [createSession, setCreateSession] = useState(0);
  const [contributeOpen, setContributeOpen] = useState(false);
  const [contributeTarget, setContributeTarget] = useState<UrgeItem | null>(null);

  const payload = query.data;
  const items = payload?.items ?? [];
  // 作者看得到进度，但不能给自己投；后端会拒，前端就别把按钮摆出来。
  const canParticipate = (payload?.signed_in ?? false) && !(payload?.is_author ?? false);

  const openCreate = () => {
    setCreateSession((session) => session + 1);
    setCreateOpen(true);
  };

  const openContribute = (item: UrgeItem) => {
    setContributeTarget(item);
    setContributeOpen(true);
  };

  // 弹窗里的奖池用列表里的最新值：投入成功后列表会刷新，旧快照会显示过期金额。
  const contributeStake = contributeTarget
    ? (items.find((item) => item.id === contributeTarget.id) ?? contributeTarget)
    : null;

  return (
    <section className={styles.wrap} aria-label="催更悬赏">
      <div className={styles.head}>
        <h2 className={styles.title}>催更悬赏</h2>
        {canParticipate ? (
          <Button variant="secondary" size="sm" onClick={openCreate}>
            发起悬赏
          </Button>
        ) : null}
      </div>

      {query.isPending ? (
        <p className={styles.muted}>正在读取悬赏…</p>
      ) : items.length === 0 ? (
        <p className={styles.muted}>
          {payload?.is_author
            ? "还没有读者发起催更悬赏。"
            : canParticipate
              ? "还没有人在催更。发起一条悬赏，达成后奖金归作者。"
              : "还没有人在催更。"}
        </p>
      ) : (
        <ul className={styles.list}>
          {items.map((item) => {
            const goal = Math.max(1, item.target_words - item.baseline_words);
            const done = Math.min(goal, Math.max(0, item.progress_words));
            const percent = Math.round((done / goal) * 100);
            return (
              <li key={item.id} className={styles.item}>
                <div className={styles.row}>
                  <span className={styles.goal}>
                    还差 {Math.max(0, goal - done).toLocaleString("zh-CN")} 字
                  </span>
                  <span className={styles.muted}>
                    奖池 {coinsText(item.pool_coins)} · {item.backers_count} 人参与
                  </span>
                </div>
                <Progress value={percent} label={`进度 ${percent}%`} />
                <div className={styles.row}>
                  <span className={styles.muted}>截止 {deadlineText(item.deadline_at)}</span>
                  {canParticipate ? (
                    <Button variant="ghost" size="sm" onClick={() => openContribute(item)}>
                      追加投入
                    </Button>
                  ) : null}
                </div>
                {item.my_coins > 0 ? (
                  <p className={styles.mine}>我已投入 {coinsText(item.my_coins)}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {payload?.limits ? (
        <CreateStakeDialog
          key={createSession}
          open={createOpen}
          bookId={bookId}
          limits={payload.limits}
          onOpenChange={setCreateOpen}
          onDone={() => setCreateOpen(false)}
        />
      ) : null}

      {payload?.limits && contributeStake ? (
        <ContributeDialog
          key={contributeStake.id}
          open={contributeOpen}
          bookId={bookId}
          stake={contributeStake}
          limits={payload.limits}
          onOpenChange={setContributeOpen}
        />
      ) : null}
    </section>
  );
}

/** 发起新悬赏：目标字数 + 期限 + 首笔投入，一次在弹窗里看完。 */
function CreateStakeDialog({
  open,
  bookId,
  limits,
  onOpenChange,
  onDone,
}: {
  open: boolean;
  bookId: number;
  limits: UrgeLimits;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [targetWords, setTargetWords] = useState(DEFAULT_TARGET_WORDS);
  const [days, setDays] = useState(DEFAULT_DAYS);
  const [coins, setCoins] = useState(DEFAULT_COINS);

  // 余额只在弹窗打开时取：作品页首屏不需要钱包请求。
  const wallet = useQuery({
    queryKey: ["wallet"],
    queryFn: () => siteAccountApi.wallet(),
    enabled: open,
    staleTime: 30_000,
    retry: false,
  });
  const balance = wallet.data?.coins_paid;
  const insufficient = balance !== undefined && coins > balance;

  const mutation = useMutation({
    mutationFn: () =>
      siteNovelApi.createUrge(bookId, { target_words: targetWords, days, coins }),
    onSuccess: (res) => {
      toast.success(res.message || "悬赏已发起");
      void queryClient.invalidateQueries({ queryKey: ["urges", bookId] });
      void queryClient.invalidateQueries({ queryKey: ["wallet"] });
      onDone();
    },
    onError: (err) => toast.apiError(err),
  });

  const valid =
    targetWords >= limits.min_target_words &&
    targetWords <= limits.max_target_words &&
    days >= limits.min_days &&
    days <= limits.max_days &&
    coins > 0 &&
    coins <= limits.max_coins;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && mutation.isPending) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        title="发起催更悬赏"
        description="达标后奖池归作者；到期未达标，书币原路退回。"
      >
        <div className={styles.form}>
          <NumberField
            label="目标字数"
            value={targetWords}
            min={limits.min_target_words}
            max={limits.max_target_words}
            step={1000}
            largeStep={10000}
            suffix=" 字"
            description={`从当前字数起算，需要作者新增的字数（${limits.min_target_words.toLocaleString("zh-CN")} 至 ${limits.max_target_words.toLocaleString("zh-CN")}）。`}
            limitHint={limitHint}
            onValueChange={setTargetWords}
          />
          <NumberField
            label="期限"
            value={days}
            min={limits.min_days}
            max={limits.max_days}
            suffix=" 天"
            description={`到期自动结算，最长 ${limits.max_days} 天。`}
            limitHint={limitHint}
            onValueChange={setDays}
          />
          <CoinInput
            label="首笔投入"
            value={coins}
            max={limits.max_coins}
            balance={balance}
            onChange={setCoins}
          />
          <div className={styles.summary}>
            <span className={styles.muted}>
              {targetWords.toLocaleString("zh-CN")} 字 · {days} 天
            </span>
            <span className={styles.amount}>{coinsText(coins)}</span>
          </div>
          <div className={styles.actions}>
            <Button
              loading={mutation.isPending}
              disabled={!valid || insufficient}
              onClick={() => mutation.mutate()}
            >
              {insufficient ? "余额不足" : `投入 ${coins} 书币并发起`}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** 追加投入：只调金额，其他条件沿用已存在的悬赏。 */
function ContributeDialog({
  open,
  bookId,
  stake,
  limits,
  onOpenChange,
}: {
  open: boolean;
  bookId: number;
  stake: UrgeItem;
  limits: UrgeLimits;
  onOpenChange: (open: boolean) => void;
}) {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [coins, setCoins] = useState(DEFAULT_COINS);

  const wallet = useQuery({
    queryKey: ["wallet"],
    queryFn: () => siteAccountApi.wallet(),
    enabled: open,
    staleTime: 30_000,
    retry: false,
  });
  const balance = wallet.data?.coins_paid;
  const insufficient = balance !== undefined && coins > balance;

  const mutation = useMutation({
    mutationFn: () => siteNovelApi.contributeUrge(bookId, stake.id, coins),
    onSuccess: (res) => {
      toast.success(res.message || "已追加投入");
      void queryClient.invalidateQueries({ queryKey: ["urges", bookId] });
      void queryClient.invalidateQueries({ queryKey: ["wallet"] });
      onOpenChange(false);
    },
    onError: (err) => toast.apiError(err),
  });

  const goal = Math.max(1, stake.target_words - stake.baseline_words);
  const done = Math.min(goal, Math.max(0, stake.progress_words));
  const valid = coins > 0 && coins <= limits.max_coins;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && mutation.isPending) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        title="追加投入"
        description={`还差 ${Math.max(0, goal - done).toLocaleString("zh-CN")} 字达成目标，投入与其他读者一起托管。`}
      >
        <div className={styles.form}>
          <div className={styles.row}>
            <span className={styles.muted}>当前奖池</span>
            <span className={styles.amount}>{coinsText(stake.pool_coins)}</span>
          </div>
          <CoinInput
            label="投入书币"
            value={coins}
            max={limits.max_coins}
            balance={balance}
            onChange={setCoins}
          />
          <div className={styles.actions}>
            <Button
              loading={mutation.isPending}
              disabled={!valid || insufficient}
              onClick={() => mutation.mutate()}
            >
              {insufficient ? "余额不足" : `投入 ${coins} 书币`}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** 金额输入：快捷档位 + 可自定义的受限额。 */
function CoinInput({
  label,
  value,
  max,
  balance,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  balance: number | undefined;
  onChange: (value: number) => void;
}) {
  return (
    <div className={styles.coinField}>
      <div className={styles.presets} role="group" aria-label="快捷金额">
        {COIN_PRESETS.filter((preset) => preset <= max).map((preset) => (
          <Button
            key={preset}
            size="sm"
            variant={value === preset ? "secondary" : "ghost"}
            aria-pressed={value === preset}
            onClick={() => onChange(preset)}
          >
            {preset} 币
          </Button>
        ))}
      </div>
      <NumberField
        label={label}
        value={value}
        min={1}
        max={max}
        step={100}
        suffix=" 书币"
        description={
          balance === undefined
            ? "确认后从书币余额扣除，进入托管池。"
            : `可用 ${balance} 书币，本次投入进入托管池。`
        }
        limitHint={limitHint}
        onValueChange={onChange}
      />
    </div>
  );
}

/** 截止时间：30 天内说「还剩几天」，更远说日期。 */
function deadlineText(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "未知";
  const left = Math.ceil((at.getTime() - Date.now()) / 86_400_000);
  if (left <= 0) return "已到期";
  if (left <= 30) return `${left} 天后`;
  return `${at.getMonth() + 1} 月 ${at.getDate()} 日`;
}
