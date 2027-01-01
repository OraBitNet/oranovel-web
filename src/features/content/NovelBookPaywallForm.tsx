"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { MoneyInput } from "@/components/uiora/money-input/money-input";
import { NumberField } from "@/components/uiora/number-field/number-field";
import { Select } from "@/components/uiora/select/select";
import { novelApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type { NovelBook } from "@/lib/api/types";

const PAYWALL_MODES = [
  { value: "free_n_then_paid", label: "前 N 章免费，之后按章付费" },
  { value: "free_n_then_vip", label: "前 N 章免费，之后 VIP 免费" },
  { value: "free_all", label: "全本免费" },
  { value: "buyout", label: "前 N 章免费，之后整本买断" },
  { value: "manual", label: "手动逐章定价" },
];

/**
 * 收费设置。
 *
 * 保存即重算整本书的章节定价（服务端同事务完成）：作品策略与章节价格必须
 * 一起变，否则读者会按旧价购买，引发退款纠纷。
 *
 * 折扣在表单里用「折」（9 = 九折），提交前转成基点（9000）；服务端只接受
 * 整数基点，避免浮点把 8.5 折变成 84.999%。
 */
export function NovelBookPaywallForm({ book }: { book: NovelBook }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState(String(book.paywall_mode || "free_n_then_paid"));
  const [freeChapters, setFreeChapters] = useState(Number(book.free_chapter_count ?? 0));
  const [pricePerThousand, setPricePerThousand] = useState(Number(book.price_per_thousand ?? 0));
  const [vipDiscount, setVipDiscount] = useState(
    Math.round(Number(book.vip_discount_bp ?? 10000) / 1000),
  );
  const [buyout, setBuyout] = useState(Number(book.buyout_price_coins ?? 0));
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 2400);
    return () => window.clearTimeout(timer);
  }, [saved]);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["novel-books"] });
    void queryClient.invalidateQueries({ queryKey: ["novel-book", book.id] });
  };

  const save = useMutation({
    mutationFn: () =>
      novelApi.updatePaywall(book.id, {
        paywall_mode: mode,
        free_chapter_count: freeChapters,
        price_per_thousand: pricePerThousand,
        vip_discount_bp: (vipDiscount || 10) * 1000,
        buyout_price_coins: buyout,
      }),
    onSuccess: () => {
      setSaved(true);
      refresh();
    },
  });

  const recalc = useMutation({
    mutationFn: () => novelApi.recalcPaywall(book.id),
    onSuccess: refresh,
  });

  return (
    <div className="stack">
      <Select label="收费模式" value={mode} onValueChange={setMode} options={PAYWALL_MODES} />
      <NumberField
        label="免费章节数"
        value={freeChapters}
        onValueChange={setFreeChapters}
        min={0}
        max={100000}
        suffix=" 章"
        description="前 N 章对读者免费，之后的章节按所选模式计价。"
      />
      <MoneyInput
        label="千字价格"
        currency="CNY"
        currencies={["CNY"]}
        value={pricePerThousand}
        onValueChange={(value) => setPricePerThousand(value ?? 0)}
        min={0}
        max={1000}
        quickAdd={[]}
        description="按千字计价，1 书币 = 1 分，保存后自动重算全书价格。"
      />
      <div className="row" style={{ gap: "var(--space-4)", alignItems: "flex-start" }}>
        <NumberField
          label="VIP 折扣"
          value={vipDiscount}
          onValueChange={setVipDiscount}
          min={0}
          max={10}
          suffix=" 折"
          description="10 = 不打折，9 = 九折，0 = VIP 免费读。"
        />
        <NumberField
          label="整本买断价"
          value={buyout}
          onValueChange={setBuyout}
          min={0}
          max={100000}
          suffix=" 书币"
          description="0 表示不提供买断。"
        />
      </div>

      {save.isError ? <Alert tone="danger" title="保存失败">{apiErrorMessage(save.error)}</Alert> : null}
      {recalc.isError ? <Alert tone="danger" title="重算失败">{apiErrorMessage(recalc.error)}</Alert> : null}

      <div className="row" style={{ justifyContent: "flex-end" }}>
        <ConfirmMorph
          tone="neutral"
          label="重算"
          prompt="按当前设置重算全书价格？"
          confirmLabel="重算"
          pendingLabel="正在重算"
          doneLabel="已重算"
          errorLabel="重算失败"
          onConfirm={() => recalc.mutateAsync()}
        />
        <Button onClick={() => save.mutate()} loading={save.isPending}>
          {saved ? "已保存" : "保存"}
        </Button>
      </div>
    </div>
  );
}

export default NovelBookPaywallForm;
