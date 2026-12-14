# 데이터 레이어 구조 — RSC prefetch + 클라이언트 3-tier

> 전면 재작성: 2026-12-14 · 기준: 소스 코드 (커밋 33a7cf4 + 작업 브랜치)
>
> 대시보드 데이터를 서버(RSC)와 클라이언트가 각각 어떻게 조회·캐시·표시하는지, 인증 게이트가 어디에 있는지 정리했다. 데이터 레이어를 고치기 전에 읽는다.
> 작업 브랜치의 미커밋 변경 중 이 문서가 다루는 파일(`src/server`, `src/data`, `src/store`, `src/lib/{providers.tsx,query-client.ts,supabase/*}`, `app/dashboard/**`, `proxy.ts`, `supabase/`)은 33a7cf4 와 같다.

## 1. 요약

- **서버**: `src/server/` 의 fetcher 9개가 쿠키 세션으로 Supabase 를 직접 조회한다. 데이터를 쓰는 라우트 `page.tsx` 6개가 `prefetch()` → `<HydrationBoundary>` 로 클라이언트에 넘긴다.
- **클라**: `useXxx()` → `useRepositoryQuery` → `Repository.store`(useSyncExternalStore) ← `DataSource`(mock | supabase). 화면에 보이는 데이터는 **store 에서 읽는다**.
- 그래서 **RSC prefetch 결과는 React Query 캐시에만 들어가고, 화면 데이터로는 쓰이지 않는다.** 대시보드 레이아웃은 클라이언트에서 8개 도메인을 모두 `init()` 한 뒤에 children 을 렌더한다(§2, §4.1).
- **인증 게이트**: `proxy.ts`(서버, `/dashboard/:path*`)와 `app/dashboard/layout.tsx`(클라, guest + live → `/login`) 두 곳이다. RSC fetcher 는 로그인하지 않은 요청에 빈 값을 돌려준다.

## 2. `/dashboard/*` 요청 한 번의 흐름 (live 모드, 데스크톱)

| 단계 | 위치 | 동작 |
|---|---|---|
| 1 | `proxy.ts` | Supabase env 가 있으면 `auth.getUser()` 를 호출한다. 미인증이면 `/login?next=<pathname>` 으로 redirect 하고, 갱신된 쿠키도 redirect 응답에 복사한다 |
| 2 | 라우트 `page.tsx` (RSC) | `prefetch([...])` 가 요청마다 새 `QueryClient` 에서 fetcher 를 실행한 뒤 `dehydrate` 한다 |
| 3 | `app/dashboard/layout.tsx` (`"use client"`) 의 SSR | `readyKey` 초기값이 `null` 이라 `sourceKey` 와 다르다. 그래서 SSR HTML 은 항상 `PageFallback`("불러오는 중…")이고, children 과 HydrationBoundary 는 SSR 되지 않는다 |
| 4 | 같은 레이아웃, 브라우저 | `useAuth()` 가 status 를 정하면 effect 에서 `configureDataSource({ mode, userId })` 를 호출한다. 값이 바뀌었으면 `queryClient.clear()` 후 `getReadyPromise()` 를 기다린다. live + 로그인이면 카테고리 캐시를 로드하고 8개 repo `init()` 을 실행한다. 즉 클라에서 8개 도메인을 다시 조회한다 (`src/data/source/index.ts`) |
| 5 | 레이아웃 | 준비가 끝나면(실패해도 `finally`) children 을 렌더하고, 이때 `HydrationBoundary` 가 RSC 결과를 Query 캐시에 hydrate 한다 |
| 6 | 도메인 훅 | `data` 는 store 스냅샷이다. `useQuery` 는 `queryFn = repo.init()` 의 수명주기만 맡는다 (`staleTime: Infinity`) |

