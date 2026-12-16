// ============================================================
// subscriptions mapper — Subscription ↔ public.subscriptions
// ============================================================

import { billingAnchor } from "@/lib/subscription-billing";
import type { Subscription, SubCycle, SubStatus } from "@/types";
import type { TablesInsert, Tables } from "@/data/source/db.types";

type Row = Tables<"subscriptions">;
type Insert = TablesInsert<"subscriptions">;

export interface SubJoinedRow extends Row {
  categories?: { name: string; color: string | null } | null;
}

const cycleToDomain: Record<string, SubCycle> = {
  monthly: "월",
  yearly: "년",
  weekly: "월", // 주 단위는 도메인에 없음 — 가장 가까운 '월'로 매핑
};
const cycleToRow: Record<SubCycle, "monthly" | "yearly"> = {
  월: "monthly",
  년: "yearly",
};

export function toDomain(row: SubJoinedRow): Subscription {
  const status: SubStatus = row.active ? "active" : "paused";
  const cycle = cycleToDomain[row.cycle] ?? "월";
  const billing = parseYmd(row.next_billing_at);
  const day = billing?.day;
  return {
    id: row.id,
    name: row.name,
    cat: row.categories?.name ?? "기타",
    price: row.amount,
    cycle,
    day,
    // 연 결제만 결제 월이 의미가 있다 — "MM.DD". 월 결제는 day 만 쓴다.
    next:
      cycle === "년" && billing && day
        ? `${pad2(billing.month)}.${pad2(day)}`
        : undefined,
    status,
    color: row.categories?.color ?? undefined, // selector에서 한 번 더 derive
    started: row.created_at.slice(0, 7).replace("-", "."),
  };
}

export interface SubToRowContext {
  userId: string;
  categoryId?: string | null;
}

export function toRow(
  input: Partial<Subscription>,
  ctx: SubToRowContext,
): Insert {
  const cycle = input.cycle ?? "월";
  return {
    id: typeof input.id === "string" ? input.id : undefined,
    user_id: ctx.userId,
    name: input.name ?? "",
    amount: input.price ?? 0,
    cycle: cycleToRow[cycle],
    next_billing_at: billingAnchor({ ...input, cycle }),
    category_id: ctx.categoryId ?? null,
    active: (input.status ?? "active") === "active",
  };
}

// ─────────────────────────────────────────────
// 기존 날짜와 기준 날짜에서 월·일만 읽는다.
// ─────────────────────────────────────────────
const pad2 = (n: number) => String(n).padStart(2, "0");
function parseYmd(value: string | null): { month: number; day: number } | null {
  if (!value) return null;
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (!(month >= 1 && month <= 12) || !(day >= 1 && day <= 31)) return null;
  return { month, day };
}
