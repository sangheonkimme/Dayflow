# Schema 정합성 — 도메인 타입 ↔ Supabase 컬럼

> 전면 재작성: 2026-12-14 · 기준: 소스 코드 (커밋 33a7cf4 + 작업 브랜치)
>
> 도메인 타입 필드가 어느 테이블·컬럼에 대응하고 어느 파일에서 변환되는지 찾는 참조표. `supabase/migrations/` 나 `src/data/source/mappers/` 를 바꾸면 같이 고친다.
> 작업 브랜치의 미커밋 변경은 UI·빌드 설정과 문서뿐이라, 이 문서가 다루는 `src/data`·`src/server`·`supabase/migrations`·`app/api` 와 `src/types.ts` 의 도메인 타입은 33a7cf4 와 같다. 예외는 둘이다. `supabase/functions/delete-account/README.md`(문서)가 바뀌었고(`index.ts` 는 같음), `src/types.ts` 는 UI 상태 타입 `ModalState` 만 바뀌었다. 화면 파일 인용(`src/screens/…`)도 33a7cf4 기준이다.

## 0. 범례

| 표기 | 뜻 |
|---|---|
| `=` | 이름·값 그대로 |
| C | 이름·표현만 다름 — 매퍼에서 변환 |
| B | 저장하지 않고 다른 값에서 파생 (매퍼 또는 셀렉터) |
| A(NNNN) | 정합성 때문에 컬럼을 추가해 해결 — 마이그레이션 번호 |
| 미저장 | 타입에 있으나 DB 에 쓰지 않음 |
| 미매핑 | DB 에 있으나 도메인 타입에 없음 |

## 1. 변환 경로

```
쓰기      컴포넌트 → useXxx().upsert → SupabaseSource repo → mapper.toRow → upsert → mapper.toDomain → store
읽기(클라) repo.init → select → mapper.toDomain → store → useSyncExternalStore
읽기(RSC)  src/server/<도메인>.ts → select → 같은 mapper.toDomain → prefetch(dehydrate)
```

| 도메인 타입 (정의) | 테이블 | 매퍼 (`src/data/source/mappers/`) | 클라 select · 정렬 (`src/data/source/supabase.ts`) | RSC fetcher (`src/server/`) | query key |
|---|---|---|---|---|---|
| `Txn` (`src/types.ts`) | `transactions` | `transactions.ts` | `*, categories(name, color), accounts(name)` · occurred_at desc | `transactions.ts` — 같음 | `["transactions"]` |
| `CalendarEvent` (`src/types.ts`) | `calendar_events` | `events.ts` | `*` · starts_at asc | `events.ts` — 같음 | `["events"]` |
| `MemoDoc` (`src/types.ts`) | `notes` | `memos.ts` | `*` · created_at desc | `memos.ts` — 같음 | `["memos"]` |
| `StickyNote` (`src/types.ts`) | `sticky_notes` | `sticky-notes.ts` | `*` · created_at asc | `sticky-notes.ts` — 같음 | `["stickyNotes"]` |
| `ChecklistTask` (`src/types.ts`) | `checklist_items` | `checklist.ts` | `*` · position asc | `checklist.ts` — 같음 | `["checklist"]` |
| `Subscription` (`src/types.ts`) | `subscriptions` | `subscriptions.ts` | `*, categories(name, color)` · next_billing_at asc | `subscriptions.ts` — **`*` (join 없음) · created_at desc** | `["subscriptions"]` |
| `DailyLog` (`src/data/daily-log.ts`) | `daily_logs` | `daily-log.ts` | `*` · date desc | `daily-log.ts` — 같음 | `["dailyLog"]` |
| `PinnedInfo` (`src/data/pinned-info.ts`) | `pinned_info` | `pinned-info.ts` | `*` · position asc | `pinned-info.ts` — 같음 | `["pinnedInfo"]` |
| `Tweaks` (`src/types.ts`) | `profiles.preferences` | 없음 — `src/data/preferences.ts` + `src/data/source/preferences-remote.ts` | — | — | 없음 (Zustand persist) |
| `UserPlan` (`src/data/plan/types.ts`) | `profiles.plan`, `plan_updated_at` | `parsePlanRow` (`src/data/plan/types.ts`) | `useUserPlan` (`src/data/plan/useUserPlan.ts`) | `plan.ts` — 호출처 없음 | `["userPlan"]` |

- 카테고리 이름 ↔ `category_id` 는 `mappers/categories.ts` 가 처리한다. 사용자 categories 를 캐시해 두고 이름으로 id 를 찾으며, 없으면 그 자리에서 insert 한다(lazy create). `createSupabaseSource` 가 시작할 때 캐시를 채운다.
- 화면 값은 store 에서 나온다 (`src/data/useRepositoryQuery.ts:53`). RSC 결과는 쿼리 캐시에만 들어가고, 이 캐시를 직접 읽는 도메인 컴포넌트는 없다.
- mock 모드(`src/data/source/mock.ts`)는 매퍼를 거치지 않고 도메인 객체를 그대로 보관한다. 그래서 아래 '미저장' 필드도 mock 에서는 남아 있다.
- 도메인 테이블 쓰기는 클라 repo 만 한다. RSC 는 읽기 전용이다. profiles 는 예외(§3.9, §3.10).

## 2. 공통 규칙

