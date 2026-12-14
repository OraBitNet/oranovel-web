import { redirect } from "next/navigation";

// /admin 本体直接进仪表盘，与旧 SPA 的 index 路由行为一致。
export default function AdminIndex() {
  redirect("/admin/dashboard/overview");
}
