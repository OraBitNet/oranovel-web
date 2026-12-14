import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "页面不存在",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <div className="py-20 text-center">
      <h1 className="text-2xl font-medium">页面不存在</h1>
      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
        链接可能已失效，或者内容已下架。
      </p>
      <Link href="/" className="mt-6 inline-block text-sm underline">
        回到首页
      </Link>
    </div>
  );
}
