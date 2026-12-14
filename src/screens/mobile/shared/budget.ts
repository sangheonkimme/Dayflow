import { useMemo } from "react";
import { currentMonthSummary, inferPayday } from "@/data/transactions";
import type { Txn } from "@/types";

/**
 * 이번 달 남은 예산 — PC 홈 MoneyFlow 와 같은 계산.
 * 예산(=월급 실수령) 은 이번 달 payday 입금 합계, 없으면 MoneyFlow 와 같은 기본값.
 * 남은 예산 = 예산 − 이번 달 지출.
 */
const FALLBACK_INCOME = 3_200_000;
/** 월급 거래가 하나도 없을 때 가정하는 월급일. */
const DEFAULT_PAYDAY = 25;
const DAY_MS = 86_400_000;

export type BudgetTone = "none" | "ok" | "tight" | "over";

export interface MonthBudget {
  income: number;
  expense: number;
  remaining: number;
  /** 예산 사용률(%) — 100 을 넘을 수 있다. */
  usedPct: number;
  /** 급여 주기 경과율(%) 0–100 — 사용률 막대의 "오늘" 표시 위치. */
  elapsedPct: number;
  daysToPayday: number;
  /** 다음 월급일까지 하루에 쓸 수 있는 금액 (음수면 0). */
  perDay: number;
  tone: BudgetTone;
}

function clampDay(year: number, month: number, day: number): Date {
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, last));
}

export function computeMonthBudget(
  txns: readonly Txn[],
  now: Date = new Date(),
): MonthBudget {
  const summary = currentMonthSummary(txns);
  let paydaySum = 0;
  let hasThisMonth = false;
  let lastPayDate = "";
  for (const t of txns) {
    const isPay = inferPayday(t);
    if (isPay && t.date > lastPayDate) lastPayDate = t.date;
    if (!t.date.startsWith(summary.key)) continue;
    hasThisMonth = true;
    if (isPay) paydaySum += t.amount;
  }
  const income = paydaySum || FALLBACK_INCOME;
  const expense = summary.expense;
  const remaining = income - expense;
  const usedPct = income > 0 ? Math.round((expense / income) * 100) : 0;

  const payDay = lastPayDate
    ? Number(lastPayDate.slice(8, 10)) || DEFAULT_PAYDAY
    : DEFAULT_PAYDAY;
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = new Date(y, m, now.getDate());
  const thisPay = clampDay(y, m, payDay);
  const next = today <= thisPay ? thisPay : clampDay(y, m + 1, payDay);
  const prev = clampDay(next.getFullYear(), next.getMonth() - 1, payDay);
  const daysToPayday = Math.round((next.getTime() - today.getTime()) / DAY_MS);
  const span = Math.max(1, next.getTime() - prev.getTime());
  const elapsedPct = Math.min(
    100,
    Math.max(0, Math.round(((today.getTime() - prev.getTime()) / span) * 100)),
  );
  const perDay =
    remaining > 0 ? Math.floor(remaining / Math.max(1, daysToPayday)) : 0;

  const tone: BudgetTone = !hasThisMonth
    ? "none"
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
    daysToPayday,
    perDay,
    tone,
  };
}

export function useMonthBudget(txns: readonly Txn[]): MonthBudget {
  return useMemo(() => computeMonthBudget(txns), [txns]);
}

/** 모바일 홈 상단 제목의 뒷부분 (PC Topbar 헤드라인의 짧은 판). */
export const BUDGET_HEADLINE: Record<BudgetTone, string> = {
  none: "차근차근 적어봐요",
  ok: "순조로워요",
  tight: "조금 아껴봐요",
  over: "예산을 넘었어요",
};
