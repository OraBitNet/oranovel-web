"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { siteAccountApi } from "@/lib/api/site";
import styles from "./payment-result.module.css";

/**
 * 支付回跳后的结果提示。
 *
 * 网关的回跳只证明「用户从支付页回来了」，不代表钱已经到账：真正的
 * 依据是订单状态，而它由异步回调推进，通常比浏览器早几秒也晚几秒。
 * 因此这里按订单号轮询几次，把三种状态分开说清楚：
 *
 *   paid     已到账，余额已更新
 *   pending  支付处理中，稍后自动到账（不催用户做任何事）
 *   closed   订单已关闭或未支付
 *
 * 不轮询太久：8 次、间隔 3 秒足够覆盖常见回调延迟，之后提示可以稍后回来查，
 * 而不是让用户盯着一个转圈。
 */
export function PaymentResult({ order }: { order: string }) {
  const [attempts, setAttempts] = useState(0);
  const query = useQuery({
    queryKey: ["recharge-order", order, attempts],
    queryFn: () => siteAccountApi.rechargeOrder(order),
    retry: 0,
    enabled: Boolean(order),
    refetchInterval: (q) => (q.state.data?.paid ? false : 3000),
  });

  useEffect(() => {
    if (!query.data || query.data.paid) return;
    if (attempts >= 8) return;
    const timer = window.setTimeout(() => setAttempts((n) => n + 1), 3000);
    return () => window.clearTimeout(timer);
  }, [attempts, query.data]);

  if (!order) return null;

  // 订单查不到：可能是伪造的单号，也可能不属于当前用户。
  // 两种情况都只说「没有这笔订单」，不透露是否存在。
  if (query.isError) {
    return (
      <div className={styles.wrap}>
        <Alert tone="danger" title="没有找到这笔订单">
          请回到充值页重新下单。
        </Alert>
      </div>
    );
  }

  if (query.isLoading || !query.data) {
    return (
      <div className={styles.wrap}>
        <p className={styles.muted}>正在确认支付结果…</p>
      </div>
    );
  }

  const { paid, status, amount_minor } = query.data;

  if (paid) {
    return (
      <div className={styles.wrap}>
        <Alert tone="success" title="充值成功">
          <span className={styles.row}>
            <Badge tone="success" size="sm">
              已到账
            </Badge>
            <span>¥{(amount_minor / 100).toFixed(2)}</span>
          </span>
          <span className={styles.actions}>
            <Link href="/me" className={styles.linkButton}>
              查看余额
            </Link>
          </span>
        </Alert>
      </div>
    );
  }

  if (status === "pending") {
    return (
      <div className={styles.wrap}>
        <Alert tone="info" title="支付处理中">
          支付结果通常几秒内到达。可以离开这个页面，到账后余额会自动更新。
          {attempts >= 8 ? (
            <span className={styles.actions}>
              <Button variant="secondary" size="sm" onClick={() => setAttempts(0)}>
                再查一次
              </Button>
            </span>
          ) : null}
        </Alert>
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      <Alert tone="warning" title="这笔订单没有完成支付">
        订单状态：{status === "closed" ? "已关闭" : status}。
        <span className={styles.actions}>
          <Link href="/recharge" className={styles.linkButton}>
            重新充值
          </Link>
        </span>
      </Alert>
    </div>
  );
}
