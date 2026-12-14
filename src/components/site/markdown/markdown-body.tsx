import ReactMarkdown from "react-markdown";

import { markdownOptions } from "./markdown-config";
import styles from "../prose.module.css";

/**
 * 服务端渲染的 Markdown 正文。
 *
 * **没有 "use client"**，这是刻意的：公开页（/terms、/privacy、/p/[slug]）
 * 是 Server Component，若引用一个标了 "use client" 的正文组件，
 * react-markdown 及其依赖会被打进浏览器 bundle，与「公开页零客户端 JS」冲突。
 *
 * 后台预览请用 markdown-body.client.tsx，两者共享同一份配置。
 */
export function MarkdownBody({
  source,
  className,
}: {
  source: string;
  className?: string;
}) {
  return (
    <div className={className ? `${styles.prose} ${className}` : styles.prose}>
      <ReactMarkdown {...markdownOptions}>{source}</ReactMarkdown>
    </div>
  );
}
