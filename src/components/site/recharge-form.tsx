"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/uiora/button/button";
import { Input } from "@/components/uiora/input/input";
import { SegmentedControl } from "@/components/uiora/segmented-control/segmented-control";
import { siteAccountApi } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import { CardRedeemForm } from "./card-redeem-form";
import styles from "./recharge.module.css";

export const methodLabels: Record<string, string> = {
  wechat: "微信支付",
  alipay: "支付宝",
  mock: "模拟支付（联调）",
};

/**
 * 充值：档位或自定义金额，二选一。
 *
 * 档位从后台配置读取（金额已归一为最小单位），前端只展示与选择，
 * 不做任何汇率换算。选择自定义金额时档位被清空，避免「改了金额却仍按
 * 档位下单」的意外 —— 服务端也是同样的优先级规则。
 *
 * 优惠券只做「预览」：验券不占次数，真正的校验与核销在服务端下单事务里完成。
 * 金额/档位一旦变化就清空已应用的券，避免预览金额与最终订单金额不一致。
 */
export function RechargeForm() {
  const toast = useAppToast();
  const router = useRouter();
  const options = useQuery({ queryKey: ["recharge-options"], queryFn: siteAccountApi.rechargeOptions });
  const [tierIndex, setTierIndex] = useState<number | null>(0);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountMinor: number;
    amountMinor: number;
  } | null>(null);
  const [previewPending, setPreviewPending] = useState(false);
  const [pending, setPending] = useState(false);

  const data = options.data;
  const methods = data?.methods ?? [];
  const activeMethod = method || methods[0] || "";

  // 当前用于预览的金额（最小单位）：档位取其 pay_minor，自定义金额按元换算。
  // 自定义金额用与服务端一致的正则校验，非法输入返回 null（不影响提交，
  // 服务端最终校验）。
  const computeAmountMinor = (): number | null => {
    if (!data) return null;
    if (tierIndex !== null) return data.tiers[tierIndex]?.pay_minor ?? null;
    const trimmed = amount.trim();
    if (!/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(trimmed)) return null;
    const value = Number(trimmed);
    return Number.isFinite(value) && value > 0 ? Math.round(value * 100) : null;
  };

  const verifyCoupon = async () => {
    const code = couponInput.trim();
    const amountMinor = computeAmountMinor();
    if (!code || amountMinor === null) return;
    setPreviewPending(true);
    try {
      const res = await siteAccountApi.previewCoupon({
        code,
        product_type: "recharge",
        amount_minor: amountMinor,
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

  const submit = async () => {
    setPending(true);
    try {
      const couponCode = (appliedCoupon?.code ?? couponInput.trim()) || undefined;
      const input: {
        tier_index?: number;
        amount?: string;
        payment_method: string;
        coupon_code?: string;
      } =
        tierIndex !== null
          ? { tier_index: tierIndex, payment_method: activeMethod }
          : { amount, payment_method: activeMethod };
      if (couponCode) input.coupon_code = couponCode;
      const res = await siteAccountApi.createRecharge(input);
      if (res.data.payment_url) {
        window.location.assign(res.data.payment_url);
        return;
      }
      toast.success(res.message || "充值成功");
      router.push("/me");
      router.refresh();
    } catch (err) {
      toast.apiError(err, "创建订单失败，请稍后重试");
    } finally {
      setPending(false);
    }
  };

  if (options.isLoading) return <p className={styles.muted}>正在载入充值选项…</p>;
  if (!data) return <p className={styles.muted}>充值暂不可用。</p>;
  if (!data.enabled) return <p className={styles.muted}>站点尚未开启充值。</p>;

  return (
    <div className={styles.form}>
      {data.tiers.length > 0 ? (
        <section>
          <h2 className={styles.sectionTitle}>选择金额</h2>
          <div className={styles.tiers}>
            {data.tiers.map((tier, index) => (
              <button
                key={tier.title}
                type="button"
                className={styles.tier}
                aria-pressed={tierIndex === index}
                data-active={tierIndex === index ? "" : undefined}
                onClick={() => {
                  setTierIndex(index);
                  setAmount("");
                  setAppliedCoupon(null);
                }}
              >
                <span className={styles.tierPay}>{tier.pay}</span>
                <span className={styles.tierCoins}>{tier.coins} 书币</span>
                {tier.bonus ? <span className={styles.tierBonus}>{tier.bonus}</span> : null}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section>
        <h2 className={styles.sectionTitle}>或自定义金额</h2>
        <div className={styles.custom}>
          <Input
            label="金额（元）"
            inputMode="decimal"
            description={`${data.custom_min} 至 ${data.custom_max} 元`}
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setAppliedCoupon(null);
              if (e.target.value) setTierIndex(null);
            }}
            placeholder={`${data.custom_min}`}
          />
        </div>
      </section>

      {methods.length > 1 ? (
        <section>
          <h2 className={styles.sectionTitle}>支付方式</h2>
          <SegmentedControl
            label="支付方式"
            options={methods.map((m) => ({ value: m, label: methodLabels[m] ?? m }))}
            value={activeMethod}
            onValueChange={setMethod}
          />
        </section>
      ) : null}

      <section>
        <h2 className={styles.sectionTitle}>优惠券</h2>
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
            loading={previewPending}
            disabled={!couponInput.trim() || computeAmountMinor() === null}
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
      </section>

      <div className={styles.submitRow}>
        <Button
          loading={pending}
          disabled={tierIndex === null && !amount.trim()}
          onClick={submit}
        >
          去支付
        </Button>
        <span className={styles.muted}>1 书币 = 1 元记账；赠币优先用于解锁。</span>
      </div>

      {data.card_pass_enabled ? (
        <section>
          <h2 className={styles.sectionTitle}>卡密兑换</h2>
          <CardRedeemForm />
        </section>
      ) : null}
    </div>
  );
}
