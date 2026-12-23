import { readAll } from "@/data/source/read-all";
// ============================================================
// SupabaseSource — DataSource 구현 (실 Supabase 연결)
// ============================================================
//
// 모든 repository는 Mock과 동일한 인터페이스를 따른다.
// init: select + 매핑하여 store.setAll
// upsert: FK resolve → mapper.toRow → upsert → mapper.toDomain → store.upsert
// remove: supabase delete → store.remove
//
// RLS가 user_id 기반이라 SupabaseClient가 인증된 세션을 가지고 있다고 가정.

import type { SupabaseClient } from "@supabase/supabase-js";
import { createStore, type Store, type Identifiable } from "@/data/store";
import type { DataSource, Repository, TransactionRepository } from "@/data/source/types";
import {
  appendImportedTransactions,
  compareTransactions,
  removeImportedTransactions,
  transactionImportIds,
} from "@/data/source/transaction-import";
import type { Database, Tables, TablesInsert } from "@/data/source/db.types";
import type {
  Txn,
  CalendarEvent,
  MemoDoc,
  StickyNote,
  ChecklistTask,
  Subscription,
} from "@/types";
import type { PinnedInfo } from "@/data/pinned-info";
import type { DailyLog } from "@/data/daily-log";
import {
  loadCategoryCache,
  resolveCategoryId,
} from "@/data/source/mappers/categories";
import * as TxnMap from "@/data/source/mappers/transactions";
import * as EventMap from "@/data/source/mappers/events";
import * as MemoMap from "@/data/source/mappers/memos";
import * as StickyMap from "@/data/source/mappers/sticky-notes";
import * as ChecklistMap from "@/data/source/mappers/checklist";
import * as SubMap from "@/data/source/mappers/subscriptions";
import * as PinnedMap from "@/data/source/mappers/pinned-info";
import * as DailyMap from "@/data/source/mappers/daily-log";

async function refreshStore<T extends Identifiable>(
  store: Store<T>,
  load: () => Promise<T[]>,
) {
  const before = store.getSnapshot();
  store.setStatus("loading");
  try {
    const rows = await load();
    // 조회 중에 완료된 저장·삭제를 오래된 응답으로 되돌리지 않는다.
    if (store.getSnapshot() === before) store.setAll(rows);
    else if (store.getStatus() === "loading") store.setStatus("success");
  } catch (error) {
    if (store.getStatus() === "loading") {
      store.setStatus("error", error instanceof Error ? error : new Error("기록 조회 실패"));
    }
    throw error;
  }
}

type Client = SupabaseClient<Database>;

// DELETE의 UUID 필터는 URL에 실리므로 길이를 제한한다.
const IMPORT_DELETE_BATCH_SIZE = 100;

type RecordTable = "calendar_events" | "notes" | "sticky_notes" | "checklist_items" | "pinned_info";

function makeRepo<T extends Identifiable, K extends RecordTable>(
  client: Client,
  userId: string,
  assertActive: () => void,
  signal: AbortSignal | undefined,
  store: Store<T>,
  cfg: {
    table: K;
    toDomain: (row: Tables<K>) => T;
    toRow: (input: Partial<T>, userId: string) => TablesInsert<K>;
    orderBy?: { column: keyof Tables<K> & string; ascending?: boolean };
  },
): Repository<T> {
  // SDK의 공통 필터는 다섯 테이블 모두에 있는 id와 user_id만 사용한다.
  const fromTable = () => client.from<RecordTable, Database["public"]["Tables"][RecordTable]>(cfg.table);
  return {
    store,
    init: async () => {
      let q = fromTable()
        .select("*", { count: "exact" })
        .eq("user_id", userId);
      if (cfg.orderBy)
        q = q.order(cfg.orderBy.column, {
          ascending: cfg.orderBy.ascending ?? false,
        });
      await refreshStore(store, async () =>
        (await readAll(q.order("id"), assertActive, signal)).map(cfg.toDomain),
      );
    },
    upsert: async (input) => {
      const row = cfg.toRow(input, userId);
      const { data, error } = await fromTable()
        .upsert<TablesInsert<RecordTable>>(row)
        .select("*")
        .single();
      assertActive();
      if (error) throw error;
      const item = cfg.toDomain(data);
      store.upsert(item);
      return item;
    },
    remove: async (id) => {
      const { error } = await fromTable()
        .delete()
        .eq("user_id", userId)
        .eq("id", String(id));
      assertActive();
      if (error) throw error;
      store.remove(id);
    },
  };
}

