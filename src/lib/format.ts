// ============================================================
// Currency formatting helpers
// ============================================================

/**
 * Unsigned won format: "₩1,234"
 * Floors absolute value before formatting (used by salary calculator etc.)
 */
export const formatWon = (n: number): string =>
  "₩" + Math.abs(Math.floor(n)).toLocaleString("ko-KR");

export type AmountType = "in" | "out";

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
