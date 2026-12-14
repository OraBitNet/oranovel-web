import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { StudioContracts } from "@/components/site/studio-contracts";
import styles from "@/styles/site-shell.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "签约合同",
  description: "提交签约申请、查看审核进度与作品授权。",
  robots: { index: false, follow: false },
};

export default async function StudioContractsPage() {
  const jar = await cookies();
  if (!jar.get("oranovel_session")) {
    redirect(`/sign?next=${encodeURIComponent("/studio/contracts")}`);
  }

  return (
    <>
      <div className={styles.pageHead}>
        <div className={styles.stack}>
          <h1 className={styles.pageTitle}>签约合同</h1>
          <p className={styles.secondary}>
            签约后作品可进入付费与推荐体系。提交申请后由运营审核，通过后进入电子签署。
          </p>
        </div>
      </div>
      <div className={styles.spaced}>
        <StudioContracts />
      </div>
    </>
  );
}