"use client";

import { MoneyInput } from "@/components/uiora/money-input/money-input";

/** The server stores money as a decimal string ("50.00") and compares min/max in minor units. */
export function parseMoney(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number.parseFloat(String(value));
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

export function formatMoney(minor: number | null): string {
  if (minor === null) return "";
  return (minor / 100).toFixed(2);
}

interface MoneyFieldProps {
  id: string;
  label: string;
  description?: string;
  value: unknown;
  min?: number;
  max?: number;
  onChange: (value: string) => void;
}

export function MoneyField({ id, label, description, value, min, max, onChange }: MoneyFieldProps) {
  return (
    <MoneyInput
      id={id}
      label={label}
      description={description}
      currency="CNY"
      currencies={["CNY"]}
      locale="zh-CN"
      value={parseMoney(value)}
      min={min !== undefined ? min * 100 : undefined}
      max={max !== undefined ? max * 100 : undefined}
      step={100}
      onValueChange={(next) => onChange(formatMoney(next))}
    />
  );
}
