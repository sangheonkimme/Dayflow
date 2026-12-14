# delete-account Edge Function

> 전면 재작성: 2026-12-14 · 기준: 소스 코드 (커밋 33a7cf4 + 작업 브랜치)

회원 탈퇴용 Supabase Edge Function 설명서다. 무엇이 지워지고 무엇이 남는지, 누가 어떻게 호출하는지, 배포 전에 무엇을 확인해야 하는지 적는다. 경로는 레포 루트 기준이고, `index.ts` 는 이 폴더의 `index.ts` 를 가리킨다.

## 한눈에

| 항목 | 내용 | 근거 |
|---|---|---|
| 하는 일 | 호출자 access token 으로 본인을 확인한 뒤, service role 로 그 사용자의 `auth.users` 행을 삭제한다 | `index.ts:48-61` |
| 런타임 | Deno `Deno.serve`. `https://esm.sh/@supabase/supabase-js@2` 를 import (메이저 버전만 고정) | `index.ts:14,30` |
| 호출 주체 | 웹 앱 설정 › 데이터 › 위험 구역 › 계정 삭제 모달 | `src/screens/settings/sections/Data.tsx`, `src/screens/settings/DeleteAccountModal.tsx` |
| 요청 | `POST` + `Authorization: Bearer <사용자 access token>`. 본문은 읽지 않는다 | `index.ts:32-39` |
| 응답 | 성공 `200 {"ok":true}`. 실패는 401·405·500 + `{"error": ...}` | `index.ts:23-66` |
| 데이터 정리 | 도메인 테이블 10개는 FK `on delete cascade` 로 함께 지워진다. `profiles` 는 저장소에서 확인 불가 | `supabase/migrations/0003_records.sql`, `0004_finance_calendar.sql` |
| 정적 검사 | `supabase/functions` 는 `tsconfig.json` exclude, `.eslintrc.cjs` ignorePatterns 에 있다. `pnpm verify` 가 이 함수를 검사하지 않는다 | `tsconfig.json`, `.eslintrc.cjs` |

## 1. 호출 흐름

```
설정 › 데이터 › 위험 구역 › [계정 삭제]        Data.tsx — status 가 "authed" 가 아니면 버튼 비활성
 └ DeleteAccountModal
    ├ useAuthMethods(): auth.getUser() 의 identities 로 인증 수단 판별   src/lib/auth/hasPassword.ts
    ├ 확인 문구 "삭제" 입력 (+ 비밀번호 사용자는 현재 비밀번호)
    ├ (비밀번호 사용자만) reauthenticate(pw)
    │    = signInWithPassword(user.email, pw.trim())                     src/data/auth.ts
    └ deleteAccount()                                                    src/data/auth.ts
       ├ supabase.functions.invoke("delete-account", { method: "POST" })
       │    └ Edge Function: getUser(token) → admin.deleteUser(user.id) → FK cascade
       ├ supabase.auth.signOut()   ← 반환값을 확인하지 않는다
       └ onDeleted → router.replace("/")                                 Data.tsx
```

- 클라이언트는 `Authorization` 헤더를 직접 넣지 않는다. 설치된 `@supabase/supabase-js` 2.110.0 의 `functions` 클라이언트가 `fetchWithAuth` 로 현재 세션의 access token 을 `Authorization: Bearer` 로 붙인다. 세션이 없으면 anon key 를 붙인다(`node_modules/@supabase/supabase-js/dist/index.mjs` 의 `fetchWithAuth`·`_getAccessToken`).
- 브라우저 Supabase 클라이언트가 없으면(`src/lib/supabase/index.ts` 의 env 미설정 → `supabase === null`) 함수를 호출하지 않는다. localStorage mock 세션(`dayflow.auth.mock`)만 지우고 guest 로 바꾼다.

### 본인 확인 단계 (클라이언트)

| 사용자 | 판별 (`src/lib/auth/hasPassword.ts`) | 모달이 요구하는 것 |
|---|---|---|
| 이메일/비밀번호 identity 보유 | `identities` 에 provider `email` 이 있다 | 경고 확인 + `삭제` 입력 + 현재 비밀번호 재인증 |
| OAuth 전용 (Google 등) | `email` identity 가 없다 | 경고 확인 + `삭제` 입력. 재인증 생략 |
| identities 조회 실패 | `fetchAuthMethods` 가 `hasPassword: true` 를 돌려준다 | 비밀번호를 요구한다 (보수적) |
| 조회 중 | `loading` | 입력·제출 잠금, 버튼 문구 "확인 중…" |

