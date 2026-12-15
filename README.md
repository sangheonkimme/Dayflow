# Dayflow

가계부 · 캘린더 · 메모 · 구독 관리를 한곳에 모은 개인 생산성 웹 앱.
홈에서 이번 달 남은 예산, 다가오는 결제·일정, 최근 거래, 할 일을 한눈에 보고,
이미지 자르기·PDF 만들기 같은 무료 도구도 쓸 수 있다. 운영: https://www.dayflow.cloud

## 기술 스택

- **Next.js 16** (App Router, Turbopack 기본) + **React 19** + **TypeScript**
- **Supabase** (`@supabase/ssr`) — 인증(Google OAuth/PKCE) + DB(RLS)
- **TanStack Query** (서버 상태) + **Zustand** (클라 상태/환경설정)
- **Tailwind CSS v3** (preflight off, 글로벌 CSS 와 점진 공존) + CSS Modules
- **TipTap** (메모 에디터), **react-easy-crop / pdf-lib** (이미지 도구)
- 배포: **Vercel** (`vercel.json`, region `icn1`)

> Supabase env 미설정 시 mock 모드(in-memory 시드)로 동작하므로, 키 없이도 로컬에서 바로 띄울 수 있다.

## 빠른 시작

패키지 매니저는 **pnpm 10** (corepack 으로 활성화). npm/yarn 사용 금지.

```bash
corepack enable
pnpm install
cp .env.example .env   # 필요 시 Supabase 키 채우기 (비워두면 mock 모드)
pnpm dev               # http://localhost:3000
```

## 스크립트

| 명령 | 설명 |
| --- | --- |
| `pnpm dev` | 개발 서버 (포트 3000) |
| `pnpm build` | 프로덕션 빌드 (타입 에러 시 실패) |
| `pnpm start` | 프로덕션 서버 |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | ESLint (`--max-warnings 0`) |
| `pnpm verify` | typecheck + lint + build 일괄 — **커밋 전 게이트** |
| `pnpm verify:pricing` | 표시가 ↔ LemonSqueezy 실청구액 대조 (읽기 전용, **수동 실행**) |

## 환경 변수

`.env` 에 Supabase 키를 채우면 실 인증/데이터로 전환된다. 비워두면 mock 모드로 동작.

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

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
LEMONSQUEEZY_API_KEY=
LEMONSQUEEZY_STORE_ID=
LEMONSQUEEZY_VARIANT_ID=
LEMONSQUEEZY_VARIANT_ID_YEARLY=
```

- **샘플링**: dev 트레이스 100% / prod 10%. Session Replay 미포함.
- **PII**: `sendDefaultPii: false`. 로그인 사용자 `id`/`email` 만 명시적으로 컨텍스트에 부착.
- **environment 태그**: Vercel `VERCEL_ENV`(preview/production) 우선, 로컬은 `NODE_ENV`.

### 플랜 컬럼 마이그레이션 적용 (P6)

`supabase/migrations/0011_profiles_plan.sql` 은 `profiles` 에 `plan`(free|pro) + `plan_updated_at` 을 추가한다.
**자동 적용 안 됨** — 검토 후 아래 중 하나로 적용:

```bash
# Supabase CLI (로컬 → 원격 push)
supabase db push

# 또는 대시보드 SQL Editor 에 0011_profiles_plan.sql 내용 붙여넣기
```

적용 후 `useUserPlan()`(클라) / `fetchUserPlan()`(RSC) 이 실제 값을 읽는다.

### 결제 플로우 (LemonSqueezy)

```
업그레이드 버튼 → POST /api/checkout (인증 유저, user_id 를 custom_data 에)
  → LemonSqueezy hosted checkout 로 redirect → 결제
  → LS webhook(POST /api/webhooks/lemonsqueezy, 서명검증) → profiles.plan = 'pro'
  → /dashboard?upgraded=1 복귀 → plan 캐시 무효화 → UI 반영(배지/배너)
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
BODY='{"eventType":"PAYMENT.DONE","data":{"metadata":{"user_id":"<UUID>"}}}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$TOSS_WEBHOOK_SECRET" | awk '{print $2}')
curl -i -X POST http://localhost:3000/api/webhooks/toss \
  -H "Content-Type: application/json" -H "Toss-Signature: $SIG" -d "$BODY"
