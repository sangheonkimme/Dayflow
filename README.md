# Dayflow

가계부 · 캘린더 · 메모 · 구독 관리를 한곳에 모은 개인 생산성 웹 앱.
홈에서 이번 달 남은 예산, 다가오는 결제·일정, 최근 거래, 할 일을 한눈에 보고,
이미지 자르기·PDF 만들기 같은 무료 도구도 쓸 수 있다. 운영: https://www.dayflow.cloud

## 기술 스택

- **Next.js 16** (App Router, Turbopack 기본) + **React 19** + **TypeScript**
- **Supabase** (`@supabase/ssr`) — 인증(Google OAuth/PKCE) + DB(RLS)
- **TanStack Query** (플랜 조회) + **Zustand** (클라 상태/환경설정)
- **Tailwind CSS v3** (preflight off, 글로벌 CSS 와 점진 공존) + CSS Modules
- **TipTap** (메모 에디터), **react-easy-crop / pdf-lib** (이미지 도구)
- 배포: **Vercel** (`vercel.json`, region `icn1`)

> 키 없이 화면을 확인하려면 `pnpm dev:demo`를 실행한다. 데모에서 입력한 데이터는 새로고침하면 사라진다.

## 빠른 시작

패키지 매니저는 **pnpm 10** (corepack 으로 활성화). npm/yarn 사용 금지.

```bash
corepack enable
pnpm install
pnpm dev:demo          # http://localhost:3000/dashboard
```

## 스티커 크기 조절

PC 홈의 **내 보드**에서 각 스티커 오른쪽 아래 손잡이를 드래그합니다. 너비는 보드 안에서 180~480px, 높이는 140~420px까지 조절합니다. 손잡이를 더블클릭하면 본문 길이에 맞춰 높이가 자동으로 바뀌는 기본 크기로 돌아갑니다. 키보드로는 손잡이에 포커스를 두고 방향키로 10px씩 조절하거나 Enter로 초기화할 수 있습니다.

모바일 **메모** 탭에서는 손잡이를 위아래로 움직여 높이만 조절하고, 두 번 탭하면 초기화합니다. 크기는 스티커별로 PC와 모바일에 따로 저장됩니다.

무료 플랜과 데모는 최대 3장, Pro 플랜은 최대 12장까지 붙일 수 있습니다. 무료로 전환해도 기존 메모를 지우지 않습니다. 모든 스티커를 열고 수정하거나 삭제할 수 있으며, 보유량이 3장 미만이면 다시 추가할 수 있습니다.

배포 시 [스티커 한도 마이그레이션](supabase/migrations/0015_sticky_plan_limits.sql)을 플랜 마이그레이션 0011~0013 이후에 적용합니다. 새 메모를 저장할 때 DB에서도 계정별 한도를 확인합니다. [배포 점검](supabase/checks/release.sql)의 sticky_notes 행으로 트리거 적용 여부를 확인합니다.

## 거래 빠른 기록

PC와 모바일에서 날짜를 거래명, 금액과 띄어 써 주세요. 순서는 자유롭습니다.

- `어제 커피 4,500`, `택시 1.2만 내일`처럼 오늘, 어제, 그제, 그저께, 내일, 모레를 쓸 수 있습니다.
- `3월 2일 점심 9500`과 `점심 9500 3/2`는 기기 기준 올해 3월 2일입니다. 다른 해의 기록은 `2025-12-31`이나 `2025년 12월 31일`처럼 연도까지 적습니다.
- 날짜를 생략하면 오늘로 저장합니다. 날짜가 두 개이거나 달력에 없는 날이면 한 줄을 고치거나 **자세히 입력**에서 날짜를 선택하세요.

최근 90일 동안 같은 유형·거래명·분류로 두 번 이상 기록한 거래를 최대 4개까지 제안합니다. 날짜를 먼저 적고 **자주 쓰는 기록**을 선택하면 날짜가 유지되고 최근 금액이 채워집니다. 저장 전에 내용을 확인할 수 있습니다.

## 오늘의 예산

이번 달 오늘까지 기록된 급여에서 이번 달 지출과 다음 급여일 전까지의 예정 구독료를 뺀 뒤 남은 일수로 나눕니다. 오늘을 포함하고 급여일 당일에는 최소 하루로 계산합니다. 월급일은 환경설정 값을 우선하고 없으면 최근 급여 기록에서 추정합니다.

활성 구독만 계산하며 연간 결제는 결제일에 청구되는 전체 금액을 반영합니다. 이번 달 지출에 이미 포함된 거래의 날짜·거래명·금액이 결제일·구독명·요금과 일치하면 구독 한 건을 예정액에서 제외합니다. 카드 명세서에 다른 이름으로 찍히면 중복으로 잡힐 수 있습니다.

## 저축 목표와 소비 비교, 홈 위젯

