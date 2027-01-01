"use client";

import { useEffect } from "react";

import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import styles from "@/components/site/content-page.module.css";

/**
 * 公开站的错误边界。
 *
 * 存在的理由只有一个：内容页在后端不可达时必须与「页面不存在」区分开。
 * App Router 的页面无法直接设置状态码，抛错会落到这里（HTTP 500），
 * 但语义是对的——用户看到「暂时无法加载」，爬虫看到 5xx 而非 404，
 * 索引不会被判定为页面失效。
 */
export default function SiteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[site] 页面渲染失败", error);
  }, [error]);

  return (
    <div className={styles.article}>
      <Alert tone="danger" title="内容暂时无法加载">
        <div className="stack">
          <p>服务可能正在维护，请稍后重试。若持续出现，请联系站点管理员。</p>
          <div className="row">
            <Button variant="secondary" onClick={() => reset()}>
              重试
            </Button>
          </div>
        </div>
      </Alert>
    </div>
  );
}