| 항목 | 동작 | 근거 |
|---|---|---|
| id | DB 는 전부 `uuid`. toRow 는 `id` 가 string 일 때만 보내고, number 면 빼서 DB 가 새 uuid 를 발급한다. UI 가 붙이는 `Date.now()` 임시 id 는 버려진다. `MemoDoc`·`StickyNote`·`ChecklistTask` 는 타입이 `id: number` 지만 매퍼가 `row.id as unknown as number` 로 uuid 문자열을 넣는다 | `mappers/*.ts` |
| id 예외 | `DailyLog.id` 는 `date`("YYYY-MM-DD")다. DB uuid 는 노출하지도 보내지도 않는다. upsert 는 `onConflict: "user_id,date"`, 삭제는 `user_id + date` 조건 | `mappers/daily-log.ts`, `supabase.ts:241-278` |
| user_id | 모든 toRow 가 세션 userId 로 채운다. RLS 는 `(select auth.uid()) = user_id` | `0006_rls_initplan_fix.sql` |
| 부분 컬럼 | toRow 에 없는 컬럼은 insert 때 DB 기본값을 받고, 기존 행 upsert 때는 값이 유지된다(PostgREST upsert 는 보낸 컬럼만 갱신). toRow 가 `null` 로 채우는 컬럼은 저장할 때마다 덮어쓴다 | `supabase.ts` `makeRepo` |
| created_at | 어떤 매퍼도 쓰지 않는다. 정렬 키나 `Subscription.started` 원천으로만 읽는다 | |
| updated_at | 도메인 테이블 중에서는 `notes`·`sticky_notes`·`daily_logs` 에만 있고, `0003` 의 트리거가 `set_updated_at()` 으로 갱신한다. 이 함수의 정의는 저장소 마이그레이션에 없다. `profiles.updated_at` 도 있지만(`db.types.ts`) 그 DDL·트리거는 저장소에 없다 | `0003_records.sql:22-23,42-43,79-80`, `db.types.ts:288` |
| 삭제 | 모든 도메인이 hard delete 한다. soft delete 컬럼은 없다 | `supabase.ts` |
| 시간 쓰기 | `transactions.occurred_at`·`calendar_events.starts_at/ends_at` 은 `new Date("YYYY-MM-DDTHH:MM:00").toISOString()` 로 쓴다(실행 환경 로컬 → UTC). `checklist_items.completed_at` 은 UI 가 만든 ISO 를 그대로 쓴다. 읽기 방식은 매퍼마다 다르다(§3.1, §3.2) | `mappers/transactions.ts`, `mappers/events.ts`, `src/screens/home/Checklist.tsx` |
| 타입 검사 | 매퍼와 `categories.ts` 는 `db.types.ts` 의 `Tables<>`/`TablesInsert<>` 로 검사받는다. `supabase.ts` 는 `SupabaseClient<Database>` 를 쓰지만 쿼리 수준에서 타입 검사를 받는 것은 transactions·subscriptions·dailyLog 블록뿐이다. `makeRepo` 를 거치는 5개 도메인(events·memos·stickyNotes·checklist·pinnedInfo)은 `from(cfg.table as never)`, `as any` upsert, `toDomain(r as never)` 로 검사가 빠진다. `src/lib/supabase/{index,client,server,admin}.ts` 는 `Database` 제네릭 없이 클라이언트를 만들어서, profiles·webhook_events 접근은 타입 검사를 받지 않는다. RSC fetcher 도 마찬가지다. `src/server/_session.ts` 가 쓰는 `@/lib/supabase/server` 클라이언트에 제네릭이 없고, 6개 fetcher 는 `toDomain(r as never)`, transactions 는 `as TxnJoinedRow`, daily-log 는 타입 없는 행을 그대로 넘긴다 | `supabase.ts:40,57,71,76,82,202-240`, `src/lib/supabase/server.ts:10`, `src/server/*.ts:15` |

## 3. 도메인별 필드 매핑

### 3.1 `Txn` ↔ `transactions`

| 도메인 필드 | DB 컬럼 | 처리 | 변환 (`mappers/transactions.ts`) |
|---|---|---|---|
| `id: number \| string` | `id uuid` | C | string 만 보냄 |
| `date` + `time?` | `occurred_at timestamptz` | C | 쓰기: `${date}T${time ?? "00:00"}:00` 로컬→UTC. `date` 가 없으면 `toISOString().slice(0,10)`(UTC 기준 오늘). 읽기: 응답 문자열을 `slice(0,10)` / `slice(11,16)` 로 자름. 로컬 변환 없음(§6-1) |
| `type: "in" \| "out"` | `kind: income/expense/transfer` | C | in↔income, out→expense. 읽을 때 income 이 아니면 전부 out(transfer 포함). transfer 는 쓰지 않음 |
| `amount` (부호 있음) | `amount numeric(14,2)` (양수) | C | 쓰기 `Math.abs`, 읽기는 out 이면 음수. DB 에 부호 CHECK 가 없어서(`0004:50`) 양수 저장은 매퍼의 `Math.abs`(`:52`)로만 보장된다 |
| `label` | `description` | A(0005) + C | 읽기 null → `""` |
| `note?` | `memo` | C | 쓰기 우선순위 `note → memo → null` |
| `memo?` | `memo` | C | 읽을 때 `note` 와 같은 값. 한 컬럼에 필드 두 개 |
| `cat?` | `category_id` → `categories.name` | C | 쓰기: `resolveCategoryId(name, income\|expense)`. 읽기: join 이름 |
| `pay?` | `account_id` → `accounts.name` | 미저장 | 읽기 join 만 있다. toRow 가 `account_id: null` 을 보내서 저장할 때마다 null 로 덮는다. accounts 행을 만드는 코드도 없다 |
| `icon?` | — | B | `inferIcon` (`src/data/transactions.ts`): label 정규식 → cat → `"wallet"` |
| `payday?` | — | B | `inferPayday`: `type==="in"` 이고 label 이 `/월급\|급여/` 이거나 cat 이 `급여` |
| — | `created_at` | 미매핑 | |
| — | join `categories.color` | 미매핑 | select 는 하지만 매퍼가 쓰지 않음 |

