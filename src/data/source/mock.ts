// ============================================================
// MockSource — in-memory implementation of DataSource
// ============================================================
//
// 모든 도메인 repository를 시드 데이터로 채우고, upsert/remove 시
// 새 id 발급 + store 업데이트를 담당한다.
//
// 새 데모 ID는 문자열이며 기존 숫자 시드 ID는 변경하지 않는다.

import { createStore, type Store, type Identifiable } from "@/data/store";
import type { DataSource, Repository } from "@/data/source/types";
import { normalizeCounterparty } from "@/data/source/mappers/transactions";
import {
  appendImportedTransactions,
  removeImportedTransactions,
  transactionImportIds,
} from "@/data/source/transaction-import";
import { TRANSACTION_SEEDS } from "@/data/transactions";
import { EVENT_SEEDS } from "@/data/events";
import { MEMO_SEEDS } from "@/data/memos";
import { STICKY_NOTE_SEEDS } from "@/data/sticky-notes";
import { CHECKLIST_SEEDS } from "@/data/checklist";
import { SUBSCRIPTION_SEEDS } from "@/data/subscriptions";
import { PINNED_INFO_SEEDS } from "@/data/pinned-info";
import { DAILY_LOG_SEEDS } from "@/data/daily-log";

let idCounter = 1_000_000;
const newId = () => String(Date.now()) + "-" + (idCounter++).toString(36);

function makeMockRepo<T extends Identifiable>(
  seeds: T[],
  getId: () => T["id"] = newId,
): Repository<T> {
  const store: Store<T> = createStore<T>([]);
  return {
    store,
    init: async () => {
      // mock은 idempotent — 한 번 채운 뒤로는 세션 내 변경(upsert/remove)을 보존
      if (store.getSnapshot().length === 0 && store.getStatus() === "idle") {
        store.setAll(seeds);
      }
    },
    upsert: async (input) => {
      const item = {
        ...input,
        id: input.id ?? getId(),
      } as T;
      store.upsert(item);
      return item;
    },
    remove: async (id) => {
      store.remove(id);
    },
  };
}

export function createMockSource(opts: { seed?: boolean; assertActive?: () => void } = {}): DataSource {
  const seed = opts.seed ?? true;
  const pick = <T>(s: T[]): T[] => (seed ? s : []);
  const transactions = makeMockRepo(pick(TRANSACTION_SEEDS));
  return {
    transactions: {
      ...transactions,
      upsert: async ({ counterparty, ...input }) => {
        const name = counterparty === undefined && input.id != null
          ? transactions.store.getSnapshot().find((item) => item.id === input.id)?.counterparty
          : normalizeCounterparty(counterparty);
        return transactions.upsert({ ...input, ...(name ? { counterparty: name } : {}) });
      },
      importMany: async (items) => {
        opts.assertActive?.();
        const ids = transactionImportIds(items);
        if (ids.length === 0) return [];
        const existing = new Set(transactions.store.getSnapshot().map(({ id }) => id));
        if (ids.some((id) => existing.has(id))) {
          throw new Error("이미 저장된 거래 ID가 있어요.");
        }
        const saved = items.map(({ counterparty, ...item }, index) => {
          const name = normalizeCounterparty(counterparty);
          return { ...item, id: ids[index], ...(name ? { counterparty: name } : {}) };
        });
        appendImportedTransactions(transactions.store, saved);
        return saved;
      },
      undoImport: async (items) => {
        opts.assertActive?.();
        const ids = transactionImportIds(items);
        if (ids.length > 0) removeImportedTransactions(transactions.store, ids);
      },
    },
    events: makeMockRepo(pick(EVENT_SEEDS)),
    memos: makeMockRepo(pick(MEMO_SEEDS)),
    stickyNotes: makeMockRepo(pick(STICKY_NOTE_SEEDS)),
    checklist: makeMockRepo(pick(CHECKLIST_SEEDS)),
    subscriptions: makeMockRepo(pick(SUBSCRIPTION_SEEDS)),
    pinnedInfo: makeMockRepo(pick(PINNED_INFO_SEEDS)),
    dailyLog: makeMockRepo(pick(DAILY_LOG_SEEDS)),
  };
}
