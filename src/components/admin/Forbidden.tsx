"use client";

import { useMemo } from "react";
import { ShieldX } from "lucide-react";

import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { Button } from "@/components/uiora/button/button";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useAdminNavigate } from "@/lib/admin/nav";
import { NAV_GROUPS, type NavPage } from "@/lib/admin/sections";

/**
 * 路由级 403 兜底。
 *
 * 菜单隐藏只解决「看不到入口」，直接在地址栏输入 URL 仍然会渲染页面，
 * 而页面里的请求全部 403、表单全部报错。这里在渲染前就把无权访问的
 * 路由换成一张说明页，和后端 RequirePermission 的判定保持一致。
 */
export function Forbidden({ permission }: { permission?: string }) {
  const navigate = useAdminNavigate();
  const { has } = useAuth();

  // 没有 dashboard.view 的角色不能“返回仪表盘”（会回到这张 403 页），
  // 改为指向它真正能访问的第一个页面；一个都没有时只提示联系管理员。
  const fallback = useMemo<NavPage | null>(() => {
    for (const group of NAV_GROUPS) {
      for (const page of group.pages) {
        const required = page.permission ?? group.permission;
        if (!required || has(required)) return page;
      }
    }
    return null;
  }, [has]);

  return (
    <div className="data-card" style={{ padding: "var(--space-8)" }}>
      <EmptyState
        icon={<ShieldX width={24} height={24} strokeWidth={1.5} />}
        title="没有访问权限"
        description={
          permission
            ? `当前账号缺少 ${permission} 权限，请联系管理员在「角色与权限点」中授权。`
            : "当前账号无权访问该页面，请联系管理员调整角色权限。"
        }
        action={
          fallback ? (
            <Button variant="secondary" size="sm" onClick={() => navigate(fallback.route)}>
              前往{fallback.label}
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}

export default Forbidden;
