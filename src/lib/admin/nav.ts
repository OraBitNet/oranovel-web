import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * 旧 SPA（hash 路由）的 navigate 语义在 App Router 下的最小等价物。
 *
 * - 入参是「去掉 /admin 前缀」的后台内路径（sections.ts 里的 route 形状），
 *   由这里统一补前缀，调用点因此不需要知道部署在哪个 basePath 下。
 * - 支持字符串与 { replace } 选项，和 react-router 的调用形态一致，
 *   迁移时只替换 import，不改调用点。
 */
export function useAdminNavigate() {
  const router = useRouter();
  return useCallback(
    (to: string, opts?: { replace?: boolean }) => {
      const href = to.startsWith("/admin") ? to : `/admin${to.startsWith("/") ? "" : "/"}${to}`;
      if (opts?.replace) router.replace(href);
      else router.push(href);
    },
    [router],
  );
}

/** 读取查询参数（等价于 react-router 的 useSearchParams()[0].get）。 */
export function useQueryParam(key: string): string | null {
  return useSearchParams().get(key);
}

/** 当前后台内路径（去掉 /admin 前缀）。 */
export function useAdminPathname(): string {
  const pathname = usePathname();
  return pathname.replace(/^\/admin/, "") || "/";
}
