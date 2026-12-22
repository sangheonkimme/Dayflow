import { nextBillingDate } from "@/lib/subscription-billing";
import { toLocalYmd as toYmd } from "@/lib/date";
import {
  categoryShare,
  currentMonthSummary,
  inferPayday,
  type CategoryShare,
} from "@/data/transactions";
import type { Subscription, Txn } from "@/types";
// docs/redesign-2026-12.md §5.2 — 홈 1행의 남은 예산 카드.
// 예산 = 이번 달 급여 실수령(payday 입금 합). 남은 예산 = 예산 − 이번 달 지출.
// (예전 MoneyFlow 위젯의 계산 그대로. 다만 급여 기록이 없을 때 가짜 기본값은 쓰지 않는다.)

const DAY_MS = 86_400_000;
const TOP_CATEGORIES = 5;

export type BudgetTone = "empty" | "noIncome" | "ok" | "tight" | "over";

export interface HomeBudget {
  /** 이번 달 (1–12) */
  month: number;
  /** 이번 달 거래가 하나라도 있는지 */
  hasTxns: boolean;
  /** 이번 달 급여 실수령 합 (= 예산). 0 이면 급여 기록 없음 */
  budget: number;
  /** 이번 달 모든 입금 합 */
  inflow: number;
  /** 이번 달 지출 합 (양수) */
  expense: number;
  remaining: number;
  /** 예산 사용률(%) — 100 을 넘을 수 있다 */
  usedPct: number;
  /** 급여일을 아는지 (환경설정의 월급일 또는 급여 기록으로 추정). false 면 nextPayday 는 이번 달 말일 */
  paydayKnown: boolean;
  nextPayday: Date;
  daysToPayday: number;
  /** 급여 주기(또는 이번 달) 경과율 0–100 */
  elapsedPct: number;
  /** 다음 급여일까지 하루에 쓸 수 있는 금액 (넘었으면 0) */
  perDay: number;
  reserved: number;
  /** 가장 최근 급여 입금액 (없으면 0) */
  lastPayAmount: number;
  categories: CategoryShare[];
  /** 활성 구독의 월 환산 합 */
  fixedCost: number;
  tone: BudgetTone;
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** year/month 의 day 일. 그 달에 없는 날(31일 등)은 말일로 맞춘다. month 는 넘쳐도 된다. */
export function dateInMonth(year: number, month: number, day: number): Date {
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, last));
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS);
}

/** 활성 구독의 월 환산 합 (연 결제는 12로 나눈다) */
export function monthlyFixedCost(subs: readonly Subscription[]): number {
  let total = 0;
  for (const s of subs) {
    if (s.status !== "active") continue;
    total += s.cycle === "년" ? Math.round(s.price / 12) : s.price;
  }
  return total;
}

// 남은 예산에 이미 반영한 거래 한 건은 같은 결제 한 건과만 짝짓는다.
function pendingBills(subs: readonly Subscription[], rows: readonly Txn[], today: Date, until: Date) {
  const key = (date: string, name: string, price: number) =>
    JSON.stringify([date, name.trim().toLowerCase(), price]);
  const recorded = new Map<string, number>();
  const start = toYmd(today);
  for (const row of rows) {
    if (row.type !== "out" || row.date < start || !row.date.startsWith(start.slice(0, 7))) continue;
    const id = key(row.date, row.label, Math.abs(row.amount));
    recorded.set(id, (recorded.get(id) ?? 0) + 1);
  }
  let total = 0;
  for (const sub of subs) {
    if (sub.status !== "active") continue;
    let due = nextBillingDate(sub, today);
    while (due && due < until) {
      const id = key(toYmd(due), sub.name, sub.price);
      const count = recorded.get(id) ?? 0;
      if (count) recorded.set(id, count - 1);
      else total += sub.price;
      due = nextBillingDate(sub, new Date(due.getFullYear(), due.getMonth(), due.getDate() + 1));
    }
  }
  return total;
}

/**
 * @param paydaySetting 환경설정의 월급일(일, 1–31). null 이면 가장 최근 급여 입금일로 추정한다.
 *   (lib/payday 의 preferredPayday)
 */
export function computeHomeBudget(
  txns: readonly Txn[],
  subs: readonly Subscription[],
  now: Date = new Date(),
  paydaySetting: number | null = null,
): HomeBudget {
  const today = startOfDay(now);
  const todayKey = toYmd(today);
  const summary = currentMonthSummary(txns, today);

  let budget = 0;
  let hasTxns = false;
  let lastPay: Txn | null = null;
  for (const t of txns) {
    const isPay = inferPayday(t);
    // 미래 날짜로 적어 둔 급여는 추정에서 뺀다.
    if (isPay && t.date <= todayKey && (!lastPay || t.date > lastPay.date))
      lastPay = t;
    if (!t.date.startsWith(summary.key)) continue;
    hasTxns = true;
    if (isPay && t.date <= todayKey) budget += t.amount;
  }

  const expense = summary.expense;
  const remaining = budget - expense;
  const usedPct = budget > 0 ? Math.round((expense / budget) * 100) : 0;

  // 다음 급여일: 환경설정의 월급일, 없으면 가장 최근 급여 입금의 "일" 로 추정.
  // 둘 다 없으면 이번 달 말일.
  const y = today.getFullYear();
  const m = today.getMonth();
  const payDay =
    paydaySetting ?? (lastPay ? Number(lastPay.date.slice(8, 10)) || 1 : null);
  let nextPayday: Date;
  let prevPayday: Date;
  if (payDay != null) {
    const thisPay = dateInMonth(y, m, payDay);
    const paidToday = lastPay != null && lastPay.date >= toYmd(thisPay);
    // 오늘이 급여일이어도 아직 입금 기록이 없으면 오늘을 급여일로 본다.
    nextPayday =
      today < thisPay || (today.getTime() === thisPay.getTime() && !paidToday)
        ? thisPay
        : dateInMonth(y, m + 1, payDay);
    prevPayday = dateInMonth(
      nextPayday.getFullYear(),
      nextPayday.getMonth() - 1,
      payDay,
    );
  } else {
    nextPayday = new Date(y, m + 1, 0);
    prevPayday = new Date(y, m, 0);
  }
  const daysToPayday = Math.max(0, daysBetween(today, nextPayday));
  const span = Math.max(1, daysBetween(prevPayday, nextPayday));
  const elapsedPct = Math.min(
    100,
    Math.max(0, Math.round((daysBetween(prevPayday, today) / span) * 100)),
  );
  // 급여일 전날까지, 급여일을 모르면 말일까지. 오늘이 급여일이면 오늘 하루만 계산한다.
  const days = Math.max(1, daysToPayday + Number(payDay == null));
  const reserved = pendingBills(subs, txns, today, new Date(y, m, today.getDate() + days));
  const perDay = Math.floor(Math.max(0, remaining - reserved) / days);

  const tone: BudgetTone = !hasTxns
    ? "empty"
    : budget <= 0
      ? "noIncome"
      : usedPct >= 100
        ? "over"
        : usedPct >= 85
          ? "tight"
          : "ok";

  return {
    month: m + 1,
    hasTxns,
    budget,
    inflow: summary.income,
    expense,
    remaining,
    usedPct,
    paydayKnown: payDay != null,
    nextPayday,
    daysToPayday,
    elapsedPct,
    perDay,
    reserved,
    lastPayAmount: lastPay?.amount ?? 0,
    categories: categoryShare(txns, "expense", today).slice(0, TOP_CATEGORIES),
    fixedCost: monthlyFixedCost(subs),
    tone,
  };
}
