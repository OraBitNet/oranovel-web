import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, Moon, Search, Sun, LogOut } from "lucide-react";

import { Button } from "@/components/uiora/button/button";
import { useAuth } from "@/lib/auth/AuthProvider";
import { NAV_GROUPS, findGroup, findPage, permissionForRoute } from "@/lib/admin/sections";
import { toggleTheme, useTheme } from "@/lib/admin/theme";
import { Forbidden } from "./Forbidden";

/** Next 的 Link 没有 "to" 与激活态，这里补一个最小的等价物。 */
function NavItem({
  href,
  active,
  title,
  onClick,
  children,
}: {
  href: string;
  active: boolean;
  title?: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="admin-nav-link"
      title={title}
      aria-current={active ? "page" : undefined}
      data-active={active || undefined}
      onClick={onClick}
    >
      {children}
    </Link>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const { user, has, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const theme = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  // sections.ts 里的 route 是去掉 /admin 前缀后的路径，而 App Router 的
  // pathname 带前缀，比较前先归一。
  const routePath = pathname.replace(/^\/admin/, "") || "/";
  const page = findPage(routePath);
  const group = findGroup(routePath);
  // 设置类页面没有逐个写 permission，权限点挂在分组上；菜单过滤与
  // 路由守卫必须用同一套解析，否则会出现「菜单里没有、地址栏能进」。
  const required = permissionForRoute(routePath);
  const denied = required ? !has(required) : false;

  const groups = useMemo(
    () =>
      NAV_GROUPS.map((g) => ({
        ...g,
        pages: g.pages.filter((p) => {
          const permission = p.permission ?? g.permission;
          return !permission || has(permission);
        }),
      })).filter((g) => g.pages.length > 0),
    [has],
  );

  const onLogout = async () => {
    await logout();
    router.replace("/admin/login");
  };

  return (
    <div className="admin-shell" data-collapsed={collapsed} data-mobile-open={mobileOpen}>
      {mobileOpen ? (
        <button
          type="button"
          className="admin-scrim"
          aria-label="关闭导航"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside className="admin-sider" aria-label="主导航">
        <div className="admin-brand">
          <span className="admin-brand-mark" aria-hidden="true">
            J
          </span>
          {!collapsed ? <span>OraBit 后台</span> : null}
        </div>

        <nav className="admin-nav">
          {groups.map((g) => (
            <div key={g.key}>
              {!collapsed ? <p className="admin-nav-group">{g.label}</p> : null}
              {g.pages.map((p) => {
                const Icon = p.icon ?? g.icon;
                return (
                  <NavItem
                    key={p.key}
                    href={`/admin${p.route}`}
                    active={routePath === p.route || routePath.startsWith(p.route + "/")}
                    title={p.label}
                    onClick={() => setMobileOpen(false)}
                  >
                    <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                    {!collapsed ? <span>{p.label}</span> : null}
                  </NavItem>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="admin-sider-foot">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "展开侧栏" : "收起侧栏"}
          >
            {collapsed ? "»" : "«"}
          </Button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <Button
            className="admin-mobile-bar"
            variant="ghost"
            size="sm"
            aria-label="打开导航"
            onClick={() => setMobileOpen(true)}
          >
            <Menu size={18} strokeWidth={1.75} aria-hidden="true" />
          </Button>

          <nav className="admin-breadcrumb" aria-label="面包屑">
            {group ? <span>{group.label}</span> : null}
            {group && page ? (
              <span aria-hidden="true">/</span>
            ) : null}
            {page ? <span style={{ color: "var(--foreground)" }}>{page.label}</span> : null}
          </nav>

          <div className="admin-topbar-actions">
            <Button
              variant="ghost"
              size="sm"
              aria-label={theme === "dark" ? "切换到浅色" : "切换到深色"}
              onClick={toggleTheme}
            >
              {theme === "dark" ? (
                <Sun size={18} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Moon size={18} strokeWidth={1.75} aria-hidden="true" />
              )}
            </Button>

            <Link href="/" className="admin-nav-link" style={{ padding: "0 var(--space-2)" }}>
              <Search size={18} strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only">查看前台</span>
            </Link>

            <span className="muted" style={{ fontSize: "var(--text-sm)" }}>
              {user?.display_name || user?.username}
            </span>

            <Button variant="ghost" size="sm" aria-label="退出登录" onClick={onLogout}>
              <LogOut size={18} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        </header>

        <main className="admin-content">
          {denied ? <Forbidden permission={required} /> : children}
        </main>
      </div>
    </div>
  );
}
