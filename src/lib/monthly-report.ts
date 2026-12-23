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
  const changes = new Map<string, number>();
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
    changes.set(cat, (changes.get(cat) ?? 0) + (isCurrent ? amount : -amount));
    if (isCurrent) {
      expense += amount;
      paidDays.add(row.date);
      if (cat === "구독") subscriptions += amount;
    } else prior += amount;
  }
  if (!hasRows) return null;
  let increase: { cat: string; amount: number } | null = null;
  if (hasPrior) {
    for (const [cat, amount] of changes) {
      if (amount > (increase?.amount ?? 0)) increase = { cat, amount };
    }
  }
  return {
    expense, elapsed, noSpend: elapsed - paidDays.size, increase,
    delta: hasPrior ? expense - prior : null,
    subscriptionPct: expense ? Math.round(subscriptions / expense * 100) : 0,
    projectedNet: income - Math.round(expense * days / elapsed),
    partial: elapsed < days,
  };
}
