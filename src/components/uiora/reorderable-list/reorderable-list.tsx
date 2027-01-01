"use client";

import { useEffect, useRef, useState } from "react";
import { GripVertical } from "lucide-react";
import { AnimatePresence, Reorder, motion, useDragControls, useMotionValue, useReducedMotion } from "motion/react";
import type { Variants } from "motion/react";
import { motionTokens } from "../lib/motion-tokens";
import styles from "./reorderable-list.module.css";

/** 一行可拖动的列表项；`detail` 是可选的副标题。 */
export type ReorderableItem = { id: string; title: string; detail?: string };

/** 松手落位的弹簧，接近 `spring.snappy`：收得快，只留一点回弹。 */
const settle = { bounceStiffness: 520, bounceDamping: 40 };

/** 序号滚动：新数字从行移动的方向切入，旧数字往反方向淡出。 */
const roll: Variants = {
  enter: (direction: number) => ({ opacity: 0, y: `${.5 * direction}em`, filter: `blur(${motionTokens.blur.subtle}px)` }),
  center: { opacity: 1, y: 0, filter: "blur(0px)" },
  exit: (direction: number) => ({ opacity: 0, y: `${-.5 * direction}em`, filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] } }),
};

/**
 * 一列可以拖动排序的卡片，序号随位置滚动，键盘上下键一次移动一位。
 * 顺序由 `items` 决定，重排结果通过 `onReorder` 交回，用来写回自己的状态。
 */
export function ReorderableList({ items, onReorder, label = "Reorder items" }: { items: ReorderableItem[]; onReorder: (items: ReorderableItem[]) => void; label?: string }) {
  const [moved, setMoved] = useState<string | null>(null);
  const handles = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    if (!moved) return;
    // 重排会挪动 DOM，焦点容易落空；把焦点放回被移动项的手柄。
    const handle = handles.current.get(moved);
    if (handle && document.activeElement !== handle) handle.focus();
    const timer = window.setTimeout(() => setMoved(null), 260);
    return () => window.clearTimeout(timer);
  }, [moved, items]);

  function move(id: string, direction: -1 | 1) {
    const index = items.findIndex(item => item.id === id);
    const next = index + direction;
    if (next < 0 || next >= items.length) return;
    const copy = [...items];
    [copy[index], copy[next]] = [copy[next], copy[index]];
    setMoved(id);
    onReorder(copy);
  }

  return <Reorder.Group axis="y" values={items} onReorder={onReorder} className={styles.list} aria-label={label}>
    {items.map((item, index) => <Row key={item.id} item={item} index={index} count={items.length} onMove={move} lifted={moved === item.id} handleRef={element => {
      if (element) handles.current.set(item.id, element);
      else handles.current.delete(item.id);
    }} />)}
  </Reorder.Group>;
}

function Row({ item, index, count, onMove, lifted, handleRef }: { item: ReorderableItem; index: number; count: number; onMove: (id: string, direction: -1 | 1) => void; lifted: boolean; handleRef: (element: HTMLButtonElement | null) => void }) {
  const controls = useDragControls();
  const reduced = useReducedMotion() ?? false;
  const [dragging, setDragging] = useState(false);
  // 按住手柄即抬起，不必等拖动的阈值；原地松手会安静落回。
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    if (!pressed) return;
    const release = () => setPressed(false);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  }, [pressed]);

  const [previous, setPrevious] = useState(index);
  const [direction, setDirection] = useState(1);
  // 渲染期调整：位置变了就记下方向，给序号滚动用，避免多跑一次副作用。
  if (previous !== index) {
    setDirection(index > previous ? 1 : -1);
    setPrevious(index);
  }

  const raised = dragging || lifted || pressed;
  // 减弱动效时行仍跟着指针走，但直接落到槽位，不做回弹。
  const y = useMotionValue(0);

  return <Reorder.Item value={item} className={styles.slot} dragControls={controls} dragListener={false} dragMomentum={false} dragTransition={settle} style={{ y }} transition={reduced ? { duration: 0 } : motionTokens.spring.smooth} onDragStart={() => setDragging(true)} onDragEnd={() => {
    setDragging(false);
    if (reduced) y.jump(0);
  }}>
    <motion.div className={styles.row} data-lifted={raised || undefined} animate={{ scale: raised && !reduced ? 1.02 : 1 }} transition={reduced ? { duration: 0 } : motionTokens.spring.snappy}>
      <button ref={handleRef} type="button" className={styles.handle} aria-label={`Reorder ${item.title}. Position ${index + 1} of ${count}. Use arrow keys.`} onPointerDown={event => {
        if (event.button !== 0) return;
        setPressed(true);
        controls.start(event);
      }} onKeyDown={event => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        onMove(item.id, event.key === "ArrowUp" ? -1 : 1);
      }}>
        <GripVertical size={16} aria-hidden="true" />
      </button>
      <span className={styles.copy}><strong>{item.title}</strong>{item.detail && <small>{item.detail}</small>}</span>
      <span className={styles.position}>
        <span className={styles.srOnly}>{String(index + 1).padStart(2, "0")}</span>
        {/* 数字按行移动的方向滚动；减弱动效时只换文本，免得拖动中换节点重新测量把行甩开。 */}
        <AnimatePresence mode="popLayout" initial={false} custom={direction}>
          <motion.span key={reduced ? "static" : index} aria-hidden="true" className={styles.digits} custom={direction} variants={roll} initial={reduced ? false : "enter"} animate="center" exit={reduced ? undefined : "exit"} transition={{ duration: reduced ? 0 : motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }}>{String(index + 1).padStart(2, "0")}</motion.span>
        </AnimatePresence>
      </span>
    </motion.div>
  </Reorder.Item>;
}