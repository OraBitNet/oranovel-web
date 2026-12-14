import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { PaymentResult } from "@/components/site/payment-result";
import { RechargeForm } from "@/components/site/recharge-form";
import styles from "@/styles/site-shell.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "充值书币",
  description: "书币用于解锁付费章节、催更与打赏。",
  robots: { index: false, follow: false },
};

export default async function RechargePage({
  searchParams,
}: {
  searchParams: Promise<{ paid?: string; order?: string }>;
}) {
  // 充值必须有会话；未登录先去登录，回来仍落在充值页。
  const jar = await cookies();
  if (!jar.has("oranovel_session")) {
    redirect(`/sign?next=${encodeURIComponent("/recharge")}`);
  }

  const sp = await searchParams;
  // 只有带 order 且 paid=1 才显示结果块：普通访问充值页不该看到它。
  const order = sp.paid === "1" && typeof sp.order === "string" ? sp.order.slice(0, 64) : "";

  return (
    <>
      {order ? <PaymentResult order={order} /> : null}
      <div className={styles.pageHead}>
        <div className={styles.stack}>
          <h1 className={styles.pageTitle}>充值书币</h1>
          <p className={styles.secondary}>书币用于解锁付费章节、催更与打赏。</p>
        </div>
      </div>
      <RechargeForm />
    </>
  );
}
