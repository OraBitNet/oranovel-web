/**
 * Access token storage.
 *
 * 只放内存。刷新页面后靠 HttpOnly 的刷新 Cookie 静默换新令牌（见
 * client.ts 的 refreshToken 与 AuthProvider 的启动流程），因此不需要
 * 把令牌落到 storage 里——任何可被脚本读取的存储都是 XSS 的提款机。
 */

const KEY = "oranovel.admin.access";

let memory: string | null = null;

export function getAccessToken(): string | null {
  return memory;
}

export function setAccessToken(token: string | null): void {
  memory = token;
  // 清理旧版本遗留在 sessionStorage 里的令牌，避免继续被脚本读到。
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Storage disabled: nothing to clean.
  }
}
