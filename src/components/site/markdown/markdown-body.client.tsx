"use client";

import ReactMarkdown from "react-markdown";

import { markdownOptions } from "./markdown-config";
import styles from "../prose.module.css";

/**
 * 客户端渲染的 Markdown 正文，只给后台编辑器做实时预览用。
 *
 * 与 markdown-body.tsx 的唯一差别是指令：这里必须 "use client"，
 * 因为它要在输入过程中随状态重渲染。配置来自同一个模块，
 * 所以预览与线上渲染的结果一致（§8.2 F1 用例比对两者输出）。
 */
export function MarkdownBodyClient({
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
