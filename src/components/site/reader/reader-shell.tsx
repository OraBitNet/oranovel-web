"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, List, Settings2 } from "lucide-react";

import { Button } from "@/components/uiora/button/button";
import { Drawer, DrawerContent } from "@/components/uiora/drawer/drawer";
import { SegmentedControl } from "@/components/uiora/segmented-control/segmented-control";
import { Slider } from "@/components/uiora/slider/slider";
import { Switch } from "@/components/uiora/switch/switch";
import type { TocLastRead, TocPage } from "@/lib/api/site";
import { ReaderPrefsContext, useNarrow, useReaderPrefs } from "./reader-prefs";
import { ReaderDock } from "./reader-dock";
import { ReaderToc } from "./reader-toc";
import { TtsPlayer } from "./tts-player";
import styles from "./reader.module.css";

const FONT_STACK = {
  serif: `"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", "SimSun", serif`,
  sans: "var(--font-body)",
} as const;

/**
 * 阅读器外壳。
 *
 * 目录**不占版面**：桌面点击工具条「目录」从左侧滑出抽屉，手机从底部升起。
 * 正文始终以 `--rd-measure` 在视口中居中 —— 目录如果参与栅格，正文会被推到
 * 右侧（旧实现的 264px 左栏就是这样）。
 *
 * 正文由 Server Component 作为 children 传进来：章节内容始终是服务端渲染的，
 * 客户端只接管交互。排版偏好通过 CSS 变量下发到 .reader 根节点。
 */