쓰기 진입점: `app/dashboard/layout.tsx` → `TxnModal` (`src/screens/ledger/TxnModal.tsx`).
- TxnEdit 의 날짜·시간·결제수단은 비제어 입력이라 저장 payload 에 들어가지 않는다. 날짜·시간은 `...editing` 의 기존 값이 유지된다.
- TxnQuick·TxnDetailed 는 `time` 없이 보내므로 00:00 으로 저장된다.
- TxnQuick(`today`, `:255`)·TxnDetailed(`:394`)가 보내는 `date` 는 `new Date().toISOString().slice(0,10)`, 곧 UTC 날짜다. KST 00:00~08:59 에 기록하면 전날 날짜로 저장된다(§6-1 과 같은 시간대 축의 문제). TxnEdit 날짜 입력의 기본값(`:141`)과 TxnDetailed 날짜 입력(`:511`)도 같은 식이지만, 비제어 입력이라 저장 payload 에는 들어가지 않는다.
- 모바일 `AddTxnSheet` 의 저장 버튼은 `onClose` 만 호출한다.
- 수입 UI 목록(월급/보너스/부수입/환급/기타, `TxnModal.tsx:12`, `:73`, `:400`) 가운데 가입 시드(급여/부수입/환불, `0004:110-113`)에 있는 것은 부수입뿐이다. 월급·보너스·환급·기타(income)는 처음 저장할 때 categories 행이 새로 생긴다. 매칭이 없을 때 TxnQuick 의 수입 기본값은 `"월급"`(`:15`)이다.

### 3.2 `CalendarEvent` ↔ `calendar_events`

| 도메인 필드 | DB 컬럼 | 처리 | 변환 (`mappers/events.ts`) |
|---|---|---|---|
| `id: string` | `id uuid` | C | string 을 그대로 보냄(§6-2) |
| `date` + `startTime?` | `starts_at` | C | 쓰기: 종일이거나 시간이 없으면 00:00, 로컬→UTC. 읽기: `toLocalYmd`/`toLocalHm` (`src/lib/date.ts`). 종일이 아니고 00:00 이며 `ends_at` 이 null 이면 "시간 없음"으로 복원 |
| `endTime?` | `ends_at` | C | 종일이 아니고 endTime 이 있을 때만 같은 date 기준으로 기록, 아니면 null |
| `allDay?` | `all_day` | `=` | 기본 false |
| `cat?` | `cat` | A(0010) | |
| `color?` | `color` | `=` | CSS 토큰(`var(--red)`) 또는 HEX 문자열 그대로 |
| `place?` | `place` | A(0010) | |
| `memo?` | `description` | C | |
| `alarm?: number \| null` | `alarm integer` | A(0010) + C | `Number()` 결과가 0·NaN·음수면 null |
| `repeat?` | `recurrence_rule text` | C | `"none"` → null. 나머지는 `"매일"/"매주"/"매월"` 문자열 그대로 저장한다(RRULE 아님). 반복을 펼치는 로직은 셀렉터에 없다 — `eventsByDate` 는 `date` 만 본다 |
| — | `created_at` | 미매핑 | |

쓰기 진입점: `app/dashboard/layout.tsx` → `EventModal` (`src/screens/calendar/EventModal.tsx`), 모바일 `AddEventSheet`.

### 3.3 `MemoDoc` ↔ `notes`

| 도메인 필드 | DB 컬럼 | 처리 | 변환 (`mappers/memos.ts`) |
|---|---|---|---|
| `id: number` | `id uuid` | C | cast |
| `title` | `title` | `=` | 읽기 null → `""` |
| `body` | `body` | `=` | 읽기 null → `""`. 본문은 HTML(신규) 또는 markdown(레거시) — `memoPlainText` 주석 |
| `folder` | `folder` | A(0005) + C | null ↔ `"all"`. 저장되는 값은 work/personal/study. `"starred"`·`"trash"` 는 `useMemos` 의 필터일 뿐이고, trash 는 항상 빈 배열을 돌려준다 |
| `tags` | `tags text[]` | `=` | |
| `starred` | `starred` | A(0005) | |
| `pinned` | `pinned` | `=` | |
| `updated` | `updated_at` | 미저장 (읽기 전용) | ISO 그대로 넣는다. 표시는 `memoUpdatedLabel` → `"오늘 HH:MM"` / `"M월 D일 HH:MM"` |
| `word` | — | 미저장 | 매퍼가 0 을 넣는다(§6-4) |
| `excerpt?` | — | B | 매퍼가 채우지 않는다. `memoExcerpt` 가 body 평문 앞 140자를 쓴다 |
| — | `created_at` | 미매핑 | 정렬 키 |