모바일 분기(`tweaks.forceMobile` 또는 `(max-width: 768px)`)에서는 children 대신 `<MobileApp>` 을 렌더한다. 따라서 HydrationBoundary 는 마운트조차 되지 않는다 (`app/dashboard/layout.tsx:162`). MobileApp 내부의 탭과 시트도 같은 도메인 훅을 쓴다.

## 3. 서버 측 — `src/server/` (flat, 12 파일)

### 3.1 공통 파일

| 파일 | 내용 |
|---|---|
| `_session.ts` | `getCurrentUser = cache(async () => …)` 가 `createClient()` 와 `auth.getUser()` 를 실행해 `{ supabase, user }` 를 돌려준다. 한 요청 안의 fetcher 들이 인증 왕복 1회를 공유한다 |
| `keys.ts` | `queryKeys` 9개: `transactions` `events` `memos` `stickyNotes` `checklist` `subscriptions` `pinnedInfo` `dailyLog` `userPlan`. 모두 `["<이름>"]` 형태의 원소 1개짜리 배열 |
| `prefetch.ts` | `prefetch(entries: { key, fn }[])` 는 `new QueryClient()`(라이브러리 기본 옵션)를 만들어 `Promise.all(prefetchQuery)` 후 `dehydrate` 한다 |

- 서버 Supabase 클라이언트는 `src/lib/supabase/server.ts` 다 (`createServerClient` + `cookies()`). env 는 `!` 로 단언할 뿐, 미설정 분기는 없다. RSC 에서 쿠키 set 이 실패하면 무시한다(갱신은 proxy 가 맡는다는 주석이 있다).
- `prefetchQuery` 는 예외를 삼키고, 기본 `dehydrate` 는 `status === "success"` 쿼리만 담는다 (`@tanstack/query-core` 5.100.9 `queryClient.js` / `hydration.js`). 따라서 fetcher 가 throw 해도 페이지는 렌더되고 해당 키만 빠진다.

### 3.2 fetcher와 클라 repo의 조회 비교

| key | 서버 fetcher (`src/server/`) | 테이블 | RSC select · 정렬 | 클라 repo `init()` (`src/data/source/supabase.ts`) | 비로그인 반환값 |
|---|---|---|---|---|---|
| transactions | `fetchTransactions` (`transactions.ts`) | `transactions` | `*, categories(name, color), accounts(name)` · `occurred_at` desc | 동일 | `[]` |
| events | `fetchEvents` (`events.ts`) | `calendar_events` | `*` · `starts_at` asc | 동일 | `[]` |
| memos | `fetchMemos` (`memos.ts`) | `notes` | `*` · `created_at` desc | 동일 | `[]` |
| stickyNotes | `fetchStickyNotes` (`sticky-notes.ts`) | `sticky_notes` | `*` · `created_at` asc | 동일 | `[]` |
| checklist | `fetchChecklist` (`checklist.ts`) | `checklist_items` | `*` · `position` asc | 동일 | `[]` |
| subscriptions | `fetchSubscriptions` (`subscriptions.ts`) | `subscriptions` | `*` · `created_at` **desc** | `*, categories(name, color)` · `next_billing_at` **asc** — **다름** | `[]` |
| pinnedInfo | `fetchPinnedInfo` (`pinned-info.ts`) | `pinned_info` | `*` · `position` asc | 동일 | `[]` |
| dailyLog | `fetchDailyLog` (`daily-log.ts`) | `daily_logs` | `*` · `date` desc | 동일 | `[]` |
| userPlan | `fetchUserPlan` (`plan.ts`) | `profiles` | `plan, plan_updated_at` · `.eq("id", user.id).maybeSingle()` | DataSource 밖. `useUserPlan` 이 같은 조회를 한다 | `DEFAULT_USER_PLAN` (free) |