# → 200 {"received":true}.  서명 불일치 401 · JSON 파싱 실패 400 · 시크릿 미설정 503.
# user_id 없거나 service-role 미설정이면 200 ack + 서버 로그 경고(plan 미변경).
```

## 폴더 구조

```
app/                  Next.js App Router (라우트·layout·RSC prefetch)
├ (auth)/             login / signup / forgot / reset-password
├ auth/callback/      Supabase 콜백 (Google OAuth · 가입 확인 · 비밀번호 재설정)
├ api/                checkout · webhooks(lemonsqueezy, toss)
├ dashboard/          홈 · txns(거래) · calendar · memo · subs · settings · salary · loan
├ tools/              crop · pdf (로그인 없이 사용)
└ page.tsx            랜딩
proxy.ts              / 와 /dashboard/* 진입 가드 (Next 16 컨벤션, 레포 루트)
src/
├ screens/            라우트별 클라이언트 UI (PC 화면 + mobile/ 모바일 셸)
├ components/ui/      공용 UI (Button · Card · PageHeader · Field …)
├ server/             RSC fetcher · 세션 헬퍼 · prefetch
├ data/               3-tier 데이터 레이어 (Query → Repository → Store → DataSource)
├ lib/                날짜·금액·인증·결제 helper, supabase 클라이언트
└ styles/             글로벌 CSS (토큰 · 셸 · 랜딩)
supabase/migrations/  SQL 마이그레이션 (원격 적용은 수동)
docs/                 UI 스펙 · 스키마 · 수익화 기획 문서
```

> 데이터 흐름: `component → useXxx() (TanStack Query) → Repository → Store → DataSource (mock | supabase)`

## 배포

Vercel 에 연결돼 있다 (`framework: nextjs`, region `icn1`). **`main` 푸시가 운영 배포**(https://www.dayflow.cloud), 그 외 브랜치는 Preview 배포다. Preview 주소는 Vercel 로그인이 있어야 열린다.
Vercel 프로젝트 환경 변수에 `NEXT_PUBLIC_SUPABASE_*` 와 결제 키를 설정해야 한다.

### 운영 전 Supabase 설정

코드만으로는 끝나지 않는 항목이다. Supabase 대시보드에서 직접 맞춘다.

- **Auth → URL Configuration**: Site URL 을 `https://www.dayflow.cloud` 로. Redirect URLs 에 `https://www.dayflow.cloud/**`, 로컬 개발 주소(`http://localhost:3000/**`), Preview 주소 패턴을 추가. 목록에 없는 주소로는 로그인·메일 링크가 돌아오지 못하고 Site URL 로 떨어진다.
- **Auth → SMTP**: 기본 메일러는 프로젝트 전체에 시간당 몇 통만 보낸다. 가입 확인·비밀번호 재설정 메일을 쓰려면 SMTP 를 연결한다.
- **Auth → Email Templates** (권장): 링크를 `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password` (재설정), `…&type=signup` (가입 확인) 형태로 바꾸면 메일을 다른 브라우저에서 열어도 동작한다.
- **마이그레이션**: `supabase/migrations/` 의 새 파일은 자동 적용되지 않는다. `supabase db push` 또는 SQL Editor 로 적용한다. `0013_protect_profile_plan.sql` 은 사용자가 자기 플랜을 직접 바꾸지 못하게 막으므로 결제를 열기 전에 반드시 적용한다.

## 문서

작업 규칙은 [`CLAUDE.md`](./CLAUDE.md), 상세는 `docs/` 참고:

- `docs/redesign-2026-12.md` — UI 스펙(토큰 · 공용 컴포넌트 · 화면별 규칙 · 진행 상황)
- `docs/supabase-plan.md` / `docs/schema-alignment.md` — DB 스키마 · 도메인 매핑
- `docs/supabase-e2e-checklist.md` — Supabase 연동 수동 점검표
- `docs/monetization-plan.md` — 수익화 기획
