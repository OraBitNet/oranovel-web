"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type ReactNode,
} from "react";

import {
  ToastStack,
  ToastStackProvider,
  useToastStack,
  type ToastOptions,
  type ToastType,
} from "@/components/uiora/toast-stack/toast-stack";
import { apiErrorCopy, isAbortError } from "@/lib/api/error-message";

/** 按类型固定生命周期：成功短暂停留，警告与错误留出阅读时间，loading 等 update。 */
const DURATION: Record<Exclude<ToastType, "loading">, number> = {
  success: 4500,
  info: 4500,
  warning: 7000,
  error: 7000,
};

/** 同一文案在该窗口内只弹一次，避免并发失败叠出一排相同提示。 */
const DEDUPE_MS = 3000;

export interface ToastPromiseOptions<T> {
  loading: string;
  success: string | ((value: T) => string);
  successDescription?: string | ((value: T) => string);
  error?: (err: unknown) => string;
  /** 失败由发起控件就地展示时置 true：只收起 loading，不再弹错误 toast。 */
  silentError?: boolean;
}

export interface AppToastApi {
  success: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
  warning: (title: string, description?: string) => string;
  error: (title: string, description?: string) => string;
  /** 错误对象直达 toast：AbortError 静默，全局已处理的会话错误也不重复弹。 */
  apiError: (err: unknown, fallback?: string) => void;
  /** 同一个 id 从 loading 变形为成功或失败，用于无法就地展示进度的长操作。 */
  promise: <T>(
    work: Promise<T> | (() => Promise<T>),
    options: ToastPromiseOptions<T>,
  ) => Promise<T>;
  update: (id: string, patch: Partial<Omit<ToastOptions, "id">>) => void;
  dismiss: (id?: string) => void;
}

const AppToastContext = createContext<AppToastApi | null>(null);

function ToastFacade({ children }: { children: ReactNode }) {
  const { toast, update, dismiss } = useToastStack();
  const seen = useRef(new Map<string, number>());
  const seq = useRef(0);

  const show = useCallback(
    (type: Exclude<ToastType, "loading">, title: string, description?: string) => {
      const key = `${type}|${title}|${description ?? ""}`;
      const now = Date.now();
      const at = seen.current.get(key);
      if (at !== undefined && now - at < DEDUPE_MS) return "";

      seen.current.set(key, now);
      if (seen.current.size > 64) {
        for (const [item, time] of seen.current) {
          if (now - time >= DEDUPE_MS) seen.current.delete(item);
        }
      }
      return toast({ type, title, description, duration: DURATION[type] });
    },
    [toast],
  );

  const value = useMemo<AppToastApi>(() => {
    const apiError = (err: unknown, fallback?: string) => {
      if (isAbortError(err)) return;
      const copy = apiErrorCopy(err, fallback);
      if (copy.silent || !copy.title) return;
      show("error", copy.title, copy.description);
    };

    return {
      success: (title, description) => show("success", title, description),
      info: (title, description) => show("info", title, description),
      warning: (title, description) => show("warning", title, description),
      error: (title, description) => show("error", title, description),
      apiError,
      update,
      dismiss,
      promise: async <T,>(
        work: Promise<T> | (() => Promise<T>),
        options: ToastPromiseOptions<T>,
      ) => {
        seq.current += 1;
        const id = `app-toast-${seq.current}`;
        toast({ id, type: "loading", title: options.loading, duration: Infinity });
        try {
          const result = typeof work === "function" ? await work() : await work;
          const title =
            typeof options.success === "function" ? options.success(result) : options.success;
          const description =
            typeof options.successDescription === "function"
              ? options.successDescription(result)
              : options.successDescription;
          update(id, { type: "success", title, description, duration: DURATION.success });
          return result;
        } catch (err) {
          if (options.silentError) {
            dismiss(id);
            throw err;
          }
          const copy = options.error ? undefined : apiErrorCopy(err);
          update(id, {
            type: "error",
            title: options.error?.(err) ?? copy?.title ?? "操作失败，请稍后重试",
            description: copy?.description,
            duration: DURATION.error,
          });
          throw err;
        }
      },
    };
  }, [dismiss, show, toast, update]);

  return <AppToastContext.Provider value={value}>{children}</AppToastContext.Provider>;
}

/**
 * 全站唯一的通知区。
 *
 * 三个布局（公开站、登录页、管理端）都挂这一层，参数只维护一份：时长、并发上限、
 * 去重窗口都在内部固定，调用方不再各自传 duration。
 */
export function AppToastProvider({ children }: { children: ReactNode }) {
  return (
    <ToastStackProvider duration={5000} limit={4}>
      <ToastFacade>{children}</ToastFacade>
      <ToastStack label="通知" position="bottom-right" visibleToasts={3} />
    </ToastStackProvider>
  );
}

export function useAppToast(): AppToastApi {
  const ctx = useContext(AppToastContext);
  if (!ctx) throw new Error("useAppToast 必须在 AppToastProvider 内使用");
  return ctx;
}
