import type { ApiEnvelope } from "./types";
import { getAccessToken, setAccessToken } from "./token";
import { clearIdempotencyKey, idempotencyKey } from "./idempotency";

/** A failed API call. `details` carries field-level validation from the server. */
export class ApiError extends Error {
  /**
   * 会话失效已由全局处理器接管（提示与跳转）。
   * 调用方看到 true 时不要再弹 toast，否则同一次 401 会出现两条。
   */
  handled = false;

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  params?: Record<string, unknown>;
  body?: unknown;
  signal?: AbortSignal;
  /** Skip the bearer token (login, refresh). */
  anonymous?: boolean;
  /**
   * 前台会话模式：不读也不写管理端 access token，不触发管理端刷新。
   *
   * 前台的身份是 HttpOnly 的 oranovel_session，请求只要带 Cookie 即可；
   * 管理端的 refresh 端点对前台会话毫无作用，混用只会多一次 401 往返。
   */
  site?: boolean;
  /**
   * 由调用方指定的幂等键，覆盖「按请求签名派生」的默认行为。
   *
   * 默认键把请求体算进签名，换内容就等于换键 —— 这对「一次点击一次提交」
   * 刚好合适，却挡不住「首次提交已生效、响应丢了」：作者在等响应的间隙又
   * 打了几行字，重试时会算出新键，服务端于是再建一章。这类请求需要调用方
   * 自己持有一个「同一个意图」期间不变的键（见码字台的自动建章）。
   */
  idempotencyKey?: string;
}

/**
 * API 前缀。前后端分域部署，浏览器直连 API 子域，因此不能再用同源的 "/api/v1"。
 * 通过 NEXT_PUBLIC_API_BASE 注入（例如 https://api.example.com/api/v1）。
 */
