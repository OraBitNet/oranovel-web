"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/uiora/button/button";
import { Input } from "@/components/uiora/input/input";
import { PasswordField } from "@/components/uiora/password-field/password-field";
import { siteAccountApi } from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import styles from "./recharge.module.css";

/**
 * 卡密兑换：卡号 + 卡密。
 *
 * 仅在后台「启用卡密充值」时由 RechargeForm 渲染。兑换是写操作，幂等键由
 * client.ts 自动附加；成功文案优先后端 message（「兑换成功」/「该卡密已兑换」），
 * 兑换后刷新钱包与页面数据。
 */
export function CardRedeemForm() {
  const toast = useAppToast();
  const router = useRouter();
  const [cardNo, setCardNo] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);

  const canSubmit = cardNo.trim() !== "" && password.trim() !== "";

  const redeem = async () => {
    if (!canSubmit) return;
    setPending(true);
    try {
      const res = await siteAccountApi.redeemCard({
        card_no: cardNo.trim(),
        password: password.trim(),
      });
      toast.success(res.message);
      setCardNo("");
      setPassword("");
      router.refresh();
    } catch (err) {
      toast.apiError(err, "兑换失败，请检查卡号与卡密");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className={styles.cardRedeem}>
      <Input
        label="卡号"
        value={cardNo}
        onChange={(e) => setCardNo(e.target.value)}
        placeholder="请输入卡号"
        autoComplete="off"
      />
      <PasswordField
        label="卡密"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="请输入卡密"
        autoComplete="off"
      />
      <div className={styles.submitRow}>
        <Button loading={pending} disabled={!canSubmit} onClick={redeem}>
          兑换
        </Button>
      </div>
    </div>
  );
}