- 이 확인 단계는 **클라이언트에만** 있다. 함수는 토큰 유효성만 검사하고 비밀번호나 재인증 시점은 보지 않는다(`index.ts:9-10` 주석, 본문에도 해당 검사 없음). 유효한 access token 이 있으면 모달을 거치지 않고 함수를 직접 불러도 계정이 지워진다.
- 삭제 대상은 토큰에서 얻은 `user.id` 하나다. 요청으로 다른 사용자를 지정할 수 없다.
- 제출 중(`busy`)에는 모달을 닫을 수 없고 버튼이 잠긴다(`DeleteAccountModal.tsx`).

## 2. 함수 응답

검사 순서대로 적었다. 모든 응답에 CORS 헤더가 붙는다: `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Headers: authorization, x-client-info, apikey, content-type`, `Access-Control-Allow-Methods: POST, OPTIONS` (`index.ts:16-21`).

| 조건 | 상태 | 본문 | 위치 |
|---|---|---|---|
| `OPTIONS` | 200 | `ok` (텍스트) | `index.ts:31` |
| `POST` 가 아님 | 405 | `{"error":"method not allowed"}` | `index.ts:32` |
| `Authorization` 이 없거나 `Bearer ` 로 시작하지 않음 | 401 | `{"error":"missing authorization"}` | `index.ts:35-38` |
| env 3개 중 하나라도 없음 | 500 | `{"error":"server not configured"}` | `index.ts:41-46` |
| `auth.getUser()` 오류 또는 user 없음 | 401 | `{"error":"invalid token"}` | `index.ts:49-56` |
| `auth.admin.deleteUser()` 오류 | 500 | `{"error": <Auth 오류 메시지>}` | `index.ts:59-61` |
| 그 밖의 예외 | 500 | `{"error": String(e)}` | `index.ts:64-66` |
| 성공 | 200 | `{"ok":true}` | `index.ts:63` |

- 헤더 검사가 env 검사보다 먼저다. env 가 빠진 배포에서도 토큰 없는 요청은 401 을 받는다.
- 토큰 검증: anon key 로 만든 클라이언트의 `global.headers.Authorization` 에 호출자 토큰을 싣고 `auth.getUser()` 를 부른다.
- 삭제: service role key 로 만든 클라이언트에서 `auth.admin.deleteUser(user.id)` 를 인자 하나로 부른다. soft delete 인자는 넘기지 않는다.
- 함수에 로그 출력(`console.*`)이 없다. 실패 원인은 응답 본문에만 남는다.

## 3. 삭제 범위

### 함께 지워지는 것 (마이그레이션으로 확인)

| 대상 | 방식 | 근거 |
|---|---|---|
| `auth.users` 의 호출자 행 | `deleteUser(user.id)` | `index.ts:60` |
| `sticky_notes`, `notes`, `checklist_items`, `daily_logs`, `pinned_info` | `user_id uuid not null references auth.users(id) on delete cascade` | `supabase/migrations/0003_records.sql` |
| `accounts`, `categories`, `transactions`, `subscriptions`, `calendar_events` | 같은 FK. `handle_new_user` 가 시드하는 기본 카테고리 21개도 `categories` 행이라 함께 지워진다 | `supabase/migrations/0004_finance_calendar.sql` |

- 도메인 테이블 사이의 FK(`transactions`·`subscriptions` 의 `account_id`·`category_id`, `categories.parent_id`)는 `on delete set null` 이다(0004). 삭제 범위를 넓히지 않는다.
- 0005·0008·0010 이 추가한 컬럼은 위 테이블의 행에 있으므로 행과 함께 지워진다.

### 저장소에서 확인 불가: `profiles`

`profiles` 의 `create table` 은 저장소에 없다. 마이그레이션은 `0003` 부터 시작한다. 저장소에 있는 것은 `handle_new_user` 의 insert(0004), RLS 정책 재생성 `(select auth.uid()) = id`(0006), `preferences`(0009)·`plan`·`plan_updated_at`(0011) 컬럼 추가뿐이다. `profiles.id` 가 `auth.users(id)` 를 FK 로 참조하는지, `on delete cascade` 인지는 알 수 없다. 탈퇴 결과는 운영 DB 정의에 따라 갈린다.

| 운영 DB 의 `profiles.id` | 탈퇴 결과 |
|---|---|
| `auth.users` FK + `on delete cascade` | 함께 지워진다 |
| `auth.users` FK, cascade 없음 | FK 위반으로 `deleteUser` 가 실패할 수 있다 → 500 |
| FK 없음 | `profiles` 행(`display_name`, `preferences`, `plan` 등)이 남는다 |

