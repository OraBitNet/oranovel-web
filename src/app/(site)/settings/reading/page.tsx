import type { Metadata } from "next";

import { ReadingPrefsForm } from "@/components/site/settings/reading-prefs-form";
import styles from "@/components/site/settings/settings.module.css";

export async function generateMetadata(): Promise<Metadata> {
  return { title: "阅读偏好", robots: { index: false, follow: false } };
}

export default function SettingsReadingPage() {
  return (
    <section className={styles.section} aria-labelledby="settings-reading">
      <h2 id="settings-reading" className={styles.heading}>
        阅读偏好
      </h2>
      <p className={styles.lead}>字号、行高与主题跟随账号同步，在任意设备的阅读器里生效。</p>
      <ReadingPrefsForm />
    </section>
  );
}
