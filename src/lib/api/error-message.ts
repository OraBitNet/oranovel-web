import { ApiError } from "./client";

/**
 * 统一错误文案解析。
 *
 * 后端 `message` 是首选文案（中文、面向用户）；状态码只在后端没给或不该展示时兜底。
 * 5xx 永远不透传原始错误，只给通用文案 + request_id，便于用户报障时对日志。
 */
export interface ErrorCopy {
  title: string;
  description?: string;
  /** 错误已由全局会话处理器接管，调用方不要再弹。 */
  silent?: boolean;
}

const FALLBACK = "请求失败，请稍后重试";

export function isAbortError(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  return (err as { name?: unknown }).name === "AbortError";
}

function fromApiError(err: ApiError, fallback: string): ErrorCopy {
  if (err.handled) return { title: "", silent: true };

  if (err.status === 401) return { title: err.message || "请先登录" };
  if (err.status === 403) return { title: err.message || "没有权限执行此操作" };
  if (err.status === 404) return { title: err.message || "内容不存在或已被删除" };
  if (err.status === 409) return { title: err.message || "当前状态不允许此操作" };
  if (err.status === 422) return { title: err.message || "请检查填写内容" };
  if (err.status === 429) return { title: err.message || "操作太频繁，请稍后再试" };
  if (err.status >= 500) {
    return {
      title: "服务暂时不可用，请稍后重试",
      description: err.requestId ? `请求 ID：${err.requestId}` : undefined,
    };
  }
  return { title: err.message || fallback };
}

export function apiErrorCopy(err: unknown, fallback = FALLBACK): ErrorCopy {
  if (isAbortError(err)) return { title: "", silent: true };
  if (err instanceof ApiError) return fromApiError(err, fallback);
  if (err instanceof TypeError) return { title: "网络连接失败，请检查网络后重试" };
  if (err instanceof Error) return { title: err.message || fallback };
  return { title: fallback };
}

/** 供表单内联错误与列表加载失败使用；已被全局处理器接管的错误返回空串。 */
export function apiErrorMessage(err: unknown, fallback?: string): string {
  const copy = apiErrorCopy(err, fallback);
  return copy.silent ? "" : copy.title;
}