### 3.4 `StickyNote` ↔ `sticky_notes`

| 도메인 필드 | DB 컬럼 | 처리 | 변환 (`mappers/sticky-notes.ts`) |
|---|---|---|---|
| `id: number` | `id uuid` | C | cast |
| `color` | `color` (check yellow/pink/blue, `0003`) | `=` | 타입과 같은 3개 값 |
| `title` | `title` | C | 읽기·쓰기 모두 NFC 정규화. 빈 값 → null |
| `text` | `body` | C | NFC, 빈 값 → null |
| `emoji?` | `emoji` | A(0005) | |
| `date` | `updated_at` | 미저장 (읽기 전용) | ISO 그대로 넣는다. 표시는 `stickyDateLabel` → `"M월 D일 HH:MM"` |
| `author?` | — | 미저장 | `StickyNotes.tsx` 가 `stickyAuthorLabel(note)` 를 프로필 이름 인자 없이 호출해서 결과는 `"나"` |
| — | `position` | 미매핑 | 정렬은 DB created_at asc. 훅의 id 숫자 정렬은 uuid 에서는 효과가 없다 |
| — | `created_at` | 미매핑 | 정렬 키 |

최대 3개 제한은 클라 훅(`useStickyNotes`의 `MAX_STICKY`)에만 있고 DB 제약은 없다.

### 3.5 `ChecklistTask` ↔ `checklist_items`

| 도메인 필드 | DB 컬럼 | 처리 | 변환 (`mappers/checklist.ts`) |
|---|---|---|---|
| `id: number` | `id uuid` | C | cast |
| `text` | `content` | C | 기본 `""` |
| `done` | `done` | `=` | |
| `time?` | `due_at` | 미저장 (읽기 전용) | 읽기: `formatKoreanTime` → `"오전/오후 h:mm"`. 쓰기는 하지 않는다(매퍼 주석: 시간 picker 예정). UI 가 보내는 `time: "지금"` 은 버려지므로 live 에서는 time 이 늘 비어 있다 |
| `completedAt?` | `completed_at` | A(0008) + C | undefined ↔ null. 0008 이 기존 완료 행을 created_at 으로 backfill |
| — | `date` (default current_date) | 미매핑 | 조회 필터에도 쓰지 않아서 날짜와 상관없이 전체 행을 불러온다 |
| — | `position` | 미매핑 | 정렬 키인데 아무도 쓰지 않아 모두 0 이다 |
| — | `created_at` | 미매핑 | |

쓰기 진입점: PC `src/screens/home/Checklist.tsx` (토글 시 completedAt 설정), 모바일 `src/screens/mobile/tabs/Home.tsx` (토글 때 `done` 만 바꿈, §6-7).

### 3.6 `Subscription` ↔ `subscriptions`

| 도메인 필드 | DB 컬럼 | 처리 | 변환 (`mappers/subscriptions.ts`) |
|---|---|---|---|
| `id: number \| string` | `id uuid` | C | |
| `name` | `name` | `=` | |
| `price` | `amount numeric(14,2)` | C | DB 에 부호 CHECK 가 없고(`0004:68`) 매퍼도 부호를 다루지 않는다 |
| `cycle: "월" \| "년"` | `cycle: monthly/yearly/weekly` | C | weekly 는 `"월"` 로 읽힌다. 그대로 다시 저장하면 monthly 가 된다 |
| `day?` (1~31) | `next_billing_at date` | C | 읽기: 문자열 `slice(8,10)`. 쓰기: 저장 시점의 `올해-이번달-day`(§6-3) |
| `status` | `active boolean` | C | active ↔ true |
| `cat` | `category_id` → `categories.name` | C | 쓰기: `resolveCategoryId(name, "subscription")`. 읽기: join 이름, 없으면 `"기타"`. RSC 경로는 join 이 없어서 항상 `"기타"` |
| `color?` | join `categories.color` | 미저장 | 쓰지 않는다. lazy 생성된 카테고리는 color 가 null → `subscriptionColor` 가 `SUBS_CATEGORIES`(`src/lib/categories.ts`) → `"var(--ink-soft)"` 순으로 대신 정한다 |
| `initial?` | — | B | `subscriptionInitial`: name 첫 글자를 대문자로. AddSubSheet 가 보내는 값은 버려진다 |
| `next?` | — | B | 매퍼가 채우지 않는다. `formatNextBilling` 이 `day` 와 현재 월로 `"MM.DD"` 를 만든다 |
| `started?` | `created_at` | B | 매퍼가 `created_at.slice(0,7)` → `"YYYY.MM"`. `formatStarted` 는 그 값을 그대로 쓴다 |
| — | `account_id` | 미매핑 | toRow 에 없어서 기존 값이 유지된다. 이 컬럼을 쓰는 코드는 없다 |

- `SubscriptionUsage` (`src/data/subscriptions.ts`)는 테이블이 없다. `SUBSCRIPTION_USAGE_SEEDS` 정적값을 쓴다.
- 쓰기 진입점은 모바일 `AddSubSheet` 하나이고 생성만 한다. PC `SubsPage` 의 `SubEditModal` 은 저장·삭제 버튼 모두 `onClose` 만 호출해서, 구독을 수정·삭제해도 저장되지 않는다.
- AddSubSheet 카테고리(엔터/업무/유틸)는 시드 구독 카테고리와 이름이 달라 lazy insert 대상이다.