- fetcher 는 모두 `cache()` 로 감싸져 있고, 클라와 같은 매퍼(`src/data/source/mappers/*`, plan 은 `src/data/plan/types.ts` 의 `parsePlanRow`)로 도메인 타입으로 바꾼다.
- 도메인 fetcher 8개는 `user_id` 필터 없이 RLS 에 의존한다. 정책은 `(select auth.uid()) = user_id` 이고 대상은 10 테이블, profiles 는 `= id` 다 (`supabase/migrations/0006_rls_initplan_fix.sql`). 클라 repo 도 마찬가지로 RLS 에 의존한다. 예외는 `loadCategoryCache` 의 `.eq("user_id")` 와 dailyLog remove 두 곳이다.
- `profiles.plan` 은 결제 webhook 이 service-role 클라이언트로 갱신한다 (`src/lib/payments/plan-sync.ts`). 상세는 이 문서 범위 밖이다.

## 4. 라우트별 prefetch

| 라우트 | `page.tsx` | prefetch 키 | 클라 래퍼 → 화면 | 화면이 쓰는 데이터 훅 |
|---|---|---|---|---|
| `/dashboard` | RSC | transactions, events, stickyNotes, checklist, pinnedInfo, dailyLog (6) | `HomeClient.tsx` → `HomePage` | MoneyFlow `useTransactions` · MiniCalendar `useEvents` · StickyNotes `useStickyNotes` `useDailyLog` `usePinnedInfo` · Checklist `useChecklist` |
| `/dashboard/ledger` | RSC | transactions | `LedgerClient.tsx` → `LedgerPage` | `useTransactions` |
| `/dashboard/txns` | RSC | transactions | `TxnsClient.tsx` → `TxnsPage` (+ `ReceiptUploadModal`) | `useTransactions` |
| `/dashboard/calendar` | RSC | events | `CalendarClient.tsx` → `CalendarPage` | `useEvents` |
| `/dashboard/memo` | RSC | memos | `MemoClient.tsx` → `MemoPage` | `useMemos`, `useMemoFacets` |
| `/dashboard/subs` | RSC | subscriptions | `SubsClient.tsx` → `SubsPage` + `AddSubSheet` | `useSubscriptions` |
| `/dashboard/settings` | RSC | 없음 (`prefetch([])`) | `SettingsClient.tsx` (Suspense) → `SettingsPage` | `sections/Data.tsx`: dailyLog 를 뺀 도메인 훅 7개 · `sections/Account.tsx`: `useUserPlan` |
| `/dashboard/salary` | `"use client"` | — | `SalaryCalcPage` | 없음 |
| `/dashboard/loan`, `/dashboard/cash` | `"use client"` | — | 둘 다 `LoanCalcPage` (`@/screens/loan/LoanSearch`) | 없음 |

라우트와 관계없이 붙는 구독:
- `app/dashboard/layout.tsx` 가 `useTransactions()`·`useEvents()` 를 직접 호출한다 (TxnModal/EventModal 의 저장·삭제용).
- ⌘K `SearchOverlay` 는 열릴 때만 마운트되며 `useTransactions` `useEvents` `useMemos` 를 쓴다.
- `fetchUserPlan` 을 prefetch 하는 라우트는 없다.

### 4.1 prefetch 결과가 실제로 하는 일

- 훅이 돌려주는 `data` 는 `useSyncExternalStore(repo.store.subscribe, repo.store.getSnapshot, …)` 결과다 (`src/data/useRepositoryQuery.ts:53`). 도메인 데이터를 Query 캐시에서 읽는 컴포넌트는 없다. `useRepositoryQuery` 밖에서 `useQuery` 를 쓰는 곳은 `useUserPlan` 뿐이다.
- store 를 채우는 것은 §2 의 4단계 `getReadyPromise()` 다. 라우트가 prefetch 했는지와 관계없이 8개 도메인을 전부 채운다.
- hydrate 된 키는 `staleTime: Infinity` 라 fresh 로 취급된다. 그래서 마운트할 때 `queryFn`(= `repo.init()`)이 다시 돌지 않고 `isLoading`(= `query.isPending`)은 false 다.
- Query 캐시에 아직 없는 키(그 라우트가 prefetch 하지 않은 키 등)는 마운트할 때 `repo.init()` 이 실행된다. Supabase repo 의 `init()` 은 부를 때마다 다시 조회하고, mock 은 store 가 비어 있고 idle 일 때만 시드를 채운다.
- 결론적으로 RSC prefetch 는 지금 첫 화면 데이터를 공급하지 않는다. Query 캐시의 상태(로딩 여부, init 재실행 여부)에만 영향을 준다.

