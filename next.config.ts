import type { NextConfig } from "next";

// API 与页面分域部署：浏览器直连 https://api.<domain>，Server Component 走内网地址。
// 这里只声明图片来源，不声明 rewrites —— 前端不代理 API，避免把 CORS 问题
// 藏进构建配置里，到生产才发现。
const apiPublicBase = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8080/api/v1";
const apiOrigin = new URL(apiPublicBase).origin;

const nextConfig: NextConfig = {
  // 公开页面要可被搜索引擎抓取，且章节正文是动态的；不开 Cache Components
  // （它会要求把所有动态数据包在 Suspense 里），改用页级 revalidate。
  cacheComponents: false,
  // 容器镜像只拷贝 .next/standalone：它带着裁剪后的 node_modules 与
  // server.js，运行时不需要整套依赖（镜像从 ~1.2GB 降到 ~200MB）。
  output: "standalone",
  images: {
    remotePatterns: [
      { protocol: "http", hostname: "localhost", port: "8080" },
      { protocol: "http", hostname: "127.0.0.1", port: "8080" },
      // 生产：API 子域的封面直链（/uploads/*）。
      { protocol: "https", hostname: new URL(apiOrigin).hostname },
    ],
  },
};

export default nextConfig;
