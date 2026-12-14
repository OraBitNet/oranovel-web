"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";

import { ApiError, setUnauthorizedHandler } from "@/lib/api/client";
import { authApi } from "@/lib/api";
import { setAccessToken } from "@/lib/api/token";
import type { SessionUser } from "@/lib/api/types";
import { useAppToast } from "@/lib/toast/app-toast";

interface AuthState {
  user: SessionUser | null;
  loading: boolean;
  has: (permission: string) => boolean;
  hasAny: (...permissions: string[]) => boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/**
 * 管理端会话上下文。
 *
 * 与旧 SPA 的差异：
 *   - 不再依赖 react-router 的 useNavigate，改用 next/navigation；
 *   - 启动时无论内存里有没有 access token 都先尝试静默刷新——令牌只存内存，
 *     刷新页面后必然为空，唯一能恢复会话的就是 HttpOnly 刷新 Cookie。
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useAppToast();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  // 处理器闭包里的 user 会停在注册时；用 ref 判断「本次访问是否真的建立过会话」。
  const userRef = useRef<SessionUser | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  // 会话中途刷新失败：清本地状态并回登录页，带上当前路径作为 next。
  useEffect(() => {
    setUnauthorizedHandler((err) => {
      // 直接访问 /admin 且从未登录时，静默跳转即可，不该提示「登录已过期」。
      const hadSession = userRef.current !== null;
      clearSession();
      if (hadSession) toast.error(err.message || "登录已过期，请重新登录");
      // 已经在登录页时不要再跳：否则 next 会被改写成 /admin/login，
      // 登录成功后又被送回登录页。
      if (pathname?.startsWith("/admin/login")) return;
      const next = encodeURIComponent(pathname || "/admin");
      router.replace(`/admin/login?next=${next}`);
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession, router, pathname, toast]);

  // 恢复会话：先尝试 me()（令牌还在内存时直接命中），
  // 401 会由 client 触发一次 refresh 后自动重试；仍失败则视为未登录。
  useEffect(() => {
    let cancelled = false;
    authApi
      .me()
      .then((res) => {
        if (cancelled) return;
        const { user, roles, permissions } = res.data;
        setUser({ ...user, roles: roles ?? [], permissions: permissions ?? [] });
      })
      .catch(() => {
        if (!cancelled) clearSession();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  const login = useCallback(async (login: string, password: string) => {
    const res = await authApi.login(login, password);
    setAccessToken(res.data.access_token);
    const me = await authApi.me();
    const { user, roles, permissions } = me.data;
    setUser({ ...user, roles: roles ?? [], permissions: permissions ?? [] });
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      // 令牌已过期也要结束本地会话。
    }
    clearSession();
  }, [clearSession]);

  const value = useMemo<AuthState>(() => {
    const permissions = new Set(user?.permissions ?? []);
    const roles = new Set(user?.roles ?? []);
    const isSuper = roles.has("admin") || roles.has("super_admin");
    return {
      user,
      loading,
      has: (permission) => isSuper || permissions.has(permission),
      hasAny: (...wanted) => isSuper || wanted.some((p) => permissions.has(p)),
      login,
      logout,
    };
  }, [user, loading, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

// 供 RequireAuth / AdminShell 判断「是否已登录」时避免重复写 loading 分支。
export function useSessionReady(): { ready: boolean; user: SessionUser | null } {
  const { loading, user } = useAuth();
  return { ready: !loading, user };
}