배포 전 Supabase에 `supabase/migrations/0018_savings_goals.sql`을 적용하고 [배포 점검](supabase/checks/release.sql)에서 저축 목표 테이블과 한도 트리거를 확인하세요.

- 거래 화면의 **저축 목표**에서 목표 금액, 모은 금액, 목표일을 입력합니다. 모은 금액은 직접 갱신하며 거래나 계좌 잔액에 영향을 주지 않습니다. 매월 필요한 금액은 남은 금액을 이번 달부터 목표 월까지의 개월 수로 나누고 원 단위로 올립니다. 기한이 지나면 수정할 때 새 목표일을 선택합니다.
- 무료 플랜은 목표 한 개를 관리하고 Pro는 여러 목표를 관리합니다. 무료로 전환하면 첫 목표만 수정할 수 있고 나머지는 목록에 보관됩니다.
- Pro의 월간 소비 리포트는 분류별 전월 지출과 증감을 보여줍니다. 이번 달은 지난달 같은 기간, 지난 달은 전월 전체와 비교합니다. 절약 가능액은 전월에도 지출이 있었던 카페·쇼핑·여가·외식 분류의 증가분을 합산한 가정치입니다.
- Pro는 홈의 **홈 위젯 편집**에서 표시할 항목을 선택하고 순서를 바꾼 뒤 **배치 저장**을 누릅니다. **기본 배치**를 누르고 저장하면 초기 배치로 돌아갑니다. PC와 모바일의 설정은 계정별로 따로 저장됩니다. 무료 플랜에서는 기본 배치가 표시됩니다.

## 거래 자동 분류와 정기결제 추천

운영 배포 전에 Supabase에 `supabase/migrations/0017_category_rules.sql`을 적용하세요.

- 거래 화면의 **자동 분류**에서 상대방 또는 거래명과 입출금 방향별로 적용할 분류를 저장합니다. 같은 이름과 방향을 입력해 분류를 변경할 수 있습니다. 무료 플랜은 먼저 등록한 5개만 적용하고 Pro는 모두 적용합니다.
- 은행 내역을 가져올 때 상대방을 우선 확인합니다. 일반 거래와 공과금은 상대방이 없으면 원본 거래명을 사용합니다. 대소문자와 연속 공백을 정리한 뒤 정확히 일치할 때만 적용합니다. 마스킹된 이름은 제외합니다.
- 미리보기에서 직접 분류를 바꾸고 **다음부터 …로 분류**를 누르면 규칙이 즉시 저장됩니다. 규칙은 다음 가져오기부터 적용됩니다. 이번 가져오기를 취소하거나 되돌려도 저장한 규칙은 유지됩니다.
- 최근 3개월 연속으로 월 1회 같은 거래명과 상대방, 같은 금액의 지출이 있고 결제일 차이가 3일 이내면 **정기결제 후보**에 표시합니다. 이체 및 이미 등록한 이름은 제외합니다. 결제일은 세 날짜의 중앙값을 사용하며 모두 말일이면 매월 말일로 처리합니다.
- 후보에서 직접 선택하면 구독 일정 또는 반복 지출로 등록합니다. 반복 지출은 마지막 결제 다음 달부터 시작합니다. Pro는 최근 결제일 3개와 연간 예상 금액도 표시합니다.

## 반복 거래와 분류별 예산, 연간 분석

PC와 모바일의 거래 화면에서 월별 반복 수입·지출과 분류별 예산을 관리합니다. 배포 전에 Supabase에 `supabase/migrations/0016_ledger_rules.sql`을 적용하세요.

- 반복 거래는 대시보드를 열거나 열린 상태에서 날짜가 바뀔 때 처리합니다. 별도 예약 작업은 없으며, 다음 접속 때 밀린 거래까지 기록합니다. 서버 기준일은 한국 시간입니다.
- 지정한 일이 없는 달에는 말일에 기록합니다. 같은 날 입출금 방향, 거래명, 금액이 같은 거래가 있으면 건너뜁니다. 이미 처리한 거래를 삭제해도 다시 생성하지 않습니다.
- 분류별 예산은 매월 같은 금액으로 적용합니다. 이번 달에 입력한 지출 합계가 예산을 넘으면 거래 화면에 초과액이 표시됩니다.
- 무료 플랜은 반복 거래(수입·지출 합산)와 분류별 예산을 각각 3개까지 사용할 수 있습니다. Pro는 개수 제한이 없고 월별 수입·지출과 연간 수지를 연도별로 볼 수 있습니다. 무료로 전환하면 각 종류에서 먼저 등록한 3개만 활성화되고 나머지 설정은 보관됩니다.

## 월간 소비 리포트와 분류 추천

