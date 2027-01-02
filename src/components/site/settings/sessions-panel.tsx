"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { MonitorSmartphone } from "lucide-react";

import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { ApiError } from "@/lib/api/client";
import { siteAccountApi } from "@/lib/api/site";
import { timeText } from "@/lib/site";
import styles from "./security.module.css";

/**
 * 登录设备。
 *
 * 数据来自 sessions 表本身，所以这里看到的就是真正能登录的那些会话。
 * 当前设备不提供「退出」按钮：退出当前会话应该走顶栏的「退出登录」，
 * 那条路径会同时清 Cookie 并回到首页。
 */
export function SessionsPanel() {
  const query = useQuery({
    queryKey: ["login-sessions"],
    queryFn: () => siteAccountApi.sessions(),
    retry: false,
  });

  const revoke = useMutation({
    mutationFn: (id: number) => siteAccountApi.revokeSession(id),
    onSuccess: () => void query.refetch(),
  });

  const revokeOthers = useMutation({
    mutationFn: () => siteAccountApi.revokeOtherSessions(),
    onSuccess: () => void query.refetch(),
  });

  if (query.isPending) {
    return <Skeleton lines={3} label="正在载入登录设备" />;
  }

  if (query.isError) {
    return (
      <Alert tone="danger" title="无法读取登录设备">
        检查网络后刷新页面重试。
      </Alert>
    );
  }

  const items = query.data.items;
  const others = items.filter((item) => !item.current).length;

  return (
    <div className={styles.stack}>
      <div className={styles.groupHead}>
        <p className={styles.hint}>
          共 {items.length} 台设备保持登录；不认识的设备请立即退出并修改密码。
        </p>
        {others > 0 ? (
          <ConfirmMorph
            label="退出其他设备"
            prompt={`让其它 ${others} 台设备下线？`}
            confirmLabel="退出"
            cancelLabel="取消"
            pendingLabel="正在退出"
            doneLabel="已退出"
            errorLabel="退出失败"
            tone="neutral"
            onConfirm={async () => {
              try {
                await revokeOthers.mutateAsync();
              } catch (err) {
                throw err instanceof ApiError ? err : new Error("退出失败，请稍后重试");
              }
            }}
          />
        ) : null}
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="没有活跃的登录设备"
          description="当前账号没有可用于登录的会话。再次登录后，这里会显示设备与有效期。"
          icon={<MonitorSmartphone size={24} strokeWidth={1.75} aria-hidden="true" />}
          label="登录设备"
        />
      ) : (
        <ul className={styles.devices}>
          {items.map((item) => (
            <li key={item.id} className={styles.device}>
              <span className={styles.deviceMain}>
                <span className={styles.deviceName}>
                  {deviceLabel(item.ua)}
                  {item.current ? (
                    <Badge tone="info" size="sm">
                      当前设备
                    </Badge>
                  ) : null}
                </span>
                <span className={styles.deviceMeta}>
                  {item.ip || "未知 IP"} · 登录于 {timeText(item.created_at)} · 有效至{" "}
                  {timeText(item.expires_at)}
                </span>
              </span>
              {item.current ? null : (
                <ConfirmMorph
                  label="退出"
                  prompt="让这台设备下线？"
                  confirmLabel="退出"
                  cancelLabel="取消"
                  pendingLabel="正在退出"
                  doneLabel="已退出"
                  errorLabel="退出失败"
                  tone="neutral"
                  disabled={revoke.isPending}
                  onConfirm={async () => {
                    try {
                      await revoke.mutateAsync(item.id);
                    } catch (err) {
                      throw err instanceof ApiError ? err : new Error("退出失败，请稍后重试");
                    }
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * 从 UA 猜一个可读的设备名。
 *
 * 只做展示，不参与任何判断；识别不出来时说「浏览器」，比把整串 UA
 * 甩给用户更有用。
 */
function deviceLabel(ua: string): string {
  if (!ua) return "未知设备";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Firefox\//.test(ua)
          ? "Firefox"
          : /Safari\//.test(ua)
            ? "Safari"
            : "浏览器";
  const system = /Windows/.test(ua)
    ? "Windows"
    : /iPhone|iPad|iPod/.test(ua)
      ? "iOS"
      : /Android/.test(ua)
        ? "Android"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  return system ? `${browser} · ${system}` : browser;
}

export default SessionsPanel;
