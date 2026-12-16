# Supabase 백엔드 — 현재 상태와 남은 일
> 전면 재작성: 2026-12-14 · 기준: 소스 코드 (커밋 33a7cf4 + 작업 브랜치)
>
> 스키마(테이블·컬럼·RLS·트리거·인덱스), Edge Function, 인증 흐름, 플랜/웹훅이 저장소에 어떻게 구현돼 있는지와 남은 일을 정리한 참조 문서다. 스키마를 바꾸거나 운영 DB 와 대조할 때 여기서 시작한다.

- 모든 서술은 저장소 파일 기준이다. 운영 DB 에 무엇이 적용됐는지, 대시보드 설정, 배포 환경 변수 값은 **저장소에서 확인 불가**이고, 해당하는 곳에 그렇게 적었다.
- `docs/supabase-e2e-checklist.md`의 2026-05-07 운영 기록을 인용한 부분은 당시 상태를 설명한다.

---

## 1. 요약

| 항목 | 현재 (파일 기준) |
| --- | --- |
| 마이그레이션 | `supabase/migrations/0003` ~ `0012` 10개. 0001·0002 는 git 이력에 없음 (§2.1) |
| public 테이블 | 12개: `profiles`(DDL 이 저장소 밖), 도메인 10개, `webhook_events` |
| RLS | 도메인 10개와 `webhook_events` 는 마이그레이션에서 활성화. `profiles` 는 정책만 0006 에서 재생성(활성화 문은 저장소 밖) |
| 함수·트리거 | `handle_new_user` v2(0004), `set_updated_at` 트리거 3개. View·RPC 없음 |
| Edge Function | `delete-account` 1개 (README 기준 수동 배포) |
| 인증 | 이메일/비밀번호 + Google OAuth(PKCE). `proxy.ts` 가 `/dashboard/*` 보호 |
| 결제 | LemonSqueezy 체크아웃 + 웹훅 → `profiles.plan`. Toss 는 웹훅 수신부만 있음(stub) |
| 생성 타입 | `src/data/source/db.types.ts` — 0009·0011·0012 반영 |

---

## 2. 마이그레이션

| 파일 | 내용 | 커밋 |
| --- | --- | --- |
| `0003_records.sql` | sticky_notes, notes, checklist_items, daily_logs, pinned_info 생성 + RLS 4정책 + updated_at 트리거 3개 | bad6f91 (2026-05-06) |
| `0004_finance_calendar.sql` | accounts, categories, transactions, subscriptions, calendar_events 생성 + RLS + `handle_new_user` 교체(카테고리 21개 시드) | 6212837 (2026-05-06) |
| `0005_schema_alignment.sql` | `notes.folder`, `notes.starred`, `sticky_notes.emoji`, `transactions.description` 추가 | a5f2399 (2026-05-06) |
| `0006_rls_initplan_fix.sql` | profiles + 도메인 10개 정책을 `(select auth.uid())` 형태로 재생성 | 6cba5eb (2026-05-07) |
| `0007_fk_indexes.sql` | FK 단독 인덱스 5개 | 6cba5eb (2026-05-07) |
| `0008_checklist_completed_at.sql` | `checklist_items.completed_at` 추가, `done = true` 행은 `created_at` 으로 backfill | 1158ea1 (2026-05-09) |
| `0009_profiles_preferences.sql` | `profiles.preferences jsonb not null default '{}'` | 301f281 (2026-06-12) |
| `0010_calendar_event_details.sql` | `calendar_events.cat`, `place`, `alarm` 추가 | 2400889 (2026-07-04) |
| `0011_profiles_plan.sql` | `profiles.plan`(free/pro check) + `plan_updated_at` | 41a3894 (2026-07-11) |
| `0012_webhook_events.sql` | `webhook_events` 테이블 (결제 웹훅 멱등 키) | 3fcb458 (2026-09-10) |

### 2.1 0001·0002 의 행방

- `git log --all -- supabase/migrations` 에 0001·0002 파일은 한 번도 나오지 않는다. 첫 마이그레이션 커밋은 bad6f91(0003)이다.
- 이 문서의 이전 판(2026-05-06)은 `0001_init_profiles.sql` 부터 시작하는 파일 구성을 **제안**만 했다.
- 0003 이후 파일은 아래 객체가 이미 있다고 가정한다. 이 객체들은 저장소 밖에서 만들어졌고, 정의(DDL)는 저장소에서 확인 불가.

| 객체 | 이 객체를 전제하는 곳 |
| --- | --- |
| `public.profiles` 테이블 | 0004 `handle_new_user` 의 insert, 0006 정책 재생성, 0009·0011 컬럼 추가 |
| `public.set_updated_at()` 함수 | 0003 의 트리거 3개 |
| `handle_new_user` v1 과 이를 부르는 `auth.users` 트리거 | 0004 는 `create or replace function` 만 한다 (트리거 생성문 없음) |
| profiles 최초 정책 | 0006 이 `drop policy if exists profiles_*_own` 후 재생성 |
| profiles RLS 활성화 | `enable row level security` 문이 저장소에 없음 |

- 간접 근거: `db.types.ts` 머리말에 `mcp__supabase__generate_typescript_types` 로 재생성한다고 적혀 있고, 이 파일에 profiles 행 타입이 들어 있다. `docs/supabase-e2e-checklist.md`(2026-05-07)는 "handle_new_user v1 (profiles 만 insert)" 시절의 가입자를 언급한다. 이 객체들이 0001·0002 라는 이름으로 적용됐는지, 무엇이 들어 있었는지는 확인 불가.

---

## 3. 테이블

**도메인 10개 공통 컬럼**: `id uuid primary key default gen_random_uuid()`, `user_id uuid not null references auth.users(id) on delete cascade`, `created_at timestamptz not null default now()` (categories 는 `created_at` 없음). 도메인 테이블 FK 는 `profiles` 가 아니라 `auth.users` 를 가리킨다. 아래 표에는 공통 컬럼을 뺐다. `updated_at` 은 `timestamptz not null default now()` 이고 트리거로 갱신한다.

