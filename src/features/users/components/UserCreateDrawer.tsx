"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

import { usersApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { Drawer, DrawerContent } from "@/components/uiora/drawer/drawer";
import { Input } from "@/components/uiora/input/input";
import { PasswordField } from "@/components/uiora/password-field/password-field";
import { Select } from "@/components/uiora/select/select";

interface UserCreateDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

/** 后台建号：用户名、邮箱、昵称、密码与角色。 */
export function UserCreateDrawer({ open, onOpenChange, onCreated }: UserCreateDrawerProps) {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("user");
  const [error, setError] = useState("");
  const { user } = useAuth();
  // 建管理员等于放行后台；非管理员角色看不到这个选项（后端也会 403）。
  const canCreateAdmin = (user?.roles ?? []).includes("admin");

  const roles = useQuery({
    queryKey: ["user-roles"],
    queryFn: () => usersApi.roles(),
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  const roleOptions = (roles.data?.data?.items ?? [])
    .filter((item) => item.key !== "admin" || canCreateAdmin)
    .map((item) => ({
      value: item.key,
      label: item.name || item.key,
    }));

  const create = useMutation({
    mutationFn: () =>
      usersApi.create({
        username: username.trim(),
        email: email.trim(),
        display_name: displayName.trim(),
        password,
        role,
      }),
    onSuccess: () => {
      reset();
      onOpenChange(false);
      onCreated();
    },
    onError: (err) => setError(apiErrorMessage(err)),
  });

  function reset() {
    setUsername("");
    setEmail("");
    setDisplayName("");
    setPassword("");
    setRole("user");
    setError("");
  }

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) reset();
      }}
    >
      <DrawerContent title="新建用户" description="账号创建后立即可登录，密码由管理员当面告知。">
        <div className="stack">
          <Input
            label="用户名"
            placeholder="3-60 位字母、数字、下划线或连字符"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
          <Input
            label="邮箱"
            type="email"
            placeholder="用于登录与找回密码"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Input
            label="昵称"
            placeholder="留空时使用用户名"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />
          <PasswordField
            label="初始密码"
            autoComplete="new-password"
            placeholder="至少 6 位"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Select
            label="角色"
            options={roleOptions.length ? roleOptions : [{ value: "user", label: "普通用户" }]}
            value={role}
            onValueChange={setRole}
            description="角色决定该账号能进入的后台范围。"
          />
          {error ? (
            <Alert tone="danger" title="创建失败">
              {error}
            </Alert>
          ) : null}
          <div>
            <Button
              onClick={() => create.mutate()}
              loading={create.isPending}
              disabled={!username.trim() || !email.trim() || password.length < 6}
            >
              创建用户
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
