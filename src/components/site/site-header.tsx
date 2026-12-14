import Link from "next/link";
import { site } from "@/lib/site";
import { SiteUserMenu } from "./site-user-menu";
import styles from "@/styles/site-shell.module.css";

export interface NavItem {
  href: string;
  label: string;
}

/**
 * 公开站顶栏。
 *
 * 只是链接与样式：没有任何状态，也没有事件处理，所以它是纯 Server
 * Component。当前路径由外壳（客户端）传进来用于标记激活项 —— 顶栏
 * 本身不必知道路由。
 */
export function SiteHeader({
  items,
  pathname,
  loggedIn,
}: {
  items: NavItem[];
  pathname: string;
  loggedIn: boolean;
}) {
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link href="/" className={styles.brand}>
          {site.name}
        </Link>
        <nav className={styles.nav} aria-label="主导航">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={styles.navLink}
              aria-current={isActive(item.href) ? "page" : undefined}
              data-active={isActive(item.href) ? "" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className={styles.headerActions}>
          {loggedIn ? (
            <SiteUserMenu />
          ) : (
            <>
              <Link href="/sign" className={styles.quietLink}>
                登录
              </Link>
              <Link href="/signup" className={styles.primaryLink}>
                注册
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

/**
 * 公开站页脚：导航、协议链接与版权，不放装饰。
 *
 * 协议链接用常量传入而不是从 API 动态拉取：页脚在任何状态下都必须存在，
 * 动态拉取一旦接口降级就会出现整块页脚消失或空链接，比「暂时 404」更糟。
 */
export function SiteFooter({ items, legalNav }: { items: NavItem[]; legalNav: NavItem[] }) {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <span>
          © {new Date().getFullYear()} {site.name}
        </span>
        <nav className={styles.footerLinks} aria-label="页脚导航">
          {items.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ))}
        </nav>
        <nav className={styles.footerLinks} aria-label="协议与条款">
          {legalNav.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