### 3.1 profiles — DDL 저장소 밖

| 컬럼 | 타입·제약 | 근거 |
| --- | --- | --- |
| `id` | uuid. 정책이 `auth.uid() = id` 로 비교 | `db.types.ts`, 0006 |
| `display_name` | text null | `db.types.ts` |
| `avatar_url` | text null | `db.types.ts` |
| `timezone` | text not null | `db.types.ts` |
| `theme` | text not null | `db.types.ts` |
| `created_at`, `updated_at` | timestamptz not null | `db.types.ts` |
| `preferences` | jsonb not null default `'{}'` | 0009 |
| `plan` | text not null default `'free'`, 제약 `profiles_plan_check`: `plan in ('free','pro')` | 0011 |
| `plan_updated_at` | timestamptz null | 0011 |

- `timezone`·`theme`·`avatar_url` 의 기본값·제약과 `auth.users` FK·cascade 여부는 확인 불가.
- 앱이 쓰는 컬럼은 다음과 같다. `display_name`: `updateDisplayName` 이 auth metadata 와 함께 update(`src/data/auth.ts`). `preferences`: `src/data/source/preferences-remote.ts`. `plan`·`plan_updated_at`: 읽기는 `src/data/plan/useUserPlan.ts`, 쓰기는 `src/lib/payments/plan-sync.ts`.
- `avatar_url`·`timezone`·`theme` 를 읽거나 쓰는 코드는 없다. 아바타는 auth `user_metadata` 에서 읽는다.
- 0011 주석: 티어를 늘리면 `profiles_plan_check` 를 다시 만드는 1줄짜리 마이그레이션으로 처리한다.

### 3.2 기록 도메인 (0003 · 0005 · 0008)

| 테이블 | 컬럼 (공통 제외) | 매퍼 |
| --- | --- | --- |
| `sticky_notes` | `color` text not null check (yellow, pink, blue) · `title` text · `body` text · `position` int not null default 0 · `updated_at` · `emoji` text (0005) | `mappers/sticky-notes.ts` |
| `notes` | `title` text · `body` text · `tags` text[] not null default `'{}'` · `pinned` bool not null default false · `updated_at` · `folder` text (0005) · `starred` bool not null default false (0005) | `mappers/memos.ts` |
| `checklist_items` | `content` text not null · `done` bool not null default false · `due_at` timestamptz · `date` date not null default current_date · `position` int not null default 0 · `completed_at` timestamptz (0008) | `mappers/checklist.ts` |
| `daily_logs` | `date` date not null · `mood` text check (happy, calm, sleepy, fire, tired, sad) · `one_line` text · `updated_at` · unique (user_id, date) | `mappers/daily-log.ts` |
| `pinned_info` | `label` text not null · `value` text not null · `category` text · `is_secret` bool not null default false · `position` int not null default 0 | `mappers/pinned-info.ts` |

### 3.3 가계·일정 도메인 (0004 · 0005 · 0010)

| 테이블 | 컬럼 (공통 제외) | 매퍼 |
| --- | --- | --- |
| `accounts` | `name` text not null · `type` text check (cash, bank, card, savings, invest) · `balance` numeric(14,2) not null default 0 · `currency` text not null default 'KRW' · `archived` bool not null default false | 없음. transactions 조회 때 `accounts(name)` 조인에만 쓰임 |
| `categories` | `name` text not null · `kind` text not null check (income, expense, subscription) · `icon` text · `color` text · `parent_id` → categories(id) on delete set null · `position` int not null default 0 · unique (user_id, kind, name) · **created_at 없음** | `mappers/categories.ts` (캐시 + lazy-create) |
| `transactions` | `account_id` → accounts on delete set null · `category_id` → categories on delete set null · `kind` text not null check (income, expense, transfer) · `amount` numeric(14,2) not null · `memo` text · `occurred_at` timestamptz not null default now() · `description` text (0005) | `mappers/transactions.ts` |
| `subscriptions` | `name` text not null · `amount` numeric(14,2) not null · `cycle` text not null check (monthly, yearly, weekly) · `next_billing_at` date not null · `account_id` → accounts set null · `category_id` → categories set null · `active` bool not null default true | `mappers/subscriptions.ts` |
| `calendar_events` | `title` text not null · `description` text · `starts_at` timestamptz not null · `ends_at` timestamptz · `all_day` bool not null default false · `color` text · `recurrence_rule` text · `cat` text · `place` text · `alarm` integer (cat·place·alarm 은 0010) | `mappers/events.ts` |

- 0010 컬럼 코멘트: `cat` = 일정 카테고리(업무/개인/운동/금융/기타), `alarm` = 분 단위(null 이면 알림 없음).
- `recurrence_rule` 에는 RRULE 이 아니라 도메인 문자열 `매일`·`매주`·`매월` 이 들어간다 (`mappers/events.ts`, `src/types.ts` 의 `EventRepeat`).

### 3.4 webhook_events (0012)

| 컬럼 | 타입·제약 |
| --- | --- |
| `provider` | text not null, check (`lemonsqueezy`, `toss`) |
| `event_id` | text not null. 결제사가 준 id, 없으면 raw body 의 `sha256:<hex>` |
| `event_type` | text. 진단용이고 멱등 판정에는 쓰지 않음 |
| `received_at` | timestamptz not null default now(). 선점 시각이자 보존 정리 기준 |

PK 는 (provider, event_id) 이다. 결제사마다 id 체계가 달라서 복합키로 잡았다(0012 주석). 사용자 FK 가 없어서 회원 탈퇴 cascade 대상이 아니다.

---

## 4. RLS