PC 거래의 **분석** 탭에서 선택한 달의 리포트를 확인합니다. 모바일은 거래 탭에 이번 달 리포트를 표시합니다. 이번 달은 오늘까지, 지난 달은 해당 월 전체를 집계합니다. 무지출 일수는 지출 기록이 없는 날짜 수입니다. 구독 비중은 지출 중 구독으로 분류한 금액의 비율입니다. 월말 예상 수지는 현재까지 기록한 수입에서 일평균 지출을 한 달치로 환산해 뺀 추정치입니다.

빠른 기록과 은행 내역 미리보기에서는 입출금 방향과 거래명이 같은 기존 거래의 분류가 하나로 일치할 때 그 값을 제안합니다. 여러 분류를 썼다면 기본 추정 규칙을 사용합니다. 빠른 기록에 직접 입력한 분류를 우선합니다.

## 결제 알림

PC의 **환경설정 → 알림** 또는 모바일 메뉴에서 구독 결제 알림을 켜면 결제 3일 전부터 당일까지 홈에 활성 구독의 결제 일정과 금액을 표시합니다. 기본값은 꺼짐입니다. 푸시나 이메일은 발송하지 않습니다.

## 은행 거래 가져오기

PC에서는 거래 화면 상단, 모바일에서는 거래 탭의 내역 옆에서 **거래 가져오기**를 엽니다.

- 우리은행의 찾으신금액·맡기신금액, 다른 은행의 출금액·입금액처럼 입출금이 두 열에 나뉜 표를 지원합니다. 예시 열은 `거래일자,거래시간,거래내용,출금액,입금액`입니다.
- 금액이 한 열이면 `거래일시,구분,내용,거래금액`처럼 구분에 입금·출금을 적거나 금액에 + 또는 - 부호를 붙입니다. 방향이 모호하거나 부호와 구분이 충돌한 행은 오류로 표시합니다.

1. 위 형식의 표를 붙여넣거나 TXT·CSV·TSV 파일을 선택합니다. 한 번에 최대 1MB, 500건까지 처리합니다. 엑셀은 .xls 또는 .xlsx 파일을 직접 올리는 대신 열 제목과 함께 셀을 복사합니다.
2. 세로줄(`|`), 탭 또는 쉼표로 열을 구분합니다. CSV에는 열 제목이 필요하며 천 단위 쉼표가 있는 금액은 `"35,000"`처럼 따옴표로 감쌉니다.
3. 미리보기는 **확인이 필요해요**와 **그대로 가져와요** 두 구역으로 나뉩니다. 기존 내역이나 같은 파일에서 날짜, 시각(분 단위), 입출금 방향과 금액이 같은 중복 의심 거래와 이체·자동이체·현금 입출금으로 추정한 거래는 확인 구역에 종류별로 모아 기본으로 제외하고, 거래마다 포함·제외를 고릅니다. 종류마다 앞의 5건만 펼치고 나머지는 **나머지 N건 더 보기**로 엽니다. 중복 의심은 먼저 있는 거래를 함께 보여 주고, 저장된 거래 하나는 한 행과만 짝짓습니다. 같은 내역을 다시 붙여넣어 새로 가져올 일반 거래가 없으면 이미 저장된 건수를 맨 위에 알려 줍니다. 나머지는 달 → 날짜별로 묶어 보여 줍니다. 달 머리의 체크박스로 그 달을 한 번에 넣고 빼며, 여러 달이면 첫 달만 펼칩니다. 거래명을 누르면 그 자리에서 입력 칸으로 바뀌고 포커스를 벗어나거나 Enter를 누르면 반영됩니다(Esc는 취소). 분류 칩을 누르면 분류를 고를 수 있습니다. 확인 구역의 종류 묶음에는 **모두 포함**·**모두 제외**가 있습니다. 하단에서 선택한 거래의 수입·지출 합계를 확인하고, 거래명이 빈 거래가 있으면 저장 버튼 옆 안내에서 바로 찾아갑니다. 고친 내용이 있으면 창을 닫거나 다시 붙여넣기 전에 확인을 받습니다.
4. 원본은 기기에서 읽고 선택한 거래만 저장합니다. 거래 후 잔액과 취급기관은 저장하지 않습니다. 저장 여부가 불확실하면 새로고침 후 내역을 확인합니다.
5. 결과 창을 닫기 전까지 **가져오기 되돌리기**로 이번에 추가한 거래만 삭제할 수 있습니다. 삭제가 일부만 완료되면 같은 창에서 다시 시도합니다.

### 이체와 거래 상대