### 지우지 않는 것

| 대상 | 이유 | 근거 |
|---|---|---|
| `webhook_events` | 사용자를 가리키는 컬럼이 없다 | `supabase/migrations/0012_webhook_events.sql` |
| 결제사(LemonSqueezy 등) 쪽 구독 | 함수는 `deleteUser` 외에 아무것도 호출하지 않는다. 체크아웃은 `user.id` 를 결제사 custom_data 로 보낸다. 모달 문구에 구독 해지 안내가 없다 | `index.ts`, `app/api/checkout/route.ts`, `DeleteAccountModal.tsx` |
| 브라우저 localStorage `dayflow.preferences`, `dayflow.rememberedEmail` | `deleteAccount` 는 `signOut` 만 하고 이 키들을 지우지 않는다 | `src/store/preferences.ts`, `src/screens/auth/PcLogin.tsx`, `src/data/auth.ts` |

앱 코드(`src/`, `app/`)에는 Supabase Storage 사용처(`storage.from`)가 없어 Storage 객체는 고려 대상이 아니다.

## 4. 환경 변수

| 이름 | 쓰임 | 없으면 |
|---|---|---|
| `SUPABASE_URL` | 두 클라이언트 생성 | 500 `server not configured` |
| `SUPABASE_ANON_KEY` | 호출자 토큰 검증용 클라이언트 | 같음 |
| `SUPABASE_SERVICE_ROLE_KEY` | `auth.admin.deleteUser` 용 클라이언트 | 같음 |

- 값을 어디에 넣는지는 저장소에 없다. `supabase/config.toml` 이 없고 `.env`·`.env.local` 은 `.gitignore` 대상이다. 플랫폼이 어떤 값을 자동으로 주입하는지도 저장소에서 확인 불가.
- `.env.example` 에도 `SUPABASE_SERVICE_ROLE_KEY` 가 있지만, 주석상 Next 앱의 결제 웹훅(`profiles.plan` 갱신)용이다. 이 파일이 Edge Function 으로 전달되는 경로는 저장소에 없다.
- 기존 README(2026-06-12)의 기록: `SUPABASE_URL`·`SUPABASE_ANON_KEY` 는 플랫폼이 기본 주입하고, service role 만 `supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<service_role_key>` 로 수동 설정한다. 배포한 프로젝트에서 세 값이 모두 잡히는지는 따로 확인해야 한다. 하나라도 없으면 토큰이 있는 모든 요청이 500 이다.
- 함수를 부르는 브라우저 클라이언트는 `NEXT_PUBLIC_SUPABASE_URL`·`NEXT_PUBLIC_SUPABASE_ANON_KEY`(없으면 레거시 `VITE_*`)로 만들어진다. 둘 다 없으면 1절의 mock 경로로 빠진다(`src/lib/supabase/index.ts`).

## 5. 배포·로컬 실행

저장소에는 배포 스크립트, CI 워크플로, `supabase/config.toml` 이 없다(`package.json` scripts 확인, `supabase/` 에는 `functions/`·`migrations/` 만 있음). 배포는 Supabase CLI 로 사람이 직접 한다. 아래 명령은 기존 README(2026-06-12)가 적은 절차다. 실행 결과는 저장소에서 확인할 수 없다.

```bash
supabase link --project-ref <project-ref>          # 최초 1회
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<service_role_key>
supabase functions deploy delete-account
supabase functions serve delete-account            # 로컬 실행
```

- `supabase/.temp/` 는 CLI 로컬 캐시라 `.gitignore` 에 들어 있다.
- 게이트웨이 JWT 검증(`verify_jwt`) 설정은 저장소에 없다. 함수가 직접 `getUser` 로 토큰을 검증하므로, 게이트웨이 설정과 관계없이 무효 토큰으로는 삭제까지 가지 못한다.
- 직접 호출할 때: `POST`, `Authorization: Bearer <access token>`, 본문 없음. 성공하면 그 토큰의 계정이 실제로 지워지므로 테스트 계정으로만 호출한다.
- 수정 후 `pnpm verify` 가 통과해도 이 함수는 타입·린트 검사를 받지 않은 상태다(한눈에 표 참고).

## 6. 실패 시 동작

클라이언트는 함수의 오류 본문을 보여주지 않고 고정 문구 두 가지로 바꾼다(`src/data/auth.ts`).