| 대상 | 정책 | 조건 | 근거 |
| --- | --- | --- | --- |
| 도메인 10개 | `"select own"` · `"insert own"` · `"update own"` · `"delete own"` | `(select auth.uid()) = user_id` (update 는 using + with check) | 0003·0004 에서 생성 → 0006 에서 재생성 |
| `profiles` | `profiles_select_own` · `_insert_own` · `_update_own` · `_delete_own` | `(select auth.uid()) = id` | 0006 |
| `webhook_events` | 없음 (RLS 만 활성) | anon·authenticated 는 전부 막히고 service-role 만 우회 | 0012 |

- 0006 은 Supabase advisor 의 `auth_rls_initplan` 경고 대응이다. `auth.uid()` 를 `(select …)` 로 감싸면 행마다 다시 평가하지 않고 initPlan 으로 한 번만 평가한다. 파일 기준 정책 수는 profiles 4 + 도메인 10 × 4 = 44개다. 0006 주석의 "도메인 테이블 9개"는 실제 배열(10개)과 다르다.
- 정책은 모두 행 단위다. 마이그레이션에는 컬럼 단위 제한(GRANT/REVOKE, 트리거)이 없다 → §12-1.

---

## 5. 함수 · 트리거

| 이름 | 정의 | 근거 |
| --- | --- | --- |
| `public.handle_new_user()` | plpgsql, `security definer`, `set search_path = public`. `profiles(id, display_name)` insert. display_name 은 `raw_user_meta_data->>'display_name'`, 없으면 이메일 `@` 앞부분. 이어서 categories 21개 시드 | 0004 (v2) |
| `auth.users` insert 트리거 | `handle_new_user` 를 호출. 이름과 존재 여부는 확인 불가 | — |
| `public.set_updated_at()` | 정의가 저장소 밖에 있음 | 0003 이 참조 |
| `trg_sticky_notes_updated` · `trg_notes_updated` · `trg_daily_logs_updated` | before update, `set_updated_at()` 실행 | 0003 |

가입 시 시드되는 카테고리 (0004):

| kind | 개수 | 이름 (position 순) |
| --- | --- | --- |
| income | 3 | 급여, 부수입, 환불 |
| expense | 10 | 식비, 외식, 주거, 교통, 쇼핑, 여가, 구독, 건강, 도서, 기타 |
| subscription | 8 | 업무 도구, 엔터테인먼트, 음악, 클라우드, 쇼핑, 독서, 건강, 기타 |

- View·RPC 함수는 없다. `db.types.ts` 의 Views/Functions 가 비어 있고 코드에 `.rpc(` 호출이 없다.
- updated_at 트리거는 위 3개뿐이다. profiles.updated_at 트리거가 있는지는 확인 불가.

---

## 6. 인덱스

마이그레이션에 명시된 인덱스는 16개다. 아래 표에는 PK·unique 제약 인덱스도 함께 적었다.

| 테이블 | 인덱스 | 출처 |
| --- | --- | --- |
| sticky_notes | `sticky_notes_user_id_idx` (user_id) | 0003 |
| notes | `notes_user_created_idx` (user_id, created_at desc) | 0003 |
| checklist_items | `checklist_items_user_date_idx` (user_id, date) | 0003 |
| pinned_info | `pinned_info_user_id_idx` (user_id) | 0003 |
| daily_logs | unique (user_id, date) 제약. dailyLog upsert 의 onConflict 대상 | 0003 |
| accounts | `accounts_user_id_idx` (user_id) | 0004 |
| categories | `categories_user_kind_idx` (user_id, kind) · unique (user_id, kind, name) · `categories_parent_id_idx` (parent_id) | 0004 · 0007 |
| transactions | `transactions_user_occurred_idx` (user_id, occurred_at desc) · `transactions_user_category_idx` (user_id, category_id) · `transactions_account_id_idx` · `transactions_category_id_idx` | 0004 · 0007 |
| subscriptions | `subscriptions_user_billing_idx` (user_id, next_billing_at) · `subscriptions_account_id_idx` · `subscriptions_category_id_idx` | 0004 · 0007 |
| calendar_events | `calendar_events_user_starts_idx` (user_id, starts_at) | 0004 |
| webhook_events | PK (provider, event_id) · `webhook_events_received_at_idx` (received_at, 보존 정리용) | 0012 |

0007 주석: `(user_id, category_id)` 처럼 user_id 가 앞에 오는 복합 인덱스는 FK 단독 조회에 쓰이지 않는다. 그래서 advisor `unindexed_foreign_keys` 대응으로 단독 인덱스를 따로 추가했다.

---

## 7. Edge Function — `delete-account`

| 항목 | 내용 |
| --- | --- |
| 위치 | `supabase/functions/delete-account/index.ts` (Deno, `esm.sh/@supabase/supabase-js@2`) |
| 호출 | `useAuth().deleteAccount()` → `supabase.functions.invoke("delete-account", { method: "POST" })` → 성공하면 `signOut` (`src/data/auth.ts`) |
| 동작 | Bearer 토큰으로 anon 클라이언트 `auth.getUser()` → service_role 클라이언트 `auth.admin.deleteUser(user.id)` |
| 응답 | OPTIONS → `ok` · POST 외 405 · 토큰 없음/무효 401 · env 누락 500 `server not configured` · 삭제 실패 500 · 성공 200 `{ ok: true }` |
| CORS | `Access-Control-Allow-Origin: *`, POST·OPTIONS |
| env | `SUPABASE_URL`·`SUPABASE_ANON_KEY`·`SUPABASE_SERVICE_ROLE_KEY`. 기존 README(2026-06-12)의 기록: 앞의 둘은 플랫폼이 기본 주입하고 service role 만 `supabase secrets set` 으로 넣는다. 현재 README 는 주입 방식을 "저장소에서 확인 불가"로 적고, 위 내용은 기존 README 의 기록으로만 인용한다 |
| 데이터 정리 | 도메인 10개는 `auth.users` FK `on delete cascade` 로 함께 지워진다(0003·0004). profiles cascade 는 DDL 이 없어 확인 불가 |
| 본인 확인 | 함수는 토큰만 검증한다. `src/screens/settings/DeleteAccountModal.tsx` 의 확인 단계: 이메일/비번 유저는 경고 + "삭제" 입력 + 비번 재인증, OAuth 전용 유저(identities 에 `email` 없음 — `src/lib/auth/hasPassword.ts`)는 재인증 없이 경고 + "삭제" 입력 |
| 배포 | 수동 `supabase functions deploy delete-account`. 현재 README 는 이 절차를 기존 README(2026-06-12)의 기록으로 옮겼고, 저장소에 배포 스크립트·CI·`supabase/config.toml` 이 없다고 적는다. 실제 배포 여부는 확인 불가 |

