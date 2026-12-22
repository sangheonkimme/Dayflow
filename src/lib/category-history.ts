import type { Txn, TxnType } from "@/types";

const key = (type: TxnType, label: string) =>
  type + ":" + label.trim().replace(/\s+/g, " ").toLowerCase();

// 사용자별 거래 목록에서만 추론한다. 분류가 섞인 상호는 자동 지정하지 않는다.
export function categoryHistory(rows: readonly Txn[]) {
  const learned = new Map<string, string | null>();
  for (const row of rows) {
    if (!row.cat || !row.label.trim()) continue;
    const id = key(row.type, row.label);
    const previous = learned.get(id);
    learned.set(id, previous === undefined || previous === row.cat ? row.cat : null);
  }
  return (type: TxnType, label: string) => learned.get(key(type, label)) || undefined;
}
