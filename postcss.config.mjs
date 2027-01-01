// Tailwind 通过 PostCSS 接入，而不是 turbopack 的 loader：
// loader 会把所有 CSS（含 uiora 的 *.module.css）当作 Tailwind 源解析，
// `:global(...)` 这类 CSS Modules 语法会被判为非法伪类。
const config = {
  plugins: { "@tailwindcss/postcss": {} },
};

export default config;
