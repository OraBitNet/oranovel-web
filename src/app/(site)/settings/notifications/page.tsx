import type { Metadata } from "next";

import { NotificationPrefsForm } from "@/components/site/settings/notification-prefs-form";
import styles from "@/components/site/settings/settings.module.css";

export async function generateMetadata(): Promise<Metadata> {
  return { title: "通知", robots: { index: false, follow: false } };
}

export default function SettingsNotificationsPage() {
  return (
    <section className={styles.section} aria-labelledby="settings-notifications">
      <h2 id="settings-notifications" className={styles.heading}>
        通知
      </h2>
      <p className={styles.lead}>选择要接收的站内信类型，调整后统一保存生效。</p>
      <NotificationPrefsForm />
    </section>
  );
}