---

## 8. 인증

### 8.1 Supabase 클라이언트 (`src/lib/supabase/`)

| 파일 | 생성 방식 | env | 사용처 |
| --- | --- | --- | --- |
| `index.ts` | `@supabase/ssr` `createBrowserClient`. 브라우저에서만 만들고 env 가 없으면 `null`. `isSupabaseConfigured` 도 export | `NEXT_PUBLIC_*`, 없으면 `VITE_*`. 단 `VITE_*` 는 브라우저 번들에 주입되지 않아 폴백은 서버 렌더에서만 읽힌다 (§12-8) | useAuth, DataSource, preferences-remote, hasPassword |
| `client.ts` | `createBrowserClient` 팩토리 | `NEXT_PUBLIC_*` | useUserPlan |
| `server.ts` | `createServerClient` + `next/headers` 쿠키 | `NEXT_PUBLIC_*` | `app/auth/callback`, `app/(auth)/_actions.ts`, `/api/checkout` |
| `admin.ts` | supabase-js `createClient`(service_role). `server-only` 이고 세션을 저장하지 않음 | `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` | `src/lib/webhooks/dedup.ts`, `src/lib/payments/plan-sync.ts` |

`index.ts` 주석은 이 파일을 레거시 경로로 두고 client/server 로 "일원화될 예정"이라고 적고 있다.

### 8.2 흐름

| 흐름 | 경로 | 비고 |
| --- | --- | --- |
| 가입 | `useAuth.signUp` → `auth.signUp` (이름은 `display_name` metadata 로 전달) → `handle_new_user` 가 profiles + categories 생성 | 세션이 없으면 `needsEmailConfirmation`. 확인 메일 링크가 어디로 가는지는 대시보드 설정이라 확인 불가 |
| 이메일 로그인 | `useAuth.signIn` → `signInWithPassword` | 에러는 `translateError` 로 한국어 변환 |
| Google OAuth | `useAuth.signInWithGoogle(next)` → `signInWithOAuth` (`redirectTo` = `/auth/callback?next=…`, `prompt=select_account`) → `app/auth/callback/route.ts` 가 `exchangeCodeForSession` 후 next 로 이동 | next 는 `/` 로 시작하고 `//` 로 시작하지 않을 때만 허용(아니면 `/dashboard`). code 가 없으면 `/login?error=oauth_missing_code`, 교환이 실패하면 `/login?error=oauth&msg=…` |
| 보호 라우트 | `proxy.ts`, matcher `/dashboard/:path*`. `getUser()` 로 세션을 갱신하고 미인증이면 `/login?next=<pathname>` (갱신된 쿠키를 redirect 응답에도 복사) | `NEXT_PUBLIC_*` 가 없으면 통과 |
| 세션 구독 | `useAuth`: `getSession` + `onAuthStateChange` → status `unknown`/`authed`/`guest` | 이름은 metadata `display_name` → `full_name` → `name`, 아바타는 `avatar_url` → `picture` 순서로 찾음 |
| 표시 이름 변경 | `updateUser({ data: { display_name } })` + `profiles.display_name` update | 트리거가 INSERT 전용이라 클라이언트가 직접 동기화 (코드 주석) |
| 비밀번호 변경 (데스크톱) | `Security.tsx`: `reauthenticate`(현재 비번으로 `signInWithPassword`) → `updateUser({ password })` | OAuth 전용이면 폼 잠금 |
| 재설정 메일 | `useAuth.sendPasswordReset` → `resetPasswordForEmail(redirectTo = origin)` | 호출하는 곳: `MobileForgot.tsx`, `ChangePasswordSheet.tsx`. 링크로 돌아온 뒤 새 비밀번호를 받는 처리가 없음 → §13 |
| 탈퇴 | §7 | |
| Server Actions | `app/(auth)/_actions.ts`: `signInAction`·`signUpAction`·`sendPasswordResetAction`·`signOutAction` | 호출부 없음 (grep 0건) |

Supabase env 가 비어 있으면 `useAuth` 는 localStorage(`dayflow.auth.mock`) mock 으로 동작한다.

---

## 9. 앱 ↔ DB 데이터 경로

### 9.1 경로

- `app/dashboard/layout.tsx`가 세션을 확인한 뒤 사용자와 모드에 맞는 클라이언트 데이터 소스를 초기화한다. live 모드에서는 사용자 카테고리와 저장소 8개를 병렬로 조회한 뒤 화면을 연다. 초기화에 실패하면 재시도 화면을 표시한다.
- 대시보드 페이지는 각 클라이언트 진입점을 렌더링한다. 화면의 도메인 훅은 저장소의 스냅샷을 구독한다. 저장·삭제 시 응답을 반영하고 목록 전체를 재조회하지 않는다. 플랜 조회와 결제 복귀 확인은 `src/server/keys.ts`의 플랜 캐시 키를 공유한다.

| repo | 테이블 | select / 기본 정렬 (`supabase.ts`) | 쓰기 |
| --- | --- | --- | --- |
| transactions | transactions | `*, categories(name, color), accounts(name)` / occurred_at desc | upsert. 카테고리 이름 → id 해석(없으면 lazy-create) |
| subscriptions | subscriptions | `*, categories(name, color)` / next_billing_at asc | upsert. kind=subscription 카테고리 해석 |
| events | calendar_events | `*` / starts_at asc | upsert |
| memos | notes | `*` / created_at desc | upsert |
| stickyNotes | sticky_notes | `*` / created_at asc | upsert |
| checklist | checklist_items | `*` / position asc | upsert |
| pinnedInfo | pinned_info | `*` / position asc | upsert |
| dailyLog | daily_logs | `*` / date desc | upsert onConflict `user_id,date`. 삭제는 user_id + date 로 매칭 |

