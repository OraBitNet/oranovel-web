"use client";

import { useEffect } from "react";

import { siteAuthApi } from "@/lib/api/site";

/**
 * 推广链接落地归因。
 *
 * 读者点开 `?ref=xxx` 的推广链接时，把码交给服务端落进 HttpOnly Cookie，
 * 之后无论他逛多少页、隔几天才注册，归因都还在。没有这一步，推广数据就只
 * 统计得到「当场注册」的那一小部分人。
 *
 * 为什么放在 layout 而不是页面里：推广链接可能指向任何落地页（首页、书库、
 * 某一本书），不可能逐页实现。挂在站点外壳上，一处生效全站。
 *
 * 三个刻意的取舍：
 *   - 只在挂载时读一次 location.search，不订阅路由变化：推广码是「落地」
 *     属性，站内导航时读者不该被后续的 ?ref= 改归属。
 *   - 上报成功后把 ref 从地址栏抹掉：不抹的话读者复制当前地址分享出去，
 *     就会把别人的推广码一起发出去。
 *   - 用 replaceState 而不是 router.replace：后者会触发一次重新渲染与
 *     取数，而归因对页面内容没有任何影响。
 */
export function ReferralCapture() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = (params.get("ref") ?? "").trim().slice(0, 64);
    if (!code) return;

    // 归因失败一律静默：读者只是在浏览，不该因为一个推广码看到报错。
    void siteAuthApi.captureReferral(code).catch(() => undefined);

    params.delete("ref");
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
    );
  }, []);

  return null;
}
