import { redirect } from "next/navigation";

/** 设置首页没有独立内容，直接落在第一个分区。 */
export default function SettingsIndexPage() {
  redirect("/settings/profile");
}
