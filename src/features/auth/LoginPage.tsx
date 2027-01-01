"use client";

import { useState } from "react";
import Link from "next/link";
import { useAdminNavigate, useQueryParam } from "@/lib/admin/nav";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/uiora/button/button";
import { Input } from "@/components/uiora/input/input";
import { Alert } from "@/components/uiora/alert/alert";
import { useAuth } from "@/lib/auth/AuthProvider";
import { ApiError } from "@/lib/api/client";
import { installApi } from "@/lib/api";
import { installStatusKey } from "@/features/setup/useInstallWizard";

/** A safe post-login path: relative to the admin root, never protocol-relative. */
function safeNext(next: string | null): string {
  if (!next) return "/dashboard/overview";
  if (!next.startsWith("/") || next.startsWith("//")) return "/dashboard/overview";
  return next;
}

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useAdminNavigate();
  // The setup wizard hands the created username over in the query string.
  const initialUsername = useQueryParam("username") ?? "";
  const nextParam = useQueryParam("next");
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // Only used to offer the wizard link before the site is installed. A failed
  // call is not an error here: a missing install API simply hides the link.
  const installStatus = useQuery({
    queryKey: installStatusKey,
    queryFn: () => installApi.status(),
    staleTime: 60_000,
    retry: 0,
  });
  const notInstalled = installStatus.data?.data.installed === false;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      await login(username.trim(), password);
      navigate(safeNext(nextParam), { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "登录失败，请稍后再试");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h1>OraBit 后台</h1>
        <p className="login-card-sub">使用管理员账户登录</p>

        {error ? (
          <div style={{ marginBottom: "var(--space-4)" }}>
            <Alert tone="danger" title="登录失败">
              {error}
            </Alert>
          </div>
        ) : null}

        <form onSubmit={submit} className="stack">
          <Input
            label="用户名"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <Input
            label="密码"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <Button type="submit" loading={pending} className="btn-block">
            登录
          </Button>
        </form>

        {notInstalled ? (
          <p className="login-card-sub" style={{ marginTop: "var(--space-4)", marginBottom: 0 }}>
            尚未安装？<Link href="/admin/setup">前往安装向导</Link>
          </p>
        ) : null}
      </div>
    </div>
  );
}
