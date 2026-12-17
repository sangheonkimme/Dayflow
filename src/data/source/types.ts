// ============================================================
// DataSource — Repository pattern abstraction
// ============================================================
//
// 컴포넌트는 hooks를 통해서만 데이터를 만지고, hooks는 이 인터페이스를 통해서만
// 저장소와 통신한다. 데모 저장소와 Supabase 저장소가 같은 계약을 따른다.

import type { Store, Identifiable } from "@/data/store";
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

export interface Repository<T extends Identifiable> {
  /** 도메인 store를 노출 — hook이 useSyncExternalStore로 구독한다. */
  readonly store: Store<T>;
  /** 초기 로드 (mock은 즉시 시드 채움, supabase는 fetch 후 setAll). */
  init(): Promise<void>;
  /** 새 항목 추가/갱신. id가 없으면 구현체가 생성. */
  upsert(item: Partial<T> & { id?: T["id"] }): Promise<T>;
  /** id로 삭제. */
  remove(id: T["id"]): Promise<void>;
}

export const TRANSACTION_IMPORT_LIMIT = 500;

export interface TransactionRepository extends Repository<Txn> {
  importMany(items: readonly Txn[]): Promise<Txn[]>;
  undoImport(items: readonly Txn[]): Promise<void>;
}

export interface DataSource {
  transactions: TransactionRepository;
  events: Repository<CalendarEvent>;
  memos: Repository<MemoDoc>;
  stickyNotes: Repository<StickyNote>;
  checklist: Repository<ChecklistTask>;
  subscriptions: Repository<Subscription>;
  pinnedInfo: Repository<PinnedInfo>;
  dailyLog: Repository<DailyLog>;
  // NOTE: posts / challenges / ranking — 모바일 커뮤니티 기능 보류.
  // 시드 파일은 src/data/seeds/_archive/ 에 보존 (재도입 시 사용).
}
