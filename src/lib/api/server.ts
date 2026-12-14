import "server-only";
import { cookies } from "next/headers";

// 服务端取数只走内网：Next 的 Server Component 与 Go API 之间不经过公网，
// 也就不用为 SSR 再解决一次跨域。浏览器侧才直连 NEXT_PUBLIC_API_BASE。
const BASE = (process.env.API_INTERNAL_URL ?? "http://localhost:8080").replace(/\/$/, "");
const PREFIX = "/api/v1";

/** 后端统一信封。前端只在 server.ts 里解开，业务组件拿到的是 data。 */
interface Envelope<T> {
  success: boolean;
  code?: string;
  data: T;
  message?: string;
  error?: { code?: string; message?: string; details?: Record<string, unknown> };
  request_id?: string;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

/** 匿名可缓存请求：给定 revalidate 秒数与缓存 tag。 */
async function getCached<T>(
  path: string,
  opts: { revalidate?: number; tags?: string[] } = {},
): Promise<T | null> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${PREFIX}${path}`, {
      headers: { Accept: "application/json" },
      next: {
        revalidate: opts.revalidate ?? 60,
        tags: opts.tags ?? ["catalog"],
      },
    });
  } catch (err) {
    // 构建期或后端短暂不可达时不中断构建/渲染：公开页按「内容尚未就绪」降级。
    // 业务错误（4xx/5xx）仍照常抛出，避免把 bug 当成空数据藏起来。
    console.warn(`[api] ${path} unreachable: ${(err as Error).message}`);
    return null;
  }
  return unwrap<T>(res, path);
}

/**
 * 带登录态的请求：把 Next 收到的 cookie 原样转给 Go，由服务端会话判定身份。
 *
 * 必须 no-store：响应里可能含「已购章节」「已点赞」等用户私有状态，
 * 进入共享缓存会串号。
 */
async function getUser<T>(path: string): Promise<T | null> {
  const jar = await cookies();
  let res: Response;
  try {
    res = await fetch(`${BASE}${PREFIX}${path}`, {
      headers: { Accept: "application/json", Cookie: jar.toString() },
      cache: "no-store",
    });
  } catch (err) {
    console.warn(`[api] ${path} unreachable: ${(err as Error).message}`);
    return null;
  }
  return unwrap<T>(res, path);
}

async function unwrap<T>(res: Response, path: string): Promise<T | null> {  if (res.status === 404) return null;
  // 未安装是部署初期的正常状态（安装向导还没走完），不是错误：
  // 公开页据此渲染「内容尚未就绪」而不是 500。其余非 2xx 仍照常抛出，
  // 避免把真正的 bug 当成空数据藏起来。
  if (res.status === 503) {
    const body = await res.clone().json().catch(() => null);
    if (body?.error?.code === "not_installed") return null;
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`GET ${path} -> ${res.status} ${body.slice(0, 200)}`);
  }
  const env = (await res.json()) as Envelope<T>;
  if (!env.success) {
    throw new Error(`GET ${path} -> ${env.error?.code ?? "error"}: ${env.message ?? ""}`);
  }
  return env.data;
}

export { getCached, getUser };

/**
 * 内容页取数的三态结果。
 *
 * `getCached` 把「连接失败」与「404」都表达成 null，调用方无法区分。
 * 对协议与公告页来说这个区别是必须的：把后端抖动渲染成 404，等于告诉
 * 搜索引擎「这个页面没了」，而协议页的索引丢失是不可逆的损害。
 */
export type Fetched<T> =
  | { state: "ok"; data: T }
  | { state: "missing" }
  | { state: "unavailable" };

/**
 * 内容页专用取数：区分 200 / 404 / 不可用。
 *
 * 只服务 /terms、/privacy、/p/[slug]，不改动 getCached 的既有行为——
 * 其余页面依赖「null 表示内容尚未就绪」的旧语义。
 *
 * 缓存语义仍是纯时间驱动：后端短暂不可达时 Next 会继续服务上一次的
 * 渲染结果，真正暴露给用户的只有「缓存冷 + 后端不可用」这一个窄窗口。
 */
export async function getCachedStrict<T>(
  path: string,
  opts: { revalidate?: number; tags?: string[] } = {},
): Promise<Fetched<T>> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${PREFIX}${path}`, {
      headers: { Accept: "application/json" },
      next: {
        revalidate: opts.revalidate ?? 60,
        tags: opts.tags ?? ["catalog"],
      },
    });
  } catch (err) {
    console.warn(`[api] ${path} unreachable: ${(err as Error).message}`);
    return { state: "unavailable" };
  }
  if (res.status === 404) return { state: "missing" };
  if (res.status === 503) {
    const body = await res.clone().json().catch(() => null);
    // 未安装沿用现有向导跳转语义，按「不存在」处理。
    if (body?.error?.code === "not_installed") return { state: "missing" };
    return { state: "unavailable" };
  }
  if (!res.ok) {
    console.warn(`[api] ${path} -> ${res.status}`);
    return { state: "unavailable" };
  }
  const env = (await res.json()) as Envelope<T>;
  if (!env.success) {
    console.warn(`[api] ${path} -> ${env.error?.code ?? "error"}`);
    return { state: "unavailable" };
  }
  return { state: "ok", data: env.data };
}
