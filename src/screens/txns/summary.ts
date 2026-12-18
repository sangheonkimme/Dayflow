import type { Txn, TxnType } from "@/types";

export const monthKeyOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split("-").map(Number);
  return monthKeyOf(new Date(y, m - 1 + delta, 1));
}

export function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return `${y}년 ${m}월`;
}

function compareTxns(a: Txn, b: Txn): number {
  const d = b.date.localeCompare(a.date);
  return d || (b.time ?? "").localeCompare(a.time ?? "");
}

interface TransactionTotals {
  income: number;
  expense: number;
}

interface MonthBucket {
  totals: TransactionTotals;
  rows: Txn[];
  sorted: boolean;
  spending?: ReturnType<typeof categorySpending>;
}

interface TransactionFilter {
  type: TxnType | "all";
  cat: string;
  pay: string;
  query: string;
}

const EMPTY_ROWS: readonly Txn[] = [];
const EMPTY_TOTALS: TransactionTotals = { income: 0, expense: 0 };

export function createTransactionIndex(all: readonly Txn[]) {
  const months = new Map<string, MonthBucket>();
  const categories = new Set<string>();
  const payments = new Set<string>();
  const searchTextByTxn = new WeakMap<Txn, string>();

  for (const txn of all) {
    const key = txn.date.slice(0, 7);
    let bucket = months.get(key);
    if (!bucket) {
      bucket = { rows: [], sorted: false, totals: { income: 0, expense: 0 } };
      months.set(key, bucket);
    }
    bucket.rows.push(txn);
    if (txn.type === "in") bucket.totals.income += Math.abs(txn.amount);
    else bucket.totals.expense += Math.abs(txn.amount);
    if (txn.cat) categories.add(txn.cat);
    if (txn.pay) payments.add(txn.pay);
  }

  const monthRows = (month: string): readonly Txn[] => {
    const bucket = months.get(month);
    if (!bucket) return EMPTY_ROWS;
    if (!bucket.sorted) {
      bucket.rows.sort(compareTxns);
      bucket.sorted = true;
    }
    return bucket.rows;
  };

  const searchText = (txn: Txn): string => {
    const cached = searchTextByTxn.get(txn);
    if (cached !== undefined) return cached;
    const text = [txn.label, txn.note, txn.memo, txn.cat, txn.pay, txn.counterparty]
      .filter(Boolean).join(" ").toLowerCase();
    searchTextByTxn.set(txn, text);
    return text;
  };

  return {
    categories: Array.from(categories).sort((a, b) => a.localeCompare(b, "ko")),
    payments: Array.from(payments).sort((a, b) => a.localeCompare(b, "ko")),
    monthRows,
    totals: (month: string): TransactionTotals => months.get(month)?.totals ?? EMPTY_TOTALS,
    filter(month: string, { type, cat, pay, query }: TransactionFilter): readonly Txn[] {
      const rows = monthRows(month);
      if (type === "all" && cat === "all" && pay === "all" && !query) return rows;
      return rows.filter((txn) => (
        (type === "all" || txn.type === type) &&
        (cat === "all" || txn.cat === cat) &&
        (pay === "all" || txn.pay === pay) &&
        (!query || searchText(txn).includes(query))
      ));
    },
    trend(month: string) {
      return Array.from({ length: 12 }, (_, i) => {
        const key = shiftMonth(month, i - 11);
        const { income, expense } = months.get(key)?.totals ?? EMPTY_TOTALS;
        return { key, m: Number(key.slice(5)), income, expense };
      });
    },
    spending(month: string) {
      const bucket = months.get(month);
      if (!bucket) return categorySpending(EMPTY_ROWS);
      bucket.spending ??= categorySpending(monthRows(month));
      return bucket.spending;
    },
  };
}

export type TransactionIndex = ReturnType<typeof createTransactionIndex>;

export function categorySpending(monthTxns: readonly Txn[]) {
  const byCat = new Map<string, number>();
  let total = 0;
  for (const t of monthTxns) {
    if (t.type === "in") continue;
    const c = t.cat || "기타";
    const amt = Math.abs(t.amount);
    byCat.set(c, (byCat.get(c) ?? 0) + amt);
    total += amt;
  }
  const rows = [...byCat.entries()]
    .map(([name, amount]) => ({
      name,
      amount,
      pct: total > 0 ? (amount / total) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
  return { rows, total };
}
