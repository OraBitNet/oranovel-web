import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

/**
 * 单元测试配置。
 *
 * 目前只有一组用例：比对 Markdown 双 wrapper 的渲染输出（§8.2 F1）。
 * 刻意保持最小：不引 jsdom、不引 testing-library —— 这组断言只做
 * 「渲染成字符串再逐字节比较」，不需要 DOM 环境，跑得也快。
 *
 * 需要 DOM 的用例（交互、焦点、键盘）应另建 environment: "jsdom" 的
 * projects 分组，而不是把全局环境改掉，否则纯字符串用例会平白变慢。
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    /**
     * CSS Modules 必须真实处理，不能打桩。
     *
     * 两个 wrapper 都写 `className={className ? `${styles.prose} ${className}` : styles.prose}`，
     * 若把 CSS 替换成空对象，`styles.prose` 就是 undefined，两边都渲染出
     * 无 class 的 div —— 断言照样通过，但「className 拼接逻辑」这条路径
     * 完全没被覆盖。这类假绿比没有测试更危险。
     */
    css: true,
  },
});
