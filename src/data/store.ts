// ============================================================
// Generic reactive store (useSyncExternalStore-compatible)
// ============================================================
//
// 각 도메인(transactions, events, memos, ...)이 공유하는 store 팩토리.
// CRUD 연산마다 새 배열을 반환해 referential equality가 깨지도록 하고,
// React 18의 useSyncExternalStore가 그대로 구독할 수 있게 subscribe/getSnapshot을 노출한다.
//
// Supabase 도입 시: Repository 어댑터가 초기 fetch 결과를 setAll로 채우고,
// realtime 이벤트를 upsert / remove로 흘리기만 하면 hook 레이어는 변경 불필요.

import type { RecordId } from "@/types";

export type Status = "idle" | "loading" | "success" | "error";

export interface Identifiable {
  id: RecordId;
}

export interface StoreSnapshot<T extends Identifiable> {
  readonly data: readonly T[];
  readonly status: Status;
  readonly error: Error | null;
}

export interface Store<T extends Identifiable> {
  /** 항목이 변경될 때 새 참조. */
  getSnapshot: () => readonly T[];
  getViewSnapshot: () => StoreSnapshot<T>;
  getStatus: () => Status;
  getError: () => Error | null;
  subscribe: (listener: () => void) => () => void;

  // ── Repository 구현체 전용 명령형 API ──
  setAll: (items: T[]) => void;
  setStatus: (status: Status, error?: Error | null) => void;
  upsert: (item: T) => void;
  remove: (id: T["id"]) => void;
  reset: () => void;
}

export function createStore<T extends Identifiable>(
  initial: T[] = [],
  // 초기 조회의 정렬을 유지하면서 변경된 행만 이동한다.
  order?: "prepend" | ((a: T, b: T) => number),
): Store<T> {
  let snapshot: StoreSnapshot<T> = {
    data: Object.freeze([...initial]),
    status: initial.length > 0 ? "success" : "idle",
    error: null,
  };
  const listeners = new Set<() => void>();

  const publish = (data: readonly T[], status: Status, error: Error | null) => {
    if (data === snapshot.data && status === snapshot.status && error === snapshot.error) return;
    snapshot = { data, status, error };
    listeners.forEach((listener) => listener());
  };

  return {
    getSnapshot: () => snapshot.data,
    getViewSnapshot: () => snapshot,
    getStatus: () => snapshot.status,
    getError: () => snapshot.error,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setAll: (next) => {
      publish(Object.freeze([...next]), "success", null);
    },
    setStatus: (next, err = null) => {
      publish(snapshot.data, next, err);
    },
    upsert: (item) => {
      const { data: items, status, error } = snapshot;
      const idx = items.findIndex((x) => x.id === item.id);
      const next = [...items];
      if (typeof order === "function" && (idx < 0 || order(items[idx], item) !== 0)) {
        if (idx >= 0) next.splice(idx, 1);
        let lo = 0;
        let hi = next.length;
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (order(next[mid], item) <= 0) lo = mid + 1;
          else hi = mid;
        }
        next.splice(lo, 0, item);
      } else if (idx >= 0) next[idx] = item;
      else if (order === "prepend") next.unshift(item);
      else next.push(item);
      publish(Object.freeze(next), status, error);
    },
    remove: (id) => {
      const { data: items, status, error } = snapshot;
      const index = items.findIndex((item) => item.id === id);
      if (index < 0) return;
      const next = [...items];
      next.splice(index, 1);
      publish(Object.freeze(next), status, error);
    },
    reset: () => {
      publish(Object.freeze([...initial]), initial.length > 0 ? "success" : "idle", null);
    },
  };
}
