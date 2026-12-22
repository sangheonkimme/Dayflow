import { useMemo } from "react";
import { useToday } from "@/hooks/useToday";
import { usePreferences } from "@/data/preferences";
import { useSubscriptions } from "@/data/subscriptions";
import { computeHomeBudget, type HomeBudget as MonthBudget, type BudgetTone } from "@/lib/home-budget";
import { preferredPayday } from "@/lib/payday";
import type { Txn } from "@/types";

export type { MonthBudget };

export function useMonthBudget(txns: readonly Txn[]): MonthBudget {
  const today = useToday();
  const { all: subs } = useSubscriptions();
  const [tweaks] = usePreferences();
  const payday = preferredPayday(tweaks);
  return useMemo(() => computeHomeBudget(txns, subs, today, payday), [txns, subs, today, payday]);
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