## 5. 클라이언트 3-tier — `src/data/`

```
컴포넌트
 → useXxx()                                   src/data/<domain>.ts  (렌더마다 getDataSource().<domain>)
 → useRepositoryQuery(repo, { queryKey })     src/data/useRepositoryQuery.ts
     ├ data          = useSyncExternalStore(repo.store)
     ├ query         = useQuery({ queryFn: repo.init → snapshot, staleTime: Infinity })
     └ upsert/remove = useMutation(repo.upsert / repo.remove)
                       onSettled: setQueryData(snapshot) + invalidateQueries(key) → init 재실행
 → Repository<T> { store, init, upsert, remove }   src/data/source/types.ts
 → DataSource (repo 8개) = mock | supabase          src/data/source/{index,mock,supabase}.ts
```

### 5.1 파일

| 파일 | 역할 |
|---|---|
| `store.ts` | `createStore<T>()`. frozen 배열 스냅샷과 `Status`(`idle`/`loading`/`success`/`error`)를 두고, `subscribe`/`getSnapshot` 및 명령형 `setAll`/`setStatus`/`upsert`/`remove`/`reset` 을 제공한다 |
| `useRepositoryQuery.ts` | 위 다이어그램. `status`·`error` 도 store 에서 읽는다 |
| `source/types.ts` | `Repository<T>`, `DataSource` (transactions, events, memos, stickyNotes, checklist, subscriptions, pinnedInfo, dailyLog) |
| `source/index.ts` | 모듈 싱글톤 `configureDataSource` / `getDataSource` / `getReadyPromise` / `getCurrentMode` |
| `source/mock.ts` | in-memory repo. `init()` 은 store 가 비어 있고 idle 일 때만 시드를 채운다. 새 id 는 `Date.now()` + 카운터 |
| `source/supabase.ts` | `createSupabaseSource(client, userId)`. `loadCategoryCache` 를 먼저 끝낸 뒤 repo 8개를 만든다 |
| `source/mappers/*.ts` | row ↔ 도메인 매퍼 (도메인 8개). `categories.ts` 는 카테고리 이름 → id 캐시와 미스 시 insert 를 맡는다 |
| `source/db.types.ts` | Supabase 생성 타입 ("do not edit by hand") |
| `source/preferences-remote.ts` | `profiles.preferences` 조회·저장. DataSource 밖 |
| `plan/types.ts`, `plan/useUserPlan.ts` | `UserPlan` 파서(서버·클라 공유)와 순수 `useQuery` 훅. DataSource 밖 |
| `preferences.ts` | `usePreferences()`(Zustand 어댑터), `usePreferencesSync()` |
| `auth.ts` | `useAuth()` |
| `lookups.ts`, `partners.ts` | 정적 상수. Supabase 와 무관 |

### 5.2 DataSource 선택 (`source/index.ts`)

| `configureDataSource` 이후 `getDataSource()` 조건 | 인스턴스 | 시드 |
|---|---|---|
| mode=live · Supabase 설정됨(브라우저) · userId 있음 | 빈 mock placeholder 를 바로 돌려주고, `createSupabaseSource` 가 끝나면 교체한 뒤 repo 8개 `init()` | 없음 |
| mode=mock | mock | 있음 |
| 그 외 (live 인데 미설정, 또는 비로그인) | mock | 없음 (빈 상태) |

