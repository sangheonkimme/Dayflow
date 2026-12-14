import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";
import styles from "./Badge.module.css";

// docs/redesign-2026-12.md §4 — Badge
// 작은 라벨(결제, 입금, D-day 등). --text-xs/600, --radius-sm.
// - neutral  : --sunken 바탕 (기본, "결제")
// - highlight: --highlight 바탕 + --on-highlight 글자 ("D-11")
// - income   : --income 바탕 + --on-ink 글자 ("입금")
// - alert    : --alert 바탕 + --on-ink 글자 ("초과")

export type BadgeTone = "neutral" | "highlight" | "income" | "alert";

interface BadgeOwnProps {
  tone?: BadgeTone;
  className?: string;
  children?: ReactNode;
}

export type BadgeProps = BadgeOwnProps &
  Omit<HTMLAttributes<HTMLSpanElement>, keyof BadgeOwnProps>;

export function Badge({
  tone = "neutral",
  className,
  children,
  ...rest
}: BadgeProps) {
  return (
    <span {...rest} className={cx(styles.badge, styles[tone], className)}>
      {children}
    </span>
  );
}