### 3.7 `DailyLog` ↔ `daily_logs`

| 도메인 필드 | DB 컬럼 | 처리 | 변환 (`mappers/daily-log.ts`) |
|---|---|---|---|
| `id` (= date) | — | C | DB `id uuid` 는 노출하지 않음(§2) |
| `date` | `date date` | `=` | toRow 에 date 가 없으면 UTC 오늘. `useDailyLog` 는 항상 로컬 날짜를 넘긴다 |
| `mood` | `mood` (check 6개 값, `0003`) | `=` | 타입 `Mood` 와 같은 6개 값. null → `"calm"` |
| `oneLine` | `one_line` | C | 읽기 null → `""` |
| `updatedAt?` | `updated_at` | 읽기 전용 | |
| — | `created_at` | 미매핑 | |

`unique (user_id, date)` 로 하루에 한 행만 둔다.

### 3.8 `PinnedInfo` ↔ `pinned_info`

| 도메인 필드 | DB 컬럼 | 처리 | 변환 (`mappers/pinned-info.ts`) |
|---|---|---|---|
| `id: number \| string` | `id uuid` | C | |
| `label` / `value` | `label` / `value` (not null) | `=` | 기본 `""` |
| `category?` | `category` | `=` | null ↔ undefined |
| `isSecret?` | `is_secret` | C | 기본 false |
| `position?` | `position` | `=` | 기본 0. UI 가 새로 추가할 때 position 을 보내지 않는다 |
| — | `created_at` | 미매핑 | |

### 3.9 `Tweaks` ↔ `profiles.preferences` (jsonb, `0009`)

| 항목 | 동작 |
|---|---|
| 동기화 대상 | `Tweaks` 의 모든 키에서 `authed`·`forceMobile`·`authPreview`(`EPHEMERAL_KEYS`)만 뺀다. 인덱스 시그니처로 들어오는 키(예: Settings 가 쓰는 `currency`)도 포함된다 |
| 로그인 시 | 서버 blob 이 비어 있지 않으면 로컬에 머지한다(서버 우선). 비어 있으면 로컬 값을 한 번 push 한다. 여기서 "비어 있음"에는 조회 에러와 행 없음도 들어간다 — `fetchRemotePreferences` 가 둘 다 null 을 돌려주고, `usePreferencesSync` 는 null 을 빈 blob 과 똑같이 다룬다 |
| 그 뒤 | 로컬이 바뀌면 600ms debounce 후 blob 전체를 update 한다(덮어쓰기) |
| 실패 | 조회 에러가 나도 localStorage 에만 머물지 않는다. 로컬 값을 update 로 push 하므로 서버에 있던 preferences 를 로컬 값으로 덮어쓴다(행이 없으면 update 대상이 없어 저장되지 않는다). Supabase 가 설정되지 않았거나 push 도 실패하면 localStorage(`dayflow.preferences`)만 남는다 |
| 알림 설정 | `NotificationPrefs` 는 `notifications` 키 아래에 들어간다 |

근거: `src/data/preferences.ts`, `src/data/source/preferences-remote.ts`, `src/store/preferences.ts`.

### 3.10 `UserPlan` ↔ `profiles.plan` / `plan_updated_at` (`0011`)

| 도메인 필드 | DB 컬럼 | 처리 | 변환 |
|---|---|---|---|
| `tier: "free" \| "pro"` | `plan text` (check free/pro, default free) | C | `parsePlanRow`: `PLAN_TIERS` 에 없는 값이나 null 이면 free |
| `updatedAt` | `plan_updated_at timestamptz` | `=` | null 허용 |

- 쓰기: `setUserPlan` (`src/lib/payments/plan-sync.ts`, service-role). `plan_updated_at` 에는 결제사 이벤트 발생 시각(`eventAt`)을, 그 값이 없으면 now 를 넣는다. `eventAt` 이 있으면 `plan_updated_at is null or <= eventAt` 일 때만 UPDATE 한다(워터마크). 이 조건에서 0행이 갱신되면 한 번 더 조회해서 stale 인지 no_user 인지 가른다.
- 의미 차이: `0011` 컬럼 코멘트는 "webhook 처리 시 now()" 라고 적혀 있지만, 코드는 이벤트 발생 시각을 넣는다. `src/data/plan/types.ts` 주석이 이 코멘트를 낡았다고 표시해 두었다.
- 읽기: `useUserPlan` (`settings/sections/Account.tsx`, `mobile/screens/Profile.tsx`). RSC `fetchUserPlan` 은 정의만 있고 호출처가 없다.
- profiles 쓰기 권한: §6-10.

### 3.11 도메인 타입이 없는 테이블·컬럼

