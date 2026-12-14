"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/arc/button/button";
import { Input } from "@/components/arc/input/input";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { siteAccountApi } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import styles from "./recharge.module.css";

const methodLabels: Record<string, string> = {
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
 */
export function RechargeForm() {
  const toast = useAppToast();
  const router = useRouter();
  const options = useQuery({ queryKey: ["recharge-options"], queryFn: siteAccountApi.rechargeOptions });
  const [tierIndex, setTierIndex] = useState<number | null>(0);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("");
  const [pending, setPending] = useState(false);

  const data = options.data;
  const methods = data?.methods ?? [];
  const activeMethod = method || methods[0] || "";

  const submit = async () => {
    setPending(true);
    try {
      const res = await siteAccountApi.createRecharge(
        tierIndex !== null
          ? { tier_index: tierIndex, payment_method: activeMethod }
          : { amount, payment_method: activeMethod },
      );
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
    </div>
  );
}