export function ReaderShell({
  bookId,
  bookTitle,
  chapter,
  toc,
  lastRead,
  prevHref,
  nextHref,
  loggedIn,
  audioUrl,
  audioStatus,
  audioError,
  audioDuration,
  canRequestAudio,
  ttsEnabled,
  children,
}: {
  bookId: number;
  bookTitle: string;
  chapter: { id: number; chapter_no: number; title: string; word_count: number };
  toc: TocPage;
  lastRead: TocLastRead | null;
  prevHref: string | null;
  nextHref: string | null;
  loggedIn: boolean;
  audioUrl: string;
  audioStatus: string;
  audioError: string;
  audioDuration: number;
  canRequestAudio: boolean;
  /** 后台听书总开关；关闭时连胶囊入口一起隐藏。 */
  ttsEnabled: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const narrow = useNarrow();
  const api = useReaderPrefs(loggedIn);
  const { prefs } = api;

  const [tocOpen, setTocOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [progress, setProgress] = useState(0);

  // 进度条：直接读滚动位置，rAF 合并。不用 IntersectionObserver —— 正文只有
  // 一个容器，整页滚动比例就是阅读进度。
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const doc = document.documentElement;
      const total = doc.scrollHeight - window.innerHeight;
      setProgress(total > 0 ? Math.min(1, Math.max(0, window.scrollY / total)) : 0);
    };
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [chapter.id]);

  const go = useCallback((href: string | null) => {
    if (href) router.push(href);
  }, [router]);

  // 回到「上次读到」的那一章时，滚回上次停下的段落。
  // 每个章节只执行一次：读者自己往下滚之后再触发一次会把人拽回去。
  const restored = useRef(0);
  useEffect(() => {
    if (!lastRead || lastRead.chapter_id !== chapter.id || !lastRead.para_hash) return;
    if (restored.current === chapter.id) return;
    restored.current = chapter.id;
    const target = document.querySelector<HTMLElement>(
      `[data-para="${CSS.escape(lastRead.para_hash)}"]`,
    );
    if (!target) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
  }, [chapter.id, lastRead]);

  // 键盘：←/→ 或 j/k 翻章，t 目录，s 设置。输入框内与有选区时不拦截。
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed) return;

      if (event.key === "ArrowLeft" || event.key === "j") go(prevHref);
      if (event.key === "ArrowRight" || event.key === "k") go(nextHref);
      if (event.key === "t") setTocOpen(true);
      if (event.key === "s") setSettingsOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, prevHref, nextHref]);

  const vars = useMemo(
    () =>
      ({
        "--rd-fs": `${prefs.fontSize}px`,
        "--rd-lh": String(prefs.lineHeight),
        "--rd-measure": `${prefs.measure}px`,
        "--rd-font": FONT_STACK[prefs.font],
      }) as CSSProperties,
    [prefs.fontSize, prefs.lineHeight, prefs.measure, prefs.font],
  );

  return (
    <ReaderPrefsContext.Provider value={api}>
      <div className={styles.reader} style={vars}>
        <div className={styles.toolbar}>
          <div className={styles.toolbarInner}>
            <div className={styles.toolbarSide}>
              <button
                type="button"
                className={styles.tocButton}
                onClick={() => setTocOpen(true)}
                aria-label="打开目录"
              >
                <List size={17} strokeWidth={1.75} />
                <span className={styles.tocLabel}>目录</span>
              </button>
              <Link href={`/books/${bookId}`} className={`${styles.chapterBack} ${styles.onlyWide}`}>
                {bookTitle}
              </Link>
            </div>

            <p className={styles.toolbarTitle}>
              <span className={styles.toolbarNo}>第 {chapter.chapter_no} 章</span>
              <b>{chapter.title}</b>
            </p>

            <div className={styles.toolbarSide} data-align="end">
              <span className={`${styles.percent} ${styles.onlyWide}`} aria-hidden="true">
                {Math.round(progress * 100)}%
              </span>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => go(prevHref)}
                disabled={!prevHref}
                aria-label="上一章"
              >
                <ChevronLeft size={18} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => go(nextHref)}
                disabled={!nextHref}
                aria-label="下一章"
              >
                <ChevronRight size={18} strokeWidth={1.75} />
              </button>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => setSettingsOpen(true)}
                aria-label="阅读设置"
              >
                <Settings2 size={17} strokeWidth={1.75} />
              </button>
            </div>
          </div>
          <div
            className={styles.progressTrack}
            role="progressbar"
            aria-label="阅读进度"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <div className={styles.progressFill} style={{ transform: `scaleX(${progress})` }} />
          </div>
        </div>

        <div className={styles.body}>
          <div className={styles.column}>
            {/* 纸面由外壳持有：主题是客户端偏好，正文仍由服务端渲染成静态标记。 */}
            <article className={styles.article} data-theme={prefs.theme}>
              {children}
            </article>
          </div>
        </div>

        <Drawer open={tocOpen} onOpenChange={setTocOpen}>
          <DrawerContent
            title="目录"
            description={`第 ${chapter.chapter_no} 章 · 共 ${toc.total} 章`}
            side={narrow ? "bottom" : "left"}
            className={narrow ? styles.sheetFull : undefined}
          >
            <div className={styles.drawerFill}>
              <ReaderToc
                bookId={bookId}
                currentId={chapter.id}
                currentNo={chapter.chapter_no}
                initial={toc}
                lastRead={lastRead}
                onNavigate={() => setTocOpen(false)}
              />
            </div>
          </DrawerContent>
        </Drawer>

        <Drawer open={settingsOpen} onOpenChange={setSettingsOpen}>
          <DrawerContent
            title="阅读设置"
            description={loggedIn ? "已登录：设置会同步到其他设备" : "仅保存在这台设备"}
            side={narrow ? "bottom" : "right"}
            className={narrow ? styles.sheetTall : undefined}
          >
            <div className={styles.settings}>
              <div className={styles.field}>
                <div className={styles.fieldHead}>
                  <span>背景</span>
                </div>
                <div className={styles.themeSwatches}>
                  {(
                    [
                      ["paper", "纸"],
                      ["plain", "白"],
                      ["night", "夜"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      className={styles.themeSwatch}
                      data-theme={value}
                      data-picked={prefs.theme === value ? "" : undefined}
                      aria-pressed={prefs.theme === value}
                      onClick={() => api.setPref("theme", value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <Slider
                label="字号"
                value={prefs.fontSize}
                min={15}
                max={26}
                step={1}
                showValue
                format={(value) => `${value}px`}
                onValueChange={(value) => api.setPref("fontSize", value)}
              />

              <Slider
                label="行高"
                value={prefs.lineHeight}
                min={1.5}
                max={2.6}
                step={0.05}
                showValue
                format={(value) => value.toFixed(2)}
                onValueChange={(value) => api.setPref("lineHeight", value)}
              />

              <div className={styles.onlyWide}>
                <Slider
                  label="栏宽"
                  value={prefs.measure}
                  min={560}
                  max={980}
                  step={20}
                  showValue
                  format={(value) => `${value}px`}
                  onValueChange={(value) => api.setPref("measure", value)}
                />
              </div>

              <SegmentedControl
                label="字体"
                fullWidth
                value={prefs.font}
                options={[
                  { value: "serif", label: "宋体" },
                  { value: "sans", label: "黑体" },
                ]}
                onValueChange={(value) => api.setPref("font", value as "serif" | "sans")}
              />

              <div>
                <div className={styles.switchRow}>
                  <span className={styles.switchLabel}>
                    段首缩进
                    <span className={styles.switchHint}>每段空两字，接近纸质排版</span>
                  </span>
                  <Switch
                    checked={prefs.indent}
                    onCheckedChange={(value) => api.setPref("indent", value)}
                    aria-label="段首缩进"
                  />
                </div>
                <div className={styles.switchRow}>
                  <span className={styles.switchLabel}>
                    段评角标
                    <span className={styles.switchHint}>段尾显示评论数，关闭后可用右键评论</span>
                  </span>
                  <Switch
                    checked={prefs.bubbles}
                    onCheckedChange={(value) => api.setPref("bubbles", value)}
                    aria-label="段评角标"
                  />
                </div>
                <div className={styles.switchRow}>
                  <span className={styles.switchLabel}>
                    自动续听
                    <span className={styles.switchHint}>本章播完自动进入下一章</span>
                  </span>
                  <Switch
                    checked={prefs.autoNext}
                    onCheckedChange={(value) => api.setPref("autoNext", value)}
                    aria-label="自动续听"
                  />
                </div>
              </div>

              <div className={styles.settingsFoot}>
                <span className={styles.syncNote}>
                  {loggedIn ? (api.synced ? "已与账号同步" : "修改后自动同步") : "未登录：只记在本机"}
                </span>
                <Button variant="ghost" size="sm" onClick={api.reset}>
                  恢复默认
                </Button>
              </div>
            </div>
          </DrawerContent>
        </Drawer>

        <ReaderDock
          prevHref={prevHref}
          nextHref={nextHref}
          onOpenToc={() => setTocOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {ttsEnabled ? (
          <TtsPlayer
            bookId={bookId}
            chapterId={chapter.id}
            chapterNo={chapter.chapter_no}
            title={chapter.title}
            audioUrl={audioUrl}
            status={audioStatus}
            errorDetail={audioError}
            duration={audioDuration}
            canRequest={canRequestAudio}
            nextHref={nextHref}
            autoNext={prefs.autoNext}
            onAutoNextChange={(value) => api.setPref("autoNext", value)}
          />
        ) : null}
      </div>
    </ReaderPrefsContext.Provider>
  );
}