- 모듈 초기값은 `_mode = "mock"`, `_userId = null` 이다.
- `configureDataSource` 는 변화를 감지하면 인스턴스와 initPromise 를 버리고 카테고리 캐시를 비운 뒤 `true` 를 돌려준다. 그러면 레이아웃이 `queryClient.clear()` 를 호출한다.
- `configureDataSource` 를 호출하는 곳은 `app/dashboard/layout.tsx:106` 한 곳뿐이다.

### 5.3 Supabase repo의 쓰기 규칙 (`source/supabase.ts`)

| 도메인 | upsert | remove |
|---|---|---|
| transactions | `resolveCategoryId(income/expense)` → `TxnMap.toRow` → upsert + 조인 select | `.eq("id")` |
| subscriptions | `resolveCategoryId("subscription")` → upsert + 조인 select | `.eq("id")` |
| dailyLog | `onConflict: "user_id,date"` (unique 는 `0003_records.sql`). 도메인 id 가 날짜다 | `.eq("user_id").eq("date")` |
| 나머지 5개 | 공통 `makeRepo`: `toRow` → upsert → `select("*").single()` | `.eq("id")` |

### 5.4 도메인 훅

| 훅 | 파일 | queryKey | 낙관적 업데이트 | 비고 |
|---|---|---|---|---|
| `useTransactions(filter?)` | `transactions.ts` | `["transactions"]` 리터럴 | 있음: 기존 id upsert 병합·remove, 실패 시 롤백 | month/type/cat 필터, `all` 동봉 |
| `useEvents()`, `useEventsByDate(date)` | `events.ts` | `["events"]` 리터럴 | 있음 | |
| `useChecklist()` | `checklist.ts` | `["checklist"]` 리터럴 | 있음 | |
| `useMemos(folder?)`, `useMemoFacets()` | `memos.ts` | `["memos"]` 리터럴 | 없음 | `folder === "trash"` 면 항상 `[]` |
| `useStickyNotes()` | `sticky-notes.ts` | `["stickyNotes"]` 리터럴 | 없음 | id 오름차순 정렬, 새 메모는 3개까지만 (`MAX_STICKY`) |
| `useSubscriptions(status?)` | `subscriptions.ts` | `["subscriptions"]` 리터럴 | 없음 | `usage` 는 항상 정적 `SUBSCRIPTION_USAGE_SEEDS` |
| `usePinnedInfo()` | `pinned-info.ts` | `["pinnedInfo"]` 리터럴 | 없음 | |
| `useDailyLog(date?)` | `daily-log.ts` | `["dailyLog"]` 리터럴 | 없음 | 날짜당 1행, `setOneLine`/`setMood` |
| `useUserPlan()` | `plan/useUserPlan.ts` | `queryKeys.userPlan` (import) | — | 순수 `useQuery`, staleTime 5분. `NEXT_PUBLIC_SUPABASE_URL`/`ANON_KEY` 가 둘 다 있을 때만 enabled |

도메인 훅 8종은 `src/server/keys.ts` 를 import 하지 않고 키를 리터럴로 다시 적는다. 현재 값은 서로 일치한다. `keys.ts` 를 import 하는 클라 코드는 `useUserPlan.ts` 와 `src/components/UpgradeReturnWatcher.tsx` 뿐이다.

### 5.5 Supabase 클라이언트 4종

| 파일 | 생성 방식 | env | 사용처 |
|---|---|---|---|
| `src/lib/supabase/index.ts` | 모듈 로드 때 `createBrowserClient`. 브라우저가 아니거나 미설정이면 `null` | `NEXT_PUBLIC_*`, 없으면 `VITE_*` | `data/source/index.ts`, `data/auth.ts`, `data/source/preferences-remote.ts`, `lib/auth/hasPassword.ts` |
| `src/lib/supabase/client.ts` | 호출마다 `createBrowserClient` | `NEXT_PUBLIC_*` | `data/plan/useUserPlan.ts` |
| `src/lib/supabase/server.ts` | `createServerClient` + `cookies()` | `NEXT_PUBLIC_*` | `server/_session.ts`, `app/auth/callback/route.ts`, `app/(auth)/_actions.ts`, `app/api/checkout/route.ts` |
| `src/lib/supabase/admin.ts` | service role, `server-only` | `SUPABASE_SERVICE_ROLE_KEY` | `lib/payments/plan-sync.ts`, `lib/webhooks/dedup.ts` |

