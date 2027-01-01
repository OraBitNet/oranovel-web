"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Copy, Link2, MessageSquarePlus } from "lucide-react";

import { ContextMenu } from "@/components/uiora/context-menu/context-menu";
import { useAppToast } from "@/lib/toast/app-toast";
import { ParaCommentDrawer } from "./para-comment-drawer";
import { useNarrow, useReaderPrefsContext } from "./reader-prefs";
import styles from "./reader.module.css";

interface Selection {
  /** 浮动工具条的锚点（选区顶部中点）。 */
  x: number;
  y: number;
  hash: string;
  text: string;
}

/**
 * 正文的可交互层。
 *
 * 正文段落由服务端渲染（SEO 与首屏都不依赖 JS），这一层只做三件事：
 *   1. 接管右键：把浏览器的原生菜单换成「评论/复制/复制链接」；
 *   2. 接管选区：选中文字后浮出一个小工具条（手机上这是唯一的入口，
 *      因为触屏没有右键）；
 *   3. 打开段评抽屉。
 *
 * 为什么不用 uiora 的 ContextMenu 直接包正文？它的语义是「点击也会打开菜单」，
 * 放在正文上会让每次点段落都弹菜单。这里用它，但用一层 onClick 冒泡截断
 * 掉了它的点击打开行为，只保留右键路径。
 */
