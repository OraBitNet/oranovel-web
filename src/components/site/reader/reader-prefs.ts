"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { siteReaderApi } from "@/lib/api/site";

/** 服务端没有 layout effect；用它把「挂载前读本地偏好」这件事做成同构的。 */
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * 阅读器自定义项。
 *
 * 三条存取路径，优先级从高到低：
 *   1. 登录用户的云端快照（`user_profiles.prefs.reader`）—— 换设备同一份体验；
 *   2. 本机 localStorage —— 匿名读者也要能记住设置，否则每次翻章都在调字号；
 *   3. 默认值 —— 只在两者都没有时使用。
 *
 * 写入永远是「先本机、后云端」：本机写入是同步的，翻页立即生效；云端是
 * 防抖后的后台请求，失败静默（设置丢了不影响阅读，弹错反而打断）。
 */

export type ReaderTheme = "paper" | "plain" | "night";
export type ReaderFont = "serif" | "sans";

export interface ReaderPrefs {
  /** 正文字号，px。上限受行宽约束：太大时一行放不下 30 个字。 */
  fontSize: number;
  /** 行高倍数。中文正文的舒适区在 1.7–2.0。 */
  lineHeight: number;
  /** 正文行宽（文字列），px；纸张内边距不计入。桌面上这是「一行多少字」的唯一旋钮。 */
  measure: number;
  font: ReaderFont;
  theme: ReaderTheme;
  /** 段首缩进两字。网文读者对此分歧很大，所以做成开关。 */
  indent: boolean;
  /** 段评角标。关掉后正文更干净，入口仍在右键菜单里。 */
  bubbles: boolean;
  /** 音频播完后自动进下一章。 */
  autoNext: boolean;
}

export const READER_PREFS_DEFAULT: ReaderPrefs = {
  fontSize: 18,
  lineHeight: 1.95,
  measure: 800,
  font: "serif",
  theme: "paper",
  indent: true,
  bubbles: true,
  autoNext: true,
};

/** 取值区间同时充当「读回来的脏数据」的守卫。 */
const RANGES = {
  fontSize: [15, 26],
  lineHeight: [1.5, 2.6],
  measure: [560, 980],
} as const satisfies Record<string, readonly [number, number]>;

const THEMES: ReaderTheme[] = ["paper", "plain", "night"];
const FONTS: ReaderFont[] = ["serif", "sans"];

const KEY = "oranovel:reader:prefs:v1";

function clamp(value: number, [min, max]: readonly [number, number]) {
  return Math.min(max, Math.max(min, Math.round(value * 100) / 100));
}

/**
 * 把任意来源的对象归一化成合法偏好。
 *
 * 逐字段校验而不是整份信任：云端可能存着旧版本的键，也允许被手工改过；
 * 一个 `fontSize: "big"` 就足以让整页排版塌掉。
 */
export function normalizePrefs(raw: unknown): ReaderPrefs {
  const out = { ...READER_PREFS_DEFAULT };
  if (!raw || typeof raw !== "object") return out;
  const src = raw as Record<string, unknown>;

  if (typeof src.fontSize === "number" && Number.isFinite(src.fontSize)) {
    out.fontSize = clamp(src.fontSize, RANGES.fontSize);
  }
  if (typeof src.lineHeight === "number" && Number.isFinite(src.lineHeight)) {
    out.lineHeight = clamp(src.lineHeight, RANGES.lineHeight);
  }
  if (typeof src.measure === "number" && Number.isFinite(src.measure)) {
    out.measure = clamp(src.measure, RANGES.measure);
  }
  if (typeof src.font === "string" && FONTS.includes(src.font as ReaderFont)) {
    out.font = src.font as ReaderFont;
  }
  if (typeof src.theme === "string" && THEMES.includes(src.theme as ReaderTheme)) {
    out.theme = src.theme as ReaderTheme;
  }
  if (typeof src.indent === "boolean") out.indent = src.indent;
  if (typeof src.bubbles === "boolean") out.bubbles = src.bubbles;
  if (typeof src.autoNext === "boolean") out.autoNext = src.autoNext;
  return out;
}

function readLocal(): ReaderPrefs | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    return normalizePrefs(JSON.parse(raw));
  } catch {
    // 隐私模式下 localStorage 会抛，存了半截的 JSON 也会抛。
    return null;
  }
}

