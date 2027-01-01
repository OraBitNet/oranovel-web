"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";

import { paymentApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import { Alert } from "@/components/uiora/alert/alert";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { Dialog, DialogContent } from "@/components/uiora/dialog/dialog";
import { Input } from "@/components/uiora/input/input";
import { SegmentedControl } from "@/components/uiora/segmented-control/segmented-control";
import { Textarea } from "@/components/uiora/textarea/textarea";

import { coin, coinsToMinor } from "../userStatus";

const DIRECTIONS = [
  { value: "credit", label: "入账" },
  { value: "debit", label: "扣减" },
];

interface UserCoinsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: number;
  username: string;
  /** 当前真金书币余额（最小单位）。 */
  paidMinor: number;
  onAdjusted: () => void;
}

/**
 * 书币加减。
 *
 * 只走真金书币（coins_paid）：赠币由 user_bonus_coin_lots 批次背书，
 * 手工加减会立刻破坏「账户余额 == 批次余额之和」的不变量，因此只读展示。
 * 提交后后端写一条 ledger 分录，流水与对账都能追溯。
 */
export function UserCoinsDialog({
  open,
  onOpenChange,
  userId,
  username,
  paidMinor,
  onAdjusted,
}: UserCoinsDialogProps) {
  const [direction, setDirection] = useState("credit");
  const [amount, setAmount] = useState("");
  const [remark, setRemark] = useState("");
  const [error, setError] = useState("");

  const minor = coinsToMinor(amount);
  const delta = minor === null ? 0 : direction === "debit" ? -minor : minor;
  const next = paidMinor + delta;

  const adjust = useMutation({
    mutationFn: () =>
      paymentApi.adjustAsset(userId, {
        asset: "coins_paid",
        delta_minor: delta,
        remark: remark.trim(),
      }),
    onSuccess: () => {
      setError("");
      setAmount("");
      setRemark("");
      setDirection("credit");
      onOpenChange(false);
      onAdjusted();
    },
    onError: (err) => setError(apiErrorMessage(err)),
  });

  function reset() {
    setError("");
    setAmount("");
    setRemark("");
    setDirection("credit");
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen);
        if (!nextOpen) reset();
      }}
    >
      <DialogContent
        title="调整书币"
        description={`用户 #${userId} · ${username}`}
      >
        <div className="stack">
          <SegmentedControl
            label="调整方向"
            options={DIRECTIONS}
            value={direction}
            onValueChange={setDirection}
          />
          <Input
            label="金额"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            placeholder="按书币填写，最多两位小数"
            description="1 书币 = 1 分，调整会写入账本流水。"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
          <Textarea
            label="备注"
            rows={2}
            placeholder="写明调整原因，便于对账追溯"
            value={remark}
            onChange={(event) => setRemark(event.target.value)}
          />
          <p className="muted" style={{ margin: 0, fontSize: "var(--text-sm)" }}>
            当前 {coin(paidMinor)} {direction === "debit" ? "-" : "+"}{" "}
            {coin(minor ?? 0)} = 调整后 {coin(next)}
          </p>
          {error ? (
            <Alert tone="danger" title="调整失败">
              {error}
            </Alert>
          ) : null}
          <div>
            <ConfirmMorph
              label={direction === "debit" ? "确认扣减" : "确认入账"}
              prompt={`确认${direction === "debit" ? "扣减" : "增加"} ${coin(minor ?? 0)}？`}
              confirmLabel="提交"
              cancelLabel="取消"
              pendingLabel="正在提交"
              doneLabel="已调整"
              errorLabel="调整失败"
              tone={direction === "debit" ? "danger" : "neutral"}
              disabled={delta === 0 || !remark.trim()}
              onConfirm={() => adjust.mutateAsync().then(() => undefined)}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
