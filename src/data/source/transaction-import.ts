import { TRANSACTION_IMPORT_LIMIT } from "@/data/source/types";
import type { Store } from "@/data/store";
import type { RecordId, Txn } from "@/types";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function transactionImportIds(items: readonly Txn[]): string[] {
  if (items.length > TRANSACTION_IMPORT_LIMIT) {
    throw new Error(`거래는 한 번에 ${TRANSACTION_IMPORT_LIMIT}건까지 가져올 수 있어요.`);
  }
  const ids = items.map(({ id }) => {
    if (typeof id !== "string" || !uuid.test(id)) {
      throw new Error("가져온 거래의 ID가 올바르지 않아요.");
    }
    return id.toLowerCase();
  });
  if (new Set(ids).size !== ids.length) {
    throw new Error("가져올 거래에 중복된 ID가 있어요.");
  }
  return ids;
}

export function compareTransactions(a: Txn, b: Txn): number {
  return b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? "");
}

export function appendImportedTransactions(store: Store<Txn>, items: readonly Txn[]): void {
  const current = store.getSnapshot();
  const existing = new Set(current.map(({ id }) => id));
  const added = items.filter(({ id }) => !existing.has(id));
  if (added.length > 0) store.setAll([...current, ...added].sort(compareTransactions));
}

export function removeImportedTransactions(store: Store<Txn>, ids: readonly string[]): void {
  const removed = new Set<RecordId>(ids);
  const current = store.getSnapshot();
  const remaining = current.filter((item) => !removed.has(item.id));
  if (remaining.length !== current.length) store.setAll(remaining);
}
