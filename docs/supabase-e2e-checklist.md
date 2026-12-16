# Supabase live 모드 수동 검증 체크리스트

> 이 문서는 실환경 수동 검증용이다. 2026-12-15에 추가된 자동 테스트는 외부 API 응답을 모의한다. 아래 실환경 확인란은 별도로 관리한다.

> 기존 기준일: 2026-12-14 · 기준: 소스 코드 (커밋 33a7cf4 + 작업 브랜치)
> 데이터 모드 live 상태에서 실제 Supabase 프로젝트에 붙은 앱을 브라우저로 직접 조작하고, 화면 결과와 DB 결과를 함께 확인하는 체크리스트다. 아래 체크박스는 모두 아직 확인하지 않은 상태다.

## 2026-12-16 변경 후 우선 검증

기존 본문은 12월 14일 기준이다. 변경된 흐름은 아래 기대 결과를 우선한다. 테스트용 프로젝트와 결제 테스트 상점에서 실행한다. 모의 응답으로 통과한 항목도 실제 브라우저와 DB에서 확인하기 전에는 체크하지 않는다.

| 확인 | 재현 순서 | 기대 결과 | 로컬 회귀 테스트 |
| --- | --- | --- | --- |
| [ ] 로그인 복귀 | 로그아웃 후 메모 상세 링크를 열고 가입 화면을 거쳐 로그인한다. Google 로그인 취소 후에도 다시 시도한다. | 원래 메모 ID와 경로를 유지한다. 취소 시 재시도 안내가 보인다. | `tests/auth-flow.test.ts` |
| [ ] 복구 메일 | 메모에서 로그인으로 이동해 재설정을 신청하고 같은 브라우저에서 완료한다. 별도 요청은 다른 브라우저에서 토큰 해시 링크로 연다. | 같은 브라우저에서는 원래 경로로, 복귀 정보가 없는 브라우저에서는 대시보드로 이동한다. | `tests/auth-recovery.test.ts` |
| [ ] 거래 누락 | 조회 상한보다 거래가 많은 계정으로 로그인한다. 동일 시각 거래를 경계에 두고 DB와 전체 CSV의 행 수·부호 포함 합계를 비교한다. | 각 거래가 한 번씩 포함된다. 두 번째 페이지 오류 시 부분 목록으로 교체하지 않고 오류를 표시한다. | `tests/persistence.test.ts` |
| [ ] 분류 충돌 | 같은 계정의 두 탭에서 새 지출 분류를 사용한 거래를 각각 저장한다. | 분류는 하나이고 두 거래가 모두 남는다. 먼저 정한 분류 색과 순서를 유지한다. | `tests/persistence.test.ts` |
| [ ] 계정 전환 | 테스트 DB에 A와 B의 고정 정보와 같은 날짜의 일일 기록을 준비한다. A → B → A로 로그인하며 조회 응답을 비교한다. | 각 계정에서 자기 기록만 보인다. A의 기록을 삭제해도 B의 기록이 남는다. | `tests/persistence.test.ts`, `tests/account-switch.test.ts` |
| [ ] 구독 | 월 31일 구독을 저장하고 다시 로그인해 연 5월 7일로 바꾼 뒤 일시정지한다. | 월 31일이 없는 달은 건너뛴다. 수정 후 분류와 연 결제일이 유지되고 활성 합계에서 빠진다. | `tests/subscriptions.test.ts`, `tests/persistence.test.ts` |
| [ ] 모바일 입력 | 내일 23시 30분 일정을 저장하고 날짜를 옮긴다. 거래의 금액을 바꾸고 메모를 지운 뒤 다시 연다. | 저장한 날짜로 캘린더가 이동한다. 종료 시각만 입력하면 저장을 막는다. 거래 금액이 갱신되고 메모는 비어 있다. | `e2e/mobile-flows.spec.ts` |
| [ ] 결제 복귀 | Free 계정으로 테스트 결제 후 모바일 홈으로 돌아간다. 웹훅이 늦게 도착하는 동안 설정 화면을 열지 않는다. | 복귀 직후와 2·5·10·20·30초에 플랜을 재조회하고 Pro 확인 시 중단한다. 이미 Pro이면 결제를 다시 생성하지 않는다. | `tests/checkout-return.test.ts`, `tests/server/payment-flow.test.ts` |

## 0. 읽는 법

| 표기 | 의미 |
| --- | --- |
| `- [ ]` | 아직 확인하지 않은 항목. 확인했으면 `[x]`로 바꾸고 같은 줄 끝에 날짜·확인자·결과를 적는다 |
| **확인 포인트** | 코드를 읽어 보니 결함이 의심되는 곳. 정상인지 재현되는지 반드시 기록한다 (모음: §9.1) |
| `(경로)` | 근거가 되는 소스. 경로는 레포 루트 기준 |
| "현재 동작" | 미완성이지만 코드가 의도적으로 그렇게 동작함. 결함으로 올리지 말고 §9.2와 대조한다 |

- 거래·일정 모달에서 저장 실패 시 입력이 유지되고 재시도할 수 있어야 한다. 각 단계에서 화면, 응답 코드, DB 값을 함께 확인한다.
- 저장·삭제 후 Network에서 같은 목록의 추가 GET이 없는지 확인한다. 저장한 값은 다시 로그인한 후에도 일치해야 한다. 수정이 실패하면 거래·일정·체크리스트는 낙관적으로 바꿔 둔 화면 값이 원래대로 되돌아간다.
- 결함 수정 위치: `src/data/source/supabase.ts`, `src/data/source/mappers/*`.
- 범위 밖 항목: `/tools/*`와 연봉·대출 계산기(Supabase를 쓰지 않음), Supabase env가 없을 때 쓰는 localStorage mock 인증(`src/data/auth.ts`).

### 공개 전 우선 확인할 흐름

- [ ] 가입 동의 화면에서 이용약관과 개인정보처리방침 원문을 열 수 있다. 현재 저장소에 승인된 문서와 링크가 없다.
- [ ] 실제 복구 메일로 비밀번호를 재설정할 수 있고 만료된 링크와 일반 로그인 세션은 복구 화면에서 구분된다.
- [ ] PC 전역 검색에서 거래·일정을 고르면 해당 편집창이 열린다. 메모 링크를 PC와 모바일에서 각각 열어 같은 기록인지 확인한다.
- [ ] 테스트 계정으로 메모·홈 스티커를 연달아 편집한다. 저장 중 연결을 끊었다가 복구하고 재시도한 뒤 새로고침해 최신 입력을 확인한다.
- [ ] 플랜 조회 중이거나 조회가 실패한 상태, 이미 Pro인 상태에서 PC와 모바일 모두 구매를 시작하지 않는다.

## 1. 사전 준비

### 1.1 실행 환경

