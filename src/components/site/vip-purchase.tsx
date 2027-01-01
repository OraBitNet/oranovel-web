"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/uiora/button/button";
import { Input } from "@/components/uiora/input/input";
import { SegmentedControl } from "@/components/uiora/segmented-control/segmented-control";
import { siteAccountApi } from "@/lib/api/site";
import { request } from "@/lib/api/client";
import { useAppToast } from "@/lib/toast/app-toast";
import { methodLabels } from "./recharge-form";
import styles from "./vip.module.css";

/**
 * 会员套餐购买。
 *
 * 支付方式分两类：
 *   - 余额支付：会员价格是现实货币，余额支付在服务端同步完成，成功即生效；
 *   - 现金网关（微信/支付宝/模拟）：后端返回 payment_url，前端整页跳转。
 *
 * 优惠券只对现金支付生效（余额/积分不支持用券），且只做预览，真正的校验
 * 与核销在服务端下单事务内完成。切换支付方式或改金额时清空已应用的券。
 */
export function VipPurchasePanel({
  planId,
  planName,
  priceMinor,
}: {
  planId: number;
  planName: string;
  priceMinor: number;
}) {
  const toast = useAppToast();
  const router = useRouter();
  const [method, setMethod] = useState("balance");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountMinor: number;
    amountMinor: number;
  } | null>(null);
  const [previewPending, setPreviewPending] = useState(false);
  const [pending, setPending] = useState(false);

  const options = useQuery({ queryKey: ["recharge-options"], queryFn: siteAccountApi.rechargeOptions });
  const gateways = options.data?.methods ?? [];
  const isCash = method !== "balance";

  const verifyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) return;
    setPreviewPending(true);
    try {
      const res = await siteAccountApi.previewCoupon({
        code,
        product_type: "vip",
        amount_minor: priceMinor,
      });
      setAppliedCoupon({
        code: res.coupon.code,
        discountMinor: res.discount_minor,
        amountMinor: res.amount_minor,
      });
    } catch (err) {
      setAppliedCoupon(null);
      toast.apiError(err, "优惠券不可用");
    } finally {
      setPreviewPending(false);
    }
  };

  const buy = async () => {
    setPending(true);
    try {
      const couponCode = isCash ? (appliedCoupon?.code ?? couponInput.trim()) || undefined : undefined;
      const body: { plan_id: number; payment_method: string; coupon_code?: string } = {
        plan_id: planId,
        payment_method: method,
      };
      if (couponCode) body.coupon_code = couponCode;
      const res = await request<{ paid: boolean; payment_url?: string }>("/user/me/vip/purchase", {
        method: "POST",
        site: true,
        body,
      });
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
  };

  const methodOptions = [
    { value: "balance", label: "余额支付" },
    ...gateways.map((m) => ({ value: m, label: methodLabels[m] ?? m })),
  ];

  return (
    <div className={styles.purchase}>
      {methodOptions.length > 1 ? (
        <SegmentedControl
          label="支付方式"
          options={methodOptions}
          value={method}
          fullWidth
          onValueChange={(next) => {
            setMethod(next);
            if (next === "balance") {
              setCouponInput("");
              setAppliedCoupon(null);
            }
          }}
        />
      ) : null}

      {isCash ? (
        <div className={styles.coupon}>
          <div className={styles.couponRow}>
            <Input
              label="优惠券码"
              value={couponInput}
              onChange={(e) => {
                setCouponInput(e.target.value);
                setAppliedCoupon(null);
              }}
              placeholder="输入券码后点击验证"
              autoComplete="off"
            />
            <Button
              variant="secondary"
              size="sm"
              loading={previewPending}
              disabled={!couponInput.trim()}
              onClick={verifyCoupon}
            >
              验证
            </Button>
          </div>
          {appliedCoupon ? (
            <p className={styles.discount}>
              已优惠 ¥{(appliedCoupon.discountMinor / 100).toFixed(2)}，应付 ¥
              {(appliedCoupon.amountMinor / 100).toFixed(2)}
            </p>
          ) : null}
        </div>
      ) : null}

      <Button loading={pending} onClick={buy}>
        开通
      </Button>
    </div>
  );
}
