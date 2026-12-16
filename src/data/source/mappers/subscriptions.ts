// ============================================================
// subscriptions mapper — Subscription ↔ public.subscriptions
// ============================================================

import { nextBillingDate, billingRule } from "@/lib/subscription-billing";
import { toLocalYmd } from "@/lib/date";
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
  const day = cycle === "년" ? row.billing_day ?? billing?.day : billing?.day;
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
  today = new Date(),
): Insert {
  const rule = billingRule({ ...input, cycle: input.cycle ?? "월" });
  return {
    id: typeof input.id === "string" ? input.id : undefined,
    user_id: ctx.userId,
    name: input.name ?? "",
    amount: input.price ?? 0,
    cycle: cycleToRow[input.cycle ?? "월"],
    billing_day: input.cycle === "년" ? rule.day ?? null : null,
    next_billing_at: toNextBillingAt(input, today),
    category_id: ctx.categoryId ?? null,
    active: (input.status ?? "active") === "active",
  };
}

// ─────────────────────────────────────────────
// next_billing_at 계산
// ─────────────────────────────────────────────
const pad2 = (n: number) => String(n).padStart(2, "0");
function parseYmd(value: string | null): { month: number; day: number } | null {
  if (!value) return null;
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (!(month >= 1 && month <= 12) || !(day >= 1 && day <= 31)) return null;
  return { month, day };
}

/**
 * 오늘 이후(오늘 포함) 첫 결제일을 `YYYY-MM-DD` 로.
 * - 월 결제: 결제일이 없는 달(예: 31일 결제인데 30일까지인 달)은 건너뛴다.
 *   날짜를 말일로 당겨 저장하면 다시 읽을 때 결제일이 바뀌기 때문.
 * - 연 결제: 결제 월은 `next`("MM.DD")에서 읽고, 없으면 이번 달.
 *   2월 29일처럼 그 해에 없는 날은 말일로 당긴다.
 */
export function toNextBillingAt(
  input: Pick<Partial<Subscription>, "cycle" | "day" | "next">,
  today: Date = new Date(),
): string {
  const cycle = input.cycle ?? "월";
  const rule = billingRule({ ...input, cycle });
  const day = Math.min(31, Math.max(1, Math.trunc(rule.day ?? input.day ?? today.getDate())));
  const month = rule.month ?? today.getMonth() + 1;
  const next = nextBillingDate({ cycle, day, next: String(month) }, today);
  if (!next) throw new Error("결제일을 확인해 주세요.");
  return toLocalYmd(next);
}
