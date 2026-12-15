import type { Subscription } from "@/types";

const DAY_MS = 86_400_000;

/** year/month 의 day 일. 그 달에 없는 날(31일 등)은 말일로 맞춘다. */
const clampDate = (y: number, m: number, d: number) =>
  new Date(y, m, Math.min(d, new Date(y, m + 1, 0).getDate()));

/**
 * 구독의 다음 결제일(오늘 포함). 월 결제는 day, 연 결제는 next("MM.DD") 기준.
 * 계산할 수 없으면 null. today 는 자정 기준 Date.
 */
export function nextBillingDate(s: Subscription, today: Date): Date | null {
  const y = today.getFullYear();
  const m = today.getMonth();
  if (s.cycle === "월") {
    if (!s.day) return null;
    const cur = clampDate(y, m, s.day);
    return cur >= today ? cur : clampDate(y, m + 1, s.day);
  }
  const mmdd = s.next?.match(/^(\d{1,2})\.(\d{1,2})$/);
  if (!mmdd) return null;
  const nm = Number(mmdd[1]) - 1;
  const nd = Number(mmdd[2]);
  const cur = clampDate(y, nm, nd);
  return cur >= today ? cur : clampDate(y + 1, nm, nd);
}

/** today 부터 다음 결제일까지 남은 날 수. 모르면 null. */
export function daysUntilBilling(s: Subscription, today: Date): number | null {
  const d = nextBillingDate(s, today);
  return d ? Math.round((d.getTime() - today.getTime()) / DAY_MS) : null;
}
