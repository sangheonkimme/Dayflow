import { toLocalYm, toLocalYmd } from "@/lib/date";
import type { Txn } from "@/types";

export function spendingChange(txns: readonly Txn[], now: Date) {
  const today = toLocalYmd(now);
  const month = toLocalYm(now);
  const previous = toLocalYm(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const cutoff = previous + today.slice(7);
  let currentOut = 0;
  let previousOut = 0;
  for (const t of txns) {
    if (t.type !== "out") continue;
    if (t.date.startsWith(month) && t.date <= today) currentOut += Math.abs(t.amount);
    if (t.date.startsWith(previous) && t.date <= cutoff) previousOut += Math.abs(t.amount);
  }
  return previousOut ? Math.round(((currentOut - previousOut) / previousOut) * 100) : null;
}

export function chartCategories(sorted: { cat: string; amount: number }[]) {
  if (sorted.length <= 5) return sorted;
  const top = sorted.filter((row) => row.cat !== "기타").slice(0, 4);
  const amount = sorted.reduce((sum, row) => top.includes(row) ? sum : sum + row.amount, 0);
  return [...top, { cat: "기타", amount }];
}
