// ============================================================
// Subscriptions — seeds + selectors + hook
// ============================================================

import { useMemo } from "react";
import type { Subscription, SubStatus } from "@/types";
import { SUBS_CATEGORIES } from "@/lib/categories";
import { getDataSource } from "@/data/source";
import {
  useRepositoryQuery,
  type RepositoryQueryView,
} from "@/data/useRepositoryQuery";
import { seedDay, toMonthDot } from "@/data/seed-clock";

// 데모(mock) 전용 — 다음 결제일이 오늘부터 30일 안에 고르게 퍼지도록 오늘 기준으로 계산한다.
/** 월 결제: 오늘 기준 n일 뒤의 일(日) */
const billDay = (offset: number) => seedDay(offset).getDate();
/** 연 결제: 결제 월·일을 `next`("MM.DD")에 담는다 */
const billNext = (offset: number) => toMonthDot(seedDay(offset));

export const SUBSCRIPTION_SEEDS: Subscription[] = [
  {
    id: 1,
    name: "Netflix",
    cat: "엔터테인먼트",
    price: 17000,
    cycle: "월",
    day: billDay(2),
    color: "#e25c4d",
    initial: "N",
    status: "active",
    started: "2023.05",
  },
  {
    id: 2,
    name: "Spotify",
    cat: "음악",
    price: 13900,
    cycle: "월",
    day: billDay(7),
    color: "#4a8d5a",
    initial: "S",
    status: "active",
    started: "2022.11",
  },
  {
    id: 3,
    name: "Adobe CC",
    cat: "업무 도구",
    price: 24000,
    cycle: "월",
    day: billDay(12),
    color: "#ee5a3d",
    initial: "Ai",
    status: "active",
    started: "2024.01",
  },
  {
    id: 4,
    name: "Figma Pro",
    cat: "업무 도구",
    price: 18500,
    cycle: "월",
    day: billDay(17),
    color: "#a259ff",
    initial: "F",
    status: "active",
    started: "2023.09",
  },
  {
    id: 5,
    name: "iCloud+ 200GB",
    cat: "클라우드",
    price: 3300,
    cycle: "월",
    day: billDay(0),
    color: "#3a8dde",
    initial: "iC",
    status: "active",
    started: "2021.04",
  },
  {
    id: 6,
    name: "쿠팡 와우",
    cat: "쇼핑",
    price: 7890,
    cycle: "월",
    day: billDay(4),
    color: "#e8c84a",
    initial: "쿠",
    status: "active",
    started: "2022.06",
  },
  {
    id: 7,
    name: "왓챠",
    cat: "엔터테인먼트",
    price: 12900,
    cycle: "월",
    day: billDay(22),
    color: "#e89aac",
    initial: "W",
    status: "paused",
    started: "2024.06",
  },
  {
    id: 8,
    name: "ChatGPT Plus",
    cat: "업무 도구",
    price: 28000,
    cycle: "월",
    day: billDay(25),
    color: "#1a1a1a",
    initial: "G",
    status: "active",
    started: "2024.03",
  },
  {
    id: 9,
    name: "노션 패밀리",
    cat: "업무 도구",
    price: 12000,
    cycle: "월",
    day: billDay(10),
    color: "#000000",
    initial: "N",
    status: "active",
    started: "2023.02",
  },
  {
    id: 10,
    name: "교보문고 sam",
    cat: "독서",
    price: 9900,
    cycle: "월",
    day: billDay(14),
    color: "#2c5e8b",
    initial: "사",
    status: "active",
    started: "2024.07",
  },
  {
    id: 11,
    name: "헬스장",
    cat: "건강",
    price: 89000,
    cycle: "월",
    day: billDay(20),
    color: "#a8d09b",
    initial: "헬",
    status: "active",
    started: "2025.04",
  },
  {
    id: 12,
    name: "도메인 갱신",
    cat: "기타",
    price: 22000,
    cycle: "년",
    day: billDay(27),
    next: billNext(27),
    color: "#c9bd9f",
    initial: "D",
    status: "active",
    started: "2020.04",
  },
];

// ─────────────────────────────────────────────
// Derived display selectors
// ─────────────────────────────────────────────
const SUBS_COLOR_BY_CAT: Record<string, string> = Object.fromEntries(
  SUBS_CATEGORIES.map((c) => [c.id, c.color]),
);

export function subscriptionColor(
  sub: Pick<Subscription, "color" | "cat">,
): string {
  if (sub.color) return sub.color;
  if (sub.cat && SUBS_COLOR_BY_CAT[sub.cat]) return SUBS_COLOR_BY_CAT[sub.cat];
  return "var(--ink-soft)";
}

/** 폼·필터에서 고르는 구독 카테고리("전체" 제외). */
export const SUB_CATEGORY_OPTIONS = SUBS_CATEGORIES.filter(
  (c) => c.id !== "all",
);

export function subscriptionInitial(
  sub: Pick<Subscription, "initial" | "name">,
): string {
  if (sub.initial) return sub.initial;
  return (sub.name?.[0] ?? "?").toUpperCase();
}

export function formatNextBilling(
  sub: Pick<Subscription, "next" | "day">,
  ref: Date = new Date(),
): string {
  if (sub.next) return sub.next;
  if (typeof sub.day === "number") {
    const month = ref.getMonth() + 1;
    return `${String(month).padStart(2, "0")}.${String(sub.day).padStart(2, "0")}`;
  }
  return "—";
}

/** 연 결제의 결제 월(1~12). `next`("MM.DD")에서 읽는다. 모르면 undefined. */
export function billingMonth(
  sub: Pick<Subscription, "cycle" | "next">,
): number | undefined {
  if (sub.cycle !== "년" || !sub.next) return undefined;
  const mm = Number(sub.next.split(".")[0]);
  return mm >= 1 && mm <= 12 ? mm : undefined;
}

/** 결제 규칙 표기 — "매월 7일" / "매년 3월 15일". */
export function formatBillingRule(
  sub: Pick<Subscription, "cycle" | "day" | "next">,
): string {
  if (sub.cycle === "년") {
    const month = billingMonth(sub);
    if (month && sub.day) return `매년 ${month}월 ${sub.day}일`;
    if (month) return `매년 ${month}월`;
    return "매년";
  }
  return sub.day ? `매월 ${sub.day}일` : "매월";
}

export function formatStarted(sub: Pick<Subscription, "started">): string {
  return sub.started ?? "—";
}

// ─────────────────────────────────────────────
// Pure aggregation selectors
// ─────────────────────────────────────────────
export function monthlyTotal(subs: readonly Subscription[]): number {
  let total = 0;
  for (const s of subs) {
    if (s.status !== "active") continue;
    if (s.cycle === "월") total += s.price;
  }
  return total;
}

// ─────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────
export interface SubscriptionsView extends RepositoryQueryView<Subscription> {
  all: readonly Subscription[];
}

export function useSubscriptions(status?: SubStatus): SubscriptionsView {
  const view = useRepositoryQuery(getDataSource().subscriptions, {
    queryKey: ["subscriptions"],
  });
  const { data: all } = view;
  const data = useMemo(() => {
    if (!status) return all;
    return all.filter((s) => s.status === status);
  }, [all, status]);
  return useMemo(
    () => ({ ...view, data, all }),
    [view, data, all],
  );
}