export async function createSupabaseSource(
  client: Client,
  userId: string,
  assertActive: () => void,
  signal?: AbortSignal,
): Promise<DataSource> {
  // 거래 목록과 분류를 병렬로 읽는다. 구독과 거래가 같은 분류 캐시를 사용한다.
  let categories: ReturnType<typeof loadCategoryCache> | undefined;
  const getCategories = () => categories ??= loadCategoryCache(client, userId, assertActive, signal);

  function guard<T extends Identifiable>(repo: Repository<T>): Repository<T> {
    return {
      store: repo.store,
      init: async () => {
        assertActive();
        await repo.init();
      },
      upsert: async (item) => {
        assertActive();
        return repo.upsert(item);
      },
      remove: async (id) => {
        assertActive();
        return repo.remove(id);
      },
    };
  }

  const txnStore = createStore<Txn>([], compareTransactions);
  const eventStore = createStore<CalendarEvent>([], (a, b) =>
    a.date.localeCompare(b.date) || (a.startTime ?? "").localeCompare(b.startTime ?? ""),
  );
  const memoStore = createStore<MemoDoc>([], "prepend");
  const stickyStore = createStore<StickyNote>([]);
  const checklistStore = createStore<ChecklistTask>([]);
  const subStore = createStore<Subscription>([]);
  const pinnedStore = createStore<PinnedInfo>([]);
  const dailyStore = createStore<DailyLog>([], (a, b) => b.date.localeCompare(a.date));

  // 구 스키마에서는 빈 상대방 값에 컬럼을 보내지 않는다.
  let hasCounterpartyColumn = false;
  // transactions — async FK resolve가 필요하므로 별도 처리
  const transactions: TransactionRepository = {
    store: txnStore,
    init: async () => {
      assertActive();
      const query = client
        .from("transactions")
        .select("id, occurred_at, kind, amount, description, memo, categories(name, color), accounts(name)", { count: "exact" })
        .eq("user_id", userId)
        .order("occurred_at", { ascending: false })
        .order("id");
      await refreshStore(txnStore, async () => {
        const [rows] = await Promise.all([readAll(query, assertActive, signal), getCategories()]);
        assertActive();
        hasCounterpartyColumn ||= rows.some((row) => "counterparty" in row);
        return rows.map(TxnMap.toDomain);
      });
    },
    upsert: async (input) => {
      assertActive();
      const kind: "income" | "expense" =
        input.type === "in" ? "income" : "expense";
      const categoryId = await resolveCategoryId(
        client,
        userId,
        await getCategories(),
        input.cat,
        kind,
        assertActive,
      );
      assertActive();
      const row = TxnMap.toRow(input, { userId, categoryId, canClearCounterparty: hasCounterpartyColumn });
      const { data, error } = await client
        .from("transactions")
        .upsert(row)
        .select("*, categories(name, color), accounts(name)")
        .single();
      assertActive();
      if (error) throw error;
      hasCounterpartyColumn ||= "counterparty" in data;
      const item = TxnMap.toDomain(data);
      txnStore.upsert(item);
      return item;
    },
    remove: async (id) => {
      assertActive();
      const { error } = await client
        .from("transactions")
        .delete()
        .eq("user_id", userId)
        .eq("id", String(id));
      assertActive();
      if (error) throw error;
      txnStore.remove(id);
    },
    importMany: async (items) => {
      assertActive();
      const ids = transactionImportIds(items);
      if (ids.length === 0) return [];
      const categories = await getCategories();
      const rows: TablesInsert<"transactions">[] = [];
      const saved: Txn[] = [];
      for (const [index, item] of items.entries()) {
        const kind = item.type === "in" ? "income" : "expense";
        const categoryId = await resolveCategoryId(client, userId, categories, item.cat, kind, assertActive);
        const row = { ...TxnMap.toRow(item, { userId, categoryId }), id: ids[index] };
        rows.push(row);
        saved.push(TxnMap.toDomain({
          ...row,
          categories: categoryId && item.cat ? { name: item.cat, color: null } : null,
        }));
      }
      assertActive();
      // 요청 본문에 이미 UUID가 있다. 응답 행 제한에 영향받지 않도록 목록을 요청하지 않는다.
      const { error } = await client.from("transactions").insert(rows);
      assertActive();
      if (error) throw error;
      hasCounterpartyColumn ||= rows.some((row) => "counterparty" in row);
      appendImportedTransactions(txnStore, saved);
      return saved;
    },
    undoImport: async (items) => {
      assertActive();
      const ids = transactionImportIds(items);
      for (let offset = 0; offset < ids.length; offset += IMPORT_DELETE_BATCH_SIZE) {
        assertActive();
        const batch = ids.slice(offset, offset + IMPORT_DELETE_BATCH_SIZE);
        const { error } = await client.from("transactions").delete()
          .eq("user_id", userId)
          .in("id", batch);
        assertActive();
        if (error) throw error;
        removeImportedTransactions(txnStore, batch);
      }
    },
  };

  // subscriptions — async FK resolve
  const subscriptions: Repository<Subscription> = {
    store: subStore,
    init: async () => {
      const query = client
        .from("subscriptions")
        .select("*, categories(name, color)", { count: "exact" })
        .eq("user_id", userId)
        .order("id");
      await refreshStore(subStore, async () =>
        (await readAll(query, assertActive, signal)).map(SubMap.toDomain),
      );
    },
    upsert: async (input) => {
      const categoryId = await resolveCategoryId(
        client,
        userId,
        await getCategories(),
        input.cat,
        "subscription",
        assertActive,
      );
      assertActive();
      const row = SubMap.toRow(input, { userId, categoryId });
      const { data, error } = await client
        .from("subscriptions")
        .upsert(row)
        .select("*, categories(name, color)")
        .single();
      assertActive();
      if (error) throw error;
      const item = SubMap.toDomain(data);
      subStore.upsert(item);
      return item;
    },
    remove: async (id) => {
      const { error } = await client
        .from("subscriptions")
        .delete()
        .eq("user_id", userId)
        .eq("id", String(id));
      assertActive();
      if (error) throw error;
      subStore.remove(id);
    },
  };

  return {
    transactions,
    subscriptions: guard(subscriptions),
    events: guard(
      makeRepo(client, userId, assertActive, signal, eventStore, {
        table: "calendar_events",
        toDomain: EventMap.toDomain,
        toRow: EventMap.toRow,
        orderBy: { column: "starts_at", ascending: true },
      }),
    ),
    memos: guard(
      makeRepo(client, userId, assertActive, signal, memoStore, {
        table: "notes",
        toDomain: MemoMap.toDomain,
        toRow: MemoMap.toRow,
        orderBy: { column: "created_at", ascending: false },
      }),
    ),
    stickyNotes: guard(
      makeRepo(client, userId, assertActive, signal, stickyStore, {
        table: "sticky_notes",
        toDomain: StickyMap.toDomain,
        toRow: StickyMap.toRow,
        orderBy: { column: "created_at", ascending: true },
      }),
    ),
    checklist: guard(
      makeRepo(client, userId, assertActive, signal, checklistStore, {
        table: "checklist_items",
        toDomain: ChecklistMap.toDomain,
        toRow: ChecklistMap.toRow,
        orderBy: { column: "position", ascending: true },
      }),
    ),
    pinnedInfo: guard(
      makeRepo(client, userId, assertActive, signal, pinnedStore, {
        table: "pinned_info",
        toDomain: PinnedMap.toDomain,
        toRow: PinnedMap.toRow,
        orderBy: { column: "position", ascending: true },
      }),
    ),
    // dailyLog — 도메인 id 가 date 라서 onConflict(user_id,date) 로 upsert.
    // remove 는 도메인 id(date)로 들어와도 user_id+date 매칭으로 삭제.
    dailyLog: guard({
      store: dailyStore,
      init: async () => {
        const query = client
          .from("daily_logs")
          .select("*", { count: "exact" })
          .eq("user_id", userId)
          .order("date", { ascending: false })
          .order("id");
        await refreshStore(dailyStore, async () =>
          (await readAll(query, assertActive, signal)).map(DailyMap.toDomain),
        );
      },
      upsert: async (input) => {
        const row = DailyMap.toRow(input, userId);
        const { data, error } = await client
          .from("daily_logs")
          .upsert(row, { onConflict: "user_id,date" })
          .select("*")
          .single();
        assertActive();
        if (error) throw error;
        const item = DailyMap.toDomain(data);
        dailyStore.upsert(item);
        return item;
      },
      remove: async (id) => {
        // domain id == date (YYYY-MM-DD)
        const { error } = await client
          .from("daily_logs")
          .delete()
          .eq("user_id", userId)
          .eq("date", String(id));
        assertActive();
        if (error) throw error;
        dailyStore.remove(id);
      },
    }),
  };
}