| 항목 | 내용 | 근거 |
| --- | --- | --- |
| 실행 | `pnpm install` → `pnpm dev` → http://localhost:3000 | `package.json` |
| 필수 env | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`. 라우트 가드는 이 두 값만 읽는다. `VITE_*` 폴백은 브라우저 클라이언트에서만 쓴다 | `proxy.ts`, `src/lib/supabase/index.ts` |
| 결제·탈퇴·webhook env | `SUPABASE_SERVICE_ROLE_KEY`, `LEMONSQUEEZY_API_KEY` / `_STORE_ID` / `_VARIANT_ID` / `_VARIANT_ID_YEARLY`, `LEMONSQUEEZY_WEBHOOK_SECRET`, `TOSS_WEBHOOK_SECRET`. 웹훅 시크릿을 비워 두면 503을 반환한다 | `.env.example` |
| 데이터 모드 | 기본값은 `live`이고 저장되지 않는다(새로고침하면 다시 live). 데모(mock) 전환은 dev 서버의 Tweaks 패널에서만 할 수 있고, production 빌드에는 패널이 없다 | `src/store/dataMode.ts`, `app/dashboard/layout.tsx` |
| 화면 폭 | 폭이 768px 이하이거나 Tweaks의 '모바일 강제'를 켜면 `/dashboard/*`의 어느 주소에서든 모바일 앱 하나만 렌더된다. 설정 페이지와 계정 삭제는 PC 폭에서만 열린다 | `app/dashboard/layout.tsx` |
| DB 조회 | RLS를 우회할 수 있는 SQL 콘솔(대시보드 SQL Editor 등). 앱 화면은 RLS가 적용된 결과다 | — |
| 테스트 계정 | 이메일 가입 계정 A·B와 Google 계정 1개를 권장한다 | — |

### 1.2 DB 스키마 의존성

저장소에 있는 마이그레이션은 `0003`~`0013`다. `0001`·`0002`는 없어서 `profiles` 테이블 DDL, `set_updated_at()`, `handle_new_user` 최초본을 저장소에서는 확인할 수 없다. `0004`는 `handle_new_user`를 "확장"으로 다시 정의하고, `0006`은 `profiles` 정책을 다시 작성한다. **대상 DB에 어디까지 적용됐는지는 저장소에서 확인할 수 없으므로** 테스트 전에 직접 확인한다.

| 마이그레이션 | 미적용 시 영향 |
| --- | --- |
| `0003`, `0004` | 도메인 테이블 10개와 RLS, 가입 시 카테고리 21개 시드 |
| `0005` | 메모·스티커·거래 저장 전체. 매퍼가 `folder`/`starred`, `emoji`, `description`을 항상 보낸다 |
| `0006` | RLS 정책을 `(select auth.uid())`로 다시 작성. 판정 결과는 같고 성능만 다르다 |
| `0007` | FK 인덱스. 기능 영향 없음 |
| `0008` | 체크리스트 저장 전체. `toRow`가 `completed_at`을 항상 보낸다 (`mappers/checklist.ts`) |
| `0009` | 환경설정 동기화. 실패해도 에러 없이 로컬 값만 유지된다 (`src/data/source/preferences-remote.ts`) |
| `0010` | 일정 저장 전체. `toRow`가 `cat`/`place`/`alarm`을 항상 보낸다 (`mappers/events.ts`) |
| `0011` | 플랜 조회와 webhook의 플랜 갱신 |
| `0012` | webhook 중복 차단. 없으면 경고 로그를 남기고 멱등성 없이 진행한다 (`src/lib/webhooks/dedup.ts`) |
| `0013` | 일반 사용자 요청에서 profiles.plan 및 plan_updated_at 변경 방지 |

### 1.3 저장소 밖 설정 (확인 불가 — 직접 확인)

- Supabase Auth: Google provider, 리다이렉트 허용 목록(`<origin>/auth/callback`, 비밀번호 재설정 복귀 주소 `<origin>`), 이메일 확인 on/off, Site URL, SMTP, 비밀번호 최소 길이.
- Edge Function `delete-account`의 배포 여부와 함수 secret `SUPABASE_SERVICE_ROLE_KEY` (절차: `supabase/functions/delete-account/README.md`).
- LemonSqueezy store·variant·webhook URL과 signing secret (절차: `README.md` 결제 플로우).

## 2. 인증·접근

### 2.1 라우트 가드

- [ ] 로그아웃 상태에서 `/dashboard/memo`에 접속하면 `/login?next=%2Fdashboard%2Fmemo`로 리다이렉트된다 (`proxy.ts`, matcher `/dashboard/:path*`).
- [ ] 그 화면에서 이메일로 로그인하면 `/dashboard/memo`로 이동한다. `next`가 없으면 `/dashboard`로 간다 (`app/(auth)/login/page.tsx`).
- [ ] 로그인 상태에서 `/`에 접속하면 `/dashboard`로 이동한다 (`app/page.tsx`).
- [ ] `/tools/crop`, `/tools/pdf`는 로그아웃 상태에서도 열린다.

### 2.2 이메일 가입·로그인 + `handle_new_user`

현재 동작:
- 가입 버튼은 이름·이메일·필수 약관 동의·비밀번호 8자 이상을 모두 채워야 활성화된다 (`src/screens/auth/PcSignup.tsx`, `MobileSignup.tsx`). 그래서 "비밀번호가 너무 짧아요" 에러는 UI로 재현할 수 없다.
- 가입할 때 이름을 `user_metadata.display_name`으로 보내고, `emailRedirectTo`는 지정하지 않는다 (`src/data/auth.ts` `signUp`). 인증 메일 링크가 어디로 돌아오는지는 Supabase Site URL 설정에 달려 있다(확인 불가).
- 가입 화면에는 로그인 상태가 되면 이동시키는 코드가 없다 (`app/(auth)/signup/page.tsx`).

- [ ] 새 이메일로 가입한다. 이메일 확인이 ON이면 "이메일 확인하세요. 받은 편지함의 인증 링크를 눌러 가입을 완료해주세요."가 뜬다. OFF이면 세션은 생기지만 가입 화면에 그대로 남으므로, `/dashboard`로 직접 이동해 로그인 상태인지 확인한다.
- [ ] 인증 메일 링크를 누른 뒤 앱으로 돌아왔을 때 로그인 상태인지 확인한다(복귀 주소도 기록).
- [ ] DB: 기본 카테고리 21개가 생성됐는지 확인한다 (`supabase/migrations/0004_finance_calendar.sql`).

  ```sql
  select kind, count(*) from public.categories
  where user_id = (select id from auth.users where email = '<이메일>')
  group by kind;
  -- 기대: income 3 · expense 10 · subscription 8
  ```

- [ ] DB: `profiles` 행이 있고, `display_name`이 가입 폼의 이름이며(트리거는 `raw_user_meta_data->>'display_name'`을 쓰고 없으면 이메일 `@` 앞부분), `plan = 'free'`인지 확인한다 (`0004`, `0011`).

  ```sql
  select id, display_name, preferences, plan, plan_updated_at
  from public.profiles
  where id = (select id from auth.users where email = '<이메일>');
  ```

- [ ] 이미 가입된 이메일로 다시 가입하면 "이미 가입된 이메일이에요."가 뜨는지 기록한다. 이 문구는 Supabase 에러 문자열을 매핑한 것이라(`translateError`), Supabase가 실제로 그 에러를 돌려주는지는 프로젝트 설정에 따라 다르다(확인 불가).
- [ ] 비밀번호를 틀리게 로그인하면 "이메일 또는 비밀번호가 올바르지 않아요."가 뜬다.
- [ ] 이메일 확인이 ON일 때 미인증 계정으로 로그인하면 "이메일 인증을 먼저 완료해주세요."가 뜬다.

### 2.3 Google OAuth

현재 흐름: 로그인·가입 화면의 Google 버튼 → `signInWithOAuth`(`prompt=select_account`, `redirectTo=<origin>/auth/callback[?next=]`) → `app/auth/callback/route.ts`가 code를 세션 쿠키로 교환 → `next`로 리다이렉트(내부 경로만 허용, 기본값 `/dashboard`). `next`를 넘기는 화면은 **PC 로그인 화면뿐**이다 (`src/screens/auth/PcLogin.tsx`). 모바일 로그인·가입과 PC 가입 화면은 넘기지 않는다.

- [ ] PC 폭 `/login`에서 Google로 로그인하고 계정을 선택하면 `/dashboard`로 간다. 사이드바에 Google 이름과 아바타가 보인다(`user_metadata`의 `full_name`/`name`, `avatar_url`/`picture`).
- [ ] 로그아웃 상태에서 `/dashboard/calendar`에 접속한 뒤 `/login?next=…` 화면에서 Google로 로그인하면 `/dashboard/calendar`로 돌아온다.
- [ ] 모바일 폭에서 Google로 로그인하면 항상 `/dashboard`로 간다.
- [ ] DB(첫 Google 로그인): 카테고리 21개가 있고, `profiles.display_name`이 **이메일 `@` 앞부분**이다. 트리거는 `display_name` 메타만 읽기 때문이다. 화면의 Google 이름은 `user_metadata`에서 읽은 값이다.
- [ ] `/auth/callback`을 code 없이 열면 `/login?error=oauth_missing_code`로 이동한다. 로그인 화면은 `error` 쿼리를 읽지 않으므로 안내 문구가 나오지 않는 것이 현재 동작이다.

### 2.4 비밀번호 재설정

| 화면 | 동작 | 근거 |
| --- | --- | --- |
| `/forgot` (PC·모바일) | `resetPasswordForEmail(email, { redirectTo: origin + "/auth/callback?next=/reset-password" })` 호출 후 "메일을 보냈어요" 화면. 60초 뒤 다시 보내기 가능 | `src/screens/auth/PcForgot.tsx`, `MobileForgot.tsx`(`mode="request"`), `src/data/auth.ts` |
| 메일 링크로 복귀 | `/auth/callback` 이 `code`(PKCE) 또는 `token_hash` 를 세션으로 바꾸고 `/reset-password` 로 보낸다. 실패하면 `/forgot?error=link_expired \| other_browser` | `app/auth/callback/route.ts` |
| `/reset-password` | 복구 전용 쿠키와 검증한 세션이 일치하면 새 비밀번호 폼(8자 이상, 확인 일치) → `supabase.auth.updateUser({ password })` → 완료 화면에서 `/dashboard`. 일반 로그인 세션만 있거나 복구 기한이 지나면 "링크가 만료됐어요" + 다시 요청 | `app/(auth)/reset-password/page.tsx`, `PcForgot`/`MobileForgot`(`mode="reset"`) |

- [ ] 복구 서명 키를 설정한 뒤 SMTP와 리다이렉트 주소를 확인한다. PKCE는 메일을 요청한 브라우저, `token_hash` 형식은 다른 브라우저에서도 확인한다.
- [ ] 복구 성공 후 같은 링크를 다시 열거나 다른 계정으로 전환해도 새 비밀번호를 입력할 수 없는지 확인한다. 복구 콜백을 마치고 10분이 지나면 링크 재요청을 안내해야 한다.

### 2.5 로그아웃 · 계정 전환 · 데이터 모드

- [ ] PC 사이드바에서 로그아웃하면 `/login`으로 간다(live 모드에서 guest가 되면 레이아웃이 리다이렉트) (`src/components/Shell.tsx`, `app/dashboard/layout.tsx`).
- [ ] A로 데이터를 만들고 로그아웃한 뒤 B로 로그인한다. A의 데이터와 카테고리가 한 번도 보이지 않아야 한다. 데이터 소스의 mode·user가 바뀌면 `queryClient.clear()`와 카테고리 캐시 초기화가 실행된다 (`src/data/source/index.ts`, `app/dashboard/layout.tsx`).
- [ ] 같은 계정으로 두 브라우저를 연다. 한쪽에서 바꾼 내용은 다른 쪽에서 **새로고침해야** 보인다(realtime 구독 코드 없음).
- [ ] (dev 전용) Tweaks > 데이터 모드를 '데모(시드)'로 바꾸면 상단에 데모 배너가 뜨고 시드 데이터가 보인다. 이때 바꾼 내용은 메모리에만 있고 DB에는 남지 않는다. 배너 버튼을 누르면 live로 돌아가 내 데이터를 다시 불러온다. 새로고침해도 live가 된다.

## 3. 도메인 데이터 (PC 폭)

공통 절차: 추가 → 새로고침 → 수정 → 새로고침 → 삭제 → 새로고침. 단계마다 Network 응답이 2xx인지 확인한다.

| 도메인 | 테이블 | 진입점 | 저장 시점 |
| --- | --- | --- | --- |
| 거래 | `transactions` (+`categories`) | 홈 가계부 카드, `/dashboard/ledger`, `/dashboard/txns`의 추가 → 거래 모달. 목록 항목 클릭 → 수정 모달 | 모달에서 저장 |
| 일정 | `calendar_events` | `/dashboard/calendar` 추가, 선택한 날짜의 추가, 홈 미니 달력 날짜 → 일정 모달 | 모달에서 저장 |
| 스티커 메모 | `sticky_notes` | 홈 스티커 보드 | 추가는 즉시, 제목·본문은 포커스 아웃 시 |
| 체크리스트 | `checklist_items` | 홈 체크리스트 | Enter·클릭 즉시 |
| 오늘의 한 줄 | `daily_logs` | 홈 스티커 보드 아래 | 무드는 클릭 즉시, 본문은 포커스 아웃 시 |
| 자주 쓰는 정보 | `pinned_info` | 홈 스티커 보드 아래 | 추가는 즉시, 편집은 Enter·Esc·포커스 아웃 시 |
| 메모 | `notes` | `/dashboard/memo` | 본문은 800ms 디바운스, 제목은 포커스 아웃 시, 토글은 즉시 |
| 정기구독 | `subscriptions` (+`categories`) | `/dashboard/subs` 추가 → 구독 추가 시트 | 시트에서 저장 |

### 3.1 거래 (`transactions`)

- [ ] 거래 모달 빠른 입력(지출)에 `스타벅스 5000 식비`를 넣고 저장하면 목록에 나타나고, 새로고침해도 남아 있다.
  - DB: `kind='expense'`, `amount=5000`(양수로 저장, 화면은 음수), `description='스타벅스'`, `category_id`가 `('expense','식비')`를 가리키고, `account_id`는 null이다.
- [ ] 한국 시간 월초 08:30 거래를 추가하고 수정·새로고침·재로그인 후에도 날짜와 시각이 같은지 확인한다.
- [ ] 수입 빠른 입력에 `월급 3200000`을 넣으면 `categories`에 `('income','월급')` 행이 새로 생긴다. 가입 시드의 수입 카테고리는 급여·부수입·환불뿐이라, 모달의 수입 카테고리(월급·보너스·부수입·환급·기타) 중 시드에 없는 이름은 저장할 때 생성된다 (`mappers/categories.ts` `resolveCategoryId`).
- [ ] 목록 항목을 클릭해 수정 모달을 연다. 금액·수입/지출·카테고리·내용·메모를 바꿔 저장하면 새로고침 후에도 유지된다. **날짜·시간·결제수단 칸은 바꿔도 저장되지 않는 것이 현재 동작이다**(uncontrolled 입력이고 저장 payload에 없음).
- [ ] 수정 모달에서 삭제를 확인하면 목록과 DB에서 사라진다.
- [ ] `/dashboard/txns` 상세 패널에서 복제를 누르면 수정 모달이 id 없이 열리고, 저장하면 `(복제)`가 붙은 새 행이 생긴다. 같은 패널의 삭제 버튼은 onClick이 없어 아무 동작도 하지 않는다 (`src/screens/txns/TxnsPage.tsx`).
- [ ] 영수증을 첨부해도 DB는 바뀌지 않는다(`onAttach`는 `console.log`, OCR 결과는 고정 mock) (`src/screens/ledger/ReceiptUploadModal.tsx`).

### 3.2 일정 (`calendar_events`)

- [ ] 캘린더 추가 → 빠른 입력에 `내일 오후 3시 미팅`을 넣으면 내일 15:00 일정이 생기고 카테고리 색이 자동으로 정해진다. 새로고침해도 남아 있다.
- [ ] 선택한 날짜에서 일정을 추가하면(날짜 미리 채워짐) 상세 폼이 열린다. 제목은 필수이고, 종료가 시작보다 이르면 저장할 수 없다. 카테고리·색·장소·메모·알림(신규 기본값 15분 전)·반복을 입력해 저장한 뒤 다시 열었을 때 값이 그대로인지 확인한다.
  - DB: `cat`, `color`, `place`, `description`, `alarm`(분 단위, '없음'이면 null), `recurrence_rule`(`매일`/`매주`/`매월`, 없으면 null) (`0010`, `mappers/events.ts`).
- [ ] 종일 일정은 `all_day=true`로 저장되고 시간이 표시되지 않는다. 시간을 비운 일정은 `00:00`·종료 없음으로 저장되고, 새로고침 후 시간 미지정 일정으로 복원된다.
- [ ] 수정 후 저장, 삭제 확인이 각각 DB에 반영된다.
- [ ] 홈 미니 달력에서 날짜를 고르고 추가하면 같은 모달이 날짜가 채워진 채 열린다. 미니 달력 옆 빠른 메모는 화면 상태일 뿐이라(`src/screens/home/HomePage.tsx` `useState`) 새로고침하면 초기값으로 돌아가고 DB와 무관하다.

### 3.3 스티커 메모 (`sticky_notes`)

- [ ] 색을 고르고 추가하면 제목 '새 메모' 카드가 생기고 새로고침해도 남는다. 3개가 되면 추가 버튼이 비활성화된다 (`src/data/sticky-notes.ts`, `src/screens/home/StickyNotes.tsx`).
- [ ] 제목·본문을 입력하는 동안에는 요청이 없고, 포커스가 빠질 때 한 번 upsert된다 (`src/hooks/useQueuedPatch.ts`). 새로고침 후 한글이 자모 분리 없이 보인다(NFC 정규화).
- [ ] 닫기 버튼을 누르면 삭제된다.

### 3.4 체크리스트 (`checklist_items`)

- [ ] 입력 후 Enter를 누르면 추가된다. 7개가 되면 입력창이 비활성화된다 (`src/screens/home/Checklist.tsx`).
- [ ] live 모드에서는 새 항목의 시간 줄이 비어 보이는 것이 현재 동작이다(`due_at`을 쓰지 않음. 이전 문서 B5).
- [ ] 항목을 클릭하면 `done=true`가 되고 `completed_at`이 기록된다. 다시 클릭하면 해제되고 `completed_at`이 null이 된다. 새로고침 후 완료 항목은 구분선 아래에 완료 시각 순으로 놓인다.
- [ ] 휴지통 버튼을 누르면 삭제된다.
- [ ] **확인 포인트 — 순서**: `toRow`가 `position`을 보내지 않아 모든 행이 0으로 저장되는데, 조회는 `position`으로만 정렬한다. 저장 후 재조회나 새로고침 때 미완료 항목 순서가 입력 순서와 달라지는지 기록한다.

### 3.5 오늘의 한 줄 (`daily_logs`)

- [ ] 무드를 클릭하면 바로 저장된다. 본문을 입력하고 포커스를 빼면 저장된다. 새로고침해도 유지된다.
- [ ] DB: 같은 날 여러 번 저장해도 `(user_id, date)` 행은 하나뿐이다(unique 제약 + `onConflict: 'user_id,date'`) (`src/data/source/supabase.ts`). `date`는 브라우저의 로컬 날짜다.

  ```sql
  select date, count(*) from public.daily_logs
  where user_id = '<uid>' group by date having count(*) > 1;  -- 0행
  ```

- [ ] 무드를 고르지 않고 본문만 저장하면 `mood='calm'`으로 저장된다. 저장 전 화면은 기록이 없을 때 'fire' 무드가 선택된 것처럼 보이므로 저장 후 무드 표시가 바뀐다. 이것이 현재 동작이다 (`src/data/daily-log.ts`, `StickyNotes.tsx`).

### 3.6 자주 쓰는 정보 (`pinned_info`)

- [ ] 핀을 추가하면 label '새 메모', value '내용 입력…'인 행이 생긴다.
- [ ] 라벨이나 내용을 클릭해 편집하고 Enter·Esc·포커스 아웃 중 하나를 하면 저장된다(값이 바뀐 경우에만).
- [ ] 복사는 클립보드에만 들어가고 DB와 무관하다. 닫기 버튼을 누르면 삭제된다.
- [ ] **확인 포인트 — 순서**: 3.4와 같은 문제다. `position`이 항상 0이다.

### 3.7 메모 (`notes`)

- [ ] 새 메모를 만들면 '제목 없는 메모'가 생긴다. 폴더는 현재 선택한 폴더이고, 전체·즐겨찾기·휴지통에서 만들면 `personal`이 된다.
- [ ] **확인 포인트 — 새 메모 선택**: 화면은 임시 숫자 id(`Date.now()`)로 새 메모를 선택하는데, 저장된 id는 uuid라 서로 맞지 않는다. 그래서 목록 첫 항목이 열리고, 고정 메모가 있으면 새 메모 대신 고정 메모가 열릴 수 있다 (`src/screens/memo/MemoPage.tsx` `newMemo`·`filtered`, 이전 문서 B7).
- [ ] 본문을 입력하면 약 0.8초 뒤 HTML로 자동 저장된다(`getHTML`). 0.8초 안에 다른 메모로 전환하면 대기 중인 본문이 그 자리에서 저장된다. 제목은 포커스 아웃 시 저장된다. 태그는 Enter나 쉼표로 추가하고 ×나 빈 칸에서 Backspace로 지운다.
- [ ] 별표·고정 토글이 새로고침 후에도 유지되고, 고정 메모가 목록 위에 온다.
- [ ] 삭제하면 브라우저 확인창이 뜨고 DB에서 **영구 삭제**된다. 휴지통 폴더는 항상 비어 있다 (`src/data/memos.ts`).
- 기존 메모의 폴더를 바꾸는 UI는 없다.

### 3.8 정기구독 (`subscriptions`)

- [ ] 추가 버튼으로 구독 추가 시트를 연다(모바일과 같은 컴포넌트, `src/screens/mobile/sheets/AddSubSheet.tsx`). 이름·금액(필수), 카테고리(엔터·업무·유틸·기타), 주기(월·년), 결제일(1~31)을 입력해 저장하면 목록에 나타나고 새로고침해도 남는다.
  - DB: `cycle`은 `monthly`/`yearly`, `next_billing_at`은 **올해 이번 달의 결제일**, `active=true`. `category_id`는 `('subscription','엔터')` 같은 카테고리를 가리킨다. 가입 시드의 구독 카테고리 이름과 달라서 '기타'를 빼면 새로 생성된다. 결제수단 선택은 저장되지 않는다.
- [ ] **확인 포인트 — 결제일**: 이번 달에 없는 날짜(30일이 없는 달의 30·31일 등)를 고르면 `next_billing_at`이 존재하지 않는 날짜 문자열이 되어 저장이 실패할 수 있다 (`mappers/subscriptions.ts` `toRow`).
- [ ] 카드의 편집 아이콘을 누르면 수정 모달이 열리지만, 저장·삭제 버튼은 모달만 닫고 DB는 바꾸지 않는다. 이것이 현재 동작이다 (`src/screens/subs/SubsPage.tsx` `SubEditModal`).
- 화면에 나오는 사용량·절약 분석 데이터는 정적 시드다 (`src/data/subscriptions.ts` `SUBSCRIPTION_USAGE_SEEDS`).

## 4. 모바일 폭(≤768px) 진입점

하단 탭은 홈·가계부·+·캘린더·메뉴다. + 버튼은 탭에 따라 거래·일정·구독 시트를 연다 (`src/screens/mobile/MobileApp.tsx`).

- [ ] 홈 체크리스트의 추가·토글·삭제가 저장된다. 단 토글해도 `completed_at`이 기록되지 않는다 (`src/screens/mobile/tabs/Home.tsx` `toggle`).
- [ ] 홈·가계부 탭에서 거래 행을 스와이프해 삭제하면 DB에서 지워진다.
- [ ] 홈·가계부 탭에서 + 거래 추가 시트의 저장 버튼은 시트만 닫는다. DB가 바뀌지 않는 것이 현재 동작이다 (`AddTxnSheet.tsx`).
- [ ] 모바일 캘린더에서 23:30 일정을 저장하고 새로고침 후 확인한다. 신규 일정의 id는 DB가 생성한다.
- [ ] 메뉴 > 구독 > +로 연 구독 추가 시트가 저장된다(3.8과 같음).
- [ ] 메뉴 > 프로필에서 이름을 편집하면 화면에만 반영되고, 새로고침하면 원래 이름으로 돌아간다 (`EditProfileSheet` → `setName`만 호출).
- [ ] 메뉴 > 프로필 > 비밀번호 변경은 재설정 메일을 보낸다 (`ChangePasswordSheet.tsx`). Google 전용 계정에는 provider 계정 설정 안내가 나온다.
- [ ] 메뉴 > 테마·알림 설정 변경이 `profiles.preferences`에 반영된다(§5.3).
- [ ] 메뉴 > 프로필 > 데이터 내보내기를 누르면 `dayflow-transactions-YYYY-MM-DD.csv`가 받아진다.
- 거래 상세 시트의 다시 분류·메모 편집·거래 삭제 버튼은 아무 동작도 하지 않는다 (`ReceiptSheet.tsx`).
- 모바일 폭에는 설정 페이지와 계정 삭제 진입점이 없다.

## 5. 설정 (PC 폭 `/dashboard/settings?tab=…`)

사이드바 하단의 설정 아이콘으로 들어간다. 탭은 `profile|appearance|ledger|notifications|tools|security|data|account`이다 (`src/screens/settings/SettingsPage.tsx`).

### 5.1 프로필

- [ ] 이름을 바꿔 저장하면 "저장됐어요."가 뜨고 사이드바 이름이 바뀐다. DB에서는 `auth.users`의 `user_metadata.display_name`과 `profiles.display_name`이 둘 다 바뀐다 (`src/data/auth.ts` `updateDisplayName`).

### 5.2 보안 (비밀번호 변경)

- [ ] 이메일 계정: 현재 비밀번호와 새 비밀번호(6자 이상)를 두 번 입력하면 "비밀번호가 변경되었어요."가 뜬다. 로그아웃 후 새 비밀번호로 로그인되는지 확인한다. 재인증은 `signInWithPassword`를 다시 호출하는 방식이다.
- [ ] 현재 비밀번호가 틀리면 "현재 비밀번호가 올바르지 않아요.", 새 비밀번호 두 칸이 다르면 "두 비밀번호가 일치하지 않아요."가 뜬다.
- [ ] Google 전용 계정에서는 폼이 비활성화되고 Google 계정 설정(`myaccount.google.com/security`) 링크가 나온다 (`src/lib/auth/hasPassword.ts`, `Security.tsx`).

### 5.3 환경설정 동기화 (`profiles.preferences`, `0009`)

| 시점 | 동작 (`src/data/preferences.ts`) |
| --- | --- |
| 로그인 후 대시보드 진입 | 서버 설정을 읽고 해당 계정의 미저장 변경분만 합친다. 조회 실패 시 서버에 쓰지 않는다 |
| 값 변경 | 600ms 디바운스 뒤 blob 전체를 update한다 |
| 제외 키 | `authed`, `forceMobile`, `authPreview` |
| 실패 | 에러 없이 무시하고 로컬(`localStorage` `dayflow.preferences`) 값만 유지한다 |
| 데이터 모드 | 상관없음. 로그인만 돼 있으면 데모 모드에서도 동기화된다 |

저장되는 조작: PC 테마·외관(다크·포인트 컬러·달력 표시), 홈 상단 테마 토글, PC 가계부 설정(월급일 유형·월급일·주기 시작일·기본 통화), 모바일 테마(다크·포인트 컬러·글꼴·글자 크기·목록 간격·종이 질감·햅틱), 모바일 알림(`notifications` 객체), dev Tweaks.

- [ ] 다크 모드를 켜고 약 1초 뒤 `profiles.preferences->>'dark'`가 `true`인지 확인한다.
- [ ] 다른 브라우저에서 같은 계정으로 로그인하면 다크·포인트 컬러·월급일이 그대로 적용된다. 이미 열려 있던 탭은 새로고침해야 반영된다.
- [ ] Tweaks에서 '모바일 강제'를 켜도 DB blob에 `forceMobile`이 들어가지 않는다.
- [ ] PC 외관의 기본 글꼴·글자 크기 select는 바꿔도 저장되지 않는다(onChange 없음, '준비중' 표시도 없음) (`src/screens/settings/sections/Appearance.tsx`).
- [ ] 같은 기기에서 A 로그아웃 후 B로 로그인한다. A의 설정이 B에 저장되지 않고, 조회 실패 시 서버에 로컬 값이 올라가지 않는지 확인한다.

### 5.4 데이터

- [ ] 가계부 내보내기를 누르면 `dayflow-ledger-YYYY-MM-DD.csv`가 받아진다(BOM 포함, 헤더: 날짜·시간·구분·내용·카테고리·결제수단·금액·메모).
- [ ] 전체 내보내기를 누르면 `dayflow-export-YYYY-MM-DD.json`이 받아진다(`version: 1`, transactions·events·memos·stickyNotes·checklist·subscriptions·pinnedInfo가 들어 있고 **daily_logs는 빠져 있음**) (`src/screens/settings/sections/Data.tsx`, `src/lib/exportData.ts`). 파일명의 날짜는 로컬 날짜 기준이다.
- 계정 삭제는 §7에서 다룬다.

## 6. 플랜·결제

### 6.1 현재 구조

| 단계 | 동작 | 근거 |
| --- | --- | --- |
| 표시 가격 | 월 3,900원 / 년 39,000원, 무료 체험 3일. 표시용 값이고 실제 청구액은 LemonSqueezy variant가 정한다 | `src/lib/payments/pricing.ts` |
| 시작 | PC 설정 > 계정·결제는 연간으로 고정. 모바일 프로필 > 업그레이드 시트는 월·년 중 선택(기본 년) | `sections/Account.tsx`, `UpgradeSheet.tsx` |
| `POST /api/checkout` | 비로그인이면 401, 이미 Pro이면 409, 플랜 확인 실패는 503, LS env가 없으면 501, LS API가 실패하면 502, 성공하면 hosted checkout URL을 돌려준다. `custom.user_id`에 Supabase user id를 넣는다. 연간 variant가 없거나 두 주기에 같은 ID가 설정되면 연간 요청은 501이다. `redirect_url = <설정한 사이트 주소>/dashboard?upgraded=1` | `app/api/checkout/route.ts`, `src/lib/payments/lemonsqueezy.ts` |
| 복귀 | `?upgraded=1`을 감지하면 플랜 쿼리를 무효화하고 파라미터를 지운다 | `src/components/UpgradeReturnWatcher.tsx` |
| webhook | LS는 설정한 모드·스토어·상품과 일치하는 결제 완료 주문과 구독 상태만 반영한다. 청구서 이벤트는 무시한다. Toss: `PAYMENT.DONE`은 pro, `PAYMENT.CANCELED`/`SUBSCRIPTION.CANCELED`는 free | `app/api/webhooks/{lemonsqueezy,toss}/route.ts` |
| 중복·순서 | `webhook_events`의 `(provider, event_id)`를 먼저 선점하고, `plan_updated_at` 워터마크보다 오래된 이벤트는 무시한다 | `src/lib/webhooks/dedup.ts`, `src/lib/payments/plan-sync.ts` |
| 플랜 사용처 | PC와 모바일의 플랜 표시, 업그레이드 버튼과 서버의 체크아웃 허용 여부에 사용한다 | `src/data/plan/useUserPlan.ts` 사용처 |

### 6.2 화면 흐름

- [ ] LS env가 비어 있을 때 업그레이드를 누르면 "결제 준비 중이에요. 곧 열릴 예정이에요."가 뜬다 (`src/lib/payments/useCheckout.ts`).
- [ ] LS env를 설정한 상태에서 PC 업그레이드를 누르면 LS 결제 페이지(연간)로 이동한다. 모바일 시트에서 월간을 고르면 월간 variant로 이동한다.
- [ ] (`LEMONSQUEEZY_TEST_MODE=1`, 테스트 전용 DB와 상점) 결제를 마치면 `/dashboard?upgraded=1`로 돌아오고, 주소에서 `upgraded`가 사라진다. 설정 계정·결제가 Pro로 바뀌는지 확인한다. 웹훅이 늦게 오면 30초 동안의 재조회 후에도 무료로 표시되는지 확인한다.
- [ ] DB: `profiles.plan='pro'`이고 `plan_updated_at`이 이벤트의 `data.attributes.updated_at`이다. `webhook_events`에 `provider='lemonsqueezy'` 행이 있다.
- [ ] Pro 계정은 모바일 프로필에 Pro 배지가 보이고 업그레이드 배너가 숨겨진다. 사이드바·설정 프로필·모바일 메뉴에서도 조회된 플랜이 일치한다 (`Shell.tsx`, `sections/Profile.tsx`, `mobile/tabs/Menu.tsx`).
- [ ] 가격을 바꿨을 때나 배포 전에 `pnpm verify:pricing`을 실행한다. 종료 코드 0은 일치, 1은 불일치, 2는 env 또는 API 오류다 (`scripts/verify-pricing.ts`).

### 6.3 webhook 직접 호출 (로컬)

LemonSqueezy가 로컬 서버로 실제 webhook을 보낼 방법(터널 등)은 저장소에 없다. 그래서 서명한 요청을 직접 보낸다. `.env`에 `LEMONSQUEEZY_WEBHOOK_SECRET`과 `SUPABASE_SERVICE_ROLE_KEY`를 넣고 `pnpm dev`를 띄운 뒤, 셸에도 같은 시크릿을 변수로 둔다. 테스트 전용 앱에 `LEMONSQUEEZY_TEST_MODE=1`을 설정한다. 아래 예제의 11과 21은 테스트 스토어와 상품 ID로 교체한다. Toss 예시는 `README.md`의 "결제 webhook 테스트"에 있다(헤더 `Toss-Signature`).

```bash
BODY='{"meta":{"event_name":"subscription_updated","custom_data":{"user_id":"<UID>"}},"data":{"type":"subscriptions","attributes":{"test_mode":true,"store_id":11,"variant_id":21,"status":"active","updated_at":"2026-12-14T00:00:00Z"}}}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$LEMONSQUEEZY_WEBHOOK_SECRET" | awk '{print $2}')
curl -i -X POST http://localhost:3000/api/webhooks/lemonsqueezy \
  -H "Content-Type: application/json" -H "X-Signature: $SIG" -d "$BODY"
```

| 요청 | 기대 응답 | DB · 서버 로그 |
| --- | --- | --- |
| 위 요청 (`active`) | 200 `{"received":true}` | `plan='pro'`, `plan_updated_at`=2026-12-14 00:00 UTC. `webhook_events`에 1행이 생기고, `meta.webhook_id`가 없으면 `event_id`는 `sha256:<hex>` |
| 같은 BODY 재전송 | 200 `{"received":true,"duplicate":true}` | 변화 없음. `0012`가 없으면 플랜 변경 없이 503 |
| `expired` + 더 이른 `updated_at` | 200 | plan 유지, "stale" 로그 |
| `cancelled` + 미래의 `ends_at` | 200 | 유예 기간 동안 Pro 유지 |
| `expired` + 더 늦은 `updated_at` | 200 | `plan='free'` |
| `custom_data.user_id` 없음 | 200 | plan 변화 없음(`webhook_events` 선점 없음), `skipped: no_user` 로그 |
| `SUPABASE_SERVICE_ROLE_KEY` 없음 | 503 | 유효한 구독 이벤트를 선점하지 않고 재전송을 기다림 |
| 플랜과 무관한 `event_name` | 200 | `webhook_events` 행 없음 |
| 서명 불일치 | 401 | — |
| 시크릿 미설정 | 503 | — |
| 서명은 맞지만 JSON이 아님 | 400 | — |

```sql
select provider, event_id, event_type, received_at
from public.webhook_events order by received_at desc limit 5;
```

## 7. 계정 삭제 (PC 폭, 설정 > 데이터)

흐름: 계정 삭제 → 확인 모달에서 확인 문구 `삭제` 입력(+ 이메일 계정은 현재 비밀번호) → 제출 → 재인증(이메일 계정만) → `functions.invoke('delete-account')` → `signOut` → `/`로 이동 (`src/screens/settings/DeleteAccountModal.tsx`, `src/data/auth.ts`, `supabase/functions/delete-account/index.ts`).

- [ ] 이메일 계정으로 삭제하면 랜딩(`/`)으로 이동하고 로그아웃 상태가 된다.
- [ ] 비밀번호를 틀리면 "현재 비밀번호가 올바르지 않아요."가 뜨고 계정은 남아 있다.
- [ ] Google 전용 계정은 비밀번호 칸 없이 `삭제`만 입력하면 진행된다. 함수 README의 "OAuth 사용자는 셀프 탈퇴 불가" 주의 문구는 이 분기가 생기기 전 내용이라 현재 코드와 다르다.
- [ ] 함수가 배포되지 않았거나 실패하면 "탈퇴 처리에 실패했어요. 잠시 후 다시 시도해주세요."가 뜬다.
- [ ] DB: `auth.users` 행이 없고 도메인 테이블 행이 0이다(`0003`·`0004`의 FK `on delete cascade`). `profiles`는 생성 마이그레이션이 저장소에 없어 cascade 여부를 이 쿼리로 직접 확인한다.

  ```sql
  select 'profiles', count(*) from public.profiles where id = '<uid>'
  union all select 'transactions', count(*) from public.transactions where user_id = '<uid>'
  union all select 'notes', count(*) from public.notes where user_id = '<uid>'
  union all select 'categories', count(*) from public.categories where user_id = '<uid>';
  -- 나머지 sticky_notes · checklist_items · daily_logs · pinned_info · accounts · subscriptions · calendar_events 도 같은 방식
  ```

## 8. 데이터 격리 (RLS)

- [ ] [읽기 전용 구조 점검](../supabase/checks/release.sql)을 대상 프로젝트 SQL Editor에서 실행한다. 12행이 모두 `expected structure`인지 확인한다. 이 검사는 테이블과 RLS, 정책 개수와 명령, 웹훅 기본키, 플랜 보호 트리거의 존재를 확인한다.
- [ ] `details`에서 프로필은 `id`, 도메인 테이블은 `user_id`와 `auth.uid()`가 일치해야 한다. UPDATE의 기존 행 조건과 변경 후 조건을 모두 확인한다. 웹훅 테이블의 일반 사용자 정책은 없어야 한다. 구조 확인 후에도 아래 두 계정으로 실제 접근을 확인한다.

근거: `0003`·`0004`에서 만든 `auth.uid() = user_id` 정책을 `0006`이 `(select auth.uid())` 형태로 다시 작성했다(`profiles`와 도메인 테이블 10개). `webhook_events`는 RLS가 켜져 있고 정책이 없어 일반 사용자는 전부 차단된다 (`0012`).

- [ ] UI: A와 B가 각각 같은 종류의 데이터를 만든다. 서로의 화면에 보이지 않아야 한다.
- [ ] REST: B 토큰으로 `notes`를 조회하면 B의 행만 나온다.
- [ ] REST: B 토큰으로 `webhook_events`를 조회하면 `[]`가 나온다.
- [ ] 테스트 DB에 0013을 적용한 뒤 일반 계정의 프로필 저장으로 plan과 plan_updated_at이 변경되지 않는지 확인한다.

```bash
# access token 을 얻는 방법은 저장소에 정의돼 있지 않다
curl "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/notes?select=id,user_id" \
  -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY" -H "Authorization: Bearer <B_ACCESS_TOKEN>"

curl -i -X PATCH "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/profiles?id=eq.<B_UID>" \
  -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY" -H "Authorization: Bearer <B_ACCESS_TOKEN>" \
  -H "Content-Type: application/json" -H "Prefer: return=representation" \
  -d '{"plan":"pro"}'
```

## 9. 현재 상태 요약

### 9.1 확인 포인트 모음 (코드 판독상 의심, 브라우저 확인 필요) (2026-12-14 당시 기록, 현재 동작은 위 검증 절차 우선)

| # | 내용 | 근거 | 절 |
| --- | --- | --- | --- |
| S1 | 거래 `occurred_at`을 문자열로 잘라 읽어 KST에서 날짜·시간이 어긋나고, 수정 저장할 때마다 누적될 수 있음 | `mappers/transactions.ts` (`mappers/events.ts` 주석과 비교) | 3.1 |
| S2 | 거래 빠른·상세 입력의 날짜가 UTC 날짜(KST 00~09시면 전날) | `TxnModal.tsx` | 3.1 |
| S3 | 모바일 일정 추가가 `ev-…` id를 uuid 컬럼에 보냄 → insert 실패 예상 | `AddEventSheet.tsx`, `mappers/events.ts` | 4 |
| S4 | 구독 결제일이 이번 달에 없는 날이면 존재하지 않는 날짜가 됨 | `mappers/subscriptions.ts` | 3.8 |
| S5 | 체크리스트·핀 `position`이 항상 0이라 순서가 불안정 | `mappers/checklist.ts`, `StickyNotes.tsx` `addPin` | 3.4, 3.6 |
| S6 | 새 메모의 임시 id와 DB uuid가 달라 다른 메모가 열림 | `MemoPage.tsx` | 3.7 |
| S7 | 서버 blob이 비었거나 조회가 실패하면 로컬 환경설정(이전 사용자 것일 수 있음)이 서버로 push됨 | `src/data/preferences.ts`, `src/data/source/preferences-remote.ts` | 5.3 |
| S8 | 사용자가 자기 `profiles.plan`을 직접 바꿀 수 있는지 | `0006`, `0011` | 8 |

### 9.2 남은 일 (미연결·준비중 — 근거 있는 것만) (2026-12-14 당시 기록, 현재 동작은 위 검증 절차 우선)

| 영역 | 현재 상태 | 근거 | 출처 |
| --- | --- | --- | --- |
| 거래 결제수단 | 결제수단이 `account_id`로 연결되지 않음. 모달 select와 모바일 시트 선택 모두 저장 안 됨 | `supabase.ts` transactions `upsert`가 `accountId`를 넘기지 않음 | 이전 문서 B3 |
| 거래 수정 | 수정 모달의 날짜·시간 입력이 저장되지 않음 | `TxnModal.tsx` (uncontrolled) | 코드 |
| 체크리스트 시간 | `due_at`을 쓰지 않아 live에서 시간 라벨이 빔 | `mappers/checklist.ts` 주석 "별도 시간 picker로 처리 예정" | 이전 문서 B5 · 코드 주석 |
| 구독 다음 결제일 | `next_billing_at`을 항상 '이번 달 결제일'로 계산(연간 포함). 수정 경로가 없어서 지금은 추가할 때만 영향 | `mappers/subscriptions.ts` | 이전 문서 B2 |
| 구독 주기 | DB의 `weekly`가 도메인에서 '월'로 매핑됨 | `mappers/subscriptions.ts` | 이전 문서 B6 |
| 도메인 id 타입 | 저장 후 다시 로그인해도 같은 UUID로 수정·삭제되는지 확인 | `mappers/{memos,sticky-notes,checklist}.ts` | 모의 테스트 통과 |
| 구독 수정·삭제 | 수정 모달의 저장·삭제가 모달 닫기뿐. 매퍼가 `active` boolean만 쓰므로 '해지' 상태를 표현할 수 없음 | `SubsPage.tsx` `SubEditModal`, `mappers/subscriptions.ts` | 이전 문서(구독 add/edit 미연결) |
| 구독 사용량 | 정적 시드 | `src/data/subscriptions.ts` "Static-for-now; supabase swap point" | 코드 주석 |
| 메모 폴더·휴지통 | 기존 메모의 폴더를 옮길 UI가 없음. 휴지통 폴더는 항상 빈 목록이고 삭제는 영구 삭제 | `MemoPage.tsx`, `src/data/memos.ts` | 이전 문서의 미결 질문 |
| 거래내역 상세 | 삭제 버튼 미연결. 영수증 첨부는 `console.log`, OCR은 mock | `TxnsPage.tsx`, `ReceiptUploadModal.tsx` | stub |
| 모바일 시트 | 거래 추가 저장, 거래 상세의 버튼들, 프로필 이름 저장이 미연결 | `AddTxnSheet.tsx`, `ReceiptSheet.tsx`, `EditProfileSheet.tsx` | stub |
| 비밀번호 재설정 | PC는 API 호출 없음, 모바일은 새 비밀번호 단계에서 API 호출 없음, recovery 처리 없음 | `PcForgot.tsx`, `MobileForgot.tsx` | stub |
| OAuth 오류 안내 | `/login?error=…`를 화면에 표시하지 않음 | `app/(auth)/login/page.tsx` | 코드 |
| 가입 후 이동 | 세션이 바로 생겨도 가입 화면에 그대로 머묾 | `app/(auth)/signup/page.tsx` | 코드 |
| Server Actions | `signInAction` 등이 정의만 있고 import하는 곳이 없음(주석: 폼 wire-up은 점진적으로) | `app/(auth)/_actions.ts` | 코드 주석 |
| 플랜 표시 | 사이드바·설정 프로필·모바일 메뉴의 '무료 플랜'이 고정 문자열 | `Shell.tsx`, `sections/Profile.tsx`, `mobile/tabs/Menu.tsx` | 코드 |
| 설정 준비중 | 자동 백업, 모든 메모 삭제, 앱 잠금 3종, 생체 인증, 2단계 인증, 알림 섹션 전체, 도구 설정 전체, 주말 처리, 월 예산 알림, 천 단위 표기, 자동 카테고리 인식, 정기 결제 자동 등록, 카테고리 관리, 사진 변경(disabled), 외관 글꼴·글자 크기(미연결) | `SettingRow` `comingSoon` 사용처 | 준비중 표시 |
| Toss 결제 시작 | 체크아웃(발신부)은 LemonSqueezy만 있고 Toss는 webhook 수신부 stub만 있음 | `app/api/webhooks/toss/route.ts` 주석 | 코드 주석 |
| `plan_updated_at` 코멘트 | DB 컬럼 코멘트가 "처리 시각"으로 되어 있어 낡음. 다음 마이그레이션에서 갱신하라는 주석이 있음 | `src/data/plan/types.ts` | 코드 주석 |
| `webhook_events` 보존 | 90일 정리 쿼리는 운영에서 주기적으로 실행하도록 되어 있고, 저장소에는 스케줄이 없음 | `0012` 주석 | 코드 주석 |

## 10. 이전 기록

- **2026-05-07 초판** (`c634f31`, "Phase S2 작업용"): 회원가입 트리거, 8개 도메인 CRUD, 모드 전환, RLS를 다뤘다. 체크박스는 전부 체크되지 않은 상태였고, 사람이 남긴 검증 결과나 메모는 없었다.
- **2026-05-07 운영 노트** (원문 요지): 기존 가입자 3명(`sangheon1646` ×2, `yoonjy`)은 `handle_new_user` v1(profiles만 insert) 시점에 가입해서 categories가 0개였다. 이후 가입자는 v2(profiles + 카테고리 21개)로 정상 시드된다. 결정이 필요한 선택지는 ① 그대로 두기(`resolveCategoryId`가 lazy-create하므로 동작은 하지만 UX가 살짝 어색함) ② 삭제 후 재가입 ③ 21개 SQL 백필이었다. → 현재 유효한지, 결정이 났는지는 저장소에서 확인할 수 없다. lazy-create 경로는 지금도 있다 (`mappers/categories.ts`).
- **2026-05-07 알려진 갭 B2~B7** (당시 "Phase S4에서 처리"로 분류) — 2026-12-14 소스와 대조한 결과:

  | ID | 당시 내용 | 2026-12-14 소스 기준 |
  | --- | --- | --- |
  | B1 | (갭 표에는 없고 초판 2.5절 제목에 "B1 fix 검증"으로만 등장) daily_logs 같은 날짜 중복 행 방지 | `onConflict: 'user_id,date'`가 있음 — §3.5에서 검증 |
  | B2 | subscriptions `toRow`가 부분 업데이트 때 `next_billing_at`을 오늘로 덮어씀(호출자 없음) | 남음. 지금은 '이번 달 결제일'로 계산하고, 수정 호출자는 여전히 없음 |
  | B3 | transactions `pay` → `account_id` 변환 없음 | 남음 |
  | B4 | calendar_events의 place/cat/alarm/repeat 컬럼 부재 또는 매퍼 누락 | 코드상 해소: `0010` 컬럼 + events 매퍼 + 모달 controlled 전환. DB 적용 여부는 확인 불가 |
  | B5 | 체크리스트 새 항목의 시간 라벨이 사라짐 | 남음 |
  | B6 | 구독 `weekly`가 '월'로 매핑됨 | 남음 |
  | B7 | 메모·스티커·체크리스트 UUID 타입 | 2026-12-16에 강제 캐스팅 제거. 실환경 확인 필요 |
