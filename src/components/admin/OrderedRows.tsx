"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AnimatePresence, Reorder, motion, useDragControls, useMotionValue, useReducedMotion } from "motion/react";
import type { Transition } from "motion/react";
import { ChevronDown, GripVertical } from "lucide-react";

import { motionTokens } from "@/components/uiora/lib/motion-tokens";

/**
 * One row of an `OrderedRows` list.
 *
 * `title` and `detail` are the collapsed summary; `body` is the editor that
 * opens in place. Rows default collapsed, so a long list stays scannable.
 */
export interface OrderedRowItem {
  /** Stable key. Reordering rewrites this order and reports it. */
  id: string;
  title: string;
  detail?: string;
  /** Small leading visual in the summary row, such as an icon or status dot. */
  leading?: ReactNode;
  /** Trailing summary content before the expand chevron, such as a status badge. */
  trailing?: ReactNode;
  /** The inline editor. Omit for a list that only orders. */
  body?: ReactNode;
}

interface OrderedRowsProps {
  items: OrderedRowItem[];
  /** Called with the full new order after a drag or a keyboard move. */
  onReorder: (items: OrderedRowItem[]) => void;
  /** Accessible name for the list. */
  label: string;
  /** Empty-state slot, shown when there are no items. */
  empty?: ReactNode;
  /** Controlled open row. Leave it out to let the list manage it. */
  openId?: string | null;
  onOpenChange?: (id: string | null) => void;
}

const settle: Transition = { bounceStiffness: 520, bounceDamping: 40 };

/**
 * A vertical list that reorders by drag or arrow keys and expands one row at a
 * time to edit in place.
 *
 * It is the same motion Reorder engine the uiora ReorderableList uses (dragging
 * only starts from the grip, neighbours glide on a spring, keyboard arrows move
 * a focused row), extended with an inline editor slot. It is controlled:
 * persist `onReorder`'s order when it changes.
 */
export function OrderedRows({ items, onReorder, label, empty, openId: openIdProp, onOpenChange }: OrderedRowsProps) {
  const [openIdInternal, setOpenIdInternal] = useState<string | null>(null);
  const openId = openIdProp === undefined ? openIdInternal : openIdProp;
  const [moved, setMoved] = useState<string | null>(null);
  const handles = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    if (!moved) return;
    // Reordering moves DOM nodes, which can drop focus; keep it on the moved handle.
    const handle = handles.current.get(moved);
    if (handle && document.activeElement !== handle) handle.focus();
    const timer = window.setTimeout(() => setMoved(null), 260);
    return () => window.clearTimeout(timer);
  }, [moved, items]);

  function move(id: string, direction: -1 | 1) {
    const index = items.findIndex((item) => item.id === id);
    const next = index + direction;
    if (next < 0 || next >= items.length) return;
    const copy = [...items];
    [copy[index], copy[next]] = [copy[next]!, copy[index]!];
    setMoved(id);
    onReorder(copy);
  }

  if (items.length === 0) {
    return empty ? <>{empty}</> : null;
  }

  return (
    <Reorder.Group axis="y" values={items} onReorder={onReorder} className="ordered-rows" aria-label={label}>
      {items.map((item, index) => (
        <Row
          key={item.id}
          item={item}
          index={index}
          count={items.length}
          open={openId === item.id}
          onToggle={() => {
            const next = openId === item.id ? null : item.id;
            if (openIdProp === undefined) setOpenIdInternal(next);
            onOpenChange?.(next);
          }}
          onMove={move}
          lifted={moved === item.id}
          handleRef={(element) => {
            if (element) handles.current.set(item.id, element);
            else handles.current.delete(item.id);
          }}
        />
      ))}
    </Reorder.Group>
  );
}

function Row({
  item,
  index,
  count,
  open,
  onToggle,
  onMove,
  lifted,
  handleRef,
}: {
  item: OrderedRowItem;
  index: number;
  count: number;
  open: boolean;
  onToggle: () => void;
  onMove: (id: string, direction: -1 | 1) => void;
  lifted: boolean;
  handleRef: (element: HTMLButtonElement | null) => void;
}) {
  const controls = useDragControls();
  const reduced = useReducedMotion() ?? false;
  const [dragging, setDragging] = useState(false);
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

  const raised = dragging || lifted || pressed;
  const y = useMotionValue(0);
  const expandable = item.body !== undefined && item.body !== null;

  return (
    <Reorder.Item
      value={item}
      dragControls={controls}
      dragListener={false}
      dragMomentum={false}
      dragTransition={settle}
      data-lifted={raised || undefined}
      data-open={open || undefined}
      style={{ y }}
      animate={{ scale: raised && !reduced ? 1.01 : 1 }}
      onDragStart={() => setDragging(true)}
      onDragEnd={() => {
        setDragging(false);
        if (reduced) y.jump(0);
      }}
      transition={reduced ? { duration: 0 } : { ...motionTokens.spring.smooth, scale: motionTokens.spring.snappy }}
      className="ordered-row"
    >
      <div className="ordered-row-head">
        <button
          ref={handleRef}
          type="button"
          className="ordered-row-handle"
          aria-label={`Adjust order. ${item.title}, position ${index + 1} of ${count}. Use arrow keys.`}
          onPointerDown={(event) => {
            if (event.button === 0) setPressed(true);
            controls.start(event);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              event.preventDefault();
              onMove(item.id, event.key === "ArrowUp" ? -1 : 1);
            }
          }}
        >
          <GripVertical size={16} aria-hidden="true" />
        </button>

        {expandable ? (
          <button
            type="button"
            className="ordered-row-summary"
            aria-expanded={open}
            onClick={onToggle}
          >
            {item.leading ? <span className="ordered-row-leading">{item.leading}</span> : null}
            <span className="ordered-row-copy">
              <strong className="ordered-row-title">{item.title}</strong>
              {item.detail ? <small className="ordered-row-detail">{item.detail}</small> : null}
            </span>
            {item.trailing ? <span className="ordered-row-trailing">{item.trailing}</span> : null}
            <motion.span
              className="ordered-row-chevron"
              initial={false}
              animate={{ rotate: open ? 180 : 0 }}
              transition={reduced ? { duration: 0 } : motionTokens.spring.snappy}
            >
              <ChevronDown size={16} aria-hidden="true" />
            </motion.span>
          </button>
        ) : (
          <div className="ordered-row-summary ordered-row-summary-static">
            {item.leading ? <span className="ordered-row-leading">{item.leading}</span> : null}
            <span className="ordered-row-copy">
              <strong className="ordered-row-title">{item.title}</strong>
              {item.detail ? <small className="ordered-row-detail">{item.detail}</small> : null}
            </span>
            {item.trailing ? <span className="ordered-row-trailing">{item.trailing}</span> : null}
          </div>
        )}

        <span className="ordered-row-position" aria-hidden="true">
          {String(index + 1).padStart(2, "0")}
        </span>
      </div>

      {expandable ? (
        <AnimatePresence initial={false}>
          {open ? (
            <motion.div
              key="body"
              className="ordered-row-body"
              initial={reduced ? false : { height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
              transition={
                reduced
                  ? { duration: 0 }
                  : {
                      height: motionTokens.spring.smooth,
                      opacity: { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] },
                    }
              }
            >
              <div className="ordered-row-body-inner">{item.body}</div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      ) : null}
    </Reorder.Item>
  );
}

export default OrderedRows;