function writeLocal(prefs: ReaderPrefs) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* 存不下就算了：本轮会话内设置仍然有效。 */
  }
}

/**
 * 把设置页保存过的快照写回本机。
 *
 * 阅读器启动时先读本机、再用云端覆盖，但本机与云端不一致的那一小段时间里
 * 读者看到的是旧值。设置页保存后同步写一次，切回阅读器就是新设置。
 */
export function cacheReaderPrefs(prefs: ReaderPrefs) {
  writeLocal(prefs);
}

/**
 * 管理阅读器偏好。
 *
 * 返回的 `prefs` 在首帧是默认值（服务端渲染时没有 localStorage），挂载后
 * 立刻切到真实值。这段差异只影响观感不影响正确性，因此不做首屏占位。
 */
export function useReaderPrefs(loggedIn: boolean) {
  const [prefs, setPrefs] = useState<ReaderPrefs>(READER_PREFS_DEFAULT);
  const [synced, setSynced] = useState(false);
  const timer = useRef(0);
  // 云端拉取只做一次；后续写回不再回读，避免自己把自己的输入盖掉。
  const pulled = useRef(false);
  const dirty = useRef(false);

  // 本机偏好在首帧之后、绘制之前应用：夜间模式的人不该先看到一屏白光。
  useIsomorphicLayoutEffect(() => {
    const local = readLocal();
    if (local) setPrefs(local);
  }, []);

  // 云端快照稍后到：它只覆盖「本机还没动过」的情况。
  useEffect(() => {
    if (!loggedIn) return;
    let cancelled = false;
    siteReaderApi
      .getPrefs()
      .then((res) => {
        if (cancelled || !res.prefs) return;
        // 本机已经有改动时不覆盖：读者刚调完字号，云端旧快照不该把它顶回去。
        if (dirty.current) return;
        const merged = normalizePrefs(res.prefs);
        setPrefs(merged);
        writeLocal(merged);
        setSynced(true);
      })
      .catch(() => undefined)
      .finally(() => {
        pulled.current = true;
      });

    return () => {
      cancelled = true;
    };
  }, [loggedIn]);

  const persist = useCallback(
    (next: ReaderPrefs) => {
      writeLocal(next);
      if (!loggedIn || !pulled.current) return;
      window.clearTimeout(timer.current);
      // 200ms 防抖：滑杆拖动时每帧都会调 setPref，没必要每帧发一次 PUT。
      timer.current = window.setTimeout(() => {
        void siteReaderApi.savePrefs(next as unknown as Record<string, unknown>).catch(() => undefined);
      }, 800);
    },
    [loggedIn],
  );

  const setPref = useCallback(
    <K extends keyof ReaderPrefs>(key: K, value: ReaderPrefs[K]) => {
      dirty.current = true;
      setPrefs((current) => {
        const next = { ...current, [key]: value };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const reset = useCallback(() => {
    dirty.current = true;
    const next = { ...READER_PREFS_DEFAULT };
    setPrefs(next);
    persist(next);
  }, [persist]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return { prefs, setPref, reset, synced };
}

/** 判断是否窄屏（抽屉方向、工具栏精简都靠它）。实现放在 lib 里，写作台共用。 */
export { useNarrow } from "@/lib/use-narrow";

export interface ReaderPrefsApi {
  prefs: ReaderPrefs;
  setPref: <K extends keyof ReaderPrefs>(key: K, value: ReaderPrefs[K]) => void;
  reset: () => void;
  synced: boolean;
}

/**
 * 正文（Server Component 渲染）与外壳（Client）之间的偏好通道。
 *
 * 正文里的 `data-indent` / `data-bubbles` 必须由偏好驱动，但正文是服务端
 * 产出的静态标记；把偏好放在 context 里，交互层（ReaderSurface）读一次，
 * 写到正文容器的 data 属性上，CSS 负责其余部分 —— 不重新渲染 300 个段落。
 */
export const ReaderPrefsContext = createContext<ReaderPrefsApi | null>(null);

/** 在阅读器之外（例如单元测试或独立使用）取值时退回默认值。 */
export function useReaderPrefsContext(): ReaderPrefsApi {
  const value = useContext(ReaderPrefsContext);
  if (value) return value;
  return {
    prefs: READER_PREFS_DEFAULT,
    setPref: () => undefined,
    reset: () => undefined,
    synced: false,
  };
}
