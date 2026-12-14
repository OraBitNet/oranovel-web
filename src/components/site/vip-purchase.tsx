"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/arc/button/button";
import { siteAccountApi } from "@/lib/api/site";
import { request } from "@/lib/api/client";
import { useAppToast } from "@/lib/toast/app-toast";
import styles from "./vip.module.css";

/**
 * 会员套餐购买。
 *
 * 走「余额支付」：会员价格是现实货币，余额支付在服务端同步完成，因此
 * 成功即生效，不需要拉起外部网关。需要微信/支付宝时后端返回 payment_url，
 * 前端再整页跳转。
 */
export function VipPurchasePanel({ planId, planName }: { planId: number; planName: string }) {
  const toast = useAppToast();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  const buy = async () => {
    setPending(true);
    try {
      const res = await request<{ paid: boolean; payment_url?: string }>(
        "/user/me/vip/purchase",
        {
          method: "POST",
          site: true,
          body: { plan_id: planId, payment_method: "balance" },
        },
      );
      if (res.data.payment_url) {
        window.location.assign(res.data.payment_url);
        return;
      }
      toast.success(res.message || `已开通 ${planName}`);
      router.push("/vip");
      router.refresh();
    } catch (err) {
      toast.apiError(err, "购买失败，请稍后重试");
    } finally {
      setPending(false);
    }
    void siteAccountApi;
  };

  return (
    <div className={styles.purchase}>
      <Button loading={pending} onClick={buy}>
        开通
      </Button>
    </div>
  );
}