- 환경설정 동기화: `usePreferencesSync`(`src/data/preferences.ts`, dashboard layout 에서 마운트). 로그인하면 `profiles.preferences` 를 읽어 서버 값을 우선해 머지한다. 서버 값이 비어 있으면 로컬 값을 한 번 push 한다. 이후 변경은 600ms debounce 뒤 blob 전체를 update 한다. ephemeral 키 `authed`·`forceMobile`·`authPreview` 는 주고받지 않는다.
- `accounts` 에는 쓰기 경로가 없다. transactions·subscriptions 의 `account_id` 는 항상 null 로 저장된다.

### 9.2 매퍼가 스키마와 어긋나는 부분

| 매퍼 | 동작 | 영향 |
| --- | --- | --- |
| transactions | `occurred_at` 을 문자열 slice 로 date/time 으로 되돌림 | events 매퍼는 같은 방식이 "KST 기준 9시간 어긋난다"는 이유로 로컬 변환으로 바뀌었다(2400889). transactions 는 아직 slice 방식 |
| transactions | `account_id` 를 채우지 않음 (`ctx.accountId` 를 넘기는 호출이 없음) | 도메인 `pay` 가 저장되지 않음 |
| subscriptions | `toRow` 가 `next_billing_at` 을 매번 "올해·이번 달 + day(없으면 오늘)"로 다시 계산 | 구독 upsert 호출부는 추가용 `AddSubSheet`(모바일·PC `SubsClient` 공용) 하나뿐이고 수정 호출부가 없어, 지금은 추가 시에만 영향. 추가 시에도 이번 달 날짜로 계산(연간 구독 포함). 수정 경로가 생기면 덮어씀. day 가 이번 달에 없는 날짜(예: 11월 31일)면 date 로 변환되지 않는 문자열이 됨 |
| subscriptions | DB `weekly` 를 도메인 `월` 로 매핑. 도메인에는 월·년만 있음 | 주 단위 정보 손실 |
| checklist | `due_at`·`date`·`position` 을 쓰지 않음 | 주석: "입력은 별도 시간 picker로 처리 예정". position 이 모두 0 이라 `order(position)` 결과의 순서가 정해지지 않음 |
| memos·sticky·checklist | UUID 문자열 유지 | `RecordId`로 숫자 시드도 지원 |
| sticky_notes | DB 에 개수 제한 없음 | 3개 제한은 클라이언트 `useStickyNotes` 의 `MAX_STICKY = 3` soft-cap 뿐 |
| pinned_info | `is_secret` 은 boolean 만 저장하고 `value` 는 평문 | 암호화 코드 없음 |

---

## 10. 플랜 · 결제

### 10.1 흐름

```
업그레이드 버튼 (settings/sections/Account.tsx · mobile/sheets/UpgradeSheet.tsx → useCheckout)
  → POST /api/checkout            서버 세션 필수(없으면 401)
  → LemonSqueezy POST /v1/checkouts   custom.user_id 첨부, redirect_url = /dashboard?upgraded=1
  → 결제 → LS 웹훅 POST /api/webhooks/lemonsqueezy
  → 서명 검증 → (플랜을 바꾸는 이벤트면) webhook_events 선점 → setUserPlan (service-role, 워터마크)
  → /dashboard?upgraded=1 복귀 → UpgradeReturnWatcher 가 userPlan 쿼리 무효화
```

### 10.2 `/api/checkout` (`app/api/checkout/route.ts`)

- `billing` 은 `month`/`year` 만 받고 값이 없거나 유효하지 않으면 400을 반환한다. 연간은 `LEMONSQUEEZY_VARIANT_ID_YEARLY`만 사용한다.
- 서버는 로그인과 무료 플랜을 확인한 뒤 결제사에 요청한다. 로그인 필요 시 401, 다른 출처에서 요청하면 403, 기존 Pro 또는 다른 결제 진행 중이면 409, JSON 이외의 요청이면 415, 설정 누락은 501, 결제사 오류는 502, 플랜 확인 실패는 503을 반환한다.
- 같은 서버 프로세스에서 사용자·주기·복귀 주소가 모두 같은 요청이 동시에 진행 중이면 하나의 응답을 공유한다. 별도 인스턴스나 이미 응답한 체크아웃에는 이 처리가 적용되지 않는다.
- 화면에 보이는 가격은 `src/lib/payments/pricing.ts`(월 3,900원 / 연 39,000원, 체험 3일)에 있고 표시용일 뿐이다. 실제 청구액은 LS variant 설정으로 정해진다. 둘을 대조하는 명령은 `pnpm verify:pricing`(`scripts/verify-pricing.ts`).

### 10.3 웹훅 라우트

| | LemonSqueezy | Toss |
| --- | --- | --- |
| 파일 | `app/api/webhooks/lemonsqueezy/route.ts` | `app/api/webhooks/toss/route.ts` |
| 서명 | `x-signature` = HMAC-SHA256(raw body) hex | `toss-signature` = HMAC-SHA256(raw body) hex |
| 이벤트 → 플랜 | 설정한 상품의 결제 완료 주문과 active·on_trial·past_due 구독은 pro. cancelled는 ends_at까지 pro. expired·unpaid·paused는 free. 청구서와 알 수 없는 상태는 무시 | `PAYMENT.DONE` → pro. `PAYMENT.CANCELED`·`SUBSCRIPTION.CANCELED` → free. 그 외 no-op |
| user_id 위치 | `meta.custom_data.user_id` | `data.metadata.user_id` |
| event_id | `meta.webhook_id`, 없으면 sha256(raw body) | `eventId`, 없으면 sha256 |
| 발생 시각 (워터마크) | `data.attributes.updated_at` | `createdAt` (주석: 오프셋 포함 포맷인지 실연동 때 확인할 것) |
| 체크아웃(발신부) | `/api/checkout` 에 구현됨 | 없음 (주석: "Toss 는 stub") |