## 6. QueryClient · Provider · Zustand

| 항목 | 위치 | 내용 |
|---|---|---|
| 클라 QueryClient | `src/lib/query-client.ts` | 모듈 싱글톤. queries 는 staleTime 30s, gcTime 5분, retry 1, refetchOnWindowFocus false, mutations 는 retry 0. 도메인 훅은 staleTime 을 Infinity 로 덮어쓴다 |
| Provider | `src/lib/providers.tsx` | `QueryClientProvider(queryClient)` + `SentryUser`, production 이 아니면 Devtools 도 붙는다. `app/layout.tsx` 가 감싼다 |
| RSC QueryClient | `src/server/prefetch.ts` | `prefetch()` 호출마다 새로 만든다 |
| 캐시 비우기 | `app/dashboard/layout.tsx:107` | `configureDataSource` 가 변화를 보고하면 `queryClient.clear()` (로그인·로그아웃·모드 전환) |
| userPlan 무효화 | `src/components/UpgradeReturnWatcher.tsx` | `?upgraded=1` 로 돌아오면 `invalidateQueries(queryKeys.userPlan)` 후 파라미터를 지운다 |

| Zustand store (`src/store/`) | persist | 역할 |
|---|---|---|
| `useDataModeStore` (`dataMode.ts`) | 안 함. 부팅할 때마다 `live` | live/mock 전환. `mock` 으로 바꾸는 곳은 레이아웃의 개발용 TweaksPanel 뿐이고, 레이아웃은 이를 `NODE_ENV !== "production"` 일 때만 마운트한다. `DemoBanner` 는 mock → live 전환만 한다 |
| `useModalStore` (`modal.ts`) | 안 함 | txn/event 모달 상태 |
| `usePreferencesStore` (`preferences.ts`) | localStorage `dayflow.preferences` | Tweaks. 바뀔 때마다 부모 창에 postMessage 를 보낸다 |

환경설정 원격 동기화는 레이아웃의 `usePreferencesSync(userId, authed)` 가 `profiles.preferences` 와 맞춘다 (`0009_profiles_preferences.sql`).
- 로그인 시 서버 값을 우선 머지한다. 서버가 비어 있으면 로컬 값을 push 한다.
- 이후 변경은 600ms debounce 후 push 한다.
- `authed`, `forceMobile`, `authPreview` 키는 동기화에서 뺀다.

## 7. 인증 게이트

| 층 | 위치 | 조건 → 동작 |
|---|---|---|
| 서버 proxy | `proxy.ts` (matcher `["/dashboard/:path*"]`) | env 미설정 → 통과. `getUser()` 미인증 → `/login?next=<pathname>`. 데이터 모드는 보지 않는다 |
| RSC fetcher | `src/server/_session.ts` | user 가 없으면 `[]` 또는 free |
| 대시보드 레이아웃 | `app/dashboard/layout.tsx:148-156` | status `unknown` 이거나 데이터 소스가 준비 전 → `PageFallback`. `guest` + `live` → `router.replace("/login")` (next 없음). mock 은 통과 |
| 랜딩 | `app/page.tsx` | `authed` 이거나 mock → `/dashboard` |
| 로그인 | `app/(auth)/login/page.tsx` | `authed` → `next` 파라미터, 없으면 `/dashboard` |
| OAuth 콜백 | `app/auth/callback/route.ts` | `exchangeCodeForSession`. `next` 는 `/` 로 시작하고 `//` 가 아닐 때만 쓴다 |

