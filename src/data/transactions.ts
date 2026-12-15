// ============================================================
// Transactions — seeds + selectors + hook
// ============================================================

import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Txn, TxnType } from "@/types";
import { MONTHS } from "@/lib/date";
import { TRANSACTION_CATEGORIES } from "@/lib/categories";
import { getDataSource } from "@/data/source";
import {
  useRepositoryQuery,
  type RepositoryQueryView,
} from "@/data/useRepositoryQuery";
import {
  SEED_PAYDAY,
  SEED_TODAY,
  seedYmd,
  seededRandom,
} from "@/data/seed-clock";

// ─────────────────────────────────────────────
// Seeds — 오늘 기준 최근 12개월 합성 데이터 (이번 달은 오늘까지)
// 데모(mock) 모드 전용. 금액 변동은 월별 고정 시드 난수라 결정적이다.
// ─────────────────────────────────────────────
let _id = 0;
const nextId = () => `seed-${++_id}`;

const out = (
  date: string,
  time: string,
  label: string,
  amount: number,
  cat: string,
  pay = "신한카드",
  note = "",
): Txn => ({
  id: nextId(),
  date,
  time,
  label,
  note,
  amount: -Math.abs(amount),
  type: "out",
  cat,
  pay,
});

const inn = (
  date: string,
  time: string,
  label: string,
  amount: number,
  cat: string,
  pay = "신한 입금",
  note = "",
  payday = false,
): Txn => ({
  id: nextId(),
  date,
  time,
  label,
  note,
  amount: Math.abs(amount),
  type: "in",
  cat,
  pay,
  ...(payday ? { payday: true } : {}),
});

const ymd = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

const seeds: Txn[] = [];

const todayDate = SEED_TODAY.getDate();

for (let back = 11; back >= 0; back--) {
  const first = new Date(
    SEED_TODAY.getFullYear(),
    SEED_TODAY.getMonth() - back,
    1,
  );
  const y = first.getFullYear();
  const m = first.getMonth() + 1;
  const isThisMonth = back === 0;
  const rand = seededRandom(y * 100 + m);
  /** 변동 지출: 기준 금액 ±15%, 100원 단위 */
  const vary = (base: number) =>
    Math.round((base * (0.85 + rand() * 0.3)) / 100) * 100;
  // 이번 달은 오늘까지만 기록한다.
  const push = (day: number, make: (date: string) => Txn) => {
    const d = Math.min(day, 28);
    if (isThisMonth && d > todayDate) return;
    seeds.push(make(ymd(y, m, d)));
  };

  // 매월 고정
  push(SEED_PAYDAY, (date) =>
    inn(
      date,
      "09:00",
      "월급 입금",
      3650000,
      "급여",
      "신한 입금",
      "(주)디자인하우스",
      true,
    ),
  );
  push(1, (date) =>
    out(date, "10:00", "월세", 850000, "주거", "자동이체", `${m}월분`),
  );
  push(1, (date) =>
    out(date, "08:00", "헬스장", 89000, "건강", "자동이체", "월 정기"),
  );
  push(5, (date) =>
    out(date, "09:00", "넷플릭스", 17000, "구독", "신한카드", "프리미엄"),
  );
  push(7, (date) =>
    out(date, "10:00", "ChatGPT Plus", 28000, "구독", "현대카드", ""),
  );
  push(12, (date) =>
    out(date, "10:00", "스포티파이", 11000, "구독", "신한카드", ""),
  );

  // 식비/외식
  push(3, (date) =>
    out(date, "12:30", "GS25", vary(4800), "식비", "현대카드", "간식"),
  );
  push(4, (date) =>
    out(date, "13:00", "김밥천국", 8500, "식비", "현금", "점심"),
  );
  push(8, (date) =>
    out(date, "14:32", "스타벅스", vary(6300), "식비", "신한카드", "카페"),
  );
  push(10, (date) =>
    out(
      date,
      "20:00",
      "한식주점 도담",
      vary(42000),
      "외식",
      "신한카드",
      "팀 회식",
    ),
  );
  push(11, (date) =>
    out(date, "12:10", "이마트", vary(78400), "식비", "현대카드", "주말 장보기"),
  );
  push(15, (date) =>
    out(date, "13:20", "버거킹", vary(12500), "식비", "현대카드", ""),
  );
  push(18, (date) =>
    out(date, "19:30", "피자스쿨", vary(18900), "외식", "신한카드", ""),
  );
  push(20, (date) =>
    out(date, "08:30", "스타벅스", 4900, "식비", "신한카드", "아메리카노"),
  );
  push(22, (date) =>
    out(date, "12:00", "쿠우쿠우", vary(16800), "외식", "현대카드", "점심"),
  );

  // 교통
  push(2, (date) =>
    out(date, "08:00", "지하철", 50000, "교통", "신한카드", "교통카드 충전"),
  );
  push(14, (date) =>
    out(date, "23:14", "택시", vary(18400), "교통", "신한카드", "심야할증"),
  );

  // 쇼핑
  push(6, (date) =>
    out(date, "18:22", "올리브영", vary(56700), "쇼핑", "신한카드", "스킨케어"),
  );
  push(13, (date) =>
    out(date, "12:00", "무신사", vary(64000), "쇼핑", "현대카드", "셔츠"),
  );
  push(16, (date) =>
    out(date, "21:08", "쿠팡", vary(34500), "쇼핑", "신한카드", "생필품"),
  );

  // 여가/도서
  push(19, (date) =>
    out(date, "20:00", "CGV", 28000, "여가", "현대카드", "영화"),
  );
  push(24, (date) =>
    out(date, "19:18", "교보문고", vary(32400), "도서", "신한카드", "책 2권"),
  );

  if (m % 3 === 0) {
    push(15, (date) =>
      inn(
        date,
        "15:32",
        "프리랜서 수익",
        450000,
        "부수입",
        "토스 입금",
        "디자인 프로젝트",
      ),
    );
  }
}