const BASE = (process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8080/api/v1").replace(/\/$/, "");

/** 登录相关端点：不做 401 后刷新重试，避免密码错误触发循环。 */
const AUTH_NO_RETRY = ["/admin/auth/login", "/admin/auth/refresh", "/admin/auth/logout"];

let refreshInFlight: Promise<boolean> | null = null;

/** Set by AuthProvider so a failed refresh can navigate without a full reload. */
let onUnauthorized: ((err: ApiError) => void) | null = null;

export function setUnauthorizedHandler(fn: ((err: ApiError) => void) | null): void {
  onUnauthorized = fn;
}

/** Set by SiteSessionGuard so a site request that loses its session can prompt and redirect. */
let onSiteUnauthorized: ((err: ApiError) => void) | null = null;

export function setSiteUnauthorizedHandler(fn: ((err: ApiError) => void) | null): void {
  onSiteUnauthorized = fn;
}

function buildQuery(params?: Record<string, unknown>): string {
  if (!params) return "";
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (value === "") continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

async function refreshToken(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${BASE}/admin/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) return false;
      const envelope = (await res.json()) as ApiEnvelope<{ access_token: string }>;
      const token = envelope.data?.access_token;
      if (!token) return false;
      setAccessToken(token);
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

/**
 * Parse the envelope and throw an `ApiError` for a failed response.
 *
 * Shared by the JSON and multipart paths so an upload failure surfaces the
 * same code, message, and field details as any other write.
 */
async function readEnvelope<T>(res: Response): Promise<ApiEnvelope<T>> {
  let envelope: ApiEnvelope<T> | null = null;
  try {
    envelope = (await res.json()) as ApiEnvelope<T>;
  } catch {
    envelope = null;
  }

  if (!res.ok || envelope?.success === false) {
    const err = envelope?.error;
    throw new ApiError(
      res.status,
      err?.code ?? envelope?.code ?? "error",
      envelope?.message || err?.message || `请求失败（${res.status}）`,
      err?.details,
      envelope?.request_id,
    );
  }
  return envelope ?? ({ success: true, data: undefined as T } as ApiEnvelope<T>);
}

/**
 * Perform an API request and return the envelope.
 *
 * Writes get an Idempotency-Key derived from the request signature; the key is
 * reused across the single 401-refresh retry and cleared on success. Auth
 * endpoints never trigger a refresh, so a bad password cannot start a loop.
 */
export async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiEnvelope<T>> {
  const method = options.method ?? "GET";
  const url = `${BASE}${path}${buildQuery(options.params)}`;
  const isWrite = method !== "GET";
  const signature = `${method}:${url}:${options.body ? JSON.stringify(options.body) : ""}`;
  // 调用方给了键就完全交给它：既不用签名派生，也不在成功后清掉 ——
  // 这个键的生命周期由调用方掌握（同一个意图可能要重试很多次）。
  const explicitKey = options.idempotencyKey?.trim() || "";

  const send = async (): Promise<Response> => {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    const token = options.anonymous || options.site ? null : getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (isWrite) headers["Idempotency-Key"] = explicitKey || idempotencyKey(signature);

    return fetch(url, {
      method,
      headers,
      // 跨子域请求必须显式携带 Cookie，否则刷新令牌与会话都发不出去。
      credentials: "include",
      signal: options.signal,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  };

  // 内存里没有 access token 时先换新，再发业务请求：
  // 刷新页面后令牌必然为空，直接带空 token 请求会先吃一个 401 再重试，
  // 每次进入后台都多一次往返（控制台也会刷一排 401）。
  if (!options.anonymous && !options.site && !getAccessToken()) {
    // 刷新失败不在这里抛错：AuthProvider 的会话恢复依赖 me() 的失败信号，
    // 由它决定跳登录。这里只负责"有令牌就带上"，请求本身仍照常发出。
    await refreshToken();
  }

  let res = await send();

  // 只有 login/refresh/logout 不做 401 重试：密码错误不能触发刷新循环。
  // /admin/auth/me 必须重试——它是"用 refresh Cookie 静默恢复会话"的兜底。
  const isAuthPath = AUTH_NO_RETRY.some((p) => path === p || path.startsWith(p + "?"));
  let unauthorized = false;
  if (res.status === 401 && !options.anonymous && !options.site && !isAuthPath) {
    const refreshed = await refreshToken();
    if (refreshed) {
      res = await send();
      if (res.status === 401) {
        setAccessToken(null);
        unauthorized = true;
      }
    } else {
      setAccessToken(null);
      unauthorized = true;
    }
  }
  // 前台的身份是 HttpOnly 会话 Cookie；401 意味着会话已失效（或访客尚未登录），
  // 交给 SiteSessionGuard 统一提示，调用方不再各弹一条。登录/注册端点除外：
  // 它们的 401 是「密码错误」这类表单错误，必须留给页面就地显示。
  if (res.status === 401 && options.site && !path.startsWith("/user/auth/")) unauthorized = true;

  let envelope: ApiEnvelope<T>;
  try {
    envelope = await readEnvelope<T>(res);
  } catch (err) {
    if (unauthorized && err instanceof ApiError) {
      const handler = options.site ? onSiteUnauthorized : onUnauthorized;
      if (handler) {
        err.handled = true;
        handler(err);
      }
    }
    throw err;
  }
  if (isWrite && !explicitKey) clearIdempotencyKey(signature);
  return envelope;
}

/**
 * Multipart write (file upload) with the same auth, refresh, and error path as
 * `request`. No `Content-Type` is set: the browser must add the boundary.
 */
export async function requestForm<T>(
  path: string,
  form: FormData,
  options: Pick<RequestOptions, "site" | "signal"> = {},
): Promise<ApiEnvelope<T>> {
  const url = `${BASE}${path}`;
  const signature = `POST:${url}:form`;
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Idempotency-Key": idempotencyKey(signature),
  };

  const send = async (): Promise<Response> => {
    const active = { ...headers };
    const token = options.site ? null : getAccessToken();
    if (token) active.Authorization = `Bearer ${token}`;
    return fetch(url, {
      method: "POST",
      headers: active,
      credentials: "include",
      signal: options.signal,
      body: form,
    });
  };

  if (!options.site && !getAccessToken()) await refreshToken();

  let res = await send();
  let unauthorized = false;
  if (res.status === 401 && !options.site) {
    const refreshed = await refreshToken();
    if (refreshed) {
      res = await send();
      if (res.status === 401) {
        setAccessToken(null);
        unauthorized = true;
      }
    } else {
      setAccessToken(null);
      unauthorized = true;
    }
  }
  if (res.status === 401 && options.site && !path.startsWith("/user/auth/")) unauthorized = true;

  let envelope: ApiEnvelope<T>;
  try {
    envelope = await readEnvelope<T>(res);
  } catch (err) {
    if (unauthorized && err instanceof ApiError) {
      const handler = options.site ? onSiteUnauthorized : onUnauthorized;
      if (handler) {
        err.handled = true;
        handler(err);
      }
    }
    throw err;
  }
  clearIdempotencyKey(signature);
  return envelope;
}

/**
 * Fetch a binary response (CSV export) with the same auth and refresh path as
 * `request`. Errors arrive as a JSON envelope, so they are unwrapped into an
 * `ApiError` rather than handed back as a blob.
 */
export async function requestBlob(
  path: string,
  options: RequestOptions = {},
): Promise<Blob> {
  const method = options.method ?? "GET";
  const url = `${BASE}${path}${buildQuery(options.params)}`;

  const send = async (): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    // 前台附件（如作者签署凭证）只认 HttpOnly 会话 Cookie，不能带管理端令牌。
    const token = options.anonymous || options.site ? null : getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(url, {
      method,
      headers,
      credentials: "include",
      signal: options.signal,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  };

  let res = await send();
  // 只有 login/refresh/logout 不做 401 重试：密码错误不能触发刷新循环。
  // /admin/auth/me 必须重试——它正是"刷新页面后用 refresh Cookie 静默恢复会话"
  // 的第一步，把它排除在外会让刷新后必然掉登录态。
  const isAuthPath = AUTH_NO_RETRY.some((p) => path === p || path.startsWith(p + "?"));
  let unauthorized = false;
  if (res.status === 401 && !options.anonymous && !options.site && !isAuthPath) {
    const refreshed = await refreshToken();
    if (refreshed) {
      res = await send();
      if (res.status === 401) {
        setAccessToken(null);
        unauthorized = true;
      }
    } else {
      setAccessToken(null);
      unauthorized = true;
    }
  }
  if (res.status === 401 && options.site) unauthorized = true;

  if (!res.ok) {
    let envelope: ApiEnvelope<unknown> | null = null;
    try {
      envelope = (await res.json()) as ApiEnvelope<unknown>;
    } catch {
      envelope = null;
    }
    const err = envelope?.error;
    const apiErr = new ApiError(
      res.status,
      err?.code ?? envelope?.code ?? "error",
      envelope?.message || err?.message || `请求失败（${res.status}）`,
      err?.details,
      envelope?.request_id,
    );
    if (unauthorized) {
      const handler = options.site ? onSiteUnauthorized : onUnauthorized;
      if (handler) {
        apiErr.handled = true;
        handler(apiErr);
      }
    }
    throw apiErr;
  }

  return await res.blob();
}