- 배포 전에 Supabase에서 [0014_transaction_counterparty.sql](supabase/migrations/0014_transaction_counterparty.sql)을 적용합니다. 기존 거래는 상대방을 비워 둡니다.
- 거래 등록·수정에서 입금자(수입) 또는 받는 분(지출)을 별도로 관리합니다. 검색과 거래 CSV에도 상대방 이름이 포함됩니다.
- 이체 의심 거래를 포함하면 용도(거래명), 상대방, 분류를 고칠 수 있습니다. 예를 들어 은행 표기가 `농협가나다`나 `토스 가나다`인 출금은 받는 분에 `가나다`를 채우고 용도는 `이체`로 제안합니다. 용도를 `수도비`로 바꾸면 분류는 `주거`로 바뀝니다. 직접 선택한 분류는 유지합니다. ATM·현금 입출금과 기관 이름(`주택청약`, `한국전력` 등)은 상대방으로 보지 않습니다. 통신 요금·보험료 같은 요금 자동이체는 지출이라 기본으로 포함하고, 카드대금·적금·청약·대출 같은 자동이체는 카드 사용이나 저축과 겹치므로 기본으로 제외합니다.
- `받는분/보낸분`처럼 상대방이 한 열에 합쳐진 표는 그 열을 거래 내용으로 읽습니다. 적요 열이 없으면 사람 이름 모양인 행을 이체로 보고 상대방을 채웁니다.
- 일반 거래는 같은 거래명으로 저장한 분류가 한 가지면 그 분류를 씁니다. 상대방만 있는 이체(거래명 `이체`)는 거래명 대신 아래 상대방 기준을 따릅니다.
- 같은 입출금 방향과 이름에 저장된 거래명과 분류가 한 가지일 때, 금액까지 같은 이체(월세 등)는 그 용도로 채우고 기본으로 포함합니다. 금액이 다르면 이전 용도만 안내하고 **이 용도로 포함**으로 채울 수 있습니다. 동명이인과 본인 계좌 간 이체 여부는 직접 확인해 주세요. 포함한 이체는 수입 또는 지출로 집계됩니다.

## 스크립트

| 명령 | 설명 |
| --- | --- |
| `pnpm dev:demo` | 로그인 없이 시드 데이터로 실행. 로컬 .env 파일은 유지 |
| `pnpm dev` | 개발 서버 (포트 3000) |
| `pnpm build` | 프로덕션 빌드 (타입 에러 시 실패) |
| `pnpm start` | 프로덕션 서버 |
| `pnpm typecheck` | `tsc --noEmit`으로 타입과 미사용 지역 변수·매개변수를 검사한다. |
| `pnpm lint` | ESLint (`--max-warnings 0`) |
| `pnpm test` | Node 내장 테스트 러너로 일반 테스트와 서버 전용 결제 테스트 실행 |
| `pnpm test:e2e` | 데모 서버와 Chromium을 실행해 PC·모바일·공개 도구 동작 검사 |
| `pnpm test:production` | 직전 운영 빌드를 3211번 포트에서 시작해 랜딩과 비로그인 리디렉션을 Chromium으로 검사 |
| `pnpm verify` | typecheck + lint + test + build 일괄 — **커밋 전 게이트** |
| `pnpm verify:pricing` | 표시가 ↔ LemonSqueezy 실청구액 대조 (읽기 전용, **수동 실행**) |

### 브라우저 회귀 테스트

```bash
pnpm exec playwright install chromium
pnpm test:e2e
```

Playwright가 `127.0.0.1:3210`에 Next 개발 서버를 실행한다. 같은 작업 폴더에서 실행 중인 Next 개발 서버는 먼저 종료한다. 기존 서버를 재사용하지 않으며 테스트 서버 프로세스에서 Supabase와 Sentry 설정을 비운다. 데모 시드와 메모리 저장소를 사용해 실제 로그인과 결제 없이 실행한다. 새로고침하면 시드가 복원된다.

- `pnpm test:e2e --list`로 실행 대상을 확인하고 `pnpm test:e2e e2e/mobile`로 모바일만 실행할 수 있다.
- PR에서는 `browser` 작업이 `verify`와 독립적으로 실행된다. 실패하면 `playwright-failures`에서 스크린샷과 트레이스를 받아 `pnpm exec playwright show-trace <trace.zip 경로>`로 확인한다.
- 실계정 저장·권한·결제 검증은 [실환경 체크리스트](./docs/supabase-e2e-checklist.md)에 기록한다.

## 환경 변수

실제 연동은 `.env.example`을 `.env`로 복사하고 두 키를 채운 뒤 `pnpm dev`로 실행한다. 기존 `.env`가 있으면 필요한 값만 수정한다. 키 없이 일반 개발 서버를 실행하면 로컬 모의 로그인을 거쳐 빈 임시 저장소를 사용한다. Supabase가 설정된 상태에서 초기화에 실패하면 입력을 차단하고 재시도 화면을 표시한다.

`pnpm verify`의 빌드 단계는 Google Fonts에 접속한다. 오프라인에서도 `pnpm typecheck`, `pnpm lint`, `pnpm test`는 설치된 의존성만으로 실행할 수 있다.

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