// 최근 1주일 — 디테일하게 (오늘 기준 며칠 전)
seeds.push(
  out(seedYmd(0), "08:30", "스타벅스 강남R점", 5900, "식비", "신한카드", "아침"),
);
seeds.push(
  out(seedYmd(0), "12:40", "샐러디", 11500, "식비", "현대카드", "점심"),
);
seeds.push(
  out(seedYmd(-1), "14:32", "스타벅스", 12300, "식비", "신한카드", "팀원과 1:1"),
);
seeds.push(
  out(seedYmd(-1), "21:20", "배달의민족", 23800, "외식", "현대카드", "저녁"),
);
seeds.push(
  out(seedYmd(-2), "11:00", "이마트", 62400, "식비", "현대카드", "주말 장보기"),
);
seeds.push(
  out(seedYmd(-3), "18:00", "올리브영", 38900, "쇼핑", "신한카드", ""),
);
seeds.push(out(seedYmd(-4), "13:50", "김밥천국", 8500, "식비", "현금", ""));
seeds.push(
  inn(
    seedYmd(-5),
    "14:00",
    "환불 — 무신사",
    32000,
    "환불",
    "신한 입금",
    "사이즈 교환",
  ),
);

export const TRANSACTION_SEEDS: Txn[] = seeds;

// ─────────────────────────────────────────────
// Derived display selectors
// ─────────────────────────────────────────────
const ICON_BY_CAT: Record<string, string> = {
  식비: "wallet",
  외식: "wallet",
  주거: "home",
  교통: "zap",
  쇼핑: "wallet",
  여가: "sparkle",
  구독: "repeat",
  건강: "repeat",
  도서: "wallet",
  급여: "cash",
  부수입: "sparkle",
  환불: "repeat",
  기타: "cash",
};

const ICON_BY_LABEL: Array<{ test: RegExp; icon: string }> = [
  { test: /스타벅스|커피|카페/i, icon: "coffee" },
  { test: /택시|지하철|버스/i, icon: "zap" },
  { test: /월세|관리비|전기|가스|수도/i, icon: "home" },
  { test: /월급|급여|입금/i, icon: "cash" },
  { test: /넷플릭스|스포티파이|노션|chatgpt|구독/i, icon: "repeat" },
  { test: /CGV|영화|콘서트/i, icon: "sparkle" },
];

export function inferIcon(txn: Pick<Txn, "icon" | "cat" | "label">): string {
  if (txn.icon) return txn.icon;
  for (const r of ICON_BY_LABEL)
    if (txn.label && r.test.test(txn.label)) return r.icon;
  if (txn.cat && ICON_BY_CAT[txn.cat]) return ICON_BY_CAT[txn.cat];
  return "wallet";
}

export function inferPayday(
  txn: Pick<Txn, "payday" | "type" | "label" | "cat">,
): boolean {
  if (typeof txn.payday === "boolean") return txn.payday;
  if (txn.type !== "in") return false;
  // 입력 폼의 수입 분류는 "월급", 예전 데이터·DB 기본 분류는 "급여".
  return (
    /월급|급여/.test(txn.label ?? "") || txn.cat === "월급" || txn.cat === "급여"
  );
}

void TRANSACTION_CATEGORIES; // 향후 카테고리 색상 derive 용도 reserve

// ─────────────────────────────────────────────
// Pure aggregation selectors
// ─────────────────────────────────────────────
const MAN = 10_000;

export interface MonthlyTotals {
  in: number[];
  out: number[];
  months: string[];
}

