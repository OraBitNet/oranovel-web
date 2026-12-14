import { createElement, Fragment, type AnchorHTMLAttributes } from "react";
import type { Components, Options } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";

/**
 * Markdown 解析规则的唯一来源。
 *
 * 两个渲染出口（服务端 wrapper 与后台客户端 wrapper）都从这里取配置，
 * 因此「同一份文本在前后台渲染结果不同」在结构上不可能发生。
 *
 * 安全边界：
 *   - 不放行原始 HTML。react-markdown 默认不解析 HTML，这里再显式 skipHtml，
 *     让「要不要支持 HTML」这件事在代码里是明确的否定。
 *   - **rehype-raw 是禁入依赖**：引入它等于把存储型 XSS 的闸门打开，
 *     而公告与协议的作者虽然受信任，正文仍会经 CDN、缓存、导出等多条路径流转。
 *   - 链接经 urlTransform 白名单过滤，外链补 rel="nofollow noopener noreferrer"。
 */

/**
 * 链接白名单：http / https / mailto，以及以单个 "/" 开头的站内相对路径。
 *
 * 必须显式拒绝协议相对形式 `//host/path`：它以 "/" 开头，只判前缀会误放行，
 * 而浏览器会把它解释成跨域绝对地址。其余协议（javascript:、data: 等）一律拒绝。
 *
 * 拦截时返回 `undefined` 而不是空串：react-markdown 会把返回值直接写进
 * hast 属性，空串会渲染成 `href=""`——一个指向当前页的死链，可聚焦、
 * 可点击、点击后刷新页面。返回 undefined 则该属性整个不输出，配合
 * 下面 Anchor 的降级逻辑，被拒链接退化为纯文本。
 */
export function markdownUrlTransform(url: string): string | undefined {
  const value = (url ?? "").trim();
  if (value === "") return undefined;
  if (value.startsWith("//")) return undefined;
  if (value.startsWith("/")) return value;
  if (/^(https?:|mailto:)/i.test(value)) return value;
  return undefined;
}

/**
 * 链接渲染：外链新窗口打开并加 noopener；被 urlTransform 拒掉的链接降级为纯文本。
 *
 * 这里用 createElement 而不是 JSX，是为了让本文件保持 .ts 后缀——
 * 它需要能被 RSC 与 client 两个环境同时引用，不引入任何运行时指令。
 *
 * **不要写成 `...rest` 透传**：react-markdown 会给自定义组件塞一个 `node`
 * 属性（hast 节点），透传后会被渲染成 `node="[object Object]"`——既是非法
 * HTML 属性，也把内部对象结构写进了页面。这里只取明确需要的三个属性，
 * 库以后新增的注入属性同样进不来。
 */
type AnchorProps = AnchorHTMLAttributes<HTMLAnchorElement>;

function Anchor({ href, title, children }: AnchorProps) {
  // 无 href 说明该链接被白名单拒绝，输出纯文本而不是占位链接。
  if (!href) return createElement(Fragment, null, children);

  const external = /^https?:/i.test(href);
  return createElement(
    "a",
    {
      href,
      title,
      ...(external ? { target: "_blank", rel: "nofollow noopener noreferrer" } : null),
    },
    children,
  );
}

export const markdownComponents: Components = { a: Anchor };

export const markdownOptions: Options = {
  // remark-gfm：表格、删除线、自动链接（费用档位表是 GFM 表格）。
  // remark-breaks：中文协议「一行一段」，CommonMark 里单换行等价于空格，
  // 不加会被静默合并成一整段。
  remarkPlugins: [remarkGfm, remarkBreaks],
  components: markdownComponents,
  urlTransform: markdownUrlTransform,
  skipHtml: true,
};