| 단계 | 상황 | 모달 문구 | 이후 |
|---|---|---|---|
| 재인증 | 비밀번호가 공백뿐 | 현재 비밀번호를 입력해 주세요. | 함수 호출 안 함. 모달 유지 |
| 재인증 | `user.email` 없음 | 이메일 정보를 찾을 수 없어요. | 같음 |
| 재인증 | `signInWithPassword` 오류 (비밀번호 불일치 등) | 현재 비밀번호가 올바르지 않아요. | 같음 |
| 함수 호출 | 2xx 가 아닌 응답(401·405·500) 또는 네트워크 오류 | 탈퇴 처리에 실패했어요. 잠시 후 다시 시도해주세요. | 로그인 유지. 다시 시도할 수 있다 |
| 함수 호출 | 2xx 인데 본문에 `error` | 탈퇴 처리 중 오류가 발생했어요. | 현재 함수는 2xx 에 `error` 를 싣지 않는다. 방어 코드 |
| 삭제 후 | `signOut` | 없음 | 결과를 보지 않고 성공 처리 → `/` 로 이동 |

- 2xx 가 아닌 응답이 `error` 로 오는 근거: 설치된 functions-js 의 `FunctionsClient.js` 가 `!response.ok` 면 `FunctionsHttpError` 를 만들어 `{ data: null, error }` 로 돌려준다.
- 함수에는 재시도나 보상 처리가 없다. 함수 코드가 직접 하는 삭제는 `deleteUser` 한 번뿐이다.

## 7. 현재 상태와 남은 일

| 항목 | 상태 | 근거 |
|---|---|---|
| 이메일/비밀번호 사용자 셀프 탈퇴 | 구현됨 | 65f0ffd (2026-06-12) |
| OAuth 전용 사용자 셀프 탈퇴 | 구현됨. 재인증 생략 | fdb116b (#32, 2026-09-10) |
| 모바일 화면 진입점 | 없음. 33a7cf4 기준 `src/screens/mobile` 에 `deleteAccount` 호출이 없다 | `src/screens/mobile` |
| 운영 배포·env 설정 | 저장소에서 확인 불가 | 8절 |

남은 일 (근거 있는 것만):

| 할 일 | 근거 |
|---|---|
| `profiles` DDL, 특히 `auth.users` FK 와 `on delete cascade` 를 저장소 마이그레이션으로 확인할 수 있게 하기 | 기존 README(2026-06-12)는 "profiles 도 cascade 로 함께 정리된다"고 전제했지만 저장소에 profiles DDL 이 없다(3절) |

## 8. 저장소에서 확인 불가

| 항목 | 저장소에서 알 수 있는 것 |
|---|---|
| 함수가 운영 프로젝트에 배포됐는지 | 배포 스크립트·CI 가 없다 |
| 세 env 의 실제 값과 주입 방식 | 이름과 누락 시 500 이라는 것뿐 |
| `verify_jwt` 등 함수별 설정 | `supabase/config.toml` 이 없다 |
| `profiles.id` 의 FK·cascade | 3절 |
| `0003`·`0004` 가 운영 DB 에 적용됐는지 | 마이그레이션 파일만 있다 |
| 배포 시점에 `esm.sh/@supabase/supabase-js@2` 가 어느 2.x 로 풀리는지 | 메이저만 고정. 웹 앱은 `package.json` 에서 `^2.110.0` |

## 9. 이전 기록

소스로 다시 만들 수 없는 결정과 경위를 원래 날짜와 함께 옮겼다.

| 날짜 | 출처 | 내용 |
|---|---|---|
| 2026-06-12 | 기존 README, 65f0ffd | 배포는 "검토 후 직접 실행 — 자동 deploy 안 함"으로 정했다. 같은 커밋에서 Deno 코드인 `supabase/functions` 를 tsconfig·eslint 검사에서 뺐다 |
| 2026-06-12 | 기존 README | 확인 게이트를 "확인 모달 + `삭제` 입력 + 비밀번호 재인증" 3중으로 설계했다. 당시 OAuth 전용 사용자는 비밀번호가 없어 셀프 탈퇴를 못 했고, 후속 작업으로 남겼다 |
| 2026-09-10 | fdb116b (#32) 커밋 메시지 | OAuth 전용 사용자는 재인증 없이 2중 게이트로 진행하게 했다. 이유: "로그인 세션 자체가 본인 확인이므로 안전". 인증 수단 조회가 실패하면 보수적으로 비밀번호를 요구한다 |