- `useAuth()` (`src/data/auth.ts`): Supabase 가 설정돼 있으면 초기 status 는 `unknown` 이고, `getSession()` 과 `onAuthStateChange` 로 `authed`/`guest` 를 정한다. 미설정이면 localStorage `dayflow.auth.mock` 기반 mock 인증을 쓴다.
- proxy 는 데이터 모드를 모른다. env 가 설정된 환경에서는 비로그인 `/dashboard` 요청이 mock 여부와 관계없이 `/login` 으로 간다.
- 로그아웃하면 레이아웃 effect 가 `configureDataSource({ mode, userId: null })` 을 호출하고, 변화가 감지되므로 `queryClient.clear()` 가 실행된다.
- Server Actions (`app/(auth)/_actions.ts`: `signInAction`/`signUpAction`/`sendPasswordResetAction`/`signOutAction`, `revalidatePath("/", "layout")`)는 정의만 있고 import 하는 곳이 없다. 인증 화면(`src/screens/auth/*`)은 `useAuth()` 의 클라 메서드를 쓴다. 참고로 `signInAction` 의 `next` 검사는 `startsWith("/")` 뿐이라 콜백의 검사와 다르다.

## 8. 소스 대조로 확인된 불일치·주의

| 항목 | 근거 |
|---|---|
| subscriptions 의 RSC 조회는 categories 를 조인하지 않는다. 그래서 RSC 결과의 `cat` 은 매퍼 fallback 인 `"기타"`, `color` 는 undefined 다. 정렬도 클라와 다르다 | `src/server/subscriptions.ts`, `src/data/source/supabase.ts`, `mappers/subscriptions.ts` |
| events·checklist 매퍼는 로컬 시간대 기준으로 변환한다 (`toLocalYmd`/`toLocalHm`, `getHours`). RSC 에서 실행되면 서버 TZ 기준이 되는데, 배포 서버 TZ 는 저장소에서 확인할 수 없다. 지금은 RSC 결과가 화면에 쓰이지 않아 드러나지 않는다 | `mappers/events.ts`, `mappers/checklist.ts`, `src/lib/date.ts` |
| 주석에는 "memos / subscriptions 는 client-side 진입 시 lazy fetch" 라고 적혀 있다. 실제로는 레이아웃의 `getReadyPromise()` 가 8개 도메인을 미리 init 한다 | `app/dashboard/page.tsx:14` |
| 주석에는 "이 스프린트에서는 UI 미적용" 이라고 적혀 있다. 실제로는 `screens/settings/sections/Account.tsx` 와 `screens/mobile/screens/Profile.tsx` 가 이 훅을 쓴다 | `src/data/plan/useUserPlan.ts:6` |
| 헤더 주석은 "Phase 3 에서 RSC + HydrationBoundary 도입 시 …" 라고 적혀 있다. 이미 도입됐고 레이아웃은 여전히 클라 전용이다 | `app/dashboard/layout.tsx:1-6` |
| 생성 타입에 `profiles.preferences`(0009), `profiles.plan`·`plan_updated_at`(0011), `webhook_events`(0012)가 없다 | `src/data/source/db.types.ts` |
| `profiles` 테이블 생성 DDL 은 저장소 migrations 에 없다. migrations 는 0003 부터 있고, profiles 는 0004 의 `handle_new_user` 와 0006·0009·0011 에서만 나온다 | `supabase/migrations/` |

## 9. 남은 일 (근거 있는 것만)