| 대상 | 쓰임 |
|---|---|
| `profiles.display_name` | 가입 때 `handle_new_user` 가 `coalesce(raw_user_meta_data->>'display_name', split_part(email,'@',1))` 로 insert 한다(`0004:107-108`, 트리거 연결은 §8). 그 뒤에는 `updateDisplayName` (`src/data/auth.ts`)이 auth metadata 와 함께 update 한다. 앱은 이 컬럼을 읽지 않는다. `AuthUser.displayName` 은 auth `user_metadata`(display_name → full_name → name)에서 온다 |
| `profiles.avatar_url`, `theme`, `timezone`, `created_at`, `updated_at` | 앱 코드가 읽지도 쓰지도 않는다. `AuthUser.avatarUrl` 은 `user_metadata`(avatar_url → picture)에서 온다 |
| `accounts` (전체) | transactions select 의 `accounts(name)` join 에만 쓰인다. 생성·수정 코드는 없다 |
| `categories` | 도메인 타입이 없다(`mappers/categories.ts` 내부 캐시 `Tables<"categories">`). `kind:name` 으로 찾고, 없으면 `position = 캐시 크기` 로 insert 한다. `unique (user_id, kind, name)`(`0004:34`)이 걸려 있다(동시성 문제는 §6-11). `color` 는 구독 join 에만 쓰인다. `icon`·`parent_id` 는 쓰이지 않는다. 가입 때 21개를 시드한다(`0004` `handle_new_user`, 수입 3·지출 10·구독 8) |
| `webhook_events` (`0012`) | 도메인 타입이 없다. `src/lib/webhooks/dedup.ts` 가 service-role 로 insert(선점)·delete(해제)한다. provider check 값은 `WebhookProvider` 타입과 같다. event_id 가 없으면 `sha256:<hex>`(raw body 해시)를 쓴다. 23505 면 duplicate, 42P01·PGRST205 면 테이블이 없다고 보고 멱등 없이 진행한다. 그 밖의 insert 에러도 모두 경고만 남기고 `"unavailable"` 로 돌려줘서 멱등 없이 진행한다(`dedup.ts:66-69`). RLS 는 켜져 있고 정책은 없다 |

## 4. 요약 — 저장 안 되는 필드 / 타입에 없는 컬럼

### 4.1 타입에는 있는데 DB 에 쓰지 않는 필드

| 타입.필드 | live 에서 읽히는 값 |
|---|---|
| `Txn.icon` | `inferIcon` |
| `Txn.payday` | `inferPayday` |
| `Txn.pay` | `accounts.name` join — account_id 가 늘 null 이라 비어 있음 |
| `MemoDoc.updated` | `updated_at` (트리거) |
| `MemoDoc.word` | 0 |
| `MemoDoc.excerpt` | 없음 → `memoExcerpt` |
| `StickyNote.date` | `updated_at` (트리거) |
| `StickyNote.author` | 없음 → `"나"` |
| `ChecklistTask.time` | `due_at` — 쓰지 않으니 늘 비어 있음 |
| `Subscription.next` | 없음 → `formatNextBilling` |
| `Subscription.color` | `categories.color` join |
| `Subscription.initial` | 없음 → `subscriptionInitial` |
| `Subscription.started` | `created_at` |
| `DailyLog.updatedAt` | `updated_at` (트리거) |
| `Tweaks.authed` / `forceMobile` / `authPreview` | localStorage 에만 저장(의도적 제외) |
| `SubscriptionUsage` 전체 | 정적 시드 |

### 4.2 DB 에 있는데 도메인 타입에 없는 컬럼 (`user_id` 제외)

| 테이블 | 컬럼 |
|---|---|
| `transactions` | `account_id`(join 으로 name 만 읽음), `created_at` |
| `calendar_events` | `created_at` |
| `notes` | `created_at` |
| `sticky_notes` | `position`, `created_at` |
| `checklist_items` | `due_at`(time 으로 읽기만), `date`, `position`, `created_at` |
| `subscriptions` | `account_id`, `next_billing_at`(day 로 읽음), `created_at`(started 로 읽음) |
| `daily_logs` | `id`, `created_at` |
| `pinned_info` | `created_at` |
| `profiles` | `display_name`, `avatar_url`, `theme`, `timezone`, `created_at`, `updated_at` |
| `accounts` / `categories` / `webhook_events` | 테이블 전체 (§3.11) |

## 5. 스키마 출처 — 마이그레이션 ↔ `db.types.ts`

저장소의 마이그레이션은 `0003`~`0012` 10개다. `0001`·`0002` 는 없다.

| 테이블 | 생성 | 이후 컬럼 변경 | `src/data/source/db.types.ts` |
|---|---|---|---|
| `profiles` | 저장소에 없음 | `0009` preferences, `0011` plan·plan_updated_at | 기본 7개 컬럼만 있음. preferences·plan·plan_updated_at 없음 |
| `sticky_notes` | `0003` | `0005` emoji | 반영 |
| `notes` | `0003` | `0005` folder·starred | 반영 |
| `checklist_items` | `0003` | `0008` completed_at | 반영 |
| `daily_logs` | `0003` | — | 반영 |
| `pinned_info` | `0003` | — | 반영 |
| `accounts` | `0004` | — | 반영 |
| `categories` | `0004` | — | 반영 |
| `transactions` | `0004` | `0005` description | 반영 |
| `subscriptions` | `0004` | — | 반영 |
| `calendar_events` | `0004` | `0010` cat·place·alarm | 반영(커밋 2400889 에서 0010 과 함께 추가) |
| `webhook_events` | `0012` | — | 없음 |

