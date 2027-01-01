"use client";

import Link from "next/link";

import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { Button } from "@/components/uiora/button/button";

export default function NotFoundPage() {
  return (
    <EmptyState
      title="页面不存在"
      description="这个地址没有对应的后台页面。可能是链接过期，或该功能尚未开放。"
      action={
        <Link href="/admin/dashboard/overview">
          <Button variant="secondary">回到仪表盘</Button>
        </Link>
      }
    />
  );
}
