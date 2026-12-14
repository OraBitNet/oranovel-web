import { readFileSync } from "node:fs";

import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MarkdownBody } from "./markdown-body";
import { MarkdownBodyClient } from "./markdown-body.client";
import { markdownUrlTransform } from "./markdown-config";

/**
 * §8.2 F1：两个 Markdown wrapper 的渲染一致性。
 *
 * 存在的理由：服务端 wrapper（无指令，进 RSC）与后台预览 wrapper（"use client"）
 * 共用 markdown-config.ts 的同一份配置，但这层保证只在「配置确实被共享」时成立。
 * 一旦有人为了修某个预览 bug 而给 client 版单独加一个 remark 插件、改一个
 * components 映射，线上与预览就会静默分叉——协议正文尤其不能出现这种分叉，
 * 用户在预览里看到的和最终生效的必须是同一份渲染结果。
 *
 * 断言方式是「渲染成字符串再逐字节比较」，因此不需要 jsdom：
 * 这条用例要验的是解析与序列化结果，不是 DOM 交互。
 */

const render = (
  Component: (props: { source: string; className?: string }) => ReactElement,
  source: string,
  className?: string,
) => renderToStaticMarkup(<Component source={source} className={className} />);

/**
 * 覆盖协议与公告正文实际会用到的语法。
 *
 * 每一项都是真实存在过的坑：GFM 表格是费用档位表，remark-breaks 是中文
 * 「一行一段」，删除线与列表在条款修订记录里出现。
 */
const fixtures: Record<string, string> = {
  "标题与段落": "# 用户协议\n\n生效日期：2026-12-01。\n\n请仔细阅读以下条款。",
  "GFM 表格": "| 档位 | 价格 |\n| --- | --- |\n| 基础 | ¥0 |\n| 进阶 | ¥29 |",
  "单换行（中文一行一段）": "第一行\n第二行\n第三行",
  "无序与有序列表": "- 甲\n- 乙\n\n1. 丙\n2. 丁",
  "引用与删除线": "> 引用内容\n\n~~已废止条款~~",
  "外链": "详见[服务条款](https://example.com/terms)。",
  "站内链接": "回到[协议首页](/terms)。",
  "被拒链接（javascript:）": "[点我](javascript:alert(1))",
  "被拒链接（协议相对）": "[点我](//evil.example/a)",
  "原始 HTML": "文本 <script>alert(1)</script> 结束",
  "代码块": "```\nGET /api/v1/legal\n```",
  "空内容": "",
};

describe("Markdown 双 wrapper 渲染一致性", () => {
  it.each(Object.entries(fixtures))("%s 两边输出逐字节相同", (_name, source) => {
    expect(render(MarkdownBody, source)).toBe(render(MarkdownBodyClient, source));
  });

  it("两边都把正文包进同一个 prose 类", () => {
    const server = render(MarkdownBody, "正文");
    const client = render(MarkdownBodyClient, "正文");

    expect(server).toMatch(/^<div class="[^"]*prose[^"]*">/);
    expect(client).toBe(server);
  });

  it("附加 className 时两边拼接方式一致", () => {
    const server = render(MarkdownBody, "正文", "extra");
    const client = render(MarkdownBodyClient, "正文", "extra");

    expect(server).toMatch(/^<div class="[^"]*prose[^"]* extra">/);
    expect(client).toBe(server);
  });
});

describe("链接与 HTML 的安全边界", () => {
  it("外链新窗口打开并带 noopener", () => {
    const html = render(MarkdownBody, "[x](https://example.com/a)");

    expect(html).toContain('href="https://example.com/a"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="nofollow noopener noreferrer"');
  });

  it("站内链接不加 target", () => {
    const html = render(MarkdownBody, "[x](/terms)");

    expect(html).toContain('href="/terms"');
    expect(html).not.toContain("target=");
  });

  it.each([
    ["javascript:", "[x](javascript:alert(1))"],
    ["data:", "[x](data:text/html,<script>alert(1)</script>)"],
    ["协议相对地址", "[x](//evil.example/a)"],
    ["未知协议", "[x](vbscript:msgbox)"],
  ])("被拒链接 %s 降级为纯文本，不留下死链", (_name, source) => {
    const html = render(MarkdownBody, source);

    // 不能只断言「没有 javascript:」——那对 href="" 也成立。
    // 要断言的是这个链接根本没有变成 <a>：既没有 href，也没有占位链接。
    expect(html).not.toContain("<a");
    expect(html).not.toContain("href");
    expect(html).toContain("x");
  });

  it("原始 HTML 被转义为文本，不生成标签", () => {
    const html = render(MarkdownBody, "文本 <script>alert(1)</script> 结束");

    expect(html).not.toContain("<script");
    expect(html).toContain("alert(1)");
  });

  it("不透传 react-markdown 注入的 node 属性", () => {
    // 回归守卫：曾用 `...rest` 透传，渲染出 node="[object Object]"，
    // 既是非法属性也把内部对象结构写进了页面。
    const html = render(MarkdownBody, "[x](/terms)");

    expect(html).not.toContain("node=");
    expect(html).not.toContain("[object Object]");
  });
});

describe("markdownUrlTransform 白名单", () => {
  it.each([
    ["https://example.com/a", "https://example.com/a"],
    ["HTTP://example.com/a", "HTTP://example.com/a"],
    ["mailto:hi@example.com", "mailto:hi@example.com"],
    ["/terms", "/terms"],
    ["  /terms  ", "/terms"],
    ["javascript:alert(1)", undefined],
    ["//evil.example/a", undefined],
    ["data:text/html,x", undefined],
    ["", undefined],
  ])("%s", (input, expected) => {
    expect(markdownUrlTransform(input)).toBe(expected);
  });
});

/**
 * 两个 wrapper 的全部差异就是那条指令，因此它必须被守住：
 * 服务端版多一条 "use client" 会把 react-markdown 整条依赖链打进浏览器
 * bundle（公开页「零客户端 JS」的目标就此失效），而构建不会报任何错。
 *
 * 不能用 `includes('"use client"')` 判断——两个文件的注释里都出现了这句话，
 * 会直接假阳性。必须看第一条真正的语句。
 */
describe("渲染指令守卫", () => {
  /** 跳过空白、行注释与块注释，返回源码里第一条实际语句。 */
  function firstStatement(source: string): string {
    let rest = source;
    for (;;) {
      rest = rest.replace(/^\s+/, "");
      if (rest.startsWith("//")) {
        const end = rest.indexOf("\n");
        rest = end === -1 ? "" : rest.slice(end + 1);
        continue;
      }
      if (rest.startsWith("/*")) {
        const end = rest.indexOf("*/");
        rest = end === -1 ? "" : rest.slice(end + 2);
        continue;
      }
      return (rest.split("\n")[0] ?? "").trim();
    }
  }

  const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");

  it("服务端 wrapper 不带 use client", () => {
    expect(firstStatement(read("./markdown-body.tsx"))).not.toMatch(/^["']use client["'];?$/);
  });

  it("客户端 wrapper 首条语句是 use client", () => {
    expect(firstStatement(read("./markdown-body.client.tsx"))).toMatch(/^["']use client["'];?$/);
  });
});