LS 대시보드가 어떤 이벤트를 이 웹훅으로 보내는지는 확인 불가다. 구독 변경은 `data.type=subscriptions`인 경우에만 처리한다.

서명 검증은 두 라우트 모두 `src/lib/webhooks/verify.ts` 의 `verifyHmacSha256` 을 쓴다. raw body 의 HMAC-SHA256 을 `timingSafeEqual` 로 상수시간 비교하고, 시크릿이나 서명이 빈 값이거나 디코딩한 길이가 다르면 false 를 돌려준다(→ 401).

공통 응답 (`runtime = "nodejs"`):

| 상황 | 응답 |
| --- | --- |
| 서명 시크릿 env 없음 | 503 |
| 서명 불일치 | 401 |
| JSON 파싱 실패 · 잘못된 발생 시각 | 400 |
| 중복 확인 불가 · 서비스 역할 키 누락 | 503 |
| 플랜과 무관한 이벤트 | 200, 선점하지 않음 |
| 중복 전달 (선점 insert 가 23505) | 200 `{ received: true, duplicate: true }` |
| 반영 성공 · stale · no_user | 200 (stale과 no_user는 플랜 변경 없음) |
| db_error | 선점을 해제하고 500 (재전송 유도) |

### 10.4 멱등과 순서 방어

- 두 웹훅은 `src/lib/webhooks/apply-plan.ts`에서 발생 시각과 사용자 ID를 확인한다. 시간대가 없는 값이나 유효하지 않은 발생 시각은 400으로 거부한다.
- `webhook_events`에 먼저 저장한다. 중복이면 200으로 종료한다. 테이블 누락이나 일시적 저장 장애는 플랜을 변경하지 않고 503을 반환한다. 운영 전 마이그레이션 0012 적용을 확인한다.
- `plan_updated_at`이 없거나 이벤트 발생 시각 이하인 경우에만 플랜을 갱신한다. 0행이면 프로필을 다시 조회해 지연 이벤트와 누락 계정을 구분한다.
- 그래서 `plan_updated_at` 은 이제 "현재 플랜을 만든 이벤트의 발생 시각"을 뜻한다. 0011 의 컬럼 코멘트("webhook 처리 시 now()")는 낡았고, `src/data/plan/types.ts` 주석도 이를 인정한다.
- 보존 정리: 0012 주석에 90일 정리 쿼리가 있지만, 이를 주기적으로 실행하는 코드나 스케줄은 저장소에 없다.

### 10.5 플랜 읽기

- `parsePlanRow`(`src/data/plan/types.ts`): free·pro 가 아닌 값은 free 로 본다. 비로그인이나 Supabase 미설정이면 free.
- 클라이언트 플랜 조회의 staleTime은 5분이다. 계정과 플랜이 확인된 무료 사용자에게만 결제 화면을 열고 서버에서 다시 확인한다. `requirePlanRow`는 누락된 프로필과 알 수 없는 플랜을 거부한다.

---

## 11. 환경 변수

| 변수 | 쓰는 곳 | 비어 있을 때 |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` / `_ANON_KEY` | Supabase 클라이언트와 서버 | 실제 계정 연동 비활성, 체크아웃 501 |
| `VITE_SUPABASE_URL` / `_ANON_KEY` | `src/lib/supabase/index.ts` 폴백 전용 | .env.example: "Phase 5 종료 후 제거" |
| `SUPABASE_SERVICE_ROLE_KEY` | `src/lib/supabase/admin.ts` | 플랜 변경 웹훅 503, 체크아웃 501 |
| `DAYFLOW_PASSWORD_RECOVERY_SECRET` | 복구 쿠키 서명 | 서버 전용 서비스 역할 키 사용. 둘 다 없으면 복구 비활성 |
| `LEMONSQUEEZY_TEST_MODE` | 결제 생성과 웹훅 모드 확인 | 기본 운영(0), 테스트 환경은 1 |
| `LEMONSQUEEZY_WEBHOOK_SECRET` / `TOSS_WEBHOOK_SECRET` | 웹훅 라우트 | 503 |
| `LEMONSQUEEZY_API_KEY` / `_STORE_ID` / `_VARIANT_ID` / `_VARIANT_ID_YEARLY` | `src/lib/payments/lemonsqueezy.ts`, `scripts/verify-pricing.ts`(`pnpm verify:pricing`, 53-55·229-230행) | `/api/checkout` 501 → UI 에 "결제 준비 중이에요". `verify:pricing` 은 API 키·스토어가 없으면 "대조 불가"로 exit 2, variant 가 없으면 FAIL 로 세고 exit 1. 연간은 `_VARIANT_ID_YEARLY` 만 보고, 체크아웃도 같은 규칙을 적용한다 |
| (Edge) `SUPABASE_URL` / `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` | `delete-account` | 500 |

배포 환경(Vercel, Supabase secrets)에 실제로 어떤 값이 들어 있는지는 확인 불가.

---

## 12. 알려진 위험 · 불일치 (현재 상태)

| # | 내용 | 근거 |
| --- | --- | --- |
| 1 | 사용자가 자기 profiles 행의 `plan`·`plan_updated_at` 을 클라이언트에서 직접 바꿀 수 있다. `profiles_update_own`(그리고 delete 후 `_insert_own`)은 행만 검사하고, 마이그레이션에는 컬럼 권한 제한이나 트리거가 없다. 0011 주석은 "행 단위로 이미 보호하므로 별도 정책 불필요"라고 판단했다. 운영 DB 에 GRANT 를 따로 조정했는지는 확인 불가 | 0006, 0011 |
| 3 | `plan_updated_at` 컬럼 코멘트가 실제 의미와 다르다 | 0011 ↔ `plan-sync.ts` |
| 5 | 실제 동작보다 뒤처진 주석. 목록은 §12.1 | 각 파일 |
| 7 | 쓰이지 않는 `signInAction` 은 next 가 `/` 로 시작하는지만 본다(`//host` 통과). callback route 는 `//` 를 막는다 | `app/(auth)/_actions.ts` |
| 8 | `VITE_*` 는 클라이언트 번들에 주입되지 않는다. Next 가 브라우저 번들에 정적으로 넣는 env 는 `NEXT_PUBLIC_*` 와 next.config 의 `env` 키(`NEXT_PUBLIC_APP_VERSION` 하나)뿐이다. 그래서 `index.ts` 의 `VITE_*` 폴백은 브라우저에서 동작하지 않는다. `VITE_*` 만 두면 브라우저 `supabase` 가 null 이 되어 useAuth·DataSource·hasPassword 가 모두 mock 으로 가고, proxy 도 통과시킨다. 서버 렌더에서는 `VITE_*` 가 읽혀 `isSupabaseConfigured` 가 true 가 되므로, SSR 과 브라우저에서 이 값이 다를 수 있다(`useAuth` 의 초기 상태가 이 값으로 정해짐) | `src/lib/supabase/index.ts:15-30`, `next.config.ts:10-12`, `node_modules/next/dist/lib/static-env.js`(`getNextPublicEnvironmentVariables`·`getNextConfigEnv`), `src/data/auth.ts:96-101`, `proxy.ts:12-15` |

