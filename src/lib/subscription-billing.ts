import type { Subscription } from "@/types";

/** 연 결제의 결제 월(1~12). `next`("MM.DD")에서 읽는다. 모르면 undefined. */
export function billingMonth(
  sub: Pick<Subscription, "cycle" | "next">,
): number | undefined {
  return sub.cycle === "년" ? parseBillingNext(sub.next)?.month : undefined;
}

type BillingFields = Pick<Subscription, "cycle" | "day" | "next">;

function parseBillingNext(next?: string) {
  const match = next?.match(/^(\d{1,2})(?:\.(\d{1,2}))?$/);
  if (!match) return undefined;
  const month = Number(match[1]);
  if (month < 1 || month > 12) return undefined;
  return { month, day: match[2] === undefined ? undefined : Number(match[2]) };
}

export function billingRule(sub: BillingFields) {
  const stored = parseBillingNext(sub.next);
  const preferredDay = sub.day ?? stored?.day;
  const day = preferredDay !== undefined &&
    Number.isInteger(preferredDay) && preferredDay >= 1 && preferredDay <= 31
    ? preferredDay
    : undefined;
  return { month: sub.cycle === "년" ? stored?.month : undefined, day };
}

/** 결제 규칙 표기 — "매월 7일" / "매년 3월 15일". */
export function formatBillingRule(sub: BillingFields): string {
  const { month, day } = billingRule(sub);
  if (sub.cycle === "년") {
    if (month && day) return `매년 ${month}월 ${day}일`;
    if (month) return `매년 ${month}월`;
    return "매년";
  }
  return day ? `매월 ${day}일` : "매월";
}

const daysInMonth = (year: number, month: number) =>
  new Date(year, month + 1, 0).getDate();

/**
 * 오늘을 포함한 다음 결제일. 저장 규칙과 같이 월 결제일이 없는 달은
 * 건너뛰고, 연 결제일이 없는 해는 해당 월 말일로 맞춘다.
 */
export function nextBillingDate(sub: BillingFields, today: Date): Date | null {
  const { month, day } = billingRule(sub);
  if (day === undefined || !Number.isFinite(today.getTime())) return null;
  const year = today.getFullYear();
  const currentMonth = today.getMonth();
  const currentDay = today.getDate();

  if (sub.cycle === "년") {
    if (month === undefined) return null;
    const monthIndex = month - 1;
    const at = (year: number) =>
      new Date(year, monthIndex, Math.min(day, daysInMonth(year, monthIndex)));
    const thisYear = at(year);
    const startOfToday = new Date(year, currentMonth, currentDay);
    return thisYear >= startOfToday ? thisYear : at(year + 1);
  }

  let monthIndex = currentMonth + Number(day < currentDay);
  while (day > daysInMonth(year, monthIndex)) monthIndex++;
  return new Date(year, monthIndex, day);
}

/** 현지 날짜 기준으로 남은 날을 센다. 일광 절약 시간으로 하루 길이가 바뀌어도 같다. */
export function daysUntilBilling(sub: BillingFields, today: Date): number | null {
  const next = nextBillingDate(sub, today);
  if (!next) return null;
  const utcDay = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return (utcDay(next) - utcDay(today)) / 86_400_000;
}