export function monthlyTotals(txns: readonly Txn[]): MonthlyTotals {
  const now = new Date();
  const buckets: { in: number; out: number; key: string; label: string }[] = [];
  for (let i = 10; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    buckets.push({
      in: 0,
      out: 0,
      key,
      label: MONTHS[d.getMonth()] ?? String(d.getMonth() + 1),
    });
  }
  for (const t of txns) {
    const key = t.date.slice(0, 7);
    const b = buckets.find((x) => x.key === key);
    if (!b) continue;
    if (t.type === "in") b.in += t.amount;
    else b.out += Math.abs(t.amount);
  }
  return {
    in: buckets.map((b) => Math.round(b.in / MAN)),
    out: buckets.map((b) => Math.round(b.out / MAN)),
    months: buckets.map((b) => b.label),
  };
}

export interface MonthSummary {
  income: number;
  expense: number;
  net: number;
  key: string;
}

export function currentMonthSummary(txns: readonly Txn[]): MonthSummary {
  const now = new Date();
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  let income = 0;
  let expense = 0;
  for (const t of txns) {
    if (!t.date.startsWith(key)) continue;
    if (t.type === "in") income += t.amount;
    else expense += Math.abs(t.amount);
  }
  return { income, expense, net: income - expense, key };
}

export interface CategoryShare {
  cat: string;
  amount: number;
  pct: number;
}

export function categoryShare(
  txns: readonly Txn[],
  kind: "income" | "expense" = "expense",
): CategoryShare[] {
  const wantType = kind === "income" ? "in" : "out";
  const now = new Date();
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const byCat: Record<string, number> = {};
  let total = 0;
  for (const t of txns) {
    if (t.type !== wantType) continue;
    if (!t.date.startsWith(key)) continue;
    const c = t.cat || "기타";
    const amt = Math.abs(t.amount);
    byCat[c] = (byCat[c] ?? 0) + amt;
    total += amt;
  }
  return Object.entries(byCat)
    .map(([cat, amount]) => ({
      cat,
      amount,
      pct: total > 0 ? Math.round((amount / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function recent(txns: readonly Txn[], limit = 4): Txn[] {
  return [...txns]
    .sort((a, b) => {
      const d = b.date.localeCompare(a.date);
      if (d !== 0) return d;
      return (b.time ?? "").localeCompare(a.time ?? "");
    })
    .slice(0, limit);
}

export function groupByDay(txns: readonly Txn[]): Map<string, Txn[]> {
  const map = new Map<string, Txn[]>();
  for (const t of txns) {
    const arr = map.get(t.date);
    if (arr) arr.push(t);
    else map.set(t.date, [t]);
  }
  return new Map([...map.entries()].sort((a, b) => b[0].localeCompare(a[0])));
}

// ─────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────
const QUERY_KEY = ["transactions"] as const;

export interface TransactionsFilter {
  /** "YYYY-MM" prefix */
  month?: string;
  type?: TxnType;
  cat?: string;
}

export interface TransactionsView extends Omit<
  RepositoryQueryView<Txn>,
  "data"
> {
  data: readonly Txn[];
  all: readonly Txn[];
}

export function useTransactions(filter?: TransactionsFilter): TransactionsView {
  const qc = useQueryClient();
  const repo = getDataSource().transactions;
  const view = useRepositoryQuery(repo, {
    queryKey: QUERY_KEY,
    upsertOptions: {
      onMutate: async (input) => {
        if (!input.id) return undefined;
        await qc.cancelQueries({ queryKey: QUERY_KEY });
        const prev = repo.store.getSnapshot();
        const existing = prev.find((t) => t.id === input.id);
        if (existing) repo.store.upsert({ ...existing, ...input } as Txn);
        return { prev };
      },
      onError: (_err, _vars, ctx) => {
        const prev = (ctx as { prev?: readonly Txn[] } | undefined)?.prev;
        if (prev) repo.store.setAll(Array.from(prev));
      },
    },
    removeOptions: {
      onMutate: async (id) => {
        await qc.cancelQueries({ queryKey: QUERY_KEY });
        const prev = repo.store.getSnapshot();
        repo.store.remove(id);
        return { prev };
      },
      onError: (_err, _id, ctx) => {
        const prev = (ctx as { prev?: readonly Txn[] } | undefined)?.prev;
        if (prev) repo.store.setAll(Array.from(prev));
      },
    },
  });
  const { data: all } = view;

  const hasFilter = !!filter;
  const fMonth = filter?.month;
  const fType = filter?.type;
  const fCat = filter?.cat;
  const data = useMemo(() => {
    if (!hasFilter) return all;
    return all.filter((t) => {
      if (fMonth && !t.date.startsWith(fMonth)) return false;
      if (fType && t.type !== fType) return false;
      if (fCat && t.cat !== fCat) return false;
      return true;
    });
  }, [all, hasFilter, fMonth, fType, fCat]);

  return useMemo(() => ({ ...view, data, all }), [view, data, all]);
}