### 12.1 뒤처진 주석

| 위치 | 주석 | 실제 |
| --- | --- | --- |
| `app/api/webhooks/lemonsqueezy/route.ts:1-2`, `app/api/webhooks/toss/route.ts:1-2` | "씨앗. 실제 결제 처리는 다음 스프린트 — (여기선) 서명 검증 + 이벤트 파싱/분기 스켈레톤만" | 본문은 dedup 선점과 `setUserPlan` 으로 plan 갱신까지 한다 |
| `supabase/migrations/0011_profiles_plan.sql:3` | "실제 결제 연동(webhook → plan 갱신)은 다음 스프린트" | 위와 같이 구현됨(§10) |
| `src/data/plan/useUserPlan.ts:6` | "UI 미적용" | `settings/sections/Account.tsx`·`mobile/screens/Profile.tsx` 에서 사용 |
| `src/lib/supabase/admin.ts:10-11` | "웹훅 503 / 체크아웃 501" | service-role 이 없으면 웹훅은 200. 체크아웃은 admin 클라이언트를 쓰지 않음 |
| `src/lib/supabase/server.ts:2` | "middleware 가 토큰을 갱신" | 현재 `proxy.ts` |
| `src/lib/supabase/index.ts:9-10` | "Phase 3 에서 lib/supabase/{client,server,middleware}.ts 로 일원화될 예정" | `docs/nextjs-migration-plan.md` 는 Phase 3 을 완료(✅)로 적는다. `lib/supabase/middleware.ts` 는 없고, 일원화는 아직 안 됨(§13.3) |
| `src/lib/supabase/index.ts:24` | "middleware.ts (createServerClient) 가 같은 cookie 를 읽어" | 현재 `proxy.ts` |
| `src/lib/supabase/client.ts:2` | "실제 호출부 와이어업은 Phase 3" | Phase 3 완료로 표시됨. 현재 호출부는 `useUserPlan` |
| `src/data/auth.ts:5` | "VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 가 채워지면 실 인증" | 정식 env 는 `NEXT_PUBLIC_*`. `VITE_*` 만으로는 브라우저 클라이언트가 만들어지지 않는다(§12-8) |
| `supabase/functions/delete-account/index.ts:5-7` | "profiles 및 도메인 테이블은 모두 on delete cascade" | 마이그레이션으로 확인되는 것은 도메인 10개뿐. profiles 는 확인 불가(§3.1) |
| `supabase/functions/delete-account/index.ts:9` | "클라이언트는 호출 전에 비밀번호 재인증을 마쳐야 한다" | OAuth 전용 사용자는 재인증 없이 호출한다(`DeleteAccountModal.tsx:45-46`) |

- `delete-account/README.md` 는 33a7cf4 판(48행)에 "OAuth 사용자 탈퇴 경로는 후속 작업"이라고 적었지만, 작업 트리에서 다시 작성된 README 는 OAuth 전용 사용자 탈퇴를 "구현됨"(154행, fdb116b)으로 적고 예전 문구는 "이전 기록"(182행)으로 옮겼다. 그래서 이 목록에서 뺐다.

---

## 13. 남은 일

아래는 근거가 있는 항목만이다. 각 항목에 근거를 붙였다.

### 13.1 스키마 · 운영

| 항목 | 근거 |
| --- | --- |
| 0012 를 운영 DB 에 적용했는지 확인. 적용 전까지 dedup 은 `unavailable` 로 동작한다 | 3fcb458 커밋(제목 "⚠️ 마이그레이션 승인 대기", 본문 "파일만 추가. 실제 적용은 별도 승인 후"), `dedup.ts` |
| `plan_updated_at` 컬럼 코멘트를 고치는 마이그레이션 | `src/data/plan/types.ts` "다음 마이그레이션에서 갱신할 것", 7ef0125 |
| `webhook_events` 보존 정리 쿼리 주기 실행 | 0012 주석 "운영에서 주기 실행할 정리 쿼리" |
| profiles·`set_updated_at`·`handle_new_user` 트리거 DDL 을 저장소로 가져오기. 지금은 저장소만으로 스키마를 재현할 수 없다 | §2.1. 이전 판 문서의 `0001_init_profiles.sql`·마이그레이션 버전 관리 목표 |
| `plan` 컬럼을 사용자가 고치지 못하게 막기 (§12-1) | 이전 판 문서 "RLS 정책 전수 검수 (anon/authenticated 분리)" |

### 13.2 결제