| 항목 | 근거 |
|---|---|
| 도메인 훅을 Query 캐시 기반으로 단순화하고 자체 store 패턴을 걷어낸다. 지금은 RSC prefetch 가 첫 화면 데이터가 아니고, 클라가 8개 도메인을 다시 조회한다 | 이전 문서(2026-05-08)의 목표: "Phase 5 에서 store→pure RQ 로 단순화", 종료 기준 "8개 도메인 훅 모두 `useQuery` 패턴"·"첫 진입 시 fetch waterfall 없음"·"자체 store 패턴 제거(선택)". 소스에는 반영되지 않았다 (§4.1) |
| `fetchUserPlan` 을 대시보드 prefetch 에 연결 | `src/server/plan.ts:1`, `src/data/plan/useUserPlan.ts:4` 주석 |
| 브라우저 Supabase 클라이언트 일원화 (`lib/supabase/index.ts` 레거시 경로 정리) | `src/lib/supabase/index.ts:9-10` 주석 "일원화될 예정", 이전 문서 "Phase 5 에서 제거" |
| 인증 Server Actions 를 폼에 연결 | `app/(auth)/_actions.ts` 의 호출부가 0곳. 이전 문서 "Server Action 미적용" |
| mutation 후 RSC 캐시 무효화 (`revalidateTag` 등) | 이전 문서의 결정 필요 항목. 소스에 `revalidateTag` 사용처가 없다 |
| Supabase realtime 구독 | 이전 문서 인계 노트. 소스에는 채널 코드가 없고, `src/data/store.ts` 주석에 확장 지점만 적혀 있다 |
| 구독 사용량(`usage`) 실데이터화 | `src/data/subscriptions.ts:252` "Static-for-now; supabase swap point" |
| 체크리스트 `due_at` 쓰기 | `src/data/source/mappers/checklist.ts:40` "별도 시간 picker로 처리 예정" |
| `profiles.plan_updated_at` 컬럼 코멘트 갱신 마이그레이션 | `src/data/plan/types.ts:16-17` |

## 10. 이전 기록

이전 문서(2026-05-08 작성·갱신)에서 소스로는 재현할 수 없지만 아직 유효한 내용만 옮겼다.

| 날짜 | 내용 |
|---|---|
| 2026-05-08 | 원칙: DataSource 추상(`getDataSource()` 시그니처, `Repository<T>` 인터페이스)은 "마이그레이션의 핵심 자산"이므로 깨지 않는다. 현재 소스도 유지하고 있다 |
| 2026-05-08 | 원칙: mock 모드는 클라 전용이다. RSC 는 항상 live(Supabase)이고 비로그인이면 빈 결과다. 현재 소스와 일치한다 |
| 2026-05-08 | 결정: RSC fetcher 캐시는 `unstable_cache`(지속) 대신 `cache()`(request-scoped). 이유는 "로그인 사용자별이라". 현재 소스는 `cache()` 를 쓴다 |
| 2026-05-08 | 설계 메모: realtime 은 클라 전용으로 한다. RSC 가 초기값을 채우고 클라가 채널을 열어 갱신한다 (미구현) |
| 2026-05-08 | 완료 기록: "빌드 ƒ Dynamic 표기" 확인. 이번 재작성에서는 빌드를 돌리지 않아 다시 확인하지 않았다 |

경로 변경 이력 (git log):

| 커밋 | 날짜 | 변경 |
|---|---|---|
| `cd1c734` | 2026-05-09 | `src/server/queries/*` → `src/server/*` 평탄화 |
| `48c84b6` | 2026-05-09 | `middleware.ts` → `proxy.ts` (Next 16 컨벤션) |
| `2b76c2d` | 2026-06-13 | settings: 클라 전용 → RSC `page.tsx` + `prefetch([])` + `SettingsClient.tsx` |
| `41a3894` | 2026-07-11 | `src/server/plan.ts`, `queryKeys.userPlan`, `src/data/plan/*`, `0011_profiles_plan.sql` 추가 |

## 11. 저장소만으로 확인할 수 없는 것

- 운영 Supabase 에 `supabase/migrations/0003`~`0012` 가 적용됐는지, RLS 가 실제로 켜져 있는지
- 배포 환경의 `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` 설정 여부와 값
- 배포 서버의 TZ (§8 매퍼 항목)
- 빌드 결과에서 각 라우트가 어떤 렌더 방식으로 표기되는지 (빌드를 실행하지 않음)
- `profiles` 테이블의 원본 DDL
