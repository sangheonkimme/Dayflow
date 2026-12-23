import { toLocalYm } from "./date";
import type { Txn } from "@/types";

export function monthlyReport(rows: readonly Txn[], month: string, today: Date) {
  const current = toLocalYm(today);
  if (month > current) return null;
  const [year, m] = month.split("-").map(Number);
  const previous = toLocalYm(new Date(year, m - 2, 1));
  const days = new Date(year, m, 0).getDate();
  const elapsed = month === current ? today.getDate() : days;
  const paidDays = new Set<string>();
  const changes = new Map<string, { current: number; previous: number }>();
  let expense = 0, prior = 0, income = 0, subscriptions = 0;
  let hasPrior = false, hasRows = false;
  for (const row of rows) {
    const key = row.date.slice(0, 7);
    if (key !== month && key !== previous) continue;
    if (month === current && Number(row.date.slice(8)) > elapsed) continue;
    const isCurrent = key === month;
    if (isCurrent) hasRows = true;
    else hasPrior = true;
    if (row.type === "in") {
      if (isCurrent) income += row.amount;
      continue;
    }
    const amount = Math.abs(row.amount);
    const cat = row.cat || "기타";
    const totals = changes.get(cat) ?? { current: 0, previous: 0 };
    totals[isCurrent ? "current" : "previous"] += amount;
    changes.set(cat, totals);
    if (isCurrent) {
      expense += amount;
      paidDays.add(row.date);
      if (cat === "구독") subscriptions += amount;
    } else prior += amount;
  }
  if (!hasRows) return null;
  const comparison = hasPrior ? Array.from(changes, ([cat, totals]) => ({
    cat, ...totals, delta: totals.current - totals.previous,
  })).sort((a, b) => b.delta - a.delta) : [];
  const top = comparison[0];
  const increase = top?.delta > 0 ? { cat: top.cat, amount: top.delta } : null;
  // 비교 기준이 있는 선택 지출만 지난달 수준으로 되돌리는 가정이다.
  const flexible = ["카페", "쇼핑", "여가", "외식"];
  const potential = comparison.reduce((sum, row) =>
    row.previous > 0 && flexible.includes(row.cat) ? sum + Math.max(0, row.delta) : sum, 0);
  return {
    comparison, potential,
    expense, elapsed, noSpend: elapsed - paidDays.size, increase,
    delta: hasPrior ? expense - prior : null,
    subscriptionPct: expense ? Math.round(subscriptions / expense * 100) : 0,
    projectedNet: income - Math.round(expense * days / elapsed),
    partial: elapsed < days,
  };
}