- `0006` 은 RLS 정책을 `(select auth.uid())` 로 다시 만든다. 대상은 profiles 4개 정책과 테이블 10개다(주석에는 "9개"라고 적혀 있음).
- `0007` 은 FK 단독 인덱스 5개를 추가한다.
- `db.types.ts` 헤더는 "Generated Supabase types — do not edit by hand." 인데, `0009`·`0011`·`0012` 이후로 다시 생성되지 않았다.

## 6. 현재 불일치 — 소스로 확인한 동작

| # | 현상 | 근거 |
|---|---|---|
| 1 | transactions 는 로컬→UTC 로 쓰고, 읽을 때는 응답 문자열을 자르기만 한다. 응답 오프셋이 `+00:00` 이면 KST 에서 날짜·시간이 9시간 밀린다. 예: 2026-05-07 에 시간 없이 저장한 거래는 2026-05-06 15:00 으로 읽힌다. events 매퍼는 같은 문제를 로컬 변환으로 고쳤다(2400889) | `mappers/transactions.ts:19-21,48-50`, `mappers/events.ts:13-14` |
| 2 | 모바일 `AddEventSheet` 가 `id: "ev-<timestamp>"` 로 upsert 하고, 매퍼는 string id 를 그대로 보낸다. uuid 형식이 아니므로 live 모드에서 DB 가 거부한다 | `src/screens/mobile/sheets/AddEventSheet.tsx:63`, `mappers/events.ts:48` |
| 3 | `next_billing_at` 을 늘 "올해-이번 달-day" 로 저장한다. 다음 결제일로 넘기지 않는다. day 가 그 달에 없는 날(예: 2월의 29~31, 30일까지인 달의 31)이면 toRow 가 만든 문자열(예: `2026-02-31`)을 `date not null` 컬럼이 거부해서 upsert 가 에러를 내고 repo 가 throw 한다. 곧 구독 저장 자체가 실패한다. AddSubSheet 는 1~31 을 고를 수 있다 | `mappers/subscriptions.ts:52-55`, `0004:70`, `supabase.ts:179-184`, `AddSubSheet.tsx:377` |
| 4 | 매퍼가 `word: 0` 을 넣는데, `memoWordCount` 는 word 가 number 면 그 값을 그대로 돌려준다. 그래서 live 메모 편집 헤더의 메타 칩(`memoWordCount`)은 늘 "0자"다. 같은 화면의 하단 통계와 "이 메모 정보" 팝오버는 TipTap `CharacterCount` 기반이라 실제 값을 보여 준다. 새 메모(`MemoPage` `newMemo`)도 `word: 0` 으로 만든다 | `mappers/memos.ts:21`, `src/data/memos.ts:247-250`, `MemoPage.tsx:548,563,748,795` |
| 5 | `Txn.pay` 를 저장할 방법이 없다. 거래를 저장할 때마다 `account_id` 를 null 로 덮는다 | `mappers/transactions.ts:56`, `supabase.ts:124-133` |
| 6 | 구독 RSC fetcher 는 categories join 이 없고 정렬도 클라(next_billing_at asc)와 다르다(created_at desc) | `src/server/subscriptions.ts:12-13` |
| 7 | 모바일 체크리스트 토글은 `completedAt` 을 바꾸지 않는다. 그래서 완료해도 completed_at 이 새로 기록되지 않고, 완료를 풀어도 이전 값이 남는다 | `src/screens/mobile/tabs/Home.tsx:65` |
| 8 | UI 카테고리 이름(수입: 월급/보너스/환급/기타, 구독: 엔터/업무/유틸)이 가입 시드와 달라, 처음 쓸 때 color 가 없는 categories 행이 새로 생긴다. 수입 UI 목록은 월급/보너스/부수입/환급/기타이고 시드 income 은 급여/부수입/환불이라, 겹치는 것은 부수입뿐이다(§3.1) | `TxnModal.tsx:12-15,73,400`, `AddSubSheet.tsx:39-43`, `0004:110-113` |
| 9 | `db.types.ts` 에 `0009`·`0011`·`0012` 가 반영되지 않았다. 해당 접근은 타입이 없는 클라이언트를 거쳐서 컴파일된다 | §5, §2 |
| 10 | 저장소 마이그레이션만 보면 profiles 쓰기 정책은 `0006` 의 `profiles_insert_own`·`profiles_update_own`·`profiles_delete_own` 이고 모두 행 단위(`id = auth.uid()`)다. `plan` 컬럼을 막는 컬럼 권한·트리거가 저장소에 없어서, 로그인 사용자가 anon 키로 자기 행의 `plan` 을 update 로 바꿀 수 있고, 행을 지운 뒤 `plan='pro'` 로 다시 insert 하는 것도 정책상 막혀 있지 않다. `0011` 주석도 "0006 이 행 단위로 보호하므로 별도 정책 불필요"라고 적었다 | `0006:21-26`, `0011:8` |
| 11 | categories 에 `unique (user_id, kind, name)` 이 있는데, 카테고리 캐시는 사용자별로 시작 시 한 번만 로드한다. 그 뒤 다른 기기·세션이 같은 이름을 만들면 이 세션의 lazy insert 가 23505 로 실패하고, `resolveCategoryId` 가 throw 하므로 거래·구독 저장도 실패한다 | `0004:34`, `mappers/categories.ts:25,61-62,71`, `supabase.ts:96` |

## 7. 남은 일 (근거 있는 것만)