| 항목 | 근거 |
| --- | --- |
| Toss 발신부(결제 요청에 `metadata.user_id` 첨부) 구현, `createdAt` 이 오프셋 포함 포맷인지 실연동으로 확인 | `toss/route.ts:36-37` "발신부(체크아웃 생성)는 아직 LemonSqueezy 만 구현 — Toss 는 stub", "실 연동 시 Toss 결제 요청의 metadata 에 Supabase user_id 를 실어야", `toss/route.ts:28` "실 연동 시 오프셋 포함 포맷인지 확인할 것" |

### 13.3 인증

| 항목 | 근거 |
| --- | --- |
| 비밀번호 재설정 완료 경로. 재설정 메일의 `redirectTo` 가 `/` 이고, `PASSWORD_RECOVERY` 처리나 새 비밀번호 입력 화면이 없다(grep 0건) | 이전 판 문서 Phase 1 "비밀번호 재설정 플로우", `src/data/auth.ts` |
| PC `/forgot`(`src/screens/auth/PcForgot.tsx`)은 단계 UI 만 있고 `sendPasswordReset` 을 호출하지 않는다 | `PcForgot.tsx` (Supabase·useAuth import 없음) |
| 브라우저 클라이언트 일원화(`index.ts` → `client.ts`)와 `VITE_*` 폴백 제거 | `src/lib/supabase/index.ts` 주석, `.env.example` |
| Server Action 을 폼에 연결 (현재 호출부 없음) | CLAUDE.md "폼 wire-up 은 점진", `_actions.ts` |

### 13.4 데이터 매퍼

`docs/supabase-e2e-checklist.md`(2026-05-07)의 알려진 갭 중 소스에 아직 남아 있는 것이다. B4(calendar 컬럼)는 0010 으로 해소됐다.

| 항목 | 근거 |
| --- | --- |
| B3 — transactions·subscriptions `account_id` 매핑 (accounts 쓰기 경로 포함) | §9.2 |
| B2 — subscriptions `next_billing_at` 덮어쓰기 | §9.2 |
| B5 — checklist `due_at` 입력 | `mappers/checklist.ts` 주석 |
| B6 — subscriptions `weekly` 매핑 | §9.2 |

### 13.5 이전 판 문서(2026-05-06)의 목표 중 소스에 없는 것

| 항목 | 현재 |
| --- | --- |
| sticky_notes 3개 제한 DB 트리거 (`enforce_sticky_limit`) | 클라이언트 soft-cap 만 있음 |
| 월별 집계 View 또는 RPC 함수 | 없음 |
| `pinned_info.is_secret` 항목 암호화 (pgsodium 또는 클라이언트 암호화 검토) | 없음, value 는 평문 |
| Storage 버킷(프로필 이미지) + RLS | Storage 를 쓰는 코드 없음 |
| Realtime 구독 (체크리스트·메모 멀티 디바이스 동기화) | 없음 (`store.ts` 주석에 연결 지점만 적혀 있음) |
| DB 백업 정책, Auth 이메일 템플릿 한국어화, rate limiting, CORS(프로덕션 도메인만) | 대시보드 설정이라 저장소에서 확인 불가 |
| leaked password protection 활성화 | 6cba5eb 커밋에 "대시보드 토글 필요"로 남아 있음. 현재 상태는 확인 불가 |

---

## 14. 이전 기록

이전 판 문서와 커밋 메시지에만 있는 기록이다. 소스로 재검증할 수 없고, 원래 날짜 그대로 옮겼다.

| 날짜 | 기록 | 출처 |
| --- | --- | --- |
| 2026-05-06 | 설계 원칙: 모든 데이터는 사용자별 개인 데이터이므로 `user_id` + RLS 로 멀티 테넌시 | 이전 판 문서 |
| 2026-05-06 | 도구(연봉·대출 계산기, 이미지 자르기·PDF)는 클라이언트 로직만 쓰고 DB 테이블을 두지 않는다. 사용자 저장값이 필요해지면 그때 `*_presets` 테이블을 추가한다. 처음 계획한 `salary_presets`·`loan_presets` 는 이때 철회 | 이전 판 문서, 4afae80 |
| 2026-05-06 | 0003 원격 적용 완료, advisor 통과(스키마 외 경고 1건은 글로벌 Auth 설정) | bad6f91 |
| 2026-05-06 | `categories.kind` 에 subscription 을 넣어 구독 카테고리도 같은 테이블에서 관리. unique (user_id, kind, name) 은 lazy-create 멱등용. 0004 이전 가입자 3명은 카테고리 backfill 을 하지 않고 lazy-create 로 채우기로 함 | 6212837 |
| 2026-05-07 | 0006·0007 적용 후 advisor: `auth_rls_initplan` 40 WARN → 0, `unindexed_foreign_keys` 5 INFO → 0. 남은 것은 `leaked_password_protection` WARN 1(대시보드 토글 필요)과 `unused_index` INFO 7(트래픽 없는 신규 프로젝트). 커밋에는 "11개 테이블 × 4개 정책 = 40개"라고 적혔지만 파일 기준으로는 44개 | 6cba5eb |
| 2026-05-07 | 기존 가입자 3명은 `handle_new_user` v1 시절 가입이라 categories 가 0개다. 그대로 둘지, 재가입할지, SQL 백필할지 결정 필요로 남김 | `docs/supabase-e2e-checklist.md` 운영 노트 |
| 2026-07-04 | "배포 전 0010 원격 적용 필요" | 2400889 |
| 2026-07-11 | 0011 은 수동 적용 대상 (README: `supabase db push` 또는 SQL Editor) | 41a3894, README.md |
| 2026-09-10 | 0012 는 파일만 추가했고 실제 적용은 별도 승인 후 | 3fcb458 |
| 2026-09-10 | 워터마크를 별도 함수(`setUserPlanIfNewer`)가 아니라 `setUserPlan` 시그니처 확장으로 구현. 본문이 90% 겹쳐서 호출부가 어느 쪽을 쓸지 헷갈리는 비용이 더 크다고 판단 | 7ef0125 |
