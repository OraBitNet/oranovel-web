"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type {
  FocusEvent as ReactFocusEvent,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  ReactNode,
  RefObject,
} from "react";
import { Check, ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import {
  AnimatePresence,
  animate,
  motion,
  useIsPresent,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import type {
  HTMLMotionProps,
  MotionValue,
  TargetAndTransition,
  Transition,
  Variants,
} from "motion/react";
import { motionTokens } from "../lib/motion-tokens";
import styles from "./filter-toolbar.module.css";

export interface FilterChip {
  id: string;
  label: string;
  value?: string;
}

/** 字段可取的一个值；hint 显示在行尾，例如计数。 */
export interface FilterOption {
  value: string;
  label?: string;
  hint?: string | number;
  icon?: ReactNode;
}

export interface FilterField {
  id: string;
  label: string;
  icon?: ReactNode;
  options: (string | FilterOption)[];
}

export interface FilterMenuProps {
  fields: FilterField[];
  /** 收到 id 为字段 id 的 chip，因此同一字段再次选择会替换前一个值。 */
  onSelect: (filter: FilterChip, field: FilterField) => void;
  /** 已生效的筛选；每个字段显示当前值，取值步骤会把它标记为选中。 */
  active?: FilterChip[];
  label?: string;
  /** 面板对齐触发器的哪一侧；空间不足时会翻转或平移。 */
  align?: "start" | "end";
}

export interface FilterToolbarProps {
  filters: FilterChip[];
  onRemove: (id: string) => void;
  onClearAll?: () => void;
  children?: ReactNode;
  label?: string;
  /** 加入 Add filter 触发器，点开后先选字段再选取值。 */
  addFilter?: {
    fields: FilterField[];
    onAdd: (filter: FilterChip, field: FilterField) => void;
    label?: string;
    align?: "start" | "end";
  };
}

const enterEase = [...motionTokens.ease.enter] as [number, number, number, number];
const standardEase = [...motionTokens.ease.standard] as [number, number, number, number];
const enter: Transition = { duration: motionTokens.duration.standard, ease: enterEase };
const leave: Transition = { duration: motionTokens.duration.instant, ease: standardEase };
const still: Transition = { duration: 0 };
const fade: Transition = { duration: motionTokens.duration.instant, ease: standardEase };

const blur = (px: number) => `blur(${px}px)`;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const toOption = (entry: string | FilterOption): FilterOption =>
  typeof entry === "string" ? { value: entry } : entry;
const optionText = (entry: FilterOption) => entry.label ?? entry.value;

type TextMotion = Pick<HTMLMotionProps<"span">, "initial" | "animate" | "exit" | "transition">;

const textMotion = (reduced: boolean): TextMotion => ({
  initial: reduced ? { opacity: 0 } : { opacity: 0, y: "0.3em", filter: blur(motionTokens.blur.soft) },
  animate: { opacity: 1, y: 0, filter: blur(0) },
  exit: reduced
    ? { opacity: 0, transition: still }
    : { opacity: 0, y: "-0.3em", filter: blur(motionTokens.blur.subtle), transition: leave },
  transition: reduced ? fade : enter,
});

/** 值文字以位移加模糊换入，同时盒子弹簧到新宽度，旁边的元素不会被顶得跳一下。 */
function MorphText({ text }: { text: string }) {
  const reduced = useReducedMotion() ?? false;
  const measure = useRef<HTMLSpanElement>(null);
  const width = useMotionValue<number | "auto">("auto");
  useLayoutEffect(() => {
    const node = measure.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    let last: string | null = null;
    // 观察器读布局尺寸，入场 chip 的缩放不会把测量值变小。
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const next = Math.ceil(entry.borderBoxSize?.[0]?.inlineSize ?? node.offsetWidth);
      const changed = last !== null && last !== node.textContent;
      last = node.textContent;
      // 只有值变化才做形变；首次测量与字体切换直接落位。
      if (changed && !reduced) animate(width as MotionValue<number>, next, motionTokens.spring.morph);
      else width.jump(next);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [reduced, width]);
  return (
    <motion.span className={styles.morphText} style={{ width }}>
      <span ref={measure} className={styles.measure} aria-hidden="true">
        {text}
      </span>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={text} className={styles.morphValue} {...textMotion(reduced)}>
          {text}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
}

/** 筛选变化时把外框弹簧到内容高度；其余尺寸变化直接跟随。 */
function useFollowHeight(list: RefObject<HTMLElement | null>, armed: RefObject<number>, reduced: boolean) {
  const height = useMotionValue<number | "auto">("auto");
  useLayoutEffect(() => {
    const node = list.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    let known = false;
    const observer = new ResizeObserver(() => {
      const next = node.offsetHeight;
      if (!known || reduced || performance.now() > armed.current) {
        known = true;
        height.jump(next);
        return;
      }
      animate(height as MotionValue<number>, next, motionTokens.spring.smooth);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [armed, height, list, reduced]);
  return height;
}

/**
 * 槽位宽度变化时 chip 本身滑过去；换行的 chip 会瞬移。ResizeObserver 在布局之后、绘制之前运行，
 * 所以每帧把跳变抵消成偏移，再从被看到的位置弹回零。
 */
function useReflowGlide(list: RefObject<HTMLElement | null>, armed: RefObject<number>, reduced: boolean) {
  useLayoutEffect(() => {
    const node = list.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    type Track = { x: number; y: number; dx: number; dy: number; stop?: () => void };
    const tracks = new Map<Element, Track>();
    const check = () => {
      const now = performance.now();
      for (const child of Array.from(node.children) as HTMLElement[]) {
        const x = child.offsetLeft;
        const y = child.offsetTop;
        const track = tracks.get(child);
        if (!track) {
          tracks.set(child, { x, y, dx: 0, dy: 0 });
          continue;
        }
        const jx = track.x - x;
        const jy = track.y - y;
        track.x = x;
        track.y = y;
        if (reduced || now > armed.current || (Math.abs(jy) < 1 && Math.abs(jx) < 40)) continue;
        track.stop?.();
        const fromX = track.dx + jx;
        const fromY = track.dy + jy;
        const apply = (progress: number) => {
          track.dx = fromX * (1 - progress);
          track.dy = fromY * (1 - progress);
          child.style.translate = progress >= 1 ? "" : `${track.dx}px ${track.dy}px`;
        };
        apply(0);
        track.stop = animate(0, 1, { ...motionTokens.spring.smooth, onUpdate: apply, onComplete: () => apply(1) }).stop;
      }
      for (const child of tracks.keys()) if (child.parentElement !== node) tracks.delete(child);
    };
    const observer = new ResizeObserver(check);
    const watch = () => {
      for (const child of Array.from(node.children)) observer.observe(child);
    };
    const mutations = new MutationObserver(() => {
      watch();
      check();
    });
    observer.observe(node);
    watch();
    mutations.observe(node, { childList: true });
    return () => {
      observer.disconnect();
      mutations.disconnect();
      for (const track of tracks.values()) track.stop?.();
    };
  }, [armed, list, reduced]);
}

function describeChange(before: FilterChip[], after: FilterChip[]) {
  const text = (filter: FilterChip) => (filter.value ? `${filter.label}: ${filter.value}` : filter.label);
  const removed = before.filter((old) => !after.some((filter) => filter.id === old.id));
  if (!after.length && removed.length > 1) return "All filters cleared";
  const added = after.filter((filter) => !before.some((old) => old.id === filter.id));
  const changed = after.filter((filter) =>
    before.some((old) => old.id === filter.id && old.value !== filter.value),
  );
  return [
    ...added.map((filter) => `Added ${text(filter)}`),
    ...changed.map((filter) => `${filter.label} changed to ${filter.value ?? "any"}`),
    ...removed.map((filter) => `Removed ${text(filter)}`),
  ].join(". ");
}

type Row = { key: string; label: string; icon?: ReactNode; meta?: ReactNode; checked?: boolean; drill?: boolean };
type FocusRequest = "first" | "last" | "checked" | "panel" | { key: string };

interface MenuListProps {
  rows: Row[];
  labelledBy: string;
  onChoose: (row: Row, keyboard: boolean) => void;
  onBack?: (keyboard: boolean) => void;
  onLeave: () => void;
  radio?: boolean;
}

/** 漫游列表：指针下有一块会滑动的底，键盘切换时底直接跳过去。 */
function MenuList({ rows, labelledBy, onChoose, onBack, onLeave, radio }: MenuListProps) {
  const reduced = useReducedMotion() ?? false;
  const present = useIsPresent();
  const list = useRef<HTMLDivElement>(null);
  const pointer = useRef(false);
  const typed = useRef({ text: "", at: 0 });
  const [current, setCurrent] = useState(() => Math.max(0, rows.findIndex((row) => row.checked)));
  const [highlight, setHighlight] = useState<{
    top: number;
    height: number;
    glide: boolean;
    ring: boolean;
    shown: boolean;
  } | null>(null);
  const items = () => Array.from(list.current?.querySelectorAll<HTMLElement>("[data-row]") ?? []);
  const move = (item: HTMLElement | undefined) => {
    const node = list.current;
    if (!item || !node) return;
    item.focus({ preventScroll: true });
    if (item.offsetTop < node.scrollTop) node.scrollTop = item.offsetTop;
    else if (item.offsetTop + item.offsetHeight > node.scrollTop + node.clientHeight)
      node.scrollTop = item.offsetTop + item.offsetHeight - node.clientHeight;
  };
  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const all = items();
    const index = all.indexOf(document.activeElement as HTMLElement);
    const go = (next: number) => {
      event.preventDefault();
      pointer.current = false;
      move(all[next]);
    };
    if (event.key === "ArrowDown") return go(index < 0 ? 0 : (index + 1) % all.length);
    if (event.key === "ArrowUp") return go(index < 0 ? all.length - 1 : (index - 1 + all.length) % all.length);
    if (event.key === "Home") return go(0);
    if (event.key === "End") return go(all.length - 1);
    if (event.key === "ArrowRight" && index >= 0 && rows[index]?.drill) {
      event.preventDefault();
      onChoose(rows[index], true);
      return;
    }
    if (event.key === "ArrowLeft" && onBack) {
      event.preventDefault();
      onBack(true);
      return;
    }
    if (event.key.length === 1 && /\S/.test(event.key) && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const now = performance.now();
      const typing = now - typed.current.at < 700;
      typed.current = { text: typing ? typed.current.text + event.key.toLowerCase() : event.key.toLowerCase(), at: now };
      const start = index + (typed.current.text.length > 1 ? 0 : 1);
      const order = [...all.slice(start), ...all.slice(0, start)];
      const match = order.find((item) => (item.dataset.text ?? "").toLowerCase().startsWith(typed.current.text));
      if (match) go(all.indexOf(match));
    }
  }
  function onFocus(event: ReactFocusEvent<HTMLDivElement>) {
    const item = (event.target as HTMLElement).closest<HTMLElement>("[data-row]");
    if (!item) return;
    setCurrent(items().indexOf(item));
    // 键盘焦点把焦点环画在底块之内，滚动列表不会把它裁掉。
    const glide = pointer.current && !reduced;
    const ring = !pointer.current && item.matches(":focus-visible");
    setHighlight((previous) => ({
      top: item.offsetTop,
      height: item.offsetHeight,
      glide: glide && !!previous?.shown,
      ring,
      shown: true,
    }));
  }
  function onBlur(event: ReactFocusEvent<HTMLDivElement>) {
    // 底块在原地淡出，位置保留，淡出过程可见。
    if (!list.current?.contains(event.relatedTarget as Node | null))
      setHighlight((previous) => previous && { ...previous, glide: false, ring: false, shown: false });
  }
  return (
    <div
      ref={list}
      className={styles.list}
      role="menu"
      aria-labelledby={labelledBy}
      data-current={present ? "" : undefined}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onBlur={onBlur}
      onPointerLeave={() => {
        if (pointer.current && list.current?.contains(document.activeElement)) onLeave();
      }}
    >
      <motion.span
        className={styles.highlight}
        data-ring={highlight?.ring || undefined}
        aria-hidden="true"
        initial={false}
        animate={highlight ? { y: highlight.top, height: highlight.height, opacity: highlight.shown ? 1 : 0 } : { opacity: 0 }}
        transition={{
          default: highlight?.glide ? motionTokens.spring.snappy : still,
          opacity: { duration: reduced ? 0 : motionTokens.duration.instant },
        }}
      />
      {rows.map((row, index) => {
        // 取值步骤是单选菜单，只有 menuitemradio 才挂 aria-checked。
        const state: { role: "menuitemradio" | "menuitem"; "aria-checked"?: boolean } = radio
          ? { role: "menuitemradio", "aria-checked": !!row.checked }
          : { role: "menuitem" };
        return (
          <button
            key={row.key}
            {...state}
            type="button"
            className={styles.item}
            tabIndex={index === current ? 0 : -1}
            data-row={row.key}
            data-text={row.label}
            onPointerMove={(event) => {
              pointer.current = true;
              if (document.activeElement !== event.currentTarget) event.currentTarget.focus({ preventScroll: true });
            }}
            onClick={(event: ReactMouseEvent<HTMLButtonElement>) => onChoose(row, event.detail === 0)}
          >
            {row.icon ? (
              <span className={styles.itemIcon} aria-hidden="true">
                {row.icon}
              </span>
            ) : null}
            <span className={styles.itemLabel}>{row.label}</span>
            {row.meta ? <span className={styles.itemMeta}>{row.meta}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

type Phase = "closed" | "open" | "closing";

/**
 * 面板可用的空间：视口，再被每个裁剪该轴的祖先收窄，这样滚动或裁剪容器里的面板会在真正可见的范围内翻转与平移。
 */
function roomFor(node: HTMLElement) {
  const room = { left: 0, top: 0, right: document.documentElement.clientWidth, bottom: window.innerHeight };
  for (let parent = node.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    if (style.overflowX === "visible" && style.overflowY === "visible") continue;
    const box = parent.getBoundingClientRect();
    if (style.overflowX !== "visible") {
      room.left = Math.max(room.left, box.left);
      room.right = Math.min(room.right, box.right);
    }
    if (style.overflowY !== "visible") {
      room.top = Math.max(room.top, box.top);
      room.bottom = Math.min(room.bottom, box.bottom);
    }
  }
  return room;
}

/**
 * Add filter 按钮长成自己的菜单：先选字段，再选取值。形状在按钮与面板之间弹簧变化，面板原地渲染，
 * 因此祖先节点不要有会裁剪的 overflow。
 */
export function FilterMenu({ fields, onSelect, active = [], label = "Add filter", align = "end" }: FilterMenuProps) {
  const reduced = useReducedMotion() ?? false;
  const id = useId();
  const panelId = `${id}panel`;
  const titleId = `${id}title`;
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const phaseRef = useRef<Phase>("closed");
  const run = useRef(0);
  const focusNext = useRef<FocusRequest | null>(null);
  const [phase, setPhase] = useState<Phase>("closed");
  const [fieldId, setFieldId] = useState<string | null>(null);
  const [direction, setDirection] = useState(1);
  const [up, setUp] = useState(false);
  // 内容从触发器中心放大，看起来是从按钮里长出来的。
  const [origin, setOrigin] = useState("100% 0");
  // 表面就是按钮自己的圆角矩形：静止时正好覆盖触发器，打开时弹成面板大小。
  const width = useMotionValue<number | string>("100%");
  const height = useMotionValue<number | string>("100%");
  const left = useMotionValue(0);
  const target = useMotionValue(0);
  // 面板内容停在最终位置，由表面的边沿从它上面扫过。
  const panelX = useTransform(() => target.get() - left.get());
  // 形状从按钮（0）长到面板（1）的进度。标签与内容都读它，所以它们跟着生长的边沿出现，
  // 关闭打断打开时也随边沿一起退回。
  const from = useMotionValue(0);
  const to = useMotionValue(0);
  const progress = useTransform(() => {
    const now = width.get();
    const start = from.get();
    const end = to.get();
    return typeof now !== "number" ? 0 : end > start ? clamp((now - start) / (end - start)) : 1;
  });
  const faceOut = useTransform(() => clamp(progress.get() / 0.35));
  const contentIn = useTransform(() => clamp((progress.get() - 0.4) / 0.5));
  // reduced motion 下形状一帧跳到位，这些中间值不会画出。
  const faceStyle = {
    opacity: useTransform(() => 1 - faceOut.get()),
    scale: useTransform(() => 1 - faceOut.get() * 0.04),
    filter: useTransform(() => (faceOut.get() ? blur(faceOut.get() * motionTokens.blur.subtle) : "none")),
  };
  const contentStyle = {
    opacity: contentIn,
    transformOrigin: origin,
    scale: useTransform(() => 0.96 + contentIn.get() * 0.04),
    y: useTransform(() => (1 - contentIn.get()) * (up ? -6 : 6)),
    filter: useTransform(() =>
      contentIn.get() === 1 ? "none" : blur((1 - contentIn.get()) * motionTokens.blur.soft),
    ),
  };
  const open = phase === "open";
  const field = fields.find((entry) => entry.id === fieldId) ?? null;

  const openMenu = useCallback(
    (focus: FocusRequest) => {
      const button = trigger.current;
      const content = panel.current;
      if (!button || !content) return;
      const rect = button.getBoundingClientRect();
      const panelWidth = content.offsetWidth + 2;
      const panelHeight = content.offsetHeight + 2;
      const room = roomFor(root.current ?? button);
      const gutter = 16;
      const min = room.left + gutter - rect.left;
      const max = room.right - gutter - rect.left - panelWidth;
      const end = rect.width - panelWidth;
      let x =
        align === "end"
          ? end >= min
            ? end
            : 0 <= max
              ? 0
              : end
          : 0 <= max
            ? 0
            : end >= min
              ? end
              : 0;
      x = Math.round(Math.min(Math.max(x, min), Math.max(min, max)));
      const below = room.bottom - rect.top;
      const above = rect.bottom - room.top;
      const nextUp = below < panelHeight + gutter && above > below;
      if (phaseRef.current === "closed") {
        width.jump(rect.width);
        height.jump(rect.height);
        left.jump(0);
      }
      target.jump(x);
      from.jump(rect.width);
      to.jump(panelWidth);
      phaseRef.current = "open";
      run.current += 1;
      focusNext.current = focus;
      setPhase("open");
      setUp(nextUp);
      setFieldId(null);
      setDirection(-1);
      setOrigin(`${Math.round(rect.width / 2 - x)}px ${nextUp ? "100%" : "0"}`);
      const transition = reduced ? still : motionTokens.spring.morph;
      animate(left, x, transition);
      animate(width as MotionValue<number>, panelWidth, transition);
      animate(height as MotionValue<number>, panelHeight, transition);
    },
    [align, from, height, left, reduced, target, to, width],
  );

  const closeMenu = useCallback(
    (restore: false | "keyboard" | "pointer") => {
      const button = trigger.current;
      if (phaseRef.current !== "open" || !button) return;
      phaseRef.current = "closing";
      run.current += 1;
      const token = run.current;
      setPhase("closing");
      // 焦点归还触发器；只有键盘关闭时才画焦点环。
      if (restore) button.focus({ preventScroll: true, focusVisible: restore === "keyboard" } as FocusOptions);
      // 关闭比打开更快：snappy 弹簧把形状落回按钮。
      const transition = reduced ? still : motionTokens.spring.snappy;
      animate(left, 0, transition);
      const rect = button.getBoundingClientRect();
      animate(height as MotionValue<number>, rect.height, transition);
      animate(width as MotionValue<number>, rect.width, {
        ...transition,
        onComplete: () => {
          if (token !== run.current) return;
          phaseRef.current = "closed";
          width.jump("100%");
          height.jump("100%");
          setPhase("closed");
          setFieldId(null);
        },
      });
    },
    [height, left, reduced, width],
  );

  // 换步会改变面板高度；表面在 smooth 弹簧上跟随，而不是跳变。
  useLayoutEffect(() => {
    const content = panel.current;
    if (!content || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (phaseRef.current !== "open") return;
      animate(height as MotionValue<number>, content.offsetHeight + 2, reduced ? still : motionTokens.spring.smooth);
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [height, reduced]);

  // 面板可交互后焦点才移进去：键盘用户落到列表项，指针用户落到对话框本身。
  useLayoutEffect(() => {
    const request = focusNext.current;
    const content = panel.current;
    if (!request || !content || phase !== "open") return;
    focusNext.current = null;
    if (request === "panel") {
      content.focus({ preventScroll: true });
      return;
    }
    const items = Array.from(content.querySelectorAll<HTMLElement>("[data-current] [data-row]"));
    const next =
      request === "first"
        ? items[0]
        : request === "last"
          ? items.at(-1)
          : request === "checked"
            ? (items.find((item) => item.getAttribute("aria-checked") === "true") ?? items[0])
            : (items.find((item) => item.dataset.row === request.key) ?? items[0]);
    next?.focus({ preventScroll: true });
  }, [phase, fieldId]);

  useEffect(() => {
    if (phase !== "open") return;
    const onPointerDown = (event: PointerEvent) => {
      const node = root.current;
      const hit = event.target as Element | null;
      if (!node || (hit && node.contains(hit))) return;
      closeMenu(false);
      // 点空白处把焦点交还触发器；点其他控件时焦点留在那个控件上。
      if (!hit?.closest?.("button, a[href], input, select, textarea, [tabindex], [contenteditable]"))
        window.setTimeout(() => {
          const focused = document.activeElement;
          if (!focused || focused === document.body || node.contains(focused))
            trigger.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
        }, 0);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [closeMenu, phase]);

  function onPanelKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented) return;
    const items = Array.from(panel.current?.querySelectorAll<HTMLElement>("[data-current] [data-row]") ?? []);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      (event.key === "ArrowDown" ? items[0] : items.at(-1))?.focus({ preventScroll: true });
    }
    if (event.key === "ArrowLeft" && field) {
      event.preventDefault();
      goBack(true);
    }
  }
  function goBack(keyboard: boolean) {
    if (!field) return;
    focusNext.current = keyboard ? { key: field.id } : "panel";
    setDirection(-1);
    setFieldId(null);
  }
  function chooseField(row: Row, keyboard: boolean) {
    focusNext.current = keyboard ? "checked" : "panel";
    setDirection(1);
    setFieldId(row.key);
  }
  function chooseValue(row: Row, keyboard: boolean) {
    if (!field) return;
    onSelect({ id: field.id, label: field.label, value: row.label }, field);
    closeMenu(keyboard ? "keyboard" : "pointer");
  }

  const current = (entry: FilterField) => active.find((filter) => filter.id === entry.id)?.value;
  const fieldRows: Row[] = fields.map((entry) => ({
    key: entry.id,
    label: entry.label,
    icon: entry.icon,
    drill: true,
    meta: (
      <>
        {current(entry) ? <span className={styles.metaValue}>{current(entry)}</span> : null}
        <ChevronRight size={15} strokeWidth={1.8} aria-hidden="true" />
      </>
    ),
  }));
  const valueRows: Row[] = field
    ? field.options.map(toOption).map((entry) => {
        const text = optionText(entry);
        const checked = current(field) === text;
        return {
          key: entry.value,
          label: text,
          icon: entry.icon,
          checked,
          meta:
            entry.hint != null || checked ? (
              <>
                {entry.hint != null ? <span className={styles.hint}>{entry.hint}</span> : null}
                <span className={styles.check} data-on={checked || undefined}>
                  <Check size={15} strokeWidth={2} aria-hidden="true" />
                </span>
              </>
            ) : null,
        };
      })
    : [];
  // 步骤沿移动方向滑动：前进从右侧进入，返回从左侧进入。
  const step: Variants = {
    enter: (dir: number) => (reduced ? { opacity: 0 } : { opacity: 0, x: dir * 18, filter: blur(motionTokens.blur.soft) }),
    center: {
      opacity: 1,
      x: 0,
      filter: blur(0),
      transition: reduced ? fade : { ...enter, x: motionTokens.spring.smooth },
    },
    exit: (dir: number) =>
      reduced
        ? { opacity: 0, transition: still }
        : { opacity: 0, x: dir * -18, filter: blur(motionTokens.blur.subtle), transition: leave },
  };

  return (
    <div
      ref={root}
      className={styles.menu}
      data-state={phase}
      data-y={up ? "up" : "down"}
      onKeyDown={(event) => {
        if (event.key === "Escape" && phaseRef.current === "open") {
          event.preventDefault();
          event.stopPropagation();
          closeMenu("keyboard");
        }
      }}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (phaseRef.current === "open" && next && !root.current?.contains(next)) closeMenu(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        data-filter-trigger=""
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        tabIndex={open ? -1 : undefined}
        onClick={(event) => {
          if (phaseRef.current !== "open") openMenu(event.detail === 0 ? "first" : "panel");
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            openMenu(event.key === "ArrowDown" ? "first" : "last");
          }
        }}
      >
        <motion.span className={styles.face} style={faceStyle}>
          <Plus size={15} strokeWidth={1.8} aria-hidden="true" />
          {label}
        </motion.span>
      </button>
      <motion.div className={styles.surface} style={{ left, width, height }}>
        <motion.div
          ref={panel}
          id={panelId}
          className={styles.panel}
          role="dialog"
          aria-labelledby={titleId}
          tabIndex={-1}
          inert={!open}
          style={{ x: panelX }}
          onKeyDown={onPanelKeyDown}
        >
          <motion.div style={contentStyle}>
            <div className={styles.head}>
              <AnimatePresence initial={false}>
                {field ? (
                  <motion.button
                    key="back"
                    type="button"
                    className={styles.back}
                    aria-label="Back to fields"
                    onClick={(event) => goBack(event.detail === 0)}
                    initial={reduced ? { opacity: 0, width: 28, marginRight: 2 } : { opacity: 0, width: 0, marginRight: 0, scale: 0.6 }}
                    animate={{ opacity: 1, width: 28, marginRight: 2, scale: 1 }}
                    exit={
                      reduced
                        ? { opacity: 0, transition: still }
                        : {
                            opacity: 0,
                            width: 0,
                            marginRight: 0,
                            scale: 0.6,
                            transition: { ...motionTokens.spring.snappy, opacity: leave },
                          }
                    }
                    transition={reduced ? fade : { ...motionTokens.spring.snappy, opacity: enter }}
                  >
                    <ChevronLeft size={16} strokeWidth={1.8} aria-hidden="true" />
                  </motion.button>
                ) : null}
              </AnimatePresence>
              <span className={styles.title} id={titleId}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={field?.id ?? "fields"} className={styles.titleText} {...textMotion(reduced)}>
                    {field ? field.label : label}
                  </motion.span>
                </AnimatePresence>
              </span>
            </div>
            <div className={styles.stage}>
              <AnimatePresence mode="popLayout" initial={false} custom={direction}>
                <motion.div
                  key={field?.id ?? "fields"}
                  className={styles.step}
                  custom={direction}
                  variants={step}
                  initial="enter"
                  animate="center"
                  exit="exit"
                >
                  {field ? (
                    <MenuList
                      rows={valueRows}
                      labelledBy={titleId}
                      radio
                      onChoose={chooseValue}
                      onBack={goBack}
                      onLeave={() => panel.current?.focus({ preventScroll: true })}
                    />
                  ) : (
                    <MenuList
                      rows={fieldRows}
                      labelledBy={titleId}
                      onChoose={chooseField}
                      onLeave={() => panel.current?.focus({ preventScroll: true })}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      </motion.div>
    </div>
  );
}

type SlotMotion = Pick<HTMLMotionProps<"span">, "initial" | "animate" | "exit" | "transition">;

export function FilterToolbar({
  filters,
  onRemove,
  onClearAll,
  children,
  label = "Active filters",
  addFilter,
}: FilterToolbarProps) {
  const reduced = useReducedMotion() ?? false;
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const armed = useRef(0);
  const pendingFocus = useRef<number | null>(null);
  const [seen, setSeen] = useState(filters);
  const [message, setMessage] = useState("");
  if (seen !== filters) {
    setSeen(filters);
    const next = describeChange(seen, filters);
    if (next) setMessage(next);
  }
  const signature = filters.map((filter) => `${filter.id}:${filter.value ?? ""}`).join("|");
  // 布局动效只在筛选变化后的一小段时间内运行，窗口缩放与字体切换直接落位。
  useLayoutEffect(() => {
    armed.current = performance.now() + 900;
  }, [signature]);
  const frameHeight = useFollowHeight(list, armed, reduced);
  useReflowGlide(list, armed, reduced);
  // 被移除的 chip 把焦点交给邻居，列表空了就交给 Add filter 触发器。
  useLayoutEffect(() => {
    const index = pendingFocus.current;
    const node = root.current;
    if (index === null || !node) return;
    pendingFocus.current = null;
    const next = filters[Math.min(index, filters.length - 1)];
    const target = next
      ? node.querySelector<HTMLElement>(`[data-chip-remove="${CSS.escape(next.id)}"]`)
      : node.querySelector<HTMLElement>("[data-filter-trigger]");
    target?.focus({ preventScroll: true });
  }, [filters]);
  // 每个 chip 待在会张开或收起的槽位里，旁边的 chip、工具栏与操作区都在正常流里跟随。
  // 槽位移动时裁剪，chip 保持自然宽度。（把 chip 弹出文档流会让 chip 滑动，但工具栏宽度会跳变。）
  const movingOn = { overflow: "clip", "--slot-moving": 1 } as TargetAndTransition;
  const movingOff = { overflow: "visible", "--slot-moving": 0 };
  const movingNow = { "--slot-moving": still } as Transition;
  const slot = (gap: number): SlotMotion => ({
    initial: reduced ? false : { width: 0, marginRight: -gap, ...movingOn },
    animate: { width: "auto", marginRight: 0, transitionEnd: movingOff },
    exit: reduced
      ? { opacity: 0, transition: still }
      : {
          width: 0,
          marginRight: -gap,
          pointerEvents: "none",
          ...movingOn,
          transition: { ...motionTokens.spring.smooth, ...movingNow },
        },
    transition: reduced ? still : motionTokens.spring.smooth,
  });
  const chip = {
    initial: reduced ? (false as const) : { opacity: 0, scale: 0.9, filter: blur(motionTokens.blur.soft) },
    animate: { opacity: 1, scale: 1, filter: blur(0) },
    exit: reduced
      ? { opacity: 0, transition: still }
      : { opacity: 0, scale: 0.9, filter: blur(motionTokens.blur.subtle), transition: leave },
    transition: reduced ? still : { ...enter, scale: motionTokens.spring.snappy },
  };
  const text = reduced ? { ...textMotion(true), initial: false as const } : textMotion(false);
  // 空提示等离场的 chip 淡出后再升起。
  const emptyText = reduced ? text : { ...text, transition: { ...enter, delay: motionTokens.duration.instant * 0.75 } };
  return (
    <div ref={root} className={styles.toolbar} role="group" aria-label={label}>
      <motion.div className={styles.frame} style={{ height: frameHeight }}>
        <div ref={list} className={styles.chips}>
          <AnimatePresence initial={false}>
            {filters.map((filter, index) => (
              <motion.span className={styles.slot} key={filter.id} {...slot(8)}>
                <motion.span className={styles.chip} {...chip}>
                  <span className={styles.chipLabel}>
                    {filter.label}
                    {filter.value ? (
                      <span className={styles.value}>
                        <span className={styles.separator}> · </span>
                        <MorphText text={filter.value} />
                      </span>
                    ) : null}
                  </span>
                  <button
                    type="button"
                    data-chip-remove={filter.id}
                    aria-label={`Remove ${filter.label}${filter.value ? `: ${filter.value}` : ""}`}
                    onClick={(event) => {
                      if (document.activeElement === event.currentTarget) pendingFocus.current = index;
                      onRemove(filter.id);
                    }}
                  >
                    <X size={14} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </motion.span>
              </motion.span>
            ))}
          </AnimatePresence>
          {/* 空提示压在首端而不是占流内位置，所以在 chip 原来的地方淡入，不会跟着收起的槽位横穿整行。 */}
          <AnimatePresence initial={false}>
            {filters.length ? null : (
              <motion.span key="empty" className={styles.empty} {...emptyText}>
                No filters applied
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
      <div className={styles.actions}>
        {addFilter ? (
          <FilterMenu
            fields={addFilter.fields}
            onSelect={addFilter.onAdd}
            active={filters}
            label={addFilter.label}
            align={addFilter.align}
          />
        ) : null}
        {children}
        <AnimatePresence initial={false}>
          {filters.length > 0 ? (
            <motion.span key="clear" className={styles.slot} {...slot(12)}>
              <button
                className={styles.clear}
                type="button"
                onClick={() => {
                  pendingFocus.current = -1;
                  onClearAll?.();
                }}
              >
                <motion.span className={styles.clearText} {...text}>
                  Clear all
                </motion.span>
              </button>
            </motion.span>
          ) : null}
        </AnimatePresence>
      </div>
      <span className={styles.srOnly} role="status">
        {message}
      </span>
    </div>
  );
}