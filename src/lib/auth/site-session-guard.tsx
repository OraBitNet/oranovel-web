"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

import { setSiteUnauthorizedHandler, type ApiError } from "@/lib/api/client";
import { useAppToast } from "@/lib/toast/app-toast";

/**
 * 前台会话失效的统一出口。
 *
 * 后端对「没带会话」和「会话过期」已经给出不同文案，这里只负责把它弹出来，
 * 并在本次页面渲染时确实处于登录态的情况下把人送回登录页。访客点击需要登录的
 * 操作只提示、不跳转，页面本身已经有登录入口。
 */
export function SiteSessionGuard({ loggedIn }: { loggedIn: boolean }) {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const toast = useAppToast();

  useEffect(() => {
    setSiteUnauthorizedHandler((err: ApiError) => {
      // 该错误已被标记为 handled，统一在这里出提示，调用方不会重复弹。
      toast.error(err.message || "请先登录");
      if (!loggedIn) return;
      if (pathname.startsWith("/sign")) return;
      router.replace(`/sign?next=${encodeURIComponent(pathname)}`);
    });
    return () => setSiteUnauthorizedHandler(null);
  }, [loggedIn, pathname, router, toast]);

  return null;
}
