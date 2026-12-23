import { toLocalYmd } from "@/lib/date";
import type { Txn } from "@/types";

export type RuleInput = {
  kind: "budget" | "in" | "out";
  category: string;
  label: string;
  amount: number;
  billing_day: number;
  next_month: string;
};
export type LedgerRule = RuleInput & { id: string };
export const FREE_RULES = 3;

export function dueDate(month: string, day: number) {
  const [y, m] = month.split("-").map(Number);
  return toLocalYmd(new Date(y, m - 1, Math.min(day, new Date(y, m, 0).getDate())));
}

export function firstMonth(today: string, day: number) {
  const month = today.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  return dueDate(month, day) < today ? toLocalYmd(new Date(y, m, 1)) : month + "-01";
}

export function postDemoRules(rules: LedgerRule[], rows: readonly Txn[], today: string) {
  const posted: Txn[] = [];
  const updated = rules.map((rule) => {
    if (rule.kind === "budget") return rule;
    let month = rule.next_month;
    while (month <= today) {
      const date = dueDate(month, rule.billing_day);
      if (date > today) break;
      const amount = rule.kind === "out" ? -rule.amount : rule.amount;
      const matches = (t: Txn) => t.date === date && t.type === rule.kind && t.amount === amount &&
        t.label.trim().toLowerCase() === rule.label.trim().toLowerCase();
      if (!rows.some(matches) && !posted.some(matches)) {
        posted.push({ id: crypto.randomUUID(), label: rule.label, cat: rule.category, type: rule.kind, amount, date, time: "00:00" });
      }
      const [y, m] = month.split("-").map(Number);
      month = toLocalYmd(new Date(y, m, 1));
    }
    return { ...rule, next_month: month };
  });
  return { posted, updated };
}

export function spendingByCategory(rows: readonly Txn[], month: string) {
  const spending = new Map<string, number>();
  for (const row of rows) {
    if (row.type !== "out" || !row.date.startsWith(month)) continue;
    const category = row.cat || "기타";
    spending.set(category, (spending.get(category) ?? 0) + Math.abs(row.amount));
  }
  return spending;
}

export function annualTotals(rows: readonly Txn[], year: number, today: string) {
  const months = Array.from({ length: 12 }, () => ({ income: 0, expense: 0 }));
  let income = 0, expense = 0;
  for (const row of rows) {
    if (!row.date.startsWith(year + "-") || row.date > today) continue;
    const month = months[Number(row.date.slice(5, 7)) - 1];
    if (!month) continue;
    if (row.type === "in") { income += row.amount; month.income += row.amount; }
    else { expense += Math.abs(row.amount); month.expense += Math.abs(row.amount); }
  }
  return { months, income, expense, net: income - expense };
}
