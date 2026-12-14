import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getAccountUser } from "@/lib/api/account";
import { ProfileForm } from "@/components/site/settings/profile-form";
import styles from "@/components/site/settings/settings.module.css";

export async function generateMetadata(): Promise<Metadata> {
  return { title: "个人资料", robots: { index: false, follow: false } };
}

export default async function SettingsProfilePage() {
  const user = await getAccountUser();
  if (!user) redirect("/sign?next=%2Fsettings%2Fprofile");

  return (
    <section className={styles.section} aria-labelledby="settings-profile">
      <h2 id="settings-profile" className={styles.heading}>
        个人资料
      </h2>
      <p className={styles.lead}>头像、昵称与个人主页上展示的信息，保存后立即对所有人可见。</p>
      <ProfileForm user={user} />
    </section>
  );
}
