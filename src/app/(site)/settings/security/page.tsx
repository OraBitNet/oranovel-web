import type { Metadata } from "next";

import { PasswordForm } from "@/components/site/settings/password-form";
import { PasskeyManager } from "@/components/site/settings/passkey-manager";
import { TwoFactorPanel } from "@/components/site/settings/two-factor-panel";
import { SessionsPanel } from "@/components/site/settings/sessions-panel";
import styles from "@/components/site/settings/settings.module.css";

export async function generateMetadata(): Promise<Metadata> {
  return { title: "账号安全", robots: { index: false, follow: false } };
}

export default function SettingsSecurityPage() {
  return (
    <section className={styles.section} aria-labelledby="settings-security">
      <h2 id="settings-security" className={styles.heading}>
        账号安全
      </h2>
      <p className={styles.lead}>密码、两步验证、免密凭据与登录设备。</p>

      {/* 密码、两步验证、通行密钥都是一行状态 + 一个入口按钮，具体操作在
          弹窗里完成，页面本身只留「要不要改」这一层信息。 */}
      <div className={styles.group}>
        <PasswordForm />
        <TwoFactorPanel />
        <PasskeyManager />
        <div
          id="security-sessions"
          className={`${styles.groupBody} ${styles.divided}`}
        >
          <h3 className={styles.subheading}>登录设备</h3>
          <SessionsPanel />
        </div>
      </div>
    </section>
  );
}
