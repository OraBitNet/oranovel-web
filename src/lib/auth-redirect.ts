/**
 * 登录后的跳转目标校验。
 *
 * 只接受站内绝对路径：开放重定向是登录页最常见的漏洞，攻击者把
 * `/sign?next=https://evil.example` 发给别人，受害者看到的是自己的登录页，
 * 登录后却落到钓鱼站。「//evil.com」在浏览器里同样是跨域，必须一并挡掉。
 */
export function safeNext(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

/** 把 next 拼进登录 / 注册的链接，保留回跳目标。 */
export function withNext(path: string, next: string): string {
  return next && next !== "/" ? `${path}?next=${encodeURIComponent(next)}` : path;
}
