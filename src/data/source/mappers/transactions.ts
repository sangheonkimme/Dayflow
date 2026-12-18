// ============================================================
// transactions mapper — Txn ↔ public.transactions
// ============================================================

import { toLocalHm, toLocalYmd } from "@/lib/date";
import type { Txn, TxnType } from "@/types";
import type { TablesInsert, Tables } from "@/data/source/db.types";

type Row = Tables<"transactions">;
type Insert = TablesInsert<"transactions">;

/** Joined row shape used when selecting with categories/accounts. */
export interface TxnJoinedRow extends Row {
  categories?: { name: string; color: string | null } | null;
  accounts?: { name: string } | null;
}

type TxnDomainRow = Partial<TxnJoinedRow> & Pick<
  Row, "id" | "occurred_at" | "kind" | "amount" | "description" | "memo"
>;

export function normalizeCounterparty(value?: string | null): string | undefined {
  return value?.trim() || undefined;
}

/** DB row → 도메인. amount는 항상 양수로 저장되며, kind에서 type을 derive. */
export function toDomain(row: TxnDomainRow): Txn {
  // occurred_at은 timestamptz다. 저장할 때 사용한 로컬 날짜·시각으로 복원한다.
  const occurred = new Date(row.occurred_at);
  const date = toLocalYmd(occurred);
  const time = toLocalHm(occurred);
  const type: TxnType = row.kind === "income" ? "in" : "out";
  const counterparty = normalizeCounterparty(row.counterparty);
  return {
    id: row.id,
    date,
    time,
    label: row.description ?? "",
    ...(counterparty ? { counterparty } : {}),
    note: row.memo ?? undefined,
    amount: type === "in" ? row.amount : -Math.abs(row.amount),
    type,
    cat: row.categories?.name ?? undefined,
    pay: row.accounts?.name ?? undefined,
    memo: row.memo ?? undefined,
  };
}

/**
 * 도메인 → DB Insert. category_id/account_id는 caller가 미리 resolve해서 넘김.
 * occurred_at은 date(+time) → ISO timestamp 변환.
 */
export interface TxnToRowContext {
  userId: string;
  categoryId?: string | null;
  accountId?: string | null;
  canClearCounterparty?: boolean;
}

export function toRow(input: Partial<Txn>, ctx: TxnToRowContext) {
  const date = input.date ?? toLocalYmd(new Date());
  const time = input.time ?? "00:00";
  const occurred_at = new Date(`${date}T${time}:00`).toISOString();
  const kind = input.type === "in" ? "income" : "expense";
  const amount = Math.abs(input.amount ?? 0);
  const counterparty = normalizeCounterparty(input.counterparty);
  const clearCounterparty = ctx.canClearCounterparty && input.counterparty !== undefined;
  return {
    id: typeof input.id === "string" ? input.id : undefined,
    user_id: ctx.userId,
    // 계좌를 수정하지 않는 거래 폼은 기존 계좌 연결을 유지한다.
    account_id: ctx.accountId,
    category_id: ctx.categoryId ?? null,
    kind,
    amount,
    description: input.label ?? null,
    ...(counterparty || clearCounterparty ? { counterparty: counterparty ?? null } : {}),
    // 상세 패널에서 memo만 수정할 수 있어 이전 note보다 우선한다.
    memo: input.memo ?? input.note ?? null,
    occurred_at,
  } satisfies Insert;
}
