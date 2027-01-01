"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, type MotionValue, type Transition, type Variants } from "motion/react";

import { motionTokens } from "@/components/uiora/lib/motion-tokens";
import styles from "./auth-card.module.css";

/**
 * 卡片在步骤切换时用弹簧过渡高度；其余时间保持 auto。
 *
 * 关键是「只在 view 变化时」动画：如果一直跟随内容高度，输入框下方展开
 * 一行错误提示也会被弹簧拖慢，看起来像卡顿。台阶式处理让步骤切换顺滑、
 * 表单内联提示即时。
 */
export function useStepHeight(view: string, reduce: boolean) {
  const track = useRef<HTMLDivElement>(null);
  const height = useMotionValue<number | "auto">("auto");
  const measured = useRef(0);
  const gliding = useRef(false);
  const lastView = useRef(view);

  const glide = useCallback(
    (to: number) => {
      gliding.current = true;
      animate(height, to, {
        ...motionTokens.spring.smooth,
        onComplete: () => {
          gliding.current = false;
          height.jump("auto");
        },
      });
    },
    [height],
  );

  useEffect(() => {
    const node = track.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      measured.current = entry.borderBoxSize?.[0]?.blockSize ?? node.offsetHeight;
      if (gliding.current) glide(measured.current);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [glide]);

  useLayoutEffect(() => {
    if (lastView.current === view) return;
    lastView.current = view;
    const current = height.get();
    const from = typeof current === "number" ? current : measured.current;
    const to = track.current?.offsetHeight ?? 0;
    if (reduce || !from || !to) {
      gliding.current = false;
      height.jump("auto");
      return;
    }
    if (current === "auto") height.jump(from);
    glide(to);
  }, [view, reduce, height, glide]);

  return { track, height: height as unknown as MotionValue<number | string> };
}

/** 步骤切换：向前从下方浮入，返回时从上方落回。 */
export const stepMotion: Variants = {
  enter: ({ direction, reduce }: { direction: number; reduce: boolean }) =>
    reduce ? { opacity: 0 } : { opacity: 0, y: direction * 12, filter: `blur(${motionTokens.blur.soft}px)` },
  center: ({ reduce }: { direction: number; reduce: boolean }) => ({
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: reduce
      ? { duration: motionTokens.duration.instant }
      : {
          y: motionTokens.spring.smooth,
          opacity: { duration: motionTokens.duration.standard, ease: motionTokens.ease.enter, delay: 0.06 },
          filter: { duration: motionTokens.duration.standard, ease: motionTokens.ease.enter, delay: 0.04 },
        },
  }),
  exit: ({ direction, reduce }: { direction: number; reduce: boolean }) =>
    reduce
      ? { opacity: 0, transition: { duration: 0 } }
      : {
          opacity: 0,
          y: direction * -8,
          filter: `blur(${motionTokens.blur.soft}px)`,
          transition: { duration: motionTokens.duration.exit, ease: motionTokens.ease.standard },
        },
};

/** 就地替换的文字（状态行、重发标签）：新词从下方浮入，旧词向上淡出。 */
export const swap = (reduce: boolean) => ({
  initial: reduce ? { opacity: 0 } : { opacity: 0, y: 6, filter: `blur(${motionTokens.blur.soft}px)` },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  exit: reduce
    ? { opacity: 0, transition: { duration: 0 } }
    : { opacity: 0, y: -4, filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.fast } },
  transition: (reduce
    ? { duration: motionTokens.duration.instant }
    : { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }) as Transition,
});

const roll: Variants = {
  enter: (direction: number) => ({ opacity: 0, y: `${-0.7 * direction}em`, filter: `blur(${motionTokens.blur.subtle}px)` }),
  center: { opacity: 1, y: 0, filter: "blur(0px)" },
  exit: (direction: number) => ({ opacity: 0, y: `${0.7 * direction}em`, filter: `blur(${motionTokens.blur.subtle}px)` }),
};

/** 秒数递减时数字向上滚，重新计时时向下滚回。 */
function RollingTime({ seconds, reduce }: { seconds: number; reduce: boolean }) {
  const [shown, setShown] = useState({ seconds, direction: 1 });
  if (shown.seconds !== seconds) {
    setShown({ seconds, direction: seconds < shown.seconds ? 1 : -1 });
  }
  const text = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const transition: Transition = reduce
    ? { duration: 0 }
    : {
        y: motionTokens.spring.snappy,
        opacity: { duration: motionTokens.duration.fast },
        filter: { duration: motionTokens.duration.fast },
      };
  return (
    <span className={styles.time} aria-hidden="true">
      {text.split("").map((character, index) => (
        <span key={index} className={styles.timeColumn}>
          <AnimatePresence initial={false} mode="popLayout" custom={shown.direction}>
            <motion.span
              key={character}
              custom={shown.direction}
              variants={roll}
              initial="enter"
              animate="center"
              exit="exit"
              transition={transition}
            >
              {character}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}

/** 「重新发送{倒计时}」行。倒计时中当前不可点，但仍可被屏幕阅读器读到剩余秒数。 */
export function ResendLabel({ seconds, reduce }: { seconds: number; reduce: boolean }) {
  return (
    <span className={styles.resendLabel}>
      {seconds > 0 ? (
        <>
          重新发送
          <RollingTime seconds={seconds} reduce={reduce} />
        </>
      ) : (
        "重新发送验证码"
      )}
    </span>
  );
}

/** 成功面板上的勾选环：环先画出来，勾再落笔。 */
export function SuccessMark({ reduce }: { reduce: boolean }) {
  return (
    <svg className={styles.success} viewBox="0 0 48 48" aria-hidden="true">
      <g transform="rotate(-90 24 24)">
        <motion.circle
          cx="24"
          cy="24"
          r="22.25"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          initial={reduce ? false : { pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{
            pathLength: { duration: motionTokens.duration.considered, ease: [...motionTokens.ease.inOut], delay: 0.16 },
            opacity: { duration: motionTokens.duration.instant, delay: 0.16 },
          }}
        />
      </g>
      <motion.path
        d="M15.5 24.5l5.5 5.5 11.5-12"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reduce ? false : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{
          pathLength: { duration: motionTokens.duration.standard + 0.08, ease: [...motionTokens.ease.enter], delay: 0.52 },
          opacity: { duration: motionTokens.duration.instant, delay: 0.52 },
        }}
      />
    </svg>
  );
}

/** 重发倒计时计数。到 0 停下，不自动发新码。 */
export function useCountdown(initial: number, active: boolean) {
  const [left, setLeft] = useState(initial);
  useEffect(() => {
    if (!active || left <= 0) return;
    const timer = window.setTimeout(() => setLeft((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [active, left]);
  return {
    left,
    reset: () => setLeft(initial),
    stop: () => setLeft(0),
    /** 按服务端返回的剩余秒数（code_cooldown 的 retry_after）重新起算。 */
    start: (seconds: number) => setLeft(Math.max(0, Math.round(seconds))),
  };
}
