"use client";

import type { CSSProperties, PointerEvent, ReactNode } from "react";
import Link from "next/link";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionStyle } from "motion/react";

import { site } from "@/lib/site";
import styles from "./auth-stage.module.css";

/**
 * 登录 / 注册页的全屏框架。
 *
 * 结构与 uiora 的 login-centered 区块一致（同心圆背景、顶栏、居中卡片、页脚），
 * 但卡片内容换成我们的真实流程。原区块的卡片把模拟账户、passkey 与 SSO
 * 全写在同一个组件里；这里只保留「框」，让两个页面各自决定卡片里放什么。
 *
 * 之所以不直接用那个区块：它把「切换登录 / 注册」做成改内部 mode 的状态，
 * 而我们需要真实路由（/sign 与 /signup 各自可分享、可被搜索引擎区分）。外壳
 * 保留它的视觉与动效，切换改由两条 Link 承担。
 */

/** 同心圆：外圈漂移更多，整组读起来有纵深而不是一张平面花纹。 */
const rings = Array.from({ length: 14 }, (_, index) => ({
  r: 224 + index * 60,
  k: 1 + index * 0.34,
  major: index % 3 === 2,
}));

export interface AuthStageProps {
  /** 卡片里的步骤内容。 */
  children: ReactNode;
  /** 顶栏右侧的提示语，例如「没有账号？」。 */
  switchPrompt: string;
  /** 切换链接的文字，例如「注册」。 */
  switchLabel: string;
  /** 切换链接目标，已带上 next 参数。 */
  switchHref: string;
  /** 屏幕阅读器用的区块名。 */
  label: string;
  /** 条款链接，两项都可为空（后台没填就不渲染）。 */
  termsHref?: string;
  privacyHref?: string;
}

export function AuthStage({
  children,
  switchPrompt,
  switchLabel,
  switchHref,
  label,
  termsHref,
  privacyHref,
}: AuthStageProps) {
  const reduce = !!useReducedMotion();
  const drift = useDrift(reduce);
  // 未配置时指向站内默认协议页。兜底放在这里而不是三个页面各写一遍：
  // 一处改动覆盖 sign / signup / reset-password，且语义明确。
  const terms = termsHref || "/terms";
  const privacy = privacyHref || "/privacy";

  return (
    <section
      className={styles.screen}
      aria-label={label}
      onPointerMove={drift.onPointerMove}
      onPointerLeave={drift.onPointerLeave}
    >
      <motion.div className={styles.backdrop} style={drift.style} aria-hidden="true">
        <svg className={styles.lines}>
          <svg x="50%" y="50%" overflow="visible">
            <line className={styles.axis} x1="-2400" x2="2400" y1="0" y2="0" />
            <line className={styles.axis} x1="0" x2="0" y1="-2400" y2="2400" />
            {rings.map((ring) => (
              <circle
                key={ring.r}
                className={ring.major ? `${styles.ring} ${styles.ringMajor}` : styles.ring}
                r={ring.r}
                cx="0"
                cy="0"
                style={{ "--k": ring.k } as CSSProperties}
              />
            ))}
          </svg>
        </svg>
      </motion.div>

      <header className={styles.bar}>
        <Link href="/" className={styles.mark}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M3 15a7 7 0 0 1 14 0"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="10" cy="15" r="1.75" fill="currentColor" />
          </svg>
          {site.name}
        </Link>
        <p className={styles.switch}>
          <span className={styles.switchPrompt}>{switchPrompt}</span>
          <Link href={switchHref} className={styles.switchButton}>
            {switchLabel}
          </Link>
        </p>
      </header>

      <div className={styles.stage}>
        <div className={styles.card}>{children}</div>
      </div>

      <footer className={styles.foot}>
        <nav className={styles.legal} aria-label="条款">
          <a href={terms}>用户协议</a>
          <a href={privacy}>隐私政策</a>
        </nav>
      </footer>
    </section>
  );
}

/**
 * 指针漂移：只在有 hover 的精细指针、且未开启减少动效时生效。
 *
 * 背景是氛围而不是界面反馈，因此用慢速弹簧跟随，滑动时不产生额外重渲染。
 */
function useDrift(reduce: boolean) {
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  // motion: 背景跟随刻意慢于指针，它是氛围而不是操作反馈。
  const x = useSpring(pointerX, { visualDuration: 0.9, bounce: 0 });
  const y = useSpring(pointerY, { visualDuration: 0.9, bounce: 0 });
  const dx = useTransform(x, (value) => `${value.toFixed(2)}px`);
  const dy = useTransform(y, (value) => `${value.toFixed(2)}px`);

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    // 触屏与减少动效下保持静止：位移在手指下没有意义，只会让人以为页面在抖。
    if (reduce || event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    pointerX.set(((event.clientX - box.left) / box.width - 0.5) * -2);
    pointerY.set(((event.clientY - box.top) / box.height - 0.5) * -2);
  };
  const onPointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  return { style: { "--dx": dx, "--dy": dy } as MotionStyle, onPointerMove, onPointerLeave };
}