export function ReaderSurface({
  bookId,
  chapterId,
  loggedIn,
  children,
}: {
  bookId: number;
  chapterId: number;
  loggedIn: boolean;
  children: ReactNode;
}) {
  const { prefs } = useReaderPrefsContext();
  const narrow = useNarrow();
  const toast = useAppToast();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const [bar, setBar] = useState<Selection | null>(null);
  const [openHash, setOpenHash] = useState("");
  const [snippet, setSnippet] = useState("");

  /** 从任意节点向上找到段落容器与它的哈希。 */
  const paraOf = useCallback((node: Node | null): HTMLElement | null => {
    const el = node?.nodeType === Node.TEXT_NODE ? node.parentElement : (node as HTMLElement | null);
    return el?.closest<HTMLElement>("[data-para]") ?? null;
  }, []);

  /** 段落正文。角标也是 <p> 的子节点，直接读 textContent 会把评论数带进正文。 */
  const textOf = useCallback((para: HTMLElement | null): string => {
    const node = para?.querySelector("p")?.firstChild;
    return node?.textContent ?? "";
  }, []);

  const openComments = useCallback(
    (para: HTMLElement | null, text?: string) => {
      if (!para) return;
      const hash = para.dataset.para ?? "";
      if (!hash) return;
      const body = text?.trim() || textOf(para);
      // 摘录控制在 90 字：抽屉里的引文是定位用的，不是复述。
      setSnippet(body.length > 90 ? `${body.slice(0, 90)}…` : body);
      setOpenHash(hash);
      setBar(null);
    },
    [textOf],
  );

  // 选区浮条：跟随 selectionchange，用 rAF 合并连续的拖动事件。
  useEffect(() => {
    let frame = 0;
    const compute = () => {
      frame = 0;
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        setBar(null);
        return;
      }
      const range = sel.getRangeAt(0);
      const para = paraOf(range.commonAncestorContainer);
      if (!para || !rootRef.current?.contains(para)) {
        setBar(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;
      const text = sel.toString();
      if (!text.trim()) {
        setBar(null);
        return;
      }
      setBar({ x: rect.left + rect.width / 2, y: rect.top, hash: para.dataset.para ?? "", text });
    };
    const onChange = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(compute);
    };
    document.addEventListener("selectionchange", onChange);
    return () => {
      document.removeEventListener("selectionchange", onChange);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [paraOf]);

  // 引用区滚动后浮条会脱离选区，直接收起；Esc 也收起。
  useEffect(() => {
    if (!bar) return;
    const hide = () => setBar(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    window.addEventListener("scroll", hide, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", hide);
      window.removeEventListener("keydown", onKey);
    };
  }, [bar]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("已复制");
    } catch {
      toast.error("复制失败，请手动选择");
    }
  };

  /** 右键的目标段落：以指针位置为准，选区块只是退路。 */
  const resolveTarget = (event: React.MouseEvent): HTMLElement | null => {
    const under = paraOf(event.target as Node);
    if (under) return under;
    const sel = window.getSelection();
    return sel && !sel.isCollapsed && sel.rangeCount > 0
      ? paraOf(sel.getRangeAt(0).commonAncestorContainer)
      : null;
  };

  /** 选区若落在目标段内就用选区，否则整段复制 —— 避免复制到上一次选中的旧文字。 */
  const copyTarget = (): string => {
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.rangeCount > 0) {
      const para = paraOf(sel.getRangeAt(0).commonAncestorContainer);
      if (para && para === targetRef.current) return sel.toString();
    }
    return textOf(targetRef.current);
  };

  const menuItems = [
    {
      id: "comment",
      label: "评论这一段",
      icon: <MessageSquarePlus size={15} />,
      onSelect: () => openComments(targetRef.current),
    },
    {
      id: "copy",
      label: "复制",
      icon: <Copy size={15} />,
      onSelect: () => {
        const text = copyTarget();
        if (text) void copy(text);
      },
    },
    {
      id: "link",
      label: "复制本章链接",
      icon: <Link2 size={15} />,
      onSelect: () => void copy(window.location.href),
    },
  ];

  return (
    <>
      <ContextMenu items={menuItems} label="正文操作">
        {/* onClick 在冒泡阶段截断，只阻断 ContextMenu 的「单击打开」，
            段评气泡自己的点击仍会先被下面这个处理函数拿到。 */}
        <div
          ref={rootRef}
          className={styles.prose}
          data-indent={prefs.indent ? "on" : "off"}
          data-bubbles={prefs.bubbles ? "on" : "off"}
          onClick={(event) => {
            const bubble = (event.target as HTMLElement).closest<HTMLElement>("[data-para-open]");
            // 冒泡到 ContextMenu 之前截断：它把「单击」也当成打开菜单。
            event.stopPropagation();
            if (bubble) {
              openComments(paraOf(bubble));
              return;
            }
            // 拖选文字后浏览器也会补一个 click，这时选区还没塌陷，不能把浮条收掉。
            const selection = window.getSelection();
            if (selection && !selection.isCollapsed) return;
            setBar(null);
          }}
          onContextMenu={(event) => {
            targetRef.current = resolveTarget(event);
          }}
        >
          {children}
        </div>
      </ContextMenu>

      {bar ? (
        <div
          className={styles.selectionBar}
          style={{
            left: bar.x,
            // 选区上方放不下时翻到下方，避免工具条被顶栏遮住。
            top: bar.y > 96 ? bar.y - 10 : bar.y + 46,
            transform: bar.y > 96 ? "translate(-50%, -100%)" : "translate(-50%, 0)",
          }}
          role="toolbar"
          aria-label="选中文字操作"
        >
          <button
            type="button"
            className={styles.selectionAction}
            onClick={() => {
              const para = rootRef.current?.querySelector<HTMLElement>(`[data-para="${bar.hash}"]`);
              openComments(para ?? null, bar.text);
            }}
          >
            <MessageSquarePlus size={14} strokeWidth={1.75} />
            段评
          </button>
          <button
            type="button"
            className={styles.selectionAction}
            onClick={() => {
              void copy(bar.text);
              setBar(null);
            }}
          >
            <Copy size={14} strokeWidth={1.75} />
            复制
          </button>
        </div>
      ) : null}

      <ParaCommentDrawer
        bookId={bookId}
        chapterId={chapterId}
        paraHash={openHash}
        snippet={snippet}
        loggedIn={loggedIn}
        side={narrow ? "bottom" : "right"}
        onClose={() => setOpenHash("")}
      />
    </>
  );
}