비밀번호 재설정에는 서버 전용 `DAYFLOW_PASSWORD_RECOVERY_SECRET`을 설정한다. `openssl rand -hex 32` 등으로 생성한 값을 같은 배포 환경의 인스턴스에 동일하게 넣는다. 비워 두면 기존 `SUPABASE_SERVICE_ROLE_KEY`를 사용한다. 두 값 모두 없으면 복구가 비활성화된다. 로컬과 운영은 별도 키를 사용하고 브라우저에 키를 노출하지 않는다. 이 변경을 배포하기 전에 발송한 PKCE 복구 메일은 다시 요청해야 한다. 복구 화면 진입 후 10분 안에 새 비밀번호를 저장한다.

키 발급: [Supabase 대시보드](https://app.supabase.com) → 프로젝트 → Settings → API

### 관측 · 결제 (선택)

전부 비워두면 완전 no-op — 로컬/미설정 환경에서 아무 영향 없음.

```env
# Sentry (에러 관측). DSN 비우면 SDK 전송·빌드 래핑 모두 스킵.
NEXT_PUBLIC_SENTRY_DSN=
SENTRY_ORG=
SENTRY_PROJECT=
SENTRY_AUTH_TOKEN=          # 소스맵 업로드용 (빌드 시에만)

# 결제 webhook 서명 시크릿 (HMAC-SHA256). 비우면 해당 라우트 503.
TOSS_WEBHOOK_SECRET=
LEMONSQUEEZY_WEBHOOK_SECRET=

# 결제 처리·시작. service-role 은 webhook 이 plan 갱신에 사용(⚠️ 클라 노출 금지).
# LEMONSQUEEZY_* 비우면 /api/checkout 은 501(준비 중).
SUPABASE_SERVICE_ROLE_KEY=
LEMONSQUEEZY_TEST_MODE=0
LEMONSQUEEZY_API_KEY=
LEMONSQUEEZY_STORE_ID=
LEMONSQUEEZY_VARIANT_ID=
LEMONSQUEEZY_VARIANT_ID_YEARLY=
```

- **샘플링**: dev 트레이스 100% / prod 10%. Session Replay 미포함.
- **PII**: `sendDefaultPii: false`. 로그인 사용자 `id`/`email` 만 명시적으로 컨텍스트에 부착.
- **environment 태그**: Vercel `VERCEL_ENV`(preview/production) 우선, 로컬은 `NODE_ENV`.

### 개인 구독 결제 기준일

`subscriptions.next_billing_at`에는 2월 29일까지 표현할 수 있는 윤년인 2000년을 기준으로 저장한다. 월간은 `2000-01-DD`, 연간은 `2000-MM-DD` 형식이다. 서비스 이용료 결제와는 별개다. 별도 DB 변경은 필요 없다.

다음 결제일과 정렬 순서는 [결제일 계산 함수](src/lib/subscription-billing.ts)로 구한다. 기준 날짜를 오늘과 직접 비교하면 안 된다. 월간은 해당 일이 없는 달을 건너뛰고, 연간 2월 29일은 평년에만 28일로 표시한다. 기존 행은 저장된 월·일을 읽고 다음 편집 시 기준 날짜로 변환한다. 이미 2월 28일로 저장된 기록은 원래 선택일을 추정하지 않는다.

### 플랜 컬럼 마이그레이션 적용 (P6)

`supabase/migrations/0011_profiles_plan.sql` 은 `profiles` 에 `plan`(free|pro) + `plan_updated_at` 을 추가한다.
**자동 적용 안 됨** — 검토 후 아래 중 하나로 적용:

```bash
# Supabase CLI (로컬 → 원격 push)
supabase db push

# 또는 대시보드 SQL Editor 에 0011_profiles_plan.sql 내용 붙여넣기
```

적용 후 클라이언트의 `useUserPlan()`이 실제 플랜을 읽는다.

### 결제 플로우 (LemonSqueezy)

> [Lemon Squeezy 종료 공지](https://www.lemonsqueezy.com/blog/saying-goodbye-to-lemon-squeezy)에 따르면 신규 상점 가입은 종료됐고 2027년 3월 31일에 결제 처리가 중단된다. 기존 상점은 결제와 구독을 이전할 계획을 세워야 한다.

테스트 결제에는 별도의 Supabase 프로젝트와 테스트 상점 설정을 사용한다. `LEMONSQUEEZY_TEST_MODE=1`로 설정하고 `NEXT_PUBLIC_SITE_URL`에 로컬 또는 미리보기 앱 주소를 넣는다. 운영 기본값은 `0`이다. [체크아웃](https://docs.lemonsqueezy.com/api/checkouts/create-checkout)과 [웹훅](https://docs.lemonsqueezy.com/help/webhooks/example-payloads)의 `test_mode`를 서버 설정과 대조한다. 모드가 다른 이벤트는 플랜을 변경하지 않는다.

월간과 연간은 서로 다른 variant ID를 사용한다. 선택한 주기의 ID가 없거나 두 ID가 같으면 체크아웃을 열지 않는다. 결제 전 `0011`~`0013` 마이그레이션과 웹훅 시크릿, 서비스 역할 키를 확인한다. 웹훅은 설정한 상점과 상품만 처리한다. 기존 구독이 남은 상품의 ID를 바꿀 때는 해당 구독의 이벤트 처리 경로를 먼저 확인한다.

[구독 상태](https://docs.lemonsqueezy.com/api/subscriptions/the-subscription-object)에 따라 해지 후에도 `ends_at`까지 Pro를 유지한다. 만료 시 변경을 받으려면 `subscription_expired`를 포함한 [구독 이벤트](https://docs.lemonsqueezy.com/help/webhooks/event-types)를 연결한다. 청구서 이벤트는 플랜을 변경하지 않는다.

```
업그레이드 버튼 → POST /api/checkout (인증 유저, user_id 를 custom_data 에)
  → LemonSqueezy hosted checkout 로 redirect → 결제
  → LS webhook(POST /api/webhooks/lemonsqueezy, 서명검증) → profiles.plan = 'pro'
  → /dashboard?upgraded=1 복귀 → Pro 반영 여부 재조회 → UI 반영(배지/배너)
```

LemonSqueezy 설정: **Store ID · Variant ID**(Products → Variant), **API Key**(Settings → API),
**Webhook**(Settings → Webhooks → URL `https://<도메인>/api/webhooks/lemonsqueezy`, signing secret → `LEMONSQUEEZY_WEBHOOK_SECRET`).
Toss 는 수신부(webhook) stub 만 — 발신(체크아웃)은 LS 우선.

### 표시가 ↔ 실청구액 대조

`src/lib/payments/pricing.ts` 는 **표시용** 단일 소스일 뿐이고, 실제 청구 금액은
LemonSqueezy variant 설정이 결정한다. 둘이 어긋나면 "₩3,900 이라 적어놓고
₩39,000 을 긁는" 결제 사고가 된다 — 코드로는 잡히지 않는 드리프트다.

```bash
pnpm verify:pricing
```

`.env` 의 `LEMONSQUEEZY_*` 로 LS API 를 **읽기만** 한다(생성·변경 없음, 결제 시나리오
트리거 없음). 대조 항목: 스토어 통화 · variant published 여부 · 금액 · 갱신 주기 ·
무료 체험 일수.

종료 코드 — `0` 전부 일치 / `1` 불일치(고치기 전엔 배포 금지) / `2` 대조 불가(env·API 오류).

> `pnpm verify` 에는 넣지 않았다. 매 빌드마다 외부 API 를 때리면 LS 장애가 곧 빌드
> 장애가 되고 결제 API 키를 빌드 환경에 흘려야 한다. **가격을 바꿨을 때 · 배포 전에**
> 사람이 한 번 돌리는 용도.

### 결제 webhook 테스트

서명 시크릿을 `.env` 에 넣고 dev 서버(`pnpm dev`) 기동 후:

```bash
# 서명 생성 → 요청 (Toss 예시, LemonSqueezy 는 X-Signature + /lemonsqueezy)
BODY='{"eventType":"PAYMENT.DONE","createdAt":"2026-12-15T01:00:00Z","data":{"metadata":{"user_id":"<UUID>"}}}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$TOSS_WEBHOOK_SECRET" | awk '{print $2}')
curl -i -X POST http://localhost:3000/api/webhooks/toss \
  -H "Content-Type: application/json" -H "Toss-Signature: $SIG" -d "$BODY"
# → 200 {"received":true}.  서명 불일치 401 · JSON 파싱 실패 400 · 시크릿 미설정 503.
# user_id 누락은 200, 서비스 키 또는 중복 확인 저장소 미설정은 503. 모두 플랜은 유지된다.
```

## 폴더 구조

```
app/                  Next.js App Router (라우트·layout)
├ (auth)/             login / signup / forgot / reset-password
├ auth/callback/      Supabase 콜백 (Google OAuth · 가입 확인 · 비밀번호 재설정)
├ api/                checkout · webhooks(lemonsqueezy, toss)
├ dashboard/          홈 · txns(거래) · calendar · memo · subs · settings · salary · loan
├ tools/              crop · pdf (로그인 없이 사용)
└ page.tsx            랜딩
proxy.ts              / 와 /dashboard/* 진입 가드 (Next 16 컨벤션, 레포 루트)
src/
├ screens/            라우트별 화면 (랜딩 정적 섹션은 서버 컴포넌트)
├ hooks/              검색·다이얼로그·입력·저장 공용 훅
├ components/ui/      공용 UI (Button · Card · PageHeader · Field …)
├ server/             플랜 조회와 결제 복귀에서 공유하는 캐시 키
├ data/               도메인 훅과 저장소 (DataSource → Repository.store → 화면 훅)
├ lib/                날짜·금액·인증·결제 helper, supabase 클라이언트
└ styles/             글로벌 CSS (토큰 · 셸 · 랜딩)
supabase/migrations/  SQL 마이그레이션 (원격 적용은 수동)
docs/                 UI 스펙 · 스키마 · 수익화 기획 문서
```

> 데이터 흐름: `DataSource (mock | supabase) → Repository.store → useXxx() → component`

대시보드는 인증과 클라이언트 저장소 초기화가 끝나면 화면을 표시한다. PC와 모바일 화면은 같은 저장소를 구독한다. `useRepositoryQuery`는 데이터·상태·오류를 하나의 스냅샷으로 읽는다. 목록이 그대로여도 재시도 후 오류가 달라지면 화면이 갱신된다. 항목만 사용하는 메모 집계는 `store.getSnapshot`으로 목록 변경만 구독한다.

### 화면을 추가할 때 재사용할 코드

| 작업 | 시작 위치 | 확인할 동작 |
| --- | --- | --- |
| 버튼·필드·빈 상태 | [components/ui](./src/components/ui) | 기존 크기와 변형을 먼저 확인한다. 아이콘만 있는 버튼에는 접근 가능한 이름을 준다. |
| 모달·검색 | [Modal](./src/components/Modal.tsx), [useDialog](./src/hooks/useDialog.ts) | Tab 이동과 Esc 닫기, 닫은 뒤 포커스 복귀를 확인한다. |
| PC·모바일 통합 검색 | [useRecordSearch](./src/hooks/useRecordSearch.ts), [recordSearch](./src/data/recordSearch.ts) | 검색어의 앞뒤 공백을 제거하고 소문자로 넘긴다. 더 보기 개수와 화면별 바로가기는 표시 컴포넌트에서 관리한다. |
| 내 보드 연속 편집 | [useQueuedPatch](./src/hooks/useQueuedPatch.ts) | 같은 항목에 대한 변경을 순서대로 저장한다. 항목이 바뀌면 ID를 기준으로 컴포넌트를 다시 마운트한다. |
| 모바일 화면 전환 | [useMobileNavigation](./src/screens/mobile/useMobileNavigation.ts), [MobileSheets](./src/screens/mobile/sheets/MobileSheets.tsx) | 직접 연 링크와 앱 안에서 이동한 뒤의 뒤로가기를 구분한다. 시트는 퇴장 애니메이션이 끝날 때까지 편집 대상을 유지한다. |
| 저장·삭제 버튼 | [useFormAction](./src/hooks/useFormAction.ts) | 요청 중 중복 제출을 막고 실패 시 입력과 오류를 남긴다. |
| 메모·스티커 자동저장 | [createSaveQueue](./src/lib/saveQueue.ts) | 레코드마다 큐를 하나씩 둔다. 실패 후 같은 필드의 최신 입력이 우선한다. 화면을 전환할 때는 `flush()`의 성공 여부를 확인한다. |
| 모바일 입력 하단 버튼 | [SheetFormActions](./src/screens/mobile/sheets/SheetFormActions.tsx) | 저장 중 버튼 상태와 취소 동작을 확인한다. |
| 구독 결제일 | [subscription-billing](./src/lib/subscription-billing.ts) | 월 결제일이 없는 달은 건너뛴다. 연 결제일이 없는 해에는 해당 월 말일을 쓴다. |
| 파일 내보내기 | [exportData](./src/lib/exportData.ts), [download](./src/lib/download.ts) | 월별 거래와 설정 화면의 CSV 열 순서는 다르다. 텍스트 처리와 다운로드는 공용 함수를 쓴다. |
| 기록 저장·삭제 | [repositoryActions](./src/data/repositoryActions.ts) | 서버 응답을 저장소에 반영한다. 같은 ID는 순서대로 처리하며, 실패하면 해당 행만 복원한다. |
| 전체 기록 조회 | [readAll](./src/data/source/read-all.ts) | 조회 시 `count: "exact"`를 요청하고 마지막 정렬 기준으로 `id`를 추가한다. 서버의 페이지 제한보다 기록이 많을 때도 합계와 내보내기가 일치해야 한다. |
| 레코드 ID | [RecordId](./src/types.ts) | 숫자 시드와 문자열 UUID를 모두 지원한다. ID를 숫자로 변환하거나 생성 순서로 간주하지 않는다. |
| 거래 입력 | [useTxnForm](./src/hooks/useTxnForm.ts), [TxnTypeSelector](./src/components/TxnTypeSelector.tsx) | PC와 모바일에서 거래 유형을 바꾼 뒤 금액과 카테고리를 확인한다. |
| 계산기 금액·이미지 도구 | [WonInput](./src/components/WonInput.tsx), [ImageTools](./src/screens/tools/ImageTools.tsx) | 계산기에는 원 단위 숫자를 넘긴다. 이미지 선택·드롭·붙여넣기는 같은 진입점을 사용한다. |

## 배포

PR 또는 Actions → Verify → Run workflow에서 운영 빌드와 데모 브라우저 검사를 실행할 수 있다. 운영 빌드 검사는 실제 키 대신 테스트 전용 주소와 공개 키 자리표시자를 사용한다. 로컬에서는 Chromium을 설치한 뒤 아래 명령을 실행한다. 이 빌드는 로그인 전 화면과 리디렉션 검사용이며 배포에 사용하지 않는다.

```sh
(
  export NEXT_PUBLIC_SUPABASE_URL=https://dayflow.invalid
  export NEXT_PUBLIC_SUPABASE_ANON_KEY=public-ci-placeholder
  export NEXT_PUBLIC_SENTRY_DSN=
  pnpm build && pnpm test:production
)
```

Vercel 에 연결돼 있다 (`framework: nextjs`, region `icn1`). **`main` 푸시가 운영 배포**(https://www.dayflow.cloud), 그 외 브랜치는 Preview 배포다. Preview 주소는 Vercel 로그인이 있어야 열린다.
Vercel 프로젝트 환경 변수에 `NEXT_PUBLIC_SUPABASE_*` 와 결제 키를 설정해야 한다.

### 운영 전 Supabase 설정

코드만으로는 끝나지 않는 항목이다. Supabase 대시보드에서 직접 맞춘다.

- **Auth → URL Configuration**: Site URL 을 `https://www.dayflow.cloud` 로. Redirect URLs 에 `https://www.dayflow.cloud/**`, 로컬 개발 주소(`http://localhost:3000/**`), Preview 주소 패턴을 추가. Google 로그인 후 `https://www.dayflow.cloud/auth/callback`과 `?next=…`가 붙은 복귀 주소가 허용되는지 확인한다. [허용되지 않은 주소](https://supabase.com/docs/guides/auth/redirect-urls)는 사이트 루트로 돌아올 수 있다. 이때 프록시가 랜딩을 렌더링하기 전에 인증 코드를 콜백으로 전달한다. 원래 경로가 누락되면 대시보드로 이동한다.
- **Auth → SMTP**: 기본 메일러는 프로젝트 전체에 시간당 몇 통만 보낸다. 가입 확인·비밀번호 재설정 메일을 쓰려면 SMTP 를 연결한다.
- **Auth → Email Templates** (권장): 링크를 `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password` (재설정), `…&type=signup` (가입 확인) 형태로 바꾸면 메일을 다른 브라우저에서 열어도 동작한다.
- **마이그레이션**: `supabase/migrations/` 의 새 파일은 자동 적용되지 않는다. `supabase db push` 또는 SQL Editor 로 적용한다. `0013_protect_profile_plan.sql` 은 사용자가 자기 플랜을 직접 바꾸지 못하게 막으므로 결제를 열기 전에 반드시 적용한다.

## 문서

작업 규칙은 [`CLAUDE.md`](./CLAUDE.md), 상세는 `docs/` 참고:

- `docs/redesign-2026-12.md` — UI 스펙(토큰 · 공용 컴포넌트 · 화면별 규칙 · 진행 상황)
- [프론트엔드 구조와 UI 품질 점검](./docs/frontend-ui-audit.md) — 화면별 변경, 초기 리소스 비교, 공개 전 확인 항목
- `docs/supabase-plan.md` / `docs/schema-alignment.md` — DB 스키마 · 도메인 매핑
- `docs/supabase-e2e-checklist.md` — Supabase 연동 수동 점검표
- `docs/monetization-plan.md` — 수익화 기획

### Supabase 가용성 점검

[Supabase health](.github/workflows/supabase-health.yml)는 매주 월·목 오전 11시 17분(한국 시간)에 공개 키로 `categories`에 HEAD 요청을 보낸다. 행 본문을 받거나 데이터를 변경하지 않는다. [무료 플랜의 7일간 활동 기준](https://supabase.com/docs/guides/deployment/going-into-prod)에 따른 일시정지 위험을 줄이려는 점검이며, 중단 방지나 자동 복구를 보장하지 않는다.

1. GitHub 저장소의 Settings → Secrets and variables → Actions에 `NEXT_PUBLIC_SUPABASE_URL`(https://프로젝트참조.supabase.co)과 `NEXT_PUBLIC_SUPABASE_ANON_KEY`(anon 또는 publishable 키)를 등록한다. 관리자 키는 사용하지 않는다. Vercel 환경 변수는 자동 공유되지 않는다.
2. 기본 브랜치에 반영한 뒤 Actions → Supabase health → Run workflow로 확인한다. 401·403이면 키와 기존 읽기 권한을 확인한다. 점검을 위해 RLS나 테이블 권한을 완화하지 않는다.
3. [GitHub 예약 실행](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)은 지연될 수 있다. 공개 저장소는 60일간 활동이 없으면 예약이 비활성화될 수 있다.
