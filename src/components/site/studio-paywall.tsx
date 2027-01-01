"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/uiora/button/button";
import { Input } from "@/components/uiora/input/input";
import { Select } from "@/components/uiora/select/select";
import { siteStudioApi } from "@/lib/api/site";
import type { StudioBookDetail } from "@/lib/api/studio";
import { useAppToast } from "@/lib/toast/app-toast";
import styles from "./studio-forms.module.css";

const paywallModes = [
  { value: "free_all", label: "全本免费" },
  { value: "free_n_then_paid", label: "前 N 章免费，之后按章收费" },
  { value: "free_n_then_vip", label: "前 N 章免费，之后 VIP 专享/折扣" },
  { value: "buyout", label: "前 N 章免费，之后整本买断" },
  { value: "manual", label: "纯手动逐章设置" },
];

/**
 * 收费设置。
 *
 * 保存即重算整本书的章节定价（同一事务）：作品策略与章节价格必须一起变，
 * 否则读者会按旧价购买，引发退款纠纷。
 *
 * 折扣率在表单里用「折」（9 = 九折），提交前转成基点（9000）；服务端只
 * 接受整数基点，避免浮点把 8.5 折变成 84.999%。
 */
export function StudioPaywallPanel({ book }: { book: StudioBookDetail["book"] }) {
  const router = useRouter();
  const toast = useAppToast();
  const [mode, setMode] = useState(book.paywall_mode || "free_n_then_paid");
  const [freeCount, setFreeCount] = useState(String(book.free_chapter_count ?? 0));
  const [perThousand, setPerThousand] = useState(String(book.price_per_thousand ?? 0));
  const [vipDiscount, setVipDiscount] = useState(
    String(Math.round((book.vip_discount_bp ?? 10000) / 1000)),
  );
  const [buyout, setBuyout] = useState(String(book.buyout_price_coins ?? 0));
  const [pending, setPending] = useState(false);

  const save = async () => {
    setPending(true);
    try {
      const res = await siteStudioApi.updatePaywall(book.id, {
        paywall_mode: mode,
        free_chapter_count: Number(freeCount) || 0,
        price_per_thousand: Number(perThousand) || 0,
        vip_discount_bp: (Number(vipDiscount) || 10) * 1000,
        buyout_price_coins: Number(buyout) || 0,
      });
      toast.success(res.message || `已保存并重算 ${res.data.affected} 章`);
      router.refresh();
    } catch (err) {
      toast.apiError(err, "保存失败");
    } finally {
      setPending(false);
    }
  };

  return (
    <section>
      <h2 className={styles.sideTitle}>收费设置</h2>
      <div className={styles.paywallForm}>
        <Select label="收费方式" options={paywallModes} value={mode} onValueChange={setMode} />

        <div className={styles.twoCol}>
          <Input
            label="免费章节数"
            inputMode="numeric"
            description="前 N 章免费，从第 N+1 章开始按下面的规则收费。"
            value={freeCount}
            onChange={(e) => setFreeCount(e.target.value)}
          />
          <Input
            label="千字价格（书币）"
            inputMode="numeric"
            description="按章字数四舍五入到整数书币。"
            value={perThousand}
            onChange={(e) => setPerThousand(e.target.value)}
          />
        </div>

        <div className={styles.twoCol}>
          <Input
            label="VIP 折扣（折）"
            inputMode="numeric"
            description="10 = 不打折，9 = 九折。"
            value={vipDiscount}
            onChange={(e) => setVipDiscount(e.target.value)}
          />
          <Input
            label="整本买断价（书币）"
            inputMode="numeric"
            description="0 表示不提供买断。"
            value={buyout}
            onChange={(e) => setBuyout(e.target.value)}
          />
        </div>

        <div className={styles.actions}>
          <Button loading={pending} onClick={save}>
            保存并重算
          </Button>
          <span className={styles.inlineCheck}>会同时更新所有章节的定价。</span>
        </div>
      </div>
    </section>
  );
}
