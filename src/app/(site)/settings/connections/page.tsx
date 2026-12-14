import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getAccountUser } from "@/lib/api/account";
import { loadAuthOptions } from "@/lib/api/auth-options";
import { PhoneBinding } from "@/components/site/settings/phone-binding";
import { SsoBindings } from "@/components/site/settings/sso-bindings";
import styles from "@/components/site/settings/settings.module.css";

export async function generateMetadata(): Promise<Metadata> {
  return { title: "登录与绑定", robots: { index: false, follow: false } };
}

export default async function SettingsConnectionsPage() {
  const [user, options] = await Promise.all([getAccountUser(), loadAuthOptions()]);
  if (!user) redirect("/sign?next=%2Fsettings%2Fconnections");

  return (
    <section className={styles.section} aria-labelledby="settings-connections">
      <h2 id="settings-connections" className={styles.heading}>
        登录与绑定
      </h2>
      <p className={styles.lead}>手机号与第三方账号都是登录方式，也可以用来找回账号。</p>

      <div className={styles.group}>
        <div className={styles.groupBody}>
          <h3 className={styles.subheading}>手机号</h3>
          <PhoneBinding
            phone={user.phone ?? ""}
            verified={user.phone_verified ?? false}
            sms={options.sms}
          />
        </div>
        {options.providers.length > 0 ? (
          <div className={styles.groupBody}>
            <h3 className={styles.subheading}>第三方登录</h3>
            <SsoBindings options={options} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
