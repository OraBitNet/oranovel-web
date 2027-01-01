"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/uiora/button/button";
import { Input } from "@/components/uiora/input/input";
import { Textarea } from "@/components/uiora/textarea/textarea";
import { siteReviewApi } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import styles from "./reviews.module.css";

/**
 * 写书评。
 *
 * 评分门槛由后端判定（满 10 章或累计 1800 秒），前端只做形式校验：
 * 拉取一次「我能不能写」，不能写时把还差多少显示出来，而不是让读者
 * 写完一整篇才被拒绝。
 */
export function ReviewComposer({ bookId, loggedIn }: { bookId: number; loggedIn: boolean }) {
  const router = useRouter();
  const toast = useAppToast();
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [eligible, setEligible] = useState<boolean | null>(null);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);

  if (!loggedIn) {
    return (
      <p className={styles.muted}>
        <a href={`/sign?next=${encodeURIComponent(`/books/${bookId}/reviews`)}`}>登录</a>
        后可以写书评。
      </p>
    );
  }

  const check = async () => {
    if (eligible !== null) return;
    try {
      const res = await siteReviewApi.myReview(bookId);
      setEligible(res.eligible);
      setReason(res.reason);
    } catch {
      setEligible(false);
    }
  };

  const submit = async () => {
    setPending(true);
    try {
      const res = await siteReviewApi.createReview(bookId, {
        rating,
        title: title.trim(),
        content: content.trim(),
      });
      toast.success(
        res.message ||
          (res.data.status === "pending" ? "已提交，审核通过后公开" : "书评已发表"),
      );
      setTitle("");
      setContent("");
      router.refresh();
    } catch (err) {
      toast.apiError(err, "发表失败，请稍后重试");
    } finally {
      setPending(false);
    }
  };

  return (
    <section className={styles.form} onFocus={check} aria-label="写书评">
      <h2 className={styles.formTitle}>写书评</h2>
      {eligible === false ? (
        <p className={styles.muted}>{reason || "读完更多章节后可以打分。"}</p>
      ) : null}

      <fieldset className={styles.starsField}>
        <legend className={styles.legend}>评分</legend>
        <div className={styles.starRow} role="radiogroup" aria-label="评分">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} 分`}
              className={styles.star}
              data-active={rating >= n ? "" : undefined}
              onClick={() => setRating(n)}
            >
              ★
            </button>
          ))}
        </div>
      </fieldset>

      <Input
        label="标题"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="一句话概括你的评价"
      />
      <Textarea
        label="正文"
        rows={4}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="说说这本书的看点与不足。"
      />
      <div className={styles.actions}>
        <Button
          loading={pending}
          disabled={eligible === false || !content.trim()}
          onClick={submit}
        >
          发表书评
        </Button>
      </div>
    </section>
  );
}
