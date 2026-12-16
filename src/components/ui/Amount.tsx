import type { HTMLAttributes } from "react";
import { formatAmount, type AmountType } from "@/lib/format";
import { cx } from "./cx";
import styles from "./Amount.module.css";

// docs/redesign-2026-12.md §3.1 · §4 — Amount
// 금액 표기를 한 곳에서: ₩ + 천 단위 쉼표(src/lib/format.ts formatWon) + 기호 + 색 + 고정폭 숫자.
// - type="out": "−₩4,900" (기호 U+2212, 글자색은 부모 것 = 보통 --ink)
// - type="in" : "+₩120,000" (--income)
// - type 생략 : 중립. 음수면 항상 "−", 양수는 signed 일 때만 "+".
// 색만으로 수입/지출을 구분하지 않도록 type 이 있으면 기호를 기본으로 붙인다.

export { formatAmount, MINUS_SIGN, type AmountType, type FormatAmountOptions } from "@/lib/format";

/** §3.2 글자 토큰 이름 그대로. 생략하면 부모 글자 크기를 따른다. */
export type AmountSize =
  | "xs"
  | "sm"
  | "base"
  | "md"
  | "lg"
  | "xl"
  | "2xl"
  | "hero";

interface AmountOwnProps {
  value: number;
  type?: AmountType;
  signed?: boolean;
  size?: AmountSize;
  className?: string;
}

export type AmountProps = AmountOwnProps &
  Omit<HTMLAttributes<HTMLSpanElement>, keyof AmountOwnProps | "children">;

const SIZE_CLASS: Record<AmountSize, string> = {
  xs: styles.xs,
  sm: styles.sm,
  base: styles.base,
  md: styles.md,
  lg: styles.lg,
  xl: styles.xl,
  "2xl": styles.xxl,
  hero: styles.hero,
};

export function Amount({
  value,
  type,
  signed,
  size,
  className,
  ...rest
}: AmountProps) {
  return (
    <span
      {...rest}
      className={cx(
        styles.amount,
        size && SIZE_CLASS[size],
        type === "in" && styles.income,
        className,
      )}
    >
      {formatAmount(value, { type, signed })}
    </span>
  );
}