| 항목 | 근거 |
|---|---|
| 도메인 타입에서 B 필드 제거(`Txn.icon`, `Subscription.color/initial/next/started`, `MemoDoc.excerpt/word/updated`, `StickyNote.date/author`). 아직 하지 않았고, 모두 `src/types.ts` 에 남아 있다 | 이전 문서 Phase 4b 목표 (2026-05-06) |
| `StickyNote.date`·`MemoDoc.updated` 를 timestamp 로 교체. 타입 주석은 그대로인데(77 `StickyNote.date`: "추후 timestamp로 교체 예정", 91 `MemoDoc.updated`: "추후 ISO timestamp로 교체"), 매퍼는 이미 ISO 를 넣는다 | `src/types.ts:77`, `:91` |
| checklist `due_at` 쓰기 (시간 picker) | `mappers/checklist.ts:40` |
| `plan_updated_at` 컬럼 코멘트 갱신 | `src/data/plan/types.ts:16-17` |
| `db.types.ts` 재생성 (preferences, plan, plan_updated_at, webhook_events) | 파일 헤더 vs `0009`/`0011`/`0012` |
| `SubscriptionUsage` Supabase 연동 | `src/data/subscriptions.ts:252` "supabase swap point" |
| Toss 체크아웃 발신부 구현 + 결제 metadata 에 `user_id` 싣기 | `app/api/webhooks/toss/route.ts:36-37` |
| Toss `createdAt` 이 오프셋을 포함하는 형식인지 확인 | `app/api/webhooks/toss/route.ts:28-29` |
| 대시보드에서 `fetchUserPlan` prefetch | `src/data/plan/useUserPlan.ts:4` |
| `webhook_events` 보존 정리 쿼리 주기 실행. 저장소에 스케줄러가 없다 | `0012:45-47` |
| `transactions.kind = 'transfer'` 도메인 확장 — UI 를 추가할 때 | 이전 기록 결정 2 |

## 8. 저장소에서 확인 불가

| 항목 | 저장소에서 알 수 있는 것 |
|---|---|
| 운영 DB 에 `0003`~`0012` 가 적용됐는지 | 커밋 메시지: 0010 "배포 전 원격 적용 필요"(2400889), 0012 "마이그레이션 승인 대기"(3fcb458). `dedup.ts` 는 0012 가 적용되지 않았으면 이를 감지하고 멱등 없이 진행한다 |
| profiles 테이블 DDL, `set_updated_at()` 함수, `auth.users` → `handle_new_user` 트리거 연결 | 저장소 마이그레이션에 없다(`0003` 이 `set_updated_at()` 을 호출만 하고, `0004` 는 `handle_new_user` 함수 본문만 교체). profiles 컬럼은 `db.types.ts` 로만 알 수 있다 |
| profiles 의 `auth.users` FK cascade (`delete-account` 가 의존) | 나머지 10개 테이블은 `0003`/`0004` 에서 `on delete cascade` 를 확인했다 |
| DB 세션 TimeZone(timestamptz 응답 오프셋) | §6-1 이 실제로 생기는지가 여기에 달려 있다 |
| RSC 서버 런타임 TZ | events·checklist 매퍼의 로컬 변환이 서버에서는 서버 TZ 기준으로 돈다 |
| profiles 컬럼 권한·트리거 | §6-10 |
| env 값 (`NEXT_PUBLIC_SUPABASE_*`, `SUPABASE_SERVICE_ROLE_KEY`, webhook secret) | 없으면 생기는 동작만 코드에 있다 |

## 9. 이전 기록

원본 문서(2026-05-06, 커밋 4afae80)에서 아직 유효한 결정만 옮겼다.

| 날짜 | 내용 |
|---|---|
| 2026-05-06 | 원칙: "DB가 정답(Source of Truth). 도메인 타입은 DB 스키마의 부분집합이거나 매핑 가능한 형태여야 한다." A/B/C 분류가 이 원칙에서 나왔다 |
| 2026-05-06 | 결정 1 — `Txn.label` vs `Txn.note`: 당시 DB 에는 `memo` 컬럼 하나뿐이었다. 권장안은 "`description: text not null` 추가 → label 은 description, note 는 memo" 였다. `0005_schema_alignment.sql`(a5f2399, 같은 날)은 이를 nullable `description text` 로 반영했고, 그래서 매퍼는 label 을 읽을 때 null → `""` 로 바꾼다(`mappers/transactions.ts:27`) |
| 2026-05-06 | 결정 2 — `transactions.kind = 'transfer'`: "일단 미사용. UI 추가 시 도메인 확장". 지금도 매퍼는 transfer 를 쓰지 않는다 |
| 2026-05-06 | B 셀렉터는 처음에 `src/data/selectors/derived.ts` 로 만들었다가 같은 날 `src/features/<도메인>/selectors/derived.ts` 로 나눴고(f77770e), 다음 날(2026-05-07) 8a47498 의 `features/` → `src/data/` 평탄화에서 지금 위치로 합쳤다. 지금 위치: `src/data/transactions.ts`(inferIcon/inferPayday), `src/data/subscriptions.ts`(subscriptionColor/Initial, formatNextBilling/Started), `src/data/memos.ts`(memoExcerpt/WordCount/UpdatedLabel), `src/data/sticky-notes.ts`(stickyDateLabel/AuthorLabel) |
