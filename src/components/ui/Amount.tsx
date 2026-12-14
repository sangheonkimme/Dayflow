import type { HTMLAttributes } from "react";
import { formatWon } from "@/lib/format";
import { cx } from "./cx";
import styles from "./Amount.module.css";

// docs/redesign-2026-12.md §3.1 · §4 — Amount
// 금액 표기를 한 곳에서: ₩ + 천 단위 쉼표(src/lib/format.ts formatWon) + 기호 + 색 + 고정폭 숫자.
// - type="out": "−₩4,900" (기호 U+2212, 글자색은 부모 것 = 보통 --ink)
// - type="in" : "+₩120,000" (--income)
// - type 생략 : 중립. 음수면 항상 "−", 양수는 signed 일 때만 "+".
// 색만으로 수입/지출을 구분하지 않도록 type 이 있으면 기호를 기본으로 붙인다.

export type AmountType = "in" | "out";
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

/** 지출 기호. 하이픈(-)이 아니라 수학 기호 마이너스(U+2212). */
export const MINUS_SIGN = "−";

export interface FormatAmountOptions {
  type?: AmountType;
  /** 기호(+/−) 표시. 기본: type 이 있으면 true, 없으면 false (음수의 − 는 항상 표시). */
  signed?: boolean;
}

/**
 * Amount 와 같은 규칙의 문자열. aria-label, title, 내보내기 미리보기 등
 * 컴포넌트를 못 쓰는 곳에서 같은 표기를 내야 할 때 쓴다.
 * 지출이 음수로 저장돼 있어도(type="out", value=-4900) 크기만 쓴다.
 */
export function formatAmount(
  value: number,
  { type, signed = type !== undefined }: FormatAmountOptions = {},
): string {
  const n = Number.isFinite(value) ? value : 0;
  const magnitude = Math.floor(Math.abs(n));
  const body = formatWon(magnitude);
  if (magnitude === 0) return body;
  if (type === "in") return signed ? `+${body}` : body;
  if (type === "out") return signed ? `${MINUS_SIGN}${body}` : body;
  if (n < 0) return `${MINUS_SIGN}${body}`;
  return signed ? `+${body}` : body;
}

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
