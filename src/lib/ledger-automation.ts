import type { Subscription, Txn, TxnType } from "@/types";
import { dueDate, type LedgerRule } from "./ledger-rules";
import { toLocalYmd } from "./date";

export type CategoryRule = { id: string; kind: TxnType; party: string; category: string };
export const FREE_CATEGORIES = 5;

export function partyName(value?: string) {
  const name = value?.trim().replace(/\s+/g, " ").toLowerCase() ?? "";
  return name.length > 80 || /[*＊○●]/.test(name) || /^(이체|송금|입금|출금|카드|자동이체|기타)$/.test(name) ? "" : name;
}

export function categoryKey(type: TxnType, party?: string) {
  const name = partyName(party);
  return name ? type + ":" + name : "";
}

function monthNumber(date: string) {
  return Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
}

// 한 달에 여러 번 결제한 가맹점이나 중간에 건너뛴 달은 추천에서 제외한다.
export function detectPayments(rows: readonly Txn[], today: string,
  rules: readonly LedgerRule[], subscriptions: readonly Subscription[]) {
  const taken = new Set([
    ...rules.filter((r) => r.kind === "out").map((r) => partyName(r.label)),
    ...subscriptions.map((s) => partyName(s.name)),
  ]);
  const groups = new Map<string, Txn[]>();
  const now = monthNumber(today);
  for (const row of rows) {
    if (row.type !== "out" || row.amount >= 0 || row.date > today || now - monthNumber(row.date) > 3 || row.cat === "이체") continue;
    const name = partyName(row.label);
    if (!name || taken.has(name) || (row.counterparty && !partyName(row.counterparty))) continue;
    const group = groups.get(name) ?? [];
    group.push(row);
    groups.set(name, group);
  }
  return Array.from(groups.values()).flatMap((group) => {
    if (group.length < 3) return [];
    group.sort((a, b) => b.date.localeCompare(a.date));
    const latest = group[0];
    const month = monthNumber(latest.date);
    const recent = group.filter((r) => monthNumber(r.date) >= month - 2);
    if (recent.length !== 3 || recent.some((r, i) => monthNumber(r.date) !== month - i ||
      r.amount !== latest.amount || partyName(r.counterparty) !== partyName(latest.counterparty))) return [];
    const days = recent.map((r) => Number(r.date.slice(8)));
    if (Math.max(...days) - Math.min(...days) > 3) return [];
    const day = recent.every((r) => dueDate(r.date, 31) === r.date) ? 31 : days.sort((a, b) => a - b)[1];
    if (month < now && dueDate(today, day) < today) return [];
    const [year, monthIndex] = latest.date.split("-").map(Number);
    const nextMonth = toLocalYmd(new Date(year, monthIndex, 1));
    return [{ label: latest.label.trim(), amount: -latest.amount, category: latest.cat || "기타",
      day, dates: recent.map((r) => r.date), nextMonth }];
  }).sort((a, b) => b.amount - a.amount);
}
