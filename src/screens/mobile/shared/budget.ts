import { useToday } from "@/hooks/useToday";
import { useMemo } from "react";
import { currentMonthSummary, inferPayday } from "@/data/transactions";
import type { Txn } from "@/types";

/**
 * 이번 달 남은 예산 — PC 홈 BudgetHero(computeHomeBudget)와 같은 규칙.
 * 예산 = 이번 달 급여 입금 합, 남은 예산 = 예산 − 이번 달 지출.
 * 급여 기록이 없으면 가짜 기본값을 쓰지 않고 "noIncome" 으로 알린다.
 * 다음 급여일은 가장 최근 급여 입금의 "일" 로 추정하고, 기록이 없으면 이번 달 말일.
 */
const DAY_MS = 86_400_000;

export type BudgetTone = "empty" | "noIncome" | "ok" | "tight" | "over";

export interface MonthBudget {
  /** 이번 달 급여 입금 합 (= 예산). 0 이면 급여 기록 없음 */
  income: number;
  expense: number;
  remaining: number;
  /** 예산 사용률(%) — 100 을 넘을 수 있다. */
  usedPct: number;
  /** 급여 주기(또는 이번 달) 경과율 0–100 — 사용률 막대의 "오늘" 표시 위치. */
  elapsedPct: number;
  /** 급여 기록으로 급여일을 알았는지. false 면 기준일은 이번 달 말일 */
  paydayKnown: boolean;
  daysToPayday: number;
  /** 다음 급여일까지 하루에 쓸 수 있는 금액 (넘었으면 0). */
  perDay: number;
  tone: BudgetTone;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const daysBetween = (from: Date, to: Date) =>
  Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS);
const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** year/month 의 day 일. 그 달에 없는 날(31일 등)은 말일로 맞춘다. */
function dateInMonth(year: number, month: number, day: number): Date {
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, last));
}

export function computeMonthBudget(
  txns: readonly Txn[],
  now: Date = new Date(),
): MonthBudget {
  const today = startOfDay(now);
  const todayKey = ymd(today);
  const summary = currentMonthSummary(txns, now);

  let income = 0;
  let hasTxns = false;
  let lastPayDate = "";
  for (const t of txns) {
    const isPay = inferPayday(t);
    // 미래 날짜로 적어 둔 급여는 추정에서 뺀다.
    if (isPay && t.date <= todayKey && t.date > lastPayDate) lastPayDate = t.date;
    if (!t.date.startsWith(summary.key)) continue;
    hasTxns = true;
    if (isPay) income += t.amount;
  }
  const expense = summary.expense;
  const remaining = income - expense;
  const usedPct = income > 0 ? Math.round((expense / income) * 100) : 0;

  const y = today.getFullYear();
  const m = today.getMonth();
  let next: Date;
  let prev: Date;
  if (lastPayDate) {
    const payDay = Number(lastPayDate.slice(8, 10)) || 1;
    const thisPay = dateInMonth(y, m, payDay);
    const paidThisCycle = lastPayDate >= ymd(thisPay);
    next =
      today < thisPay || (today.getTime() === thisPay.getTime() && !paidThisCycle)
        ? thisPay
        : dateInMonth(y, m + 1, payDay);
    prev = dateInMonth(next.getFullYear(), next.getMonth() - 1, payDay);
  } else {
    next = new Date(y, m + 1, 0);
    prev = new Date(y, m, 0);
  }
  const daysToPayday = Math.max(0, daysBetween(today, next));
  const span = Math.max(1, daysBetween(prev, next));
  const elapsedPct = Math.min(
    100,
    Math.max(0, Math.round((daysBetween(prev, today) / span) * 100)),
  );
  const perDay = remaining > 0 ? Math.floor(remaining / Math.max(1, daysToPayday)) : 0;

  const tone: BudgetTone = !hasTxns
    ? "empty"
    : income <= 0
      ? "noIncome"
      : usedPct >= 100
        ? "over"
        : usedPct >= 85
          ? "tight"
          : "ok";

  return {
    income,
    expense,
    remaining,
    usedPct,
    elapsedPct,
    paydayKnown: lastPayDate !== "",
    daysToPayday,
    perDay,
    tone,
  };
}

export function useMonthBudget(txns: readonly Txn[]): MonthBudget {
  const today = useToday();
  return useMemo(() => computeMonthBudget(txns, today), [txns, today]);
}

/** 예산 카드 배지 — "월급일까지 D-10" / "월말까지 D-16" */
export function paydayBadge(b: MonthBudget): string {
  if (b.daysToPayday === 0) return b.paydayKnown ? "오늘 월급날" : "오늘 말일";
  return `${b.paydayKnown ? "월급일까지" : "월말까지"} D-${b.daysToPayday}`;
}

/** 모바일 홈 상단 제목의 뒷부분 (PC Topbar 헤드라인의 짧은 판). */
export const BUDGET_HEADLINE: Record<BudgetTone, string> = {
  empty: "오늘도 차근차근 적어봐요",
  noIncome: "오늘도 차근차근 적어봐요",
  ok: "예산 안쪽이에요",
  tight: "예산이 얼마 안 남았어요",
  over: "이번 달 예산을 넘었어요",
};
